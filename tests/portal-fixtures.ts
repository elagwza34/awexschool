import { startingSessions } from "./legacy-sessions";
import { teacherNavigation as teacherSections } from "../src/features/auth/teacher-sections";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

import { catalog } from "./portal-catalog-fixture";
import { calendarWeekStart, shiftCalendarDate } from "../src/dashboards/shared/calendar-data";
let sixCourses=false;
let calendarStart:string|undefined;
import { subjects, teachers } from "../src/features/catalog/mock-data";

function publicTeacherId(slug:string) {
  const index=teachers.findIndex(teacher=>teacher.id===slug);
  if(index<0) throw Error("Unknown fixture teacher");
  return "60000000-0000-4000-8000-"+String(index+1).padStart(12,"0");
}
let pagedDirectory = false;
const publicDirectory=teachers.map(teacher=>({
  user_id:publicTeacherId(teacher.id),full_name:teacher.name,subject_id:teacher.subjectId,
  subjects:subjects.find(s=>s.id===teacher.subjectId),
  qualification:teacher.title,experience_years:teacher.experience,bio:teacher.bio,
  portrait_path:`/teachers/${teacher.id}.webp`,
}));
import { catalogJourneys } from "./catalog-journeys";

const applicant = {
  id: "11111111-1111-4111-8111-111111111111", email: "applicant@example.test",
  email_confirmed_at: "2026-11-30T12:00:00Z", aud: "authenticated", role: "authenticated",
  app_metadata: {}, user_metadata: {},
};
let portal: { displayName?: string; role: string; active: boolean; teacherParent?: boolean; parentPending?: boolean; proof?:boolean; handoff?:boolean } | undefined;
async function mockPortalEvents(page: import("@playwright/test").Page, onJoin?: (refresh: () => void) => void) {
    const api="http://127.0.0.1:54321/rest/v1/";
    for (const path of ["in_app_notifications**","rpc/messaging_thread_list","rpc/messaging_tickets","rpc/messaging_contact_list","rpc/my_thread_controls"]) {
      await page.route(api+path,route=>route.fulfill({
        json:[],
        headers:path.startsWith("in_app_notifications")
          ? {"content-range":"*/0","access-control-expose-headers":"content-range"} : {},
      }));
    }
    await page.routeWebSocket("ws://127.0.0.1:54321/realtime/v1/websocket**",socket=>{
      socket.onMessage(raw=>{
        const [joinRef,ref,topic,event,payload]=JSON.parse(raw.toString());
        if (event === "phx_join" && topic === "realtime:liveschool:inbox:" + sessionUser.id) {
          onJoin?.(() => socket.send(JSON.stringify([joinRef,null,topic,"broadcast",{type:"broadcast",event:"refresh",payload:{}}])));
        }
        const changes = event==="phx_join" ? payload.config?.postgres_changes ?? [] : [];
        socket.send(JSON.stringify([joinRef,ref,topic,"phx_reply",{status:"ok",response:{
          postgres_changes:changes.map((change:object,id:number)=>({...change,id}))
        }}]));
      });
    });
}
let combinedFixture = false;
let stagedFixture=false;
let planFixture = false;
let sessionBooking = false;
let settledReceipt: Record<string,unknown> | undefined;
const examId = "20000000-0000-4000-8000-000000000001";
const attemptId = "20000000-0000-4000-8000-000000000002";
const fixtureAttempt = {
  id: attemptId, title: "اختبار تجريبي", instructions: "اختر الإجابة", submitted_at: null,
  server_time: "2026-12-16T10:00:00Z", deadline: "2026-12-16T11:00:00Z",
  questions: [{ number: 1, prompt: "اختر إجابة واحدة", kind: "single", options: ["خيار أول", "خيار ثان"], points: 1, sequence: null, response: null }],
};
const family = ["30000000-0000-4000-8000-000000000001", "30000000-0000-4000-8000-000000000002"]
  .map((student_id, i) => ({ student_id, profiles: { display_name: "Learner " + (i + 1), status: "active" } }));
