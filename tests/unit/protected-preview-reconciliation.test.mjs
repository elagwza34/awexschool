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
        url: "data:text/javascript,export function redirect(url) { throw new Error(`redirect:${url}`); }",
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
              async rpc(name,args) {
                if(name !== "teacher_attendance_history" || args.p_session !== "11111111-1111-4111-8111-111111111111") throw Error("Unexpected history scope");
                return {data:[{student_name:"Corrected Learner",previous_status:"absent",new_status:"late",marked_at:"2026-01-01T09:10:00Z"}],error:null};
              },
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

    if (
      specifier === "./live-attendance-actions" &&
      context.parentURL?.endsWith("live-attendance.tsx")
    ) {
      return {
        url: "data:text/javascript,export async function recordPortalAttendance() {}",
        shortCircuit: true,
      };
    }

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
    return textOf(value.props.children);
  }

  return "";
}

function containsForm(value) {
  if (!value || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some(containsForm);
  }

  if (value.type === "form") {
    return true;
  }

  return containsForm(value.props?.children);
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

test(
  "protected course fallback remains available only for explicit previews",
  async () => {
    globalThis.__previewCatalogState = "error";

    const production = await withPreviewEnvironment(
      undefined,
      () => MyCourses({ role: "student" })
    );

    assert.match(
      textOf(production),
      /تعذّر تحميل طلبات الالتحاق/
    );

    assert.doesNotMatch(
      textOf(production),
      /يوسف أحمد/
    );

    const preview = await withPreviewEnvironment(
      "test",
      () => MyCourses({ role: "student" })
    );

    assert.match(
      textOf(preview),
      /تعذّر تحميل طلبات الالتحاق/
    );

    assert.match(
      textOf(preview),
      /يوسف أحمد/
    );

    assert.match(
      textOf(preview),
      /الرياضيات للصف الثاني الثانوي/
    );
  }
);

test(
  "ready course data uses authoritative learner names and retains legacy rows",
  async () => {
    globalThis.__previewCatalogState = "ready";

    const element = await withPreviewEnvironment(
      "test",
      () => MyCourses({ role: "student" })
    );

    assert.match(
      textOf(element),
      /Authoritative Learner/
    );

    assert.match(
      textOf(element),
      /Legacy Learner/
    );

    assert.match(
      textOf(element),
      /Real Course/
    );

    assert.match(
      textOf(element),
      /Legacy Course/
    );

    assert.doesNotMatch(
      textOf(element),
      /Stale Learner|Other Learner/
    );

    assert.doesNotMatch(
      textOf(element),
      /يوسف أحمد/
    );
  }
);

test(
  "protected attendance fallback remains available only for explicit previews",
  async () => {
    globalThis.__previewAttendanceMode = "error";

    const production = await withPreviewEnvironment(
      undefined,
      () =>
        LiveAttendance({
          role: "teacher",
          searchParams: Promise.resolve({}),
        })
    );

    assert.match(
      textOf(production),
      /تعذّر تحميل الحضور/
    );

    assert.doesNotMatch(
      textOf(production),
      /حصة رياضيات - الجبر/
    );

    assert.equal(containsForm(production), false);

    const preview = await withPreviewEnvironment(
      "test",
      () =>
        LiveAttendance({
          role: "teacher",
          searchParams: Promise.resolve({}),
        })
    );

    assert.match(
      textOf(preview),
      /حصة رياضيات - الجبر/
    );

    assert.match(
      textOf(preview),
      /بيانات تجريبية للمعاينة/
    );

    assert.equal(
      containsForm(preview),
      false,
      "Preview attendance must not expose save forms"
    );
  }
);

test(
  "successful attendance query renders the real roster and save forms",
  async () => {
    globalThis.__previewAttendanceMode = "ready";

    try {
      const element = await withPreviewEnvironment(
        undefined,
        () =>
          LiveAttendance({
            role: "teacher",
            searchParams: Promise.resolve({}),
          })
      );

      assert.match(
        textOf(element),
        /Real Attendance Session/
      );

      assert.match(
        textOf(element),
        /Real Attendance Student/
      );
      assert.match(textOf(element), /Corrected Learner/);

      assert.doesNotMatch(
        textOf(element),
        /بيانات تجريبية للمعاينة/
      );

      assert.equal(
        containsForm(element),
        true
      );
    } finally {
      globalThis.__previewAttendanceMode = "error";
    }
  }
);
test("attendance with no frozen roster exposes no save forms", async () => {
  globalThis.__previewAttendanceMode = "missing-snapshot";
  try {
    const element = await withPreviewEnvironment(undefined, () =>
      LiveAttendance({ role: "teacher", searchParams: Promise.resolve({}) })
    );
    assert.doesNotMatch(textOf(element), /Real Attendance Student/);
    assert.equal(containsForm(element), false);
  } finally {
    globalThis.__previewAttendanceMode = "error";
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
