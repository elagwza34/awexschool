export const week=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"];
export const extraFields={
  city:"المدينة أو المركز",birth:"تاريخ الميلاد",gender:"النوع",university:"الجامعة",
  college:"الكلية",department:"القسم",graduation:"سنة التخرج",language:"لغة التدريس",
  format:"نوع التدريس",employment:"أماكن العمل والخبرات السابقة"
};
export function intakeDetails(form:FormData) {
  const read=(name:string)=>String(form.get(name)??"").trim();
  const fields=Object.fromEntries(Object.keys(extraFields).map(key=>[key,read(key)]));
  const {birth,graduation,gender,language,format}=fields;
  const today=new Date().toISOString().slice(0,10);
  if(Object.entries(fields).some(([key,v])=>v.length>(key==="employment"?1000:120))||
    (birth&&(!/^\d{4}-\d\d-\d\d$/.test(birth)||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth||birth>=today))||
    (graduation&&(!/^\d{4}$/.test(graduation)||graduation>today.slice(0,4)||(birth&&graduation<birth.slice(0,4))))||
    !["","ذكر","أنثى"].includes(gender)||!["","عربي","لغات","كلاهما"].includes(language)||
    !["","فردي","جماعي","كلاهما"].includes(format))return null;
  const availability:string[]=[];
  for(const [i,day] of week.entries()){
    const start=read("start"+i),end=read("end"+i);
    if(!start&&!end) continue;
    if(![start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||end<=start)return null;
    availability.push(day+" "+start+" – "+end);
  }
  const additional=form.getAll("extraSubject").map(value=>{
    const subject=String(value);
    return {subject,grades:[...new Set(form.getAll("extraGrades:"+subject).map(String))]};
  });
  if(new Set([read("subject"),...additional.map(a=>a.subject)]).size!==additional.length+1||
    additional.some(a=>!a.subject||a.subject.length>160||!a.grades.length||a.grades.length>20||a.grades.some(g=>!g||g.length>160)))return null;
  return {...fields,availability,additional};
}

export function draftValues(form:FormData){
  const values:Record<string,string[]>={};
  const allowed=new Set(["name","fullName","phone","governorate","qualification","experience","bio","approach","video","subject","grades","extraSubject",...Object.keys(extraFields)]);
  for(const [key,value] of form){
    if(typeof value!=="string"||value.length>2048||(!allowed.has(key)&&!/^(start|end)[0-6]$/.test(key)&&!/^extraGrades:.{1,160}$/.test(key)))continue;
    (values[key]??=[]).push(value);
  }
  return JSON.stringify(values).length<=24000?values:null;
}
