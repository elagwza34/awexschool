# Remedial classes

The repository has delegated management, scoped readers, teacher assignment, capacity checks, membership history and lifecycle controls. The owner-applied production tables and RPCs passed catalog verification.

Production `class_sessions` currently links to learning groups. Remedial scheduling, cancellation/rescheduling of individual sessions, roster snapshots and attendance require a compatible extension and targeted tests. See the [existing feature notes](../remedial-classes/README.md) and the [owner SQL handoff](sql/README.md).

Production verification now passes for the classes, memberships, delegated grants and activity schema. Locally the class detail shows stage, grade, subject and the assigned teacher where existing RLS exposes that profile. Authorized staff can return directly from a selected class to the creation form. Class date ranges are supported. Per-class lessons and attendance remain blocked by the absent remedial-to-session relationship.
