import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { recordIntake } from "./intake-review";

export async function submitTeacherDocuments(request: Request) {
  if (!matchesPrivateUploadOrigin(request)) return new Response(null, { status: 403 });
  if (request.headers.get("content-type")?.split(";")[0] !== "multipart/form-data")
    return new Response(null, { status: 415 });

  // The proxy bounds the entire multipart body. intakeFiles checks the combined file size.
  const form = await request.formData().catch(() => null);
  if (!form || form.get("kind") !== "identity") return new Response(null, { status: 400 });
  const message = await recordIntake("", form);
  return Response.json({ message }, {
    status: message === "تم الحفظ." ? 200 : 422,
    headers: { "Cache-Control": "private, no-store" },
  });
}
