import { NextResponse } from "next/server";
import { authConfig, sessionClient } from "@/lib/supabase/server";
import { bootstrapOwner } from "@/features/auth/owner-bootstrap";
import { confirmedSignupDestination } from "@/features/auth/signup-continuation";

export async function GET(request: Request) {
  const incoming = new URL(request.url);
  const destination = new URL("/account", process.env.LIVESCHOOL_WEB_ORIGIN ?? incoming.origin);
  const code = incoming.searchParams.get("code");
  const client = await sessionClient(true);
  const config = authConfig();
  if (!code || !client || !config) {
    destination.searchParams.set("message", "callback");
    return NextResponse.redirect(destination);
  }
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error) destination.searchParams.set("message", "callback");
  else if (await bootstrapOwner(data.user) === "failed") destination.searchParams.set("message", "owner");
  else return NextResponse.redirect(new URL(await confirmedSignupDestination(), destination.origin));
  return NextResponse.redirect(destination);
}
