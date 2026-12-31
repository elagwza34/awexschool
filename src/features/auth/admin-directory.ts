import "server-only";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export type DirectoryQuery = Partial<Record<"page"|"size"|"sort"|"dir"|"q"|"filter"|"state"|"profile"|"verified"|"from"|"until"|"subject"|"stage"|"application"|"role",string>>;
export type Person = {
  id:string; name:string; email:string|null; phone:string|null; roles:string; state:string;
  registered:string; verified:boolean; last_seen:string|null; subject:string|null; stages:string|null; profile:string|null;
};
const date = (value?:string) => value && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value) ? value : undefined;

export async function directoryPage(tab:string, query:DirectoryQuery) {
  const applications=tab==="applications";
  const size=[10,25,50,100].includes(Number(query.size))?Number(query.size):25;
  const page=/^[1-9]\d{0,5}$/.test(query.page??"")?Number(query.page):1;
  const start=(page-1)*size;
  const sort=["name","id","email","phone","roles","state","registered","verified","last_seen","subject","stages","profile"].find(k=>k===query.sort)??(applications||tab==="reviews"?"registered":"name");
  const ascending=query.dir?query.dir==="asc":!applications;
  const fail={rows:[] as Person[],total:0,error:true,size,page,sort,ascending,subjects:[],stages:[]};
  const db=await sessionClient();
  if(!db||!(await getAccount())?.roles.includes("admin"))return fail;
  const academic=applications||tab==="teacher"||tab==="reviews";
  const focus=(applications||tab==="reviews")&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(query.application??"");
  const str=(v?:string)=>typeof v==="string"?v.slice(0,120):"";
  const filter=query.filter==="pending"?"new":query.filter==="accepted"?"activated":str(query.filter);
  const queue=applications&&!focus&&["new","review","activated"].includes(filter);
  let request=db.rpc(queue?"teacher_application_queue":"admin_people_rows",{
    p_tab:tab,p_query:focus?"":str(query.q),p_filter:applications&&!focus?filter||"all":"",
    p_subject:academic&&!focus?str(query.subject):"",p_stage:academic&&!focus?str(query.stage):"",
  },{count:"exact"});
  if(focus)request=request.eq("id",query.application);
  else {
    if(!applications&&query.state)request=request.eq("state",str(query.state));
    if(tab==="teacher"&&query.profile)request=request.eq("profile",str(query.profile));
    if(tab==="archived"&&query.role&&/^[a-z_]+$/.test(query.role))request=request.like("roles","%"+query.role+"%");
    if(["yes","no"].includes(query.verified??""))request=request.eq("verified",query.verified==="yes");
    const from=date(query.from),until=date(query.until);
    if(from)request=request.gte("registered",from+" 00:00 Africa/Cairo");
    if(until)request=request.lt("registered",new Date(Date.parse(until)+86400000).toISOString().slice(0,10)+" 00:00 Africa/Cairo");
  }
  const [result,subjects,stages]=await Promise.all([
    request.order(sort,{ascending,nullsFirst:false}).order("id").range(focus?0:start,focus?0:start+size-1),
    academic?db.from("subjects").select("id,name").order("name"):null,
    academic?db.from("stages").select("id,name").order("position"):null,
  ]);
  if(result.error||result.count===null||subjects?.error||stages?.error)return fail;
  return {rows:result.data as Person[],total:result.count,error:false,size,page:focus?1:page,sort,ascending,
    subjects:subjects?.data??[],stages:stages?.data??[]};
}
