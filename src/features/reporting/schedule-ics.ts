export type CalendarSlot={id:string;start:string;end:string;cancelled:boolean};

function stamp(value:Date){
  return value.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
}

export function scheduleIcs(slots:CalendarSlot[],now=new Date()){
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//AWEX School//Family Schedule//AR","CALSCALE:GREGORIAN"];
  for(const {id,start,end,cancelled} of slots){
    const from=new Date(start),until=new Date(end);
    if(!/^[a-f0-9-]{36}$/i.test(id)||!(until>from))throw Error("invalid calendar event");
    lines.push("BEGIN:VEVENT","UID:"+id+"@liveschool.awexen.com","DTSTAMP:"+stamp(now),
      "DTSTART:"+stamp(from),"DTEND:"+stamp(until),"SUMMARY:حصة دراسية",
      "STATUS:"+(cancelled?"CANCELLED":"CONFIRMED"),"CLASS:PRIVATE","END:VEVENT");
  }
  return [...lines,"END:VCALENDAR",""].join("\r\n");
}
