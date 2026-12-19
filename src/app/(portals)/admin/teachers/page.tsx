import { redirect } from "next/navigation";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const target = new URLSearchParams("tab=teacher");
  for (const key of ["message","created","application"]) {
    const value = query[key];
    if (typeof value === "string") target.set(key, value);
  }
  redirect("/admin/people?" + target);
}
