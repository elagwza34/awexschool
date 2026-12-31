export const documentNames:Record<string,string>={photo:"الصورة الشخصية",cv:"السيرة الذاتية",card:"صورة بطاقة الهوية",degree:"شهادة المؤهل",experienceProof:"شهادات الخبرة",training:"شهادات الدورات"};
export const actions:Record<string,string>={submitted:"مرفوع · قيد المراجعة",approved:"معتمد",rejected:"مرفوض",replace:"مطلوب استبداله"};
export type Attachment={name?:string;ext:string;size:number};
export type EvidenceEvent=Partial<Attachment>&{id:number;action:string;reason:string;item:string;date:string;reviewer?:string};
export type Onboarding={revision?:string;approved?:number[];activated?:boolean;files:Record<string,Attachment>;events:EvidenceEvent[];answers?:{id:number;answer:string;date:string}[];steps:{step:number;id:number;request?:string;decision:string;date:string}[];notifications:{id:string;key:string;date:string;unread:boolean}[]};
export function outstanding(state?:Onboarding){
 return Object.keys(state?.files??{}).filter(key=>{
  const latest=state?.events.find(e=>e.item===key);
  return latest&&latest.action!=="approved";
 });
}
export function requirements(official:boolean,card:boolean,degree:boolean,agree:boolean){
 const rows=[["الاسم الرباعي",official],["بطاقة الهوية",card],["شهادة المؤهل",degree],["الموافقة على الاتفاقية",agree]] as const;
 return {rows,percent:rows.filter(([,done])=>done).length*100/rows.length};
}
