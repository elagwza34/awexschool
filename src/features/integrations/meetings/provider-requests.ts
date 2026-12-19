export type Provider="google"|"zoom"|"teams";
export type MeetingJob={session_id:string;instance?:string|null;next_provider?:Provider|null;title:string;starts_at:string;ends_at:string;remote_id:string|null;cancelled:boolean;provider:Provider;lease:string};

export function meetingRequest(job:MeetingJob,host:string) {
  const id=job.remote_id?encodeURIComponent(job.remote_id):"";
  if(!host||(!id&&job.cancelled)) throw new Error("missing_target");
  const start=new Date(job.starts_at),end=new Date(job.ends_at);
  if(!(end>start)) throw new Error("invalid_interval");
  const method=job.cancelled?"DELETE":id?"PATCH":"POST";
  const user=encodeURIComponent(host);
  if(job.provider==="zoom"){
    const endpoint=id?"meetings/"+id:"users/"+user+"/meetings";
    return {method,url:"https://api.zoom.us/v2/"+endpoint,body:job.cancelled?undefined:{
      topic:job.title,type:2,start_time:start.toISOString().replace(".000Z","Z"),
      duration:Math.ceil((end.getTime()-start.getTime())/60000),timezone:"UTC",
      ...(!id?{settings:{waiting_room:true,join_before_host:false}}:{})
    }};
  }
  if(job.provider==="google"){
    const base="https://www.googleapis.com/calendar/v3/calendars/"+user+"/events";
    return {method,url:base+(id?"/"+id:"")+(job.cancelled?"":"?conferenceDataVersion=1"),body:job.cancelled?undefined:{
      summary:job.title,start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()},
      ...(!id?{id:(job.instance??job.session_id).replaceAll("-",""),conferenceData:{createRequest:{
        requestId:job.instance??job.session_id,conferenceSolutionKey:{type:"hangoutsMeet"}
      }}}:{})
    }};
  }
  return {method,url:"https://graph.microsoft.com/v1.0/users/"+user+"/onlineMeetings"+(id?"/"+id:""),
    body:job.cancelled?undefined:{subject:job.title,startDateTime:start.toISOString(),endDateTime:end.toISOString()}};
}
