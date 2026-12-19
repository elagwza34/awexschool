import {readIntakeEvidence} from "@/features/teachers/intake-review";

export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  const file=await readIntakeEvidence(params.get("kind")??"",params.get("id")??"",params.get("item")??"");
  if(!file||!["jpg","pdf","txt"].includes(file.ext))return new Response(null,{status:404});
  return new Response(new Uint8Array(Buffer.from(file.body,"base64")),{
    headers:{"Cache-Control":"private, no-store","Content-Type":"application/octet-stream",
      "Content-Disposition":"attachment; filename=teacher-document."+file.ext,"X-Content-Type-Options":"nosniff"}
  });
}
