import {redirect} from "next/navigation";
import {sessionClient} from "@/lib/supabase/server";
import {Authenticator} from "@/features/auth/authenticator";

export const metadata={title:"التحقق بخطوتين"};
export default async function FactorPage(){
  const db=await sessionClient();
  if(!db||!(await db.auth.getUser()).data.user) redirect("/login");
  return <main id="main-content" tabIndex={-1} className="mx-auto max-w-lg space-y-4 p-5" dir="rtl">
    <h1 className="text-xl font-bold">التحقق بخطوتين</h1>
    <Authenticator/>
  </main>;
}
