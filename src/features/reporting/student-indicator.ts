export type IndicatorPolicy={revision:number;attendance:number;lessons:number;minimum_coverage:number;risk_below:number;enabled:boolean};
type Lessons={total_lessons:number;completed_lessons:number};
type Period={present:number;absent:number;late:number;excused:number;pending:number};
const count=(x:number)=>Number.isSafeInteger(x)&&x>=0;

export function studentIndicator(policy:IndicatorPolicy,lessons:Lessons[]|null,periods:Period[]|null){
  if(!policy?.enabled||![policy.attendance,policy.lessons,policy.minimum_coverage,policy.risk_below].every(n=>count(n)&&n<=100)
    ||policy.minimum_coverage===0||policy.attendance+policy.lessons!==100)return null;
  let score=0;
  if(policy.lessons){
    if(!lessons?.length||lessons.some(r=>!count(r.total_lessons)||!count(r.completed_lessons)
      ||!r.total_lessons||r.completed_lessons>r.total_lessons))return null;
    score+=policy.lessons*lessons.reduce((s,r)=>s+r.completed_lessons,0)/lessons.reduce((s,r)=>s+r.total_lessons,0);
  }
  if(policy.attendance){
    if(!periods?.length)return null;
    let attended=0,absent=0,resolved=0,pending=0;
    for(const row of periods){
      if(![row.present,row.late,row.absent,row.excused,row.pending].every(count))return null;
      attended+=row.present+row.late;
      absent+=row.absent;
      resolved+=row.present+row.late+row.absent+row.excused;
      pending+=row.pending;
    }
    if(!attended&&!absent||resolved*100<(resolved+pending)*policy.minimum_coverage)return null;
    score+=policy.attendance*attended/(attended+absent);
  }
  return {score:Math.round(score*100)/100,needsSupport:score<policy.risk_below};
}
