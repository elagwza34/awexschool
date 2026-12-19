import test from "node:test";
import assert from "node:assert/strict";
import { matchesPrivateUploadOrigin, privateUploadSite } from "../../src/features/auth/private-upload-origin.ts";

test("production uploads never trust the internal callback address",()=>{
  const env={NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://ttldhvtrhsaiqxddcdwa.supabase.co",
    LIVESCHOOL_WEB_ORIGIN:"http://localhost:3000"};
  assert.equal(privateUploadSite(env),"https://liveschool.awexen.com");
  assert.equal(privateUploadSite({...env,NODE_ENV:"development"}),env.LIVESCHOOL_WEB_ORIGIN);
});

test("private uploads require the configured public origin behind the hosting proxy",()=>{
  const site = "https://liveschool.awexen.com";
  const request = origin => new Request("http://127.0.0.1:3000/api/portal-file",{
    headers:origin ? {origin,"x-forwarded-host":"other.test"} : {}
  });
  assert.equal(matchesPrivateUploadOrigin(request(site),site+"/"),true);
  for(const other of ["","null",site+".other.test","http://127.0.0.1:3000","https://other.test"])
    assert.equal(matchesPrivateUploadOrigin(request(other),site),false);
  assert.equal(matchesPrivateUploadOrigin(request(site),"invalid"),false);
});
