# Attendance and dashboards

Production has class sessions, roster snapshots and entries, attendance and attendance event tables, plus the attendance write RPC. The local attendance tests cover actual roster and record reads, learner and guardian scope, and fail-closed handling. Remedial attendance is still missing.

Authenticated dashboard QA requires a dedicated account/session for each of owner, admin, teacher, student, parent, customer service, manager and support. Reconcile visible counts and scope against real permitted data, and distinguish preview-only fixtures from live routes by tracing route entry points. Public Site Lock behavior is verified. Production authenticated acceptance is pending.

The legacy `/parent/courses/[childId]` and `/teacher/content` fixture workspaces are excluded by the live portal allowlist. The canonical parent course route uses the verified guardian scope. A live teacher editor still needs a data-backed replacement for the preview workspace.
