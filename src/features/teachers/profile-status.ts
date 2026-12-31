export const stepTitles=["البيانات الشخصية","البيانات الأكاديمية","المستندات والمؤهلات","اتفاقية التعاون والمقابل المالي","الاعتماد النهائي وتفعيل الحساب"];
type Review={step:number;decision:string;event_id:number};
type Profile={full_name?:string;subject_id?:string;qualification?:string;experience_years?:number;bio?:string;
 onboarding_details?:{phone?:string;governorate?:string;grades?:string[];approach?:string}};
type Evidence={identity:boolean;agreement:boolean;verified:boolean};
export function profileStatus(profile:Profile|undefined,evidence:Evidence,activated:boolean){
 const info=profile?.onboarding_details;
 const text=(value:unknown,min=1)=>typeof value==="string"&&value.trim().length>=min;
 const missing=[
  [!text(profile?.full_name)&&"الاسم",!text(info?.phone)&&"رقم التواصل",!text(info?.governorate)&&"المحافظة"],
  [!text(profile?.subject_id)&&"التخصص",!info?.grades?.length&&"الصفوف",!text(profile?.qualification,2)&&"المؤهل",
   !(typeof profile?.experience_years==="number"&&profile.experience_years>=0)&&"سنوات الخبرة",
   !text(profile?.bio,20)&&"النبذة المهنية",!text(info?.approach,10)&&"منهجية التدريس"],
  [!evidence.identity&&"لا يتوفر إثبات الاسم الرسمي والهوية وشهادة المؤهل",evidence.identity&&!evidence.verified&&"بانتظار التوثيق النهائي"],
  [!evidence.agreement&&"لا يتوفر إثبات الموافقة على الاتفاقية"],
  [!activated&&"لم يُسجَّل تفعيل الطلب"]
 ].map(group=>group.filter(Boolean).join("، "));
 return {missing,complete:missing.every(value=>!value)};
}
export type ProfileStatus=ReturnType<typeof profileStatus>&{approved?:number};
export function reviewProgress(events:Review[],approved?:number[]){
 const decisions=stepTitles.map((_,index)=>events.filter(e=>e.step===index+1)
  .sort((a,b)=>b.event_id-a.event_id)[0]?.decision);
 const done=decisions.map((decision,index)=>approved?approved.includes(index+1):decision==="approved");
 return {decisions,done,count:done.filter(Boolean).length};
}
