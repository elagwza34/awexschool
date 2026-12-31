"use client";
import {canTeachGrade,type SubjectScope} from "@/features/structure/subject-catalog";
import {useEffect,useRef,useState} from "react";
import {locations,citiesFor} from "./teaching-locations";
import {week,extraFields,teacherDates} from "./intake-values";
import {DocumentField} from "./document-field";
import {teacherDraft} from "./intake-draft";

type Option = {id:string;name:string};
export type TeachingOptions = {subjects: (Option & SubjectScope)[]; stages: Option[]; grades: (Option & {stage_id:string})[]};

export function ApplicationFields({subjects,grades,stages,en=false,wide=false}:TeachingOptions & {en?:boolean;wide?:boolean}) {
  const [subjectId,setSubjectId]=useState("");
  const chosen=subjects.find(x=>x.id===subjectId);
  const stageNames = new Map(stages.map(stage => [stage.id, stage.name]));
  for (const grade of grades) {
    if (!stageNames.has(grade.stage_id)) stageNames.set(grade.stage_id, grade.stage_id);
  }
  const [country,setCountry]=useState("");
  const [region,setRegion]=useState("");
  const [city,setCity]=useState("");
  const {year,earliest,latest}=teacherDates();
  const regions=Object.hasOwn(locations,country)?Object.keys(locations[country]):[];
  const cities=citiesFor(country,region);
  const [notice,setNotice]=useState("");
  const progress=useRef<HTMLDivElement>(null);
  const [completion,setCompletion]=useState(0);
  useEffect(()=>{
    const form=progress.current?.closest("form");
    if(!form)return;
    const measure=()=>{
      const fields=Array.from(form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>("input[required],textarea[required],select[required]"));
      const valid=fields.filter(f=>!f.disabled&&f.validity.valid&&!!f.value.trim()&&
        (f.type!=="checkbox"||(f as HTMLInputElement).checked)&&
        (!("minLength" in f)||f.value.trim().length>=f.minLength)).length;
      const grades=form.querySelectorAll("input[name=grades]:checked").length;
      setCompletion(Math.round(100*(valid+Number(grades>0&&grades<=20))/(fields.length+1)));
    };
    const schedule=()=>requestAnimationFrame(measure);
    measure();
    form.addEventListener("input",schedule);
    form.addEventListener("change",schedule);
    return ()=>{form.removeEventListener("input",schedule);form.removeEventListener("change",schedule)};
  },[]);
  const [busy,setBusy]=useState(false);
  async function draft(form:HTMLFormElement,save:boolean){
    setBusy(true);
    const data=new FormData(form);
    data.delete("photo");data.delete("cv");
    const values=await teacherDraft(save?data:undefined).catch(()=>null);
    setBusy(false);
    if(!values){setNotice(en?"Draft unavailable":"تعذر الوصول للمسودة");return;}
    if(!save){
      const savedCountry=values.country?.[0]??"";
      const savedRegion=values.governorate?.[0]??"";
      const savedCity=values.city?.[0]??"";
      setSubjectId(values.subject?.[0]??"");
      setCountry(savedCountry);
      setRegion(savedRegion);
      setCity(savedCity==="other"||citiesFor(savedCountry,savedRegion).includes(savedCity)?savedCity:"");
      requestAnimationFrame(()=>{
        for(const el of Array.from(form.elements)){
          if(!(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement)||el.type==="hidden"||el.type==="file"||!el.name)continue;
          if(["country","governorate","city"].includes(el.name))continue;
          const saved=values[el.name]??values[el.name==="name"?"fullName":el.name==="fullName"?"name":el.name];
          if(el instanceof HTMLInputElement&&el.type==="checkbox")el.checked=!!saved?.includes(el.value);
          else if(saved){
            Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value")?.set?.call(el,saved[0]);
            el.dispatchEvent(new Event("input",{bubbles:true}));
          }
        }
      });
    }
    if(!save)requestAnimationFrame(()=>form.dispatchEvent(new Event("input")));
    setNotice(save?(en?"Draft saved without attachments":"اتحفظت المسودة بدون المرفقات"):(en?"Draft restored":"تم استرجاع المسودة"));
  }
  const gradeChoices=<fieldset className="col-span-full min-w-0 space-y-2">
            <legend className="mb-2 text-sm font-semibold">{en?"Grades you teach (choose at least one)":"الصفوف اللي بتدرّسها (اختر صف واحد على الأقل)"}</legend>
            {Array.from(stageNames, ([id, name]) => {
              const options = grades.filter(grade => grade.stage_id === id && (!chosen || canTeachGrade(chosen,grade.id)));
              if (!options.length) return null;
              return (
                <div key={id} role="group" aria-labelledby={"stage-"+id}
                  className={"grid items-center gap-2 rounded-xl bg-muted/50 p-2"+(wide?" lg:grid-cols-[9rem_1fr]":"")}>
                  <h2 id={"stage-"+id} className="px-1 text-sm font-bold text-primary">{name}</h2>
                  <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,10.5rem),1fr))] gap-2">
                    {options.map(item => (
                      <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-background px-2 text-sm hover:border-primary has-checked:border-primary has-checked:bg-emerald-50">
                        <input type="checkbox" name="grades" value={item.id} className="size-4 shrink-0 accent-primary" />
                        {item.name}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </fieldset>;
  const title=(ar:string,english:string)=><h2 className="col-span-full border-t pt-4 text-lg font-bold text-primary">{en?english:ar}</h2>;
  return <>
        <div ref={progress} className="col-span-full grid gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-950">
          <span>{en?"Required fields":"استكمال حقول الطلب المطلوبة"} · {completion}%</span>
          <progress className="h-2 w-full accent-emerald-700" aria-label={en?"Required fields":"استكمال الحقول"} max={100} value={completion}/>
          <p className="font-normal">{en?"Save a draft below to resume later.":"يمكن حفظ مسودة أسفل النموذج. تظل المستندات والتفعيل مرحلتين منفصلتين بعد القبول المبدئي."}</p>
        </div>
        <fieldset className={wide?"contents":"grid gap-4 sm:grid-cols-2"}>
          <legend className={wide?"sr-only":"mb-3 font-bold"}>{en?"Qualifications and experience":"المؤهل والخبرة"}</legend>
          <label className="grid gap-2 text-sm font-semibold">{en?"Date of birth":"تاريخ الميلاد"}
            <input className="field min-w-0" type="date" name="birth" min={earliest} max={latest} required/>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"Country":"الدولة"}
            <select name="country" className="field" value={country} required onChange={e=>{setCountry(e.target.value);setRegion("");setCity("");}}>
              <option value="" disabled>{en?"Select country":"اختر الدولة"}</option>
              {Object.keys(locations).map(value=><option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"Governorate / region":"المحافظة أو المنطقة"}
            <select name="governorate" className="field" disabled={!country} required value={region} onChange={e=>{setRegion(e.target.value);setCity("");}}>
              <option value="" disabled>{en?"Select region":"اختر المحافظة أو المنطقة"}</option>
              {regions.map(value=><option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"City":"المدينة أو المركز"}
            <select name="city" className="field" disabled={!cities.length} required value={city} onChange={e=>setCity(e.target.value)}>
              <option value="" disabled>{en?"Select city":"اختر المدينة"}</option>
              {cities.map(value=><option key={value}>{value}</option>)}
              <option value="other">{en?"Other city":"مدينة أخرى"}</option>
            </select>
          </label>
          {city==="other"&&<label className="grid gap-2 text-sm font-semibold">{en?"City name":"اسم المدينة"}<input className="field" name="otherCity" required minLength={2} maxLength={80}/></label>}
          <label className="grid gap-2 text-sm font-semibold">{en?"Gender":"النوع"}
            <select className="field" name="gender"><option value="">—</option><option value="ذكر">{en?"Male":"ذكر"}</option><option value="أنثى">{en?"Female":"أنثى"}</option></select>
          </label>
          {title("التعليم والخبرة","Education and experience")}
          {(["university","college","department","graduation"] as const).map(key=><label key={key} className="grid gap-2 text-sm font-semibold">{en?({university:"University",college:"Faculty",department:"Department",graduation:"Graduation year"})[key]:extraFields[key]}
            {key==="graduation"?<select name="graduation" className="field" defaultValue="">
              <option value="">{en?"Select year":"اختر سنة التخرج"}</option>
              {Array.from({length:year-Number(earliest.slice(0,4))+1},(_,i)=><option key={year-i}>{year-i}</option>)}
            </select>:<input className="field" name={key} maxLength={120}/>}
          </label>)}
          <label className="grid gap-2 text-sm font-semibold">{en?"Qualification":"المؤهل"}
            <input name="qualification" className="field" required minLength={2} maxLength={160}/>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"Years of experience":"سنوات الخبرة"}
            <input name="experience" className="field" type="number" min={0} max={70} step={1} required />
          </label>
        </fieldset>
        <fieldset className={wide?"contents":"grid gap-4 border-t pt-4"}>
          <legend className={wide?"sr-only":"pe-3 font-bold"}>{en?"Subject and grades":"التخصص والصفوف"}</legend>
          {title("المادة والصفوف المطلوبة للمراجعة","Subject and grades for review")}
          {(["language","format"] as const).map(key=><label key={key} className="grid gap-2 text-sm font-semibold">{en?(key==="language"?"Teaching language":"Class format"):extraFields[key]}
            <select className="field" name={key}><option value="">—</option>
            {(key==="language"?["عربي","لغات","كلاهما"]:["فردي","جماعي","كلاهما"]).map((v,i)=><option value={v} key={v}>{en?(key==="language"?["Arabic","Languages","Both"]:["Individual","Group","Both"])[i]:v}</option>)}</select>
          </label>)}
          <label className="grid gap-2 text-sm font-semibold">{en?"Subject":"المادة"}
            <select name="subject" onChange={e=>setSubjectId(e.target.value)} className="field" defaultValue="" required>
              <option value="" disabled>{en?"Choose a subject":"اختر المادة"}</option>
              {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {gradeChoices}
        </fieldset>
        {title("التوفر الأسبوعي بتوقيت القاهرة","Weekly availability · Cairo time")}
        {week.map((day,i)=><div key={day} className="grid grid-cols-2 gap-2 rounded-lg border p-2 text-sm">
          <strong className="col-span-full">{en?["Saturday","Sunday","Monday","Tuesday","Wednesday","Thursday","Friday"][i]:day}</strong>
          <label>{en?"From":"من"}<input className="field min-w-0" type="time" name={"start"+i}/></label>
          <label>{en?"To":"إلى"}<input className="field min-w-0" type="time" name={"end"+i}/></label>
        </div>)}
        {title("نبذة ومرفقات التقديم","Introduction and attachments")}
        <label className="grid gap-2 text-sm font-semibold">{en?"About you":"نبذة عنك"}
          <textarea name="bio" className="field min-h-24 py-2" minLength={20} maxLength={1500} required />
        </label>
        <label className="grid gap-2 text-sm font-semibold">{en?"Teaching approach":"طريقة الشرح"}
          <textarea name="approach" className="field min-h-24 py-2" minLength={10} maxLength={1000} required />
        </label>
        <label className={"grid content-start gap-2 text-sm font-semibold"+(wide?" sm:col-span-2 lg:col-span-1":"")}>{en?"Teaching video URL (optional)":"رابط فيديو شرح (اختياري)"}
          <input name="video" className="field" type="url" dir="ltr" maxLength={2048} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">{en?"Previous work":"الخبرات وأماكن العمل السابقة"}<textarea className="field min-h-24" maxLength={1000} name="employment"/></label>
        <DocumentField name="cv" label={en?"CV":"السيرة الذاتية"} en={en}/>
        <p className="col-span-full text-sm">{en?"5 MB total. Attach files again after restoring a draft.":"إجمالي الملفات حتى ٥ ميجابايت. أعد إرفاقها بعد استرجاع المسودة. لا ترفع مستندات الهوية أو بيانات الصرف هنا."}</p>
        <div className="col-span-full flex flex-wrap items-center gap-4 text-primary">
          {[true,false].map(save=><button key={String(save)} type="button" className="min-h-11 underline" disabled={busy} onClick={e=>void draft(e.currentTarget.form!,save)}>{save?(en?"Save draft":"حفظ مسودة"):(en?"Restore draft":"استرجاع المسودة")}</button>)}
          <span role="status">{notice}</span>
        </div>
  </>;
}
