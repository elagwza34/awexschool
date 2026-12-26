import {cache} from "react";
import {notFound} from "next/navigation";
import {sessionClient} from "@/lib/supabase/server";
import {Profile,profileMetadata,type PublicTeacherCard} from "@/features/teachers/introduction/public-profile";

const load = cache(async (id: string) => {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const result = await (await sessionClient())?.rpc("public_teacher_card", { p_teacher: id });
  const profile = result?.data as PublicTeacherCard;
  if (!profile || profile.user_id !== id.toLowerCase()) notFound();
  return profile;
});
type Props={params:Promise<{teacherId:string}>};
export async function generateMetadata({params}:Props){return profileMetadata(await load((await params).teacherId))}
export default async function TeacherProfile({params}:Props){return <Profile p={await load((await params).teacherId)}/>}
