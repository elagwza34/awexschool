import assert from "node:assert/strict";
import { test } from "node:test";
import { whatsappUrl } from "../../src/shared/utils/whatsapp-url.ts";

test("Egyptian mobile numbers use the international WhatsApp format", () => {
  for (const phone of [
    "01012345678",
    "1012345678",
    "٠١٠ ١٢٣٤ ٥٦٧٨",
    "۰۱۰۱۲۳۴۵۶۷۸",
    "+20 (0)10-1234-5678",
    "00201012345678",
    "201012345678",
  ]) {
    assert.equal(whatsappUrl(phone), "https://wa.me/201012345678");
  }
  for (const prefix of ["011", "012", "015"]) {
    assert.equal(whatsappUrl(prefix + "12345678"), "https://wa.me/2" + prefix + "12345678");
  }
});

test("explicit international prefixes stay international", () => {
  assert.equal(whatsappUrl("+966 50 123 4567"), "https://wa.me/966501234567");
  assert.equal(whatsappUrl("0044 7700 900123"), "https://wa.me/447700900123");
});

test("missing, masked, invalid or injected values have no link", () => {
  for (const phone of [
    "",
    "—",
    "010****5678",
    "01234",
    "0000000000",
    "1234567890123456",
    "+201012345678?text=test",
    "01012345678/01112345678",
  ]) {
    assert.equal(whatsappUrl(phone), null);
  }
});
