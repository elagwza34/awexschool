import { ownerClient } from "@/lib/supabase/server";

export async function GET(_: Request, {params}: {params: Promise<{token:string}>}) {
  const {token} = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(token)) return new Response(null,{status:404});
  const result = await ownerClient()?.rpc("read_teacher_thumbnail",{p_token:token});
  if (!result?.data || result.error) return new Response(null,{status:404});
  return new Response(new Uint8Array(Buffer.from(result.data,"base64")),{
    headers: {"Content-Type":"image/webp","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}
  });
}
