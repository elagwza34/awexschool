# Worked example for attendance

Start at src/app/(portals)/teacher/attendance/page.tsx. It delegates to LiveAttendance in src/features/attendance/live-attendance.tsx. The feature reads the scoped session and frozen roster through attendance-data.ts, renders controls only for eligible records, and submits via live-attendance-actions.ts. The database mutation remains authoritative. Verify wrong-role and unlinked-guardian denial, persistence after reload, and empty-roster behavior. The attendance-data and protected-preview unit tests cover these contracts without using production.
