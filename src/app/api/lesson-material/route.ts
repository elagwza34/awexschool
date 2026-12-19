import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { boundedBytes,privateDownload } from "@/lib/supabase/private-files";
import { getAccount,ownerClient,sessionClient } from "@/lib/supabase/server";
import { materialExtension,materialTypes } from "@/features/catalog/material-format";

export async function POST(req:Request) {
  const account=await getAccount();
  if(!account?.roles.includes("teacher")||!matchesPrivateUploadOrigin(req)) return new Response(null,{status:403});
  const size=Number(req.headers.get("content-length"));
  const limit=Number(process.env.LESSON_FILE_LIMIT_BYTES??5242880);
  const type=req.headers.get("content-type")??"";
  if(!Number.isSafeInteger(limit)||!Number.isSafeInteger(size)||size<=0||size>Math.min(limit,5242880)||!Object.hasOwn(materialTypes,type))
    return new Response(null,{status:413});
  const session=await sessionClient();
  const grades=await session?.rpc("teacher_edition_grades");
  if(!Array.isArray(grades?.data)||!grades.data.length) return new Response(null,{status:403});
  const bytes=await boundedBytes(req,size);
  if(bytes instanceof Response) return bytes;
  const ext=materialExtension(type,bytes);
  if(!ext) return new Response(null,{status:415});
  const key=account.user.id+"/"+crypto.randomUUID()+"."+ext;
  const saved=await ownerClient()?.storage.from("lesson-media").upload(key,bytes,{upsert:false,contentType:type});
  if(!saved||saved.error) return new Response(null,{status:503});
  return Response.json({key},{headers:{"Cache-Control":"no-store"}});
}

export function GET(req:Request){return privateDownload(req,"lesson-media");}
