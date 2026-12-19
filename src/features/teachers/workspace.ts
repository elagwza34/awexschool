export type Marks = {present:number;late:number;absent:number};
export type Service = {id:string;name:string};
export type TeachingGroup = Service & {
  course_title?:string; weekday?:number; starts_at_local?:string; timezone?:string;
  member_count?:number; capacity?:number;
};
type GroupScope = {group_id?:string|null};
export type TeacherSession = GroupScope & {id:string;title:string;starts_at:string;ends_at:string;service:string;status:string;pending?:string;execution?:string;substitute?:boolean};
export function sessionPhase(s:TeacherSession,now:number) {
  if(s.status==="cancelled") return "ملغاة";
  if(s.execution) return "تم تأكيد التنفيذ";
  if(s.status==="completed") return "مكتملة";
  if(s.status!=="scheduled") return "غير مصنفة";
  if(now>=Date.parse(s.ends_at)) return "بانتظار إثبات انتهاء الحصة";
  const delta=Date.parse(s.starts_at)-now;
  return delta<=0?"جارية":delta<=900000?"موعد الانضمام متاح":"مجدولة";
}
export type TeacherData = {
  summary: Marks & {students:number;groups:number;classes:number;exams:number;grading:number};
  groups: TeachingGroup[];
  classes: (Service & {starts_on:string;ends_on:string;status:string})[];
  courses:{id:string;title:string;status:string}[];
  sessions: TeacherSession[];
  tasks:(GroupScope & {id:string;title:string;service:string;due_on:string})[];
  exams:(GroupScope & {id:string;title:string;service:string;opens_at:string;closes_at:string})[];
};
export function groupContext(data:TeacherData, id:string) {
  const group=data.groups.find(item=>item.id===id);
  if(!group || group.member_count==null) return null;
  const assigned=(item:GroupScope)=>item.group_id===group.id;
  return {...data,groups:[group],tasks:data.tasks.filter(assigned),exams:data.exams.filter(assigned),
    sessions:data.sessions.filter(assigned)};
}
export function groupSchedule(group:TeachingGroup) {
  const day=["","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت","الأحد"][group.weekday??0];
  if(!day || !group.starts_at_local || !group.timezone) return "الموعد غير محدد";
  return day+" · "+group.starts_at_local.slice(0,5)+" · "+(group.timezone==="Africa/Cairo"?"بتوقيت القاهرة":group.timezone);
}
export type Earning = {id:string;amount:string;course:string;session:string|null;paid:string|null;approved:string|null;reserved:string|null;payout?:string|null};
export function earningTotals(entries:Earning[]) {
  const totals={pending:BigInt(0),available:BigInt(0),reserved:BigInt(0),paid:BigInt(0)};
  for(const e of entries){
    const state=e.paid?"paid":e.reserved?"reserved":e.approved?"available":"pending";
    totals[state]+=BigInt(state==="paid"||state==="reserved"?e.payout??e.amount:e.amount);
  }
  return totals;
}
export function attendanceRate({present,late,absent}:Marks) {
  const total=present+late+absent;
  return total ? Math.round((present+late)*1000/total)/10+"%" : "غير متاح";
}
export function money(minor:bigint) {
  const digits=(minor<BigInt(0)?-minor:minor).toString().padStart(3,"0");
  return (minor<BigInt(0)?"-":"")+digits.slice(0,-2)+"."+digits.slice(-2)+" ج.م";
}
export function outstanding(entries:Earning[]) {
  return entries.reduce((sum,row)=>row.approved&&!row.paid ? sum+BigInt(row.amount) : sum,BigInt(0));
}
const cairo = {timeZone:"Africa/Cairo"};
export function localDate(time:string|Date) {
  return new Intl.DateTimeFormat("en-CA",cairo).format(new Date(time));
}
// Reports use Cairo calendar days. The RPC excludes the upper bound.
export function reportPeriod(start?:string, end?:string, now=new Date()) {
  const day=86400000;
  const current=localDate(now);
  const iso=(value:number)=>new Date(value).toISOString().slice(0,10);
  if(start===undefined&&end===undefined) {
    end=current;
    start=iso(Date.parse(current)-29*day);
  }
  const valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&iso(Date.parse(s))===s;
  if(typeof start!=="string"||typeof end!=="string"||!valid(start)||!valid(end)||start>end||end>current||
    Date.parse(end)-Date.parse(start)>=93*day) return null;
  return {start,end,until:iso(Date.parse(end)+day)};
}
export function timestamp(time:string) {
  return new Intl.DateTimeFormat("ar-EG",{...cairo,dateStyle:"medium",timeStyle:"short"}).format(new Date(time));
}
export function dailySchedule(rows:TeacherSession[],now:Date) {
  const scheduled=rows.filter(row=>row.status==="scheduled");
  return {today:rows.filter(row=>row.status!=="cancelled"&&localDate(row.starts_at)===localDate(now)),
    next:scheduled.filter(row=>Date.parse(row.ends_at)>now.getTime()).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0]};
}
export function minute(value:string) {
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return -1;
  return Number(value.slice(0,2))*60+Number(value.slice(3));
}
