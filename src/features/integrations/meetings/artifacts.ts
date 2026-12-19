import "server-only";
import { createHash } from "node:crypto";
import type {Provider} from "./provider-requests";
import {meetingHost, token} from "./provider-sync";

type Source={provider:Provider;remote:string;link:string;start:string;end:string};
type FileSource={provider:Provider;remote:string;file:string};
type Entry={
  id?:string;name?:string;startTime?:string;endTime?:string;join_time?:string;leave_time?:string;
  signedinUser?:{user?:string};identity?:{id?:string};attendanceIntervals?:{joinDateTime:string;leaveDateTime:string}[];
  driveDestination?:{file?:string};state?:string;file_type?:string;status?:string;download_url?:string
};
type Page={nextPageToken?:string;next_page_token?:string;"@odata.nextLink"?:string;[field:string]:unknown};
type Interval={id:string;identity:string;arrival:string;departure:string};
const enc=encodeURIComponent;
const meeting=(source:{provider:Provider;remote:string})=>
  "https://graph.microsoft.com/v1.0/users/"+enc(meetingHost("teams"))+"/onlineMeetings/"+enc(source.remote);
const zoomRecordings=(id:string)=>"https://api.zoom.us/v2/meetings/"+enc(id)+"/recordings";

async function list(access:string,path:string,key:string){
  const base=new URL(path);
  let url=base;
  const items:Entry[]=[];
  for(let i=0;i<100;i++){
    if(url.origin!==base.origin||url.pathname!==base.pathname) throw Error("pagination");
    const res=await fetch(url,{headers:{Authorization:"Bearer "+access},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!res.ok) throw Error("provider");
    const page:Page=await res.json();
    const rows=page[key];
    if(Array.isArray(rows)) items.push(...rows);
    else if(rows!=null||key==="value"||key==="participants"&&url.hostname==="api.zoom.us") throw Error("format");
    const next=page["@odata.nextLink"];
    if(next) url=new URL(next);
    else if(page.nextPageToken) url.searchParams.set("pageToken",page.nextPageToken);
    else if(page.next_page_token) url.searchParams.set("next_page_token",page.next_page_token);
    else return items;
  }
  throw Error("pagination");
}

export async function pullArtifacts(source:Source,recordings:boolean){
  const access=await token(source.provider);
  const events:Interval[]=[];
  const files:{id:string}[]=[];
  function add(identity?:string,start?:string,end?:string){
    if(!identity||!start||!end||!(Date.parse(start)<Date.parse(end))) return;
    const arrival=new Date(start).toISOString(),departure=new Date(end).toISOString();
    if(Date.parse(arrival)>=Date.parse(source.end)||Date.parse(departure)<=Date.parse(source.start)) return;
    const id=createHash("sha256").update(JSON.stringify([source.provider,source.remote,identity,arrival,departure])).digest("hex");
    events.push({id,identity,arrival,departure});
  }
  if(source.provider==="zoom"){
    if(recordings){
      for(const file of await list(access,zoomRecordings(source.remote),"recording_files"))
        if(file.id&&file.status==="completed"&&file.file_type==="MP4") files.push({id:file.id});
    }else{
      for(const row of await list(access,"https://api.zoom.us/v2/past_meetings/"+enc(source.remote)+"/participants?page_size=300","participants"))
        if(typeof row.id==="string") add(row.id,row.join_time,row.leave_time);
    }
  }else if(source.provider==="teams"){
    const base=meeting(source);
    if(recordings){
      for(const row of await list(access,base+"/recordings","value")) if(row.id) files.push({id:row.id});
    }else{
      for(const report of await list(access,base+"/attendanceReports","value")){
        if(!report.id) continue;
        for(const row of await list(access,base+"/attendanceReports/"+enc(report.id)+"/attendanceRecords","value"))
          for(const span of row.attendanceIntervals??[]) add(row.identity?.id,span.joinDateTime,span.leaveDateTime);
      }
    }
  }else{
    const code=/^https:\/\/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})$/.exec(source.link)?.[1];
    if(!code) throw Error("conference");
    const root="https://meet.googleapis.com/v2/";
    const filter='space.meeting_code = "'+code+'"';
    for(const record of await list(access,root+"conferenceRecords?filter="+enc(filter),"conferenceRecords")){
      if(!record.name||!/^conferenceRecords\/[\w-]+$/.test(record.name)||!record.startTime||!record.endTime||
        !(Date.parse(record.startTime)<Date.parse(source.end)&&Date.parse(record.endTime)>Date.parse(source.start))) continue;
      if(recordings){
        for(const row of await list(access,root+record.name+"/recordings","recordings")){
          const id=row.driveDestination?.file;
          if(id&&/^[\w-]+$/.test(id)&&row.state==="FILE_GENERATED") files.push({id});
        }
      }else{
        for(const p of await list(access,root+record.name+"/participants","participants")){
          if(!p.signedinUser?.user||!p.name?.startsWith(record.name+"/participants/")||!/^conferenceRecords\/[\w-]+\/participants\/[\w-]+$/.test(p.name)) continue;
          for(const span of await list(access,root+p.name+"/participantSessions","participantSessions"))
            add(p.signedinUser.user,span.startTime,span.endTime);
        }
      }
    }
  }
  return {events,files};
}

export async function streamArtifact(source:FileSource,req:Request){
  const range=req.headers.get("range");
  if(range&&!/^bytes=\d+-\d*$/.test(range)) return new Response(null,{status:416});
  const access=await token(source.provider);
  let url:string;
  if(source.provider==="google") url="https://www.googleapis.com/drive/v3/files/"+enc(source.file)+"?alt=media";
  else if(source.provider==="teams") url=meeting(source)+"/recordings/"+enc(source.file)+"/content";
  else {
    const files=await list(access,zoomRecordings(source.remote),"recording_files");
    const raw=files.find(f=>f.id===source.file&&f.status==="completed"&&f.file_type==="MP4")?.download_url;
    if(!raw||!/^https:\/\/([a-z0-9-]+\.)*zoom\.us\//i.test(raw)) throw Error("source");
    url=raw;
  }
  const response=await fetch(url,{headers:{Authorization:"Bearer "+access,...(range?{Range:range}:{})},
    redirect:"error",cache:"no-store",signal:req.signal});
  if(!response.ok||!/^video\/mp4|^application\/octet-stream/i.test(response.headers.get("content-type")??""))
    return new Response(null,{status:response.status===416?416:502});
  const headers=new Headers({"Content-Type":"video/mp4","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; sandbox"});
  for(const key of ["content-length","content-range","accept-ranges"]){
    const value=response.headers.get(key);
    if(value) headers.set(key,value);
  }
  return new Response(response.body,{status:response.status,headers});
}
