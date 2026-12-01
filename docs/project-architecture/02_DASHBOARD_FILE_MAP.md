# Dashboard file map

| Route | Overview implementation | Other entry points |
| --- | --- | --- |
| /admin | src/dashboards/admin/pages/overview.tsx | src/app/(portals)/admin |
| /manager | src/dashboards/manager/pages/overview.tsx | src/app/(portals)/manager |
| /customer-service | src/dashboards/customer-service/pages/overview.tsx | src/app/(portals)/customer-service |
| /support | src/dashboards/support/pages/overview.tsx | src/app/(portals)/support |
| /teacher | src/dashboards/teacher/pages/overview.tsx | src/app/(portals)/teacher |
| /student | src/dashboards/student/pages/overview.tsx | src/app/(portals)/student |
| /parent | src/dashboards/parent/pages/overview.tsx | src/app/(portals)/parent |

The Owner redirect remains a route entry point. The [19 approved administrative paths](../admin-dashboard-restructuring/04_PAGE_CONTENT_MATRIX.md) use the central registry in src/features/auth/dashboard-roles.ts. Put presentation shared by multiple roles in src/dashboards/shared and data or mutations in the owning feature.

أضيفت فصول التقوية بعد المجموعات التعليمية، فأصبح سجل الإدارة 20 وجهة للمالك. راجع [المسارات والصلاحيات](../remedial-classes/README.md).
