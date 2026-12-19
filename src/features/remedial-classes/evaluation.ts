export type Checkpoint={attempt:string;submitted:string|null;graded:boolean;released:number|null;maximum:number|null;score:number|null};
export type Comparison={id:string;title:string;student:string|null;name:string|null;initial:Checkpoint|null;final:Checkpoint|null;difference:number|null};
export function evaluationStatus(row:Checkpoint|null){
 if(!row?.attempt)return "لم يبدأ";
 if(!row.submitted)return "قيد الحل";
 if(!row.graded)return "مكتمل بانتظار التصحيح";
 if(!row.released||row.score==null||!row.maximum)return "تم التصحيح بانتظار الاعتماد";
 return "معتمد · "+row.score+" من "+row.maximum;
}
export function changeLabel(row:Comparison){
 if(!row.initial?.released||!row.final?.released||!row.initial.maximum||row.final.maximum!==row.initial.maximum||
   row.initial.score==null||row.final.score==null||row.difference==null||!Number.isFinite(row.difference))
   return "المقارنة غير متاحة";
 return (row.difference>0?"تحسن ":row.difference<0?"تراجع ":"لا تغير ")+Math.abs(row.difference)+" نقطة مئوية";
}
