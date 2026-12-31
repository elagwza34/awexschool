import {renderToStaticMarkup} from "react-dom/server";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

globalThis.__previewCatalogState = "ready";
globalThis.__previewAttendanceMode = "error";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) {
      return {
        format: "module",
        source: ts.transpileModule(
          readFileSync(fileURLToPath(url), "utf8"),
          {
            compilerOptions: {
              jsx: ts.JsxEmit.ReactJSX,
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
            },
          }
        ).outputText,
        shortCircuit: true,
      };
    }

    return nextLoad(url, context);
  },

  resolve(specifier, context, nextResolve) {
    if(specifier==="@/shared/components/ui/responsive-filters")return {
      url:new URL("../../src/shared/components/ui/responsive-filters.tsx",import.meta.url).href,shortCircuit:true,
    };
    if(specifier==="./responsive-filters.css")return {url:"data:text/javascript,export {}",shortCircuit:true};
    if (specifier === "@/features/teachers/operation-form") {
      return {url:"data:text/javascript,export function OperationForm(){return 'excuse form'}",shortCircuit:true};
    }
    const guardianModules = {
      "@/dashboards/shared/guardian-context": "guardian-context.ts",
      "@/dashboards/shared/live-guardian-selection": "live-guardian-selection.tsx",
    };
    if (Object.hasOwn(guardianModules, specifier)) {
      return {
        url: new URL("../../src/dashboards/shared/" + guardianModules[specifier], import.meta.url).href,
        shortCircuit: true,
      };
    }
    if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
    if (specifier === "server-only") {
      return {
        url: "data:text/javascript,export {}",
        shortCircuit: true,
      };
    }

    if (specifier === "next/link") {
      return {
        url: "data:text/javascript,export default function Link() { return null; }",
        shortCircuit: true,
      };
    }

    if (specifier === "next/navigation") {
      return {
        url: "data:text/javascript,export function useSearchParams(){return new URLSearchParams()} export function redirect(url) { throw new Error(`redirect:${url}`); }",
        shortCircuit: true,
      };
    }

    if (specifier === "@/config/environment") {
      return {
        url: new URL(
          "../../src/config/environment.ts",
          import.meta.url
        ).href,
        shortCircuit: true,
      };
    }

    if (
      specifier === "@/shared/components/layout/portal-metrics"
    ) {
      return {
        url: "data:text/javascript,export function PortalMetrics() { return null; }",
        shortCircuit: true,
      };
    }

    if (specifier === "@/features/auth/form-controls") {
      return {
        url: "data:text/javascript,export function AuthSubmit() { return null; }",
        shortCircuit: true,
      };
    }

    if (
      specifier === "@/lib/supabase/server"
    ) {
      return {
        url: `data:text/javascript,
          export async function getAccount() {
            return {
              roles: globalThis.__previewAccountRoles ?? ['student', 'teacher'],
              user: {
                id: '22222222-2222-4222-8222-222222222222'
              }
            };
          }

          export async function sessionClient() {
            return {
              async rpc(name) { if(name==="guardian_course_plans")return {error:null,data:[]}; if(name!=="family_attendance_page")throw Error(name);return {error:null,data:{records:[{student_id:"44444444-4444-4444-8444-444444444444",status:"present",session_id:"11111111-1111-4111-8111-111111111111"}],summary:[]}}; },
              from(table) {
                const builder = {
                  select() { return builder; },
                  eq() { return builder; },
                  in() { return builder; },
                  lte() { return builder; },
                  neq() { return builder; },
                  order() { return builder; },
                  limit() { return builder; },
                  maybeSingle() { return builder; },

                  then(resolve, reject) {
                    if (
                      globalThis.__previewAttendanceMode === 'error'
                    ) {
                      return Promise.resolve({
                        data: null,
                        error: { message: 'offline' }
                      }).then(resolve, reject);
                    }

                    const records = {
                      guardian_links: [{ student_id: '44444444-4444-4444-8444-444444444444' }],
                      class_sessions: [
                        {
                          id: '11111111-1111-4111-8111-111111111111',
                          group_id: '33333333-3333-4333-8333-333333333333',
                          title: 'Real Attendance Session',
                          starts_at: '2026-01-01T09:00:00Z'
                        }
                      ],

                      session_roster_snapshots:
                        globalThis.__previewAttendanceMode === 'missing-snapshot'
                          ? null
                          : { session_id: '11111111-1111-4111-8111-111111111111' },

                      session_roster_entries: [
                        {
                          student_id: '44444444-4444-4444-8444-444444444444',
                          display_name: 'Real Attendance Student'
                        }
                      ],

                      session_attendance: [
                        {
                          student_id: '44444444-4444-4444-8444-444444444444',
                          status: 'present'
                        }
                      ]
                    };

                    return Promise.resolve({
                      data: Object.hasOwn(records, table) ? records[table] : [],
                      error: null
                    }).then(resolve, reject);
                  }
                };

                return builder;
              }
            };
          }
        `,
        shortCircuit: true,
      };
    }

    if (
      specifier === "./enrollment-actions" &&
      context.parentURL?.endsWith("my-courses.tsx")
    ) {
      return {
        url: `data:text/javascript,
          export async function getEnrollmentLearners() {
            return { state: 'ready', data: globalThis.__previewGuardianLearners ?? [] };
          }
          export async function getCourseEnrollments() {
            return globalThis.__previewCatalogState === 'error'
              ? {
                  state: 'error',
                  kind: 'database'
                }
              : {
                  state: 'ready',
                  data: [
                    {
                      course_id: 'real-course',
                      requester_id: 'parent-1',
                      student_id: globalThis.__previewAccountRoles?.includes('parent') ? 'student-1' : '22222222-2222-4222-8222-222222222222',
                      learner_name: 'Stale Learner',
                      student: {
                        display_name: 'Authoritative Learner'
                      },
                      status: 'active'
                    },
                    {
                      course_id: 'sibling-course',
                      requester_id: '22222222-2222-4222-8222-222222222222',
                      student_id: 'another-learner',
                      student: { display_name: 'Other Learner' },
                      status: 'active'
                    },
                    {
                      course_id: 'legacy-course',
                      requester_id: '22222222-2222-4222-8222-222222222222',
                      student_id: null,
                      learner_name: 'Legacy Learner',
                      student: null,
                      status: 'pending'
                    }
                  ]
                };
          }
        `,
        shortCircuit: true,
      };
    }

    if (
      specifier === "./live-catalog" &&
      context.parentURL?.endsWith("my-courses.tsx")
    ) {
      return {
        url: `data:text/javascript,
          export async function listPublishedCourses() {
            return globalThis.__previewCatalogState === 'error'
              ? {
                  state: 'error',
                  kind: 'database'
                }
              : {
                  state: 'ready',
                  data: [
                    {
                      id: 'real-course',
                      title: 'Real Course'
                    },
                    {
                      id: 'legacy-course',
                      title: 'Legacy Course'
                    }
                  ]
                };
          }
        `,
        shortCircuit: true,
      };
    }

    if (specifier === "./guardian-course-list") return nextResolve("./guardian-course-list.tsx", context);
    // Resolve extensionless TypeScript imports,
    // including imports inside other .ts files.
    if (
      specifier.startsWith(".") &&
      /\.tsx?$/.test(context.parentURL ?? "") &&
      !/\.[a-z]+$/i.test(specifier)
    ) {
      return nextResolve(`${specifier}.ts`, context);
    }

    return nextResolve(specifier, context);
  },
});

