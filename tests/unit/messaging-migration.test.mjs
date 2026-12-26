import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = new URL("../../supabase/migrations/20261128150000_messaging.sql", import.meta.url);

test("message writes use a protected RPC and a per-sender retry key", () => {
  const sql = readFileSync(migration, "utf8");
  assert.match(sql, /unique index.*chat_message_request/i);
  assert.match(sql, /revoke insert, update, delete on public.chat_messages/i);
  assert.match(sql, /function public.send_message\(/i);
});

test("notification reads and realtime topics are bound to the recipient", () => {
  const sql = readFileSync(migration, "utf8");
  assert.match(sql, /alter table public.in_app_notifications enable row level security/i);
  assert.match(sql, /recipient_id = \(select auth.uid\(\)\)/i);
  assert.match(sql, /realtime.topic\(\).*auth.uid\(\)/i);
});

test("the browser can connect to the configured Supabase HTTP and WebSocket origins", async () => {
  const { default: config } = await import("../../next.config.ts");
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    const [{ headers }] = await config.headers();
    const value = headers.find(({ key }) => key === "Content-Security-Policy").value;
    assert.match(value, /connect-src[^;]* https:\/\/example\.supabase\.co wss:\/\/example\.supabase\.co https:\/\/example\.storage\.supabase\.co;/);
    assert.doesNotMatch(value, /wss:\/\/\*/);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
  }
});
