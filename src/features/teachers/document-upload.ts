// POST only to existing same-origin endpoints. A login redirect is never a successful upload.
export function sendDocuments(path:"/api/portal-file"|"/account/teacher/documents"|"/account/teacher/documents?replace=1",form:FormData,onProgress:(percent:number)=>void){
 return new Promise<Response|null>(resolve=>{
  const request=new XMLHttpRequest();
  request.open("POST",path);
  request.timeout=120000;
  onProgress(0);
  request.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.floor(e.loaded/e.total*100))};
  request.onerror=request.ontimeout=request.onabort=()=>resolve(null);
  request.onload=()=>{
   if(request.responseURL!==new URL(path,location.origin).href||request.status<200)return resolve(null);
   resolve(new Response(request.responseText||null,{status:request.status}));
  };
  request.send(form);
 });
}
