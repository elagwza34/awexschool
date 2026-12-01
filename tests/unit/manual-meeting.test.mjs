import assert from "node:assert/strict";
import test from "node:test";
import { manualMeetingUrl } from "../../src/features/integrations/meetings/manual.ts";

test("manual meeting URLs accept only supported participant links", () => {
  for (const url of ["https://meet.google.com/abc-defg-hij", "https://zoom.us/j/123456789", "https://school.zoom.us/j/12345678901?pwd=join_token"]) {
    assert.equal(manualMeetingUrl(url), url);
  }
  for (const url of [
    "http://meet.google.com/abc-defg-hij", "https://meet.google.com.evil.test/abc-defg-hij",
    "https://zoom.us@evil.test/j/123456789", "https://zoom.us:8443/j/123456789",
    "https://zoom.us/s/123456789?zak=private", "https://zoom.us/j/123456789?zak=private",
    "https://zoom.us/j/123456789?pwd=fine&next=https://evil.test", "javascript:alert(1)",
  ]) assert.equal(manualMeetingUrl(url), null, url);
});
