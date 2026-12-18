import { sessionClient } from "@/lib/supabase/server";
import { attendanceMetrics, formatRate } from "@/features/attendance/lib/attendance-metrics";
import { cairoSessionInput } from "@/features/sessions/session-time";
import { shiftCalendarDate } from "@/dashboards/shared/calendar-data";
import { reportingPeriod } from "./activity";

export type ServiceFilters = { from?: string; until?: string; learner?: string };
type Student = { id:string; name:string; eligible:number; present:number; late:number; absent:number;
  due:number; submitted:number; grades:{title:string;score:number;maximum:number;released:string}[] | null };

export async function TeacherServiceReport({group,remedial,filters}:{group?:string;remedial?:string;filters:ServiceFilters}) {
  const end = shiftCalendarDate(cairoSessionInput(new Date()).slice(0,10),1);
  const period = reportingPeriod(filters.from,filters.until,end);
  const db = await sessionClient();
  const result = period && await db?.rpc("teacher_service_report",{
    p_group:group ?? null,p_class:remedial ?? null,p_from:period.from,p_until:period.until,
  });
  const students: Student[] | null = !result?.error && Array.isArray(result?.data) ? result.data : null;
  const selection = filters.learner ? students?.filter(s=>s.id===filters.learner) : students;
  return <section className="space-y-3">
    <h2 className="text-lg font-bold">متابعة الطلاب الحاليين</h2>
    <form className="flex flex-wrap items-end gap-2">
      {group ? <><input type="hidden" name="group" value={group}/><input type="hidden" name="tab" value="students"/></> :
        <input type="hidden" name="class" value={remedial}/>}
      <label className="min-w-0">من<input className="field" type="date" name="from" defaultValue={period?.from} required /></label>
      <label className="min-w-0">حتى بداية يوم<input className="field" type="date" name="until" defaultValue={period?.until} required /></label>
      <label className="min-w-0">الطالب<select className="field" name="learner" defaultValue={filters.learner}>
        <option value="">كل الطلاب</option>{students?.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <button className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground">تطبيق</button>
    </form>
    {!period ? <p role="alert">اختر فترة من يوم إلى ٩٣ يومًا.</p> : !students ? <p role="alert">تعذّر تحميل بيانات المتابعة.</p> :
      !selection?.length ? <p>لا توجد بيانات مطابقة.</p> : <ul className="grid gap-3 md:grid-cols-2">
        {selection.map(s=>{
          const stats = attendanceMetrics(s.present,s.late,s.absent,s.eligible);
          return <li key={s.id} className="soft-card space-y-2 p-4">
            <h3 className="font-bold">{s.name}</h3>
            <p>الحضور {formatRate(stats.attendanceRate)} · اكتمال التسجيل {formatRate(stats.completeness)}</p>
            <p>حاضر في الموعد {s.present} · متأخر {s.late} · غائب {s.absent} · غير مسجل {s.eligible-stats.marked}</p>
            {group && <p>واجبات المجموعة المستحقة خلال الفترة · سلّم {s.submitted} من {s.due}</p>}
            {s.grades?.map((g,i)=><p key={i}>{g.title} · {g.score} من {g.maximum} · {new Date(g.released).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo"})}</p>)}
          </li>;
        })}
      </ul>}
  </section>;
}
