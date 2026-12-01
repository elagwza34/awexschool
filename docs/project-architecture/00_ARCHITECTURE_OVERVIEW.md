# Architecture overview

LiveSchool uses the Next.js App Router and Supabase. Route entry points in src/app own URL contracts and Next.js segment metadata. Role presentation lives in src/dashboards. Business rules and mutations live in src/features. Reusable UI and pure helpers live in src/shared, while database clients and Site Lock live in src/lib.

The application has seven dashboard interfaces. Owner and Admin share /admin and retain separate technical permissions. Browse the [route and dashboard map](02_DASHBOARD_FILE_MAP.md), [feature ownership map](03_FEATURE_MODULE_MAP.md) and [data flow](04_FRONTEND_BACKEND_DATA_FLOW.md).
