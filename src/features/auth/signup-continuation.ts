import "server-only";

import { cookies } from "next/headers";

export async function confirmedSignupDestination(applicant = false) {
  // Old signup sessions may still have this marker. Only the authenticated
  // account and the database role checks determine the dashboard.
  const jar = await cookies();
  const legacyMarker = "liveschool-teacher-applicant-return";
  if (jar.has(legacyMarker)) jar.delete(legacyMarker);
  return applicant ? "/account/teacher" : "/account?from=login";
}
