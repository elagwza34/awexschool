export type FollowupRules={attendance?:number|null;homework?:number|null;exam?:number|null;version?:number};
export type LearningRecord={present:number;late:number;absent:number;excused?:number;eligible:number;submitted:number;due:number;grades:{score:number;maximum:number;title:string}[]|null};
export function followupReasons(row:LearningRecord,policy:FollowupRules) {
  const reasons:string[]=[];
  const marked=row.present+row.late+row.absent;
  if(policy.attendance!=null && marked>0 && marked+(row.excused??0)===row.eligible &&
    100*(row.present+row.late)<policy.attendance*marked) reasons.push("الحضور أقل من "+policy.attendance+"٪");
  if(policy.homework!=null && row.due>0 && row.submitted*100<policy.homework*row.due)
    reasons.push("تسليم الواجبات أقل من "+policy.homework+"٪");
  if(policy.exam!=null) for(const g of row.grades??[]) {
    if(g.maximum>0 && g.score!=null && g.score*100<policy.exam*g.maximum)
      reasons.push(g.title+" أقل من "+policy.exam+"٪");
  }
  return reasons;
}
