"use client";

import {useState} from "react";
import {scheduleIcs,type CalendarSlot} from "./schedule-ics";

export function CalendarDownload({events,verifyAction}:{events:CalendarSlot[];verifyAction:()=>Promise<boolean>}){
  const [error,setError]=useState(false);
  async function download(){
    setError(false);
    try{
      if(!await verifyAction())throw Error();
      const url=URL.createObjectURL(new Blob([scheduleIcs(events)],{type:"text/calendar;charset=utf-8"}));
      const a=document.createElement("a");
      a.href=url;
      a.download="awex-schedule.ics";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch{setError(true);}
  }
  return <div>
    <button className="min-h-11 underline" onClick={download} type="button">تنزيل تقويم الأسبوع (ICS) دون روابط الدخول</button>
    {error&&<p role="alert">تعذّر التحقق من صلاحية تنزيل الجدول. حدّث الصفحة.</p>}
  </div>;
}
