import { createHmac, timingSafeEqual } from "node:crypto";

export const intents = ["login","register","student","parent","teacher_applicant"] as const;
export type GoogleIntent = (typeof intents)[number];
export type GoogleFlow = {
  intent: GoogleIntent;
  en: boolean;
  expires: number;
  verifier: Record<string,string>;
};

export function sealFlow(flow: GoogleFlow, secret:string) {
  const data=Buffer.from(JSON.stringify(flow)).toString("base64url");
  const signature=createHmac("sha256",secret).update("google-pkce-v1."+data).digest("base64url");
  return data+"."+signature;
}

export function readFlow(cookie:string,secret:string):GoogleFlow|null {
  if(!cookie||cookie.length>4000||!secret) return null;
  const [data,signature,extra]=cookie.split(".");
  if(extra!==undefined||!signature) return null;
  const expected=createHmac("sha256",secret).update("google-pkce-v1."+data).digest("base64url");
  if(Buffer.byteLength(signature)!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected))) return null;
  try {
    const flow=JSON.parse(Buffer.from(data,"base64url").toString());
    return flow.expires>Date.now()&&intents.includes(flow.intent)&&flow.verifier?flow:null;
  } catch { return null; }
}

export function googleDestination(state:unknown,intent:GoogleIntent,en=false) {
  switch(state){
    case "incomplete": return "/account/google?intent="+intent+(en?"&lang=en":"");
    case "existing": return intent==="teacher_applicant"?"/teachers/apply":"/account?from=login";
    case "teacher": return "/teacher";
    case "applicant": return "/teachers/apply";
    case "pending": case "rejected": return "/account";
    default: return null;
  }
}

export function verifiedGoogleIdentity(user:{email?:string;email_confirmed_at?:string;identities?:{provider:string;identity_data?:Record<string,unknown>}[]}){
  return !!user.email&&!!user.email_confirmed_at&&!!user.identities?.some(i=>
    i.provider==="google"&&i.identity_data?.email_verified===true&&
    typeof i.identity_data.email==="string"&&i.identity_data.email.toLowerCase()===user.email?.toLowerCase());
}
