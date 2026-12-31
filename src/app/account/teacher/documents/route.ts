import {submitTeacherDocuments} from "@/features/teachers/submit-teacher-documents";
import {replaceEvidence} from "@/features/teachers/evidence-delivery";
export {previewEvidence as GET} from "@/features/teachers/evidence-delivery";

export function POST(request:Request){
 return new URL(request.url).searchParams.has("replace")?replaceEvidence(request):submitTeacherDocuments(request);
}
