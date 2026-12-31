// Run after npm run build. Both HTTP servers bind only to loopback and use synthetic records.
import http from 'node:http';
import {chromium} from 'playwright';

import assert from 'node:assert/strict';
const site='http://127.0.0.1:31290', db='http://127.0.0.1:31291';
Object.assign(process.env,{NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:db,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake',SUPABASE_SECRET_KEY:'fake',LIVESCHOOL_WEB_ORIGIN:site,SITE_LOCK_STORE_DIR:process.cwd()+'/.next/qa-doc-locks'});
const actor=crypto.randomUUID(),reference=crypto.randomUUID(),now=new Date().toISOString();
const user={id:actor,email:'applicant@example.invalid',email_confirmed_at:now,app_metadata:{},user_metadata:{},aud:'authenticated',created_at:now};
const session={access_token:'fake',refresh_token:'fake',expires_at:Math.floor(Date.now()/1000)+3600,user};

const events=[];
let applicant=false,pdf;
const corrections=process.env.TARGET_REVIEW==='1';
const onboarding=corrections||process.env.ONBOARDING_CAPTURE==='1';
const scope={closed:false,values:{fullName:'سلمى علي',phone:'01000000000',country:'مصر',governorate:'القاهرة',city:'حلوان',birth:'1998-01-01',experience:3,qualification:'رياضيات',bio:'خبرة في تقديم دروس الرياضيات',approach:'تدريس تفاعلي',subject:'math',grades:['one']},groups:{personal:['fullName','phone'],teaching:['bio','approach'],academic:['qualification','experience']},history:[],noticeTargets:{}};
const appRef=reference.slice(0,-1)+'1';
const file={ext:'pdf',size:3000,name:'qualification.pdf'};
const state={files:{cv:file,card:file,degree:file},events:[],steps:[],notifications:[]};
const mock=http.createServer(async(req,res)=>{
 let data=[],url=new URL(req.url,db),key=url.pathname.split('/').pop();
 if(key==='user')data=user;
 if(key==='profiles')data=[{user_id:actor,status:'active',display_name:'إدارة المدرسة'}];
 if(key==='account_roles')data=applicant?[]:[{role_code:'admin'}];
 if(key==='is_current_teacher_applicant')data=applicant;
 if(corrections&&key==='teacher_correction_state')data=scope;
 if(corrections&&['review_teacher_target','resubmit_teacher_target'].includes(key)){
  let body='';for await(const part of req)body+=part;
  const {k,op,memo,more,proposal}=JSON.parse(body);
  const fields=scope.groups[k]??[k];
  const proposed=proposal??scope.history.find(h=>h.target===k)?.proposed;
  const prior=Object.fromEntries(fields.map(f=>[f,scope.values[f]]));
  data=scope.history.unshift({target:k,fields,prior,proposed,id:scope.history.length+1,decision:op??'resubmitted',recorded_at:now,reason:memo??'',extra:more??''});
  if(op==='approved')Object.assign(scope.values,proposed);
 }
 if(key==='teacher_onboarding_state')data=state;
 if(key==='teacher_stage_state')data={...state,approved:state.approved??[],revision:'synthetic',scope:corrections?scope:null};
 if(key==='request_teacher_changes'){
  let raw='';for await(const part of req)raw+=part;
  const p=JSON.parse(raw);
  assert.deepEqual(p.targets,['phone','card']);
  assert.equal(p.s,1);
  assert.equal(p.memo,'يرجى تحديث البيانات');
  data=true;
 }
 if(key==='approve_teacher_stage'){
  let raw='';for await(const part of req)raw+=part;
  const payload=JSON.parse(raw);
  assert.equal(payload.revision,'synthetic');
  state.approved=[payload.s];data=1;
 }
 if(key==='open_teacher_file')data={...file,body:pdf.toString("base64")};
 if(key==='review_teacher_file'){
  let body='';for await(const part of req)body+=part;
  const p=JSON.parse(body);
  data=state.events.unshift({id:state.events.length+1,item:p.field,action:p.op,reason:p.memo,date:now});
 }
 if(key==='subjects')data=[{name:'الرياضيات',id:'math',active:true,grade_subjects:[]}];
 if(key==='grades')data=[{name:'الصف الأول',id:'one',stage_id:'primary'}];
 if(key==='stages')data=[{id:'primary',name:'الابتدائية'}];
 const names=['سلمى أحمد محمود','يوسف خالد علي','مريم عادل حسن','محمد علي عمر','هدى سامح خليل','ياسين أحمد شريف','آية محمد خالد','محمود محمد علي'];
 const apps=names.map((name,i)=>({id:reference.slice(0,-1)+i,full_name:name,email:'teacher'+i+'@example.invalid',subject_id:'math',details:{phone:'0100000000'+i,grades:['one'],experience:3,qualification:'بكالوريوس التربية',verified_applicant:actor,bio:'تدريس الرياضيات للمرحلة الابتدائية'},created_at:now,status:['pending','accepted','rejected'][i%3]}));
 if(key==='teacher_applications')data=apps;
 if(applicant&&key==='teacher_applications'){
  const row={...apps[1],applicant:actor,subjects:{name:'الرياضيات'}};
  data=url.searchParams.has('or')?[row]:[row];
 }
 if(key==='teacher_profile_changes')data=apps.map(a=>({...a,teacher_id:actor,phone:a.details.phone,qualification:'مؤهل',bio:'مدرس'}));
 if(key==='teacher_intake_records')data=apps.map(a=>({kind:'application',reference:a.id,created_at:now,details:{country:'مصر',city:'القاهرة',university:'جامعة القاهرة'}}));
 if(applicant&&key==='teacher_intake_records')data=[{reference:apps[1].id,kind:'application',actor},{reference:apps[1].id,kind:'review',created_at:now,details:{agreement:'اتفاقية تعاون تجريبية'}}];
 if(key==='save_teacher_review'){
   let raw='';for await(const part of req)raw+=part;
   const p=JSON.parse(raw);
   events.unshift({application:p.p_application,decision:p.p_decision,step:p.p_step,recorded_at:now,event_id:events.length+1,note:p.p_note,reviewer:actor,reviewer_name:'مدير تجريبي'});
   data=events.length;
 }
 if(key==='admin_review_history')data=events;
 if(key==='admin_people_rows'||key==='teacher_application_queue'){
 let raw='';for await(const part of req)raw+=part;
 const p=JSON.parse(raw);
 p.p_filter=({new:'pending',review:'accepted',activated:'accepted'})[p.p_filter]??p.p_filter;
 data=apps.filter(a=>(!p.p_query||a.full_name.includes(p.p_query))&&(!p.p_filter||p.p_filter==='all'||a.status===p.p_filter)).map(a=>({id:a.id,name:a.full_name,email:a.email,phone:a.details.phone,subject:'الرياضيات',stages:'الابتدائية',state:a.status,registered:a.created_at,verified:true,roles:'teacher',profile:'complete'}));if(p.p_tab!=='applications')data=data.map(a=>({...a,state:'active',roles:p.p_tab}));
 const offset=Number(url.searchParams.get('offset')||0);
 if(p.p_tab==='student')data=Array.from({length:31},(_,i)=>({...data[i%8],id:crypto.randomUUID(),name:'طالب '+i}));
 if(p.p_tab==='archived')data=data.map(a=>({...a,state:'disabled'}));
 const total=data.length;
 data=data.slice(offset,offset+Number(url.searchParams.get('limit')||25));
 res.setHeader('content-range',offset+'-'+(offset+data.length-1)+'/'+total)}
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));
});
mock.listen(31291,'127.0.0.1');
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,db);
const next=(await import('next')).default,app=next({dev:false,hostname:'127.0.0.1',port:31290});
await app.prepare();const web=http.createServer(app.getRequestHandler());web.listen(31290,'127.0.0.1');
const browser=await chromium.launch({headless:true});
let code=1;
try{
const page=await browser.newPage();
await page.route('**/*',r=>r.request().url().startsWith(site)?r.continue():r.abort());
await page.context().addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:site}]);
const browserErrors=[];
page.on('pageerror',e=>{browserErrors.push(e.message);console.log(e.message.slice(0,100))});
page.on('response',r=>{if(r.request().method()==='POST')console.log('POST',r.status(),r.url())});
page.setDefaultTimeout(12000);
page.on('dialog',d=>d.accept());
if(onboarding){
 const fixture=await browser.newPage();
 await fixture.setContent('<h1>LiveSchool QA</h1><p>Test certificate</p><h2 style="break-before:page">Second page</h2>');
 pdf=await fixture.pdf();await fixture.close();
}
for(const width of [1440,320,375,390,768,1024,1920]){
 await page.setViewportSize({width,height:900});
 await page.goto(site+'/admin/people?tab=teacher&view=applications');
 await page.waitForTimeout(500);
 const open=page.getByRole('button',{name:'عرض التفاصيل'}).first();
 console.log(width);
 if(onboarding){
  if(width<1024)await page.goto(site+'/admin/people?tab=teacher&view=applications&filter=review');else{
  await page.getByRole('button',{name:'الطلبات الجديدة',exact:true}).click();
  await page.waitForURL('**filter=new**');
  await page.getByRole('button',{name:'قيد المراجعة',exact:true}).click();
  await page.waitForURL('**filter=review**');}
  if(!corrections&&[375,1440].includes(width))await page.screenshot({path:'docs/teacher-onboarding/table-after-'+width+'.png'});
 }else await page.screenshot({path:'test-results/people-after-'+width+'.png'});
 const region=page.getByRole('region',{name:'نتائج البحث'});
 const bounds=await region.boundingBox(),action=await open.locator('..').boundingBox();
 console.log('action position',action?.x,bounds?.x);
 assert.ok(action&&bounds&&Math.abs(action.x-bounds.x)<25);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await region.evaluate(e=>e.scrollLeft=-110);
 const position=await region.evaluate(e=>e.scrollLeft);
 await open.click();
 const modal=page.getByRole('dialog');
 await modal.waitFor();await page.waitForTimeout(350);
 await modal.getByRole('button',{name:'نسخ مرجع الطلب'}).waitFor();
 if(!onboarding)await page.screenshot({path:'docs/people-review/review-'+width+'.png'});
 const steps=modal.getByRole('navigation',{name:'خطوات المراجعة'}).getByRole('button');
 assert.equal(await steps.count(),5);
 if(corrections&&width===1440){
  await steps.nth(1).click();
  for(const key of ['experience','teaching']){
   const detail=modal.locator('#correction-'+appRef+'-'+key);
   await detail.locator('summary').first().click();
   await detail.getByRole('button',{name:'طلب تعديل',exact:true}).click();
   await detail.getByText('اكتب سبب التعديل أو الرفض.').waitFor();
   await detail.getByLabel('سبب طلب التعديل أو الرفض').fill(key==='experience'?'صحح السنوات':'وضّح طريقة التدريس');
   await detail.getByRole('button',{name:'طلب تعديل',exact:true}).click();
   await detail.getByText('تم الحفظ.').waitFor();
  }
 }
 if(onboarding){
  await steps.nth(2).click();
  if(corrections&&[375,1440].includes(width))await page.screenshot({path:'docs/teacher-stages/admin-after-'+width+'.png'});
  if(!corrections&&[375,1440].includes(width))await page.screenshot({path:'docs/teacher-onboarding/modal-after-'+width+'.png'});
  await modal.getByRole('button',{name:'معاينة الملف'}).first().click();
  const viewer=page.getByRole('dialog').last();
  await viewer.locator('canvas').waitFor();
  await viewer.getByRole('button',{name:'الصفحة التالية'}).click();
  await viewer.locator('canvas').waitFor();
  await viewer.getByRole('button',{name:'تدوير'}).click();
  await viewer.locator('canvas').waitFor();
  assert.ok(await viewer.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
  if(!corrections&&[375,1440].includes(width))await page.screenshot({path:'docs/teacher-onboarding/viewer-'+width+'.png'});
  await page.keyboard.press('Escape');
  await steps.nth(2).waitFor();
  if(width===1440){
   await steps.nth(1).click();
   const documentRow=modal.locator("#correction-"+appRef+"-cv");
   await documentRow.getByLabel(/تعليق يظهر للمتقدم/).first().fill('نسخة أوضح');
   await documentRow.getByRole('button',{name:'طلب تعديل',exact:true}).first().click();
   await documentRow.getByText('تم تسجيل القرار.').first().waitFor();
  }
 }
 await steps.last().click();
 assert.equal(await steps.last().getAttribute("aria-current"),"step");
 await steps.first().click();
 console.log('modal',await modal.evaluate(e=>[e.scrollWidth,e.clientWidth]));
 assert.ok(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await modal.getByRole('button',{name:'التالي'}).click();
 if(!onboarding&&width===1440){
   await modal.locator('textarea:visible').first().fill('QA');
   await modal.getByRole('button',{name:'حفظ المراجعة'}).click();
   await modal.getByText('تم تسجيل القرار.').waitFor();
   assert.equal(events.length,1);
 }
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
 assert.equal(await region.evaluate(e=>e.scrollLeft),position);
}
if(onboarding){
 applicant=true;
 state.files={cv:file};
 for(const width of [320,375,390,768,1024,1440,1920]){
  await page.setViewportSize({width,height:900});
  await page.goto(site+'/account/teacher');
  if(corrections){
   await page.getByRole('heading',{name:'البيانات والمستندات الناقصة'}).waitFor();
   const detail=page.locator('#correction-'+appRef+'-experience');
   await page.getByRole('button',{name:/صحح السنوات/}).click();
   assert.equal(await detail.locator('input[name=experience]').count(),1);
   assert.equal(await page.locator('[name=phone]').count(),0);
   assert.equal(await detail.locator('[name=bio]').count(),0);
   await page.getByRole('button',{name:/بطاقة الهوية.*استكمال التوثيق/}).click();
   assert.equal(await page.evaluate(()=>document.activeElement.name),'card');
  }
  await page.getByText('الاسم الرباعي الرسمي',{exact:true}).waitFor();
  if(corrections&&[375,1440].includes(width)){await page.locator('[name=card]').scrollIntoViewIfNeeded();await page.screenshot({path:'docs/teacher-stages/upload-after-'+width+'.png'})}
  await page.locator('input[name=official]').fill('مدرس اختبار بيانات اصطناعية');
  for(const name of ['card','degree'])await page.locator('input[name='+name+']').setInputFiles({name:name+'.pdf',mimeType:'application/pdf',buffer:pdf});
  await page.locator('[name=agree]').check();
  await page.getByText(/استكمال متطلبات التوثيق · 100%/).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(!corrections&&[375,1440].includes(width))await page.screenshot({path:'docs/teacher-onboarding/applicant-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:'معاينة الملف'}).first().click();
  await page.locator('canvas').waitFor();
  await page.keyboard.press('Escape');
  if(width===1440){
   const submit=page.getByRole('button',{name:'إرسال المستندات للمراجعة'});
   await page.route('**/account/teacher/documents',route=>route.abort('connectionreset'),{times:1});
   await submit.click();
   await page.getByText(/تعذّر تأكيد استلام/).waitFor();
   assert.equal(await page.locator('input[name=degree]').evaluate(e=>e.files.length),1);
   await page.locator('input[name=training]').setInputFiles({name:'bad.pdf',mimeType:'text/html',buffer:Buffer.from('test')});
   assert.equal(await page.locator('input[name=training]').evaluate(e=>e.validity.valid),false);
   await page.locator('input[name=training]').setInputFiles({name:'big.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(5242881)});
   assert.equal(await page.locator('input[name=training]').evaluate(e=>e.validity.valid),false);
   for(const ext of ['png','jpeg']){
    const image=await page.screenshot({type:ext});
    await page.locator('input[name=training]').setInputFiles({name:'image.'+ext,mimeType:'image/'+ext,buffer:image});
    await page.getByRole('button',{name:'معاينة الملف'}).last().click();
    await page.locator('canvas').waitFor();
    await page.keyboard.press('Escape');
   }
   await page.route('**/account/teacher/documents',route=>route.fulfill({json:{message:'تم الحفظ.'}}),{times:1});
   await submit.click();
   await page.getByText(/تم استلام مستنداتك/).waitFor();
  }
  console.log('applicant',width);
 }
 if(corrections){
  const detail=page.locator('#correction-'+appRef+'-experience');
  await detail.locator('[name=experience]').fill('6');
  await detail.getByRole('button',{name:'إعادة إرسال التعديل للمراجعة'}).click();
  await detail.getByText('القيمة المقترحة').waitFor();
  assert.deepEqual(scope.history[0].proposed,{experience:6});
  assert.equal(scope.values.experience,3);
  applicant=false;
  await page.goto(site+'/admin/people?tab=teacher&view=applications&filter=review#correction-'+appRef+'-experience');
  await page.getByRole('button',{name:'عرض التفاصيل'}).first().click();
  await detail.getByText('قبل التعديل').waitFor();
  for(const width of [375,1440]){
   await page.setViewportSize({width,height:900});
   await detail.getByText('القيمة المقترحة').scrollIntoViewIfNeeded();
   await page.screenshot({path:'docs/teacher-stages/compare-'+width+'.png'});
  }
  await detail.getByRole('button',{name:'اعتماد التعديل'}).click();
  await detail.getByText('تم الحفظ.').waitFor();
  assert.equal(scope.values.experience,6);
  state.files={card:file,degree:file};
  state.events=[{...file,id:3,item:'card',action:'submitted',date:now,name:'new.pdf'},{id:2,item:'card',action:'replace',reason:'New scan',date:now},{id:1,item:'card',action:'approved',date:now}];
  scope.values.official='محمد علي أحمد محمود';
  await page.goto(site+'/admin/people?tab=teacher&view=applications&filter=review');
  await page.getByRole('button',{name:'عرض التفاصيل'}).first().click();
  const card=page.locator('#correction-'+appRef+'-card');
  await card.getByText(/آخر نسخة معتمدة/).waitFor();
  for(const width of [375,1440]){
   await page.setViewportSize({width,height:900});
   await card.scrollIntoViewIfNeeded();
   await page.screenshot({path:'docs/teacher-stages/versions-'+width+'.png'});
  }
  for(const button of await card.getByRole('button',{name:'معاينة الملف'}).all()){
   await button.click();
   await page.getByRole('dialog').last().locator('canvas').waitFor();
   await page.keyboard.press('Escape');
  }
  await page.getByRole('button',{name:'اعتماد المرحلة بالكامل'}).click();
  await page.getByText('تم تسجيل القرار.').first().waitFor();
  assert.deepEqual(state.approved,[1]);
  await page.getByRole('navigation',{name:'خطوات المراجعة'}).getByRole('button').first().click();
  await page.getByRole('button',{name:'طلب تعديلات محددة'}).click();
  await page.locator('[name=target][value=phone]').check();
  await page.locator('[name=target][value=card]').check();
  await page.locator('[name=memo]').fill('يرجى تحديث البيانات');
  await page.getByRole('button',{name:'إرسال طلبات التعديل'}).click();
  await page.getByText('أُرسلت طلبات التعديل.').waitFor();
  state.files={cv:file};
  assert.equal(scope.history.filter(h=>h.target==='teaching').length,1);
  applicant=true;
  console.log('independent field and section corrections passed');
 }
 state.events=Array.from({length:35},(_,i)=>({item:'cv',id:35-i,action:'submitted',date:now,name:'history-'+i+'.pdf',ext:'pdf',size:500}));
 await page.goto(site+'/account/teacher');
 await page.getByText(/history-34/).waitFor();
 assert.equal(await page.getByRole('button',{name:'معاينة الملف'}).count(),36);
 console.log('full document history passed');
}else{
await page.getByRole('searchbox',{name:'البحث في الجدول'}).fill('سلمى');
await page.getByText('1 نتيجة',{exact:true}).waitFor();
await page.getByRole('button',{name:'مسح البحث'}).click();
await page.getByText('8 نتيجة',{exact:true}).waitFor();
await page.getByRole('button',{name:'المقبولة',exact:true}).click();
await page.getByText('3 نتيجة',{exact:true}).waitFor();
await page.getByRole('button',{name:'الاسم',exact:true}).click();
await page.waitForURL('**sort=name**');
await page.getByLabel('تحديد الصفحة للتصدير').check();
for(const format of ['CSV','Excel']){
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByText(format,{exact:true}).click()]);
 const text=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
 assert.ok(!text.includes('@')&&!text.includes('010000')&&!text.includes('سلمى')&&text.includes('يوسف'));
}
for(const tab of ['teacher','student','parent','admin','archived']){
 await page.goto(site+'/admin/people?tab='+tab);await page.waitForTimeout(400);
 await page.getByRole('button',{name:'عرض التفاصيل'}).first().click();
 await page.getByRole('dialog').getByText(tab==='archived'?'تفعيل':'تعطيل',{exact:true}).first().waitFor();
 if(tab==='teacher'){
   const account=page.getByRole('dialog');
   await account.getByRole('button',{name:'نسخ معرف الحساب'}).waitFor();
   for(const width of [1440,375,768,1024,1920]){
     await page.setViewportSize({width,height:900});
     await page.waitForTimeout(350);
     assert.ok(await account.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
     await page.screenshot({path:'docs/people-review/account-'+width+'.png'});
   }
   await account.getByRole('button',{name:'إغلاق',exact:true}).click();
   await account.waitFor({state:'hidden'});
 }else await page.keyboard.press('Escape');
 if(tab==='student'){
    await page.getByLabel('عدد الصفوف').selectOption('10');
    await page.waitForURL('**size=10**');
    await page.getByRole('button',{name:'التالي',exact:true}).click();
    await page.waitForURL('**page=2**');
    await page.getByText('طالب 10',{exact:true}).first().waitFor();
    assert.equal(await page.locator('tbody tr').count(),10);
    assert.equal(await page.locator('thead th').first().evaluate(e=>getComputedStyle(e).position),'sticky');
 }
 console.log('passed tab',tab);
}
await page.goto(site+'/admin/people?tab=teacher&view=reviews');
await page.getByRole('button',{name:'عرض التفاصيل'}).first().click();
await page.getByRole('dialog').getByText('اعتماد التعديل').waitFor();
console.log('review queue passed');
}
assert.deepEqual(browserErrors,[]);
code=0;
}catch(e){console.error(e.stack.slice(0,640))}finally{await browser.close();web.close();mock.close();await app.close()}
process.exit(code);
