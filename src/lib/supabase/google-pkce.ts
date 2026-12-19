import "server-only";
import { createServerClient } from "@supabase/ssr";
import { authConfig } from "./server";

// Separate the short-lived verifier from email confirmation flows. Stage the
// exchange in memory, so provider tokens and rejected sessions never reach the browser.
export function googlePkce(verifier:Record<string,string>){
  const config=authConfig();
  if(!config) return null;
  const memory=new Map(Object.entries(verifier));
  return createServerClient(config.url,config.key,{
    cookieOptions:{name:"ls-google"},
    cookies:{
      getAll:()=>Array.from(memory,([name,value])=>({name,value})),
      setAll(items){
        for(const {name,value} of items){
          if(value) memory.set(name,value);
          else memory.delete(name);
          if(name.endsWith("-code-verifier")&&value) verifier[name]=value;
        }
      }
    }
  });
}
