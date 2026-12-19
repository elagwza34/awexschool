"use client";
import {useActionState,type ReactNode} from "react";
import {updateEvaluation} from "./evaluation-action";

export function EvaluationForm({task,id,label,children}:{task:string;id:string;label:string;children?:ReactNode}){
 const [state,submit,pending]=useActionState(updateEvaluation,"");
 return <form action={submit} className="grid min-w-0 gap-2 py-2">
 <input type="hidden" name="task" value={task}/><input type="hidden" name="id" value={id}/>
 {children}
 <button disabled={pending} className="min-h-11 underline">{pending?"جارٍ الحفظ…":label}</button>
 {state&&<p role="status">{state==="saved"?"تم الحفظ.":"تعذر الحفظ. راجع الصلاحية وحالة التقييم والبيانات."}</p>}
 </form>;
}
