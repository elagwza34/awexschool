# Database integration

The candidate reuses profiles and account_roles, stages, grades, subjects, courses, learning_groups, session_attendance and class_sessions. The service list uses support_requests, with session policies for Admin. Search uses the authenticated session and public-record filters. Overview distinguishes failed reads from zero. No migration is included.

| Module | Authoritative read or workflow | Access boundary |
| --- | --- | --- |
| Overview | Exact counts from account_roles, courses, learning_groups, course_enrollments, teacher_applications and group_join_requests | Verified server Owner or Admin; Owner activity uses the Owner session |
| Approvals | Pending counts from teacher_applications, course_enrollments and group_join_requests | Verified server Owner or Admin; canonical mutation pages enforce their own rules |
| User directory | profiles joined to eligible account_roles | Owner or Admin; educational roles only; no Auth email or credential reads |
| Educational structure | stages, grades and subjects | Authenticated session grants |
| Catalog | courses with status, track and optional validated record ID | Existing catalog authorization and canonical publish/archive actions |
| Group list | learning_groups joined to courses and teacher_profiles | Verified server Owner or Admin |
| Attendance | session_attendance joined to class_sessions and profiles | Verified server Owner or Admin; read-only and bounded |
| Search | Published courses and active learning_groups | Authenticated RLS and explicit public-record filters |
| Service | support_requests with bounded projection | Owner workspace or Admin session restrictions |
| System | Bounded authenticated stages read | Authenticated readiness probe; recovery and job evidence have no wired source |