let linked = family;
let indicatorFixture: "off" | "lessons" | "incomplete" = "off";
let financeOrder: Record<string, unknown> | undefined;
let statementUnavailable = false;
let complaintFixture=false;
let householdFixture=false;
let familyChoice:string|null=null;
let overviewFixture = false;
let teachingFixture = false;
let bankFixture: {id:string;title:string;questions:unknown[]} | undefined;
let savedEdition: {id:string;course_id:string;state:string;title:string;description:string;units:unknown[];sequential:boolean} | undefined;
let editionWrites=0;
let extraTeachingGroups = 0;
let requiresFactor=false;
let googleFixture = false;
let applicationState:"pending"|"accepted"|"rejected"|"unrelated"="pending";
let savedTeacherDraft:Record<string,string[]>|null=null;
const googleSubmissions: string[]=[];
const googleUser = { ...applicant, identities: [{provider:"google",identity_data:{email:applicant.email,email_verified:true,full_name:"Test Applicant"}}] };
const enrollmentFilters: string[] = [];
let reportWindow: { p_from: string; p_until: string } | undefined;
const rpcCalls: string[] = [];
let bookingFixture = false;
let refundFixture = false;
let moderationFixture = false;
type StaffFixture = {id:string; email:string; role?:string};
let createdStaff: StaffFixture[]|undefined;
type Homework = {
  id: string; group_id: string; course_id: string; title: string; instructions: string;
  due_on: string; archived_at: null; allow_late: boolean; service: string;
};
let homework: Homework | undefined;
const assignmentActors = {
  student: family[1].student_id, parent: "40000000-0000-4000-8000-000000000001",
  admin: "40000000-0000-4000-8000-000000000002",
};
const dashboardActors = {
  ...assignmentActors,
  teacher: applicant.id,
  manager: "40000000-0000-4000-8000-000000000003",
  support: "40000000-0000-4000-8000-000000000004",
  customer_service: "40000000-0000-4000-8000-000000000005",
};
let reviewNavigation = false;
const privateUploads = new Map<string, Buffer>();
const uploadedMessages: { id: string; mine: boolean; body: string; asset: string; created_at: string }[] = [];
let attachmentSession = false;
export function checkedFilePermission() {
  return rpcCalls.includes("can_submit_file");
}
export async function openAttachmentThread(page: import("@playwright/test").Page) {
  if (!fixtures.listening || portal?.role !== "student") throw Error("Expected isolated student");
  attachmentSession = true;
  rpcCalls.length = 0;
  const api = "http://127.0.0.1:54321/rest/v1/rpc/";
  await page.route(api + "messaging_thread_list", route => route.fulfill({
    json: [{ id: examId, kind: "direct", title: "الإدارة", unread: 0 }],
  }));
  await page.route(api + "thread_files", route => {
    const {p_thread} = route.request().postDataJSON();
    return route.fulfill({json: p_thread === examId ? uploadedMessages : []});
  });
  await page.route(api + "mark_message_thread_read", route => route.fulfill({json: true}));
  await page.route(api + "my_message_held", route => route.fulfill({json: false}));
  // NextURL canonicalizes 127.0.0.1 to localhost. Use that browser origin for
  // multipart uploads so the native Origin header matches the route URL.
  const origin = "http://localhost:3101";
  await signInFixture(page, origin);
  await page.goto(origin + "/messages?thread=" + examId);
}
let sessionUser = applicant;
let catalogFixture=false;
let checkTracks=false;
// WebKit cannot fulfil an intercepted navigation with a 3xx response.
// Keep the real redirect semantics using a single-use HTTP server on loopback.
async function redirectFixture(route:import("@playwright/test").Route,location:string){
  if(new URL(location).hostname!=="127.0.0.1")throw Error("Loopback callback required");
  if(test.info().project.use.browserName!=="webkit")return route.fulfill({status:302,headers:{location}});
  const server=createServer((_request,response)=>{
    response.writeHead(302,{location,connection:"close"});
    response.end();
    server.close();
  });
  await new Promise<void>((resolve,reject)=>{
    server.once("error",reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  const address=server.address();
  if(!address||typeof address==="string")throw Error("Missing loopback address");
  const timeout=setTimeout(()=>server.close(),10000);
  timeout.unref();
  server.once("close",()=>clearTimeout(timeout));
  await route.continue({url:"http://127.0.0.1:"+address.port+"/callback"});
}

const fixtures = createServer((request, response) => {
  const { pathname: path, searchParams } = new URL(request.url ?? "/", "http://127.0.0.1");
  if (process.env.INTERACTION_DB_RUN && portal?.role===process.env.INTERACTION_AGENT && sessionUser.id===applicant.id &&
      ["/rest/v1/support_requests","/rest/v1/rpc/update_assigned_service_request","/rest/v1/rpc/service_escalation_targets"].includes(path)) {
    void import("./interaction-service.mjs").then(({serviceBridge})=>serviceBridge(request,response));
    return;
  }
  if(path==="/auth/v1/authorize" && searchParams.get("provider")==="google"){
    const google=new URL("https://accounts.google.com/o/oauth2/v2/auth");
    google.searchParams.set("client_id","1234-loopback.apps.googleusercontent.com");
    google.searchParams.set("redirect_uri","http://127.0.0.1:54321/auth/v1/callback");
    response.writeHead(302,{location:google.href});response.end();return;
  }
  if(catalogFixture && ["/rest/v1/subjects","/rest/v1/stages","/rest/v1/grades","/rest/v1/courses"].includes(path)){
    if(path.endsWith("/courses")) {
      response.writeHead(503,{"Content-Type":"application/json"});
      response.end(JSON.stringify({message:"catalog unavailable"}));return;
    }
    const rows = path.endsWith("/subjects") ? ["math","science","robotics"].map((id,i)=>({
      id,subject_code:id,name:["الرياضيات","العلوم","الروبوتات"][i],name_en:["Mathematics","Science","Robotics"][i],
      category:i===2?"extra":"school",active:true,position:i,languages:["ar"],catalog_revision:0,
      grade_subjects:i===2?[]:[{grade_id:i===0?"primary-1":"primary-4",school_system:"arabic",branch:"common",academic_year:2026},...(i===1?[{grade_id:"primary-4",school_system:"languages",branch:"common",academic_year:2026}]:[])]
    })) : path.endsWith("/stages")?[{id:"primary",name:"الابتدائية"}]:path.endsWith("/grades")?
      [{id:"primary-1",name:"الأول",stage_id:"primary"},{id:"primary-4",name:"الرابع",stage_id:"primary"}]:[];
    response.writeHead(200,{"Content-Type":"application/json"});
    response.end(JSON.stringify(rows));return;
  }
  if (attachmentSession && portal?.role === "student" && portal.active && path.startsWith("/storage/v1/object/")) {
    const key = path.split("/portal-private/")[1];
    if (!key?.startsWith(sessionUser.id + "/")) return void response.writeHead(403).end();
    if (request.method === "POST" && request.headers.apikey === "liveschool-fixture-server-only") {
      const parts: Buffer[] = [];
      request.on("data", chunk => parts.push(chunk));
      request.on("end", async () => {
        const bytes = Buffer.concat(parts);
        const type = request.headers["content-type"] ?? "";
        if (type.startsWith("multipart/form-data")) {
          const upload = await new Response(bytes, {headers: {"Content-Type":type}}).formData().catch(() => null);
          const file = upload?.get("");
          if (!(file instanceof File)) return void response.writeHead(400).end();
          privateUploads.set(key, Buffer.from(await file.arrayBuffer()));
        } else privateUploads.set(key, bytes);
        response.writeHead(200, {"Content-Type":"application/json"}).end(JSON.stringify({Key:key}));
      });
    } else if (request.method === "GET" && path.includes("/authenticated/") &&
        uploadedMessages.some(message => message.asset === key)) {
      response.writeHead(200).end(privateUploads.get(key));
    } else response.writeHead(403).end();
    return;
  }
  if(createdStaff && portal?.role==="admin" && request.headers.apikey==="liveschool-fixture-server-only" &&
    (path==="/auth/v1/admin/users" || path==="/rest/v1/rpc/assign_created_account_role")){
    const directory=createdStaff;
    response.setHeader("Content-Type","application/json");
    if(request.method==="GET" && path==="/auth/v1/admin/users"){
      response.end(JSON.stringify({users:directory.map(({id,email})=>({id,email}))}));
      return;
    }
    if(request.method!=="POST"){response.writeHead(405).end();return;}
    let json="";
    request.on("data",chunk=>{json+=chunk;});
    request.on("end",()=>{
      const body=JSON.parse(json);
      if(path==="/auth/v1/admin/users"){
        if(directory.some(row=>row.email===body.email)){
          response.writeHead(422).end(JSON.stringify({message:"Duplicate account"}));
          return;
        }
        const entry={id:crypto.randomUUID(),email:body.email};
        directory.push(entry);
        response.end(JSON.stringify(entry));
      }else{
        const entry=directory.find(row=>row.id===body.account_id&&!row.role);
        if(!entry||!["manager","support","customer_service"].includes(body.assigned_role)){
          response.end("false");return;
        }
        entry.role=body.assigned_role;
        response.end("true");
      }
    });
    return;
  }
  const secondCourse = catalog["/rest/v1/courses"][1].id;
  const responses: Record<string, unknown> = {
    "/auth/v1/user": googleFixture?googleUser:sessionUser,
    "/rest/v1/account_roles": portal?.teacherParent ? [{role_code:"teacher"},{role_code:"parent"}] : portal ? [{ role_code: portal.role }] : [],
    "/rest/v1/profiles": googleFixture&&googleSubmissions.includes("apply")?[{user_id:applicant.id,status:"active",display_name:"Test Applicant"}]:portal ? [{ user_id: sessionUser.id, created_at: "2026-12-01T08:00:00Z", display_name: portal.displayName ?? "Fixture", status: portal.active ? "active" : "disabled" }] : [],
    "/rest/v1/support_requests": [{
      id: examId, created_at: "2026-12-01T08:00:00Z", title: "طلب مسند للتجربة", details: "متابعة", status: "new", contact_name: "QA",
      contact_email: "staff@example.test", support_replies: [], escalated_manager_id: null,
    }],
    "/rest/v1/support_request_activity": [],
    ...catalog,
    "/rest/v1/teacher_profiles": portal ? [{ full_name: "QA Teacher", qualification: "Fixture", portrait_path: null }]
      : publicDirectory.filter(t=>!searchParams.has("user_id")||searchParams.get("user_id")==="eq."+t.user_id),
    "/rest/v1/course_editions": portal?.role === "admin" ? [{
      id: examId, course_id: secondCourse, revision: 1, title: "مقرر تجريبي", state: "review",
      description: "وصف المقرر", units: [{ title: "الأعداد", lessons: [{ title: "الجمع", body: "واحد زائد واحد" }] }],
    }] : [],
    "/rest/v1/learning_groups": [],
    "/rest/v1/guardian_links": portal?.role === "parent" ? linked : [],
    "/rest/v1/course_enrollments": family.map(({ student_id, profiles }, i) => ({
      student_id, student: profiles, course_id: householdFixture&&i===1?attemptId:catalog["/rest/v1/courses"][i].id,
      requester_id: applicant.id, status: "active",
    })),
  };
  if (path === "/rest/v1/courses" && searchParams.has("slug")) {
    const publishedPhysics = searchParams.get("slug") === "eq.physics-secondary-2"
      && searchParams.get("status") === "eq.published";
    const ownCourse = portal?.role==="teacher" && searchParams.get("slug")==="eq.my-physics";
    responses[path] = ownCourse ? [{...catalog["/rest/v1/courses"][0],id:examId,teacher_profiles:{user_id:sessionUser.id,full_name:"مدرس تجريبي",portrait_path:null}}] : publishedPhysics ? [{
      ...catalog["/rest/v1/courses"][0],
      id: examId, subject_id: "physics", subjects: { name: "الفيزياء" },
      grade_id: "secondary-2", grades: { name: "الثاني الثانوي" },
      title: "فيزياء", teacher_profiles: publicDirectory.find(t => t.user_id === publicTeacherId("khaled-ibrahim")),
    }] : [];
  }
  if (sessionBooking && path.endsWith("/remedial_classes")) responses[path]=[{
    id:examId,name:"فصل التجربة",status:"active",subject_id:"math",grade_id:"p2",
    starts_on:"2026-12-01",ends_on:"2027-01-30",teacher_id:attemptId,capacity:10
  }];
  if (sessionBooking && path.endsWith("/remedial_memberships")) responses[path]=[{class_id:examId,student_id:applicant.id,removed_at:null}];
  if (teachingFixture && portal?.role === "teacher") {
    const scoped = searchParams.get("teacher_id") === "eq." + applicant.id;
    const course = {id: examId, title: "Direct math", description: ""};
    if (path.endsWith("/courses")) {
      const requested = searchParams.get("id");
      responses[path] = scoped ? [course] : requested === "eq." + examId && searchParams.get("status") === "eq.published" ? [course] : [];
    }
    if (path.endsWith("/learning_groups")) responses[path] = scoped ? [{
      id: examId, name: "Group A", active: true, capacity: 12, group_members: [{ count: 4 }],
      course_id: attemptId, courses: { ...course, id: attemptId, title: "Shared math" },
    }] : [];
    if (path.endsWith("/learning_groups") && searchParams.has("id") && searchParams.get("id")!=="eq."+examId) responses[path]=[];
    if (path.endsWith("/teacher_profile_changes")) responses[path]=[];
    if (path.endsWith("/course_enrollments") && request.method === "HEAD") {
      enrollmentFilters.push(searchParams.get("course_id") ?? "");
      response.writeHead(200, { "Content-Range": "*/1" });
      response.end();
      return;
    }
    if (path.endsWith("/remedial_classes")) responses[path] = [];
    if (path.endsWith("/session_roster_snapshots")) responses[path] = [{ session_id: examId }];
    if (path.endsWith("/session_roster_entries")) responses[path] = [{student_id: family[0].student_id, display_name: "Student A"}];
    if (path.endsWith("/session_attendance")) responses[path] = [];
    if (path.endsWith("/group_members")) responses[path] = [{group_id:examId,student_id:family[0].student_id, learning_groups:{course_id:attemptId}}];
    if (path.endsWith("/course_assignments")) responses[path] = [{id:examId,course_id:attemptId,title:"Group task",instructions:"Practice",due_on:null,archived_at:null}];
    if (path.endsWith("/course_assignment_submissions")) responses[path] = family.map(({student_id}, index) => ({
      assignment_id:examId, student_id, response:index ? "Other submission" : "Scoped submission", feedback:null, profiles:{display_name:"Student"},
    }));
    if (path.endsWith("/class_sessions") && scoped) {
      const calendar = searchParams.has("starts_at");
      const next = searchParams.get("starts_at")?.startsWith("gte.2026-12-18");
      const start = calendar ? Date.parse(next ? "2026-12-20T10:00Z" : "2026-12-17T10:00Z") : Date.now() - 60000;
      const lesson = {
        id: examId, teacher_id: applicant.id, starts_at: new Date(start).toISOString(),
        ends_at: new Date(start + 3600000).toISOString(), status: calendar ? "completed" : "scheduled",
        title: next ? "Next week" : "Algebra", learning_groups: null,
        remedial_class_id: attemptId, remedial_classes: { name: "Review group" },
      };
      responses[path] = [lesson, { ...lesson, teacher_id: "other", title: "Unrelated" }];
    }
    if (path.endsWith("/teacher_earnings") && searchParams.get("class_sessions.teacher_id") === "eq." + applicant.id) responses[path] = [];
  }
  if (portal?.role === "parent") {
    if (searchParams.get("role_code") === "eq.student") {
      responses["/rest/v1/account_roles"] = linked.map(({ student_id }) => ({ user_id: student_id }));
    }
    if (searchParams.has("student_id")) {
      const selected = searchParams.get("student_id") === "in.(" + family[1].student_id + ")";
      responses["/rest/v1/group_members"] = selected ? [{ group_id: attemptId,student_id:family[1].student_id }] : [];
      responses["/rest/v1/session_attendance"] = selected ? [{
        student_id: family[1].student_id, profiles: family[1].profiles, session_id: examId, status: "present",
        class_sessions: { title: "Attendance two", starts_at: "2026-12-16T10:00:00Z" },
      }] : [];
      responses["/rest/v1/course_enrollments"] = selected ? [{ course_id: secondCourse }] : [];
      responses["/rest/v1/course_assignment_submissions"] = selected ? [{
        student_id: family[1].student_id, assignment_id: examId, profiles: family[1].profiles,
        response: "Private answer", feedback: "Reviewed learner two",
      }] : [];
    }
    const start = Date.now();
    responses["/rest/v1/class_sessions"] = searchParams.getAll("group_id").includes("in.(" + attemptId + ")") ? [{
      id: examId, group_id:attemptId, title: "Schedule two", status: "scheduled", learning_groups: { name: "Group two" },
      starts_at: new Date(start).toISOString(), ends_at: new Date(start + 3600000).toISOString(),
    }] : [];
    responses["/rest/v1/course_assignments"] = searchParams.get("course_id") === "in.(" + secondCourse + ")"
      ? [{ id: examId, course_id: secondCourse, title: "Assignment two", instructions: "Read", archived_at: null, due_on: null }] : [];
  }
  if (portal?.role === "admin" && path === "/rest/v1/profiles" && searchParams.get("select")?.includes("teacher_profiles!inner")) {
    responses[path] = [{ user_id: examId, teacher_profiles: { full_name: "QA Teacher" }, account_roles: [{ role_code: "teacher" }] }];
  }
  if (overviewFixture && portal?.role === "admin") {
    const review = path === "/rest/v1/courses" && searchParams.get("status") === "eq.review";
    if (request.method === "HEAD") {
      const unread = path.endsWith("/in_app_notifications") &&
        searchParams.get("recipient_id") === "eq." + applicant.id && searchParams.get("read_at") === "is.null";
      const seats = path.endsWith("/group_join_requests") &&
        searchParams.get("or")?.startsWith("(status.eq.paid,and(status.eq.reserved,expires_at.gt.");
      const future = path.endsWith("/class_sessions") && searchParams.get("status") === "eq.scheduled" &&
        searchParams.get("starts_at")?.startsWith("gte.");
      response.writeHead(200, { "Content-Range": "*/" + (unread ? 17 : review ? 13 : seats ? 3 : future ? 6 : 0) });
      response.end();
      return;
    }
    if (review) {
      const offset = Number(searchParams.get("offset"));
      const length = Math.max(0, Math.min(Number(searchParams.get("limit") ?? 25), 13 - offset));
      response.setHeader("Content-Range", offset + "-" + (offset + length - 1) + "/13");
      responses[path] = Array.from({ length }, (_, i) =>
        ({ id: String(offset+i), title: "Review " + (offset+i+1), track: "languages" }));
    }
    if (path.endsWith("/class_sessions")) responses[path] = [];
    if (path.endsWith("/in_app_notifications")) responses[path] = [];
    if (path.endsWith("/group_payments")) {
      responses[path] = [{ amount_minor: 9900 }];
      response.setHeader("Content-Range", "0-0/2");
    }
  }
  if(googleFixture && path==="/auth/v1/token"){
    const encode=(data:unknown)=>Buffer.from(JSON.stringify(data)).toString("base64url");
    const token=encode({alg:"HS256",typ:"JWT"})+"."+encode({sub:applicant.id,exp:Math.floor(Date.now()/1000)+3600,aud:"authenticated"})+".Zml4dHVyZQ";
    response.writeHead(200,{"Content-Type":"application/json"});
    response.end(JSON.stringify({user:googleUser,expires_in:3600,access_token:token,token_type:"bearer",refresh_token:"local-only",provider_token:"never-persist-this-fixture"}));
    return;
  }
  if(path==="/rest/v1/rpc/public_teacher_index" && request.method==="POST"){
    const directory=pagedDirectory?Array.from({length:25},(_,index)=>({
      user_id:"70000000-0000-4000-8000-"+String(index+1).padStart(12,"0"),
      full_name:"مدرس "+(index+1),portrait_path:null,bio:"نبذة",subject:index%2?"العلوم":"الرياضيات",
      grade_ids:index<13?["primary-1"]:index<20?["primary-2"]:["secondary-1"],
    })):publicDirectory.map(row=>({...row,subject:row.subjects?.name,grade_ids:[]}));
    response.writeHead(200,{"Content-Type":"application/json"});
    response.end(JSON.stringify(directory));return;
  }
  if(pagedDirectory && ["/rest/v1/teacher_profiles","/rest/v1/rpc/directory_teacher_grades"].includes(path)){
    responses[path]=Array.from({length:25},(_,index)=>({
      user_id:"70000000-0000-4000-8000-"+String(index+1).padStart(12,"0"),
      full_name:"مدرس "+(index+1),portrait_path:null,bio:"نبذة",
      subjects:{name:index%2?"العلوم":"الرياضيات"},
      grade_ids:index<13?["primary-1"]:index<20?["primary-2"]:["secondary-1"],
    })).map(({user_id,grade_ids,...profile})=>path.endsWith("teacher_profiles")?{user_id,...profile}:{user_id,grade_ids});
  }
  if(portal?.role==="admin"){
    if(path==="/rest/v1/profiles" && searchParams.get("account_roles.role_code")==="eq.teacher"){
      responses[path]=[{user_id:attemptId,display_name:"Fixture Teacher",status:"active",teacher_profiles:{
        full_name:"مدرس تجريبي",subjects:{name:"الرياضيات"},qualification:"بكالوريوس",experience_years:4,onboarding_details:{phone:"01000000000"}
      }}];
    }
    if(path==="/rest/v1/subjects") responses[path]=[{id:"math",name:"الرياضيات",active:true,category:"school",grade_subjects:[{grade_id:"primary-1",academic_year:2026,branch:"common"}]}];
    if(path==="/rest/v1/teacher_applications"){
      const record={details:{grades:[]},email:"fixture@example.test",created_at:"2026-12-19T15:00:00Z"};
      responses[path]=[
        {...record,id:attemptId,full_name:"طلب تجريبي",status:"pending"},
        {...record,id:examId,full_name:"طلب مقبول",status:"accepted"},
        {...record,id:secondCourse,subject_id:"math",details:{verified_applicant:attemptId,grades:["primary-1"]},full_name:"طلب بمستندات",status:"accepted"}
      ].filter(row=>(!searchParams.has("status")||searchParams.get("status")?.includes(row.status))&&
        (!searchParams.has("id")||searchParams.get("id")?.includes(row.id)));
    }
    if(path==="/rest/v1/teacher_intake_records")responses[path]=[
      {reference:examId,kind:"application",details:{additional:[]}},
      {reference:secondCourse,kind:"application",details:{additional:[]}},
      {reference:secondCourse,kind:"review",details:{interview:"مقبول"}},
      {reference:secondCourse,kind:"identity",created_at:"2026-12-19T16:00:00Z",details:{formVersion:"2",name:"اسم مدرس تجريبي كامل",card:"yes",degree:"yes"}}
    ];
  }
  if(!portal&&!googleFixture&&path==="/rest/v1/teacher_applications") responses[path]=[];
  if(googleFixture&&path==="/rest/v1/teacher_applications"){
    const filter=searchParams.get("or");
    const scoped=filter==="(requester_id.eq."+applicant.id+",details->>verified_applicant.eq."+applicant.id+")"&&
      searchParams.get("teacher_user_id")==="is.null"&&searchParams.get("email_verified_at")==="not.is.null";
    response.writeHead(scoped?200:403,{"Content-Type":"application/json"});
    response.end(JSON.stringify(scoped&&googleSubmissions.includes("apply")?[{
      applicant:applicationState==="unrelated"?attemptId:applicant.id,requester_id:null,full_name:"Test Applicant",subjects:{name:"الرياضيات"},
      created_at:"2026-12-19T15:00:00Z",status:applicationState==="unrelated"?"pending":applicationState
    }]:[]));return;
  }
  if(googleFixture&&path==="/rest/v1/teacher_intake_records"){
    if(request.method==="POST"){
      let raw="";
      request.on("data",chunk=>{raw+=chunk;});
      request.on("end",()=>{
        const row=JSON.parse(raw);
        if(row.kind==="draft"&&row.actor===applicant.id&&row.reference===applicant.id) savedTeacherDraft=row.details;
        response.writeHead(savedTeacherDraft?201:400);response.end();
      });
    }else{
      response.writeHead(200,{"Content-Type":"application/json"});
      response.end(JSON.stringify(savedTeacherDraft?[{details:savedTeacherDraft}]:[]));
    }
    return;
  }
  if(googleFixture&&path==="/rest/v1/subjects"){
    response.writeHead(200,{"Content-Type":"application/json"});
    response.end(JSON.stringify([{id:"math",name:"الرياضيات"},{id:"science",name:"العلوم"}]));return;
  }
  if(googleFixture && ["/rest/v1/rpc/finish_google_registration","/rest/v1/rpc/submit_extended_teacher_application"].includes(path)){
    let body="";
    request.on("data",chunk=>{body+=chunk;});
    request.on("end",()=>{
      const args=JSON.parse(body);
      const register=path.endsWith("finish_google_registration");
      const valid=register ? args.p_kind==="teacher_applicant"&&args.p_consent===true&&args.p_name==="Test Applicant"&&args.p_phone==="01000000000"
        : args.p_actor===applicant.id&&args.p_profile.fullName==="Test Applicant"&&args.p_profile.phone==="01000000000"&&args.p_profile.grades.join(",")==="primary-1,secondary-2"&&args.p_details.country==="السعودية"&&args.p_details.city==="جدة"&&args.p_details.additional.length===0&&args.p_details.graduation==="2020";
      if(valid)googleSubmissions.push(register?"register":"apply");
      response.writeHead(valid?200:400,{"Content-Type":"application/json"});
      response.end(JSON.stringify(register?true:examId));
    });
    return;
  }
  if(googleFixture && path==="/rest/v1/rpc/google_account_state"){
    response.writeHead(200,{"Content-Type":"application/json"});
    response.end(JSON.stringify("incomplete"));
    return;
  }
  if(googleFixture && path==="/auth/v1/logout"){response.writeHead(204);response.end();return;}
  if(requiresFactor&&path==="/rest/v1/account_roles"){
    response.writeHead(403,{"Content-Type":"application/json"});
    response.end(JSON.stringify({code:"42501",message:"teacher_mfa_required"}));
    return;
  }
  if(portal?.role==="student" && !sessionBooking && calendarStart===undefined && ["/rest/v1/class_sessions","/rest/v1/session_attendance","/rest/v1/course_assignment_submissions","/rest/v1/course_assignments"].includes(path)) responses[path]=[];
  if(portal?.role==="student" && !sessionBooking && path.endsWith("/remedial_memberships")) responses[path]=[];
  if(calendarStart!==undefined && portal?.role==="student"){
    if(path==="/rest/v1/group_members") responses[path]=searchParams.get("student_id")==="in.("+applicant.id+")"?[{group_id:attemptId},{group_id:examId}]:[];
    if(path==="/rest/v1/class_sessions"){
      const from=searchParams.get("ends_at")?.replace(/^gt\./,"");
      if(from){
        const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Cairo"}).format(new Date(from));
        // Pick three future days inside one Cairo week and the rolling seven-day window.
        const first=shiftCalendarDate(today,1);
        calendarStart=calendarWeekStart(first)===calendarWeekStart(shiftCalendarDate(first,2))
          ?first:shiftCalendarDate(calendarWeekStart(first),7);
        responses[path]=[examId,attemptId,applicant.id].map((id,index)=>{
          const date=shiftCalendarDate(calendarStart!,index);
          return {id,group_id:index===1?examId:attemptId,title:["فكرة جديدة في الرياضيات","القراءة وبناء المعنى","درس ثالث"][index],
            starts_at:date+"T10:00:00Z",ends_at:date+"T11:00:00Z",
            status:"scheduled",learning_groups:{name:"مجموعة 1"},teacher_profiles:{full_name:"أ. أحمد حسن"}};
        });
      }
    }
  }
  if (teachingFixture && portal?.role==="teacher" && path.endsWith("/course_editions") &&
      savedEdition && searchParams.get("author_id")==="eq."+applicant.id && searchParams.get("id")==="eq."+savedEdition.id)
    responses[path]=[savedEdition];
  if (reviewNavigation && portal?.role === "teacher" && path.endsWith("/course_editions") &&
      searchParams.get("author_id") === "eq." + applicant.id) {
    responses[path] = [examId, attemptId].map((id, index) => ({
      id, course_id: id, title: "Course " + index, revision: 1, state: "review",
      description: "Preview " + index, units: [{title: "Unit", lessons: [{title: "Lesson " + index, body: "Body"}]}],
    }));
  }
  if (homework && portal) {
    const learner = searchParams.get("student_id");
    const authorized = learner === "in.(" + assignmentActors.student + ")" || learner === "eq." + assignmentActors.student;
    if (path.endsWith("/course_enrollments")) responses[path] = authorized ? [{ course_id: homework.course_id }] : [];
    if (path.endsWith("/group_members")) responses[path] = authorized
      ? [{ group_id: homework.group_id, learning_groups: { course_id: homework.course_id, active: true } }] : [];
    if (path.endsWith("/course_assignments")) responses[path] = portal.role === "admin" ||
      searchParams.get("course_id") === "in.(" + homework.course_id + ")" ? [homework] : [];
    if (path.endsWith("/course_assignment_submissions")) responses[path] = [];
  }
  if(sixCourses&&path==="/rest/v1/class_sessions"){
    responses[path]=[{id:attemptId,title:"جلسة النطاق التجريبي",group_id:examId,
      starts_at:new Date(Date.now()+600000).toISOString(),ends_at:new Date(Date.now()+4200000).toISOString(),status:"scheduled"}];
  }
  if(portal?.role==="teacher"&&profileScenario){
    if(path==="/rest/v1/teacher_profiles"&&searchParams.has("user_id"))responses[path]=[{
      user_id:applicant.id,full_name:"Synthetic Teacher",subject_id:"math",qualification:"Degree",experience_years:0,
      bio:"Synthetic teacher biography",onboarding_details:{approach:"Interactive classes",phone:"01000000000",governorate:"Cairo",grades:["1"]}
    }];
    if(path==="/rest/v1/teacher_applications"&&searchParams.has("teacher_user_id"))responses[path]=[{id:examId,status:"accepted",teacher_user_id:applicant.id}];
    if(path==="/rest/v1/teacher_intake_records")responses[path]=profileScenario==="legacy"?[]:[
      {reference:examId,kind:"identity",official:"Teacher official name",version:"1",card:true,degree:true},
      {reference:examId,kind:"review",agreement:"Synthetic agreement"},{reference:examId,kind:"verified"}];
    if(path==="/rest/v1/teacher_profile_changes")responses[path]=[{id:attemptId,reviewed_at:null}];
  }
  if(checkTracks&&path==="/rest/v1/courses"&&searchParams.get("status")==="eq.published"){
    const track=searchParams.get("track");
    const title=track==="eq.languages"?"English course sample":track==="eq.arabic"?"Arabic course sample":"Unknown course";
    response.setHeader("Content-Range","0-0/1");
    responses[path]=[{...catalog["/rest/v1/courses"][0],title,track:track?.slice(3)}];
  }
  if (request.method === "GET" && Object.hasOwn(responses, path)) {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(responses[path]));
  } else if (portal?.active && request.method === "POST" && path.startsWith("/rest/v1/rpc/") &&
      path !== "/rest/v1/rpc/is_current_teacher_applicant") {
    const action = path.split("/").at(-1)!;
    rpcCalls.push(action);
    const responses: Record<string, unknown> = {
      exam_available: [{ id: examId, title: fixtureAttempt.title, opens_at: fixtureAttempt.server_time,
        closes_at: fixtureAttempt.deadline, duration_seconds: 1800, can_start: true }],
      exam_attempt_history: [], exam_results: [{ attempt: attemptId, student_name: "QA", score: 1,
        maximum: 2, title: "نتيجة منشورة", passed: true, effective: true, details: [] }],
      exam_author_scopes: teachingFixture && portal?.role==="teacher"
        ? [{course:attemptId, group_id:examId, title:"مجموعة التقييم"}] : [],
      exam_staff_versions: [], exam_reports: [], exam_bank: bankFixture ? [bankFixture] : [],
      service_escalation_targets: [], finance_learning_access: true,
      family_packages:portal.role==="parent"?[{student:family[0].student_id,id:attemptId,title:"Fixture term",grade:"Grade 1",track:"arabic",term:"T1",items:[{id:examId,title:"Math"}]}]:[],
      family_session_choices:portal.role==="parent"?[{student:family[0].student_id,class:examId,name:"QA session",offer:attemptId,unit:"2500",sessions:[{id:examId,title:"QA slot",starts:"2026-12-25T09:00:00Z"}]}]:[],
      family_stages:portal.role==="parent"?[1,2].map(seq=>({
        order:examId,title:"Fixture math",student:"Learner 1",seq,amount:"5000",grace:15,
        due:"2026-12-01T00:00:00Z",state:seq===1?"due":"later"
      })):[],
      finance_catalog: {
        subscriptions: portal.role === "student" ? [{ title: "دعم الرياضيات", kind: "remedial", state: "active", starts_at: "2026-12-01", ends_at: "2026-12-31" }] : [],
        students: portal.role === "parent" ? linked.map(child => ({ id: child.student_id, name: child.profiles.display_name }))
          : [{ id: applicant.id, name: "Student" }],
        offers: [{ id: examId, title: "Monthly plan", kind:"single", course_title: "Math", price_minor: "12000", duration_days: 30 }],
        methods: [{ id: examId, label: "Bank", instructions: "Test only", kind: "bank" },...(portal.role==="parent"?[{ id:attemptId,label:"Fixture cash",instructions:"Test",kind:"cash"}]:[])],
      },
      finance_my_orders: [{ id: attemptId, title: "Current order", price_minor: 12000, discount_minor: 1000,
        payable_minor: 11000, payment_state: "none", subscription_state: "pending_payment", ends_at: null }],
      finance_staff_queue: [],
      teacher_workspace: portal.role==="teacher" && portal.active ? {
        summary:{students:2,groups:1,classes:0,grading:0,exams:0,present:2,late:1,absent:1},
        groups:[{id:examId,name:"مجموعة التجربة",course_title:"رياضيات التجربة",member_count:2,capacity:10,
          weekday:2,starts_at_local:"14:30:00",timezone:"Africa/Cairo"},
          ...Array.from({length:extraTeachingGroups},(_,i)=>({id:"qa-group-"+i,name:"فصل تجريبي "+(i+1),member_count:1,capacity:10}))],classes:[],tasks:homework?[homework]:[],exams:[],sessions:[],
        courses:[{id:attemptId,title:"رياضيات التجربة",status:"published"}],
      } : null,
      teacher_hours: [],
      teacher_edition_grades: ["primary-4"],
      specialization_history:[],production_history:[],destination_history:[],
      remedial_evaluations:teachingFixture&&portal.role==="teacher"?[
        {id:examId,title:"قياس الرياضيات",student:attemptId,name:"متعلم تجريبي",initial:null,final:null,difference:null,versions:null}
      ]:[],
      teacher_fixed_agreements: [],
      teacher_work_summary: { students:4, groups:1, classes:1, grading:1, exams:0, present:6, late:1, absent:1 },
      teacher_earning_entries: [{id:examId,course:"Math",group:"Group A",session:null,amount:"12000",approved:"2026-12-14",paid:null,reserved:null,payout:null}],
      finance_teacher_statement: [
        { id: examId, course_title: "Math", status: "approved", amount_minor: "12000", payout_minor: null },
        { id: attemptId, course_title: "Art", status: "pending", amount_minor: "1500", payout_minor: null },
      ],
      student_installments: [], term_catalog: [], student_term_holds: [], session_recordings: [],
      student_attendance_totals: {present:10,late:2,absent:2,excused:1,eligible:16},
      teacher_parent_queue: portal?.role==="admin" && portal.parentPending
        ? [{id:attemptId,teacher_name:"QA Teacher",email:"teacher@example.invalid",requested_at:"2026-12-21T10:00:00Z"}] : [],
      teacher_parent_status: portal?.parentPending ? "pending" : "none",
      student_indicator_policy: indicatorFixture==="off"?null:{revision:1,attendance:indicatorFixture==="lessons"?0:60,
        lessons:indicatorFixture==="lessons"?100:40,enabled:true,risk_below:30,minimum_coverage:90},
      guardian_course_plans:[],guardian_child_stages:[],guardian_home_alerts:{},family_balances:[],family_month_archive:[],guardian_order_actions:{},family_access_directory:[],guardian_day_summary:{active:1,today:0,next:null,rate:null},
      family_learning_report:{results:[],work:[],notes:[]},
      finance_report_scopes:{people:[{id:examId,name:'Scoped admin',eligible:true}],courses:[{id:attemptId,title:'Math'}],grants:[]},
      homework_exception_list: [], archived_operational_profiles: [], guardian_exit_queue: portal.handoff?[{id:examId,guardian:attemptId,display_name:'Fixture closed payer',state:'closed',opened:'2026-12-21T10:00:00Z',links:0,pending_refunds:1,unresolved_claims:0,security_hold:false}]:[], family_evidence_history: portal.proof?[{id:examId,request:attemptId,stage:"required",note:"Fixture proof",current_step:true,recorded:"2026-12-21T10:00:00Z"}]:[], cleared_family_requests: [], family_intake_details: [], pending_family_intakes: [],
      guardian_exam_petitions:{options:[{title:"Exam",attempt:attemptId,ordinal:1,revision:1,at:"2026-12-10T12:00:00Z"}],history:[]},
      transfer_review_sources:[{item:attemptId,label:"مجموعة المراجعة"}],
      guardian_academic_options:{grades:[{id:"p2",name:"الصف الثاني"}],moves:[],marks:[],history:[{id:attemptId,kind:"attendance_review",date:"2026-12-21T09:00:00Z",decision:true,reply:"تم التحقق من سجل الاتصال",correction:{previous:"absent",current:"late",at:"2026-12-21T11:00:00Z"}}]},
      family_requests: {requests:portal.proof?[{id:attemptId,opened:"2026-12-21T10:00:00Z",paired:"2026-12-21T10:00:01Z",closed:null,removing:false}]:[],links:[]},
      teacher_family_overlaps: [],
      student_mfa_policy: false,
      student_my_groups_v2: sixCourses?[{group_id:examId,course_id:attemptId,group_name:"QA",enrolled_at:"2020-01-01T00:00:00Z"}]:calendarStart!==undefined ? [attemptId,examId].map(group_id=>({group_id,group_name:"مجموعة 1",enrolled_at:"2020-01-01T00:00:00Z"})) : [],
      read_lesson_progress: sixCourses?Array.from({length:6},(_,i)=>({course_id:attemptId.slice(0,-1)+i,student_id:assignmentActors.student,course_title:"QA course "+i,total_lessons:6,completed_lessons:i})):family.map(({ student_id, profiles }, i) => ({
        student_id, student_name: profiles.display_name, course_title: "Progress " + (i + 1),
        course_id: catalog["/rest/v1/courses"][i].id, total_lessons: 4, completed_lessons: i,
      })),
    };
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      const args = JSON.parse(body || "{}");
      if(complaintFixture&&portal?.role==="parent"&&action==="submit_operation"){
        responses[action]=args.p_resource===examId&&args.p_kind==="complaint"&&args.p_body==="Private QA"&&args.p_student===null&&!!args.p_token;
      }
      if(householdFixture&&portal?.role==="parent"){
        const first=args.p_student===family[0].student_id;
        if(action==="guardian_recommendation_choice"&&!first&&args.p_request===examId){
          familyChoice=args.p_choice;
          responses[action]=true;
        }
        responses.guardian_course_plans=first?[]:[{course:attemptId,title:"Family Math",active:true,
          groups:[{name:"Morning group",active:true}],units:[{title:"Unit One",lessons:[{title:"Lesson A",completed:"2026-12-10T08:00Z",attachment:true,exercise:true}]}]},
          {course:examId,title:"Archived Science",active:false,groups:[{name:"Past group",active:false}],units:[]}];
        responses.guardian_recommendations=first?[]:[{id:examId,title:"Math Two",choice:familyChoice}];
        responses.guardian_home_alerts={balance:first,recommendation:!first};
        responses.guardian_day_summary={active:first?0:2,today:first?0:1,next:first?null:{title:"Science Two",starts_at:"2027-01-01T08:00:00Z"},rate:first?null:91};
        responses.family_learning_report={work:[],results:first?[]:[{effective:true,score:8,maximum:10},{effective:false,score:1,maximum:10}],notes:["Hidden note"]};
      }
      if(action==="family_attendance_page"&&portal?.role==="parent"){
        const learner=family[1];
        const selected=args.p_student===learner.student_id;
        responses[action]={summary:selected?[{student_id:learner.student_id,display_name:"Fixture learner",eligible:136,present:130,late:2,absent:1,excused:2}]:[],
          records:selected?[{student_id:learner.student_id,profiles:learner.profiles,session_id:examId,status:"present",remedial:false,
            required_seconds:3600,attended_seconds:2700,class_sessions:{title:args.p_page===1?"Attendance two":"History page",starts_at:"2026-12-16T10:00:00Z"}}]:[]};
      }
      if (attachmentSession && portal?.role === "student" && args.p_thread === examId) {
        if (action === "can_submit_file") responses[action] = true;
        if (action === "submit_portal_file" && privateUploads.has(args.p_name) && args.p_body === "مرفق") {
          uploadedMessages.unshift({id:args.p_request, mine:true, body:args.p_body, asset:args.p_name, created_at:new Date().toISOString()});
          responses[action] = true;
        }
      }
      if (reviewNavigation && portal?.role === "teacher") {
        if (action === "teacher_workspace") {
          const ws = responses[action] as { tasks: unknown[] };
          ws.tasks = [{ id: examId, title: "Review task", service: "group", due_on: "2099-11-18" }];
        }
        if (action === "teacher_homework_responses" && args.p_task === examId) responses[action] = [];
      }
      if (action === "publish_group_homework" && portal?.role === "teacher" && portal.active &&
          args.p_group === examId && args.p_title && args.p_instructions && args.p_due && !homework) {
        homework = {
          id: attemptId, course_id: secondCourse, group_id: examId, title: args.p_title,
          instructions: args.p_instructions, due_on: args.p_due, archived_at: null,
          allow_late: args.p_late, service: "group",
        };
        responses[action] = homework.id;
      }
      if (sessionBooking && args.p_class===examId) {
        responses.remedial_booking_options={offer:attemptId,unit:"2500",sessions:[
          {id:examId,title:"الحصة الأولى",starts:"2027-01-02T10:00:00Z"},
          {id:attemptId,title:"الحصة الثانية",starts:"2027-01-03T10:00:00Z"}
        ]};
        if(action==="book_remedial_sessions" && args.p_offer===attemptId && args.p_sessions.join(",")===[examId,attemptId].join(",")) {
          responses[action]=args.p_request;
        }
      }
      if (combinedFixture) {
        responses.finance_staff_queue=[{claim:examId,order_id:attemptId,title:"حجز العلوم والجبر",
          payment_state:"under_review",payable_minor:"300",method:"Bank",reference_code:"RECEIPT"}];
        if (action==="finance_settle_payment") {
          settledReceipt=args;
          responses[action]=true;
        }
        const ids = [examId, attemptId];
        responses.group_allocation_queue={capacity:10,orders:ids.map((id,i)=>({
          id,booking:family[0].student_id,student:"طالب التجربة",teacher:"مدرس "+i,title:["العلوم","الجبر"][i],
          group:"فصل "+i,day:i+1,time:"10:00",amount:String(100*(i+1))
        }))};
        if(action==="review_paid_booking" && args.p_booking===family[0].student_id &&
            Object.keys(args.p_slots).length===2 && args.p_slots[examId].day===3 &&
            args.p_slots[examId].time==="14:00" && args.p_slots[attemptId].day===4 &&
            args.p_slots[attemptId].time==="16:00") responses[action]=true;
        responses.finance_my_orders = ids.map((id, i) => ({
          id, title: ["العلوم التطبيقية", "الجبر التطبيقي"][i], price_minor: 100 * (i+1), discount_minor: 0,
          payable_minor: 100 * (i+1), payment_state: "none", subscription_state: "pending_payment", ends_at: null
        }));
        if(planFixture) responses.student_installments=[{
          booking:family[0].student_id,grace:30,expires:"2099-02-01T00:00:00Z",
          lines:ids.map((id,i)=>({id,title:"مادة "+i,amount:String(100*(i+1)),payment:i?"none":"confirmed"})),
          schedule:stagedFixture?ids.flatMap((id,i)=>[1,2].map(seq=>({id,seq,amount:String(50*(i+1)),due:"2099-01-0"+seq+"T00:00:00Z",opens:true,payment:seq===1?"confirmed":"none"}))):ids.map((id,i)=>({id,amount:String(100*(i+1)),due:"2099-01-0"+(i+1)+"T00:00:00Z"}))
        }];
        responses.booking_payment_summary = ids.map(order_id => ({
          order_id, booking: family[0].student_id, first_paid_item: examId, total_minor: "300", items: 2
        }));
      }
      if (portal?.role==="admin" && action==="attendance_rules") responses[action]={minimum:75,grace:15,hours:24};
      if (moderationFixture && action === "chat_review_queue") {
        responses[action] = [{id:examId, created:"2026-12-18T09:00:00Z",has_file:false}];
      }
      if (moderationFixture && action === "review_held_message" && args.p_id === examId && args.p_reason) {
        responses[action] = args.p_allow===null ? "تمرين مراجعة تجريبي" : "saved";
      }
      if (refundFixture && action === "refund_items") {
        responses[action] = [{ claim: examId, order_id: attemptId, title: "بند تجريبي",
          payer: true, remaining: "300", items: [{id:attemptId,state:"rejected",amount:"10",response:"يتطلب إثباتًا"}] }];
      }
      if (refundFixture && action === "finance_request_refund" && args.p_claim === examId &&
          args.p_minor === "120" && args.p_reason === "موعد بديل" && args.p_request) responses[action] = attemptId;
      if (bookingFixture && action === "term_catalog") {
        responses[action] = [{ id: attemptId, label: "Autumn", stage: "primary", grade: "p2",
          track: "arabic", term: "T1", items: [{ offer: examId, title: "رياضيات تجريبية", base: "12000" }] }];
      }
      if (bookingFixture && args.p_kind === "single" && args.p_package === attemptId &&
          args.p_offers?.length === 1 && args.p_offers[0] === examId) {
        if (action === "student_term_quote") responses[action] = {request:attemptId, minutes:15,until:"2030-01-01T12:00:00Z",quote:{
          lines: [{ offer: examId, amount: "6000", r: 1, n: 2 }], total: "6000"}
        };
        if (action === "accept_term" && args.p_quote?.total === "6000" &&
            /^[a-f0-9-]{36}$/.test(args.p_request)) responses[action] = attemptId;
      }
      if (action === "teacher_service_report" && args.p_group===examId && !args.p_class)
        responses[action]=[{id:family[0].student_id,name:"Assigned learner",eligible:4,present:1,late:1,absent:1,due:3,submitted:2}];
      if (action === "teacher_assignment_write" && args.p_group===examId && args.p_action==="create" && !args.p_id) responses[action]=attemptId;
      if (action === "submit_teacher_profile" && args.p_qualification==="Teacher degree" && !args.p_teacher) responses[action]=attemptId;
      if (action === "finance_period_preview" && portal?.role === "admin")
        responses[action] = { closed: false, closing_due: "350", collections: "1000", count: 3, ledger: "fixture" };
      if (action === "finance_close_period" && portal?.role === "admin" &&
          args.p_expected?.ledger === "fixture" && args.p_reason === "مطابقة") responses[action] = examId;
      if (action === "guardian_exam_in_progress") responses[action]=args.p_student===family[1].student_id;
      if (action === "selected_exam_results" && args.p_student === family[1].student_id)
        responses[action] = responses.exam_results;
      if (action === "save_private_exam_bank" && teachingFixture && portal?.role==="teacher") {
        bankFixture={id:examId,title:args.p_title,questions:args.p_questions};
        responses[action]=examId;
      }
      if (action === "save_course_edition" && teachingFixture && portal?.role==="teacher" &&
          !("p_minor" in args) && !("p_teacher" in args)) {
        editionWrites++;
        const units=structuredClone(args.p_units);
        const sequential=units[0]?.sequential??false;
        if(units.length)delete units[0].sequential;
        // A replay with no course id returns the original id without modifying the draft.
        if(!savedEdition || (savedEdition.id===args.p_id && args.p_course===examId && savedEdition.state==="draft")){
          savedEdition={id:args.p_id,course_id:examId,state:args.p_submit?"review":"draft",title:args.p_title,
            description:args.p_description,units,sequential};
        }
        responses[action]=examId;
      }
      if (action === "decide_course_edition" && args.p_action === "approve" && args.p_reason === "تمت المراجعة") responses[action] = true;
      if (overviewFixture && portal?.role === "admin" && action === "admin_people_rows") {
        const rows = args.p_tab === "applications" ? [{id:attemptId,name:"طلب تجريبي",state:"pending",
          roles:"teacher",email:"fixture@example.test",registered:"2026-12-19T15:00:00Z",verified:true}] : [];
        response.setHeader("content-range","*/"+rows.length);
        responses[action] = rows;
      }
      if(portal?.role==="admin"&&!overviewFixture&&["teacher_application_queue","admin_people_rows"].includes(action)){
        const common={roles:"teacher",email:"fixture@example.test",registered:"2026-12-19T15:00:00Z",verified:true};
        const rows=args.p_tab==="teacher"?[{...common,id:attemptId,name:"مدرس تجريبي",phone:"01000000000",state:"active"}]:
          args.p_tab==="applications"?[
            {...common,id:attemptId,name:"طلب تجريبي",state:"pending"},
            {...common,id:examId,name:"طلب مقبول",state:"accepted"},
            {...common,id:secondCourse,name:"طلب بمستندات",state:"accepted"}
          ].filter(r=>!args.p_filter||args.p_filter==="all"||r.state===(args.p_filter==="new"?"pending":"accepted")&&args.p_filter!=="activated"):[];
        response.setHeader("content-range","*/"+rows.length);
        responses[action]=rows;
      }
      if(portal?.role==="admin" && action==="teacher_onboarding_state"){
        const items=args.ref===secondCourse?["card","degree"]:[];
        responses[action]={files:Object.fromEntries(items.map(k=>[k,{size:100,ext:"pdf"}])),
          events:items.map((item,id)=>({id,item,action:"approved",date:"2026-12-21T12:00:00Z"})),steps:[],notifications:[]};
      }
      if (portal?.role==="admin" && action === "admin_review_history") responses[action] = [];
      if (overviewFixture && action === "reporting_activity") {
        reportWindow = args;
        responses[action] = [
          { day: "2026-12-15", metric: "finance_net_collections", amount: "12345" },
          { day: "2026-12-16", metric: "finance_net_collections", amount: "-100" },
          { day: "2026-12-15", metric: "teacher_applications_pending", amount: "4" },
        ];
      }
      if (["finance_teacher_statement","teacher_earning_entries"].includes(action) && statementUnavailable) {
        response.writeHead(503, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ message: "Fixture unavailable" }));
        return;
      }
      if (action === "finance_place_order" && portal?.role === "parent" &&
          linked.some(child => child.student_id === args.p_student)) {
        financeOrder = args;
        responses.finance_place_order = attemptId;
      }
      if(action==="review_teacher_parent" && portal?.role==="admin" && portal.parentPending &&
          args.p_id===attemptId && args.p_approve===true) {
        portal.parentPending=false;
        responses.review_teacher_parent=true;
      }
      if(action==="request_teacher_parent" && portal?.role==="teacher") {
        portal.parentPending=true;
        responses.request_teacher_parent=true;
      }
      if (action === "exam_begin" && args.p_exam === examId) responses.exam_begin = attemptId;
      if (action === "exam_attempt_view") responses.exam_attempt_view = args.p_attempt === attemptId ? fixtureAttempt : null;
      response.writeHead(Object.hasOwn(responses, action) ? 200 : 404, { "Content-Type": "application/json" });
      response.end(JSON.stringify(responses[action] ?? null));
    });
  } else if (request.method === "POST" && path === "/rest/v1/rpc/is_current_teacher_applicant") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(!portal));
  } else {
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end("{}");
  }
});

