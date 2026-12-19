import {timingSafeEqual} from "node:crypto";
import {ownerClient} from "@/lib/supabase/server";
import {syncMeeting} from "@/features/integrations/meetings/provider-sync";
import {pullArtifacts} from "@/features/integrations/meetings/artifacts";
import type {MeetingJob} from "@/features/integrations/meetings/provider-requests";

export async function POST(request:Request) {
  const secret=process.env.MEETING_WORKER_SECRET;
  const input=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+secret);
  if(!secret||secret.length<32||input.length!==expected.length||!timingSafeEqual(input,expected))
    return new Response(null,{status:403});
  const provider=process.env.MEETING_PROVIDER;
  const db=ownerClient();
  const params=new URL(request.url).searchParams;
  if(params.has("session")||params.has("mode")){
    const id=params.get("session"), mode=params.get("mode");
    if(!db||!id||!/^[a-f0-9-]{36}$/.test(id)||(mode!=="attendance"&&mode!=="recordings")) return new Response(null,{status:400});
    const source=await db.rpc("meeting_source",{p_session:id});
    if(!source.data||source.error) return new Response(null,{status:409});
    try{
      const {events,files}=await pullArtifacts(source.data,mode==="recordings");
      const result=await db.rpc("receive_meeting_data",{p_session:id,p_provider:source.data.provider,p_remote:source.data.remote,p_events:events,p_files:files});
      if(result.error||!result.data) return new Response(null,{status:409});
      return Response.json(result.data,{headers:{"Cache-Control":"no-store"}});
    }catch{return new Response(null,{status:502});}
  }
  if(!db||!provider||!["google","zoom","teams"].includes(provider)) return new Response(null,{status:503});
  const claim=await db.rpc("claim_meeting_job",{p_provider:provider});
  if(claim.error) return new Response(null,{status:503});
  if(!claim.data) return new Response(null,{status:204});
  const job=claim.data as MeetingJob;
  let result;
  try { result=await syncMeeting(job); }
  catch(error) {
    // Ambiguous POST results require provider reconciliation before another create.
    const safe=error instanceof Error&&["configuration","authorization","provider_rejected"].includes(error.message);
    await db.rpc("finish_meeting_job",{p_lease:job.lease,p_id:null,p_link:null,p_failure:safe?"rejected":"reconcile"});
    return new Response(null,{status:502});
  }
  const completed=await db.rpc("finish_meeting_job",{p_lease:job.lease,p_id:result.id,p_link:result.url,p_failure:null});
  return new Response(null,{status:completed.data===true&&!completed.error?204:409});
}