const { MyCourses } = await import(
  "../../src/features/catalog/my-courses.tsx"
);

const { LiveAttendance } = await import(
  "../../src/features/attendance/live-attendance.tsx"
);

function textOf(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean"
  ) {
    return "";
  }

  if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(textOf).join(" ");
  }

  if (
    typeof value === "object" &&
    "props" in value
  ) {
    if (value.type?.name === "GuardianCourseList") return renderToStaticMarkup(value);
    return textOf(value.props.children);
  }

  return "";
}

function containsWriteForm(value) {
  if (!value || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some(containsWriteForm);
  }

  if (value.type === "form" && (value.props.method !== "get" || value.props.action || value.props.onSubmit)) {
    return true;
  }

  return containsWriteForm(value.props?.children);
}

async function withPreviewEnvironment(value, run) {
  const previous =
    process.env.NEXT_PUBLIC_LIVESCHOOL_ENV;

  const previousServer =
    process.env.LIVESCHOOL_ENV;

  delete process.env.LIVESCHOOL_ENV;

  if (value === undefined) {
    delete process.env.NEXT_PUBLIC_LIVESCHOOL_ENV;
  } else {
    process.env.NEXT_PUBLIC_LIVESCHOOL_ENV = value;
  }

  try {
    return await run();
  } finally {
    if (previous === undefined) {
      delete process.env.NEXT_PUBLIC_LIVESCHOOL_ENV;
    } else {
      process.env.NEXT_PUBLIC_LIVESCHOOL_ENV = previous;
    }

    if (previousServer === undefined) {
      delete process.env.LIVESCHOOL_ENV;
    } else {
      process.env.LIVESCHOOL_ENV = previousServer;
    }
  }
}

