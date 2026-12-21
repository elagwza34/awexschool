export type GradeLink = {grade_id:string; school_system:string; branch:string; academic_year:number};
export type SubjectScope = {
  category?: string; active?: boolean; grade_subjects?: GradeLink[];
};
export type SubjectDetails = SubjectScope & {
  subject_code?:string; name_en?:string; description?:string; languages?:string[];
  position?:number; catalog_revision?:number;
};
export const schoolYear = 2026;
export const subjectFields = "id,name,active,category,grade_subjects(grade_id,school_system,branch,academic_year)" as const;
export const systems = { arabic:"عربي", languages:"لغات" };
export const branches = { common:"مشترك", science:"علمي", math:"علمي رياضة", literary:"أدبي", "language-option":"لغة اختيارية", review:"قيد المراجعة" };

export function fitsGrade(subject: SubjectScope, grade: string, system?:string, branch?:string) {
  if (subject.active === false || !grade) return false;
  return !!subject.grade_subjects?.some(link => link.academic_year === schoolYear &&
    link.grade_id === grade && (!system || link.school_system === system) &&
    link.branch !== "review" && (link.branch === "common" || link.branch === "language-option" || link.branch === branch));
}

export function canTeachGrade(subject: SubjectScope, grade:string) {
  if (subject.active === false) return false;
  const links = subject.grade_subjects?.filter(link => link.academic_year === schoolYear);
  if (!links?.length) return subject.category === "custom" || !subject.category;
  return links.some(link => link.grade_id === grade && link.branch !== "review");
}
