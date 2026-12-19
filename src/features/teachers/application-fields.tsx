type Option = {id:string;name:string};
export type TeachingOptions = {subjects: Option[]; grades: Option[]};

export function ApplicationFields({subjects,grades,en=false,wide=false}:TeachingOptions & {en?:boolean;wide?:boolean}) {
  return <>
        <fieldset className={wide?"contents":"grid gap-4 sm:grid-cols-2"}>
          <legend className={wide?"sr-only":"mb-3 font-bold"}>{en?"Qualifications and experience":"المؤهل والخبرة"}</legend>
          <label className="grid gap-2 text-sm font-semibold">{en?"Governorate":"المحافظة"}
            <input name="governorate" className="field" required autoComplete="address-level1" minLength={2} maxLength={80}/>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"Qualification":"المؤهل"}
            <input name="qualification" className="field" required minLength={2} maxLength={160}/>
          </label>
          <label className="grid gap-2 text-sm font-semibold">{en?"Years of experience":"سنوات الخبرة"}
            <input name="experience" className="field" type="number" min={0} max={70} step={1} required />
          </label>
        </fieldset>
        <fieldset className={wide?"contents":"grid gap-4 border-t pt-4"}>
          <legend className={wide?"sr-only":"pe-3 font-bold"}>{en?"Subject and grades":"التخصص والصفوف"}</legend>
          <label className="grid gap-2 text-sm font-semibold">{en?"Subject":"المادة"}
            <select name="subject" className="field" defaultValue="" required>
              <option value="" disabled>{en?"Choose a subject":"اختر المادة"}</option>
              {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <fieldset className={wide?"col-span-full grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2":"grid grid-cols-1 gap-2 sm:grid-cols-2"}>
            <legend className="mb-2 text-sm font-semibold">{en?"Grades you teach (choose at least one)":"الصفوف اللي بتدرّسها (اختر صف واحد على الأقل)"}</legend>
            {grades.map((item) => <label key={item.id} className={"flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm"+(wide?" cursor-pointer hover:bg-accent has-checked:border-primary has-checked:bg-emerald-50":"")}>
              <input type="checkbox" name="grades" value={item.id} className="size-4 shrink-0 accent-primary" />{item.name}
            </label>)}
          </fieldset>
        </fieldset>
        <label className="grid gap-2 text-sm font-semibold">{en?"About you":"نبذة عنك"}
          <textarea name="bio" className="field min-h-24 py-2" minLength={20} maxLength={1500} required />
        </label>
        <label className="grid gap-2 text-sm font-semibold">{en?"Teaching approach":"طريقة الشرح"}
          <textarea name="approach" className="field min-h-24 py-2" minLength={10} maxLength={1000} required />
        </label>
        <label className={"grid content-start gap-2 text-sm font-semibold"+(wide?" sm:col-span-2 lg:col-span-1":"")}>{en?"Teaching video URL (optional)":"رابط فيديو شرح (اختياري)"}
          <input name="video" className="field" type="url" dir="ltr" maxLength={2048} />
        </label>
  </>;
}
