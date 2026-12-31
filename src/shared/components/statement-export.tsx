"use client";

import { useState } from "react";

export type ExportCheck = false | (()=>Promise<boolean>);
type Props = {check?:ExportCheck;title:string; columns:string[]; rows:string[][]};

function xml(text:string) {
  return Array.from(text).filter(c=>c>=" "||"\n\r\t".includes(c)).join("")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

export function StatementExport({title,columns,rows,check}:Props) {
  const [error,setError]=useState("");
  if(!rows.length||check===false)return null;
  async function allowed(){
    let ok=false;
    try {ok=typeof check==="function" && await check();} catch {ok=false;}
    setError(ok?"":"تعذّر تأكيد صلاحية التصدير. حدّث الصفحة.");
    return ok;
  }
  async function download() {
    setError("");
    if(check && !await allowed())return;
    const sheet=[columns,...rows].map(row=>"<Row>"+row.map(value=>
      '<Cell><Data ss:Type="String">'+xml(value)+'</Data></Cell>').join("")+"</Row>").join("");
    const data='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>'+
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'+
      '<Worksheet ss:Name="Report" ss:RightToLeft="1"><Table>'+sheet+'</Table></Worksheet></Workbook>';
    const href=URL.createObjectURL(new Blob([data],{type:"application/xml;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=href;
    link.download=title+".xml";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(href),0);
  }
  async function print() {
    setError("");
    const retry="تعذّر فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.";
    const tab=window.open("","_blank");
    if(!tab){setError(retry);return;}
    tab.opener=null;
    if(check && !await allowed()){tab.close();return;}
    let doc: Document;
    try {
      if(tab.closed||tab.location.href!=="about:blank"){setError(retry);return;}
      doc=tab.document;
    } catch {
      setError(retry);
      return;
    }
    doc.documentElement.dir="rtl";
    doc.documentElement.lang="ar";
    doc.title=title;
    const heading=doc.createElement("h1");
    heading.textContent=title;
    const table=doc.createElement("table");
    table.style.cssText="width:100%;border-collapse:collapse;font:16px Arial";
    for(const values of [columns,...rows]){
      const row=table.insertRow();
      for(const value of values){
        const cell=row.insertCell();
        cell.textContent=value;
        cell.style.cssText="border:1px solid #777;padding:8px;overflow-wrap:anywhere";
      }
    }
    doc.body.replaceChildren(heading,table);
    tab.print();
  }
  return <div className="flex flex-wrap gap-3 print:hidden">
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="min-h-11 underline" onClick={print}>طباعة أو حفظ PDF</button>
    <button type="button" className="min-h-11 underline" onClick={download}>تنزيل Excel ‏(XML)</button>
  </div>;
}
