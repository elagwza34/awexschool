import {attendanceRate} from "../teachers/workspace.ts";
export function attendanceSummary(rows: readonly {status:string}[]) {
  const count=(status:string)=>rows.filter(r=>r.status===status).length;
  const present=count("present"), late=count("late"), absent=count("absent"), excused=count("excused");
  return {present,late,absent,excused,percent:attendanceRate({present,late,absent})};
}

export function officialAttendance(value:unknown) {
  if(!value || typeof value!=="object") return null;
  const {present,late,absent,excused,eligible}=value as Record<string,number>;
  if(![present,late,absent,excused,eligible].every(n=>Number.isSafeInteger(n)&&n>=0)) return null;
  const resolved=present+late+absent+excused;
  if(resolved>eligible)return null;
  return {present,late,absent,excused,eligible,resolved,
    percent:attendanceRate({present,late,absent}),
    completion:eligible?Math.round(resolved*10000/eligible)/100+"%":"غير متاح"};
}