async function signInFixture(page: import("@playwright/test").Page, baseURL: string) {
  if (attachmentSession && baseURL === "http://localhost:3101") {
    expect(fixtures.listening).toBe(true);
    expect(portal?.role).toBe("student");
  } else expect(baseURL).toBe("http://127.0.0.1:3101");
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: sessionUser.id, exp: expires, aud: "authenticated" })}.fixture`;
  await page.context().addCookies([{
    name: "sb-127-auth-token",
    value: `base64-${encode({ access_token: token, refresh_token: "fixture", expires_at: expires, user: sessionUser })}`,
    url: baseURL!, httpOnly: true,
  }]);
}

// Streaming may briefly leave a hidden copy of the server markup before hydration.
// WebKit reports aborted Next link prefetches as page errors if we navigate
// immediately after opening the drawer. Wait for requests to settle before exiting.
async function settleDrawer(page:import("@playwright/test").Page){
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await page.waitForFunction(()=>performance.getEntriesByType("resource")
    .every(r=>performance.now()-r.startTime-r.duration>450),null,{timeout:8000});
  await page.waitForLoadState("networkidle");
}

async function waitForDashboard(page: import("@playwright/test").Page) {
  await expect(page.locator('button[aria-label="فتح القائمة"][aria-haspopup="dialog"]:enabled')).toHaveCount(1, {timeout: 30000});
}

async function verifyHeader(page: import("@playwright/test").Page, width: number) {
  const failures = await page.evaluate(mobile => {
    const header = document.querySelector<HTMLElement>("header.dashboard-header");
    if (!header || document.querySelectorAll(".dashboard-header").length !== 1) return ["header count"];
    const errors: string[] = [];
    const box = header.getBoundingClientRect();
    const account = header.querySelector("[data-dashboard-account]")!.getBoundingClientRect();
    const trigger = header.querySelector("button[aria-haspopup=dialog]")!.getBoundingClientRect();
    if (box.height !== (mobile ? 56 : 64) || Math.abs(box.top) > 1) errors.push("header bounds");
    if (header.scrollWidth > header.clientWidth || document.documentElement.scrollWidth > innerWidth) errors.push("overflow");
    if (header.querySelectorAll('summary[aria-label^="الإشعارات"]').length !== 1) errors.push("bell count");
    if (account.height < 44 || account.width < 44 || account.left < 0) errors.push("account bounds");
    if (mobile) {
      if (trigger.width < 44 || box.right - trigger.right > 24) errors.push("RTL trigger");
      if (header.querySelector(":scope > div > a > img")!.getBoundingClientRect().width < 60) errors.push("mobile logo");
    } else {
      const rail = document.querySelector("aside:has(nav)")?.getBoundingClientRect();
      if (trigger.width || !rail || Math.abs(rail.left - box.right) > 1) errors.push("sidebar alignment");
    }
    const main = [...document.querySelectorAll("main")].find(node => node.getClientRects().length);
    if (!scrollY && main && main.getBoundingClientRect().top < box.bottom) errors.push("content overlap");
    return errors;
  }, width < 1024);
  expect.soft(failures, page.url() + " at " + width).toEqual([]);
}

export function registerGuestTests() {
test("subject catalog filters grades and systems without publishing an extra course",async({page})=>{
  catalogFixture=true;
  try {
    await page.goto("/grades/primary-1");
    const cards=page.locator('a[href*="/subjects/"]:visible');
    await expect(cards.filter({hasText:"الرياضيات"})).toHaveCount(1);
    await expect(cards.filter({hasText:"العلوم"})).toHaveCount(0);
    await expect(cards.filter({hasText:"الروبوتات"})).toHaveCount(0);
    await page.getByRole("tab",{name:"لغات"}).click();
    await expect(cards.filter({hasText:"الرياضيات"})).toHaveCount(0);
    await page.goto("/grades/primary-4?track=languages");
    await expect(cards.filter({hasText:"Science"})).toContainText("العلوم");
  } finally { catalogFixture=false; }
});
test("subject catalog admin filters and edits associations",async({page,baseURL})=>{
  catalogFixture=true;
  portal={role:"admin",active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/admin/structure?tab=subjects");
    await page.getByRole("searchbox",{name:"اسم المادة أو الكود"}).fill("Math");
    await page.getByRole("combobox",{name:"كل الصفوف",exact:true}).selectOption("primary-1");
    await expect(page).toHaveURL(/grade=primary-1/);
    await page.getByRole("combobox",{name:"كل الأنظمة",exact:true}).selectOption("arabic");
    await expect(page).toHaveURL(/system=arabic/);
    await page.getByRole("button",{name:"عرض التفاصيل",exact:true}).click();
    await page.getByRole("button",{name:"تعديل",exact:true}).click();
    const modal=page.getByRole("dialog",{name:"تعديل العنصر"});
    await expect(modal.locator('input[name="name_en"]')).toHaveValue("Mathematics");
    await modal.getByText("إضافة صف",{exact:true}).click();
    await expect(modal.getByLabel("الصف الدراسي",{exact:true})).toHaveCount(2);
    await modal.getByText("فك الربط",{exact:true}).last().click();
    await expect(modal.getByLabel("الصف الدراسي",{exact:true})).toHaveCount(1);
  } finally { portal=undefined; catalogFixture=false; }
});
test.skip(({ baseURL }) => baseURL !== "http://127.0.0.1:3101" && baseURL !== "https://127.0.0.1:3185", "Requires the dedicated loopback guest preview");

// Don't race Google's external script or the 10s fallback against a 5s assertion.
const identityScript="https://accounts.google.com/gsi/client";
test("Google entry renders the loaded identity widget without the fallback",async({page})=>{
  await page.route(identityScript,route=>route.fulfill({contentType:"application/javascript",body:
    "window.google={accounts:{id:{initialize(c){if(!c.nonce||!c.client_id)throw Error()},renderButton(el,o){const b=document.createElement('button');b.textContent='Fixture '+o.locale;el.replaceChildren(b)}}}}"}));
  await page.goto("/login");
  await expect(page.getByRole("button",{name:"Fixture ar"})).toBeVisible();
  await expect(page.getByRole("button",{name:"المتابعة باستخدام Google"})).toHaveCount(0);
});

for (const [path,name,width] of [["/login","login",1440],["/register","register",390],["/teachers/apply","teacher",390],["/login?lang=en","login-en",390]] as const){
  test("Google entry "+name,async({page})=>{
    await page.route(identityScript,route=>route.abort("failed"));
    await page.setViewportSize({width,height:900});
    await page.goto(path);
    const button=page.getByRole("button",{name:name==="login-en"?"Continue with Google":"المتابعة باستخدام Google"});
    await expect(button).toBeVisible();
    if(path.startsWith("/login")){
      const signup=page.locator('main a[href="/register"]').first();
      await expect(signup).toBeVisible();
      expect((await button.boundingBox())!.y).toBeGreaterThan((await signup.boundingBox())!.y);
      await expect(page.getByRole("heading",{name:"هل أنت مدرس؟"})).toHaveCount(0);
      await expect(page.locator('a[href="/register?message=code"]')).toHaveCount(0);
    }
    await expect(button.locator("..")).toHaveAttribute("dir",name==="login-en"?"ltr":"rtl");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:"docs/google-auth/"+name+".png",fullPage:true});
  });
}

test("Public policies open before Google registration", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto("/register");
  for (const [path, title] of [["/terms", "شروط الاستخدام"], ["/privacy", "سياسة الخصوصية"]] as const) {
    await expect(page.locator(`a[href="${path}"]`).first()).toBeVisible();
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", {level: 1, name: title})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.goBack();
  }
});

test("Google PKCE cancellation, missing state and external destination rejection",async({page,baseURL})=>{
  await page.route(identityScript,route=>route.abort("failed"));
  await page.route("http://127.0.0.1:54321/auth/v1/authorize**",route=>redirectFixture(route,baseURL+"/account/google/callback?error=access_denied"));
  await page.goto("/login");
  await page.getByRole("button",{name:"المتابعة باستخدام Google"}).click();
  await expect(page.getByText("تم إلغاء تسجيل الدخول.")).toBeVisible();
  await page.goto("/account/google/callback?code=invalid&next=https://example.test");
  await expect(page).toHaveURL(baseURL+"/login?message=google-error");
});

test("Google local HTTP fixture exchanges a PKCE code, keeps teacher intent, persists only Supabase session and logs out",async({page,baseURL})=>{
  await page.route(identityScript,route=>route.abort("failed"));
  googleFixture=true;
  try{
    await page.route("http://127.0.0.1:54321/auth/v1/authorize**",route=>{
      const url=new URL(route.request().url());
      expect(url.searchParams.get("prompt")).toBe("select_account");
      expect(url.searchParams.get("provider")).toBe("google");
      expect(url.searchParams.get("code_challenge")).toBeTruthy();
      expect(url.searchParams.get("redirect_to")).toBe(baseURL+"/account/google/callback");
      return redirectFixture(route,baseURL+"/account/google/callback?code=local-fixture");
    });
    await page.goto("/teachers/apply");
    // The public header disappears once the authenticated setup page opens.
    const headerBounds=new Map<number,{width:number;x:number}>();
    for(const width of [1920,1440,1024,768,375]){
      await page.setViewportSize({width,height:900});
      headerBounds.set(width,(await page.locator('header[data-home-header] > .site-header-width').boundingBox())!);
    }
    await page.setViewportSize({width:1280,height:720});
    await page.getByRole("button",{name:"المتابعة باستخدام Google"}).click();
    await expect(page.getByRole("heading",{name:"اختر نوع الحساب"})).toBeVisible();
    const cards=page.getByRole("radio");
    await expect(cards).toHaveCount(3);
    await expect(page.getByRole("radio",{name:"مدرس"})).toBeChecked();
    await expect(page.getByRole("button",{name:"تسجيل الخروج"})).toHaveCount(0);
    await expect(page.locator("input[name=name],input[name=phone]")).toHaveCount(0);
    const next=page.getByRole("button",{name:"متابعة",exact:true});
    await expect(next).toBeDisabled();
    for(const width of [375,1440]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>document.fonts.ready);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({path:"test-results/google-role-"+width+".png",fullPage:true});
    }
    for(const role of ["طالب","ولي أمر","مدرس"]){
      await page.getByText(role,{exact:true}).click();
      await expect(page.getByRole("radio",{name:role,exact:true})).toBeChecked();
    }
    await page.getByRole("checkbox").check();
    await next.click();
    await expect(page.getByRole("heading",{name:"استكمال الملف الشخصي"})).toBeVisible();
    await expect(page.locator("input[name=phone]")).toHaveCount(1);
    await expect(page.locator("select[name=subject]")).toBeVisible();
    await expect(page.locator("input[name=kind]")).toHaveValue("teacher_applicant");
    await expect(page.locator("input[name=consent]")).toHaveValue("yes");
    await expect(page.locator("input[name=name]")).toHaveValue("");
    await page.locator("input[name=name]").fill("Test Applicant");
    await expect(page.getByText(applicant.email,{exact:true}).first()).toBeVisible();
    await page.getByRole("button",{name:"رجوع"}).click();
    await expect(page.getByRole("radio",{name:"مدرس"})).toBeChecked();
    await page.setViewportSize({width:1440,height:900});
    const fieldTop=(name:string)=>page.locator('[name="'+name+'"]').evaluate(el=>el.getBoundingClientRect().top);
    for(const role of ["طالب","ولي أمر"]){
      await page.getByText(role,{exact:true}).click();
      await next.click();
      await expect(page.getByRole("button",{name:"حفظ الملف الشخصي"})).toBeVisible();
      await expect(page.locator("select[name=subject]")).toHaveCount(0);
      expect(await fieldTop("name")).toBe(await fieldTop("phone"));
      await page.getByRole("button",{name:"رجوع"}).click();
    }
    await page.getByText("مدرس",{exact:true}).click();
    await next.click();
    for(const width of [1920,1440,1024,768,375]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>document.fonts.ready);
      const header=headerBounds.get(width);
      const profile=await page.locator('main section[aria-labelledby="profile-title"]').boundingBox();
      await page.screenshot({path:"test-results/google-profile-"+width+".png",fullPage:true});
      expect(profile?.width).toBeCloseTo(header!.width,0);
      expect(profile?.x).toBeCloseTo(header!.x,0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if(width>=1024){
        expect(await fieldTop("name")).toBe(await fieldTop("birth"));
        expect(await fieldTop("bio")).toBe(await fieldTop("approach"));
      }
      if(width===375)expect(await fieldTop("phone")).toBeGreaterThan(await fieldTop("name"));
    }
    const phone=page.locator('[name="phone"]');
    await phone.fill("abc١٢-34");await expect(phone).toHaveValue("1234");
    await phone.fill("9665123456789");await expect(phone).toHaveValue("966512345678");
    const photo=page.locator('input[name="photo"]');
    await photo.setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")});
    await expect(page.getByAltText("معاينة الصورة")).toBeVisible();
    await page.getByRole("button",{name:"حذف",exact:true}).click();
    await expect(page.getByAltText("معاينة الصورة")).toHaveCount(0);
    const country=page.locator('select[name="country"]'),region=page.locator('select[name="governorate"]'),city=page.locator('select[name="city"]');
    await expect(region).toBeDisabled();await expect(city).toBeDisabled();
    await country.selectOption("الأردن");await region.selectOption("العاصمة");await city.selectOption("عمّان");
    await country.selectOption("السعودية");await expect(region).toHaveValue("");await expect(city).toBeDisabled();
    await region.selectOption("مكة المكرمة");await city.selectOption("جدة");
    await page.locator('select[name="graduation"]').selectOption("2020");
    await expect(page.getByText("إضافة مادة أخرى")).toHaveCount(0);
    for(const [field,value] of Object.entries({phone:"01000000000",birth:"1998-03-20",qualification:"Bachelor",experience:"5",bio:"I teach in a synthetic school fixture.",approach:"Interactive examples"})){
      await page.locator('[name="'+field+'"]').fill(value);
    }
    await page.locator('select[name="subject"]').selectOption({index:1});
    await page.getByRole("button",{name:"إرسال طلب الانضمام"}).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("اختر المادة");
    expect(googleSubmissions).toEqual([]);
    for(const [stage,count] of [["الحضانة",2],["المرحلة الابتدائية",6],["المرحلة الإعدادية",3],["المرحلة الثانوية",3]] as const){
      await expect(page.getByRole("group",{name:stage,exact:true}).getByRole("checkbox")).toHaveCount(count);
    }
    await page.getByRole("group",{name:"المرحلة الابتدائية"}).getByRole("checkbox",{name:"الصف الأول الابتدائي"}).check();
    await page.getByRole("group",{name:"المرحلة الثانوية"}).getByRole("checkbox",{name:"الصف الثاني الثانوي"}).check();

    await page.getByRole("button",{name:"حفظ مسودة"}).click();
    await expect(page.getByText("اتحفظت المسودة بدون المرفقات")).toBeVisible();
    expect(savedTeacherDraft).not.toHaveProperty("consent");
    await country.selectOption("مصر");
    await page.getByRole("button",{name:"استرجاع المسودة"}).click();
    await expect(city).toHaveValue("جدة");
    await page.getByRole("button",{name:"إرسال طلب الانضمام"}).click();
    await expect(page).toHaveURL(/\/account\/teacher$/);
    await expect(page.getByRole("heading",{name:"موافقة الإدارة قيد الانتظار"})).toBeVisible();
    await expect(page.getByText("رقم المتابعة")).toHaveCount(0);
    await expect(page.locator('[name="national"]')).toHaveCount(0);
    await page.setViewportSize({width:1440,height:900});
    const sidebar=page.locator("aside").getByRole("navigation",{name:"أقسام لوحة المدرس"});
    await expect(sidebar.getByRole("link")).toHaveCount(12);
    await page.screenshot({path:"test-results/teacher-pending.png",fullPage:true});
    await sidebar.getByRole("link",{name:"مجموعاتي"}).click();
    await expect(page.getByRole("heading",{name:"القسم متاح بعد تفعيل حساب المدرس"})).toBeVisible();
    await sidebar.getByRole("link",{name:"حسابي"}).click();
    await expect(page.getByRole("button",{name:"تسجيل الخروج"})).toBeVisible();
    await page.goto("/teachers/track?reference=ignored");
    await expect(page).toHaveURL(/\/account\/teacher$/);
    await page.goto("/teachers/apply");
    await expect(page).toHaveURL(/\/account\/teacher$/);
    expect(googleSubmissions).toEqual(["register","apply"]);
    applicationState="unrelated";
    await page.reload();
    await expect(page.getByRole("alert").filter({hasText:"تعذّر تحميل بيانات طلب التدريس"})).toBeVisible();
    await expect(page.getByText("Test Applicant")).toHaveCount(0);
    applicationState="accepted";
    await page.reload();
    await expect(page.getByRole("heading",{name:"تم القبول المبدئي"})).toBeVisible();
    applicationState="rejected";
    await page.reload();
    await expect(page.getByRole("heading",{name:"لم تتم الموافقة على الطلب"})).toBeVisible();
    await expect(page.getByRole("link",{name:"تقديم طلب جديد"})).toHaveAttribute("href","/teachers/apply");
    await page.goto("/account/google");
    await expect(page.getByRole("heading",{name:"اختر نوع الحساب"})).toBeVisible();
    const cookies=await page.context().cookies();
    const session=cookies.find(c=>c.name==="sb-127-auth-token");
    expect(session).toBeTruthy();
    expect(Buffer.from(session!.value.slice(7),"base64url").toString()).not.toContain("never-persist-this-fixture");
    expect(cookies.some(c=>c.name==="liveschool-google-pkce")).toBe(false);
    // Sign out remains available on the recovery screen when identity verification fails.
    googleUser.identities[0].identity_data.email_verified=false;
    await page.reload();
    await expect(page.getByRole("heading",{name:"تعذّر استكمال التسجيل"})).toBeVisible();
    await page.getByRole("button",{name:"تسجيل الخروج"}).click();
    await expect.poll(async()=> (await page.context().cookies()).some(c=>c.name==="sb-127-auth-token")).toBe(false);
  } finally {applicationState="pending";savedTeacherDraft=null;googleSubmissions.length=0;googleUser.identities[0].identity_data.email_verified=true;googleFixture=false;}
});

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    fixtures.once("error", reject);
    fixtures.listen(54321, "127.0.0.1", resolve);
  });
});

test.afterAll(async () => {
  if (fixtures.listening) await new Promise<void>((resolve, reject) => {
    fixtures.close((error) => error ? reject(error) : resolve());
  });
});

for (const width of [375, 768, 1440]) {
  test(`guest applicant signup renders without CAPTCHA at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/teachers/apply");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/teachers\/apply$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "انضم كمدرس" })).toBeVisible();
    await expect(page.getByLabel("البريد الإلكتروني")).toHaveJSProperty("required", true);
    await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toBeVisible();
    await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "تسجيل الدخول", exact: true }).last()).toHaveAttribute("href", "/login?next=%2Fteachers%2Fapply");
    await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("confirmed roleless applicants reach the application even when profile RLS hides the row", async ({ page, baseURL }) => {
  await signInFixture(page, baseURL!);
  await page.goto("/");
  const header=page.locator("header[data-home-header]");
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({width,height:850});
    const dashboard=header.getByRole("link",{name:"لوحة التحكم"});
    await expect(dashboard).toBeVisible();
    await expect(dashboard).toHaveAttribute("href","/account/teacher");
    await expect(dashboard).toHaveCSS("background-color","rgb(32, 92, 73)");
    await expect(dashboard).toHaveCSS("color","rgb(255, 255, 255)");
    await expect(header.locator('a[href="/login"]')).toHaveCount(0);
    await expect(header.getByText("تسجيل الخروج")).toHaveCount(0);
    await expect(header.getByText("احجز حصة مجانية")).toHaveCount(0);
    if (width === 375) {
      await header.locator("#mobile-toggle").click();
      await expect(header.locator("#mobile-navigation")).toBeVisible();
      await expect(header.getByText("تسجيل الخروج")).toHaveCount(0);
      await expect(dashboard).toHaveCount(1);
      await header.locator("#mobile-toggle").click();
    }
    expect(await header.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await page.setViewportSize({width:1440,height:900});
  await header.getByRole("link",{name:"لوحة التحكم"}).click();
  await expect(page.getByRole("link", {name:/استكمال طلب التدريس/})).toBeVisible();
  for (const width of [320,375,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:850});
    const offset = await page.evaluate(() => {
      const edge = (selector:string) => document.querySelector(selector)!.getBoundingClientRect().right;
      return innerWidth < 1024 ? Math.abs(edge(".dashboard-header") - innerWidth) : Math.abs(edge(".dashboard-header > strong") - edge("main h1"));
    });
    expect(offset).toBeLessThan(1);
  }
  const applicantBell = page.locator(".dashboard-header summary");
  await applicantBell.click();
  await expect(page.locator(".dashboard-header details a")).toHaveAttribute("href", "/teachers/apply");
  await page.locator(".dashboard-header > strong").click();
  await expect(page.locator(".dashboard-header details")).not.toHaveAttribute("open", "");
  const logout = page.getByRole("button", {name:"تسجيل الخروج"});
  await expect(logout).toHaveCount(0);
  await page.goto("/account/teacher?section=account");
  await expect(logout).toBeVisible();
  await page.goto("/account/teacher?section=groups");
  await expect(page.getByText("القسم متاح بعد استكمال طلب التدريس وموافقة الإدارة.")).toBeVisible();
  await page.goto("/teachers/apply");
  await expect(page.getByRole("button", { name: "إرسال طلب الانضمام" })).toBeVisible();
  await expect(page.locator('input[name="fullName"]')).toHaveValue("");
  await expect(page.getByRole("button", { name: "إنشاء حساب متقدم وتأكيد البريد" })).toHaveCount(0);
  await expect(page.locator("main input[name=email]")).toHaveCount(0);
  await expect(page.locator('input[name="captchaToken"], script[src*="turnstile"]')).toHaveCount(0);
  await expect(logout).toHaveCount(0);
});

test("retired teacher tracking URL never renders a public lookup form", async ({page})=>{
  await page.goto("/teachers/track?reference=ignored");
  await expect(page).not.toHaveURL(/teachers\/track|reference=/);
  await expect(page.locator('input[name="reference"],input[name="captchaToken"]')).toHaveCount(0);
});


for (const role of ["admin", "manager", "teacher", "student", "parent", "customer_service", "support"]) {
  test(`isolated portal boundary for ${role} including suspension`, async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    const own = "/" + role.replace("_", "-");
    const denied = role === "admin" ? "/customer-service" : "/admin";
    portal = { role, active: true };
    try {
      await mockPortalEvents(page);
      await signInFixture(page, baseURL!);
      await page.goto(own);
      await expect(page).toHaveURL(url => url.pathname === own);
      await waitForDashboard(page);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.getByRole("main")).toBeVisible();
      const navigation = page.getByRole("navigation", { name: role === "student" ? "أقسام لوحة الطالب" : role === "teacher" ? "أقسام لوحة المدرس" : /أقسام الإدارة|أقسام لوحة التحكم|أقسام لوحة ولي الأمر/ });
      await expect(navigation.first()).toBeVisible();
      if (role === "teacher") await expect(page.getByRole("heading", { name: "لوحة المدرس" })).toBeVisible();
      await expect(page).toHaveURL(url => url.pathname === own);
      const target = role === "parent" ? "/parent/assignments"
        : ["admin", "manager"].includes(role) ? "/exam-management" : null;
      const examLinks = role==="parent" ? navigation.locator('a[href="/parent/assignments"]') : page.locator('nav a[href="/exams"], nav a[href="/exam-management"]');
      if (target) {
        await expect(examLinks.first()).toHaveAttribute("href", target);
      } else {
        await expect(examLinks).toHaveCount(0);
      }
      const destinations = await navigation.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")));
      for (const width of [320, 375, 390, 414, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: width === 768 ? 375 : 1000 });
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await expect(page.locator("main")).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await verifyHeader(page, width);
        if (process.env.HEADER_CAPTURE && [375,1440].includes(width)) {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: "docs/dashboard-header/"+process.env.HEADER_CAPTURE+"-"+role+"-"+width+".png", animations:"disabled"});
        }
        const trigger = page.getByRole("button", { name: "فتح القائمة", exact: true });
        const drawer = page.locator("dialog.dashboard-drawer");
        if (width < 1024) {
          await expect(navigation).toHaveCount(0);
          await trigger.click();
          await expect(drawer).toBeVisible();
          await expect.poll(() => drawer.evaluate(el => Math.round(el.getBoundingClientRect().right))).toBe(width);
          await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
          if (width === 768) {
            await navigation.getByRole("link").last().scrollIntoViewIfNeeded();
            await expect(navigation.getByRole("link").last()).toBeInViewport();
          }
          if (width === 375 && process.env.NAV_CAPTURE === "1") {
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({path: "docs/mobile-navigation/drawer-" + role + ".png", animations:"disabled"});
          }
        } else {
          await expect(trigger).toBeHidden();
          await expect(page.locator("aside").filter({has:navigation})).toBeVisible();
        }
        await expect(navigation).toHaveCount(1);
        await expect(navigation.locator('[aria-current="page"]')).toHaveAttribute("href", own);
        expect(await navigation.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")))).toEqual(destinations);
        if (width < 1024) {
          if (width === 320) await page.keyboard.press("Escape");
          else if (width === 390) await page.mouse.click(3, 80);
          else if (width === 414) await navigation.locator('[aria-current="page"]').click();
          else await drawer.getByRole("button", {name:"إغلاق القائمة"}).click();
          await expect(drawer).toBeHidden();
          await expect(page.locator("html")).not.toHaveCSS("overflow-y", "hidden");
          if (width !== 414) await expect(trigger).toBeFocused();
          if (width === 375 && process.env.NAV_CAPTURE === "1")
            await page.screenshot({path: "docs/mobile-navigation/after-" + role + ".png", animations:"disabled"});
        }
        if (process.env.LIVESCHOOL_CAPTURE_ROLES === "1") {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({
            path: `docs/teacher-dashboard-v2/screenshots/v21/${role}-${width}.png`,
            animations: "disabled", fullPage: true,
          });
        }
      }
      await page.setViewportSize({width:375, height:812});
      await page.getByRole("button", {name:"فتح القائمة"}).click();
      const next = navigation.getByRole("link").nth(1);
      const href = await next.getAttribute("href");
      await next.click();
      await expect(page.locator("dialog.dashboard-drawer")).toBeHidden();
      await expect(page).toHaveURL(href!, {timeout: 30000});
      await expect(page.getByRole("button", {name:"فتح القائمة"})).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      if (process.env.LIVESCHOOL_NAV_AUDIT === "1") {
        test.setTimeout(360_000);
        // Audit full document loads separately from the drawer's client-side navigation.
        const auditPage = await page.context().newPage();
        await mockPortalEvents(auditPage);
        for (const destination of destinations) {
          if (!destination?.startsWith("/")) throw Error("Missing internal destination");
          const response = await auditPage.goto(destination);
          expect.soft(response?.status(), destination).toBe(200);
          await waitForDashboard(auditPage);
          for (const width of [320,375,390,414,768,1024,1440,1920]) {
            await auditPage.setViewportSize({width, height:800});
            await verifyHeader(auditPage, width);
            const issues = await auditPage.evaluate(() => {
              const root = document.documentElement;
              const failures: string[] = [];
              if (root.scrollWidth > root.clientWidth) {
                failures.push("page " + root.scrollWidth + " / " + root.clientWidth);
                for (const node of document.querySelectorAll("main *")) {
                  const rect = node.getBoundingClientRect();
                  if (rect.left < -1 || rect.right > root.clientWidth + 1) failures.push(node.tagName + "." + node.className);
                  if (failures.length >= 5) break;
                }
              }
              for (const row of document.querySelectorAll("[data-scroll-tabs]")) {
                if (getComputedStyle(row).flexWrap !== "nowrap") failures.push("wrapping tab row");
              }
              return failures;
            });
            expect.soft(issues, destination + " at " + width).toEqual([]);
          }
        }
        await auditPage.close();
      }
      await page.goto(denied);
      await expect(page).toHaveURL(url => url.pathname === "/account" ||
        (url.pathname === "/" && url.searchParams.get("message") === "denied"));
      portal.active = false;
      await page.goto(own);
      await expect(page).toHaveURL(url => ["/", "/login"].includes(url.pathname));
      await expect(navigation).toHaveCount(0);
    } finally {
      portal = undefined;
    }
  });
}

const tabWidths = [320,375,390,414,768,1024,1440,1920];


const nestedDestinations = {
  admin: ["/admin/people?tab=teacher&view=applications","/admin/people?tab=teacher&view=reviews","طلبات التقديم"],
  manager: ["/exam-management?tab=reports","/exam-management?tab=overview","التقارير"],
  teacher: ["/teacher/assignments#exams","/teacher/assignments#homework","الاختبارات"],
  student: ["/student/courses?view=previous","/student/courses","السابقة"],
  parent: ["/finance?tab=orders","/finance?tab=overview","طلبات اشتراكات"],
  customer_service: ["/finance?tab=claims","/finance?tab=overview","طلبات دفع"],
  support: ["/support/requests","/support/activity","طلبات دعم العملاء"],
} as const;

for(const role of Object.keys(nestedDestinations) as (keyof typeof nestedDestinations)[]){
  test("nested navigation for "+role,async({page,baseURL})=>{
    test.setTimeout(120000);
    portal={role,active:true};
    overviewFixture=role==="admin";
    teachingFixture=role==="teacher";
    const [start,target,label]=nestedDestinations[role];
    try{
      await signInFixture(page,baseURL!);
      await page.goto(start);
      await waitForDashboard(page);
      const trigger=page.getByRole("button",{name:"فتح القائمة",exact:true});
      const drawer=page.locator("dialog.dashboard-drawer");
      const selected=page.locator("aside nav .nav-line a[aria-current=page]:visible,dialog[open] nav .nav-line a[aria-current=page]:visible");
      for(const width of tabWidths){
        await page.setViewportSize({width,height:820});
        const mobile=width<1024;
        if(mobile){await trigger.click();await expect(drawer).toBeVisible();await drawer.evaluate(async el=>{await Promise.all(el.getAnimations().map(animation=>animation.finished))})}
        await expect(selected).toHaveText(label);
        const nav=page.locator(mobile?"dialog.dashboard-drawer nav":"aside nav").first();
        const toggle=role==="support"?nav.locator("summary").first():nav.locator(".nav-line[data-active] button").last();
        await toggle.click();
        await expect(selected).toHaveCount(0);
        await expect(page).toHaveURL(start);
        if(mobile)await expect(drawer).toBeVisible();
        await toggle.click();
        await expect(selected).toHaveText(label);
        const panel=page.locator(mobile?"dialog.dashboard-drawer[open]":"aside:has(.nav-line):visible").first();
        await expect(panel).toHaveCSS("background-color","rgb(255, 255, 255)");
        await expect(panel).toHaveCSS("background-image","none");
        await expect(panel.locator('img[src="/awex-school-emerald.png"]')).toBeVisible();
        await expect(panel.locator('a[href*="track="]')).toHaveCount(0);
        const colors=await nav.evaluate(root=>{
          const errors:string[]=[];
          const emerald="rgb(4, 120, 87)";
          const gray="rgb(89, 103, 97)";
          const inspect=(el:Element,active:boolean)=>{
            const css=getComputedStyle(el);
            if(css.color!==(active?emerald:gray))errors.push(el.tagName+" color "+css.color);
            if(!["rgba(0, 0, 0, 0)","rgb(255, 255, 255)"].includes(css.backgroundColor)||
               css.backgroundImage!=="none"||css.boxShadow!=="none"||css.borderWidth!=="0px")
              errors.push(el.tagName+" decoration");
            if(el.matches("a,summary")&&css.fontWeight!==(active?"600":"400"))errors.push(el.textContent+" weight "+css.fontWeight);
          };
          for(const row of root.querySelectorAll(".nav-line,details > summary")){
            if(!row.getClientRects().length)continue;
            const active=row.matches("summary")?!!row.parentElement?.querySelector("[aria-current=page]"):row.hasAttribute("data-active");
            inspect(row,active);
            for(const child of row.querySelectorAll("a,button,svg"))inspect(child,active);
          }
          return errors;
        });
        expect(colors).toEqual([]);
        for(const parent of await selected.locator("xpath=ancestor::div[@data-branch]/div[contains(@class,'nav-line')]").all()){
          await expect(parent).toHaveAttribute("data-active","true");
          for(const button of await parent.locator("button").all())await expect(button).toHaveAttribute("aria-expanded","true");
        }
        const dots=await nav.evaluate(root=>Array.from(root.querySelectorAll<HTMLElement>(".nav-children .nav-line a,details .nav-line a"))
          .filter(a=>a.getClientRects().length).map(a=>{
            const dot=getComputedStyle(a,"::before");
            const line=a.closest(".nav-children");
            return {active:!!a.closest("[data-active].nav-line"),size:dot.height,color:dot.backgroundColor,
              edge:line?getComputedStyle(line).borderInlineStartWidth:"0px"};
          }));
        expect(dots.some(dot=>dot.active)).toBe(true);
        for(const dot of dots){
          expect(dot.size).toBe("6px");
          expect(dot.edge).toBe("0px");
          expect(dot.color).toBe(dot.active?"rgb(4, 120, 87)":"rgb(148, 163, 184)");
        }
        await selected.scrollIntoViewIfNeeded();
        await expect(selected).toBeInViewport();
        expect(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if(width===375||width===1440){
          await page.evaluate(()=>document.fonts.ready);
          await page.screenshot({path:"docs/nested-navigation/"+role+"-"+width+".png",animations:"disabled"});
        }
        await page.keyboard.press("Tab");
        await selected.focus();
        await expect(selected).toBeFocused();
        await expect(selected).toHaveCSS("outline-style","solid");
        await expect(selected).toHaveCSS("outline-width","2px");
        if(mobile){
          if(width===390)await page.mouse.click(2,100);
          else await page.keyboard.press("Escape");
          await expect(drawer).toBeHidden();
          await expect(trigger).toBeFocused();
        }
      }
      await page.setViewportSize({width:375,height:820});
      await trigger.click();
      await drawer.locator('a[href="'+target+'"]').first().click();
      await expect(drawer).toBeHidden();
      await expect(page).toHaveURL(target);
      await page.reload();
      await waitForDashboard(page);
      await page.setViewportSize({width:1440,height:820});
      await expect(selected).toHaveAttribute("href",target);
      await page.goBack();
      await expect(page).toHaveURL(start);
      await expect(selected).toHaveText(label);
      await page.goForward();
      await expect(page).toHaveURL(target);
      await expect(selected).toHaveAttribute("href",target);
    }finally{portal=undefined;overviewFixture=false;teachingFixture=false}
  });
}

test("nested destinations follow existing admin links",async({page,baseURL})=>{
  test.setTimeout(180000);
  portal={role:"admin",active:true};
  overviewFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:1440,height:840});
    await page.goto("/admin");
    await waitForDashboard(page);
    const rail=page.locator("aside nav").first();
    const paths=await rail.locator(".nav-children a").evaluateAll(links=>links.map(a=>a.getAttribute("href")!));
    expect(paths.length).toBeGreaterThanOrEqual(40);
    for(const href of new Set(paths)){
      const link=rail.locator('.nav-children a[href="'+href+'"]').first();
      for(const toggle of await link.locator("xpath=ancestor::div[@data-branch]/div[contains(@class,'nav-line')]/button").all()){
        if(await toggle.isVisible()&&await toggle.getAttribute("aria-expanded")==="false")await toggle.click();
      }
      await link.click({timeout:5000});
      await expect(page).toHaveURL(href);
      await waitForDashboard(page);
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.locator("main").first()).not.toHaveText("");
      await expect(page.getByText("Application error",{exact:false})).toHaveCount(0);
      await expect(rail.locator(".nav-line a[aria-current=page]"),href).toHaveCount(1);
      const current=await rail.locator(".nav-line a[aria-current=page]").getAttribute("href");
      await page.reload();
      await waitForDashboard(page);
      await expect(rail.locator(".nav-line a[aria-current=page]"),href).toHaveAttribute("href",current!);
      await expect(page).toHaveURL(href);
    }
  }finally{portal=undefined;overviewFixture=false}
});

