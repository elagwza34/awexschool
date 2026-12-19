import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";

type Context={id:string;teacher:string;channel:string;suffix:string};
function context(r:Context){return Buffer.from(JSON.stringify([r.id,r.teacher,r.channel,r.suffix]));}
export function sealDestination(key:Buffer,r:Context,value:string){
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,nonce);
  cipher.setAAD(context(r));
  return Buffer.concat([nonce,cipher.update(value,"utf8"),cipher.final(),cipher.getAuthTag()]).toString("base64url");
}
export function openDestination(key:Buffer,r:Context,sealed:string){
  const bytes=Buffer.from(sealed,"base64url");
  const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
  cipher.setAAD(context(r));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString("utf8");
}
