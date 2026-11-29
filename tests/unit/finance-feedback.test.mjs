import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const load = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
test("Finance feedback is tied to the authorized server action result instead of URL state", () => {
  const page = load("src/app/(portals)/finance/page.tsx");
  assert.doesNotMatch(page, /query\.status|query\.record/);
  const action = load("src/features/finance/actions.ts");
  assert.match(action, /operation\.roles\.some/);
  assert.match(action, /await client\.rpc/);
  assert.match(action, /result\.data === false/);
  assert.match(action, /revalidatePath\("\/finance"\)/);
  assert.match(load("src/features/finance/operation-form.tsx"), /useActionState\(runFinance/);
});