async function checkTabRows(page: import("@playwright/test").Page, route: string, labels: string[]) {
  if(labels.includes("حالة الطلب"))await page.setViewportSize({width:1440,height:850});
  for (const label of labels) await expect.soft(page.locator(`[data-scroll-tabs][aria-label="${label}"]:visible`).first(),route+" "+label).toBeVisible({timeout:3000});
  const rows = page.locator("[data-scroll-tabs]:visible:not([aria-label=\"حالة الطلب\"])");
  const filterRows=page.locator('[data-scroll-tabs][aria-label="حالة الطلب"]');
  const filterCount=await filterRows.count();
  const rowCount = await rows.count();
  expect(rowCount,route).toBeGreaterThan(0);
  for (const width of tabWidths) {
    await page.setViewportSize({width, height:850});
    await expect.soft(filterRows).toHaveCount(filterCount);
    await expect.soft(rows, route+" at "+width).toHaveCount(rowCount,{timeout:1800});
    await expect.soft.poll(() => page.evaluate(() => {
      const errors: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth) errors.push("page overflow");
      for (const row of document.querySelectorAll<HTMLElement>("[data-scroll-tabs]")) {
        if (!row.getClientRects().length) continue;
        const name = row.ariaLabel ?? row.parentElement?.ariaLabel ?? "tabs";
        const style = getComputedStyle(row);
        const bounds = row.getBoundingClientRect();
        const left = bounds.left + row.clientLeft;
        const right = left + row.clientWidth;
        if (style.flexWrap !== "nowrap" || style.flexDirection !== "row" || style.direction !== "rtl" ||
            style.overflowX !== "auto" || bounds.left < -1 || bounds.right > innerWidth + 1) errors.push(name + " row");
        let previous = Infinity;
        for (const item of row.children) {
          const box = item.getBoundingClientRect();
          const css = getComputedStyle(item);
          if (!box.width || box.right > previous + 1 || css.flexShrink !== "0" ||
              css.whiteSpace !== "nowrap" || item.scrollWidth > item.clientWidth + 1) errors.push(name + " label " + item.textContent);
          if (item.matches('[aria-current]:not([aria-current=false]),[aria-selected=true],[aria-pressed=true]') &&
              (box.right > right + 1 || (box.width <= row.clientWidth && box.left < left - 1))) errors.push(name + " selection");
          previous = box.left;
        }
      }
      return errors;
    }), {message:route+" at "+width,timeout:1800}).toEqual([]);
  }
}

for (const role of ["admin","manager","teacher","student","parent","customer_service","support"]) {
  test("global internal tabs for "+role, async ({page,baseURL}) => {
    test.setTimeout(240000);
    portal = {role,active:true};
    overviewFixture = role === "admin";
    teachingFixture = role === "teacher";
    if (role === "student") calendarStart = "";
    try {
      await signInFixture(page,baseURL!);
      await mockPortalEvents(page);
      const visit = async (path: string, ...labels: string[]) => {
        await page.setViewportSize({width:1440,height:850});
        const response = await page.goto(path);
        expect.soft(response?.status(),path).toBe(200);
        await waitForDashboard(page);
        await page.evaluate(() => document.fonts.ready);
        const retained=labels.filter(label=>["مؤشرات الأداء","تصفية المحادثات","نطاق تاريخ الحضور","طريقة عرض الكالندر","أيام الحصص","أسئلة الاختبار","روابط Learner 1","مسارات المقررات المنشورة","حالة الطلب"].includes(label));
        for(const label of labels.filter(label=>!retained.includes(label)))
          await expect(page.locator('[data-scroll-tabs][aria-label="'+label+'"]')).toHaveCount(0);
        if(retained.length&&retained[0]!=="حالة الطلب")await checkTabRows(page,path,retained);
        if(labels.includes("حالة الطلب"))await expect(page.locator('[aria-label="حالة الطلب"]:visible')).toBeVisible();
        if(labels.length>retained.length)await expect(page.locator("aside nav [aria-current=page]:visible")).toHaveCount(1);
      };
      if (role === "admin") {
        await visit("/admin","مؤشرات الأداء");
        await visit("/admin/structure?tab=subjects","روابط القسم");
        await visit("/admin/groups?tab=allocation","روابط القسم");
        await visit("/admin/people?tab=student","روابط القسم","أقسام الطلاب");
        await visit("/admin/people?tab=teacher&view=applications","روابط القسم","أقسام إدارة المدرسين","حالة الطلب");
        await page.getByRole("button",{name:"عرض التفاصيل"}).first().click({timeout:6000});
        const steps=page.getByRole("navigation",{name:"خطوات المراجعة"}).locator("[data-scroll-tabs] button");
        await expect(steps).toHaveCount(5);
        await steps.last().press("Enter");
        await expect(steps.last()).toHaveAttribute("aria-current","step");
        await checkTabRows(page,"review dialog",[]);
        await page.keyboard.press("Escape");
        await visit("/admin/catalog?track=languages","أقسام المقررات","مسارات المقررات المنشورة");
        await visit("/admin/attendance?tab=reports","أقسام الحضور","نطاق تاريخ الحضور");
        await visit("/admin/schedule","أقسام الجدول","طريقة عرض الكالندر");
        await visit("/admin/service","روابط القسم");
        await visit("/admin/finance","أقسام إدارة المدرسين");
        await visit("/admin/chat","تصفية المحادثات");
        for (const preview of ["/admin/users","/admin/enrollments","/workspace/admin/group-chat"]) {
          await page.goto(preview);
          await expect(page).toHaveURL(url => url.pathname === "/account" && url.searchParams.get("message") === "section-unavailable");
        }
      }
      if (role === "teacher") {
        await visit("/teacher/help","تصفية المحادثات");
        await visit("/teacher/assignments#exams","أقسام التكليفات");
        await expect(page.locator('aside [href$="#exams"]:visible')).toHaveAttribute("aria-current","page");
        await visit("/teacher/sessions","أيام الحصص");
        const last = page.locator("[data-scroll-tabs] a").last();
        await last.click();
        await expect(last).toHaveAttribute("aria-current","date");
        await checkTabRows(page,"selected day",["أيام الحصص"]);
        await page.goto("/teacher/courses");
        await waitForDashboard(page);
        await page.getByRole("region",{name:"نسخ المقررات"}).getByText("إنشاء مقرر جديد",{exact:true}).click();
        await checkTabRows(page,"course details",["خطوات إعداد المقرر"]);
      }
      if(role === "student") {
        await visit("/student/support","تصفية المحادثات");
        await visit("/student/courses?view=previous","فترة الدراسة");
        await visit("/student/schedule","طريقة عرض الكالندر");
        const longAttempt = {...fixtureAttempt, questions:Array.from({length:45}, (_,i) =>
          ({...fixtureAttempt.questions[0],number:i+1,prompt:"سؤال "+(i+1)}))};
        await page.route("**/rpc/exam_attempt_view",route => route.fulfill({json:longAttempt}));
        await visit("/exams/"+attemptId,"أسئلة الاختبار");
        const questions = page.getByRole("navigation",{name:"أسئلة الاختبار"}).getByRole("button");
        await expect(questions).toHaveCount(45);
        await questions.last().press("Enter");
        await expect(questions.last()).toHaveAttribute("aria-current","step");
        await checkTabRows(page,"last question",["أسئلة الاختبار"]);
        await visit("/account?portal=student","أقسام التبويب");
      }
      if(role === "parent") {
        await visit("/parent/help","تصفية المحادثات");
        await visit("/parent","روابط Learner 1");
        await visit("/parent/schedule?student="+family[0].student_id,"طريقة عرض الكالندر");
      }
      if (role === "manager" || role === "admin") await visit("/exam-management","أقسام إدارة الاختبارات");
      if (["admin","manager","parent","customer_service"].includes(role)) await visit("/finance","أقسام التبويب");
      await visit(role === "teacher" ? "/teacher/inbox" : "/messages","تصفية المحادثات");
      const filters = page.getByRole("group",{name:"تصفية المحادثات"});
      await filters.getByRole("button",{name:"طلبات الدعم"}).click();
      await expect(filters.getByRole("button",{name:"طلبات الدعم"})).toHaveAttribute("aria-pressed","true");
      await checkTabRows(page,role+" tickets",["تصفية المحادثات"]);
    } finally {
      overviewFixture=false;
      teachingFixture=false;
      calendarStart=undefined;
      portal=undefined;
    }
  });
}

test("course tracks stay in the published catalog with filters and history",async({page,baseURL})=>{
  test.setTimeout(90000);
  portal={role:"admin",active:true};
  checkTracks=true;
  try{
    await signInFixture(page,baseURL!);
    await page.goto("/admin/catalog?track=languages&q=course&size=10&dir=desc&sort=title&stage=primary");
    await waitForDashboard(page);
    const tracks=page.getByRole("navigation",{name:"مسارات المقررات المنشورة"});
    const active=tracks.locator("a[aria-current=page]");
    await expect(page.locator('aside a[href*="track="],.dashboard-drawer a[href*="track="]')).toHaveCount(0);
    await expect(tracks.getByRole("link")).toHaveText(["عربي","إنجليزي"]);
    await expect(active).toHaveText("إنجليزي");
    await expect(page.locator("main")).toContainText("English course sample");
    await expect(page.locator("main")).toContainText("1 نتيجة");
    for(const width of tabWidths){
      await page.setViewportSize({width,height:820});
      await expect(tracks).toHaveCSS("flex-wrap","nowrap");
      await expect(active).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
      await expect(active).toHaveCSS("box-shadow",/inset/);
      await expect(active).toBeInViewport();
      if([375,768,1440].includes(width))await page.screenshot({path:"docs/nested-navigation/tracks-"+width+".png",animations:"disabled"});
    }
    await tracks.getByText("عربي",{exact:true}).click();
    await expect(page.locator("main")).toContainText("Arabic course sample");
    const params=new URL(page.url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({track:"arabic",q:"course",size:"10",dir:"desc",sort:"title",stage:"primary"});
    await page.reload();
    await expect(active).toHaveText("عربي");
    await page.goBack();
    await expect(active).toHaveText("إنجليزي");
    await page.goForward();
    await expect(active).toHaveText("عربي");
    await page.goto("/admin/catalog?tab=archived");
    await expect(tracks).toHaveCount(0);
  }finally{checkTracks=false;portal=undefined}
});

test("nested catalog keeps selection across history and resizing",async({page,baseURL})=>{
  portal = {role:"admin", active:true};
  overviewFixture = true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/admin/catalog?tab=enrollments");
    await waitForDashboard(page);
    const selected=page.locator("aside nav .nav-line a[aria-current=page]:visible,dialog[open] nav .nav-line a[aria-current=page]:visible");
    for(const width of tabWidths){
      await page.setViewportSize({width,height:740});
      if(width<1024)await page.getByRole("button",{name:"فتح القائمة"}).click();
      await expect(selected).toHaveText("طلبات الالتحاق");
      await expect(selected).toBeInViewport();
      if(width<1024)await page.keyboard.press("Escape");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    const table = page.locator("#enrollment-requests table");
    await expect(table).toBeVisible();
    await table.getByRole("button", {name:/عرض التفاصيل/}).first().click();
    const details = page.getByRole("dialog");
    await expect(details).toBeInViewport({ratio:0.99});
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await page.locator('aside [data-branch="/admin/catalog"] .nav-children a').first().press("Enter");
    await expect(page).toHaveURL("/admin/catalog");
    await page.goBack();
    await expect(selected).toHaveText("طلبات الالتحاق");
    await page.goForward();
    await expect(selected).toHaveText("المقررات");
    await expect(page.locator('main [data-scroll-tabs] a[aria-current=page]')).toHaveText("عربي");
  } finally { portal=undefined; overviewFixture=false; }
});

test("guest attendance deep links preserve valid session IDs only", async ({ request }) => {
  const path = "/admin/attendance/sessions/11111111-1111-4111-8111-111111111111";
  const result = await request.get(path, { maxRedirects: 0 });
  expect(result.status()).toBe(307);
  const url = new URL(result.headers().location!, result.url());
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("next")).toBe(path);
  const invalid = await request.get("/admin/attendance/sessions/invalid", { maxRedirects: 0 });
  expect(invalid.status()).toBe(307);
  expect(invalid.headers().location).toContain("section-unavailable");
});

test("contact page presents readable Arabic channel instructions", async ({ page }) => {
  await page.goto("/contact");
  for (const area of [page.locator("main"), page.locator("footer")]) {
    for (const phone of ["01092400443", "01202920009"]) {
      await expect(area.locator('a[href="tel:+2' + phone + '"]')).toHaveText(phone);
    }
    await expect(area.locator('a[href="mailto:info@awexen.com"]')).toBeVisible();
  }
  await expect(page.getByText("تواصل مع فريق LiveSchool عبر قنواتنا الرسمية.")).toBeVisible();
});

test.describe("seeded hierarchy", catalogJourneys);

for (const role of ["admin", "manager", "teacher", "parent", "student", "customer_service", "support"]) {
  test("exam navigation and scoped reads for " + role, async ({ page, baseURL }) => {
    portal = { role, active: true };
    rpcCalls.length = 0;
    try {
      await signInFixture(page, baseURL!);
      await page.goto("/exams");
      if (["customer_service", "support"].includes(role)) {
        await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
        expect(rpcCalls.filter(name => name.startsWith("exam_"))).toEqual([]);
      } else if (role==="teacher") {
        await expect(page).toHaveURL("/teacher/assignments");
        await expect(page.getByRole("heading",{name:"الاختبارات والواجبات"})).toBeVisible();
        expect(rpcCalls).toContain("teacher_workspace");
        expect([...new Set(rpcCalls.filter(name=>name.startsWith("exam_")))]).toEqual(["exam_review_list"]);
      } else if (["manager", "admin"].includes(role)) {
        await expect(page).toHaveURL(url => url.pathname === "/exam-management");
        await expect(page.getByRole("heading", { name: "إدارة الاختبارات والتقارير" })).toBeVisible();
        expect(rpcCalls).toContain("exam_reports");
        expect(rpcCalls.includes("exam_author_scopes")).toBe(role !== "manager");
      } else {
        await waitForDashboard(page);
        await expect(page.getByText(/نتيجة منشورة/)).toHaveCount(1);
        await expect(page.getByText(/نتيجة منشورة/)).toBeVisible();
        expect(rpcCalls).toContain("exam_results");
        expect(rpcCalls.includes("exam_available")).toBe(role === "student");
        expect(rpcCalls.includes("exam_attempt_history")).toBe(role === "student");
      }
      if (role !== "student") {
        await page.goto("/exams/" + attemptId);
        await expect(page.getByText("اختر إجابة واحدة")).toHaveCount(0);
        expect(rpcCalls).not.toContain("exam_attempt_view");
        expect(rpcCalls).not.toContain("exam_begin");
        return;
      }
      await page.getByRole("button", { name: "بدء الاختبار أو استئنافه" }).click();
      await expect(page).toHaveURL(url => url.pathname === "/exams/" + attemptId);
      await expect(page.getByRole("radio", { name: "خيار أول" })).toBeVisible();
      await expect(page.getByRole("link", { name: "العودة إلى الاختبارات والنتائج" })).toHaveAttribute("href", "/exams");
      expect(rpcCalls).toContain("exam_begin");
      expect(rpcCalls).toContain("exam_attempt_view");
      let allowSave = false;
      const writes: string[] = [];
      await page.route("http://127.0.0.1:54321/rest/v1/rpc/exam_*", async route => {
        const request = route.request();
        const name = new URL(request.url()).pathname.split("/").at(-1)!;
        if (name === "exam_attempt_view") return route.fulfill({ json: fixtureAttempt });
        expect(request.postDataJSON().p_attempt).toBe(attemptId);
        writes.push(name);
        if (name === "exam_save_answer") {
          expect(request.postDataJSON().p_response).toEqual([0]);
          return route.fulfill({ json: allowSave });
        }
        return route.fulfill({ json: "2026-12-16T10:02:00Z" });
      });
      await page.getByRole("radio", { name: "خيار أول" }).check();
      const submit = page.getByRole("button", { name: "تسليم نهائي" });
      await submit.click();
      await expect(page.getByText(/تعذّر حفظ بعض الإجابات/)).toBeVisible();
      await expect(submit).toBeEnabled();
      expect(writes).toContain("exam_save_answer");
      expect(writes).not.toContain("exam_submit");
      allowSave = true;
      await submit.click();
      await expect(page.getByText("تم تسليم الاختبار.")).toBeVisible();
      expect(writes.at(-1)).toBe("exam_submit");
      expect(writes.filter(name => name === "exam_submit")).toHaveLength(1);
      await page.goto("/exams/" + examId);
      await expect(page.getByText("اختر إجابة واحدة")).toHaveCount(0);
    } finally {
      portal = undefined;
    }
  });
}

test("service pages deny a student before reading the queue, then allow assigned service work", async ({ page, baseURL }) => {
  const pages = ["/customer-service", "/customer-service/requests", "/customer-service/activity", "/customer-service/remedial-classes"];
  portal = { role: "student", active: true };
  rpcCalls.length = 0;
  try {
    await signInFixture(page, baseURL!);
    for (const path of pages) {
      await page.goto(path);
      await expect(page).toHaveURL(url => url.pathname === "/" && url.searchParams.get("message") === "denied");
    }
    expect(rpcCalls).not.toContain("service_escalation_targets");
    portal.role = "customer_service";
    await page.goto(pages[1]);
    await expect(page.getByText("طلب مسند للتجربة").first()).toBeVisible();
    expect(rpcCalls).toContain("service_escalation_targets");
    await page.goto(pages[2]);
    await expect(page.getByRole("heading", { name: "سجل النشاط" })).toBeVisible();
    portal.active = false;
    await page.goto(pages[1]);
    await expect(page.getByText("طلب مسند للتجربة")).toHaveCount(0);
    await expect(page).toHaveURL(url => ["/", "/login", "/account"].includes(url.pathname));
  } finally {
    portal = undefined;
  }
});

test("subject teacher cards scroll horizontally within the mobile row", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/subjects/math");
  const row = page.getByRole("region", { name: "بطاقات مدرسو المادة" }).locator(".overflow-x-auto");
  const cards = row.getByRole("link");
  await expect(cards).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  // Two 144px cards fit side by side at 375px. Exercise scrolling on a narrower phone.
  await page.setViewportSize({width:320,height:812});
  expect(await row.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await cards.last().scrollIntoViewIfNeeded();
  await expect.poll(() => row.evaluate((element) => Math.abs(element.scrollLeft))).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await cards.last().click();
  await expect(page).toHaveURL("/teachers/"+publicTeacherId("mahmoud-samir"));
});

test("public header spans the viewport and stays at the top while scrolling",async({page})=>{
  await page.goto("/teachers");
  const header=page.locator("header[data-home-header]");
  for(const width of [375,1280,1440,1920]){
    await page.setViewportSize({width,height:650});
    await page.evaluate(()=>window.scrollTo({top:350,behavior:"instant"}));
    await expect(header).toHaveCSS("position","fixed");
    expect(await header.boundingBox()).toMatchObject({x:0,y:0,width});
    if(width<1280)await header.locator("#mobile-toggle").click();
    await expect(header.getByRole("link",{name:"المجموعات",exact:true})).toHaveAttribute("href","/groups");
    if(width<1280)await header.locator("#mobile-toggle").click();
    else await expect(header.getByRole("navigation",{name:"التنقل الرئيسي"})).toHaveCSS("column-gap","24px");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
});

test("teachers directory combines stage, year and subject and resets pagination",async({page})=>{
  pagedDirectory=true;
  try{
    await page.setViewportSize({width:375,height:812});
    await page.goto("/teachers");
    const cards=page.locator("main h2");
    const next=page.getByRole("button",{name:"التالي",exact:true});
    const previous=page.getByRole("button",{name:"السابق",exact:true});
    await expect(page.getByRole("link",{name:"انضم كمدرس"})).toHaveCount(0);
    await expect(cards).toHaveCount(12);
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(cards.first()).toHaveText("مدرس 13");
    await next.click();
    await expect(cards).toHaveCount(1);
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(cards).toHaveCount(12);
    const stage=page.getByRole("combobox",{name:"المرحلة الدراسية"});
    const year=page.getByRole("combobox",{name:"السنة الدراسية"});
    await stage.selectOption("primary");
    await expect(cards.first()).toHaveText("مدرس 1");
    await expect(year.locator("option")).toHaveCount(3);
    await year.selectOption("primary-2");
    await expect(cards).toHaveCount(7);
    await page.getByRole("combobox",{name:"المادة"}).selectOption("العلوم");
    await expect(cards).toHaveCount(4);
    await stage.selectOption("secondary");
    await expect(year).toHaveValue("");
    await expect(cards).toHaveCount(2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
  } finally {pagedDirectory=false;}
});

test("the teachers directory filters by subject and shows square portraits above names", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/teachers");
  let previousTop = -Infinity;
  for (const teacher of teachers) {
    const card = page.locator(`main a[href="/teachers/${publicTeacherId(teacher.id)}"]`);
    await expect(card).toBeVisible();
    const portrait = card.locator("img");
    await portrait.scrollIntoViewIfNeeded();
    await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect((await portrait.boundingBox())?.width).toBeGreaterThanOrEqual(80);
    const box = await card.evaluate((element) => ({
      top: element.getBoundingClientRect().top + window.scrollY,
      height: element.getBoundingClientRect().height,
    }));
    expect(box.top).toBeGreaterThan(previousTop);
    const image = (await portrait.boundingBox())!;
    expect(image.width).toBeCloseTo(image.height, 0);
    expect((await card.getByRole("heading").boundingBox())!.y).toBeGreaterThanOrEqual(image.y + image.height);
    await expect(card.getByText("عرض ملف المدرس")).toBeVisible();
    await expect(card.locator("p").last()).toHaveCSS("-webkit-line-clamp", "2");
    previousTop = box.top;
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const filter = page.getByRole("combobox",{name:"المادة"});
  await filter.selectOption({label:"الرياضيات"});
  await expect(page.locator('main a[href^="/teachers/"]').filter({hasText:"عرض ملف المدرس"})).toHaveCount(2);
  await expect(page.locator("main h2")).toHaveText(teachers.filter(t=>t.subjectId==="math").map(t=>t.name));
  await filter.selectOption("");
  await expect(page.locator("main h2")).toHaveCount(teachers.length);
  await page.locator(`main a[href="/teachers/${publicTeacherId("ahmed-hassan")}"]`).click();
  await expect(page).toHaveURL("/teachers/"+publicTeacherId("ahmed-hassan"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/teachers");
  const desktopPortrait = page.locator(`main a[href="/teachers/${publicTeacherId("ahmed-hassan")}"] img`);
  expect((await desktopPortrait.boundingBox())?.width).toBeGreaterThanOrEqual(96);
});

for (const width of [375, 768, 1440]) {
  test(`staff dashboards and team form are responsive and accessible at ${width}px`, async ({page,baseURL}) => {
    test.setTimeout(120_000);
    const {default:AxeBuilder}=await import("@axe-core/playwright");
    const errors:string[]=[];
    page.on("pageerror",error=>errors.push(error.message));
    await mockPortalEvents(page);
    await page.setViewportSize({width,height:1000});
    const check=async (path:string)=>{
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBeLessThanOrEqual(width);
      const scan=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      expect.soft(scan.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),path).toEqual([]);
    };
    try {
      await signInFixture(page,baseURL!);
      for (const role of ["manager","support","customer_service"]) {
        portal={role,active:true};
        const home="/"+role.replace("_","-");
        for(const suffix of ["","/requests","/activity",...(role==="manager"?["/team"]:[])]){
          const path=home+suffix;
          if(role==="manager" && ["/team","/activity"].includes(suffix)){
            const result=await page.request.get(path,{maxRedirects:0});
            expect(result.status()).toBe(307);
            const target=new URL(result.headers().location!,baseURL);
            expect(target.pathname).toBe("/account");
            expect(target.searchParams.get("message")).toBe("section-unavailable");
            expect(target.searchParams.get("portal")).toBe(role);
            continue;
          }
          expect((await page.goto(path))?.status()).toBe(200);
          await expect(page).toHaveURL(path);
          await expect(page.getByRole("heading",{level:1})).toBeVisible();
          await waitForDashboard(page);
          const rail=page.locator("aside:visible");
          await expect(rail).toHaveCount(width>=1024?1:0);
          if(width<1024)await page.getByRole("button",{name:"فتح القائمة"}).click();
          await expect(page.locator('nav a[aria-current="page"]:visible')).toHaveAttribute("href",path);
          if(width<1024)await page.keyboard.press("Escape");
          await check(path);
        }
      }
      portal={role:"admin",active:true};
      await page.goto("/account");
      const form=page.locator('form:has(select[name="role"])');
      await expect(form.getByRole("button",{name:"إنشاء الحساب",exact:true})).toBeVisible();
      for(const role of ["manager","support","customer_service"]){
        await form.locator("select").selectOption(role);
        await expect(form.locator("select")).toHaveValue(role);
      }
      await expect(form.locator('option[value="owner"]')).toHaveCount(0);
      await check("/account");
      expect(errors).toEqual([]);
    } finally {portal=undefined;}
  });
}

for (const width of [375, 768, 1440]) {
  test(`weekly calendar renders its lessons without document overflow at ${width}px`, async ({
    page,baseURL,
  }) => {
    const {default:AxeBuilder}=await import("@axe-core/playwright");
    portal={role:"student",active:true};
    calendarStart="";
    try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/student/schedule");
    await expect(
      page.getByRole("heading", { name: "كالندر الحصص الأسبوعي", exact: true }),
    ).toBeVisible();
    expect(calendarStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await page.getByLabel("انتقل إلى تاريخ",{exact:true}).fill(calendarStart!);
    const calendar = page.getByRole("region", {
      name: "تقويم الحصص الأسبوعي القابل للتمرير",
      exact: true,
    });
    await expect(page.locator("#main-content")).toHaveCount(1);
    await expect(calendar).toHaveCount(1);
    await expect(calendar.getByRole("button")).toHaveCount(3);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "يوم", exact: true }).click();
    await expect(
      page
        .getByRole("region", { name: "تقويم حصص اليوم", exact: true })
        .getByRole("button"),
    ).toHaveCount(1);
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(scan.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
    await page.getByRole("region",{name:"تقويم حصص اليوم"}).getByRole("button").click();
    await expect(page.getByRole("dialog").getByRole("link",{name:"تحقّق من إمكانية الانضمام"}))
      .toHaveAttribute("href","/student/schedule?join="+examId);
    } finally {portal=undefined;calendarStart=undefined;}
  });
}

test("calendar lesson details, week controls, date picker, course filters and empty states work", async ({
  page,baseURL,
}) => {
  const {default:AxeBuilder}=await import("@axe-core/playwright");
  portal={role:"student",active:true};
  calendarStart="";
  try {
  await mockPortalEvents(page);
  await signInFixture(page,baseURL!);
  await page.goto("/student/schedule");
  await waitForDashboard(page);
  const date=page.getByLabel("انتقل إلى تاريخ",{exact:true});
  await date.fill(calendarStart!);
  await expect(date).toHaveValue(calendarStart!);
  await page.getByRole("button", { name: /^فكرة جديدة في الرياضيات/ }).click();
  await expect(page.getByRole("dialog")).toContainText("أ. أحمد حسن");
  const dialog=page.getByRole("dialog");
  await expect(dialog).toContainText("الموعد — القاهرة");
  await expect(dialog.getByRole("link")).toHaveAttribute("href","/student/schedule?join="+examId);
  await expect(dialog.locator('a[href^="http"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "الأسبوع التالي", exact: true })
    .click();
  await expect(
    page.getByText("لا توجد حصص في هذا الأسبوع.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "اليوم", exact: true }).click();
  await expect(date).toHaveValue(new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Cairo"}).format(new Date()));
  await date.fill(calendarStart!);
  await page
    .getByLabel("تصفية حسب المقرر", { exact: true })
    .selectOption(examId);
  const calendar = page.getByRole("region", {
    name: "تقويم الحصص الأسبوعي القابل للتمرير",
    exact: true,
  });
  await expect(calendar.getByRole("button")).toHaveCount(1);
  await expect(calendar.getByRole("button")).toHaveAccessibleName(
    /^القراءة وبناء المعنى/,
  );
  await page.getByLabel("انتقل إلى تاريخ", { exact: true }).fill(shiftCalendarDate(calendarStart!,1));
  await page.getByRole("button", { name: "يوم", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "تقويم حصص اليوم", exact: true })
      .getByRole("button"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "اليوم التالي", exact: true }).click();
  await expect(
    page.getByText("لا توجد حصص في هذا اليوم للمقرر المختار.", { exact: true }),
  ).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  } finally {portal=undefined;calendarStart=undefined;}
});

test("admin creates staff via server action and rejects duplicate or retired roles",async({page,baseURL})=>{
  portal={role:"admin",active:true};
  createdStaff=[];
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account");
    const form=page.locator('form:has(select[name="role"])');
    const sidebar=page.getByRole("complementary");
    await expect(sidebar).toBeVisible();
    const panel=await form.boundingBox();
    expect(panel!.x+panel!.width).toBeLessThanOrEqual((await sidebar.boundingBox())!.x);
    const add=async(role:string,email:string)=>{
      await form.locator('[name="name"]').fill("عضو اختبار");
      await form.locator('[name="email"]').fill(email);
      await form.locator('[name="password"]').fill(crypto.randomUUID());
      await form.locator("select").selectOption(role);
      await form.getByRole("button",{name:"إنشاء الحساب"}).click();
    };
    await expect(form.locator('option[value="owner"]')).toHaveCount(0);
    for(const role of ["manager","support","customer_service"]){
      const email=role+"@example.test";
      await test.step("Submit "+role,()=>add(role,email));
      await expect(page.getByText(email,{exact:true})).toBeVisible();
      expect(createdStaff.find((entry:StaffFixture)=>entry.email===email)?.role).toBe(role);
    }
    await test.step("Duplicate address",()=>add("manager","MANAGER@example.test"));
    await expect(page).toHaveURL("/account?message=add-failed");
    expect(createdStaff).toHaveLength(3);
    portal.role="manager";
    await page.goto("/account");
    await expect(form).toHaveCount(0);
    await expect(page.getByText("support@example.test",{exact:true})).toHaveCount(0);
  } finally {createdStaff=undefined;portal=undefined;}
});

test("a student cannot open an unrelated group by its direct link", async ({page,baseURL})=>{
  portal={role:"student",active:true};
  try {
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const calls:string[]=[];
    page.on("request",request=>{
      const url=new URL(request.url());
      if(/\/rpc\/|\/storage\/|\/api\/portal-file/.test(url.pathname)) calls.push(url.pathname);
    });
    const path="/messages?thread="+examId;
    await page.goto(path);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("status").filter({hasText:"المحادثة غير متاحة"})).toContainText("صلاحية الوصول");
    await expect(page.getByRole("log")).toHaveCount(0);
    const denied=page.locator("main section").filter({hasText:"المحادثة غير متاحة"});
    await expect(denied.locator("textarea")).toHaveCount(0);
    await expect(page.getByPlaceholder("اكتب رسالتك هنا...")).toHaveCount(0);
    await expect(page.locator('main textarea[name="body"]')).toHaveCount(1);
    expect(calls).toContain("/rest/v1/rpc/messaging_thread_list");
    expect(calls.filter(path=>/history|thread_files|mark_message_thread_read|send_message|storage|portal-file/.test(path))).toEqual([]);
  } finally {portal=undefined;}
});

test("teacher rejects whitespace-only names without changing saved profile",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  teachingFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=teacher");
    const main=page.getByRole("main");
    await main.getByText("الملف التعليمي وطلبات التعديل",{exact:true}).click();
    const previous=await main.locator("h1").innerText();
    const form=main.locator('form:has(input[name="educationalName"])');
    await expect(form.locator('input[name="fullName"], input[name="full_name"]')).toHaveCount(0);
    const field=form.locator('input[name="educationalName"]');
    const original=await field.inputValue();
    const submissions:string[]=[];
    page.on("request",r=>{if(r.method()==="POST" && r.headers()["next-action"]) submissions.push(r.url());});
    for (const value of ["   ","  أ  "]) {
      await form.locator('[name="phone"]').fill("01000000000");
      await form.locator('[name="qualification"]').fill("Teacher degree");
      await form.locator('[name="bio"]').fill("Teaching mathematics in a synthetic fixture.");
      await field.fill(value);
      await form.getByRole("button",{name:"إرسال التعديلات للإدارة"}).click();
      await expect(form.getByRole("alert")).toContainText("اكتب اسم المدرس");
      await expect(field).toBeFocused();
      await form.getByRole("button",{name:"إلغاء التعديلات"}).click();
      await expect(field).toHaveValue(original);
      await expect(main.locator("h1")).toHaveText(previous);
    }
    expect(submissions).toEqual([]);
  } finally {portal=undefined;teachingFixture=false;}
});

test("parent bookmarks select only linked learners and stop showing data after unlink", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  const id = family[1].student_id;
  const bookmark = "/parent/courses/" + id;
  try {
    await signInFixture(page, baseURL!);
    await page.goto(bookmark);
    await expect(page).toHaveURL("/parent/courses?student=" + id);
    const cards = page.locator("main li");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Learner 2");
    await expect(page.getByRole("link", { name: "واجبات الطالب" })).toHaveAttribute("href", "/parent/assignments?student=" + id);
    await page.getByRole("link", { name: "تقدّم الطالب" }).click();
    await expect(page).toHaveURL("/parent/progress?student=" + id);
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Progress 2");
    linked = family.slice(0, 1);
    await page.reload();
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    await page.goto(bookmark);
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    portal.role = "student";
    await page.goto(bookmark);
    await expect(page).toHaveURL(url => url.pathname === "/account");
    await page.goto("/student/courses");
    await expect(page).toHaveURL("/student/courses");
    await expect(page.locator("main h1")).toHaveText("مقرراتي");
    await expect(cards).toHaveCount(0);
  } finally {
    linked = family;
    portal = undefined;
  }
});

test("PA-08-02 parent indicator follows approved weights and hides incomplete totals",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    const path="/parent/progress?student="+family[1].student_id;
    const heading=page.getByRole("heading",{name:"المؤشر الأكاديمي"});
    await page.goto(path);
    await expect(page.getByText("Progress 2",{exact:true})).toBeVisible();
    await expect(page.getByText("Progress 1",{exact:true})).toHaveCount(0);
    await expect(heading).toHaveCount(0);
    indicatorFixture="lessons";
    await page.reload();
    await expect(heading.locator("..").locator("strong")).toHaveText("25%");
    indicatorFixture="incomplete";
    await page.reload();
    await expect(heading.locator("..")).toContainText("البيانات المتاحة لا تكفي");
    await expect(heading.locator("..").locator("strong")).toHaveCount(0);
    await expect(page.getByText("Progress 2",{exact:true})).toBeVisible();
  }finally{indicatorFixture="off";portal=undefined;}
});

