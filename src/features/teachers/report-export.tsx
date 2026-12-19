"use client";

import { useState } from "react";
import {changeLabel,evaluationStatus,type Comparison} from "@/features/remedial-classes/evaluation";
import { createClient } from "@/lib/supabase/browser";
import { attendanceRate,money,type Marks,type Earning } from "./workspace";

type Props={title:string;group?:string;room?:string;start?:string;until?:string;evaluation?:{view:string;student?:string}};
export function ReportExport({title,group,room,start,until,evaluation}:Props){
  const [error,setError]=useState("");
  async function load(format:string){
    setError("");
    if(evaluation){
      const response=await createClient().rpc("remedial_evaluations",{p_view:evaluation.view,p_student:evaluation.student??null});
      const rows:Comparison[]=Array.isArray(response.data)?response.data.filter((r:Comparison)=>r.student):[];
      if(!rows.length||response.error){setError("لا توجد نتائج متاحة للتصدير.");return null;}
      return [["الفصل","الطالب","القبلي","البعدي","المقارنة"],...rows.map(r=>[
        r.title,r.name??"",evaluationStatus(r.initial),evaluationStatus(r.final),changeLabel(r)
      ])];
    }
    const result=await createClient().rpc("teacher_export",{p_format:format,p_group:group??null,p_class:room??null,p_start:start??null,p_until:until??null});
    if(!Array.isArray(result.data)||!result.data.length){
      setError("تعذر إنشاء التقرير. راجع صلاحية الوصول والبيانات.");
      return null;
    }
    return group||room?[
      ["الطالب","الحضور","متأخر","غائب","الواجبات المسلمة","النتائج"],
      ...result.data.map((r:Marks&{name:string;submitted:number;due:number;grades:{title:string;score:number;maximum:number}[]|null})=>[
        r.name,attendanceRate(r),String(r.late),String(r.absent),group?r.submitted+"/"+r.due:"—",
        r.grades?.map(g=>g.title+" "+g.score+"/"+g.maximum).join("، ")||"—"
      ])
    ]:[
        ["المقرر","الحصة","الأجر","الحالة"],...result.data.map((e:Earning)=>[e.course,e.session??"قيد تاريخي",money(BigInt(e.amount)),
          e.paid?"مصروف":e.reserved?"محجوز":e.approved?"معتمد":"قيد المراجعة"])
      ];
  }
  async function spreadsheet(){
    const rows=await load("excel");
    if(!rows) return;
    const escape=(s:string)=>s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const content=rows.map(row=>"<Row>"+row.map(v=>'<Cell><Data ss:Type="String">'+escape(v)+'</Data></Cell>').join("")+"</Row>").join("");
    const schema="urn:schemas-microsoft-com:office:spreadsheet";
    const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="'+schema+'" xmlns:ss="'+schema+'"><Worksheet ss:Name="Report"><Table>'+content+'</Table></Worksheet></Workbook>';
    const url=URL.createObjectURL(new Blob([xml],{type:"application/vnd.ms-excel"}));
    const link=document.createElement("a");
    link.href=url;
    link.download=title+".xml";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function print(){
    const popup=window.open("","_blank");
    if(!popup){setError("اسمح بفتح نافذة الطباعة.");return;}
    popup.opener=null;
    const rows=await load("print");
    if(!rows){popup.close();return;}
    if(popup.closed||popup.location.href!=="about:blank") return;
    const doc=popup.document;
    doc.title=title;
    doc.documentElement.dir="rtl";
    doc.documentElement.lang="ar";
    doc.body.appendChild(doc.createElement("h1")).textContent=title;
    const table=doc.body.appendChild(doc.createElement("table"));
    for(const row of rows){
      const tr=table.insertRow();
      for(const text of row){
        const cell=tr.insertCell();
        cell.style.padding="8px";
        cell.style.borderBottom="1px solid #ccc";
        cell.textContent=text;
      }
    }
    popup.print();
  }
  return <div className="flex flex-wrap gap-4 print:hidden">
    <button className="min-h-11 underline" onClick={print}>طباعة أو حفظ PDF</button>
    <button className="min-h-11 underline" onClick={spreadsheet}>تصدير Excel XML</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
