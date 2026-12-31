import {citiesFor} from "./teaching-locations.ts";

export function teacherDates(today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Cairo"}).format(new Date())){
  const [year,month,day]=today.split("-").map(Number);
  const cutoff=new Date(Date.UTC(year-41,month-1,day));
  if(cutoff.getUTCMonth()===month-1)cutoff.setUTCDate(day+1);
  const yesterday=new Date(Date.UTC(year,month-1,day-1));
  return {year,earliest:cutoff.toISOString().slice(0,10),latest:yesterday.toISOString().slice(0,10)};
}

export function teacherInputError(form:FormData,today?:string){
  const {earliest,latest}=teacherDates(today);
  const birth=String(form.get("birth")??"");
  if(!/^\d{4}-\d\d-\d\d$/.test(birth)||!Number.isFinite(Date.parse(birth))||
    new Date(birth).toISOString().slice(0,10)!==birth||birth>latest)return "أدخل تاريخ ميلاد صحيحًا.";
  if(birth<earliest)return "يشترط ألا يزيد العمر على ٤٠ سنة.";
  if(!/^[0-9]{8,12}$/.test(String(form.get("phone")??"")))return "رقم الهاتف من ٨ إلى ١٢ رقمًا فقط.";
  if(form.getAll("subject").length!==1||!form.get("subject")||form.has("extraSubject")||
    Array.from(form.keys()).some(key=>key.startsWith("extraGrades:")))return "اختر مادة واحدة فقط.";
  const cities=citiesFor(String(form.get("country")),String(form.get("governorate")));
  const city=String(form.get("city")??"");
  const other=String(form.get("otherCity")??"").trim();
  if(!cities.length||!(city==="other"?other.length>=2&&other.length<=80:cities.includes(city)))return "اختر الدولة والمحافظة والمدينة.";
  return "";
}

export const week=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"];
export const extraFields={
  country:"الدولة",city:"المدينة أو المركز",birth:"تاريخ الميلاد",gender:"النوع",university:"الجامعة",
  college:"الكلية",department:"القسم",graduation:"سنة التخرج",language:"لغة التدريس",
  format:"نوع التدريس",employment:"أماكن العمل والخبرات السابقة"
};
export function intakeDetails(form:FormData,today?:string) {
  if(teacherInputError(form,today))return null;
  const read=(name:string)=>String(form.get(name)??"").trim();
  const fields=Object.fromEntries(Object.keys(extraFields).map(key=>[key,read(key)]));
  if(fields.city==="other")fields.city=read("otherCity");
  const {birth,graduation,gender,language,format}=fields;
  const {year}=teacherDates(today);
  if(Object.entries(fields).some(([key,v])=>v.length>(key==="employment"?1000:120))||
    (graduation&&(!/^\d{4}$/.test(graduation)||Number(graduation)>year||(birth&&graduation<birth.slice(0,4))))||
    !["","ذكر","أنثى"].includes(gender)||!["","عربي","لغات","كلاهما"].includes(language)||
    !["","فردي","جماعي","كلاهما"].includes(format))return null;
  const availability:string[]=[];
  for(const [i,day] of week.entries()){
    const start=read("start"+i),end=read("end"+i);
    if(!start&&!end) continue;
    if(![start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||end<=start)return null;
    availability.push(day+" "+start+" – "+end);
  }
  // The existing RPC expects an array even for a single-subject application.
  return {...fields,availability,additional:[]};
}

export function draftValues(form:FormData){
  const values:Record<string,string[]>={};
  const allowed=new Set(["official","applicationRef","name","fullName","phone","governorate","qualification","experience","bio","approach","video","subject","grades","otherCity",...Object.keys(extraFields)]);
  for(const [key,value] of form){
    if(typeof value!=="string"||value.length>2048||(!allowed.has(key)&&!/^(start|end)[0-6]$/.test(key)))continue;
    (values[key]??=[]).push(value);
  }
  return JSON.stringify(values).length<=24000?values:null;
}