// The streamed page can briefly contain both the incoming and outgoing tree.
// Require exactly one visible match after React commits the new tree.
async function uniqueVisible(target: import("@playwright/test").Locator){
  await expect(async()=>{
    await expect(target).toHaveCount(1,{timeout:800});
    await expect(target).toBeVisible({timeout:800});
  }).toPass({timeout:5000});
}

test("PA-01-01 PA-01-03 PA-01-04 family transitions and authorized priorities",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  householdFixture=true;
  linked=[];
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto("/parent");
    await expect(page.getByText(/لا يوجد أبناء مرتبطون/)).toHaveCount(1);
    await uniqueVisible(page.getByText(/لا يوجد أبناء مرتبطون/));
    await expect(page.getByText("طلب الربط قيد المراجعة")).toHaveCount(0);
    portal.proof=true;
    await page.reload();
    await uniqueVisible(page.getByRole('link',{name:'طلب الربط قيد المراجعة'}));
    portal.proof=false;
    linked=family;
    await page.reload();
    const cards=page.getByRole("article");
    await expect(cards).toHaveCount(2);
    await expect(cards.first().locator("dd").first()).toHaveText("0");
    for(const [index,child] of family.entries()){
      await page.locator('select[name="student"]:visible').selectOption(child.student_id);
      await page.getByRole("button",{name:"عرض",exact:true}).click();
      await page.waitForURL(url=>url.searchParams.get("student")===child.student_id);
      await expect(cards).toHaveCount(1);
      await expect(cards.locator("h2")).toHaveText([child.profiles.display_name]);
      await expect(page.getByText(/Hidden note/)).toHaveCount(0);
      await expect(cards.locator('a[href*="remedial-classes"]')).toHaveCount(index);
      await expect(cards.getByText(/رصيد مطلوب/)).toHaveCount(1-index);
      if(index)await expect(cards).toHaveText([/تقوية[\s\S]*Science Two[\s\S]*80٪/]);
      else await expect(page.getByText(/Science Two/)).toHaveCount(0);
    }
  }finally{linked=family;householdFixture=false;portal=undefined;}
});

test("PA-01-02 PA-01-05 sibling shortcuts recheck permissions in an existing session",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  householdFixture=true;
  const id=family[1].student_id;
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto("/parent?student="+id);
    await page.locator("main article").getByRole("link",{name:"التواصل مع المدرس"}).click();
    await uniqueVisible(page.getByRole("heading",{name:/التواصل بشأن Learner 2/}));
    linked=family.map(l=>({...l,guardian_access:["finance"]}));
    await page.reload();
    await uniqueVisible(page.getByText("الطالب المحدد غير متاح لهذا الحساب."));
    await page.goto("/parent?student="+id);
    const card=page.locator("main article");
    await uniqueVisible(card);
    await expect(card.locator("dd")).toHaveCount(0);
    await expect(card.getByText(/Science Two|التواصل مع المدرس/)).toHaveCount(0);
    await expect(card).toHaveCount(1);
    await card.getByRole("link",{name:"الاشتراكات والمدفوعات · Learner 2",exact:true}).click();
    await uniqueVisible(page.getByRole("heading",{name:/الاشتراكات والمدفوعات · Learner 2/}));
    linked=family.map(l=>({...l,guardian_access:["academic"]}));
    await page.reload();
    await uniqueVisible(page.getByText("الطالب المحدد غير متاح لهذا الحساب."));
    await page.goto("/parent?student="+family[0].student_id);
    await uniqueVisible(card);
    await expect(card.getByText(/رصيد مطلوب|الاشتراكات والمدفوعات/)).toHaveCount(0);
    linked=[];
    await page.reload();
    await uniqueVisible(page.getByText("الطالب المحدد غير متاح لهذا الحساب."));
  }finally{linked=family;householdFixture=false;portal=undefined;}
});

test("PA-04-01 parent records a shared choice and loses write access with booking permission",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  householdFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto("/parent/remedial-classes?student="+family[1].student_id);
    await uniqueVisible(page.getByRole("heading",{name:"Math Two"}));
    await page.getByRole("button",{name:"حفظ التوصية"}).click();
    await expect(page.locator("article p")).toHaveText(["محفوظة"]);
    expect(familyChoice).toBe("saved");
    await page.getByRole("button",{name:"رفض التوصية"}).click();
    await expect(page.locator("article p")).toHaveText(["مرفوضة"]);
    expect(familyChoice).toBe("declined");
    linked=family.map(l=>({...l,guardian_access:["academic"]}));
    await page.reload();
    await expect(page.locator("article p")).toHaveText(["مرفوضة"]);
    await expect(page.locator("article button")).toHaveCount(0);
    await page.goto("/parent/remedial-classes?student="+family[0].student_id);
    await uniqueVisible(page.getByText("لا توجد توصيات معتمدة حاليًا."));
    await expect(page.getByText("Math Two")).toHaveCount(0);
  }finally{familyChoice=null;linked=family;householdFixture=false;portal=undefined;}
});

test("PA-03-01 PA-03-02 PA-03-03 PA-03-05 current and historical plans keep child context",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  householdFixture=true;
  const student=family[1].student_id;
  const url="/parent/courses?student="+student;
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto(url);
    const main=page.getByRole("main");
    const filter=main.getByLabel("عرض المقررات");
    await expect(main.getByRole("listitem")).toHaveCount(2);
    await filter.selectOption("current");
    await expect(main.getByRole("listitem")).toHaveCount(1);
    await main.getByText("خطة المقرر").click();
    await expect(main).toContainText("Lesson A · نص · مرفق · تدريب · مكتمل");
    await expect(main.locator("details a, video, iframe, audio")).toHaveCount(0);
    await main.getByRole("button",{name:"عرض كجدول"}).click();
    await expect(main.getByRole("table")).toContainText("Morning group");
    await expect(main.getByRole("table")).not.toContainText("Archived Science");
    await filter.selectOption("past");
    await expect(main.getByRole("table")).toContainText("Past group");
    await expect(main.getByRole("table").getByRole("link")).toHaveCount(0);
    await filter.selectOption("current");
    const course=new URL((await main.getByText("التواصل مع مدرس المقرر").getAttribute("href"))!,baseURL!).searchParams.get("course");
    expect(course).toBeTruthy();
    const kind="guardian:"+student;
    await page.route("**/rpc/messaging_contact_list",route=>route.fulfill({json:[
      {kind,scope:course,counterpart:attemptId,title:"Scoped Teacher"},
      {kind,scope:examId,counterpart:attemptId,title:"Wrong Course"},
      {kind:"guardian:"+family[0].student_id,scope:course,counterpart:attemptId,title:"Wrong Child"}
    ]}));
    await page.route("**/rpc/open_message_thread",route=>route.fulfill({json:examId}));
    await page.route("**/rpc/my_thread_controls",route=>route.fulfill({json:[]}));
    await main.getByText("مراسلة مدرس المقرر بشأن المجموعة").click();
    await uniqueVisible(page.getByRole("button",{name:"Scoped Teacher"}));
    await expect(page.getByText(/Wrong Course|Wrong Child/)).toHaveCount(0);
    const pending=page.waitForRequest("**/rpc/open_message_thread");
    await page.getByRole("button",{name:"Scoped Teacher"}).click();
    expect((await pending).postDataJSON()).toEqual({p_kind:kind,p_scope:course,p_counterpart:attemptId});
    await page.waitForURL(u=>u.searchParams.get("thread")===examId);
    linked=family.map(c=>({...c,guardian_access:["academic"]}));
    await page.goto(url);
    await uniqueVisible(main.getByText("Family Math"));
    await expect(main.getByText(/التواصل مع مدرس المقرر|اشتراكات Learner|مراسلة مدرس/)).toHaveCount(0);
    linked=family.slice(0,1);
    await page.reload();
    await uniqueVisible(page.getByText("الطالب المحدد غير متاح لهذا الحساب."));
    await expect(page.getByText("Family Math")).toHaveCount(0);
  }finally{linked=family;householdFixture=false;portal=undefined;}
});

test("PA-11-04 parent submits a confidential complaint on their selected ticket",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  complaintFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.route("**/rpc/messaging_tickets",route=>route.fulfill({json:[{id:examId,title:"Family request",unread:0,status:"open"}]}));
    await page.route("**/rpc/messaging_ticket_history",route=>route.fulfill({json:[]}));
    await page.route("**/rpc/my_thread_controls",route=>route.fulfill({json:[]}));
    await page.goto("/parent/help?ticket="+examId);
    const panel=page.locator("details").filter({hasText:"شكوى سرية للإدارة"});
    await panel.locator("summary").click();
    await panel.locator("textarea").fill("Private QA");
    await panel.getByRole("button",{name:"حفظ",exact:true}).click();
    await expect(panel.getByRole("status")).toHaveText("تم الحفظ.");
    await page.goto("/parent/help?ticket="+attemptId);
    await uniqueVisible(page.getByText("المحادثة غير متاحة",{exact:true}));
    await expect(panel).toHaveCount(0);
  }finally{complaintFixture=false;portal=undefined;}
});

test("PA-10-01 parent chooses the correct sibling for the same teacher and course",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.route("**/rpc/messaging_contact_list",route=>route.fulfill({json:family.map(child=>({
      kind:"guardian:"+child.student_id,scope:examId,counterpart:attemptId,title:"Math · Teacher · "+child.profiles.display_name
    }))}));
    await page.route("**/rpc/my_thread_controls",route=>route.fulfill({json:[]}));
    await page.route("**/rpc/open_message_thread",route=>route.fulfill({json:examId}));
    for(const child of family){
      await page.goto("/messages");
      await page.getByText("محادثة جديدة",{exact:true}).click();
      const request=page.waitForRequest("**/rpc/open_message_thread");
      await page.getByRole("button",{name:"Math · Teacher · "+child.profiles.display_name}).click();
      expect((await request).postDataJSON()).toEqual({p_scope:examId,p_counterpart:attemptId,p_kind:"guardian:"+child.student_id});
      await page.waitForURL(url=>url.searchParams.get("thread")===examId);
    }
  }finally{portal=undefined;}
});

test("tagged parent is rejected before dashboard data loads",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  sessionUser={...applicant,app_metadata:{qa_run:"fixture"}};
  try{
    await signInFixture(page,baseURL!);
    await page.goto("/parent/progress");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading",{name:"التقارير والتقدم الأكاديمي"})).toHaveCount(0);
    await expect(page.getByText("Learner 1")).toHaveCount(0);
  }finally{portal=undefined;sessionUser=applicant;}
});

test("PA-08-04 PA-08-05 corrected archive filters both exports and rechecks a revoked link",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.addInitScript(()=>{
      const create=URL.createObjectURL.bind(URL);
      URL.createObjectURL=blob=>{
        const url=create(blob);
        document.documentElement.dataset.exportUrl=url;
        return url;
      };
    });
    await page.route("**/rpc/family_month_archive",route=>{
      expect(route.request().postDataJSON().p_student).toBe(family[0].student_id);
      return route.fulfill({json:[2,1].map(version=>({
        id:String(version),previous:version===2?"1":null,version,issued:"2026-12-10T00:00:00Z",
        data:{grades:[{title:"QA grade",score:version+5,maximum:10,date:"2026-12-01T00:00:00Z"}],
          attendance:[{title:"QA attendance",present:0,late:version-1,absent:2-version,pending:0,excused:0}]}
      }))});
    });
    await page.goto("/parent/progress?student="+family[0].student_id);
    await page.getByRole("button",{name:"إصدار تقرير محدّث"}).click();
    const section=page.locator("section").filter({has:page.getByRole("heading",{name:"أرشيف النتائج والحضور"})}).last();
    const versions=section.getByLabel("النسخة");
    await expect(section).toContainText("7 / 10");
    await versions.selectOption("1");
    await expect(section).toContainText("6 / 10");
    await expect(section).toContainText("غائب 1");
    await versions.selectOption("0");
    await expect(section).toContainText("متأخر 1");
    await section.getByRole("checkbox",{name:"الحضور",exact:true}).uncheck();
    const excel=section.getByRole("button",{name:/Excel/});
    const pdf=section.getByRole("button",{name:/PDF/});
    const downloaded=page.waitForEvent("download");
    await excel.click();
    const xml=await (await import("node:fs/promises")).readFile(await (await downloaded).path(),"utf8");
    expect(xml).toContain("7 / 10");
    expect(xml).not.toContain("QA attendance");
    expect(xml).not.toContain("6 / 10");
    expect(await page.evaluate(async()=>fetch(document.documentElement.dataset.exportUrl!).then(()=>true,()=>false))).toBe(false);
    const opened=page.waitForEvent("popup");
    await pdf.click();
    const tab=await opened;
    await expect(tab.locator("table")).toContainText("7 / 10");
    await expect(tab.locator("table")).not.toContainText("QA attendance");
    // Native Playwright PDF emission exists only on Chromium. Preserve the
    // actual engine's print document and render that HTML in an offline page.
    const renderer=tab.context().browser()?.browserType().name()==="chromium"
      ? null : await (await import("@playwright/test")).chromium.launch();
    try {
      const printable=renderer?await renderer.newPage({offline:true}):tab;
      if(renderer)await printable.setContent(await tab.content());
      const bytes=await printable.pdf();
      expect(bytes.length).toBeGreaterThan(1000);
      expect(bytes.subarray(0,5).toString()).toBe("%PDF-");
    } finally {await renderer?.close()}
    await tab.close();
    linked=family.slice(1);
    let downloads=0;
    page.on("download",()=>downloads++);
    await excel.click();
    await expect(section.getByRole("alert")).toContainText("صلاحية التصدير");
    const denied=page.waitForEvent("popup");
    await pdf.click();
    await expect.poll(()=>denied.then(p=>p.isClosed())).toBe(true);
    expect(downloads).toBe(0);
  }finally{linked=family;portal=undefined;}
});


test("parent financial access alone hides academic feedback",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try {
    await signInFixture(page,baseURL!);
    linked=family.map(l=>({...l,guardian_access:["finance"]}));
    await page.goto("/parent/assignments?student="+family[1].student_id);
    await expect(page.getByText("Reviewed learner two")).toHaveCount(0);
    await expect(page.getByText("Assignment two")).toHaveCount(0);
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
  }finally{linked=family;portal=undefined;}
});

test("parent assignment feedback stays scoped to the selected active learner", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  const id = family[1].student_id;
  try {
    await signInFixture(page, baseURL!);
    await page.goto("/parent/courses?student=" + id);
    await page.getByRole("link", { name: "واجبات الطالب" }).click();
    await expect(page).toHaveURL("/parent/assignments?student=" + id);
    await expect(page.getByText("Assignment two")).toBeVisible();
    await expect(page.getByText("Reviewed learner two")).toBeVisible();
    await expect(page.getByText("Private answer")).toHaveCount(0);
    linked = family.slice(0, 1);
    await page.reload();
    await expect(page.getByText("الطالب المحدد غير متاح لهذا الحساب.")).toBeVisible();
    await expect(page.getByText("لسه مفيش واجبات متاحة.")).toHaveCount(0);
    await expect(page.getByText("Reviewed learner two")).toHaveCount(0);
  } finally {
    linked = family;
    portal = undefined;
  }
});

for (const [section, label, title] of [
  ["attendance", "حضور الطالب", "Attendance two"],
  ["schedule", "جدول الطالب", "Schedule two"],
]) {
  test("parent " + section + " retains the chosen learner and rejects stale or duplicate selections", async ({ page, baseURL }) => {
    portal = { role: "parent", active: true };
    const id = family[1].student_id;
    const path = "/parent/" + section + "?student=" + id;
    try {
      await signInFixture(page, baseURL!);
      await page.goto("/parent/progress?student=" + id);
      await page.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(path);
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.locator('a[href="/parent/' + section + '"]').filter({ hasText: "كل الأبناء" })).toBeVisible();
      if(section==="attendance"){
        await expect(page.getByText(/نسبة الحضور المؤقتة/)).toBeVisible();
        await expect(page.getByText(/2700 ثانية/)).toBeVisible();
        await page.getByRole("navigation",{name:"صفحات الحضور"}).getByText("التالي").click();
        await expect(page.getByText("History page")).toBeVisible();
      }
      const unavailable = page.getByText("الطالب المحدد غير متاح لهذا الحساب.");
      await page.goto(path + "&student=" + family[0].student_id);
      await expect(unavailable).toBeVisible();
      linked = family.slice(0, 1);
      await page.goto(path);
      await expect(unavailable).toBeVisible();
      await expect(page.getByText(title)).toHaveCount(0);
    } finally {
      linked = family;
      portal = undefined;
    }
  });
}

test("the student account link switches from the public header to portal navigation", async ({ page, baseURL }) => {
  portal = { role: "student", active: true };
  try {
    await signInFixture(page, baseURL!);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/stages/primary");
    const header = page.locator("[data-home-header]");
    const dashboard = header.getByRole("link", { name: "لوحة التحكم", exact: true });
    await expect(dashboard).toHaveAttribute("href", "/student");
    await dashboard.click();
    await expect(page).toHaveURL("/student");
    await expect(header).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "أقسام لوحة الطالب" })).toBeVisible();
  } finally {
    portal = undefined;
  }
});

for (const role of ["admin", "manager", "teacher", "parent", "student", "customer_service", "support"]) {
  test("finance navigation and scoped data for " + role, async ({ page, baseURL }) => {
    portal = { role, active: true };
    rpcCalls.length = 0;
    try {
      await signInFixture(page, baseURL!);
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/finance");
      const financeCalls = () => [...new Set(rpcCalls.filter(name => name.startsWith("finance_")))].sort();
      const tabs = page.locator('dialog.dashboard-drawer [data-branch="/finance"] .nav-children');
      if (role === "support") {
        await expect(tabs).toHaveCount(0);
        expect(financeCalls()).toEqual([]);
        return;
      }
      if (role === "teacher") {
        await expect(page).toHaveURL("/teacher/finance");
        await expect(tabs).toHaveCount(0);
        expect(financeCalls()).toEqual([]);
        expect(rpcCalls).toContain("teacher_earning_entries");
        await expect(page.getByText(/المعتمد غير المصروف 120\.00/)).toBeVisible();
        statementUnavailable = true;
        await page.reload();
        await expect(page.getByText(/تعذر تحميل البيانات/)).toBeVisible();
        await expect(page.getByText(/0\.00 ج\.م/)).toHaveCount(0);
        return;
      }
      if(role!=="student"){await page.getByRole("button",{name:"فتح القائمة"}).click();await expect(tabs).toBeVisible()}
      await expect(tabs.getByText("عمليات مباشرة")).toHaveCount(role === "admin" ? 1 : 0);
      await expect(tabs.getByText("تقارير مالية")).toHaveCount(["admin", "manager"].includes(role) ? 1 : 0);
      if (role === "parent" || role === "student") {
        expect(financeCalls()).toEqual(["finance_catalog", "finance_my_orders"]);
        if (role === "student") {
          await expect(page).toHaveURL("/account#payments");
          await expect(page.locator("#payments")).toBeVisible();
          await expect(page.locator("#payments").getByRole("link",{name:"الحجز والاشتراكات"})).toHaveAttribute("href","/student/subscriptions");
          await expect(page.locator("#payments")).not.toContainText("حجز مواد الترم");
        } else {
          await tabs.getByText("طلبات اشتراكات").click();
          await expect(page.locator('[name="p_student"]')).toHaveValue("");
        }
        await expect(page.getByText(/مستحق 110.00 EGP/)).toBeVisible();
      } else {
        expect(financeCalls()).toEqual(["finance_staff_queue"]);
        await tabs.getByText("طلبات دفع").click();
        if (role === "admin") {
          const queue = page.getByRole("region", { name: "طلبات الدفع" });
          await expect(queue.getByText("لا توجد نتائج مطابقة.")).toBeVisible();
          await expect(queue.locator("tbody tr")).toHaveCount(0);
        } else {
          await expect(page.getByText("لا توجد طلبات في الانتظار.")).toBeVisible();
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    } finally {
      portal = undefined;
      statementUnavailable = false;
    }
  });
}

test("a parent must choose the beneficiary before submitting an order", async ({ page, baseURL }) => {
  portal = { role: "parent", active: true };
  financeOrder = undefined;
  try {
    await signInFixture(page, baseURL!);
    await page.goto("/finance?tab=orders");
    const submit = page.getByRole("button", { name: "تسجيل طلب" });
    await submit.click();
    expect(financeOrder).toBeUndefined();
    await page.getByRole("combobox", { name: "الطالب المستفيد" }).selectOption(family[1].student_id);
    await page.getByLabel("كود الخصم (اختياري)").fill(" SAVE ");
    await submit.click();
    await expect(page.getByText(/تمت معالجة العملية/)).toBeVisible();
    expect(financeOrder).toMatchObject({ p_student: family[1].student_id, p_code: "SAVE", p_renewal: null, p_offer: examId });
  } finally {
    portal = undefined;
    financeOrder = undefined;
  }
});

test("student payments never submit a stale receipt and reuse the same request on retry", async ({ page, baseURL }) => {
  portal = { role: "student", active: true };
  const claims: Record<string, string>[] = [];
  let stored = "old";
  try {
    await signInFixture(page, baseURL!);
    await page.route("http://127.0.0.1:54321/storage/v1/**", route =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 409, json: { message: "Duplicate" } })
        : route.fulfill({ body: stored, contentType: "application/pdf" }));
    await page.route("http://127.0.0.1:54321/rest/v1/rpc/finance_submit_payment", route => {
      claims.push(route.request().postDataJSON());
      return claims.length === 1 ? route.fulfill({ status: 400, json: { message: "Retry" } })
        : route.fulfill({ json: examId });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/student");
    await page.getByRole("button",{name:"فتح القائمة",exact:true}).click();
    await page.getByRole("navigation",{name:"أقسام لوحة الطالب"}).getByRole("link",{name:"حسابي",exact:true}).click();
    await expect(page).toHaveURL("/account?portal=student");
    await expect(page.locator("#payments")).toBeVisible();
    await page.getByLabel("وسيلة الدفع").selectOption(examId);
    await page.locator('[name="reference"]').fill("demo 123");
    await page.locator('[name="receipt"]').setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: Buffer.from("new") });
    const submit = page.getByRole("button", { name: "إرسال للمراجعة" });
    await submit.click();
    await expect(page.getByText(/يوجد إيصال مختلف/)).toBeVisible();
    expect(claims).toHaveLength(0);
    stored = "new";
    await submit.click();
    await expect(page.getByText(/تعذّر تسجيل الطلب/)).toBeVisible();
    await submit.click();
    await expect(page.getByText("تم تسجيل الطلب للمراجعة.")).toBeVisible();
    expect(claims).toHaveLength(2);
    expect(claims[1]).toEqual(claims[0]);
    expect(claims[1].p_reference).toBe("DEMO123");
  } finally {
    portal = undefined;
  }
});

