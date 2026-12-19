import {getAccount,sessionClient,ownerClient} from "@/lib/supabase/server";
import {streamArtifact} from "@/features/integrations/meetings/artifacts";

export async function GET(req:Request){
  const id=new URL(req.url).searchParams.get("id");
  if(!id||!/^[a-f0-9-]{36}$/.test(id)||!(await getAccount())?.roles.includes("student")) return new Response(null,{status:404});
  const db=await sessionClient();
  if((await db?.rpc("authorize_recording",{p_id:id}))?.data!==true) return new Response(null,{status:404});
  const source=await ownerClient()?.rpc("recording_source",{p_id:id});
  if(!source?.data) return new Response(null,{status:404});
  try {return await streamArtifact(source.data,req);}
  catch {return new Response(null,{status:502});}
}
