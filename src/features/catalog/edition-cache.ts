import "server-only";
import { revalidatePath } from "next/cache";

export function refreshEditionPages() {
  for (const path of ["/admin/catalog", "/teacher/courses", "/courses", "/student", "/student/courses"]) revalidatePath(path);
  revalidatePath("/courses/[id]", "page");
}
