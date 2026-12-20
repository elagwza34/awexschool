"use client";

type Props = {title:string; columns:string[]; rows:string[][]};

function xml(text:string) {
  return Array.from(text).filter(c=>c>=" "||"\n\r\t".includes(c)).join("")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

export function StatementExport({title,columns,rows}:Props) {
  if(!rows.length)return null;
  function download() {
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
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }
  function print() {
    const tab=window.open("","_blank");
    if(!tab)return;
    tab.opener=null;
    const doc=tab.document;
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
    <button type="button" className="min-h-11 underline" onClick={print}>طباعة أو حفظ PDF</button>
    <button type="button" className="min-h-11 underline" onClick={download}>تنزيل Excel ‏(XML)</button>
  </div>;
}
