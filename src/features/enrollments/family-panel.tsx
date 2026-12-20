import { sessionClient } from "@/lib/supabase/server";
import { FamilyLinks } from "./family-links";

export async function FamilyPanel({role}:{role:"student"|"parent"|"admin"}) {
  const db=await sessionClient();
  const result=await db?.rpc("family_requests");
  if(result?.error || !Array.isArray(result?.data?.requests) || !Array.isArray(result?.data?.links)){
    return <p role="alert">تعذر تحميل روابط الأسرة. أعد المحاولة لاحقًا.</p>;
  }
  return <FamilyLinks role={role} data={result.data}/>;
}
