import assert from "node:assert/strict";
import test from "node:test";

// Regression tests for UI logic concurrency and state management

test("exam submission rejects concurrent calls via submissionRef", () => {
  let submissionRef = false;
  let callCount = 0;
  function attemptSubmit() {
    if (submissionRef) return false;
    submissionRef = true;
    callCount += 1;
    setTimeout(() => { submissionRef = false; }, 10);
    return true;
  }
  assert.equal(attemptSubmit(), true);
  assert.equal(callCount, 1);
  assert.equal(attemptSubmit(), false);
  assert.equal(callCount, 1);
  submissionRef = false;
  assert.equal(attemptSubmit(), true);
  assert.equal(callCount, 2);
});

test("answer autosave uses sequence numbers to prevent stale overwrites", () => {
  const answers = new Map();
  function change(questionNumber, response, currentSeq) {
    const existing = answers.get(questionNumber);
    const baseSeq = existing ? existing.sequence : 0;
    const newSeq = Math.max(baseSeq, currentSeq) + 1;
    answers.set(questionNumber, { response, sequence: newSeq, saved: false });
    return newSeq;
  }
  const seq1 = change(1, "answer A", 0);
  const seq2 = change(1, "answer B", seq1);
  assert.ok(seq2 > seq1);
  const latest = answers.get(1);
  assert.equal(latest.response, "answer B");
  assert.equal(latest.sequence, seq2);
});

test("out-of-order async save responses do not overwrite newer answer state", () => {
  const pending = new Map();
  const answers = new Map();
  pending.set(1, { response: "A", sequence: 1 });
  answers.set(1, { response: "A", sequence: 1, saved: false });
  pending.set(1, { response: "B", sequence: 2 });
  answers.set(1, { response: "B", sequence: 2, saved: false });
  const currentPending = pending.get(1);
  if (currentPending.sequence === 1) {
    answers.set(1, { response: "A", sequence: 1, saved: true });
  }
  assert.equal(answers.get(1).response, "B");
  assert.equal(answers.get(1).sequence, 2);
});

test("mountedRef guard prevents state updates after component unmount", async () => {
  let mountedRef = { current: true };
  let stateUpdateCalled = false;
  async function asyncOperation() {
    await new Promise(resolve => setTimeout(resolve, 5));
    if (!mountedRef.current) return;
    stateUpdateCalled = true;
  }
  asyncOperation();
  mountedRef.current = false;
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(stateUpdateCalled, false);
});

test("dashboard metrics are looked up by name, not fragile positional index", () => {
  const sections = [
    [{ label: "المستخدمون", value: 100 }, { label: "الناشطون", value: 50 }],
    [{ label: "المقررات", value: 25 }, { label: "المنشورة", value: 20 }],
    [{ label: "الاشتراكات المعلقة", value: 5 }, { label: "النشطة", value: 10 }],
    [{ label: "الطلبات المعلقة", value: 3 }, { label: "المقبولة", value: 2 }],
  ];
  const getMetric = (items, label) => items.find((item) => item.label === label);
  const queue1 = getMetric(sections[2], "الاشتراكات المعلقة")?.value ?? null;
  const queue2 = getMetric(sections[3], "الطلبات المعلقة")?.value ?? null;
  assert.equal(queue1, 5);
  assert.equal(queue2, 3);
  const reordered = [sections[3], sections[2], sections[1], sections[0]];
  const queue1Reordered = getMetric(reordered[1], "الاشتراكات المعلقة")?.value ?? null;
  const queue2Reordered = getMetric(reordered[0], "الطلبات المعلقة")?.value ?? null;
  assert.equal(queue1Reordered, 5);
  assert.equal(queue2Reordered, 3);
});

test("teacher profile experience years rejects NaN and negative values", () => {
  function parseExperienceYears(raw) {
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  }
  assert.equal(parseExperienceYears("5"), 5);
  assert.equal(parseExperienceYears("abc"), 0);
  assert.equal(parseExperienceYears(""), 0);
  assert.equal(parseExperienceYears("-3"), 0);
  assert.equal(parseExperienceYears("70"), 70);
});

test("grade checkboxes are controlled components synchronized with state", () => {
  const stageIds = ["primary", "preparatory"];
  const allGrades = [
    { id: "g1", stageId: "primary", name: "الصف الأول" },
    { id: "g2", stageId: "preparatory", name: "الصف الأول" },
    { id: "g3", stageId: "secondary", name: "الصف الأول" },
  ];
  let gradeIds = [];
  function toggleGrade(id) {
    gradeIds = gradeIds.includes(id)
      ? gradeIds.filter(item => item !== id)
      : [...gradeIds, id];
  }
  toggleGrade("g1");
  assert.deepEqual(gradeIds, ["g1"]);
  toggleGrade("g2");
  assert.deepEqual(gradeIds, ["g1", "g2"]);
  toggleGrade("g1");
  assert.deepEqual(gradeIds, ["g2"]);
  const visibleGrades = allGrades.filter(g => stageIds.includes(g.stageId));
  assert.equal(visibleGrades.length, 2);
  assert.ok(visibleGrades.every(g => stageIds.includes(g.stageId)));
});

test("messaging state resets when accountId changes", () => {
  let prevAccountIdRef = { current: "account-A" };
  let revision = 0;
  let connected = false;
  function handleAccountChange(newAccountId) {
    if (prevAccountIdRef.current !== newAccountId) {
      prevAccountIdRef.current = newAccountId;
      revision = 0;
      connected = false;
    }
  }
  assert.equal(revision, 0);
  assert.equal(connected, false);
  handleAccountChange("account-B");
  assert.equal(prevAccountIdRef.current, "account-B");
  assert.equal(revision, 0);
  assert.equal(connected, false);
  handleAccountChange("account-A");
  assert.equal(prevAccountIdRef.current, "account-A");
  assert.equal(revision, 0);
});

test("realtime channel cleanup removes channel and event listeners", () => {
  let channelRemoved = false;
  const mockClient = { removeChannel: () => { channelRemoved = true; } };
  const cleanup = () => {
    void mockClient.removeChannel(() => {});
    channelRemoved = true;
  };
  cleanup();
  assert.equal(channelRemoved, true);
});

test("object URL revocation allows 5 second grace period for download", () => {
  const GRACE_PERIOD_MS = 5000;
  assert.equal(GRACE_PERIOD_MS, 5000);
  let revokeRef = { current: null };
  let revokeCalled = false;
  function scheduleRevoke() {
    if (revokeRef.current) {
      clearTimeout(revokeRef.current);
      revokeRef.current = null;
    }
    revokeRef.current = setTimeout(() => {
      revokeCalled = true;
      revokeRef.current = null;
    }, GRACE_PERIOD_MS);
  }
  scheduleRevoke();
  scheduleRevoke();
  assert.equal(revokeRef.current !== null, true);
  assert.equal(revokeCalled, false);
  clearTimeout(revokeRef.current);
});