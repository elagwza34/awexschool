import "server-only";
import { getAccount,sessionClient,authConfig } from "./server";
import { materialKey,materialTypes } from "@/features/catalog/material-format";

const portalTypes={...materialTypes,"audio/ogg":"ogg","audio/webm":"webm"};
const portalKey=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|pdf|ogg|webm)$/;

export async function boundedBytes(req:Request,size:number){
  const reader=req.body?.getReader();
  if(!reader) return new Response(null,{status:400});
  const chunks:Uint8Array[]=[];
  let length=0;
  while(true){
    const {done,value}=await reader.read();
    if(done) break;
    length+=value.length;
    if(length>size){await reader.cancel();return new Response(null,{status:413});}
    chunks.push(value);
  }
  const bytes=Buffer.concat(chunks);
  return length===size?bytes:new Response(null,{status:400});
}

export async function privateDownload(req:Request,bucket:"lesson-media"|"portal-private"){
  const key=new URL(req.url).searchParams.get("key")??"";
  if(!(bucket==="lesson-media"?materialKey:portalKey).test(key)||!(await getAccount())) return new Response(null,{status:404});
  const client=await sessionClient();
  const config=authConfig();
  const token=(await client?.auth.getSession())?.data.session?.access_token;
  if(!token||!config) return new Response(null,{status:403});
  const range=req.headers.get("range");
  if(range&&!/^bytes=\d+-\d*$/.test(range)) return new Response(null,{status:416});
  // Storage rechecks the requesting user's RLS, including sequential access, on every range.
  const response=await fetch(config.url+"/storage/v1/object/authenticated/"+bucket+"/"+key,{
    headers:{apikey:config.key,Authorization:"Bearer "+token,...(range?{Range:range}:{})},
    redirect:"error",cache:"no-store",signal:req.signal
  });
  if(!response.ok) return new Response(null,{status:response.status===416?416:404});
  const type=Object.entries(portalTypes).find(([,ext])=>key.endsWith("."+ext))![0];
  const headers=new Headers({"Content-Type":type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Disposition":type==="application/pdf"?"attachment; filename=document.pdf":"inline",
    "Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"});
  for(const name of ["content-length","content-range","accept-ranges"]){
    const value=response.headers.get(name);
    if(value) headers.set(name,value);
  }
  return new Response(response.body,{status:response.status,headers});
}
