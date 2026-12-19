import test from "node:test";
import assert from "node:assert/strict";
import { matchesPrivateUploadOrigin } from "../../src/features/auth/private-upload-origin.ts";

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
