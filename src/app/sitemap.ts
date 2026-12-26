import type { MetadataRoute } from "next";
import { sessionClient } from "@/lib/supabase/server";
import { profileUrl } from "@/features/teachers/introduction/public-profile";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await sessionClient();
  const urls = [{ url: "https://liveschool.awexen.com/teachers" }];
  for (let from = 0; db; from += 500) {
    const result = await db
      .rpc("public_teacher_index")
      .select("user_id")
      .order("user_id")
      .range(from, from + 499);
    if (!Array.isArray(result.data)) break;
    for (const row of result.data) urls.push({ url: profileUrl(row.user_id) });
    if (!result.data || result.data.length < 500) break;
  }
  return urls;
}