if (process.env.LIVESCHOOL_UX_CAPTURE) {
  for (const role of ["admin", "student", "teacher", "parent", "manager", "customer_service", "support"]) {
    test("dashboard evidence " + role, async ({ page, baseURL }) => {
      test.setTimeout(300_000);
      portal = { role, active: true };
      teachingFixture = role === "teacher" && process.env.LIVESCHOOL_TEACHER_CAPTURE === "1";
      try {
        await signInFixture(page, baseURL!);
        if (teachingFixture) {
          for (const action of ["messaging_thread_list", "messaging_contact_list", "messaging_tickets"]) {
            await page.route("http://127.0.0.1:54321/rest/v1/rpc/" + action, route => route.fulfill({json: []}));
          }
        }
        const { observe } = await import("./dashboard-observations");
        await observe(page, "/" + role.replace("_","-"), process.env.LIVESCHOOL_UX_CAPTURE!, teachingFixture ? examId : undefined);
      } finally {
        teachingFixture = false;
        portal = undefined;
      }
    });
  }
}

test("private bank preserves answers on interruption, verifies save and reopens on mobile",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  teachingFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:375,height:820});
    await page.goto("/teacher/assignments?assess=1");
    await page.getByText("بنك أسئلتي",{exact:true}).click();
    const form=page.locator("form").filter({has:page.locator("#teacher-bank")});
    await form.locator('[name=category]').fill("جغرافيا");
    await form.locator('[name=title]').fill("الاتجاهات");
    await form.getByLabel("نص السؤال").fill("ما أداة تحديد الاتجاه؟");
    await form.getByLabel(/الخيارات،/).fill("البوصلة\nالمسطرة");
    const key=form.getByLabel(/أرقام الخيارات/);
    await key.fill("٣");
    const save=form.getByRole("button",{name:"حفظ في بنكي الخاص"});
    await save.click();
    await expect(form.getByRole("alert")).toContainText("رقم إجابة");
    await key.fill("١");
    await page.route("**/api/exam-bank",route=>route.abort(),{times:1});
    await save.click();
    await expect(form.getByRole("alert")).toContainText("انقطع الاتصال");
    await expect(key).toHaveValue("١");
    await save.click();
    await expect(form.getByRole("status")).toContainText("تم حفظ الأسئلة");
    await expect(page.getByText("استخدام جغرافيا · الاتجاهات")).toBeVisible();
    await page.reload();
    await page.getByText("بنك أسئلتي",{exact:true}).click();
    await page.getByText("استخدام جغرافيا · الاتجاهات").click();
    await expect(page.locator("#teacher-questions").getByLabel("نص السؤال")).toHaveValue("ما أداة تحديد الاتجاه؟");
    await expect(page.locator("#teacher-questions").getByLabel(/أرقام الخيارات/)).toHaveValue("1");
  } finally {bankFixture=undefined;teachingFixture=false;portal=undefined;}
});

test("teacher assessment editor restricts the author context on mobile", async ({page,baseURL})=>{
  portal={role:"teacher",active:true};
  teachingFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:375,height:850});
    await page.goto("/teacher/assignments?assess=1");
    await page.getByText("إنشاء اختبار للمراجعة",{exact:true}).click();
    await expect(page.locator('select[name="scope"] option')).toHaveText(["مجموعة التقييم"]);
    await expect(page.getByRole("button",{name:"حفظ المسودة لمراجعة الإدارة"})).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  } finally {teachingFixture=false;portal=undefined;}
});

test("teacher AAL rejection routes a direct dashboard visit to challenge",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  try{
    await signInFixture(page,baseURL!);
    requiresFactor=true;
    await page.goto("/teacher/finance");
    await expect(page).toHaveURL(/\/account\/mfa$/);
    await expect(page.getByRole("heading",{name:"التحقق بخطوتين"})).toBeVisible();
  }finally{requiresFactor=false;portal=undefined;}
});

test("teacher remedial report shows unavailable when neither exam is released",async({page,baseURL})=>{
  portal={role:"teacher",active:true};teachingFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await page.goto("/teacher/remedial-classes");
    await expect(page.getByText("المقارنة غير متاحة",{exact:true})).toBeVisible();
    await page.getByText("إعداد تقييمين بأسئلة مختلفة ومقياس متكافئ").click();
    await expect(page.getByRole("link",{name:"إعداد قالب في بنك الأسئلة"})).toHaveAttribute("href","/teacher/assignments?assess=1");
  }finally{teachingFixture=false;portal=undefined;}
});

test("all twelve teacher screens fit four widths and allow keyboard access",async({page,baseURL})=>{
  test.setTimeout(240000);
  portal={role:"teacher",active:true};teachingFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await page.goto("/teacher");
    const routes=await page.getByRole("navigation",{name:"أقسام لوحة المدرس"}).getByRole("link").evaluateAll(links=>links.map(l=>l.getAttribute("href")));
    expect(new Set(routes).size).toBe(12);
    for(const [index,path] of routes.entries()){
      expect(path).toMatch(/^\/(teacher|account)/);
      const res=await page.goto(path!);
      expect(res?.ok()).toBeTruthy();
      expect(new URL(page.url()).pathname).toBe(new URL(path!,baseURL!).pathname);
      await expect(page.getByText("جاري تحميل بيانات المدرس…",{exact:true})).toHaveCount(0);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      await expect(page.locator("html")).toHaveAttribute("dir","rtl");
      if(path!.startsWith("/account")){
        await page.getByText("الملف التعليمي وطلبات التعديل",{exact:true}).click();
        const years=page.locator('input[name="years"]');
        await expect(years).toBeVisible();
        await years.fill("-1");
        expect(await years.evaluate(el=>(el as HTMLInputElement).validity.rangeUnderflow)).toBe(true);
        await years.fill("0");
        expect(await years.evaluate(el=>(el as HTMLInputElement).checkValidity())).toBe(true);
        await expect(page.getByRole("button",{name:"تحديث الصورة مباشرة"})).toHaveCount(0);
        const review = page.locator("form").filter({has:page.getByRole("button",{name:"إرسال التعديلات للإدارة"})});
        await expect(review.getByLabel(/صورة الملف للمراجعة/)).toHaveAttribute("name","photo");
        await expect(review.locator('input[name="photo"]')).toHaveJSProperty("required",false);
      }
      for(const width of [375,768,1024,1440]){
        await page.setViewportSize({width,height:900});
        const offset = await page.evaluate(() => {
          const main = document.querySelector("main.dashboard-width")!;
          const start = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
          return innerWidth < 1024 ? Math.abs(document.querySelector(".dashboard-header")!.getBoundingClientRect().right - innerWidth) : Math.abs(document.querySelector(".dashboard-header > strong")!.getBoundingClientRect().right - start);
        });
        expect.soft(offset, path!).toBeLessThan(1);
        await expect.soft.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth),{timeout:2000,message:path!}).toBeLessThanOrEqual(width);
        await page.keyboard.press("Tab");
        expect.soft(await page.evaluate(()=>document.activeElement!==document.body),path!).toBeTruthy();
        await page.locator(":focus").first().evaluate(el=>(el as HTMLElement).blur());
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:"test-results/teacher-v2/batch06-fixtures/"+index+"-"+width+".png",fullPage:true});
      }
    }
  }finally{teachingFixture=false;portal=undefined;}
});

for (const role of ["student","teacher"] as const) {
  test("scoped support destination for "+role, async ({page,baseURL}) => {
    portal={role,active:true};
    teachingFixture=role==="teacher";
    const path=role==="student"?"/student/support":"/teacher/help";
    const id="11111111-1111-4111-8111-111111111111";
    const calls:string[]=[];
    try{
      await signInFixture(page,baseURL!);
      await mockPortalEvents(page);
      await page.route("**/rest/v1/rpc/*",route=>{
        const name=new URL(route.request().url()).pathname.split("/").at(-1)!;
        calls.push(name);
        if(name==="messaging_tickets")return route.fulfill({json:[{id,title:"Fixture request",unread:0,status:"open"}]});
        if(["student_open_ticket","open_service_ticket"].includes(name))return route.fulfill({json:id});
        return route.fulfill({json:[]});
      });
      await page.goto(path);
      await expect(page.getByRole("link",{name:/Fixture request/})).toHaveAttribute("href",path+"?ticket="+id);
      const form=page.locator("form").filter({has:page.locator('input[name="title"]')});
      await expect(form).toHaveCount(1);
      await form.locator("input").fill("Fixture case");
      await form.locator("textarea").fill("Fixture body");
      await form.locator("button").click();
      await expect(page).toHaveURL(path+"?ticket="+id);
      await expect(page.locator('a[aria-current="page"]').filter({hasText:"Fixture request"})).toBeVisible();
      expect(calls).toContain(role==="teacher"?"open_service_ticket":"student_open_ticket");
      expect(calls.includes("student_help_articles")).toBe(role==="student");
      if(role==="teacher")expect(calls).not.toContain("student_ticket_state");
    }finally{portal=undefined;teachingFixture=false;}
  });
}

for (const role of Object.keys(dashboardActors) as (keyof typeof dashboardActors)[]) {
  test("header notification interactions for " + role, async ({ page, baseURL, browserName }) => {
    test.setTimeout(240000);
    const home = "/" + role.replace("_", "-");
    portal = { role, active: true, displayName: "محمد عبدالرحمن عبدالعزيز أحمد مصطفى السيد علي" };
    sessionUser = { ...applicant, id: dashboardActors[role], email: role + "@example.test" };
    const now = "2026-12-18T12:00:00Z";
    const thread = "70000000-0000-4000-8000-000000000001";
    const rows = Array.from({length: 12}, (_, index) => ({
      id: "80000000-0000-4000-8000-" + String(index + 1).padStart(12,"0"),
      event_type: index === 0 ? "message" : index === 2 ? "information" : "announcement",
      thread_id: index === 0 ? thread : null, source_id: null,
      detail: index === 0 ? "رسالة جديدة بخصوص موعد الحصة القادمة." :
        index === 1 ? "تم استلام طلبك وسنبلغك عند اكتمال المراجعة." :
        index === 2 ? "تحديث للمعلومات فقط" : "تذكير بمتابعة التكليفات الدراسية والمواعيد المعلنة. ".repeat(4) + "A".repeat(72),
      created_at: now, read_at: index === 1 ? now : null as string | null,
    }));
    let refresh: (() => void) | undefined;
    const writes: (string | null)[] = [];
    const scopes: (string | null)[] = [];
    try {
      await mockPortalEvents(page, callback => { refresh = callback; });
      await signInFixture(page, baseURL!);
      await page.route("**/rest/v1/in_app_notifications**", route => {
        const query = new URL(route.request().url()).searchParams;
        const recipient = query.get("recipient_id");
        scopes.push(recipient);
        if (recipient !== "eq." + sessionUser.id) return route.fulfill({status:403,json:[]});
        const count = rows.filter(row => !row.read_at).length;
        const limit = Number(query.get("limit") ?? 5);
        return route.fulfill({json:rows.slice(0,limit), headers:{
          "content-range":"*/" + count, "access-control-expose-headers":"content-range"
        }});
      });
      await page.route("**/rpc/mark_notifications_read", route => {
        const id = route.request().postDataJSON().p_id;
        writes.push(id);
        const changed = rows.filter(row => !row.read_at && (row.id === id || id === null));
        for (const row of changed) row.read_at = now;
        return route.fulfill({json:changed.length});
      });
      await page.goto(home);
      await waitForDashboard(page);
      const bell = page.locator('summary[aria-label^="الإشعارات"]');
      const panel = page.getByRole("region", {name:"قائمة الإشعارات"});
      const items = panel.locator("li");
      await expect(bell).toHaveAttribute("aria-label", /11$/, {timeout:20000});
      for (const width of [320,375,390,414,768,1024,1440,1920]) {
        await page.setViewportSize({width,height:width===768?390:812});
        await verifyHeader(page, width);
        await bell.click();
        await expect(items).toHaveCount(5);
        const box = (await panel.boundingBox())!;
        expect(box.width).toBeCloseTo(Math.min(464,width-24), 2);
        expect(box.x).toBeGreaterThanOrEqual(11);
        expect(box.x+box.width).toBeLessThanOrEqual(width-11);
        expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.getAttribute("dir") === "rtl")).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(items.nth(0).locator("a")).toHaveCSS("background-color","rgb(243, 244, 246)");
        await expect(items.nth(1).locator("a")).toHaveCSS("background-color","rgb(255, 255, 255)");
        await expect(items.locator("a, button")).toHaveCount(5);
        await expect(items.locator("time")).toHaveCount(5);
        await expect(items.locator("svg")).toHaveCount(5);
        if (process.env.BELL_CAPTURE === "1" && [375,1440].includes(width))
          await page.screenshot({path:"docs/header-notifications/"+role+"-"+width+".png",animations:"disabled"});
        await panel.getByText("الإشعارات",{exact:true}).click();
        await expect(panel).toBeVisible();
        if (width === 320) await bell.click();
        else if (width === 390) await page.mouse.click(3,200);
        else if (width === 1024) await page.evaluate(() => { location.hash = "notification-test"; });
        else if (width === 1440) await page.evaluate(() => { location.hash = ""; });
        else if (width === 375 && browserName === "chromium") {
          const client = await page.context().newCDPSession(page);
          await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:4,y:200}]});
          await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
          await client.detach();
        }
        else await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
      }
      const header = page.locator("header.dashboard-header");
      const account = header.locator("[data-dashboard-account]");
      const accountPath = ["student","teacher","parent"].includes(role) ? "/account?portal=" + role : "/account";
      await expect(account).toHaveAttribute("href", accountPath);
      await expect(account).toHaveAccessibleName(/حسابي.*محمد عبدالرحمن/);
      await expect(header.locator('a[href="/messages"]:visible')).toHaveCount(role === "admin" ? 1 : 0);
      await expect(header.locator('form[action="/admin/search"]:visible')).toHaveCount(role === "admin" ? 1 : 0);
      await expect(header).not.toContainText("تسجيل الخروج");
      const { default: AxeBuilder } = await import("@axe-core/playwright");
      for (const width of [1440,375]) {
        await page.setViewportSize({width,height:812});
        const report = await new AxeBuilder({page}).include(".dashboard-header")
          .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect.soft(report.violations.map(v => [v.id,v.nodes.map(n => n.target)])).toEqual([]);
      }
      if (role === "admin") {
        const search = header.getByRole("button", {name:"البحث في الإدارة"});
        const field = header.getByRole("searchbox");
        await search.press("Enter");
        await expect(field).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(field).toBeHidden();
        await expect(search).toBeFocused();
        await search.click();
        await bell.click();
        await expect(field).toBeHidden();
        await expect(panel).toBeVisible();
        await search.click();
        await expect(panel).toBeHidden();
        await expect(field).toBeVisible();
        await page.mouse.click(2,250);
        await expect(field).toBeHidden();
      }
      expect(writes).toEqual([]);
      await page.setViewportSize({width:375,height:812});
      await bell.click();
      await panel.getByRole("button",{name:"إشعارات أقدم"}).click();
      await expect(items).toHaveCount(12);
      await items.last().scrollIntoViewIfNeeded();
      await expect(panel.getByText("الإشعارات",{exact:true})).toBeInViewport();
      const trigger = page.getByRole("button",{name:"فتح القائمة"});
      await trigger.click();
      await expect(panel).toBeHidden();
      const dialog = page.locator("dialog.dashboard-drawer");
      await expect(dialog).toBeVisible();
      if (browserName === "chromium") {
        const client = await page.context().newCDPSession(page);
        await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:3,y:200}]});
        await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await client.detach();
      } else await page.mouse.click(3,200);
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(page.locator("html")).not.toHaveCSS("overflow-y","hidden");
      await bell.click();
      await items.nth(2).locator("button").evaluate(button => {
        if (!(button instanceof HTMLButtonElement)) throw Error("Expected an informational row");
        button.click();
        button.click();
      });
      await expect(panel).toBeHidden();
      await expect(page).toHaveURL(url => url.pathname === home && !url.search && !url.hash);
      await expect(bell).toHaveAttribute("aria-label", /10$/);
      await bell.click();
      await expect(items.nth(2).locator("button")).toHaveCSS("background-color","rgb(255, 255, 255)");
      await items.nth(2).locator("button").press("Enter");
      await expect(panel).toBeHidden();
      expect(writes).toEqual([rows[2].id]);
      await expect.poll(() => !!refresh).toBe(true);
      rows[1].read_at = null;
      refresh!();
      await expect(bell).toHaveAttribute("aria-label", /11$/);
      await bell.click();
      await items.first().locator("a").click({position:{x:6,y:10}});
      const target = (role === "teacher" ? "/teacher/inbox" : "/messages") + "?thread=" + thread;
      await expect(page).toHaveURL(target,{timeout:30000});
      await expect(panel).toBeHidden();
      await expect(bell).toHaveAttribute("aria-label", /10$/);
      expect(writes).toEqual([rows[2].id, rows[0].id]);
      expect(scopes.every(scope => scope === "eq." + sessionUser.id)).toBe(true);
      await account.press("Enter");
      await expect(page).toHaveURL(accountPath);
    } finally {
      portal = undefined;
      sessionUser = applicant;
    }
  });
}

test("teacher bell opens scoped destinations and dismisses outside the menu", async ({page,baseURL}) => {
  portal = {role:"teacher",active:true};
  teachingFixture = true;
  try {
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const source="11111111-1111-4111-8111-111111111111";
    const events=["assignment_submitted","support_reply","message","announcement","finance_teacher_payout"];
    const notices=events.map((event_type,index)=>({
      event_type,id:source.slice(0,-1)+index,source_id:source,thread_id:index===2?source:null,
      detail:"Fixture "+index,created_at:"2026-12-18T12:00:00Z",read_at:null
    }));
    await page.route("**/rest/v1/in_app_notifications**",route=>route.fulfill({
      json:notices,headers:{"content-range":"0-4/5","access-control-expose-headers":"content-range"}
    }));
    const reads: string[] = [];
    await page.route("**/rpc/mark_notifications_read",route=>{
      reads.push(route.request().postDataJSON().p_id);
      return route.fulfill({json:1});
    });
    await page.goto("/teacher");
    const bar=page.locator(".dashboard-header");
    await expect(bar.locator(":scope > strong")).toHaveText("لوحة المدرس");
    const bell=bar.locator("summary");
    await expect(bell).toHaveAttribute("aria-label",/5/);
    for(const width of [1440,375]){
      await page.setViewportSize({width,height:850});
      await bell.click();
      const links=bar.locator("details li a");
      await expect(links).toHaveCount(5);
      const targets=["/teacher/assignments?task="+source,"/teacher/help?ticket="+source,
        "/teacher/inbox?thread="+source,"/notifications?notice="+notices[3].id,"/teacher/finance"];
      for(const [i,target] of targets.entries()) await expect(links.nth(i)).toHaveAttribute("href",target);
      await page.mouse.click(10,820);
      await expect(links.first()).toBeHidden();
    }
    await bell.click();
    await page.keyboard.press("Escape");
    await expect(bar.locator("details section")).toBeHidden();
    await bell.click();
    await bar.getByText("Fixture 4").click();
    await expect.poll(()=>reads).toEqual([notices[4].id]);
    await expect(page).toHaveURL(/\/teacher\/finance$/);
    await expect(bar.locator("details section")).toBeHidden();
    await page.getByRole("button",{name:"فتح القائمة"}).click();
    await page.locator("dialog .ts-brand a").click();
    await expect(page).toHaveURL(baseURL+"/");
  } finally {teachingFixture=false;portal=undefined;}
});

test("teacher RTL dashboard V2 across four widths with accessible navigation", async ({page,baseURL}) => {
  test.setTimeout(120000);
  const {default:AxeBuilder} = await import("@axe-core/playwright");
  portal = {role:"teacher",active:true};
  teachingFixture = true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/teacher");
    await expect(page.getByText("75%",{exact:true})).toBeVisible();
    for (const width of [375,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      if(width<1024) await page.getByRole("button",{name:"فتح القائمة"}).click();
      const nav = page.getByRole("navigation",{name:"أقسام لوحة المدرس"});
      await expect(nav.getByRole("link")).toHaveCount(12);
      if(width<1024) await page.keyboard.press("Escape");
      await expect(page.locator("html")).toHaveAttribute("dir","rtl");
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({path:"test-results/teacher-v2/dashboard-"+width+".png",fullPage:true});
      const report = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      expect.soft(report.violations.map(v=>[v.id,v.nodes.map(node=>node.target)])).toEqual([]);
    }
    const response = await page.request.get("/teacher/finance/export", {maxRedirects:0});
    expect(response.headers()["content-type"] ?? "").not.toContain("text/csv");
    expect(response.status()).toBe(307);
  } finally { teachingFixture=false; portal=undefined; }
});

for (const role of ["guest","student","parent"] as const) {
  test("public course keeps the enrollment path for "+role,async({page,baseURL})=>{
    try {
      if(role!=="guest") {
        portal={role,active:true};
        await signInFixture(page,baseURL!);
      }
      await page.goto("/courses/physics-secondary-2");
      const panel=page.locator("main aside");
      if(role==="guest"){
        await expect(panel.locator('a[href^="/login?next="]')).toBeVisible();
        await expect(page.locator('.public-bottom-actions a[href="/register"]')).toHaveCount(1);
      }else{
        await expect(panel.getByRole("button",{name:"إرسال طلب الالتحاق"})).toBeVisible();
        await expect(panel.locator('select[name="student"]')).toHaveCount(role==="parent"?1:0);
        await expect(page.locator('.public-bottom-actions a[href="/register"]')).toHaveCount(0);
      }
    }finally{portal=undefined;}
  });
}

test("teacher requests parent access, switches dashboards and can select only a linked child",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  const previous=linked;
  teachingFixture=true;
  linked=[];
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=teacher");
    await page.getByLabel("أريد إضافة دور ولي الأمر إلى حسابي الحالي").check();
    await page.getByRole("button",{name:"طلب إضافة دور ولي أمر"}).click();
    await expect(page.getByText("طلب إضافة دور ولي الأمر قيد مراجعة الإدارة.")).toBeVisible();
    await page.reload();
    await expect(page.getByText("طلب إضافة دور ولي الأمر قيد مراجعة الإدارة.")).toBeVisible();
    await expect(page.getByRole("button",{name:"طلب إضافة دور ولي أمر"})).toHaveCount(0);
    await expect(page.getByRole("link",{name:"لوحة ولي الأمر",exact:true})).toHaveCount(0);
    // Switch the fixture role. The database contract uses distinct authenticated identities.
    portal={role:"admin",active:true,parentPending:true};
    teachingFixture=false;
    await page.goto("/admin/people?tab=teacher&view=reviews");
    const record=page.getByRole("row").filter({hasText:"teacher@example.invalid"});
    await record.getByRole("button",{name:"عرض التفاصيل"}).click();
    const request=page.getByRole("dialog").filter({hasText:"teacher@example.invalid"});
    await expect(request.getByRole("button",{name:"رفض",exact:true})).toBeVisible();
    await request.getByRole("button",{name:"موافقة",exact:true}).click();
    await expect(page.getByText("تم تسجيل قرار الإدارة.",{exact:true})).toBeVisible();
    await expect(request).toHaveCount(0);
    await expect(record).toHaveCount(0);
    teachingFixture=true;
    portal={role:"parent",active:true,teacherParent:true};
    await page.goto("/account?portal=parent");
    await page.getByRole("link",{name:"إدارة روابط الأسرة"}).click();
    await expect(page.getByRole("button",{name:"إنشاء رمز ربط"})).toBeVisible();
    await page.goto("/courses/physics-secondary-2");
    await expect(page.getByRole("link",{name:"ربط طالب بحسابي"})).toBeVisible();
    await expect(page.locator("main aside form")).toHaveCount(0);
    linked=family.slice(0,1);
    await page.goto("/teacher");
    await page.getByRole("link",{name:"لوحة ولي الأمر",exact:true}).click();
    await expect(page).toHaveURL(/\/parent$/);
    await page.getByRole("link",{name:"لوحة المدرس",exact:true}).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto("/courses/physics-secondary-2");
    await expect(page.locator('select[name="student"] option:not([disabled])')).toHaveCount(1);
    await expect(page.getByRole("button",{name:"إرسال طلب الالتحاق"})).toBeVisible();
  } finally {portal=undefined;linked=previous;teachingFixture=false;}
});

test("public course keeps signed-in teachers out of guest signup and learner enrollment",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:375,height:560});
    await page.goto("/courses/physics-secondary-2");
    const panel=page.locator("main aside");
    await expect(panel.getByText(/تقدر تتصفح المقرر/)).toBeVisible();
    await expect(panel.locator("form")).toHaveCount(0);
    await expect(panel.getByRole("link",{name:"مقرراتي"})).toHaveAttribute("href","/teacher/courses");
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    const bar=page.locator(".public-bottom-actions");
    await expect(bar.locator('a[href="/register"]')).toHaveCount(0);
    await expect(bar.locator('a[href="/teacher"]')).toHaveText("لوحة التحكم");
    await page.goto("/courses/my-physics");
    await expect(panel.getByText(/أنت مدرس هذا المقرر/)).toBeVisible();
    await expect(panel.locator('a[href^="/login"]')).toHaveCount(0);
  } finally {portal=undefined;}
});

