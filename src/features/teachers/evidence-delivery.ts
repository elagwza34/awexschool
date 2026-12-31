import "server-only";
import {sessionClient,ownerClient} from "@/lib/supabase/server";
import {readTeacherSessionAccount} from "./teacher-session";
import {intakeFiles} from "./intake-files";
import {documentNames} from "./onboarding";
import {portalExtension} from "@/features/catalog/material-format";
import {matchesPrivateUploadOrigin} from "@/features/auth/private-upload-origin";

const valid=(ref:string,field:string,n:number)=>/^[a-f0-9-]{36}$/i.test(ref)&&Object.hasOwn(documentNames,field)&&Number.isSafeInteger(n)&&n>=0;
export async function previewEvidence(request:Request){
 const q=new URL(request.url).searchParams;
 const ref=q.get("id")??"",field=q.get("item")??"",revision=Number(q.get("revision"));
 const missing=()=>new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
 const db=await sessionClient();
 if(!valid(ref,field,revision)||!db||!await readTeacherSessionAccount(db,true))return missing();
 const {data,error}=await db.rpc("open_teacher_file",{ref,field,revision});
 if(error||typeof data?.body!=="string")return missing();
 const bytes=new Uint8Array(Buffer.from(data.body,"base64"));
 const type=data.ext==="pdf"?"application/pdf":data.ext==="jpg"?"image/jpeg":"image/png";
 if(portalExtension(type,bytes,false)!==data.ext)return missing();
 return new Response(bytes,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename=document."+data.ext,
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"}});
}

export async function replaceEvidence(request:Request){
 if(!matchesPrivateUploadOrigin(request))return new Response(null,{status:403});
 const db=await sessionClient(),owner=ownerClient();
 const user=db&&await readTeacherSessionAccount(db,true);
 if(!user||!owner)return new Response(null,{status:403});
 const form=await request.formData().catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const ref=String(form.get("id")),field=String(form.get("item")),previous=Number(form.get("previous"));
 if(!valid(ref,field,previous)||!previous)return new Response(null,{status:400});
 const upload=(await intakeFiles(form,[field]))?.[field];
 if(!upload)return new Response(null,{status:422});
 const result=await owner.rpc("replace_teacher_file",{ref,field,previous,who:user.user.id,upload});
 return new Response(null,{status:result.error||!result.data?409:204});
}
