export const fieldNames:Record<string,string>={
 fullName:"الاسم الكامل",displayName:"الاسم التعليمي",phone:"رقم التواصل",birth:"تاريخ الميلاد",official:"الاسم الرباعي الرسمي",
 country:"الدولة",governorate:"المحافظة",city:"المدينة",qualification:"المؤهل",experience:"سنوات الخبرة",
 subject:"التخصص",grades:"الصفوف",bio:"النبذة المهنية",approach:"منهجية التدريس",university:"الجامعة",college:"الكلية",department:"القسم",
 personal:"البيانات الشخصية والتواصل",academic:"المؤهلات والخبرة",specialty:"التخصص والصفوف",teaching:"الملف التعليمي",location:"محل الإقامة",education:"بيانات الدراسة",
};
export const decisions:Record<string,string>={approved:"معتمد",changes:"مطلوب تعديل",rejected:"مرفوض",resubmitted:"أُعيد للمراجعة",pending:"مقدّم للمراجعة",missing:"ناقص",draft:"غير مكتمل"};
export type Values=Record<string,string|string[]|number|null>;
export type Correction={id:number;target:string;fields:string[];decision:string;prior:Values;proposed:Values|null;reason:string;extra:string;recorded_at:string;actor?:string};
export type ReviewState={closed:boolean;values:Values;groups:Record<string,string[]>;history:Correction[];noticeTargets:Record<string,string>};
export type Options={subjects:{id:string;name:string;allowed:string[]}[];grades:{id:string;name:string}[]};
export function openTargets(state:ReviewState){
 return state.history.filter((e,i,all)=>e.decision!=="approved"&&all.findIndex(x=>x.target===e.target)===i);
}
export function targetFields(state:ReviewState,key:string){
 return Object.hasOwn(state.values,key)?[key]:Object.hasOwn(state.groups,key)?state.groups[key]:[];
}
export function currentTarget(state:ReviewState,key:string){
 const fields=targetFields(state,key);
 return state.history.find(e=>e.fields.some(f=>fields.includes(f)));
}
export function requiredFields(profile:boolean,values:Values){
 if(profile)return ["phone","qualification","bio"];
 const fields=["fullName","phone","governorate","qualification","experience","bio","approach","subject","grades"];
 if("birth" in values)fields.push("country","city","birth");
 return fields;
}
export function completeValue(key:string,v:Values[string],profile=false){
 if(Array.isArray(v))return v.length>0&&v.length<=20;
 const text=String(v??"").trim();
 if(!text)return false;
 if(key==="birth")return /^\d{4}-\d{2}-\d{2}$/.test(text)&&Number.isFinite(Date.parse(text))&&new Date(text).toISOString().slice(0,10)===text;
 if(key==="experience")return /^\d+$/.test(text)&&Number(text)<=(profile?32767:70);
 if(key==="phone")return (profile?/^[+]?\d{8,15}$/:/^\d{8,12}$/).test(text);
 if(key==="official")return text.split(/\s+/).length>=4&&!text.includes("@");
 const limits:Record<string,number>={fullName:2,qualification:2,displayName:2,bio:20,approach:profile?1:10};
 return text.length>=(limits[key]??1);
}
export const targetId=(ref:string,key:string)=>"correction-"+ref+"-"+key;