test("teacher submits a complete edition without setting a price or teacher id", async ({page,baseURL})=>{
  portal={role:"teacher",active:true};
  editionWrites=0;
  teachingFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/teacher/courses");
    await page.getByText("إنشاء مقرر جديد",{exact:true}).click();
    await page.locator('input[name="title"]').fill("الجمع");
    await page.getByRole("button",{name:"طي المحرر"}).click();
    await expect(page.locator('input[name="title"]')).toBeHidden();
    await page.getByText("إنشاء مقرر جديد",{exact:true}).click();
    await expect(page.locator('input[name="title"]')).toHaveValue("الجمع");
    const confirmation=page.waitForEvent("dialog",{timeout:5000});
    page.once("dialog",dialog=>dialog.dismiss());
    await page.getByRole("navigation",{name:"أقسام لوحة المدرس"}).getByRole("link",{name:"مجموعاتي"}).click();
    expect((await confirmation).type()).toBe("confirm");
    await expect(page).toHaveURL(/teacher\/courses$/);
    await page.locator('textarea[name="description"]').fill("مقدمة في الجمع");
    await page.locator('select[name="grade"]').selectOption("primary-4");
    await page.getByRole("button",{name:"حفظ المسودة",exact:true}).click();
    await expect(page.getByText("تم الحفظ.",{exact:true})).toBeVisible();
    expect(savedEdition?.state).toBe("draft");
    const mismatched=await page.request.post("/api/course-edition",{
      headers:{Origin:new URL(baseURL!).origin},
      multipart:{action:"submit",edition:savedEdition!.id,course:attemptId,units:"[]"}
    });
    expect(mismatched.status()).toBe(409);
    const foreign=await page.request.post("/api/course-edition",{
      headers:{Origin:"https://other.invalid"},multipart:{action:"save",edition:savedEdition!.id,units:"[]"}
    });
    expect(foreign.status()).toBe(403);
    expect(editionWrites).toBe(1);
    await expect(page.getByRole("button",{name:"إرسال للمراجعة"})).toHaveCount(0);
    await page.getByRole("button",{name:"التالي · الوحدات والدروس"}).click();
    await page.getByRole("button",{name:"التالي · معاينة المقرر"}).click();
    await expect(page.getByText(/أضف وحدة ودرسًا/)).toBeVisible();
    await page.getByRole("button",{name:"إضافة أول وحدة"}).click();
    await page.getByLabel("عنوان الوحدة").fill("الأعداد");
    await page.getByLabel("عنوان الدرس 1").fill("الجمع");
    await page.getByLabel("محتوى الدرس").fill("واحد زائد واحد");
    await page.setViewportSize({width:375,height:820});
    await page.getByRole("button",{name:"التالي · معاينة المقرر"}).click();
    await expect(page.getByRole("article").getByText("واحد زائد واحد",{exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole("button",{name:"السابق",exact:true}).click();
    await expect(page.getByLabel("محتوى الدرس")).toHaveValue("واحد زائد واحد");
    await page.getByRole("button",{name:"التالي · معاينة المقرر"}).click();
    await page.route("**/api/course-edition",async route=>{
      await route.fetch();
      await route.abort();
    },{times:1});
    await page.getByRole("button",{name:"إرسال للمراجعة"}).click();
    await expect(page.getByText(/انقطع الاتصال قبل تأكيد الحفظ/)).toBeVisible();
    await expect(page.getByRole("article").getByText("واحد زائد واحد",{exact:true})).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button",{name:"تنزيل نسخة من النصوص قبل المغادرة"}).click();
    expect((await download).suggestedFilename()).toBe("course-notes.txt");
    expect(savedEdition?.state).toBe("review");
    expect(savedEdition?.units).toMatchObject([{lessons:[{body:"واحد زائد واحد"}]}]);
    await page.getByRole("button",{name:"إرسال للمراجعة"}).click();
    await expect(page.getByText("تم إرسال المقرر للمراجعة.",{exact:true})).toBeVisible();
    expect(editionWrites).toBe(2);
  } finally {savedEdition=undefined;teachingFixture=false;portal=undefined;}
});

test("teacher legacy links keep shared resources separate from the reset portal", async ({page,baseURL}) => {
  portal = {role:"teacher",active:true};
  try {
    await signInFixture(page,baseURL!);
    for (const [path,target] of [
      ["chat?thread="+examId, "/messages?thread="+examId],
      ["admin-chat?ticket="+examId, "/messages?ticket="+examId],
      ["chat?thread=invalid", "/messages"],
      ["learn/"+examId, "/courses/"+examId],
      ["content?group="+examId+"&tab=students", "/teacher"],
      ["session-meeting?session="+examId, "/teacher"],
    ]) {
      const response = await page.request.get("/teacher/"+path,{maxRedirects:0});
      expect(response.status()).toBe(307);
      expect(new URL(response.headers().location,baseURL).href).toBe(baseURL+target);
    }
  } finally { portal=undefined; }
});

test("admin overview uses scoped totals, Cairo days, RTL tabs and the review queue", async ({page, baseURL}) => {
  portal = { role: "admin", active: true };
  overviewFixture = true;
  try {
    await signInFixture(page, baseURL!);
    await page.setViewportSize({width: 320, height: 900});
    await mockPortalEvents(page);
    await page.route("**/rest/v1/in_app_notifications**", async route => {
      const query = new URL(route.request().url()).searchParams;
      const scoped = query.get("recipient_id") === "eq." + applicant.id && query.get("read_at") === "is.null";
      await route.fulfill({status:200,headers:{"content-range":scoped ? "*/17" : "*/0","access-control-expose-headers":"content-range"},json:[]});
    });
    await page.goto("/admin?range=7");
    await page.getByRole("button", {name:"فتح القائمة"}).click();
    await expect(page.getByRole("navigation", {name:"أقسام لوحة التحكم"})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button",{name:"البحث في الإدارة"}).click();
    expect(await page.getByRole("searchbox").first().evaluate(el => el.clientWidth)).toBeGreaterThan(140);
    await page.keyboard.press("Escape");
    const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Africa/Cairo"}).format(new Date());
    expect(Date.parse(reportWindow!.p_until) - Date.parse(today)).toBe(86400000);
    expect(Date.parse(reportWindow!.p_until) - Date.parse(reportWindow!.p_from)).toBe(7 * 86400000);
    await expect(page.locator("dt").filter({hasText:"الحصص القادمة"}).locator("..")).toContainText("٦");
    // Sixteen other requests, one initial application and one submitted identity.
    await expect(page.getByRole("region",{name:"المؤشرات الرئيسية"})).toContainText("١٨");
    await expect(page.getByRole('main').locator('#pending-title').locator("../..").getByRole("link",{name:/اعتماد المعلمين/})).toContainText("٢");
    await expect(page.locator("main").getByText("التنبيهات غير المقروءة")).toHaveCount(0);
    await expect(page.locator('summary[aria-label^="الإشعارات"]')).toHaveCount(1);
    await expect(page.locator('summary[aria-label^="الإشعارات"]')).toHaveAttribute("aria-label", /17/);
    await expect(page.locator("main a").filter({hasText:"مدفوعات المجموعات"}).first()).toContainText("غير متاح");
    await page.getByRole("tab", {name:"طلبات الالتحاق"}).press("ArrowLeft");
    await expect(page.getByRole("tab", {name:"طلبات التدريس المعلقة"})).toBeFocused();
    await expect(page.getByRole("tabpanel")).toContainText("٤");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tabpanel")).toContainText("١٢٢٫٤٥");
    expect(await page.getByRole("tabpanel").locator("circle").evaluateAll(nodes => nodes.map(n => Number(n.getAttribute("cy"))).every(y => y >= 0 && y <= 250) && nodes.length === 2)).toBe(true);
    await expect(page.getByRole("link",{name:"مراجعة المحتوى التعليمي"})).toHaveAttribute("href","/admin/catalog?tab=review");
    await page.locator('main a[href="/admin/catalog?tab=review"]').first().click();
    await expect(page.getByRole("cell", {name:"Review 12", exact:true})).toBeVisible();
    await page.goto("/admin/catalog?tab=review&size=10");
    await waitForDashboard(page);
    await expect(page.getByRole("cell", {name:"Review 10", exact:true})).toBeVisible();
    await page.getByRole("button", {name:"التالي", exact:true}).click();
    await expect(page.getByRole("cell", {name:"Review 13", exact:true})).toBeVisible();
    await page.goto("/admin/catalog?tab=review&page=invalid");
    await waitForDashboard(page);
    await expect(page.getByRole("cell", {name:"Review 12", exact:true})).toBeVisible();
    overviewFixture = false;
    await page.goto("/admin");
    await waitForDashboard(page);
    await expect(page.getByRole("main").getByText(/تعذّر تحميل تقرير الأداء/)).toBeVisible();
    await expect(page.getByRole("main").getByText(/تعذّر تحميل النشاط الأخير/)).toBeVisible();
    await expect(page.getByRole('main').locator('#pending-title').locator("../..").locator('a[href="/admin/catalog?tab=review"]')).toContainText("غير متاح");
  } finally {
    overviewFixture = false;
    portal = undefined;
  }
});

for (const width of [375, 768, 1024, 1440, 1920]) {
  test(`parent sections use separate pages and sidebar navigation at ${width}px`, async ({page,baseURL}) => {
    portal = { role: "parent", active: true };
    await mockPortalEvents(page);
    const errors:string[]=[];
    page.on("pageerror", error=>errors.push(error.message));
    page.on("console", message=>{if(message.type()==="error") errors.push(message.text());});
    try {
      await signInFixture(page,baseURL!);
      await page.setViewportSize({width,height:1000});
      await page.goto("/parent");
      const picker=page.getByRole("combobox",{name:/الطالب/});
      await expect(picker).toHaveCount(1);
      await expect(picker.locator("option")).toContainText(["Learner 1","Learner 2"]);
      const id=family[1].student_id;
      if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
      await picker.selectOption(id);
      await page.getByRole("button",{name:"عرض",exact:true}).click();
      await expect(page).toHaveURL("/parent?student="+id);
      const nav=page.getByRole("navigation",{name:"أقسام لوحة ولي الأمر"});
      const open=async()=>{if(width<1024)await page.getByRole("button",{name:"فتح القائمة"}).click();};
      await open();
      await expect(nav).toHaveCount(1);
      for(const path of ["/parent","/parent/courses","/parent/progress","/parent/schedule","/parent/attendance","/parent/assignments"]){
        const href=path+"?student="+id;
        if(!await nav.isVisible()) await open();
        if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
        const link=nav.locator('a[href="'+href+'"]');
        await expect(link).toHaveCount(1);
        await link.click();
        await expect(page).toHaveURL(href, {timeout: 20000});
        await open();
        await expect(link).toHaveAttribute("aria-current","page");
        if (width < 1024) {
          await page.keyboard.press("Escape");
          await expect(page.locator("dialog.dashboard-drawer")).toBeHidden();
        }
        await expect(page.locator("aside.ts-rail:visible")).toHaveCount(width>=1024?1:0);
        await expect(page.locator("html")).toHaveAttribute("dir","rtl");
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if(path==="/parent/courses"||path==="/parent/progress"){
          await expect(picker).toHaveValue(id);
          await expect(page.locator("main li")).toHaveCount(1);
          await expect(page.locator("main li")).toContainText(path.endsWith("courses")?"Learner 2":"Progress 2");
          await expect(page.locator("main li")).not.toContainText(/Learner 1|Progress 1/);
        }
        if(path.endsWith("assignments")) await expect(page.getByText("Assignment two")).toBeVisible();
      }
      await open();
      await nav.locator('a[href="/messages"]').click();
      await expect(page).toHaveURL("/messages");
      if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
      await page.goBack();
      await expect(page).toHaveURL("/parent/assignments?student="+id);
      expect(errors).toEqual([]);
    } finally { portal=undefined; }
  });
}

test("parent submits the next installment only and cannot set the payer",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/pay_stage";
    await page.route(rpc,route=>route.fulfill({json:attemptId}));
    await page.goto("/finance?tab=orders");
    const panel=page.getByRole("heading",{name:"سداد أقساط الأبناء"}).locator("..");
    await expect(panel.locator("form")).toHaveCount(1);
    await panel.locator("summary").first().click();
    await panel.locator("select").selectOption(attemptId);
    await panel.locator("input[name=reference]").fill("TEST-22");
    const sent=page.waitForRequest(rpc);
    await panel.getByRole("button",{name:"إرسال للمراجعة"}).click();
    expect((await sent).postDataJSON()).toEqual({p_seq:1,p_order:examId,p_method:attemptId,p_reference:"TEST-22",p_request:expect.any(String),p_receipt:null});
    await expect(panel.getByRole("status")).toContainText("تم تسجيل الطلب");
  }finally{portal=undefined;}
});

test("parent full term uses a server quote key without client prices",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/";
    await page.route(rpc+"family_term_price",route=>route.fulfill({json:{
      offer:examId,net:"10000",until:"2027-01-02T09:00:00Z",lines:[{offer:examId,amount:"10000"}]
    }}));
    await page.route(rpc+"checkout_family_packages",route=>route.fulfill({json:[examId]}));
    await page.goto("/finance?tab=orders");
    const cart=page.getByRole("heading",{name:/سلة الأسرة/}).locator("..");
    await cart.locator("summary").filter({hasText:"Fixture term"}).click();
    await cart.getByRole("button",{name:"إضافة الترم كاملًا"}).click();
    await cart.getByRole("button",{name:/مراجعة السعر/}).click();
    const sent=page.waitForRequest(rpc+"checkout_family_packages");
    await cart.getByRole("button",{name:/تأكيد الطلبات/}).click();
    expect((await sent).postDataJSON()).toEqual({p_request:expect.any(String),p_lines:[],p_terms:[examId],p_quote:[]});
    await expect(cart.getByText(/تم تسجيل الطلبات/)).toBeVisible();
  }finally{portal=undefined;}
});

test("guardian reviews their credit before checking out an upgrade",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/";
    await page.route(rpc+"family_upgrade_price",route=>route.fulfill({json:{
      offer:examId,amount:"12000",credit:"2000",net:"10000",until:"2027-01-02T09:00:00Z",lines:[{offer:examId,amount:"10000"}]
    }}));
    await page.route(rpc+"checkout_family_packages",route=>route.fulfill({json:[examId]}));
    await page.goto("/finance?tab=orders");
    const cart=page.getByRole("heading",{name:/سلة الأسرة/}).locator("..");
    await cart.locator("summary").filter({hasText:"Fixture term"}).click();
    const quote=page.waitForRequest(rpc+"family_upgrade_price");
    await cart.getByRole("button",{name:"ترقية إلى الترم الكامل"}).click();
    expect((await quote).postDataJSON()).toEqual({p_student:family[0].student_id,p_package:attemptId,p_offers:[]});
    await expect(cart.getByText(/بعد احتساب رصيد/)).toBeVisible();
    await cart.getByRole("button",{name:/مراجعة السعر/}).click();
    const sent=page.waitForRequest(rpc+"checkout_family_packages");
    await cart.getByRole("button",{name:/تأكيد الطلبات/}).click();
    expect((await sent).postDataJSON()).toEqual({p_request:expect.any(String),p_lines:[],p_terms:[examId],p_quote:[]});
  }finally{portal=undefined;}
});

test("parent combines a session and a separate group across children",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/";
    const lines=[{student:family[0].student_id,class:examId,session:examId,offer:attemptId,price:"2500"},
      {student:family[1].student_id,offer:examId,price:"12000"}];
    const quote=lines.map(item=>({...item,discount:"0",net:item.price,until:null}));
    await page.route(rpc+"family_service_quote",route=>route.fulfill({json:quote}));
    await page.route(rpc+"checkout_family_services",route=>route.fulfill({json:["order1","order2"]}));
    await page.goto("/finance?tab=orders");
    const cart=page.getByRole("heading",{name:/سلة الأسرة/}).locator("..");
    await cart.getByText("إضافة حصص تقوية بتوقيت القاهرة").click();
    await cart.getByRole("button",{name:/QA slot/}).click();
    await cart.locator("select[name=child]").selectOption(family[1].student_id);
    await cart.getByRole("button",{name:"إضافة للسلة"}).click();
    await cart.getByRole("button",{name:/مراجعة السعر/}).click();
    const sent=page.waitForRequest(rpc+"checkout_family_services");
    await cart.getByRole("button",{name:/تأكيد الطلبات/}).click();
    expect((await sent).postDataJSON()).toMatchObject({p_quote:quote,p_lines:lines});
    await expect(cart.getByText(/تم تسجيل الطلبات/)).toBeVisible();
  }finally{portal=undefined;}
});

test("parent quotes two children and confirms the exact quote",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/";
    const quote=family.slice(0,2).map(child=>({student:child.student_id,offer:examId,discount:"100",net:"11900",until:null}));
    await page.route(rpc+"family_cart_quote",route=>route.fulfill({json:quote}));
    await page.route(rpc+"checkout_family_quote",route=>route.fulfill({json:["order1","order2"]}));
    await page.goto("/finance?tab=orders");
    const cart=page.locator("section.soft-card").filter({has:page.getByRole("heading",{name:"سلة الأسرة للمجموعات"})}).last();
    for(const child of quote){
      await cart.locator("select[name=child]").selectOption(child.student);
      await cart.getByRole("button",{name:"إضافة للسلة"}).click();
    }
    await cart.getByRole("button",{name:/مراجعة السعر/}).click();
    await expect(cart.getByText(/الصافي/)).toHaveCount(2);
    const sent=page.waitForRequest(rpc+"checkout_family_quote");
    await cart.getByRole("button",{name:/تأكيد الطلبات/}).click();
    expect((await sent).postDataJSON()).toMatchObject({p_quote:quote,p_lines:quote.map(({student,offer})=>({student,offer,price:"12000"}))});
    await expect(cart.getByText(/تم تسجيل الطلبات/)).toBeVisible();
  }finally{portal=undefined;}
});

test("parent submits a released question without answer keys",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/submit_guardian_exam_petition";
    await page.route(rpc,route=>route.fulfill({json:true}));
    await page.goto("/parent/children");
    const child=page.locator("main article").first();
    await child.getByText("مراجعة درجات الامتحان وطلبات التعويض",{exact:true}).click();
    await child.locator("select[name=question]").selectOption("0");
    await child.getByLabel("سبب مراجعة الامتحان").fill("إعادة مراجعة الدرجة");
    const sent=page.waitForRequest(rpc);
    await child.getByRole("button",{name:"إرسال للمدرس",exact:true}).click();
    expect((await sent).postDataJSON()).toMatchObject({p_student:family[0].student_id,p_attempt:attemptId,p_ordinal:1,p_revision:1});
    await expect(child.getByText("تم إرسال الطلب للمراجعة.",{exact:true})).toBeVisible();
  }finally{portal=undefined;}
});

test("parent submits a scoped correction for one learner",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/guardian_academic_request";
    await page.route(rpc,route=>route.fulfill({json:true}));
    await page.goto("/parent/children");
    await page.getByText("طلبات الابن وسجل المراجعة",{exact:true}).first().click();
    await page.getByText("تصحيح بيانات الابن",{exact:true}).first().click();
    await page.getByLabel("الاسم الصحيح").first().fill("طالب تجريبي");
    await page.getByLabel("الصف الصحيح").first().selectOption("p2");
    await page.getByLabel("سنة بداية الدراسة").first().selectOption({index:1});
    await page.getByLabel("سبب الطلب").first().fill("تصحيح تجريبي");
    const sent=page.waitForRequest(rpc);
    await page.locator("main article").first().getByRole("button",{name:"إرسال للمراجعة",exact:true}).click();
    expect((await sent).postDataJSON()).toMatchObject({p_student:family[0].student_id,p_kind:"learner_record",p_details:{grade:"p2"}});
    await expect(page.getByText(/تم إرسال الطلب للمراجعة/)).toBeVisible();
  }finally{portal=undefined;}
});

test("guardian submits evidence for the specific request only and confirms account closure explicitly",async({page,baseURL})=>{
  portal={role:"parent",active:true,proof:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto("/parent/children");
    await expect(page.getByRole("listitem").getByText("Fixture proof",{exact:true})).toBeVisible();
    await expect(page.getByText("تنزيل المستند للمراجعة")).toHaveCount(0);
    const path="/api/family-document?request="+attemptId+"&previous="+examId;
    await page.route("**/api/family-document**",route=>route.fulfill({status:204}));
    const visibleUpload = page.locator('input[name="file"][accept*="pdf"]:visible');
    await expect(visibleUpload).toHaveCount(1);
    await visibleUpload.setInputFiles({name:"proof.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 local fixture only")});
    const upload=page.waitForRequest(r=>r.url().endsWith(path)&&r.method()==="POST");
    await page.getByRole("button",{name:"رفع الإثبات للمراجعة"}).click();
    expect((await upload).headers()["content-type"]).toContain("multipart/form-data");
    await expect(page.getByRole("status").filter({hasText:"تم حفظ الإجراء."})).toBeVisible();
    await page.goto("/account?portal=parent");
    const closure=page.locator("#guardian-exit");
    await closure.locator("summary").click();
    await closure.locator("button").click();
    await expect(closure.locator("input:invalid")).toHaveCount(1);
  }finally{portal=undefined;}
});

test("parent children and support use live workspaces",async({page,baseURL})=>{
  portal={role:"parent",active:true};
  try {
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    await page.goto("/parent/children");
    await expect(page.getByRole("heading",{name:"أبنائي",exact:true})).toBeVisible();
    await expect(page.locator("main article")).toHaveCount(2);
    const child = page.locator("main article").first();
    await child.getByText("طلب مراجعة نقل بشروط مختلفة",{exact:true}).click();
    const terms = child.locator("details").filter({hasText:"طلب مراجعة نقل بشروط مختلفة"});
    await terms.getByRole("combobox").selectOption(attemptId);
    await terms.getByRole("textbox").fill("تغيير المدرس مع مراجعة فرق الرسوم");
    await page.route("**/rest/v1/rpc/request_transfer_terms",route=>route.fulfill({json:true}));
    const submitted=page.waitForRequest(r=>r.url().endsWith("/rpc/request_transfer_terms")&&r.method()==="POST");
    await terms.getByRole("button",{name:"إرسال للمراجعة المالية والإدارية"}).click();
    expect((await submitted).postDataJSON().p_item).toBe(attemptId);
    await expect(terms.getByRole("status")).toContainText("أُرسل طلب المراجعة");
    await child.getByText("طلبات الابن وسجل المراجعة",{exact:true}).click();
    await expect(child.getByText(/تغيّر الحضور من غائب إلى متأخر/)).toBeVisible();
    await expect(child.locator('time[datetime="2026-12-21T11:00:00Z"]')).toBeVisible();
    await expect(child.getByText(/تم التحقق من سجل الاتصال/)).toBeVisible();
    await page.locator('select[name="kind"]').selectOption("new");
    await page.getByRole("button",{name:"إرسال الطلب للإدارة"}).click();
    await expect(page.locator("input[name=relation]:invalid")).toHaveCount(1);
    await page.goto("/parent/help");
    await expect(page.getByRole("heading",{name:"طلبات الدعم"})).toBeVisible();
    await expect(page.getByText(/بيانات تجريبية/)).toHaveCount(0);
    await page.goto("/account?portal=parent");
    await expect(page.getByRole("link",{name:"إدارة تطبيق المصادقة"})).toHaveAttribute("href","/account/mfa");
    await page.goto("/parent");
    await expect(page.locator("main article")).toHaveCount(2);
    await expect(page.getByText(/تعذّر تحميل بعض المؤشرات/)).toHaveCount(0);
  }finally{portal=undefined;}
});

test("parent navigation keeps explicit child context on scoped pages only", async ({page,baseURL}) => {
  portal = {role:"parent", active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:375,height:900});
    const id = family[1].student_id;
    await page.goto("/parent?student=" + id);
    await expect(page.getByRole("heading",{name:"نظرة عامة",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"فتح القائمة"}).click();
    const nav = page.getByRole("navigation",{name:"أقسام لوحة ولي الأمر"});
    for (const path of ["","/courses","/progress","/schedule","/attendance","/assignments"]) {
      await expect(nav.locator('a[href="/parent' + path + '?student=' + id + '"]')).toHaveCount(1);
    }
    await nav.locator('a[href^="/parent/progress"]').click();
    await expect(page).toHaveURL('/parent/progress?student='+id);
    await expect(page.getByRole("combobox")).toHaveValue(id);
    await page.goto("/parent/assignments");
    await expect(page.getByText(/الطالب: Learner 1/)).toBeVisible();
    await expect(page.getByText("Reviewed learner two")).toHaveCount(0);
    await page.goto("/parent/assignments?student=" + id + "&student=" + family[0].student_id);
    await expect(page.getByText(/الطالب المحدد غير متاح/)).toBeVisible();
    await page.goto("/parent/progress?student=invalid");
    await expect(page.getByText(/الطالب المحدد غير متاح/)).toBeVisible();
    await expect(page.getByText(/لا توجد مقررات نشطة/)).toHaveCount(0);
    await page.getByRole("button",{name:"فتح القائمة"}).click();
    await nav.locator('a[href="/parent/assignments?student="]').click();
    await expect(page).toHaveURL('/parent/assignments?student=');
    await expect(page.getByText(/الطالب المحدد غير متاح/)).toBeVisible();
    await page.goto("/exams?student=");
    await expect(page.getByText(/الطالب المحدد غير متاح/)).toBeVisible();
    await page.goto("/parent?student=" + id);
    await page.locator('main a[href="/exams?student=' + id + '"]').click();
    await expect(page.getByText(/للطالب المحدد فقط/)).toBeVisible();
    await expect(page.getByText("الطالب يؤدي اختبارًا الآن.")).toBeVisible();
    await expect(page.getByText("بدء الاختبار أو استئنافه")).toHaveCount(0);
    await expect(page.getByText(/النتيجة المحتسبة/)).toBeVisible();
    await expect(page.getByText(/أفضل نتيجة/)).toHaveCount(0);
    await page.goto("/exams");
    await expect(page.getByText(/لجميع الطلاب المرتبطين/)).toBeVisible();
  } finally {
    portal = undefined;
  }
});

test("catalog remains responsive without teacher draft assignment", async ({page,baseURL}) => {
  portal = {role:"admin",active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.setViewportSize({width:320,height:700});
    await page.goto("/admin/catalog");
    await page.getByRole("button",{name:"عرض التفاصيل"}).first().click();
    for (const width of [320,375,390,768,1024,1440]) {
      await page.setViewportSize({width,height:700});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const edit = page.getByRole("dialog").locator('a[aria-label^="تعديل"]').first();
      expect(await edit.evaluate(el=>el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    }
    await page.setViewportSize({width:320,height:700});
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button",{name:"إسناد مسودة مقرر"})).toHaveCount(0);
    await expect(page.getByRole("heading",{name:"إدارة المقررات"})).toBeVisible();
  } finally {
    portal = undefined;
  }
});

for (const role of ["support","customer_service","manager"]) {
  test("service queue scope and next action for " + role,async ({page,baseURL})=>{
    portal = {role,active:true};
    try {
      await signInFixture(page,baseURL!);
      const root = "/" + role.replace("_","-");
      await page.goto(root);
      if (role === "manager") {
        await page.locator('main a[href="/manager/requests?status=new"]').click();
        await expect(page).toHaveURL("/manager/requests?status=new");
      } else {
        await page.goto(root + "/activity");
        await expect(page.getByRole("heading",{name:"سجل النشاط"})).toBeVisible();
        await page.goto(root + "/requests");
      }
      await expect(page.getByText("طلب مسند للتجربة").first()).toBeVisible();
      await expect(page.locator('nav a[href="/admin"]')).toHaveCount(0);
      if (role !== "manager") {
        await page.goto((role === "support" ? "/customer-service" : "/support") + "/requests");
        await expect(page.getByText("طلب مسند للتجربة")).toHaveCount(0);
      }
    } finally {
      portal = undefined;
    }
  });
}

test("admin group, profile and service projections render without error boundaries", async ({page,baseURL}) => {
  portal = {role:"admin",active:true};
  try {
    await signInFixture(page,baseURL!);
    for (const route of ["/admin/groups","/admin/people","/admin/service"]) {
      await page.goto(route);
      await expect(page).toHaveURL(route);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expect(page.getByText("تعذّر تحميل اللوحة")).toHaveCount(0);
    }
  } finally {
    portal = undefined;
  }
});

test("administration grants and revokes only the selected course report scope",async({page,baseURL})=>{
  portal={role:"admin",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    let active=false;
    const grants:boolean[]=[];
    await page.route("**/rest/v1/rpc/finance_delegate",route=>{
      const args=route.request().postDataJSON();
      expect(args).toEqual({p_actor:examId,p_course:attemptId,p_permission:"report",p_grant:!active,p_reason:"Scoped duty"});
      active=args.p_grant;
      grants.push(active);
      return route.fulfill({json:true});
    });
    await page.route("**/rest/v1/rpc/finance_report_scopes",route=>route.fulfill({json:{
      people:[{id:examId,name:"Scoped admin",eligible:true}],courses:[{id:attemptId,title:"Math"}],
      grants:active?[{actor:examId,course:attemptId}]:[],
    }}));
    await page.goto("/admin/permissions?role=admin");
    const area=page.getByRole("heading",{name:"تفويض التقارير المالية"}).locator("..");
    await area.getByLabel("الموظف",{exact:true}).selectOption(examId);
    await area.getByLabel("المقرر",{exact:true}).selectOption(attemptId);
    for(const action of ["منح تفويض التقارير","سحب التفويض"]){
      await area.getByRole("textbox").fill("Scoped duty");
      await area.getByRole("checkbox").check();
      await area.getByRole("button",{name:action}).click();
      await expect(area.getByRole("status")).toContainText(action.startsWith("منح")?"تم منح":"تم سحب");
    }
    expect(grants).toEqual([true,false]);
  }finally{portal=undefined;}
});

test("manual financial handoff requires two confirmations and clears the statement after delivery",async({page,baseURL})=>{
  portal={role:"admin",active:true,handoff:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const calls:string[]=[];
    await page.route("**/rest/v1/rpc/guardian_handoff",async route=>{
      const body=route.request().postDataJSON();
      expect(body.p_exit).toBe(examId);
      calls.push(body.p_action);
      if(body.p_action==="issue"){
        expect(body.p_issue).toBeNull();
        await route.fulfill({json:{issue:attemptId,receipts:[{receipt:"R-123",paid:"10000",currency:"EGP",confirmed:"2026-12-21T08:00:00Z",refunds:[
          {id:"R-A",amount:"100",status:"settled"},{id:"R-B",amount:"300",status:"pending"}]}]}});
      }else{
        expect(body.p_issue).toBe(attemptId);
        await route.fulfill({json:{delivered:attemptId}});
      }
    });
    await page.goto("/admin/people?tab=parent");
    await page.getByText(/Fixture closed payer/).click();
    await page.getByText("تسليم المستندات المالية يدويًا",{exact:true}).click();
    const panel=page.getByText("تسليم المستندات المالية يدويًا",{exact:true}).locator("..");
    for(const [ref,action] of [["VERIFY01","إصدار الكشف والإيصالات"],["DELIVER01","تأكيد تسجيل التسليم"]]){
      await panel.getByRole("textbox").fill(ref);
      const button=panel.getByRole("button",{name:action,exact:true});
      await button.click();
      await expect(panel.locator("input:invalid")).toHaveCount(1);
      await panel.getByRole("checkbox").check();
      await button.click();
      if(ref==="VERIFY01")await expect(panel.locator("pre")).toContainText("99.00 EGP");
    }
    await expect(panel.getByRole("status")).toHaveText("تم تسجيل التسليم اليدوي.");
    await expect(panel.locator("pre")).toHaveCount(0);
    expect(calls).toEqual(["issue","deliver"]);
  }finally{portal=undefined;}
});

test("admin reconciles a financial period and cannot confirm stale form dates", async ({page,baseURL}) => {
  portal = {role:"admin",active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/finance?tab=operations");
    const details = page.locator("details").filter({hasText:"مطابقة وإغلاق فترة مالية"}).first();
    await details.locator("summary").click();
    await details.getByLabel("معرّف المقرر").fill(examId);
    await details.getByLabel("البداية").fill("2026-01-01T00:00");
    const end = details.getByLabel("النهاية غير شاملة");
    await end.fill("2026-02-01T00:00");
    await details.getByText("عرض القيود المجمعة").click();
    await expect(details.getByText("350",{exact:true})).toBeVisible();
    await end.fill("2026-02-02T00:00");
    await expect(details.getByText("تأكيد إغلاق الفترة")).toHaveCount(0);
    await details.getByText("عرض القيود المجمعة").click();
    await details.getByLabel("مرجع المطابقة وسبب الإغلاق").fill("مطابقة");
    await details.getByRole("checkbox").check();
    await details.getByText("تأكيد إغلاق الفترة").click();
    await expect(details.getByRole("status")).toHaveText("الفترة مغلقة.");
  } finally { portal=undefined; }
});

test("teacher group context stays selected across activities on mobile",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  teachingFixture=true;
  try {
    await page.setViewportSize({width:390,height:844});
    await signInFixture(page,baseURL!);
    const main=page.locator("#main-content");
    await page.goto("/teacher/groups");
    await expect(main.getByText("عدد الطلاب 2 من 10")).toBeVisible();
    await expect(main.getByText("الثلاثاء · 14:30 · بتوقيت القاهرة")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for(const path of ["sessions","attendance","assignments"]){
      const href="/teacher/"+path+"?group="+examId;
      await main.locator('a[href="'+href+'"]').click();
      await expect(page).toHaveURL(baseURL+href);
      await expect(main.getByRole("heading",{name:"مجموعة التجربة · رياضيات التجربة"})).toBeVisible();
      await expect(main.locator('select[name="group"]')).toHaveValue(examId);
      await main.getByRole("link",{name:"العودة لمجموعاتي"}).click();
    }
    await main.getByRole("link",{name:"تقدم الطلاب"}).click();
    await expect(main.getByText("Assigned learner")).toBeVisible();
    await main.locator(".filter-trigger").click();
    await main.locator('input[name="from"]').fill("2024-02-29");
    await main.locator('input[name="to"]').fill("2024-03-01");
    await main.getByRole("button",{name:"عرض النتائج",exact:true}).click();
    await expect(main.getByRole("heading",{name:"مجموعة التجربة · 2024-02-29 — 2024-03-01"})).toBeVisible();
    await page.goto("/teacher/progress?group="+examId+"&from=2024-01-01&to=2024-04-03");
    await expect(main.getByRole("alert")).toContainText("٩٣ يومًا");
    await expect(main.getByRole("button",{name:"تصدير Excel XML"})).toHaveCount(0);
    await page.goto("/teacher/assignments?group="+attemptId);
    await expect(main.getByRole("alert")).toContainText("المجموعة غير متاحة");
    await expect(main.locator('select[name="group"]')).toHaveCount(0);
  } finally { teachingFixture=false; portal=undefined; }
});

test("teacher V2 keeps the account link and redirects retired aliases", async ({ page, baseURL }) => {
  portal = { role: "teacher", active: true };
  teachingFixture = true;
  try {
    await signInFixture(page, baseURL!);
    for (const section of ["content","profile","reviews","schedule","session-meeting"]) {
      await page.goto("/teacher/" + section);
      await expect(page).toHaveURL(baseURL + "/teacher");
    }
    const main = page.locator("#main-content");
    await expect(main.getByRole("heading", { name: "لوحة المدرس" })).toBeVisible();
    const nav=page.getByRole("navigation",{name:"أقسام لوحة المدرس"});
    await expect(nav.getByRole("link",{name:"حسابي"})).toHaveAttribute("href","/account?portal=teacher");
    for (const section of ["courses","groups","remedial-classes","sessions","attendance","assignments","progress","finance","inbox","help"]) {
      const href="/teacher/"+section;
      const link=nav.locator('a[href="'+href+'"]');
      const label=await link.innerText();
      await link.click();
      await expect(page).toHaveURL(baseURL+href);
      await expect(main.getByRole("heading",{level:1,name:label.trim()})).toBeVisible();
    }
  } finally {
    teachingFixture = false;
    portal = undefined;
  }
});

test("teacher accessibility audit for every dashboard destination",async({page,baseURL})=>{
  test.setTimeout(300_000);
  const {default:AxeBuilder}=await import("@axe-core/playwright");
  portal={role:"teacher",active:true};
  teachingFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/teacher");
    const nav=page.getByRole("navigation",{name:"أقسام لوحة المدرس"});
    const links=await nav.getByRole("link").evaluateAll(items=>items.map(item=>item.getAttribute("href")));
    expect(new Set(links).size).toBe(12);
    for(const href of links){
      expect(href).toMatch(/^\/(teacher|account)/);
      await page.goto(href!);
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.getByText("جاري تحميل بيانات المدرس…",{exact:true})).toHaveCount(0);
      expect(new URL(page.url()).pathname).toBe(new URL(href!,baseURL!).pathname);
      for(const width of [375,1440]){
        await page.setViewportSize({width,height:900});
        const report=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect.soft(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),href+" "+width).toEqual([]);
      }
    }
  } finally {teachingFixture=false;portal=undefined;}
});

