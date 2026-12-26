// Export only the explicitly selected display values. No IDs, contacts, notes or documents.
export function directoryExport(rows:string[][],excel:boolean){
  const clean=(value:string)=>value.replace(/[\u0000-\u001f]/g," ").replace(/^(?=\s*[=+@-])/,"'");
  if(!excel)return "\uFEFF"+rows.map(row=>row.map(v=>'"'+clean(v).replaceAll('"','""')+'"').join(",")).join("\r\n");
  const xml=(s:string)=>clean(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>'+
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="LiveSchool"><Table>'+
    rows.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="String">'+xml(v)+'</Data></Cell>').join("")+'</Row>').join("")+
    '</Table></Worksheet></Workbook>';
}
