import test from "node:test";
import assert from "node:assert/strict";
import { meetingRequest } from "../../src/features/integrations/meetings/provider-requests.ts";
import { materialExtension, portalExtension } from "../../src/features/catalog/material-format.ts";
import { validEducationalName } from "../../src/features/teachers/educational-name-validation.ts";

test("optional educational name distinguishes omission from a blank or invalid change",()=>{
  for(const input of ["","  أحمد حسن  ","مي","م".repeat(100)]) assert.equal(validEducationalName(input),true);
  for(const input of ["  ","\u00a0"," أ ","🙂","م".repeat(101),"أحمد\nحسن",{}]) assert.equal(validEducationalName(input),false);
});

const session={session_id:"12345678-1234-4234-8234-123456789abc",title:"Math",starts_at:"2026-12-18T12:00:00+02:00",
  ends_at:"2026-12-18T13:00:00+02:00",remote_id:null,cancelled:false};
for(const [provider,domain] of Object.entries({zoom:"api.zoom.us",google:"www.googleapis.com",teams:"graph.microsoft.com"})){
  test(provider+" meeting request uses HTTPS, encoded identifiers, UTC and targeted changes",()=>{
    const job={...session,provider};
    const request=meetingRequest(job,"host/id");
    assert.equal(new URL(request.url).origin,"https://"+domain);
    assert.match(request.url,/host%2Fid/);
    assert.equal(request.method,"POST");
    assert.match(JSON.stringify(request.body),/10:00:00/);
    if(provider==="zoom") assert.equal(request.body.duration,60);
    if(provider==="google") assert.equal(request.body.conferenceData.createRequest.requestId,job.session_id);
    assert.throws(()=>meetingRequest({...job,cancelled:true},"host"));
    assert.throws(()=>meetingRequest({...job,ends_at:job.starts_at},"host"));
    const update={...job,remote_id:"a/b?c"};
    assert.equal(meetingRequest(update,"host").method,"PATCH");
    const cancel=meetingRequest({...update,cancelled:true},"host");
    assert.equal(cancel.method,"DELETE");
    assert.equal(cancel.body,undefined);
    assert.ok(cancel.url.endsWith("/a%2Fb%3Fc"));
  });
}
test("private uploads reject mislabeled, truncated and disallowed media",()=>{
  const pdf=Buffer.from("%PDF-1.7\nexample document");
  assert.equal(materialExtension("application/pdf",pdf),"pdf");
  assert.equal(materialExtension("image/jpeg",pdf),null);
  assert.equal(materialExtension("application/pdf",pdf.subarray(0,6)),null);
  assert.equal(portalExtension("image/svg+xml",pdf,true),null);
  const audio=Buffer.from("OggS"+" ".repeat(30)+"OpusHead");
  assert.equal(portalExtension("audio/ogg",audio,false),null);
  assert.equal(portalExtension("audio/ogg",audio,true),"ogg");
  assert.equal(portalExtension("audio/ogg",pdf,true),null);
});

test("an approved return to Google uses a new event identity without changing the lesson",()=>{
  const instance="fe288221-c910-43da-b16f-277a1767d128";
  const request=meetingRequest({...session,provider:"google",instance},"calendar");
  assert.equal(request.body.id,instance.replaceAll("-",""));
  assert.equal(request.body.conferenceData.createRequest.requestId,instance);
  assert.notEqual(request.body.id,session.session_id.replaceAll("-",""));
});
