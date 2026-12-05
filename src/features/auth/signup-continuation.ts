import "server-only";

import { cookies } from "next/headers";

const applicantReturnCookie = "liveschool-teacher-applicant-return";

export async function rememberApplicantSignup() {
  (await cookies()).set(applicantReturnCookie, "1", {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 3600,
  });
}

export async function confirmedSignupDestination() {
  const jar = await cookies();
  if (!jar.has(applicantReturnCookie)) return "/account?from=login";
  jar.delete(applicantReturnCookie);
  return "/teachers/apply";
}
