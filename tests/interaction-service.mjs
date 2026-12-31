import pg from "pg";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const actor="11111111-1111-4111-8111-111111111111";
const ticket="20000000-0000-4000-8000-000000000001";
const other="20000000-0000-4000-8000-000000000002";

async function query(sql,args=[]){
  const run=process.env.INTERACTION_DB_RUN;
  assert.match(run??"",/^native-contracts-[a-f0-9]{32}$/);
  const root=resolve("test-results",run);
  const meta=JSON.parse(readFileSync(resolve(root,"ownership.json"),"utf8").replace(/^\uFEFF/,""));
  assert(meta.run===run && meta.state==="active" && meta.engine==="disposable-postgres" &&
    Date.parse(meta.expiresUtc)>Date.now() && String(meta.port)===process.env.INTERACTION_DB_PORT);
  assert.match(process.env.INTERACTION_DB_SECRET??"",/^[a-f0-9]{32}$/);
  const db=new pg.Client({host:"127.0.0.1",port:meta.port,database:process.env.INTERACTION_AGENT==="support"?"technical_scope":"service_scope",user:"interaction_driver",
    password:process.env.INTERACTION_DB_SECRET,ssl:false,connectionTimeoutMillis:3500});
  try{
    await db.connect();
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);
    const session=await db.query("select current_user as name,auth.uid() as uid");
    assert.deepEqual(session.rows,[{name:"authenticated",uid:actor}]);
    const result=await db.query(sql,args);
    await db.query("commit");
    return result.rows;
  }finally{await db.end()}
}

async function update(id,action,value,manager=null){
  const [row]=await query("select public.update_assigned_service_request($1,$2,$3,$4) as saved",[id,action,value,manager]);
  return row.saved;
}

export async function snapshot(){
  const rows=await query("select id,status,escalated_manager_id as manager from support_requests");
  assert.equal(rows.length,1);
  const [row]=rows;
  assert.equal(row.id,ticket);
  const replies=await query("select body from support_replies where request_id=$1",[ticket]);
  const events=await query("select event_type from support_request_activity where request_id=$1 order by id",[ticket]);
  return {status:row.status,manager:row.manager,replies:replies.map(r=>r.body),events:events.map(r=>r.event_type)};
}

export async function rejectInvalid(){
  assert.equal(await update(other,"reply","wrong request"),false);
  assert.equal(await update(ticket,"escalate",null,actor),false);
  assert.equal(await update(ticket,"status","resolved"),false);
}

export async function rejectClosed(){
  assert.equal(await update(ticket,"reply","late reply"),false);
  assert.equal(await update(ticket,"status","in-progress"),false);
}

export async function serviceBridge(req,res){
  try{
    const url=new URL(req.url,"http://127.0.0.1");
    let data;
    assert(req.headers.authorization?.startsWith("Bearer "));
    if(url.pathname==="/rest/v1/support_requests"){
      assert.equal(url.searchParams.get("assigned_staff_id"),"eq."+actor);
      data=await query(`select id,title,details,contact_name,contact_email,status,escalated_manager_id,
         (select coalesce(json_agg(json_build_object('body',body,'created_at',created_at)),'[]')
          from support_replies where request_id=r.id) support_replies
         from support_requests r where assigned_staff_id=$1`,[actor]);
    }else if(url.pathname==="/rest/v1/rpc/service_escalation_targets"){
      data=await query("select * from service_escalation_targets()");
    }else{
      assert.equal(req.method,"POST");
      let raw="";
      for await(const chunk of req)raw+=chunk;
      const {p_request,p_action,p_value,p_manager}=JSON.parse(raw);
      data=await update(p_request,p_action,p_value,p_manager);
    }
    res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(data));
  }catch(error){
    console.error("Interaction bridge:",error.message);
    res.writeHead(500,{"content-type":"application/json"});res.end('{"message":"Fixture failed"}');
  }
}

export async function rejectTechnicalEscalation(){
  assert.deepEqual(await query("select * from service_escalation_targets()"),[]);
  assert.equal(await update(ticket,"escalate",null,"22222222-2222-4222-8222-222222222222"),false);
}
