import assert from "node:assert/strict";
import { test } from "node:test";
import { storagePublicUrl } from "../../src/shared/utils/storage-urls.ts";

test("stored course cover resolves to the public bucket and prefixed object key", (t) => {
  const original = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://school.supabase.co/";
  t.after(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = original;
  });

  assert.equal(
    storagePublicUrl("/course-covers/example.webp"),
    "https://school.supabase.co/storage/v1/object/public/course-covers/course-covers/example.webp",
  );
  assert.equal(storagePublicUrl(null), null);
});
