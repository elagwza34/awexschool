"use client";
import {type ReactNode} from "react";
import {useFormStatus} from "react-dom";

function Fields({children}:{children:ReactNode}){
 const {pending}=useFormStatus();
 return <fieldset className="grid min-w-0 gap-2" disabled={pending}>{children}</fieldset>;
}

export function ProfileDecisionForm({action,children}:{action:(form:FormData)=>Promise<void>;children:ReactNode}){

 return <form className="grid gap-2 break-words" action={action} onSubmit={event=>{
  const button=(event.nativeEvent as SubmitEvent).submitter;
  const reject=button instanceof HTMLButtonElement&&button.value==="reject";
  const reason=event.currentTarget.elements.namedItem("reason");
  if(reject&&reason instanceof HTMLInputElement&&!reason.value.trim()){
    reason.setCustomValidity("اكتب سبب إعادة الطلب للتعديل.");
    reason.reportValidity();event.preventDefault();return;
  }
  if(!confirm(reject?"إعادة الطلب للتعديل؟":"اعتماد تعديل الملف؟"))event.preventDefault();

 }} onInput={event=>{if(event.target instanceof HTMLInputElement)event.target.setCustomValidity("")}}>
  <Fields>{children}</Fields>
 </form>
}