test("admin retains teacher accounts and reviews applications inside user management",async ({page,baseURL})=>{
  portal={role:"admin",active:true};
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/admin/catalog?tab=review");
    await expect(page.getByRole("heading",{name:"إدارة المقررات"})).toBeVisible();
    await expect(page.getByText("اعتماد إنتاج المحتوى")).toBeVisible();
    await page.goto("/admin/teachers?view=assignments");
    await expect(page.getByRole("heading",{name:"حسابات وملفات المدرسين"})).toBeVisible();
    await expect(page.locator('select[name="teacher"]')).toHaveCount(0);
    await expect(page.getByRole("table").getByText("مدرس تجريبي")).toBeVisible();
    await expect(page.getByRole("cell",{name:"01000000000"})).toBeVisible();
    await page.getByRole("link",{name:"طلبات التقديم",exact:true}).click();
    await expect(page).toHaveURL(/people[?]tab=teacher&view=applications/);
    const review=async (name:string,step:number)=>{
      await page.getByRole("row").filter({hasText:name}).getByRole("button",{name:"عرض التفاصيل"}).click();
      await page.locator('nav[aria-label="خطوات المراجعة"] [data-scroll-tabs] button').nth(step-1).click();
    };
    await review("طلب تجريبي",1);
    await expect(page.getByRole("button",{name:"قبول مبدئي"})).toBeVisible();
    await expect(page.getByRole("button",{name:"رفض الطلب"})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button",{name:"قيد المراجعة",exact:true}).click();
    await expect(page).toHaveURL(/filter=review/);
    await expect(page.getByRole("row").filter({hasText:"طلب تجريبي"})).toHaveCount(0);
    await review("طلب مقبول",4);
    await expect(page.getByRole("button",{name:"إتاحة الاتفاقية وطلب المستندات"})).toBeVisible();
    await expect(page.getByRole("button",{name:"قبول مبدئي"})).toHaveCount(0);
    await expect(page.getByRole("link",{name:"استكمال إنشاء حساب المدرس"})).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByText("المستندات قيد المراجعة",{exact:true})).toBeVisible();
    await review("طلب بمستندات",5);
    await expect(page.getByRole("button",{name:"اعتماد التوثيق وتفعيل الحساب",exact:true})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button",{name:"المقبولة",exact:true}).click();
    await expect(page).toHaveURL(/filter=activated/);
    await expect(page.getByRole("row").filter({hasText:"طلب مقبول"})).toHaveCount(0);
    await page.getByRole("button",{name:"الطلبات الجديدة",exact:true}).click();
    await expect(page).toHaveURL(/filter=new/);
    await review("طلب تجريبي",1);
    await expect(page.getByRole("button",{name:"قبول مبدئي"})).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.getByRole("link",{name:"تعديلات الملف والتخصصات"}).click();
    await expect(page.getByText("طلبات التخصص",{exact:true})).toBeVisible();
    await page.goto("/admin/attendance?tab=rules");
    await expect(page.getByRole("heading",{name:"سياسة الحصص الجديدة"})).toBeVisible();
    await page.goto("/admin/groups");
    await expect(page.locator('select[name="teacher"]')).toHaveCount(0);
  } finally { portal=undefined; }
});

test("term booking retains the selected subject across quotation and acceptance", async ({ page, baseURL }) => {
  portal = { role: "student", active: true };
  bookingFixture = true;
  try {
    await signInFixture(page, baseURL!);
    await page.goto("/student/subscriptions");
    await expect(page.getByRole("heading",{name:"تقوية · دعم الرياضيات"})).toBeVisible();
    const form = page.locator("form").filter({ hasText: "حجز مواد الترم" });
    for (const name of ["stage", "grade", "track", "term", "package"]) {
      await form.locator(`select[name="${name}"]`).selectOption({ index: 1 });
    }
    const subject = form.getByRole("radio");
    await subject.check();
    await form.getByText("احسب السعر").click();
    await expect(form.getByText(/الإجمالي/)).toBeVisible();
    await expect(subject).toBeChecked();
    await expect(page.getByText(/Monthly plan/)).toHaveCount(0);
    await form.getByText("تأكيد طلب الحجز").click();
    await expect(form.getByRole("status")).toContainText("سُجّل الطلب");
  } finally {
    bookingFixture = false;
    portal = undefined;
  }
});

test("administrative message review requires recorded access before a decision",async({page,baseURL})=>{
  portal={role:"admin",active:true};
  moderationFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/admin/service");
    const item=page.locator("details").filter({hasText:"رسالة قيد المراجعة"}).last();
    await item.locator("summary").first().click();
    await expect(page.getByText("تمرين مراجعة تجريبي")).toHaveCount(0);
    await expect(item.getByRole("button",{name:"رفض النشر"})).toHaveCount(0);
    await item.getByRole("textbox").fill("مراجعة البلاغ");
    await item.getByRole("button",{name:"تسجيل الاطلاع وعرض النص"}).click();
    await expect(item.getByText("تمرين مراجعة تجريبي")).toBeVisible();
    await item.getByRole("textbox").fill("قرار بعد الاطلاع");
    await item.getByRole("button",{name:"رفض النشر"}).click();
    await expect(item.getByRole("status")).toContainText("تم تسجيل القرار");
  } finally {portal=undefined;moderationFixture=false;}
});
test("a student sees refund decisions and requests only an amount within the available balance", async ({page,baseURL})=>{
  portal={role:"student",active:true};
  refundFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=student#payments");
    await page.getByText(/بند تجريبي/).click();
    await expect(page.getByText(/يتطلب إثباتًا/)).toBeVisible();
    await expect(page.getByRole("button",{name:"اعتماد الاسترداد"})).toHaveCount(0);
    const form=page.locator("form").filter({hasText:"إرسال طلب الاسترداد للمراجعة"});
    const amount=form.getByRole("spinbutton");
    await amount.fill("301");
    expect(await amount.evaluate(input=>(input as HTMLInputElement).validity.rangeOverflow)).toBe(true);
    await amount.fill("120");
    await form.getByRole("textbox").fill("موعد بديل");
    await form.getByRole("button").click();
    await expect(form.getByRole("status")).toContainText(attemptId);
  } finally { portal=undefined;refundFixture=false; }
});

test("teacher drawer, group pagination, search and calendar preserve navigation",async({page,baseURL})=>{
  portal={role:"teacher",active:true};
  teachingFixture=true;
  extraTeachingGroups=9;
  try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({width:375,height:812});
    await page.goto("/teacher");
    await page.getByRole("button",{name:"فتح القائمة"}).click();
    const drawer=page.locator("dialog.dashboard-drawer");
    await drawer.getByRole("link",{name:"مجموعاتي"}).click();
    await expect(drawer).toBeHidden();
    const last=page.getByRole("heading",{name:"فصل تجريبي 9"});
    await expect(last).toBeHidden();
    await page.getByRole("button",{name:"التالي",exact:true}).click();
    await expect(last).toBeVisible();
    const search=page.getByRole("searchbox",{name:"بحث بالمجموعة أو المقرر"});
    await search.fill("رياضيات");
    await expect(last).toBeHidden();
    await page.getByRole("link",{name:"حصص المجموعة"}).click();
    await expect(page).toHaveURL(/sessions\?group=/);
    await page.locator("main .filter-trigger").first().click();
    await page.locator("main input[name=day]").fill("2026-12-19");
    await page.getByRole("button",{name:"عرض النتائج",exact:true}).click();
    await expect(page).toHaveURL(/day=2026-12-19/);
    expect(new URL(page.url()).searchParams.get("group")).toBe(examId);
  } finally {portal=undefined;teachingFixture=false;extraTeachingGroups=0;}
});

for (const width of [375, 768, 1440]) {
  test(`teacher pages use RTL side navigation at ${width}px`, async ({
    page, baseURL,
  }) => {
    test.setTimeout(120000);
    portal={role:"teacher",active:true};
    teachingFixture=true;
    try {
    await signInFixture(page,baseURL!);
    await page.setViewportSize({ width, height: 1000 });
    expect(teacherSections).toHaveLength(12);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if(test.info().project.use.browserName==="webkit")await mockPortalEvents(page);
    for (const section of teacherSections) {
      expect((await page.goto(section.href))?.status()).toBe(200);
      if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
      const trigger = page.getByRole("button",{name:"فتح القائمة"});
      if(width<1024) await trigger.click();
      else await expect(trigger).toBeHidden();
      const nav = page.getByRole("navigation", {
        name: "أقسام لوحة المدرس",
        exact: true,
      });
      await expect(nav.locator("section > [data-branch]")).toHaveCount(teacherSections.length);
      const active = nav.getByRole("link", {
        name: section.label,
        exact: true,
      });
      await expect(active.locator("..")).toHaveAttribute("data-active","true");
      if(width<1024&&test.info().project.use.browserName==="webkit")await settleDrawer(page);
      await active.scrollIntoViewIfNeeded();
      await expect(active).toBeInViewport();
      const positions = await nav
        .locator("section > [data-branch] > .nav-line > a")
        .evaluateAll((links) =>
          links.map((link) => link.getBoundingClientRect().top),
        );
      expect(new Set(positions).size).toBe(teacherSections.length);
      if(width<1024){
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        section.href,
      ).toBeLessThanOrEqual(width);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    expect(errors).toEqual([]);
    } finally {portal=undefined;teachingFixture=false;}
  });
}


test("student payments separate installments within each individual subject",async({page,baseURL})=>{
  portal={role:"student",active:true};
  combinedFixture=planFixture=stagedFixture=true;
  try{
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=student#payments");
    await expect(page.getByText("أقساط الحجز",{exact:true})).toBeVisible();
    await expect(page.getByText(/القسط 2 · 0.50 EGP/)).toHaveCount(1);
    await expect(page.getByText(/القسط 2 · 1.00 EGP/)).toHaveCount(1);
    await expect(page.getByRole("button",{name:"إرسال للمراجعة"})).toHaveCount(2);
    await expect(page.getByRole("button",{name:"إلغاء الحجز غير المدفوع بالكامل"})).toHaveCount(0);
  }finally{combinedFixture=planFixture=stagedFixture=false;portal=undefined;}
});

test("student payments show the next installment without a duplicate full payment",async({page,baseURL})=>{
  portal={role:"student",active:true};
  combinedFixture=planFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=student#payments");
    await expect(page.getByText(/الدفعة المقدمة · مادة 0/)).toBeVisible();
    await expect(page.getByText(/القسط 2 · مادة 1/)).toBeVisible();
    await expect(page.getByRole("button",{name:"إرسال للمراجعة"})).toHaveCount(1);
    await expect(page.getByText("إلغاء الحجز غير المدفوع بالكامل")).toHaveCount(0);
  }finally{combinedFixture=planFixture=false;portal=undefined;}
});

test("student submits one receipt or cancellation for both subjects",async ({page,baseURL})=>{
  portal={role:"student",active:true};
  combinedFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/account?portal=student#payments");
    await expect(page.getByText(/إثبات دفع واحد لكل بنود الحجز/)).toHaveCount(2);
    await expect(page.getByRole("button",{name:"إلغاء الحجز غير المدفوع بالكامل"})).toHaveCount(1);
    await expect(page.getByRole("button",{name:"إرسال للمراجعة",exact:true})).toHaveCount(1);
    const second = page.getByRole("heading",{name:"الجبر التطبيقي",exact:true}).locator("..");
    await expect(second).toContainText("إثبات دفع واحد لكل بنود الحجز");
    await expect(second.locator("form")).toHaveCount(0);
  } finally {combinedFixture=false; portal=undefined;}
});

for (const width of [375, 768, 1440]) {
  test(`dashboard routes, RTL, and responsive layout at ${width}px`, async ({
    page,baseURL,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    test.setTimeout(90000);
    await mockPortalEvents(page);
    try {
    for (const role of ["student","teacher","parent","admin","manager","support","customer_service"]) {
      portal={role,active:true};
      await signInFixture(page,baseURL!);
      const route=role.replace("_","-");
      expect((await page.goto(`/${route}`))?.status()).toBe(200);
      if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("main")).toHaveCount(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(new URL(page.url()).pathname).toBe("/"+route);
      await expect(page.getByLabel("تبديل اللوحة",{exact:true})).toHaveCount(0);
      if(role!=="admin") await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
    }
    } finally {portal=undefined;}
    expect(errors).toEqual([]);
  });
}


for (const width of [375,768,1024,1440,1920]) {
  test("student shell and twelve destinations at "+width+"px",async({page,baseURL})=>{
    test.setTimeout(150000);
    const errors:string[]=[];
    page.on("pageerror",error=>errors.push(error.message));
    const sections=["/student","/student/courses","/student/groups","/student/remedial-classes",
      "/student/schedule","/student/attendance","/student/assessments","/student/reports",
      "/messages","/student/support","/student/subscriptions","/account?portal=student"];
    portal={role:"student",active:true};
    try {
      await signInFixture(page,baseURL!);
      await page.setViewportSize({width,height:1000});
      if(test.info().project.use.browserName==="webkit"){
        await mockPortalEvents(page);
        await page.route("http://127.0.0.1:54321/rest/v1/rpc/student_help_articles",route=>route.fulfill({json:[]}));
      }
      for(const path of sections){
        expect((await page.goto(path))?.status()).toBe(200);
        if(test.info().project.use.browserName==="webkit")await page.waitForLoadState("networkidle");
        await expect(page).toHaveURL(path);
        if(path==="/student/attendance"){
          await expect(page.getByText("85.7%",{exact:true})).toBeVisible();
          await expect(page.getByText("اكتمال التسجيل 93.75% · 15 من 16")).toBeVisible();
        }
        if(path.startsWith("/account")){
          await expect(page.getByRole("link",{name:"إدارة تطبيق المصادقة"})).toHaveAttribute("href","/account/mfa");
          await page.getByText("روابط الأسرة",{exact:true}).click();
          await expect(page.getByRole("button",{name:"إنشاء رمز ربط"})).toBeVisible();
          await expect(page.getByRole("button",{name:"تسجيل القرار",exact:true})).toHaveCount(0);
          await page.getByText("روابط الأسرة",{exact:true}).click();
        }
        const nav=page.getByRole("navigation",{name:"أقسام لوحة الطالب"});
        await expect(page.locator("header.dashboard-header")).toHaveCount(1);
        await expect(page.locator("header.dashboard-header")).not.toContainText("تسجيل الخروج");
        if(width<1024) await page.getByRole("button",{name:"فتح القائمة",exact:true}).click();
        const links=nav.locator("section > [data-branch] > .nav-line > a");
        await expect(links).toHaveCount(12);
        expect(await links.evaluateAll(items=>items.map(item=>item.getAttribute("href")))).toEqual(sections);
        await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("href",path);
        if(width<1024&&test.info().project.use.browserName==="webkit")await settleDrawer(page);
        if(width<1024) await page.keyboard.press("Escape");
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if(width===375||width===1440) await page.screenshot({path:test.info().outputPath("student-"+width+"-"+sections.indexOf(path)+".png")});
      }
      expect(errors).toEqual([]);
    } finally {portal=undefined;}
  });
}

test("admin must explicitly verify the combined receipt amount",async({page,baseURL})=>{
  portal={role:"admin",active:true};
  combinedFixture=true;
  settledReceipt=undefined;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/finance");
    await page.locator('aside [data-branch="/finance"]').getByText("طلبات دفع").click();
    await page.getByRole("row").filter({hasText:"حجز العلوم والجبر"}).getByRole("button",{name:"عرض التفاصيل"}).click();
    const card=page.getByRole("dialog").getByRole("heading",{level:3,name:"حجز العلوم والجبر"}).locator("..");
    await expect(card).toContainText("3.00 EGP");
    await expect(card.getByLabel("قرار التحصيل")).toHaveValue("");
    await card.getByLabel("قرار التحصيل").selectOption("yes");
    await card.getByLabel("سبب القرار").fill("تمت مطابقة التحويل");
    const submit=card.getByRole("button",{name:"تسجيل قرار مسؤول مستقل"});
    await submit.click();
    await expect(card.getByRole("alert")).toBeVisible();
    expect(settledReceipt).toBeUndefined();
    await card.getByLabel("قرار التحصيل").selectOption("yes");
    await card.getByLabel("سبب القرار").fill("تمت مطابقة التحويل");
    await card.getByLabel("المبلغ المتحقق").fill("300");
    await submit.click();
    await expect(card.getByRole("status")).toBeVisible();
    expect(settledReceipt).toMatchObject({p_claim:examId,p_verified_minor:"300",p_confirm:true});
  } finally {combinedFixture=false;portal=undefined;settledReceipt=undefined;}
});

test("admin checks eligibility once and submits separate alternative slots for two subjects",async({page,baseURL})=>{
  portal={role:"admin",active:true};
  combinedFixture=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/admin/groups?tab=allocation");
    const review=page.locator("form").filter({hasText:"تحققت من أهلية الطالب"});
    await expect(review).toHaveCount(1);
    await expect(review.locator("fieldset")).toHaveCount(2);
    await review.locator('[name="day-'+examId+'"]').selectOption("3");
    await review.locator('[name="time-'+examId+'"]').fill("14:00");
    await review.locator('[name="day-'+attemptId+'"]').selectOption("4");
    await review.locator('[name="time-'+attemptId+'"]').fill("16:00");
    const consent=review.getByRole("checkbox");
    await expect(consent).not.toBeChecked();
    await expect(consent).toHaveAttribute("required","");
    await consent.check();
    await review.getByRole("button",{name:"اعتماد وتوزيع"}).click();
    await expect(page).toHaveURL(/message=allocation-saved/);
  } finally {portal=undefined;combinedFixture=false;}
});

test("SA-03 six student courses, scoped homework and session survive reload",async({page,baseURL})=>{
  portal={role:"student",active:true};
  sixCourses=true;
  homework={id:examId,course_id:attemptId,group_id:examId,title:"واجب تجريبي",instructions:"اكتب الإجابة",
    due_on:"2099-01-01",allow_late:true,archived_at:null,service:"QA"};
  try{
    await signInFixture(page,baseURL!);
    await changeDashboardActor(page,"student");
    await page.goto("/student");
    for(let pass=0;pass<2;pass++){
      if(pass)await page.reload();
      await expect(page.locator('main a[href="/student/courses"] strong')).toHaveText("6");
      await expect(page.locator('main a[href="/student/assessments"] strong')).toHaveText("1");
      await expect(page.getByText("واجب تجريبي",{exact:true})).toBeVisible();
      await expect(page.getByText("جلسة النطاق التجريبي",{exact:true})).toBeVisible();
      for(let i=0;i<6;i++){
        await expect(page.getByText("QA course "+i,{exact:true})).toBeVisible();
        await expect(page.locator('a[href="/courses/'+attemptId.slice(0,-1)+i+'/lessons"]')).toBeVisible();
      }
    }
  }finally{sixCourses=false;homework=undefined;portal=undefined;sessionUser=applicant;}
});

test("student homework autosaves and reopens without submitting",async({page,baseURL})=>{
  portal={role:"student",active:true};
  homework={id:examId,course_id:attemptId,group_id:examId,title:"واجب تجريبي",instructions:"اكتب الإجابة",
    due_on:"2099-01-01",allow_late:true,archived_at:null,service:"QA"};
  let answer="",revision=0;
  try {
    await signInFixture(page,baseURL!);
    await changeDashboardActor(page,"student");
    await page.route("http://127.0.0.1:54321/rest/v1/rpc/student_homework_draft",route=>{
      const args=route.request().postDataJSON();
      expect(args.p_assignment).toBe(examId);
      if(args.p_answer!==null){
        expect(args.p_revision).toBe(revision);
        revision++;
        answer=args.p_answer;
      }
      return route.fulfill({json:{answer,revision}});
    });
    await page.goto("/student/assessments");
    const field=page.getByLabel("الإجابة",{exact:true});
    await field.fill("محاولة أولى");
    await expect.poll(()=>answer).toBe("محاولة أولى");
    await page.reload();
    await expect(field).toHaveValue(answer);
    await expect(page.getByRole("button",{name:"تسليم الواجب"})).toBeVisible();
    expect(revision).toBe(1);
  } finally {homework=undefined;portal=undefined;sessionUser=applicant;}
});

test("student selects prepaid remedial sessions and continues to the payment workspace",async({page,baseURL})=>{
  portal={role:"student",active:true};
  sessionBooking=true;
  try {
    await signInFixture(page,baseURL!);
    await page.goto("/student/remedial-classes?class="+examId);
    const group=page.getByRole("group",{name:"حجز حصص التقوية"});
    const button=group.getByRole("button");
    await expect(button).toBeDisabled();
    await group.getByLabel(/الحصة الأولى/).check();
    await expect(group.locator("output")).toContainText("25.00 EGP");
    await group.getByLabel(/الحصة الثانية/).check();
    await expect(group.locator("output")).toContainText("50.00 EGP");
    await button.click();
    await expect(page).toHaveURL(/account\?portal=student#payments/);
    await expect(page.locator("#payments")).toBeVisible();
  } finally {sessionBooking=false;portal=undefined;}
});
}

export async function openHomeworkAs(page: import("@playwright/test").Page, role: keyof typeof assignmentActors) {
  if (!fixtures.listening || !homework || new URL(page.url()).origin !== "http://127.0.0.1:3101") {
    throw Error("A published local homework fixture is required");
  }
  await changeDashboardActor(page, role);
  await page.goto("/" + role + "/assignments" + (role === "parent" ? "?student=" + assignmentActors.student : ""));
}

export async function changeDashboardActor(page: import("@playwright/test").Page, role: keyof typeof dashboardActors) {
  if (!fixtures.listening || !portal) throw Error("No active loopback fixture");
  await page.goto("about:blank");
  await page.context().clearCookies();
  portal = { role, active: true };
  sessionUser = { ...applicant, id: dashboardActors[role], email: role + "@example.test" };
  await signInFixture(page, "http://127.0.0.1:3101");
}

export async function prepareLegacyPage(page: import("@playwright/test").Page, baseURL: string) {
  if (!fixtures.listening || !portal) throw Error("Expected isolated role fixture");
  await mockPortalEvents(page);
  await signInFixture(page, baseURL);
}

let profileScenario:"complete"|"legacy"|undefined;
export function useProfileScenario(value:typeof profileScenario){profileScenario=value}
export const sessionTest = test.extend<{ legacySession: void }>({
  legacySession: [async ({ page, baseURL }, runCase, info) => {
    if (info.project.name !== "legacy-session") return runCase();
    expect(baseURL).toBe("http://127.0.0.1:3101");
    const role = startingSessions.get(info.title);
    if (!role) throw Error("Missing initial session for " + info.title);
    await new Promise<void>((resolve, reject) => {
      fixtures.once("error", reject);
      fixtures.listen(54321, "127.0.0.1", () => {
        fixtures.off("error", reject);
        resolve();
      });
    });
    try {
      if (role !== "public") {
        portal = { role, active: true };
        teachingFixture = role === "teacher";
        reviewNavigation = info.title === "teacher sections navigate independently and preserve browser history"
          || info.title === "student top navigation, role switch, notifications and public links work";
        if (role === "admin") createdStaff = [];
        await prepareLegacyPage(page, baseURL!);
      }
      await runCase();
    } finally {
      portal = undefined;
      teachingFixture = false;
      createdStaff = undefined;
      sessionUser = applicant;
      homework = undefined;
      reviewNavigation = false;
      attachmentSession = false;
      uploadedMessages.length = 0;
      privateUploads.clear();
      await new Promise<void>((resolve, reject) => {
        fixtures.close(error => error ? reject(error) : resolve());
        fixtures.closeAllConnections();
      });
    }
  }, { auto: true }],
});

test("parent evidence across twelve workspaces",async({page,baseURL})=>{
  test.setTimeout(300000);
  expect(new URL(baseURL!).hostname).toBe("127.0.0.1");
  const {default:AxeBuilder}=await import("@axe-core/playwright");
  portal={role:"parent",active:true};
  try{
    await signInFixture(page,baseURL!);
    await mockPortalEvents(page);
    const rpc="http://127.0.0.1:54321/rest/v1/rpc/";
    await page.route(rpc+"operation_history",route=>route.fulfill({json:[]}));
    await page.route(rpc+"family_month_archive",route=>{
      const args=route.request().postDataJSON();
      expect(args.p_student).toBe(family[0].student_id);
      return route.fulfill({json:args.p_issue?[{version:1,id:"fixture",previous:null,issued:"2026-12-01T00:00:00Z",
        data:{grades:[{title:"Fixture result",score:7,maximum:10,date:"2026-12-01T00:00:00Z"}],attendance:[]}}]:[]});
    });
    const paths=["/parent","/parent/children","/parent/courses","/parent/remedial-classes","/parent/schedule",
      "/parent/attendance","/parent/assignments","/parent/progress","/finance?tab=orders","/messages","/parent/help","/account?portal=parent"];
    for(const [index,path] of paths.entries()){
      const response=await page.goto(path);
      expect.soft(response?.status(),path).toBe(200);
      expect.soft(new URL(page.url()).pathname,path).toBe(path.split("?")[0]);
      await page.locator("main").first().waitFor();
      for(const width of [375,768,1024,1440,1920]){
        await page.setViewportSize({width,height:980});
        await page.evaluate(()=>document.fonts.ready);
        expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+" "+width).toBe(true);
        if(width===375||width===1440)await page.screenshot({path:test.info().outputPath("parent-"+(index+1)+"-"+width+".png"),fullPage:true,animations:"disabled"});
      }
      const scan=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
      expect.soft(scan.violations.map(v=>v.id),path).toEqual([]);
      if(index===7){
        await page.getByRole("button",{name:"عرض الأرشيف",exact:true}).click();
        await expect(page.getByText("لا توجد نسخة محفوظة لهذا الشهر.",{exact:true})).toBeVisible();
        await page.getByRole("button",{name:"إصدار تقرير محدّث",exact:true}).click();
        await expect(page.getByText("Fixture result")).toBeVisible();
        await page.getByRole("checkbox",{name:"النتائج",exact:true}).uncheck();
        await expect(page.getByText("Fixture result")).toHaveCount(0);
      }
    }
  }finally{portal=undefined;}
});
