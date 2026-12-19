import Link from "next/link";
import { sessionClient } from "@/lib/supabase/server";
import { manualMeetingUrl } from "./manual";

export async function TeacherJoin({session}:{session:string}) {
  const client=await sessionClient();
  const result=await client?.rpc("class_session_join_url",{p_session:session});
  const link=typeof result?.data==="string"&&!result.error?manualMeetingUrl(result.data):null;
  return link?<a href={link} referrerPolicy="no-referrer" className="inline-flex min-h-11 items-center underline">انضم الآن</a>
    :<p>لا يتوفر رابط مصرح به حاليًا. <Link href="/teacher/help" className="underline">تواصل مع الدعم</Link></p>;
}
