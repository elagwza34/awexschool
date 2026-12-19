import "server-only";
export const flowCookie="liveschool-google-pkce";

export function googleConfig(){
  if(process.env.LIVESCHOOL_GOOGLE_AUTH_ENABLED!=="true") return null;
  const secret=process.env.LIVESCHOOL_SIGNUP_VERIFICATION_SECRET||process.env.SUPABASE_SECRET_KEY;
  if(!secret||secret.length<32) return null;
  try{
    const site=new URL(process.env.LIVESCHOOL_GOOGLE_ORIGIN??process.env.LIVESCHOOL_WEB_ORIGIN??"");
    if(site.protocol!=="https:"&&!(site.protocol==="http:"&&["localhost","127.0.0.1"].includes(site.hostname))) return null;
    const terms=new URL("/terms",site.origin);
    const privacy=new URL("/privacy",site.origin);
    return {origin:site.origin,secret,terms:terms.href,privacy:privacy.href};
  } catch { return null; }
}