test(
  "preview fixtures require an explicit test environment",
  async () => {
    const { isPreviewFixtureEnvironment } =
      await import("../../src/config/environment.ts");

    assert.equal(
      isPreviewFixtureEnvironment({
        NODE_ENV: "test",
      }),
      false
    );

    assert.equal(
      isPreviewFixtureEnvironment({
        NEXT_PUBLIC_LIVESCHOOL_ENV: "test",
      }),
      true
    );

    assert.equal(
      isPreviewFixtureEnvironment({
        LIVESCHOOL_ENV: "test",
      }),
      true
    );

    assert.equal(
      isPreviewFixtureEnvironment({
        NEXT_PUBLIC_LIVESCHOOL_ENV: "production",
      }),
      false
    );
  }
);

test("retired student views cannot render through parent components", async () => {
  for (const env of [undefined, "test"]) {
    await assert.rejects(withPreviewEnvironment(env, () => MyCourses({ role: "student" })), /redirect:\/account/);
    await assert.rejects(withPreviewEnvironment(env, () => LiveAttendance({
      role: "student", searchParams: Promise.resolve({}),
    })), /redirect:\/account/);
  }
});

function setupParent(t) {
  globalThis.__previewAccountRoles = ["parent"];
  globalThis.__previewGuardianLearners = [{ student_id: "student-1", profiles: { display_name: "Authoritative Learner" } }];
  t.after(() => {
    delete globalThis.__previewAccountRoles;
    delete globalThis.__previewGuardianLearners;
    globalThis.__previewAttendanceMode = "error";
  });
}

test("parent course failures never substitute student demo data", async (t) => {
  setupParent(t);
  globalThis.__previewCatalogState = "error";
  for (const env of [undefined, "test"]) {
    const view = await withPreviewEnvironment(env, () => MyCourses({ role: "parent" }));
    assert.match(textOf(view), /تعذّر تحميل طلبات الالتحاق/);
    assert.doesNotMatch(textOf(view), /يوسف أحمد|الرياضيات للصف الثاني الثانوي/);
  }
});

test("parent courses use authoritative names and exclude unidentified legacy rows", async (t) => {
  setupParent(t);
  globalThis.__previewCatalogState = "ready";
  const view = await withPreviewEnvironment("test", () => MyCourses({ role: "parent" }));
  assert.match(textOf(view), /Authoritative Learner/);
  assert.match(textOf(view), /Real Course/);
  assert.doesNotMatch(textOf(view), /Legacy Learner|Legacy Course|Stale Learner|Other Learner|يوسف أحمد/);
});

test("parent attendance never exposes a roster or write form on read failure", async (t) => {
  setupParent(t);
  globalThis.__previewAttendanceMode = "error";
  for (const env of [undefined, "test"]) {
    const result = await withPreviewEnvironment(env, () => LiveAttendance({
      role: "parent", searchParams: Promise.resolve({}),
    }));
    assert.match(textOf(result), /تعذّر تحميل الحضور/);
    assert.doesNotMatch(textOf(result), /حصة رياضيات - الجبر/);
    assert.equal(containsWriteForm(result), false);
  }
});

test("parent attendance remains read-only for a present learner", async (t) => {
  setupParent(t);
  globalThis.__previewAttendanceMode = "ready";
  const result = await LiveAttendance({ role: "parent", searchParams: Promise.resolve({}) });
  assert.match(textOf(result), /حاضر/);
  assert.equal(containsWriteForm(result), false);
});

test("teacher attendance is unavailable through the learner page even with a roster", async () => {
  for (const mode of ["missing-snapshot", "ready", "error"]) {
    globalThis.__previewAttendanceMode = mode;
    await assert.rejects(LiveAttendance({role:"teacher",searchParams:Promise.resolve({})}), /redirect:\/account/);
  }
});

test("Parent courses render only the selected linked learner's identified enrollments", async () => {
  globalThis.__previewAccountRoles = ["parent"];
  globalThis.__previewGuardianLearners = [{ student_id: "student-1", profiles: { display_name: "Authoritative Learner" } }];
  globalThis.__previewCatalogState = "ready";
  try {
    const selected = await MyCourses({ role: "parent", requestedLearner: "student-1" });
    assert.match(textOf(selected), /Authoritative Learner/);
    assert.doesNotMatch(textOf(selected), /Legacy Learner/);
    for (const requestedLearner of ["other-account", ["student-1", "other-account"]]) {
      const denied = await MyCourses({ role: "parent", requestedLearner });
      assert.doesNotMatch(textOf(denied), /Authoritative Learner|Legacy Learner|Real Course/);
    }
  } finally {
    delete globalThis.__previewAccountRoles;
    delete globalThis.__previewGuardianLearners;
  }
});
