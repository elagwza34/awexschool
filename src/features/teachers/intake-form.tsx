"use client";
import {useActionState,type ReactNode} from "react";
import {recordIntake} from "./intake-review";

export function IntakeForm({kind,id,children,label}:{kind:string;id:string;children:ReactNode;label:string}){
  const [message,submit,busy]=useActionState(recordIntake,"");
  return <form action={submit} className="grid min-w-0 gap-3" onReset={e=>e.preventDefault()}>
    <input type="hidden" name="reference" value={id}/><input type="hidden" name="kind" value={kind}/>
    {children}
    <button disabled={busy} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">{busy?"جارٍ الحفظ…":label}</button>
    <p role="status">{message}</p>
  </form>;
}
