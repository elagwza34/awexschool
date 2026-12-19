export const materialTypes = {"image/png":"png","image/jpeg":"jpg","application/pdf":"pdf","video/mp4":"mp4"} as const;
export function materialExtension(type:string,bytes:Uint8Array) {
  const prefix=(...values:number[])=>values.every((v,i)=>bytes[i]===v);
  if(bytes.length<16) return null;
  if(type==="image/png"&&prefix(137,80,78,71,13,10,26,10)) return "png";
  if(type==="image/jpeg"&&prefix(255,216,255)) return "jpg";
  if(type==="application/pdf"&&prefix(37,80,68,70,45)) return "pdf";
  if(type==="video/mp4"&&String.fromCharCode(...bytes.slice(4,8))==="ftyp"&&
    /^(isom|iso2|mp41|mp42|avc1|M4V )$/.test(String.fromCharCode(...bytes.slice(8,12)))) return "mp4";
  return null;
}
export const materialKey=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|pdf|mp4)$/;


export function portalExtension(type:string,bytes:Uint8Array,voice:boolean) {
  if(voice&&bytes.length>=32){
    const head=new TextDecoder().decode(bytes);
    if(type==="audio/ogg"&&head.startsWith("OggS")&&head.includes("OpusHead")) return "ogg";
    if(type==="audio/webm"&&[26,69,223,163].every((v,i)=>bytes[i]===v)&&head.includes("webm")&&head.includes("A_OPUS")) return "webm";
  }
  return type==="video/mp4"?null:materialExtension(type,bytes);
}
