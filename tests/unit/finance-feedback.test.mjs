import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const load = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
test("Finance feedback is tied to the authorized server action result instead of URL state", () => {
  const page = load("src/features/finance/finance-workspace.tsx");
  assert.doesNotMatch(page, /query\.status|query\.record/);
  const action = load("src/features/finance/actions.ts");
  assert.match(action, /operation\.roles\.some/);
  assert.match(action, /await client\.rpc/);
  assert.match(action, /result\.data === false/);
  assert.match(action, /revalidatePath\("\/finance"\)/);
  assert.match(load("src/features/finance/operation-form.tsx"), /useActionState\(runFinance/);
});

test("embedded payments keep student and financial-role boundaries", () => {
  const page = load("src/features/finance/finance-workspace.tsx");
  assert.match(page, /if \(embedded && !account\.roles\.includes\("student"\)\) return null/);
  assert.match(page, /const roles=embedded \? \["student"\] : account\.roles/);
  assert.match(page, /client\.rpc\("finance_my_orders"\)/);
  assert.match(load("src/app/account/page.tsx"), /accountRole === "student" && <FinanceWorkspace embedded/);
});
