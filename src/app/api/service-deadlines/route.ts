import { timingSafeEqual } from "node:crypto";
import { ownerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const secret = process.env.SERVICE_DEADLINE_WORKER_SECRET;
  if (!secret || secret.length < 32) return new Response(null, { status: 503 });
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 403 });
  }
  const result = await ownerClient()?.rpc("run_service_deadlines");
  if (result?.error || !Number.isInteger(result?.data)) return new Response(null, { status: 503 });
  return Response.json({ processed: result?.data }, { headers: { "Cache-Control": "no-store" } });
}
