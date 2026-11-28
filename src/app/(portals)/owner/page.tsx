import { redirect } from "next/navigation";
export const metadata = { title: "???? ??????? | LiveSchool" };

export default async function OwnerPage() {
  redirect("/admin");
}

