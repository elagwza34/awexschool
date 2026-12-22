import { grades, stages } from "../src/features/catalog/mock-data";

export const catalog = {
  "/rest/v1/site_settings": [{ social_links: { whatsapp: "https://wa.me/201092400443" } }],
  "/rest/v1/stages": stages.map(({ id, name }) => ({ id, name, image_path: null })),
  "/rest/v1/courses": grades.flatMap(grade => ["languages", "arabic"].flatMap(track => [1, 2].map(index => ({
    id: [grade.id, track, index].join("-"), grade_id: grade.id, track, subject_id: "math",
    title: grade.id === "primary-4" && track === "arabic" && index === 1 ? "أصدقاء الأرقام" : [grade.name, track, index].join(" "),
    description: "Synthetic course", grades: { name: grade.name }, subjects: { name: "الرياضيات" },
    teacher_profiles: null, cover_path: null,
  })))),
  "/rest/v1/subjects": [{ id: "math", name: "الرياضيات",active:true,category:"school",
    grade_subjects:grades.flatMap(grade=>["arabic","languages"].map(school_system=>({
      grade_id:grade.id,school_system,branch:"common",academic_year:2026
    }))) }],
  "/rest/v1/grades": grades.map(({ id, name, stageId }) => ({ id, name, stage_id: stageId, image_path: null })),
};
