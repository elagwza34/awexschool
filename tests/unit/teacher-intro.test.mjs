import { test } from "node:test";
import assert from "node:assert/strict";
import { externalSource, embed } from "../../src/features/teachers/introduction/sources.ts";
import { inspectMedia } from "../../src/features/teachers/introduction/media.ts";
import { BufferSource } from "mediabunny";
test("canonical embeds discard tracking and reject unsafe input", () => {
  for (const url of [
    "https://youtube.com/watch?v=abcdefghij1",
    "https://youtu.be/abcdefghij1?si=1",
    "https://www.youtube.com/shorts/abcdefghij1",
  ])
    assert.deepEqual(externalSource(url), { source: "youtube", media: "abcdefghij1" });
  assert.deepEqual(externalSource("https://vimeo.com/123456"), { source: "vimeo", media: "123456" });
  for (const url of [
    "javascript:alert(1)",
    "https://evil.youtube.com/watch?v=abcdefghij1",
    "https://youtube.com.evil/watch?v=abcdefghij1",
    "https://youtu.be@127.0.0.1/abcdefghij1",
    "<iframe>",
    "http://vimeo.com/123456",
    "https://vimeo.com/12345/redirect",
    "https://localhost/test",
    "https://youtube.com/watch?v=abcdefghij1&v=abcdefghij2",
  ])
    assert.equal(externalSource(url), null);
  assert.equal(embed("youtube", "abcdef/evil"), null);
});
test("media validation rejects fake types and oversized uploads", async () => {
  for (const data of [new Uint8Array([1, 2, 3]), new Uint8Array(1048577)])
    await assert.rejects(inspectMedia(new BufferSource(data), "mp4", 1, 180));
});
