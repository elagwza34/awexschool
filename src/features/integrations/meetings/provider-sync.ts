import "server-only";
import { manualMeetingUrl } from "./manual";
import { meetingRequest,type MeetingJob,type Provider } from "./provider-requests";

function credential(name:string){
  const value=process.env[name]?.trim();
  if(!value) throw new Error("configuration");
  return value;
}

export function meetingHost(provider:Provider){
  return credential(({google:"GOOGLE_CALENDAR_ID",zoom:"ZOOM_HOST_ID",teams:"TEAMS_ORGANIZER_ID"})[provider]);
}

export async function token(provider:Provider){
  let url:string;
  const headers=new Headers({"Content-Type":"application/x-www-form-urlencoded"});
  let body:URLSearchParams;
  switch(provider){
    case "zoom":
      url="https://zoom.us/oauth/token";
      headers.set("Authorization","Basic "+Buffer.from(credential("ZOOM_CLIENT_ID")+":"+credential("ZOOM_CLIENT_SECRET")).toString("base64"));
      body=new URLSearchParams({grant_type:"account_credentials",account_id:credential("ZOOM_ACCOUNT_ID")});
      break;
    case "google":
      url="https://oauth2.googleapis.com/token";
      body=new URLSearchParams({grant_type:"refresh_token",client_id:credential("GOOGLE_CLIENT_ID"),
        client_secret:credential("GOOGLE_CLIENT_SECRET"),refresh_token:credential("GOOGLE_REFRESH_TOKEN")});
      break;
    case "teams":
      url="https://login.microsoftonline.com/"+encodeURIComponent(credential("TEAMS_TENANT_ID"))+"/oauth2/v2.0/token";
      body=new URLSearchParams({grant_type:"client_credentials",client_id:credential("TEAMS_CLIENT_ID"),
        client_secret:credential("TEAMS_CLIENT_SECRET"),scope:"https://graph.microsoft.com/.default"});
  }
  const response=await fetch(url,{method:"POST",headers,body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw new Error("authorization");
  const value=await response.json();
  if(!value.access_token||typeof value.access_token!=="string") throw new Error("authorization");
  return value.access_token as string;
}

export async function syncMeeting(job:MeetingJob) {
  if (job.next_provider) {
    if (!job.cancelled || !job.remote_id || job.provider===job.next_provider) throw new Error("reconcile");
    meetingHost(job.next_provider);
    await token(job.next_provider);
  }
  const request=meetingRequest(job,meetingHost(job.provider));
  const access=await token(job.provider);
  const headers={Authorization:"Bearer "+access,"Content-Type":"application/json"};
  const response=await fetch(request.url,{method:request.method,headers,body:JSON.stringify(request.body),
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error("provider_rejected");
  if(job.cancelled) return {id:job.remote_id,url:null};
  if(response.status===204&&job.remote_id) return {id:job.remote_id,url:null};
  const remote=await response.json();
  const id=String(remote.id??job.remote_id??"");
  const raw=remote.join_url??remote.hangoutLink??remote.joinWebUrl;
  const url=typeof raw==="string"?manualMeetingUrl(raw):null;
  if(!id||!url) throw new Error("reconcile");
  return {id,url};
}
