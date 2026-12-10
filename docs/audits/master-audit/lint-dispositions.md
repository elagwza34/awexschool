# Remaining ESLint warnings

The final check uses the normal ESLint rules without suppression. Unused catalog and attendance imports, unused chat parameter destructuring, and unused attendance KPI values were resolved. The obsolete chat sidebar was removed after checking imports, route conventions and dynamic discovery. Both active message routes use MessageWorkspace, including its older-message control. The Admin route now keys its conversation view by the selected thread or ticket to reset transient state.

| Warning location | Reason retained | Risk and follow-up |
| --- | --- | --- |
| src/app/(public)/grades/[gradeId]/page.tsx:63 | Existing image pipeline is unoptimized. | Check rendered dimensions and LCP before migrating the public card layout to a configured Next.js image policy. |
| src/app/(public)/stages/[stageId]/page.tsx:49 | Existing image pipeline is unoptimized. | Measure stage image bandwidth and LCP with representative uploaded files. |
| src/app/(public)/subjects/[subjectId]/page.tsx:56 | Existing image pipeline is unoptimized. | Verify custom Storage host and sizing before enabling optimization. |
| src/dashboards/admin/components/structure-manager.tsx:99 | Editor preview can represent a transient upload. | Verify preview behavior and URL lifecycle before changing the rendering primitive. |
| src/dashboards/admin/components/structure-manager.tsx:247 | Existing uploaded structure thumbnail path uses native image rendering. | Check Storage headers, dimensions and optimization compatibility before changing the pipeline. |
| src/features/attendance/lib/admin-attendance-data.ts:518 | Dormant correction entry point accepts a reason but the current recording function does not persist it. | Do not connect this entry point as a reason-audited workflow. Decide allowed correction states and what audit history the owner requires, then implement and test it. |
