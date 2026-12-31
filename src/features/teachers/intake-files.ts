import "server-only";
import {portalExtension} from "@/features/catalog/material-format";

export async function intakeFiles(form:FormData, names:string[]){
  const files:Record<string,{ext:string;body:string;name:string;size:number}>={};
  let total=0;
  for(const name of names){
    const file=form.get(name);
    if(!(file instanceof File)||!file.size)continue;
    total+=file.size;
    if(total>5*1024*1024)return null;
    const bytes=Buffer.from(await file.arrayBuffer());
    const filename=file.name.replace(/[\\/\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,"").slice(-150);
    const ext=portalExtension(file.type,bytes,false);
    if(!ext||name==="cv"&&ext!=="pdf"||name==="photo"&&ext==="pdf")return null;
    if(ext==="pdf"){
      if(!bytes.subarray(-1024).includes("%%EOF"))return null;
      files[name]={name:filename,size:file.size,ext,body:bytes.toString("base64")};
    }else{
      try{
        const sharp=(await import("sharp")).default;
        const clean=await sharp(bytes,{limitInputPixels:25000000}).rotate().resize({width:2000,height:2000,fit:"inside",withoutEnlargement:true}).jpeg().toBuffer();
        files[name]={name:filename,size:file.size,ext:"jpg",body:clean.toString("base64")};
      }catch{return null;}
    }
  }
  return Buffer.byteLength(JSON.stringify(files))<=7340032?files:null;
}
