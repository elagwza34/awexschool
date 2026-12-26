import assert from "node:assert/strict";
import test from "node:test";
import {directoryExport} from "../../src/dashboards/admin/components/directory-export.ts";

test("directory spreadsheets retain Arabic text and neutralize formulas and markup",()=>{
 const values=[["اسم","الحالة"],['=2+2','مدرس "تجريبي"'],['  @SUM(A1)','<tag>&']];
 const csv=directoryExport(values,false);
 assert.ok(csv.startsWith("\uFEFF"));
 assert.ok(csv.includes("'=2+2"));
 assert.ok(csv.includes("'  @SUM"));
 assert.ok(csv.includes('مدرس ""تجريبي""'));
 const excel=directoryExport(values,true);
 assert.ok(excel.includes('&lt;tag&gt;&amp;'));
 assert.ok(!excel.includes('ss:Formula'));
 assert.equal(excel.match(/<Row>/g).length,3);
});
