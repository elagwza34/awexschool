"use client";

import { useState } from "react";

type Item = { kind: string; prompt: string; options: string[]; answer_key: string | number[] | null; points: number; scoring?: string };
const kinds = { single:"اختيار واحد", boolean:"صح أو خطأ", multiple:"اختيارات متعددة", short:"إجابة قصيرة", essay:"مقال" };
const blank = (): Item => ({ kind:"single", prompt:"", options:["",""], answer_key:[], points:1, scoring:"exact" });
const choice = (kind: string) => ["single","boolean","multiple"].includes(kind);

function normalize(value: unknown): Item {
  if (!value || typeof value !== "object") return blank();
  const item = value as Partial<Item>;
  return {
    ...blank(), ...item,
    options: Array.isArray(item.options) ? item.options : [],
    answer_key: item.answer_key ?? null,
  };
}

export function QuestionEditor({ initial, id }: { initial?: unknown[]; id: string }) {
  const [items, setItems] = useState<Item[]>(() => initial?.length ? initial.map(normalize) : [blank()]);
  const [keys, setKeys] = useState(() => items.map((_, index) => "initial-" + index));
  const patch = (index: number, update: Partial<Item>) => setItems((current) => current.map((item, n) => n===index ? {...item,...update} : item));
  return <div className="space-y-3 sm:col-span-2" id={id}>
    <input type="hidden" name="questions" value={JSON.stringify(items)} />
    {items.map((item,index) => <fieldset key={keys[index]} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
      <legend className="px-1 font-semibold">السؤال {index+1}</legend>
      <label className="grid gap-1">النوع<select className="field" value={item.kind} onChange={(event)=>{
        const kind=event.target.value;
        patch(index,{kind,options:kind==="boolean"?["صح","خطأ"]:choice(kind)?["",""]:[],
          answer_key:choice(kind)?[]:null,scoring:choice(kind)?"exact":"manual"});
      }}>{Object.entries(kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label className="grid gap-1">الدرجة<input className="field" type="number" min="0.01" step="0.01" required value={item.points}
        onChange={(event)=>patch(index,{points:Number(event.target.value)})} /></label>
      <label className="grid gap-1 sm:col-span-2">نص السؤال<textarea className="field" required value={item.prompt}
        onChange={(event)=>patch(index,{prompt:event.target.value})} /></label>
      {choice(item.kind) && <>
        <label className="grid gap-1">الخيارات، خيار في كل سطر<textarea className="field" value={item.options.join("\n")}
          readOnly={item.kind==="boolean"} required onChange={(event)=>patch(index,{options:event.target.value.split("\n")})} /></label>
        <label className="grid gap-1">أرقام الخيارات الصحيحة (من 1)<input className="field" dir="ltr" required
          defaultValue={Array.isArray(item.answer_key)?item.answer_key.map((n)=>n+1).join(","):""}
          key={item.kind} pattern={item.kind==="multiple"?"[0-9٠-٩]+([,،] *[0-9٠-٩]+)*":"[0-9٠-٩]+"}
          onChange={(event)=>patch(index,{answer_key:event.target.value.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).split(/[,،]/).filter(Boolean).map((n)=>Number(n)-1)})} /></label>
        {item.kind==="multiple" && <label className="grid gap-1">التصحيح<select className="field" value={item.scoring} onChange={(event)=>patch(index,{scoring:event.target.value})}><option value="exact">تطابق كامل</option><option value="partial">درجة جزئية</option></select></label>}
      </>}
      {item.kind==="short" && <label className="grid gap-1">التصحيح<select className="field" value={item.scoring}
        onChange={(event)=>patch(index,{scoring:event.target.value,answer_key:event.target.value==="exact"?"":null})}>
        <option value="manual">يدوي</option><option value="exact">تطابق نصي</option>
      </select></label>}
      {item.kind==="short" && item.scoring==="exact" && <label className="grid gap-1">الإجابة الصحيحة<input className="field" required
        value={typeof item.answer_key==="string"?item.answer_key:""} onChange={(event)=>patch(index,{answer_key:event.target.value})} /></label>}
      <button type="button" className="min-h-11 text-start text-primary underline" disabled={items.length===1} onClick={()=>{
        setItems((current)=>current.filter((_,n)=>n!==index));
        setKeys((current)=>current.filter((_,n)=>n!==index));
      }}>إزالة السؤال</button>
    </fieldset>)}
    <button type="button" className="min-h-11 text-primary underline" disabled={items.length>=200} onClick={()=>{
      setItems((current)=>[...current,blank()]);
      setKeys((current)=>[...current,crypto.randomUUID()]);
    }}>إضافة سؤال</button>
  </div>;
}
