import {attendanceRate} from "../teachers/workspace.ts";
export function attendanceSummary(rows: readonly {status:string}[]) {
  const count=(status:string)=>rows.filter(r=>r.status===status).length;
  const present=count("present"), late=count("late"), absent=count("absent"), excused=count("excused");
  return {present,late,absent,excused,percent:attendanceRate({present,late,absent})};
}
