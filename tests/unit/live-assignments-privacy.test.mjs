import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

const courseId = "11111111-1111-4111-8111-111111111111";
const assignmentId = "22222222-2222-4222-8222-222222222222";
const parentId = "33333333-3333-4333-8333-333333333333";
const childId = "44444444-4444-8444-8444-444444444444";

globalThis.__assignmentStudents = [];
globalThis.__assignmentExecutions = [];
globalThis.__assignmentFilters = [];

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: ts.transpileModule(source, {
          compilerOptions: {
            jsx: ts.JsxEmit.ReactJSX,
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
          },
        }).outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/link") {
      return { url: "data:text/javascript,export default function Link() { return null; }", shortCircuit: true };
    }
    if (specifier === "./assignment-selection") {
      return { url: new URL("../../src/features/assignments/assignment-selection.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "./admin-assignment-create-dialog" || specifier === "./assignment-notice") {
      return {
        url: "data:text/javascript,export function AdminAssignmentCreateDialog() {} export function AssignmentNotice() {}",
        shortCircuit: true,
      };
    }
    if (specifier === "./admin-assignment-card") {
      return {
        url: "data:text/javascript,export function AdminAssignmentCard() { return null; }",
        shortCircuit: true,
      };
    }
    if (specifier === "next/navigation") {
      return { url: "data:text/javascript,export function redirect() { throw new Error('unexpected redirect'); }", shortCircuit: true };
    }
    if (specifier === "@/features/auth/form-controls") {
      return { url: "data:text/javascript,export function AuthSubmit() { return null; }", shortCircuit: true };
    }
    if (specifier === "@/dashboards/shared/guardian-context") {
      return { url: new URL("../../src/dashboards/shared/guardian-context.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/features/catalog/catalog-data") {
      return {
        url: `data:text/javascript,export async function loadEnrollmentLearners() {
          return { state: 'ready', data: globalThis.__assignmentStudents.map(student_id =>
            ({ student_id, profiles: { display_name: 'Child', status: 'active' } })) };
        }`,
        shortCircuit: true,
      };
    }
    if (specifier === "@/lib/supabase/server") {
      return {
        url: `data:text/javascript,
          export async function getAccount() { return { roles: ['parent'], user: { id: '${parentId}' } }; }
          export async function sessionClient() { return globalThis.__assignmentClient; }
          export function ownerClient() { return globalThis.__assignmentClient; }
        `,
        shortCircuit: true,
      };
    }
    if (specifier === "./live-assignment-access") {
      return {
        url: `data:text/javascript,
          export function cairoDate() { return '2026-11-25'; }
          export async function assignmentScope(client, role, userId, selected) {
            return { ids: ['${courseId}'], students: globalThis.__assignmentStudents.filter(id => id === selected), error: false };
          }
        `,
        shortCircuit: true,
      };
    }
    if (specifier === "./live-assignment-actions") {
      return {
        url: "data:text/javascript,export function publishPortalAssignment() {} export function reviewPortalAssignment() {} export function submitPortalAssignment() {}",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

const { LiveAssignments } = await import("../../src/features/assignments/live-assignments.tsx");

function client() {
  return {
    rpc(name) { assert.equal(name, "homework_exception_list"); return { data: [], error: null }; },
    from(table) {
      const builder = {
        select() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        is(column, value) {
          if (table === "course_assignments") globalThis.__assignmentFilters.push([column, value]);
          return builder;
        },
        in(column, values) {
          if (table === "course_assignment_submissions") globalThis.__assignmentFilters.push([column, values]);
          return builder;
        },
        eq(column, value) {
          if (table === "course_assignments") globalThis.__assignmentFilters.push([column, value]);
          return builder;
        },
        then(resolve, reject) {
          globalThis.__assignmentExecutions.push(table);
          const data = table === "course_assignments"
            ? [{ id: assignmentId, title: "Assignment", instructions: "Instructions", due_on: null, archived_at: "2026-12-10T10:00:00Z" }]
            : [{ assignment_id: assignmentId, student_id: childId, response: "Private response", feedback: "Historical feedback", profiles: { display_name: "Child" } }];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

async function render(students, assignment) {
  globalThis.__assignmentStudents = students;
  globalThis.__assignmentExecutions = [];
  globalThis.__assignmentFilters = [];
  globalThis.__assignmentClient = client();
  return LiveAssignments({ role: "parent", searchParams: Promise.resolve({ assignment }) });
}

test("parent assignment views do not execute submission reads without linked children", async () => {
  await render([]);
  assert.equal(globalThis.__assignmentExecutions.includes("course_assignment_submissions"), false);
});

test("parent assignment views scope executed submission reads to linked children", async () => {
  await render([childId]);
  assert.equal(globalThis.__assignmentExecutions.includes("course_assignment_submissions"), true);
  assert.ok(globalThis.__assignmentFilters.some(([column, values]) =>
    column === "student_id" && values.length === 1 && values[0] === childId
  ));
});

test("assignment links intersect the record filter with learner scope", async () => {
  await render([childId], assignmentId);
  assert.ok(globalThis.__assignmentFilters.some(([column, value]) => column === "id" && value === assignmentId));
  assert.ok(globalThis.__assignmentFilters.some(([column, value]) =>
    column === "student_id" && value.length === 1 && value[0] === childId));
});

test("a repeated assignment parameter does not fall back to loading all records", async () => {
  await render([childId], [assignmentId, assignmentId]);
  assert.deepEqual(globalThis.__assignmentExecutions, []);
});

test("linked parents can still see feedback on archived assignments", async () => {
  const result = await render([childId], assignmentId);
  assert.equal(globalThis.__assignmentFilters.some(([column]) => column === "archived_at"), false);
  assert.ok(globalThis.__assignmentFilters.some(([column, values]) =>
    column === "student_id" && values.length === 1 && values[0] === childId));
  assert.match(JSON.stringify(result), /Historical feedback/);
  assert.doesNotMatch(JSON.stringify(result), /Private response/);
});

test("unfiltered parent homework chooses one stable learner even with multiple links", async () => {
  await render(["55555555-5555-4555-8555-555555555555", childId]);
  assert.ok(globalThis.__assignmentFilters.some(([column, values]) =>
    column === "student_id" && values.length === 1 && values[0] === childId));
});
