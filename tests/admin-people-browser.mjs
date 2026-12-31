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
const mock=http.createServer(async(req,res)=>{
 let data=[],url=new URL(req.url,db),key=url.pathname.split('/').pop();
 if(key==='user')data=user;
 if(key==='profiles')data=[{user_id:actor,status:'active',display_name:'إدارة المدرسة'}];
 if(key==='account_roles')data=[{role_code:'admin'}];
 if(key==='subjects')data=[{name:'الرياضيات',id:'math',active:true,grade_subjects:[]}];
 if(key==='grades')data=[{name:'الصف الأول',id:'one',stage_id:'primary'}];
 if(key==='stages')data=[{id:'primary',name:'الابتدائية'}];
 const names=['سلمى أحمد محمود','يوسف خالد علي','مريم عادل حسن','محمد علي عمر','هدى سامح خليل','ياسين أحمد شريف','آية محمد خالد','محمود محمد علي'];
 const apps=names.map((name,i)=>({id:reference.slice(0,-1)+i,full_name:name,email:'teacher'+i+'@example.invalid',subject_id:'math',details:{phone:'0100000000'+i,grades:['one'],experience:3,qualification:'بكالوريوس التربية',verified_applicant:actor,bio:'تدريس الرياضيات للمرحلة الابتدائية'},created_at:now,status:['pending','accepted','rejected'][i%3]}));
 if(key==='teacher_applications')data=apps;
 if(key==='teacher_profile_changes')data=apps.map(a=>({...a,teacher_id:actor,qualification:'مؤهل',bio:'مدرس'}));
 if(key==='teacher_intake_records')data=apps.map(a=>({kind:'application',reference:a.id,created_at:now,details:{country:'مصر',city:'القاهرة',university:'جامعة القاهرة'}}));
 if(key==='save_teacher_review'){
   let raw='';for await(const part of req)raw+=part;
   const p=JSON.parse(raw);
   events.unshift({application:p.p_application,decision:p.p_decision,step:p.p_step,recorded_at:now,event_id:events.length+1,note:p.p_note,reviewer:actor,reviewer_name:'مدير تجريبي'});
   data=events.length;
 }
 if(key==='admin_review_history')data=events;
 if(key==='admin_people_rows'){
 let raw='';for await(const part of req)raw+=part;
 const p=JSON.parse(raw);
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
page.on('pageerror',e=>console.log(e.message.slice(0,100)));
page.on('response',r=>{if(r.request().method()==='POST')console.log('POST',r.status(),r.url())});
page.setDefaultTimeout(12000);
page.on('dialog',d=>d.accept());
for(const width of [1440,320,375,390,768,1024,1920]){
 await page.setViewportSize({width,height:900});
 await page.goto(site+'/admin/people?tab=teacher&view=applications');
 await page.waitForTimeout(500);
 const open=page.getByRole('button',{name:'عرض التفاصيل'}).first();
 console.log(width);
 await page.screenshot({path:'test-results/people-after-'+width+'.png'});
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
 await page.screenshot({path:'docs/people-review/review-'+width+'.png'});
 const steps=modal.getByRole('navigation',{name:'خطوات المراجعة'}).getByRole('button');
 assert.equal(await steps.count(),5);
 await steps.last().click();
 assert.equal(await steps.last().getAttribute("aria-current"),"step");
 await steps.first().click();
 console.log('modal',await modal.evaluate(e=>[e.scrollWidth,e.clientWidth]));
 assert.ok(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 await modal.getByRole('button',{name:'التالي'}).click();
 if(width===1440){
   await modal.locator('textarea:visible').first().fill('QA');
   await modal.getByRole('button',{name:'حفظ المراجعة'}).click();
   await modal.getByText('تم تسجيل القرار.').waitFor();
   assert.equal(events.length,1);
 }
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
 assert.equal(await region.evaluate(e=>e.scrollLeft),position);
}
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
code=0;
}catch(e){console.error(e.stack.slice(0,640))}finally{await browser.close();web.close();mock.close();await app.close()}
process.exit(code);
