import test from "node:test";
import assert from "node:assert/strict";
import { canTeachGrade, fitsGrade } from "../../src/features/structure/subject-catalog.ts";

const link = { grade_id:"primary-4", school_system:"languages", branch:"common", academic_year:2026 };
const subject = { active:true, category:"school", grade_subjects:[link] };

test("student subject visibility requires matching grade and system on the same link", () => {
  const mixed={...subject,grade_subjects:[link,{...link,school_system:"arabic",grade_id:"primary-5"}]};
  assert.equal(fitsGrade(mixed,"primary-4","languages"),true);
  assert.equal(fitsGrade(mixed,"primary-4","arabic"),false);
  assert.equal(fitsGrade({...mixed,active:false},"primary-4","languages"),false);
  assert.equal(fitsGrade({...subject,grade_subjects:[]},"primary-4"),false);
});

test("pending or previous-year links cannot open an academic choice", () => {
  for(const value of [{branch:"review"},{academic_year:2025}]){
    const s={...subject,grade_subjects:[{...link,...value}]};
    assert.equal(fitsGrade(s,"primary-4"),false);
    assert.equal(canTeachGrade(s,"primary-4"),false);
  }
});

test("academic branch selection is explicit and teacher eligibility does not grant student access", () => {
  const s={...subject,grade_subjects:[{...link,branch:"math"}]};
  assert.equal(fitsGrade(s,"primary-4","languages"),false);
  assert.equal(fitsGrade(s,"primary-4","languages","math"),true);
  assert.equal(canTeachGrade(s,"primary-4"),true);
  assert.equal(canTeachGrade({...s,active:false},"primary-4"),false);
});
