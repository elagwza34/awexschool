export const directoryTabs = [
  { key: "student", label: "الطلاب" },
  { key: "teacher", label: "المدرسون" },
  { key: "parent", label: "أولياء الأمور" },
  { key: "admin", label: "المشرفون" },
  { key: "archived", label: "الأرشيف" },
];
export const structureTabs = [
  { key: "stages", label: "المراحل التعليمية" },
  { key: "grades", label: "الصفوف الدراسية" },
  { key: "subjects", label: "المواد الدراسية" },
];
export const studentViews = {
  accounts: "الحسابات",
  registrations: "طلبات التسجيل",
  changes: "طلبات تعديل البيانات",
  guardians: "ربط أولياء الأمور",
  closures: "طلبات إغلاق الحساب",
};
export const teacherNavLinks = [
  { id: "accounts", href: "/admin/people?tab=teacher", label: "الحسابات والملفات" },
  { id: "applications", href: "/admin/people?tab=teacher&view=applications", label: "طلبات التقديم" },
  { id: "reviews", href: "/admin/people?tab=teacher&view=reviews", label: "تعديلات الملف والتخصصات" },
  { id: "cooperation", href: "/admin/people?tab=teacher&view=cooperation", label: "إنهاء التعاون" },
  { id: "finance", href: "/finance?tab=operations", label: "المستحقات" },
] as const;
export const attendanceSections = [
  { key: "rules", label: "قواعد الحضور والأعذار" },
  { key: "sessions", label: "الحصص" },
  { key: "students", label: "الطلاب" },
  { key: "teachers", label: "المدرسون" },
  { key: "reports", label: "التقارير" },
];
export const examSections = [
  { key: "overview", label: "نظرة عامة" },
  { key: "exams", label: "إدارة الاختبارات" },
  { key: "grading", label: "التصحيح والنتائج" },
  { key: "reports", label: "التقارير" },
];
export const financeSections = [
  { key: "overview", label: "نظرة عامة" },
  { key: "orders", label: "طلبات اشتراكات" },
  { key: "claims", label: "طلبات دفع" },
  { key: "reports", label: "تقارير مالية" },
  { key: "operations", label: "عمليات مباشرة" },
];

export const catalogSections = [
  {key:"courses",label:"المقررات"}, {key:"review",label:"مقررات قيد المراجعة"},
  {key:"archived",label:"مقررات مؤرشفة"}, {key:"enrollments",label:"طلبات الالتحاق"}
];
export const tracks = [{key:"arabic",label:"عربي"},{key:"languages",label:"لغات"}];
const schedule = [{key:"calendar",label:"الجدول الأسبوعي"},{key:"sessions",label:"إدارة الحصص"}];
const groups = [{key:"groups",label:"المجموعات"},{key:"requests",label:"طلبات الانضمام"},{key:"allocation",label:"توزيع الطلاب"}];

export type Destination = {label:string; href:string; active?:boolean; children?:Destination[]};
type Option = {key:string; label:string};
type Query = Pick<URLSearchParams,"get"|"toString">;

export function dashboardSections(parent:string,role:string,roles:readonly string[],path:string,q:Query,hash:string):Destination[] {
  const admin=role==="admin" && roles.includes("admin");
  const here=path===parent;
  const tab=q.get("tab");
  const view=q.get("view");
  function list(options:Option[],value:string|null,href:(key:string)=>string, fallback=options[0]?.key, enabled=here){
    const selected=options.find(o=>o.key===value)?.key??fallback;
    return options.map(({key,label})=>({label,href:href(key),active:enabled&&key===selected}));
  }
  function target(key:string,keep:string[]=[]){
    const params=new URLSearchParams({tab:key});
    if(here)for(const name of keep){
      const value=q.get(name);
      if(value!==null)params.set(name,value);
    }
    return parent+"?"+params;
  }
  if(!roles.includes(role))return [];
  if(admin)switch(parent){
    case "/admin/people":
      return list(directoryTabs,tab,key=>target(key)).map((link,i)=>{
        const key=directoryTabs[i].key;
        if(key==="student")return {...link,children:list(Object.entries(studentViews).map(([key,label])=>({key,label})),
          view,id=>link.href+"&view="+id,"accounts",link.active)};
        if(key==="teacher")return {...link,children:list(teacherNavLinks.map(t=>({key:t.id,label:t.label})),view,
          id=>teacherNavLinks.find(t=>t.id===id)!.href,"accounts",link.active)};
        return link;
      });
    case "/admin/structure":return list(structureTabs,tab,key=>target(key));
    case "/admin/groups":return list(groups,tab,key=>key==="groups"?parent:target(key));
    case "/admin/catalog":
      return list(catalogSections,tab,key=>key==="courses"?parent:target(key)).map((link,i)=>i?link:{
        ...link,children:list(tracks,q.get("track"),key=>parent+"?track="+key,"arabic",link.active)
      });
    case "/admin/schedule":return list(schedule,tab,key=>target(key));
    case "/admin/attendance":{
      const period=here&&["today","last7"].includes(q.get("period")??"")?q.get("period"):"last30";
      return list(attendanceSections,path.startsWith(parent+"/sessions/")?"sessions":tab,key=>target(key)+"&period="+period+"&page=1","sessions",here||path.startsWith(parent+"/sessions/"));
    }
    case "/admin/service":return [{label:"صندوق المحادثات",href:"/messages"},{label:"تقارير العمليات",href:"/reports?domain=operations"}];
  }
  if(parent==="/exam-management"&&(admin||role==="manager")){
    const allowed=admin?[...examSections,{key:"permissions",label:"تفويض الصلاحيات"}]:examSections.filter(t=>["overview","reports"].includes(t.key));
    return list(allowed,tab,key=>target(key,["version","attempt","bank"]));
  }
  if(parent==="/finance"){
    const staff=admin||role==="manager"||role==="customer_service";
    const customer=role==="parent"||roles.includes("student")||roles.includes("parent");
    if(!staff&&role!=="parent")return [];
    const allow:Record<string,boolean>={overview:true,orders:customer,claims:staff,reports:admin||role==="manager",operations:admin||staff&&customer};
    return list(financeSections.filter(t=>allow[t.key]),tab,key=>target(key,["from","until"]),"overview",here&&!(role==="parent"&&q.get("student")!==null));
  }
  if(role==="student"&&parent==="/student/courses")
    return list([{key:"current",label:"الحالية"},{key:"previous",label:"السابقة"}],view,key=>key==="current"?parent:parent+"?view=previous");
  if(role==="student"&&parent==="/account")
    return [{label:"المدفوعات",href:"/account?portal=student#payments",active:here&&hash==="#payments"}];
  if(role==="teacher"&&parent==="/teacher/assignments"){
    const query=here&&q.toString()?"?"+q.toString():"";
    return list([{key:"homework",label:"الواجبات"},{key:"exams",label:"الاختبارات"}],hash.slice(1),key=>parent+query+"#"+key);
  }
  return [];
}
