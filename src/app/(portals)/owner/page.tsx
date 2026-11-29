import { redirect } from "next/navigation";
export const metadata = { title: "لوحة المالك" };

export default async function OwnerPage() {
  redirect("/admin");
}

