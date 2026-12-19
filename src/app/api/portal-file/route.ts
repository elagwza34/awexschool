import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { getAccount,ownerClient,sessionClient } from "@/lib/supabase/server";
import { boundedBytes,privateDownload } from "@/lib/supabase/private-files";
import { portalExtension } from "@/features/catalog/material-format";

export function GET(req:Request){return privateDownload(req,"portal-private");}

export async function POST(req:Request){
  const account=await getAccount();
  const size=Number(req.headers.get("content-length"));
  const limit=Math.min(5242880,Number(process.env.PORTAL_FILE_LIMIT_BYTES??5242880));
  if(!matchesPrivateUploadOrigin(req)) return new Response(null,{status:403});
  if(!account) return new Response(null,{status:401});
  if(!Number.isSafeInteger(size)||!Number.isSafeInteger(limit)||size<=0||size>limit+32768) return new Response(null,{status:413});
  const thread=new URL(req.url).searchParams.get("thread");
  const db=await sessionClient(true);
  if(!db) return new Response(null,{status:503});
  const permission=await db.rpc("can_submit_file",{p_thread:thread});
  if(permission.error) return new Response(null,{status:permission.error.code==="42501"?403:503});
  if(permission.data!==true) return new Response(null,{status:403});
  const bytes=await boundedBytes(req,size);
  if(bytes instanceof Response) return bytes;
  const form=await new Response(new Uint8Array(bytes),{headers:{"Content-Type":req.headers.get("content-type")??""}}).formData().catch(()=>null);
  const file=form?.get("file");
  const id=String(form?.get("request")??"");
  if(!(file instanceof File)||file.size>limit||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return new Response(null,{status:400});
  const ext=portalExtension(file.type,new Uint8Array(await file.slice(0,4096).arrayBuffer()),!!thread);
  if(!ext) return new Response(null,{status:415});
  const key=account.user.id+"/"+id+"."+ext;
  const storage=ownerClient()?.storage.from("portal-private");
  if(!storage) return new Response(null,{status:503});
  const saved=await storage.upload(key,file,{upsert:false,contentType:file.type});
  if(saved.error&&saved.error.name!=="StorageApiError") return new Response(null,{status:503});
  if(saved.error&&!("statusCode" in saved.error&&String(saved.error.statusCode)==="409")) return new Response(null,{status:503});
  const submitted=await db.rpc("submit_portal_file",{p_thread:thread,p_request:id,p_name:key,p_body:form?.get("body")??null});
  if(submitted.data!==true) return new Response(null,{status:409});
  return new Response(null,{status:204});
}
