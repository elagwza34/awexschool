import {StudentVideo} from "./student-video";
import { materialKey } from "./material-format";

export function LessonMaterial({asset,exercise,resume}:{resume?:{course:string;lesson:string};asset?:string;exercise?:string}) {
  const url=asset&&materialKey.test(asset)?"/api/lesson-material?key="+encodeURIComponent(asset):null;
  return <>
    {url&&(asset?.endsWith(".mp4")?resume?<StudentVideo {...resume} asset={asset} url={url}/>:<video className="w-full max-w-3xl" src={url} controls preload="none" aria-label="فيديو الدرس"/>:
      <a className="inline-flex min-h-11 items-center underline" target="_blank" rel="noreferrer" href={url}>{asset?.endsWith(".pdf")?"تنزيل ملف الدرس":"عرض صورة الدرس"}</a>)}
    {exercise&&<aside className="my-2 whitespace-pre-line rounded-lg bg-secondary p-3"><strong>تدريب</strong><p>{exercise}</p></aside>}
  </>;
}

export function LessonBody({body}:{body:string}){
  return <div className="space-y-2 leading-7">{body.split("\n").map((line,i)=>{
    if(line.startsWith("## ")) return <h3 key={i} className="font-bold">{line.slice(3)}</h3>;
    return <p key={i} className="whitespace-pre-wrap">{line.split(/(\*\*[^*]+\*\*)/g).map((part,j)=>j%2?<strong key={j}>{part.slice(2,-2)}</strong>:part)}</p>;
  })}</div>;
}
