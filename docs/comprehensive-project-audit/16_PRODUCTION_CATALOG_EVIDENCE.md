# Production database catalog

Read-only linked Supabase CLI catalog on 2026-11-29. Version comparison returned 0 differences. Catalog scope is public, academic and finance, plus Storage policy metadata. Details can span multiple rows for grants or trigger events.

## column entries (458)

| Name | Details |
|---|---|
| academic.accommodations.exam | uuid, nullable=NO |
| academic.accommodations.extra_attempts | integer, nullable=NO |
| academic.accommodations.student | uuid, nullable=NO |
| academic.answer_reviews.actor | uuid, nullable=NO |
| academic.answer_reviews.exam | uuid, nullable=NO |
| academic.answer_reviews.released_at | timestamp with time zone, nullable=NO |
| academic.answers.attempt | uuid, nullable=NO |
| academic.answers.ordinal | integer, nullable=NO |
| academic.answers.response | jsonb, nullable=NO |
| academic.answers.sequence | integer, nullable=NO |
| academic.answers.version | uuid, nullable=NO |
| academic.attempts.deadline | timestamp with time zone, nullable=NO |
| academic.attempts.exam | uuid, nullable=NO |
| academic.attempts.id | uuid, nullable=NO |
| academic.attempts.started_at | timestamp with time zone, nullable=NO |
| academic.attempts.student | uuid, nullable=NO |
| academic.attempts.submitted_at | timestamp with time zone, nullable=YES |
| academic.attempts.version | uuid, nullable=NO |
| academic.audit.action | text, nullable=NO |
| academic.audit.actor | uuid, nullable=NO |
| academic.audit.at | timestamp with time zone, nullable=NO |
| academic.audit.current_value | jsonb, nullable=YES |
| academic.audit.id | bigint, nullable=NO |
| academic.audit.previous | jsonb, nullable=YES |
| academic.audit.reason | text, nullable=NO |
| academic.audit.subject | uuid, nullable=NO |
| academic.bank.author | uuid, nullable=NO |
| academic.bank.id | uuid, nullable=NO |
| academic.bank.questions | jsonb, nullable=NO |
| academic.bank.title | text, nullable=NO |
| academic.exams.course | uuid, nullable=NO |
| academic.exams.group_id | uuid, nullable=YES |
| academic.exams.id | uuid, nullable=NO |
| academic.grade_history.actor | uuid, nullable=YES |
| academic.grade_history.at | timestamp with time zone, nullable=NO |
| academic.grade_history.attempt | uuid, nullable=NO |
| academic.grade_history.feedback | text, nullable=YES |
| academic.grade_history.ordinal | integer, nullable=NO |
| academic.grade_history.points | numeric, nullable=NO |
| academic.grade_history.reason | text, nullable=YES |
| academic.grade_history.revision | integer, nullable=NO |
| academic.grade_history.version | uuid, nullable=NO |
| academic.questions.answer_key | jsonb, nullable=YES |
| academic.questions.kind | text, nullable=NO |
| academic.questions.options | jsonb, nullable=NO |
| academic.questions.ordinal | integer, nullable=NO |
| academic.questions.points | numeric, nullable=NO |
| academic.questions.prompt | text, nullable=NO |
| academic.questions.scoring | text, nullable=NO |
| academic.questions.version | uuid, nullable=NO |
| academic.releases.actor | uuid, nullable=NO |
| academic.releases.at | timestamp with time zone, nullable=NO |
| academic.releases.attempt | uuid, nullable=NO |
| academic.releases.details | jsonb, nullable=NO |
| academic.releases.maximum | numeric, nullable=NO |
| academic.releases.passed | boolean, nullable=NO |
| academic.releases.revision | integer, nullable=NO |
| academic.releases.score | numeric, nullable=NO |
| academic.rosters.student | uuid, nullable=NO |
| academic.rosters.version | uuid, nullable=NO |
| academic.scopes.actor | uuid, nullable=NO |
| academic.scopes.course | uuid, nullable=NO |
| academic.scopes.permission | text, nullable=NO |
| academic.versions.attempt_limit | integer, nullable=NO |
| academic.versions.closes_at | timestamp with time zone, nullable=NO |
| academic.versions.duration_seconds | integer, nullable=NO |
| academic.versions.exam | uuid, nullable=NO |
| academic.versions.id | uuid, nullable=NO |
| academic.versions.instructions | text, nullable=NO |
| academic.versions.opens_at | timestamp with time zone, nullable=NO |
| academic.versions.pass_percent | numeric, nullable=NO |
| academic.versions.revision | integer, nullable=NO |
| academic.versions.roster_frozen_at | timestamp with time zone, nullable=YES |
| academic.versions.state | text, nullable=NO |
| academic.versions.title | text, nullable=NO |
| finance.agreements.course | uuid, nullable=NO |
| finance.agreements.created_by | uuid, nullable=NO |
| finance.agreements.ends_at | timestamp with time zone, nullable=YES |
| finance.agreements.fixed_minor | bigint, nullable=YES |
| finance.agreements.group_id | uuid, nullable=YES |
| finance.agreements.id | uuid, nullable=NO |
| finance.agreements.mode | text, nullable=NO |
| finance.agreements.share_bps | integer, nullable=YES |
| finance.agreements.starts_at | timestamp with time zone, nullable=NO |
| finance.agreements.teacher | uuid, nullable=NO |
| finance.audit.action | text, nullable=NO |
| finance.audit.actor | uuid, nullable=NO |
| finance.audit.current_value | jsonb, nullable=YES |
| finance.audit.id | bigint, nullable=NO |
| finance.audit.prior | jsonb, nullable=YES |
| finance.audit.reason | text, nullable=NO |
| finance.audit.recorded_at | timestamp with time zone, nullable=NO |
| finance.audit.target | uuid, nullable=NO |
| finance.claims.confirmed_at | timestamp with time zone, nullable=YES |
| finance.claims.confirmed_by | uuid, nullable=YES |
| finance.claims.created_at | timestamp with time zone, nullable=NO |
| finance.claims.id | uuid, nullable=NO |
| finance.claims.method | uuid, nullable=YES |
| finance.claims.order_id | uuid, nullable=NO |
| finance.claims.receipt_key | text, nullable=YES |
| finance.claims.reference_code | text, nullable=NO |
| finance.claims.request_id | uuid, nullable=NO |
| finance.claims.reviewed_by | uuid, nullable=YES |
| finance.claims.state | text, nullable=NO |
| finance.claims.submitted_by | uuid, nullable=NO |
| finance.coupons.code | text, nullable=NO |
| finance.coupons.enabled | boolean, nullable=NO |
| finance.coupons.ends_at | timestamp with time zone, nullable=NO |
| finance.coupons.fixed_minor | bigint, nullable=YES |
| finance.coupons.id | uuid, nullable=NO |
| finance.coupons.maximum_uses | integer, nullable=NO |
| finance.coupons.offer | uuid, nullable=NO |
| finance.coupons.per_payer | integer, nullable=NO |
| finance.coupons.percent_bps | integer, nullable=YES |
| finance.coupons.restricted_payer | uuid, nullable=YES |
| finance.coupons.starts_at | timestamp with time zone, nullable=NO |
| finance.delegations.actor | uuid, nullable=NO |
| finance.delegations.course | uuid, nullable=NO |
| finance.delegations.permission | text, nullable=NO |
| finance.earnings.agreement | uuid, nullable=NO |
| finance.earnings.amount_minor | bigint, nullable=NO |
| finance.earnings.approved_at | timestamp with time zone, nullable=YES |
| finance.earnings.approved_by | uuid, nullable=YES |
| finance.earnings.id | uuid, nullable=NO |
| finance.earnings.order_id | uuid, nullable=YES |
| finance.earnings.requested_by | uuid, nullable=NO |
| finance.earnings.session_id | uuid, nullable=YES |
| finance.earnings.teacher | uuid, nullable=NO |
| finance.entitlements.course | uuid, nullable=NO |
| finance.entitlements.ends_at | timestamp with time zone, nullable=NO |
| finance.entitlements.grace_ends_at | timestamp with time zone, nullable=NO |
| finance.entitlements.group_id | uuid, nullable=YES |
| finance.entitlements.order_id | uuid, nullable=NO |
| finance.entitlements.revoked_at | timestamp with time zone, nullable=YES |
| finance.entitlements.starts_at | timestamp with time zone, nullable=NO |
| finance.entitlements.student | uuid, nullable=NO |
| finance.entitlements.suspended_at | timestamp with time zone, nullable=YES |
| finance.expenses.actor | uuid, nullable=NO |
| finance.expenses.course | uuid, nullable=NO |
| finance.expenses.detail | text, nullable=NO |
| finance.expenses.group_id | uuid, nullable=YES |
| finance.expenses.id | uuid, nullable=NO |
| finance.expenses.request_id | uuid, nullable=NO |
| finance.flags.electronic_receipts | boolean, nullable=NO |
| finance.flags.id | boolean, nullable=NO |
| finance.legacy_access.course | uuid, nullable=YES |
| finance.legacy_access.granted_at | timestamp with time zone, nullable=NO |
| finance.legacy_access.group_id | uuid, nullable=YES |
| finance.legacy_access.student | uuid, nullable=YES |
| finance.managed_courses.course | uuid, nullable=NO |
| finance.managed_courses.enabled_at | timestamp with time zone, nullable=NO |
| finance.managed_courses.enabled_by | uuid, nullable=NO |
| finance.methods.account_scope | text, nullable=NO |
| finance.methods.enabled | boolean, nullable=NO |
| finance.methods.id | uuid, nullable=NO |
| finance.methods.instructions | text, nullable=NO |
| finance.methods.kind | text, nullable=NO |
| finance.methods.label | text, nullable=NO |
| finance.offers.access_not_before | timestamp with time zone, nullable=YES |
| finance.offers.available_from | timestamp with time zone, nullable=NO |
| finance.offers.available_until | timestamp with time zone, nullable=YES |
| finance.offers.course | uuid, nullable=NO |
| finance.offers.currency | text, nullable=NO |
| finance.offers.duration_days | integer, nullable=NO |
| finance.offers.grace_days | integer, nullable=NO |
| finance.offers.group_id | uuid, nullable=YES |
| finance.offers.id | uuid, nullable=NO |
| finance.offers.kind | text, nullable=NO |
| finance.offers.price_minor | bigint, nullable=NO |
| finance.offers.published_at | timestamp with time zone, nullable=YES |
| finance.offers.retired_at | timestamp with time zone, nullable=YES |
| finance.offers.title | text, nullable=NO |
| finance.orders.cancelled_at | timestamp with time zone, nullable=YES |
| finance.orders.coupon | uuid, nullable=YES |
| finance.orders.course | uuid, nullable=NO |
| finance.orders.created_at | timestamp with time zone, nullable=NO |
| finance.orders.currency | text, nullable=NO |
| finance.orders.discount_minor | bigint, nullable=NO |
| finance.orders.group_id | uuid, nullable=YES |
| finance.orders.id | uuid, nullable=NO |
| finance.orders.offer | uuid, nullable=NO |
| finance.orders.payable_minor | bigint, nullable=YES |
| finance.orders.payer | uuid, nullable=NO |
| finance.orders.price_minor | bigint, nullable=NO |
| finance.orders.renewal_of | uuid, nullable=YES |
| finance.orders.request_id | uuid, nullable=NO |
| finance.orders.student | uuid, nullable=NO |
| finance.orders.terms | jsonb, nullable=NO |
| finance.payouts.amount_minor | bigint, nullable=NO |
| finance.payouts.approved_at | timestamp with time zone, nullable=NO |
| finance.payouts.approved_by | uuid, nullable=NO |
| finance.payouts.earning | uuid, nullable=NO |
| finance.payouts.id | uuid, nullable=NO |
| finance.payouts.reference_code | text, nullable=YES |
| finance.payouts.settled_at | timestamp with time zone, nullable=YES |
| finance.payouts.settled_by | uuid, nullable=YES |
| finance.postings.actor | uuid, nullable=NO |
| finance.postings.amount_minor | bigint, nullable=NO |
| finance.postings.course | uuid, nullable=YES |
| finance.postings.currency | text, nullable=NO |
| finance.postings.group_id | uuid, nullable=YES |
| finance.postings.id | bigint, nullable=NO |
| finance.postings.kind | text, nullable=NO |
| finance.postings.order_id | uuid, nullable=YES |
| finance.postings.posted_at | timestamp with time zone, nullable=NO |
| finance.postings.source | uuid, nullable=NO |
| finance.refunds.amount_minor | bigint, nullable=NO |
| finance.refunds.approved_at | timestamp with time zone, nullable=YES |
| finance.refunds.approved_by | uuid, nullable=YES |
| finance.refunds.claim | uuid, nullable=NO |
| finance.refunds.id | uuid, nullable=NO |
| finance.refunds.reason | text, nullable=NO |
| finance.refunds.request_id | uuid, nullable=NO |
| finance.refunds.requested_by | uuid, nullable=NO |
| finance.refunds.settled_at | timestamp with time zone, nullable=YES |
| finance.refunds.settled_by | uuid, nullable=YES |
| finance.refunds.settlement_reference | text, nullable=YES |
| public.account_roles.role_code | text, nullable=NO |
| public.account_roles.user_id | uuid, nullable=NO |
| public.chat_messages.attachment_key | text, nullable=YES |
| public.chat_messages.body | text, nullable=NO |
| public.chat_messages.client_request_id | uuid, nullable=YES |
| public.chat_messages.created_at | timestamp with time zone, nullable=NO |
| public.chat_messages.id | uuid, nullable=NO |
| public.chat_messages.sender_id | uuid, nullable=NO |
| public.chat_messages.thread_id | uuid, nullable=NO |
| public.chat_participants.last_read_message | uuid, nullable=YES |
| public.chat_participants.thread_id | uuid, nullable=NO |
| public.chat_participants.user_id | uuid, nullable=NO |
| public.chat_threads.counterpart_id | uuid, nullable=YES |
| public.chat_threads.course_id | uuid, nullable=YES |
| public.chat_threads.created_at | timestamp with time zone, nullable=NO |
| public.chat_threads.group_id | uuid, nullable=YES |
| public.chat_threads.id | uuid, nullable=NO |
| public.chat_threads.kind | text, nullable=NO |
| public.chat_threads.requester_id | uuid, nullable=YES |
| public.class_sessions.ends_at | timestamp with time zone, nullable=NO |
| public.class_sessions.group_id | uuid, nullable=NO |
| public.class_sessions.id | uuid, nullable=NO |
| public.class_sessions.starts_at | timestamp with time zone, nullable=NO |
| public.class_sessions.status | text, nullable=NO |
| public.class_sessions.teacher_id | uuid, nullable=NO |
| public.class_sessions.title | text, nullable=NO |
| public.course_assignment_submissions.assignment_id | uuid, nullable=NO |
| public.course_assignment_submissions.feedback | text, nullable=YES |
| public.course_assignment_submissions.response | text, nullable=NO |
| public.course_assignment_submissions.student_id | uuid, nullable=NO |
| public.course_assignment_submissions.submitted_at | timestamp with time zone, nullable=NO |
| public.course_assignments.course_id | uuid, nullable=NO |
| public.course_assignments.created_at | timestamp with time zone, nullable=NO |
| public.course_assignments.due_on | date, nullable=YES |
| public.course_assignments.id | uuid, nullable=NO |
| public.course_assignments.instructions | text, nullable=NO |
| public.course_assignments.title | text, nullable=NO |
| public.course_enrollment_review_audit.acknowledged_at | timestamp with time zone, nullable=YES |
| public.course_enrollment_review_audit.acknowledged_by | uuid, nullable=YES |
| public.course_enrollment_review_audit.acknowledgment_note | text, nullable=YES |
| public.course_enrollment_review_audit.course_id | uuid, nullable=YES |
| public.course_enrollment_review_audit.requester_id | uuid, nullable=YES |
| public.course_enrollment_review_audit.review_state | text, nullable=YES |
| public.course_enrollment_review_audit.reviewed_at | timestamp with time zone, nullable=YES |
| public.course_enrollment_review_audit.reviewed_by | uuid, nullable=YES |
| public.course_enrollment_review_audit.status | text, nullable=YES |
| public.course_enrollment_review_audit.student_id | uuid, nullable=YES |
| public.course_enrollment_review_events.actor_id | uuid, nullable=NO |
| public.course_enrollment_review_events.course_id | uuid, nullable=NO |
| public.course_enrollment_review_events.event_type | text, nullable=NO |
| public.course_enrollment_review_events.id | uuid, nullable=NO |
| public.course_enrollment_review_events.new_status | text, nullable=YES |
| public.course_enrollment_review_events.note | text, nullable=YES |
| public.course_enrollment_review_events.occurred_at | timestamp with time zone, nullable=NO |
| public.course_enrollment_review_events.previous_status | text, nullable=YES |
| public.course_enrollment_review_events.requester_id | uuid, nullable=NO |
| public.course_enrollments.course_id | uuid, nullable=NO |
| public.course_enrollments.created_at | timestamp with time zone, nullable=NO |
| public.course_enrollments.learner_name | text, nullable=NO |
| public.course_enrollments.requester_id | uuid, nullable=NO |
| public.course_enrollments.reviewed_at | timestamp with time zone, nullable=YES |
| public.course_enrollments.reviewed_by | uuid, nullable=YES |
| public.course_enrollments.status | text, nullable=NO |
| public.course_enrollments.student_id | uuid, nullable=YES |
| public.course_units.course_id | uuid, nullable=NO |
| public.course_units.id | uuid, nullable=NO |
| public.course_units.position | integer, nullable=NO |
| public.course_units.title | text, nullable=NO |
| public.courses.created_at | timestamp with time zone, nullable=NO |
| public.courses.description | text, nullable=NO |
| public.courses.grade_id | text, nullable=NO |
| public.courses.id | uuid, nullable=NO |
| public.courses.slug | text, nullable=NO |
| public.courses.status | text, nullable=NO |
| public.courses.subject_id | text, nullable=NO |
| public.courses.teacher_id | uuid, nullable=YES |
| public.courses.title | text, nullable=NO |
| public.courses.track | text, nullable=NO |
| public.grades.id | text, nullable=NO |
| public.grades.name | text, nullable=NO |
| public.grades.position | smallint, nullable=NO |
| public.grades.stage_id | text, nullable=NO |
| public.group_join_requests.created_at | timestamp with time zone, nullable=NO |
| public.group_join_requests.expires_at | timestamp with time zone, nullable=NO |
| public.group_join_requests.fee_minor | bigint, nullable=NO |
| public.group_join_requests.group_id | uuid, nullable=NO |
| public.group_join_requests.id | uuid, nullable=NO |
| public.group_join_requests.reviewed_at | timestamp with time zone, nullable=YES |
| public.group_join_requests.reviewed_by | uuid, nullable=YES |
| public.group_join_requests.status | text, nullable=NO |
| public.group_join_requests.student_id | uuid, nullable=NO |
| public.group_members.enrolled_at | timestamp with time zone, nullable=NO |
| public.group_members.group_id | uuid, nullable=NO |
| public.group_members.student_id | uuid, nullable=NO |
| public.group_payments.amount_minor | bigint, nullable=NO |
| public.group_payments.created_at | timestamp with time zone, nullable=NO |
| public.group_payments.currency | text, nullable=NO |
| public.group_payments.id | uuid, nullable=NO |
| public.group_payments.provider | text, nullable=NO |
| public.group_payments.provider_reference | text, nullable=NO |
| public.group_payments.request_id | uuid, nullable=NO |
| public.group_payments.status | text, nullable=NO |
| public.guardian_links.guardian_id | uuid, nullable=NO |
| public.guardian_links.student_id | uuid, nullable=NO |
| public.in_app_notifications.created_at | timestamp with time zone, nullable=NO |
| public.in_app_notifications.detail | text, nullable=YES |
| public.in_app_notifications.event_key | text, nullable=NO |
| public.in_app_notifications.event_type | text, nullable=NO |
| public.in_app_notifications.id | uuid, nullable=NO |
| public.in_app_notifications.learner_id | uuid, nullable=YES |
| public.in_app_notifications.read_at | timestamp with time zone, nullable=YES |
| public.in_app_notifications.recipient_id | uuid, nullable=NO |
| public.in_app_notifications.source_id | uuid, nullable=YES |
| public.in_app_notifications.thread_id | uuid, nullable=YES |
| public.learning_groups.active | boolean, nullable=NO |
| public.learning_groups.capacity | integer, nullable=NO |
| public.learning_groups.course_id | uuid, nullable=NO |
| public.learning_groups.created_at | timestamp with time zone, nullable=NO |
| public.learning_groups.fee_minor | bigint, nullable=NO |
| public.learning_groups.id | uuid, nullable=NO |
| public.learning_groups.name | text, nullable=NO |
| public.learning_groups.starts_at_local | time without time zone, nullable=NO |
| public.learning_groups.teacher_id | uuid, nullable=NO |
| public.learning_groups.timezone | text, nullable=NO |
| public.learning_groups.weekday | smallint, nullable=NO |
| public.lesson_completions.completed_at | timestamp with time zone, nullable=NO |
| public.lesson_completions.lesson_id | uuid, nullable=NO |
| public.lesson_completions.student_id | uuid, nullable=NO |
| public.lessons.body | text, nullable=NO |
| public.lessons.id | uuid, nullable=NO |
| public.lessons.position | integer, nullable=NO |
| public.lessons.title | text, nullable=NO |
| public.lessons.unit_id | uuid, nullable=NO |
| public.owner_account_activity.account_id | uuid, nullable=NO |
| public.owner_account_activity.actor_id | uuid, nullable=NO |
| public.owner_account_activity.after_value | text, nullable=NO |
| public.owner_account_activity.before_value | text, nullable=NO |
| public.owner_account_activity.created_at | timestamp with time zone, nullable=NO |
| public.owner_account_activity.id | bigint, nullable=NO |
| public.owner_account_activity.kind | text, nullable=NO |
| public.permissions.code | text, nullable=NO |
| public.permissions.label | text, nullable=NO |
| public.profiles.created_at | timestamp with time zone, nullable=NO |
| public.profiles.display_name | text, nullable=NO |
| public.profiles.status | text, nullable=NO |
| public.profiles.user_id | uuid, nullable=NO |
| public.role_permissions.permission_code | text, nullable=NO |
| public.role_permissions.role_code | text, nullable=NO |
| public.roles.code | text, nullable=NO |
| public.roles.label | text, nullable=NO |
| public.session_attendance.marked_at | timestamp with time zone, nullable=NO |
| public.session_attendance.marked_by | uuid, nullable=NO |
| public.session_attendance.session_id | uuid, nullable=NO |
| public.session_attendance.status | text, nullable=NO |
| public.session_attendance.student_id | uuid, nullable=NO |
| public.session_attendance_events.id | uuid, nullable=NO |
| public.session_attendance_events.marked_at | timestamp with time zone, nullable=NO |
| public.session_attendance_events.marked_by | uuid, nullable=NO |
| public.session_attendance_events.new_status | text, nullable=NO |
| public.session_attendance_events.previous_status | text, nullable=YES |
| public.session_attendance_events.session_id | uuid, nullable=NO |
| public.session_attendance_events.student_id | uuid, nullable=NO |
| public.session_roster_entries.display_name | text, nullable=NO |
| public.session_roster_entries.enrolled_at | timestamp with time zone, nullable=YES |
| public.session_roster_entries.session_id | uuid, nullable=NO |
| public.session_roster_entries.student_id | uuid, nullable=NO |
| public.session_roster_snapshots.captured_at | timestamp with time zone, nullable=NO |
| public.session_roster_snapshots.captured_by | uuid, nullable=YES |
| public.session_roster_snapshots.session_id | uuid, nullable=NO |
| public.session_roster_snapshots.source | text, nullable=NO |
| public.site_settings.demo_enabled | boolean, nullable=NO |
| public.site_settings.id | boolean, nullable=NO |
| public.site_settings.social_links | jsonb, nullable=NO |
| public.stages.id | text, nullable=NO |
| public.stages.name | text, nullable=NO |
| public.stages.position | smallint, nullable=NO |
| public.subjects.id | text, nullable=NO |
| public.subjects.name | text, nullable=NO |
| public.support_replies.author_id | uuid, nullable=NO |
| public.support_replies.body | text, nullable=NO |
| public.support_replies.client_request_id | uuid, nullable=YES |
| public.support_replies.created_at | timestamp with time zone, nullable=NO |
| public.support_replies.id | uuid, nullable=NO |
| public.support_replies.request_id | uuid, nullable=NO |
| public.support_request_activity.actor_id | uuid, nullable=NO |
| public.support_request_activity.created_at | timestamp with time zone, nullable=NO |
| public.support_request_activity.event_type | text, nullable=NO |
| public.support_request_activity.id | bigint, nullable=NO |
| public.support_request_activity.request_id | uuid, nullable=NO |
| public.support_request_activity.status | text, nullable=YES |
| public.support_requests.assigned_staff_id | uuid, nullable=YES |
| public.support_requests.client_request_id | uuid, nullable=YES |
| public.support_requests.contact_email | text, nullable=NO |
| public.support_requests.contact_name | text, nullable=NO |
| public.support_requests.created_at | timestamp with time zone, nullable=NO |
| public.support_requests.details | text, nullable=NO |
| public.support_requests.escalated_manager_id | uuid, nullable=YES |
| public.support_requests.id | uuid, nullable=NO |
| public.support_requests.requester_id | uuid, nullable=YES |
| public.support_requests.service_category | text, nullable=YES |
| public.support_requests.status | text, nullable=NO |
| public.support_requests.title | text, nullable=NO |
| public.teacher_applications.created_at | timestamp with time zone, nullable=NO |
| public.teacher_applications.details | jsonb, nullable=NO |
| public.teacher_applications.email | text, nullable=NO |
| public.teacher_applications.email_verified_at | timestamp with time zone, nullable=YES |
| public.teacher_applications.full_name | text, nullable=NO |
| public.teacher_applications.id | uuid, nullable=NO |
| public.teacher_applications.intro_video_key | text, nullable=YES |
| public.teacher_applications.requester_id | uuid, nullable=YES |
| public.teacher_applications.status | text, nullable=NO |
| public.teacher_applications.subject_id | text, nullable=NO |
| public.teacher_applications.teacher_user_id | uuid, nullable=YES |
| public.teacher_earnings.amount_minor | bigint, nullable=NO |
| public.teacher_earnings.approved_at | timestamp with time zone, nullable=NO |
| public.teacher_earnings.approved_by | uuid, nullable=NO |
| public.teacher_earnings.paid_at | timestamp with time zone, nullable=YES |
| public.teacher_earnings.session_id | uuid, nullable=NO |
| public.teacher_intake_challenges.actor_id | uuid, nullable=YES |
| public.teacher_intake_challenges.application_id | uuid, nullable=YES |
| public.teacher_intake_challenges.consumed_at | timestamp with time zone, nullable=YES |
| public.teacher_intake_challenges.created_at | timestamp with time zone, nullable=NO |
| public.teacher_intake_challenges.email_hash | text, nullable=YES |
| public.teacher_intake_challenges.expires_at | timestamp with time zone, nullable=NO |
| public.teacher_intake_challenges.id | uuid, nullable=NO |
| public.teacher_intake_challenges.ip_hash | text, nullable=NO |
| public.teacher_intake_challenges.purpose | text, nullable=NO |
| public.teacher_intake_rate_limits.attempt_count | integer, nullable=NO |
| public.teacher_intake_rate_limits.scope | text, nullable=NO |
| public.teacher_intake_rate_limits.subject_key | text, nullable=NO |
| public.teacher_intake_rate_limits.window_started_at | timestamp with time zone, nullable=NO |
| public.teacher_profiles.bio | text, nullable=YES |
| public.teacher_profiles.experience_years | smallint, nullable=YES |
| public.teacher_profiles.full_name | text, nullable=NO |
| public.teacher_profiles.intro_video_key | text, nullable=YES |
| public.teacher_profiles.onboarding_details | jsonb, nullable=NO |
| public.teacher_profiles.portrait_path | text, nullable=YES |
| public.teacher_profiles.qualification | text, nullable=YES |
| public.teacher_profiles.session_rate_minor | bigint, nullable=YES |
| public.teacher_profiles.subject_id | text, nullable=NO |
| public.teacher_profiles.user_id | uuid, nullable=NO |

## constraint entries (360)

| Name | Details |
|---|---|
| academic.accommodations.accommodations_exam_fkey | FOREIGN KEY (exam) REFERENCES academic.exams(id) |
| academic.accommodations.accommodations_extra_attempts_check | CHECK ((extra_attempts >= 0)) |
| academic.accommodations.accommodations_pkey | PRIMARY KEY (exam, student) |
| academic.accommodations.accommodations_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| academic.answer_reviews.answer_reviews_exam_fkey | FOREIGN KEY (exam) REFERENCES academic.exams(id) |
| academic.answer_reviews.answer_reviews_pkey | PRIMARY KEY (exam) |
| academic.answers.answers_attempt_version_fkey | FOREIGN KEY (attempt, version) REFERENCES academic.attempts(id, version) |
| academic.answers.answers_pkey | PRIMARY KEY (attempt, ordinal) |
| academic.answers.answers_sequence_check | CHECK ((sequence > 0)) |
| academic.answers.answers_version_ordinal_fkey | FOREIGN KEY (version, ordinal) REFERENCES academic.questions(version, ordinal) |
| academic.attempts.attempts_check | CHECK ((deadline > started_at)) |
| academic.attempts.attempts_exam_fkey | FOREIGN KEY (exam) REFERENCES academic.exams(id) |
| academic.attempts.attempts_id_version_key | UNIQUE (id, version) |
| academic.attempts.attempts_pkey | PRIMARY KEY (id) |
| academic.attempts.attempts_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| academic.attempts.attempts_version_fkey | FOREIGN KEY (version) REFERENCES academic.versions(id) |
| academic.audit.audit_pkey | PRIMARY KEY (id) |
| academic.bank.bank_author_fkey | FOREIGN KEY (author) REFERENCES profiles(user_id) |
| academic.bank.bank_pkey | PRIMARY KEY (id) |
| academic.bank.bank_questions_check | CHECK ((jsonb_typeof(questions) = 'array'::text)) |
| academic.bank.bank_title_check | CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 160))) |
| academic.exams.exams_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| academic.exams.exams_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| academic.exams.exams_pkey | PRIMARY KEY (id) |
| academic.grade_history.grade_history_attempt_version_fkey | FOREIGN KEY (attempt, version) REFERENCES academic.attempts(id, version) |
| academic.grade_history.grade_history_pkey | PRIMARY KEY (attempt, ordinal, revision) |
| academic.grade_history.grade_history_points_check | CHECK ((points >= (0)::numeric)) |
| academic.grade_history.grade_history_revision_check | CHECK ((revision > 0)) |
| academic.grade_history.grade_history_version_ordinal_fkey | FOREIGN KEY (version, ordinal) REFERENCES academic.questions(version, ordinal) |
| academic.questions.questions_check | CHECK ((((kind = ANY (ARRAY['single'::text, 'boolean'::text])) AND (scoring = 'exact'::text)) OR ((kind = 'multiple'::text) AND (scoring = ANY (ARRAY['exact'::text, 'partial'::text]))) OR ((kind = 'short'::text) AND (scoring = ANY (ARRAY['exact'::text, 'manual'::text]))) OR ((kind = 'essay'::text) AND (scoring = 'manual'::text)))) |
| academic.questions.questions_check1 | CHECK ((((scoring = 'manual'::text) AND (answer_key IS NULL)) OR ((scoring <> 'manual'::text) AND (answer_key IS NOT NULL)))) |
| academic.questions.questions_kind_check | CHECK ((kind = ANY (ARRAY['single'::text, 'boolean'::text, 'multiple'::text, 'short'::text, 'essay'::text]))) |
| academic.questions.questions_options_check | CHECK ((jsonb_typeof(options) = 'array'::text)) |
| academic.questions.questions_ordinal_check | CHECK ((ordinal > 0)) |
| academic.questions.questions_pkey | PRIMARY KEY (version, ordinal) |
| academic.questions.questions_points_check | CHECK (((points >= 0.01) AND (points <= 99999999.99))) |
| academic.questions.questions_prompt_check | CHECK ((length(TRIM(BOTH FROM prompt)) > 0)) |
| academic.questions.questions_scoring_check | CHECK ((scoring = ANY (ARRAY['exact'::text, 'partial'::text, 'manual'::text]))) |
| academic.questions.questions_version_fkey | FOREIGN KEY (version) REFERENCES academic.versions(id) |
| academic.releases.releases_attempt_fkey | FOREIGN KEY (attempt) REFERENCES academic.attempts(id) |
| academic.releases.releases_check | CHECK (((maximum > (0)::numeric) AND ((score >= (0)::numeric) AND (score <= maximum)))) |
| academic.releases.releases_pkey | PRIMARY KEY (attempt, revision) |
| academic.releases.releases_revision_check | CHECK ((revision > 0)) |
| academic.rosters.rosters_pkey | PRIMARY KEY (version, student) |
| academic.rosters.rosters_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| academic.rosters.rosters_version_fkey | FOREIGN KEY (version) REFERENCES academic.versions(id) |
| academic.scopes.scopes_actor_fkey | FOREIGN KEY (actor) REFERENCES profiles(user_id) |
| academic.scopes.scopes_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| academic.scopes.scopes_permission_check | CHECK ((permission = ANY (ARRAY['admin'::text, 'manager'::text]))) |
| academic.scopes.scopes_pkey | PRIMARY KEY (actor, course, permission) |
| academic.versions.versions_attempt_limit_check | CHECK ((attempt_limit > 0)) |
| academic.versions.versions_check | CHECK ((closes_at > opens_at)) |
| academic.versions.versions_duration_seconds_check | CHECK ((duration_seconds > 0)) |
| academic.versions.versions_exam_fkey | FOREIGN KEY (exam) REFERENCES academic.exams(id) |
| academic.versions.versions_exam_revision_key | UNIQUE (exam, revision) |
| academic.versions.versions_pass_percent_check | CHECK (((pass_percent >= (0)::numeric) AND (pass_percent <= (100)::numeric))) |
| academic.versions.versions_pkey | PRIMARY KEY (id) |
| academic.versions.versions_revision_check | CHECK ((revision > 0)) |
| academic.versions.versions_state_check | CHECK ((state = ANY (ARRAY['draft'::text, 'published'::text, 'closed'::text, 'archived'::text]))) |
| academic.versions.versions_title_check | CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 160))) |
| finance.agreements.agreements_check | CHECK ((((mode = 'fixed'::text) AND (fixed_minor IS NOT NULL) AND (share_bps IS NULL)) OR ((mode = 'share'::text) AND (fixed_minor IS NULL) AND (share_bps IS NOT NULL)))) |
| finance.agreements.agreements_check1 | CHECK (((ends_at IS NULL) OR (ends_at > starts_at))) |
| finance.agreements.agreements_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.agreements.agreements_fixed_minor_check | CHECK (((fixed_minor >= 1) AND (fixed_minor <= '999999999999'::bigint))) |
| finance.agreements.agreements_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.agreements.agreements_mode_check | CHECK ((mode = ANY (ARRAY['fixed'::text, 'share'::text]))) |
| finance.agreements.agreements_pkey | PRIMARY KEY (id) |
| finance.agreements.agreements_share_bps_check | CHECK (((share_bps >= 1) AND (share_bps <= 10000))) |
| finance.agreements.agreements_teacher_fkey | FOREIGN KEY (teacher) REFERENCES profiles(user_id) |
| finance.audit.audit_pkey | PRIMARY KEY (id) |
| finance.claims.claims_confirmed_by_fkey | FOREIGN KEY (confirmed_by) REFERENCES profiles(user_id) |
| finance.claims.claims_method_fkey | FOREIGN KEY (method) REFERENCES finance.methods(id) |
| finance.claims.claims_order_id_fkey | FOREIGN KEY (order_id) REFERENCES finance.orders(id) |
| finance.claims.claims_pkey | PRIMARY KEY (id) |
| finance.claims.claims_reference_code_check | CHECK (((length(reference_code) >= 2) AND (length(reference_code) <= 100))) |
| finance.claims.claims_reviewed_by_fkey | FOREIGN KEY (reviewed_by) REFERENCES profiles(user_id) |
| finance.claims.claims_state_check | CHECK ((state = ANY (ARRAY['pending'::text, 'under_review'::text, 'confirmed'::text, 'rejected'::text]))) |
| finance.claims.claims_submitted_by_fkey | FOREIGN KEY (submitted_by) REFERENCES profiles(user_id) |
| finance.claims.claims_submitted_by_request_id_key | UNIQUE (submitted_by, request_id) |
| finance.coupons.coupons_check | CHECK (((fixed_minor IS NULL) <> (percent_bps IS NULL))) |
| finance.coupons.coupons_check1 | CHECK ((ends_at > starts_at)) |
| finance.coupons.coupons_code_check | CHECK ((code ~ '^[A-Z0-9_-]{2,40}$'::text)) |
| finance.coupons.coupons_fixed_minor_check | CHECK ((fixed_minor >= 0)) |
| finance.coupons.coupons_maximum_uses_check | CHECK ((maximum_uses > 0)) |
| finance.coupons.coupons_offer_code_key | UNIQUE (offer, code) |
| finance.coupons.coupons_offer_fkey | FOREIGN KEY (offer) REFERENCES finance.offers(id) |
| finance.coupons.coupons_per_payer_check | CHECK ((per_payer > 0)) |
| finance.coupons.coupons_percent_bps_check | CHECK (((percent_bps >= 1) AND (percent_bps <= 10000))) |
| finance.coupons.coupons_pkey | PRIMARY KEY (id) |
| finance.coupons.coupons_restricted_payer_fkey | FOREIGN KEY (restricted_payer) REFERENCES profiles(user_id) |
| finance.delegations.delegations_actor_fkey | FOREIGN KEY (actor) REFERENCES profiles(user_id) |
| finance.delegations.delegations_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.delegations.delegations_permission_check | CHECK ((permission = ANY (ARRAY['offers'::text, 'review'::text, 'confirm'::text, 'discounts'::text, 'refunds'::text, 'report'::text, 'expenses'::text, 'compensation'::text, 'payouts'::text, 'accounting'::text]))) |
| finance.delegations.delegations_pkey | PRIMARY KEY (actor, course, permission) |
| finance.earnings.earnings_agreement_fkey | FOREIGN KEY (agreement) REFERENCES finance.agreements(id) |
| finance.earnings.earnings_amount_minor_check | CHECK ((amount_minor >= 0)) |
| finance.earnings.earnings_check | CHECK (((order_id IS NULL) <> (session_id IS NULL))) |
| finance.earnings.earnings_order_id_fkey | FOREIGN KEY (order_id) REFERENCES finance.orders(id) |
| finance.earnings.earnings_pkey | PRIMARY KEY (id) |
| finance.earnings.earnings_session_id_fkey | FOREIGN KEY (session_id) REFERENCES class_sessions(id) |
| finance.earnings.earnings_teacher_fkey | FOREIGN KEY (teacher) REFERENCES profiles(user_id) |
| finance.earnings.earnings_teacher_order_id_session_id_key | UNIQUE NULLS NOT DISTINCT (teacher, order_id, session_id) |
| finance.entitlements.entitlements_check | CHECK (((starts_at < ends_at) AND (ends_at <= grace_ends_at))) |
| finance.entitlements.entitlements_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.entitlements.entitlements_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.entitlements.entitlements_order_id_fkey | FOREIGN KEY (order_id) REFERENCES finance.orders(id) |
| finance.entitlements.entitlements_pkey | PRIMARY KEY (order_id) |
| finance.entitlements.entitlements_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| finance.expenses.expenses_actor_request_id_key | UNIQUE (actor, request_id) |
| finance.expenses.expenses_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.expenses.expenses_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.expenses.expenses_pkey | PRIMARY KEY (id) |
| finance.flags.flags_id_check | CHECK (id) |
| finance.flags.flags_pkey | PRIMARY KEY (id) |
| finance.legacy_access.legacy_access_course_fkey | FOREIGN KEY (course) REFERENCES finance.managed_courses(course) |
| finance.legacy_access.legacy_access_course_student_group_id_key | UNIQUE NULLS NOT DISTINCT (course, student, group_id) |
| finance.legacy_access.legacy_access_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.legacy_access.legacy_access_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| finance.managed_courses.managed_courses_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.managed_courses.managed_courses_pkey | PRIMARY KEY (course) |
| finance.methods.methods_account_scope_check | CHECK (((length(TRIM(BOTH FROM account_scope)) >= 1) AND (length(TRIM(BOTH FROM account_scope)) <= 100))) |
| finance.methods.methods_kind_account_scope_key | UNIQUE (kind, account_scope) |
| finance.methods.methods_kind_check | CHECK ((kind = ANY (ARRAY['bank'::text, 'instapay'::text, 'wallet'::text, 'cash'::text]))) |
| finance.methods.methods_label_check | CHECK (((length(TRIM(BOTH FROM label)) >= 1) AND (length(TRIM(BOTH FROM label)) <= 100))) |
| finance.methods.methods_pkey | PRIMARY KEY (id) |
| finance.offers.offers_check | CHECK (((price_minor = 0) = (kind = 'free'::text))) |
| finance.offers.offers_check1 | CHECK (((available_until IS NULL) OR (available_until > available_from))) |
| finance.offers.offers_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.offers.offers_currency_check | CHECK ((currency = 'EGP'::text)) |
| finance.offers.offers_duration_days_check | CHECK (((duration_days >= 1) AND (duration_days <= 3650))) |
| finance.offers.offers_grace_days_check | CHECK (((grace_days >= 0) AND (grace_days <= 365))) |
| finance.offers.offers_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.offers.offers_kind_check | CHECK ((kind = ANY (ARRAY['single'::text, 'monthly'::text, 'term'::text, 'annual'::text, 'free'::text]))) |
| finance.offers.offers_pkey | PRIMARY KEY (id) |
| finance.offers.offers_price_minor_check | CHECK (((price_minor >= 0) AND (price_minor <= '999999999999'::bigint))) |
| finance.offers.offers_title_check | CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 160))) |
| finance.orders.orders_check | CHECK (((discount_minor >= 0) AND (discount_minor <= price_minor))) |
| finance.orders.orders_coupon_fkey | FOREIGN KEY (coupon) REFERENCES finance.coupons(id) |
| finance.orders.orders_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.orders.orders_currency_check | CHECK ((currency = 'EGP'::text)) |
| finance.orders.orders_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.orders.orders_offer_fkey | FOREIGN KEY (offer) REFERENCES finance.offers(id) |
| finance.orders.orders_payer_fkey | FOREIGN KEY (payer) REFERENCES profiles(user_id) |
| finance.orders.orders_payer_request_id_key | UNIQUE (payer, request_id) |
| finance.orders.orders_pkey | PRIMARY KEY (id) |
| finance.orders.orders_price_minor_check | CHECK ((price_minor >= 0)) |
| finance.orders.orders_renewal_of_fkey | FOREIGN KEY (renewal_of) REFERENCES finance.orders(id) |
| finance.orders.orders_student_fkey | FOREIGN KEY (student) REFERENCES profiles(user_id) |
| finance.payouts.payouts_amount_minor_check | CHECK ((amount_minor > 0)) |
| finance.payouts.payouts_earning_fkey | FOREIGN KEY (earning) REFERENCES finance.earnings(id) |
| finance.payouts.payouts_earning_key | UNIQUE (earning) |
| finance.payouts.payouts_pkey | PRIMARY KEY (id) |
| finance.payouts.payouts_reference_code_key | UNIQUE (reference_code) |
| finance.postings.postings_amount_minor_check | CHECK ((amount_minor <> 0)) |
| finance.postings.postings_course_fkey | FOREIGN KEY (course) REFERENCES courses(id) |
| finance.postings.postings_currency_check | CHECK ((currency = 'EGP'::text)) |
| finance.postings.postings_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| finance.postings.postings_kind_check | CHECK ((kind = ANY (ARRAY['collection'::text, 'discount'::text, 'refund'::text, 'earning'::text, 'earning_adjustment'::text, 'payout'::text, 'expense'::text, 'adjustment'::text, 'revenue_recognized'::text]))) |
| finance.postings.postings_kind_source_key | UNIQUE (kind, source) |
| finance.postings.postings_order_id_fkey | FOREIGN KEY (order_id) REFERENCES finance.orders(id) |
| finance.postings.postings_pkey | PRIMARY KEY (id) |
| finance.refunds.refunds_amount_minor_check | CHECK ((amount_minor > 0)) |
| finance.refunds.refunds_approved_by_fkey | FOREIGN KEY (approved_by) REFERENCES profiles(user_id) |
| finance.refunds.refunds_claim_fkey | FOREIGN KEY (claim) REFERENCES finance.claims(id) |
| finance.refunds.refunds_pkey | PRIMARY KEY (id) |
| finance.refunds.refunds_requested_by_fkey | FOREIGN KEY (requested_by) REFERENCES profiles(user_id) |
| finance.refunds.refunds_requested_by_request_id_key | UNIQUE (requested_by, request_id) |
| finance.refunds.refunds_settled_by_fkey | FOREIGN KEY (settled_by) REFERENCES profiles(user_id) |
| public.account_roles.account_roles_pkey | PRIMARY KEY (user_id, role_code) |
| public.account_roles.account_roles_role_code_fkey | FOREIGN KEY (role_code) REFERENCES roles(code) |
| public.account_roles.account_roles_user_id_fkey | FOREIGN KEY (user_id) REFERENCES profiles(user_id) ON DELETE CASCADE |
| public.chat_messages.chat_messages_check | CHECK (((btrim(body) <> ''::text) OR (attachment_key IS NOT NULL))) |
| public.chat_messages.chat_messages_pkey | PRIMARY KEY (id) |
| public.chat_messages.chat_messages_sender_id_fkey | FOREIGN KEY (sender_id) REFERENCES profiles(user_id) |
| public.chat_messages.chat_messages_text_only_check | CHECK (((attachment_key IS NULL) AND ((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000)))) |
| public.chat_messages.chat_messages_thread_id_fkey | FOREIGN KEY (thread_id) REFERENCES chat_threads(id) |
| public.chat_participants.chat_participants_last_read_message_fkey | FOREIGN KEY (last_read_message) REFERENCES chat_messages(id) |
| public.chat_participants.chat_participants_pkey | PRIMARY KEY (thread_id, user_id) |
| public.chat_participants.chat_participants_thread_id_fkey | FOREIGN KEY (thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE |
| public.chat_participants.chat_participants_user_id_fkey | FOREIGN KEY (user_id) REFERENCES profiles(user_id) |
| public.chat_threads.chat_threads_counterpart_id_fkey | FOREIGN KEY (counterpart_id) REFERENCES profiles(user_id) |
| public.chat_threads.chat_threads_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) |
| public.chat_threads.chat_threads_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| public.chat_threads.chat_threads_group_id_key | UNIQUE (group_id) |
| public.chat_threads.chat_threads_pkey | PRIMARY KEY (id) |
| public.chat_threads.chat_threads_requester_id_fkey | FOREIGN KEY (requester_id) REFERENCES profiles(user_id) |
| public.chat_threads.messaging_thread_scope | CHECK ((((kind = 'group'::text) AND (group_id IS NOT NULL) AND (course_id IS NULL) AND (requester_id IS NULL) AND (counterpart_id IS NULL)) OR ((kind = 'academic'::text) AND (group_id IS NULL) AND (course_id IS NOT NULL) AND (requester_id IS NOT NULL) AND (counterpart_id IS NOT NULL) AND (requester_id <> counterpart_id)) OR ((kind = 'administration'::text) AND (group_id IS NULL) AND (course_id IS NULL) AND (requester_id IS NOT NULL) AND (requester_id IS DISTINCT FROM counterpart_id)))) |
| public.class_sessions.class_sessions_check | CHECK ((ends_at > starts_at)) |
| public.class_sessions.class_sessions_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| public.class_sessions.class_sessions_pkey | PRIMARY KEY (id) |
| public.class_sessions.class_sessions_status_check | CHECK ((status = ANY (ARRAY['scheduled'::text, 'completed'::text, 'cancelled'::text]))) |
| public.class_sessions.class_sessions_teacher_id_fkey | FOREIGN KEY (teacher_id) REFERENCES teacher_profiles(user_id) |
| public.course_assignment_submissions.course_assignment_submissions_assignment_id_fkey | FOREIGN KEY (assignment_id) REFERENCES course_assignments(id) ON DELETE RESTRICT |
| public.course_assignment_submissions.course_assignment_submissions_feedback_check | CHECK (((length(btrim(feedback)) >= 1) AND (length(btrim(feedback)) <= 5000))) |
| public.course_assignment_submissions.course_assignment_submissions_pkey | PRIMARY KEY (assignment_id, student_id) |
| public.course_assignment_submissions.course_assignment_submissions_response_check | CHECK (((length(btrim(response)) >= 1) AND (length(btrim(response)) <= 10000))) |
| public.course_assignment_submissions.course_assignment_submissions_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_assignments.course_assignments_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE |
| public.course_assignments.course_assignments_instructions_check | CHECK (((length(btrim(instructions)) >= 5) AND (length(btrim(instructions)) <= 5000))) |
| public.course_assignments.course_assignments_pkey | PRIMARY KEY (id) |
| public.course_assignments.course_assignments_title_check | CHECK (((length(btrim(title)) >= 3) AND (length(btrim(title)) <= 160))) |
| public.course_enrollment_review_events.course_enrollment_review_events_actor_id_fkey | FOREIGN KEY (actor_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_enrollment_review_events.course_enrollment_review_events_check | CHECK ((((event_type = 'reviewed'::text) AND (previous_status IS NOT NULL) AND (new_status IS NOT NULL) AND (previous_status = 'pending'::text) AND (new_status = ANY (ARRAY['active'::text, 'declined'::text])) AND (note IS NULL)) OR ((event_type = 'legacy_acknowledged'::text) AND (previous_status = ANY (ARRAY['active'::text, 'declined'::text])) AND (new_status IS NULL)))) |
| public.course_enrollment_review_events.course_enrollment_review_events_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT |
| public.course_enrollment_review_events.course_enrollment_review_events_event_type_check | CHECK ((event_type = ANY (ARRAY['reviewed'::text, 'legacy_acknowledged'::text]))) |
| public.course_enrollment_review_events.course_enrollment_review_events_new_status_check | CHECK ((new_status = ANY (ARRAY['active'::text, 'declined'::text]))) |
| public.course_enrollment_review_events.course_enrollment_review_events_note_check | CHECK (((note IS NULL) OR ((char_length(btrim(note)) >= 1) AND (char_length(btrim(note)) <= 1000)))) |
| public.course_enrollment_review_events.course_enrollment_review_events_pkey | PRIMARY KEY (id) |
| public.course_enrollment_review_events.course_enrollment_review_events_previous_status_check | CHECK ((previous_status = ANY (ARRAY['pending'::text, 'active'::text, 'declined'::text]))) |
| public.course_enrollment_review_events.course_enrollment_review_events_requester_id_fkey | FOREIGN KEY (requester_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_enrollments.course_enrollments_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT |
| public.course_enrollments.course_enrollments_learner_name_check | CHECK (((char_length(btrim(learner_name)) >= 2) AND (char_length(btrim(learner_name)) <= 100))) |
| public.course_enrollments.course_enrollments_pkey | PRIMARY KEY (requester_id, course_id) |
| public.course_enrollments.course_enrollments_requester_id_fkey | FOREIGN KEY (requester_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_enrollments.course_enrollments_reviewed_by_fkey | FOREIGN KEY (reviewed_by) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_enrollments.course_enrollments_status_check | CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'declined'::text]))) |
| public.course_enrollments.course_enrollments_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.course_units.course_units_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE |
| public.course_units.course_units_course_id_position_key | UNIQUE (course_id, "position") |
| public.course_units.course_units_pkey | PRIMARY KEY (id) |
| public.course_units.course_units_position_check | CHECK (("position" > 0)) |
| public.courses.courses_description_length_check | CHECK ((char_length(description) <= 3000)) |
| public.courses.courses_grade_id_fkey | FOREIGN KEY (grade_id) REFERENCES grades(id) |
| public.courses.courses_pkey | PRIMARY KEY (id) |
| public.courses.courses_slug_key | UNIQUE (slug) |
| public.courses.courses_status_check | CHECK ((status = ANY (ARRAY['draft'::text, 'review'::text, 'published'::text, 'archived'::text]))) |
| public.courses.courses_subject_id_fkey | FOREIGN KEY (subject_id) REFERENCES subjects(id) |
| public.courses.courses_teacher_id_fkey | FOREIGN KEY (teacher_id) REFERENCES teacher_profiles(user_id) ON DELETE SET NULL |
| public.courses.courses_title_check | CHECK ((btrim(title) <> ''::text)) |
| public.courses.courses_title_length_check | CHECK (((char_length(btrim(title)) >= 3) AND (char_length(btrim(title)) <= 160))) |
| public.courses.courses_track_check | CHECK ((track = ANY (ARRAY['arabic'::text, 'languages'::text]))) |
| public.grades.grades_pkey | PRIMARY KEY (id) |
| public.grades.grades_position_check | CHECK (("position" > 0)) |
| public.grades.grades_stage_id_fkey | FOREIGN KEY (stage_id) REFERENCES stages(id) |
| public.grades.grades_stage_id_position_key | UNIQUE (stage_id, "position") |
| public.group_join_requests.group_join_requests_check | CHECK ((expires_at > created_at)) |
| public.group_join_requests.group_join_requests_check1 | CHECK ((((status = ANY (ARRAY['approved'::text, 'rejected'::text])) AND (reviewed_at IS NOT NULL) AND (reviewed_by IS NOT NULL)) OR ((status <> ALL (ARRAY['approved'::text, 'rejected'::text])) AND (reviewed_at IS NULL) AND (reviewed_by IS NULL)))) |
| public.group_join_requests.group_join_requests_fee_minor_check | CHECK ((fee_minor >= 0)) |
| public.group_join_requests.group_join_requests_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| public.group_join_requests.group_join_requests_pkey | PRIMARY KEY (id) |
| public.group_join_requests.group_join_requests_reviewed_by_fkey | FOREIGN KEY (reviewed_by) REFERENCES profiles(user_id) |
| public.group_join_requests.group_join_requests_status_check | CHECK ((status = ANY (ARRAY['reserved'::text, 'expired'::text, 'paid'::text, 'approved'::text, 'rejected'::text]))) |
| public.group_join_requests.group_join_requests_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) |
| public.group_members.group_members_group_id_fkey | FOREIGN KEY (group_id) REFERENCES learning_groups(id) |
| public.group_members.group_members_pkey | PRIMARY KEY (group_id, student_id) |
| public.group_members.group_members_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) |
| public.group_payments.group_payments_amount_minor_check | CHECK ((amount_minor >= 0)) |
| public.group_payments.group_payments_currency_check | CHECK ((currency = 'EGP'::text)) |
| public.group_payments.group_payments_pkey | PRIMARY KEY (id) |
| public.group_payments.group_payments_provider_provider_reference_key | UNIQUE (provider, provider_reference) |
| public.group_payments.group_payments_request_id_fkey | FOREIGN KEY (request_id) REFERENCES group_join_requests(id) |
| public.group_payments.group_payments_status_check | CHECK ((status = ANY (ARRAY['pending'::text, 'succeeded'::text, 'failed'::text, 'refunded'::text]))) |
| public.guardian_links.guardian_links_check | CHECK ((guardian_id <> student_id)) |
| public.guardian_links.guardian_links_guardian_id_fkey | FOREIGN KEY (guardian_id) REFERENCES profiles(user_id) ON DELETE CASCADE |
| public.guardian_links.guardian_links_pkey | PRIMARY KEY (guardian_id, student_id) |
| public.guardian_links.guardian_links_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE CASCADE |
| public.in_app_notifications.in_app_notifications_learner_id_fkey | FOREIGN KEY (learner_id) REFERENCES profiles(user_id) |
| public.in_app_notifications.in_app_notifications_pkey | PRIMARY KEY (id) |
| public.in_app_notifications.in_app_notifications_recipient_id_event_type_event_key_key | UNIQUE (recipient_id, event_type, event_key) |
| public.in_app_notifications.in_app_notifications_recipient_id_fkey | FOREIGN KEY (recipient_id) REFERENCES profiles(user_id) ON DELETE CASCADE |
| public.in_app_notifications.in_app_notifications_thread_id_fkey | FOREIGN KEY (thread_id) REFERENCES chat_threads(id) |
| public.learning_groups.learning_groups_capacity_check | CHECK (((capacity >= 1) AND (capacity <= 500))) |
| public.learning_groups.learning_groups_course_id_fkey | FOREIGN KEY (course_id) REFERENCES courses(id) |
| public.learning_groups.learning_groups_fee_minor_check | CHECK ((fee_minor >= 0)) |
| public.learning_groups.learning_groups_name_check | CHECK ((btrim(name) <> ''::text)) |
| public.learning_groups.learning_groups_pkey | PRIMARY KEY (id) |
| public.learning_groups.learning_groups_teacher_id_fkey | FOREIGN KEY (teacher_id) REFERENCES teacher_profiles(user_id) |
| public.learning_groups.learning_groups_weekday_check | CHECK (((weekday >= 1) AND (weekday <= 7))) |
| public.lesson_completions.lesson_completions_lesson_id_fkey | FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE RESTRICT |
| public.lesson_completions.lesson_completions_pkey | PRIMARY KEY (student_id, lesson_id) |
| public.lesson_completions.lesson_completions_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.lessons.lessons_pkey | PRIMARY KEY (id) |
| public.lessons.lessons_position_check | CHECK (("position" > 0)) |
| public.lessons.lessons_unit_id_fkey | FOREIGN KEY (unit_id) REFERENCES course_units(id) ON DELETE CASCADE |
| public.lessons.lessons_unit_id_position_key | UNIQUE (unit_id, "position") |
| public.owner_account_activity.owner_account_activity_kind_check | CHECK ((kind = ANY (ARRAY['status'::text, 'staff_role'::text]))) |
| public.owner_account_activity.owner_account_activity_pkey | PRIMARY KEY (id) |
| public.permissions.permissions_pkey | PRIMARY KEY (code) |
| public.profiles.profiles_display_name_check | CHECK ((btrim(display_name) <> ''::text)) |
| public.profiles.profiles_pkey | PRIMARY KEY (user_id) |
| public.profiles.profiles_status_check | CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'disabled'::text]))) |
| public.profiles.profiles_user_id_fkey | FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE |
| public.role_permissions.role_permissions_permission_code_fkey | FOREIGN KEY (permission_code) REFERENCES permissions(code) ON DELETE CASCADE |
| public.role_permissions.role_permissions_pkey | PRIMARY KEY (role_code, permission_code) |
| public.role_permissions.role_permissions_role_code_fkey | FOREIGN KEY (role_code) REFERENCES roles(code) ON DELETE CASCADE |
| public.roles.roles_pkey | PRIMARY KEY (code) |
| public.session_attendance.session_attendance_marked_by_fkey | FOREIGN KEY (marked_by) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.session_attendance.session_attendance_pkey | PRIMARY KEY (session_id, student_id) |
| public.session_attendance.session_attendance_roster_entry_fkey | FOREIGN KEY (session_id, student_id) REFERENCES session_roster_entries(session_id, student_id) ON DELETE RESTRICT |
| public.session_attendance.session_attendance_session_id_fkey | FOREIGN KEY (session_id) REFERENCES class_sessions(id) ON DELETE RESTRICT |
| public.session_attendance.session_attendance_status_check | CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text]))) |
| public.session_attendance.session_attendance_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.session_attendance_events.session_attendance_events_marked_by_fkey | FOREIGN KEY (marked_by) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.session_attendance_events.session_attendance_events_new_status_check | CHECK ((new_status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text]))) |
| public.session_attendance_events.session_attendance_events_pkey | PRIMARY KEY (id) |
| public.session_attendance_events.session_attendance_events_previous_status_check | CHECK ((previous_status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text]))) |
| public.session_attendance_events.session_attendance_events_roster_entry_fkey | FOREIGN KEY (session_id, student_id) REFERENCES session_roster_entries(session_id, student_id) ON DELETE RESTRICT |
| public.session_roster_entries.session_roster_entries_display_name_check | CHECK (((char_length(btrim(display_name)) >= 1) AND (char_length(btrim(display_name)) <= 100))) |
| public.session_roster_entries.session_roster_entries_pkey | PRIMARY KEY (session_id, student_id) |
| public.session_roster_entries.session_roster_entries_session_id_fkey | FOREIGN KEY (session_id) REFERENCES session_roster_snapshots(session_id) ON DELETE RESTRICT |
| public.session_roster_entries.session_roster_entries_student_id_fkey | FOREIGN KEY (student_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.session_roster_snapshots.session_roster_snapshots_captured_by_fkey | FOREIGN KEY (captured_by) REFERENCES profiles(user_id) ON DELETE SET NULL |
| public.session_roster_snapshots.session_roster_snapshots_pkey | PRIMARY KEY (session_id) |
| public.session_roster_snapshots.session_roster_snapshots_session_id_fkey | FOREIGN KEY (session_id) REFERENCES class_sessions(id) ON DELETE RESTRICT |
| public.session_roster_snapshots.session_roster_snapshots_source_check | CHECK ((source = ANY (ARRAY['live'::text, 'legacy_attendance'::text]))) |
| public.site_settings.site_settings_id_check | CHECK (id) |
| public.site_settings.site_settings_pkey | PRIMARY KEY (id) |
| public.site_settings.site_settings_social_links_check | CHECK ((jsonb_typeof(social_links) = 'object'::text)) |
| public.stages.stages_pkey | PRIMARY KEY (id) |
| public.stages.stages_position_check | CHECK (("position" > 0)) |
| public.stages.stages_position_key | UNIQUE ("position") |
| public.subjects.subjects_pkey | PRIMARY KEY (id) |
| public.support_replies.support_replies_author_id_fkey | FOREIGN KEY (author_id) REFERENCES profiles(user_id) |
| public.support_replies.support_replies_body_check | CHECK ((btrim(body) <> ''::text)) |
| public.support_replies.support_replies_pkey | PRIMARY KEY (id) |
| public.support_replies.support_replies_request_id_fkey | FOREIGN KEY (request_id) REFERENCES support_requests(id) ON DELETE RESTRICT |
| public.support_request_activity.support_request_activity_actor_id_fkey | FOREIGN KEY (actor_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.support_request_activity.support_request_activity_event_type_check | CHECK ((event_type = ANY (ARRAY['assigned'::text, 'reply'::text, 'status'::text, 'escalated'::text]))) |
| public.support_request_activity.support_request_activity_pkey | PRIMARY KEY (id) |
| public.support_request_activity.support_request_activity_request_id_fkey | FOREIGN KEY (request_id) REFERENCES support_requests(id) ON DELETE RESTRICT |
| public.support_request_activity.support_request_activity_status_check | CHECK ((status = ANY (ARRAY['new'::text, 'in-progress'::text, 'resolved'::text]))) |
| public.support_requests.support_request_assignment_requires_category | CHECK (((assigned_staff_id IS NULL) OR (service_category IS NOT NULL))) |
| public.support_requests.support_request_service_category_check | CHECK ((service_category = ANY (ARRAY['general'::text, 'registration'::text, 'enrollment'::text, 'complaint'::text, 'technical'::text]))) |
| public.support_requests.support_requests_assigned_staff_id_fkey | FOREIGN KEY (assigned_staff_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.support_requests.support_requests_escalated_manager_id_fkey | FOREIGN KEY (escalated_manager_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.support_requests.support_requests_pkey | PRIMARY KEY (id) |
| public.support_requests.support_requests_requester_id_fkey | FOREIGN KEY (requester_id) REFERENCES profiles(user_id) ON DELETE SET NULL |
| public.support_requests.support_requests_status_check | CHECK ((status = ANY (ARRAY['new'::text, 'in-progress'::text, 'resolved'::text]))) |
| public.teacher_applications.teacher_applications_details_check | CHECK ((jsonb_typeof(details) = 'object'::text)) |
| public.teacher_applications.teacher_applications_email_check | CHECK ((btrim(email) <> ''::text)) |
| public.teacher_applications.teacher_applications_full_name_check | CHECK ((btrim(full_name) <> ''::text)) |
| public.teacher_applications.teacher_applications_pkey | PRIMARY KEY (id) |
| public.teacher_applications.teacher_applications_requester_id_fkey | FOREIGN KEY (requester_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.teacher_applications.teacher_applications_status_check | CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text]))) |
| public.teacher_applications.teacher_applications_subject_id_fkey | FOREIGN KEY (subject_id) REFERENCES subjects(id) |
| public.teacher_applications.teacher_applications_teacher_user_id_fkey | FOREIGN KEY (teacher_user_id) REFERENCES teacher_profiles(user_id) ON DELETE SET NULL |
| public.teacher_earnings.teacher_earnings_amount_minor_check | CHECK ((amount_minor >= 0)) |
| public.teacher_earnings.teacher_earnings_approved_by_fkey | FOREIGN KEY (approved_by) REFERENCES profiles(user_id) |
| public.teacher_earnings.teacher_earnings_pkey | PRIMARY KEY (session_id) |
| public.teacher_earnings.teacher_earnings_session_id_fkey | FOREIGN KEY (session_id) REFERENCES class_sessions(id) |
| public.teacher_intake_challenges.teacher_intake_challenges_actor_id_fkey | FOREIGN KEY (actor_id) REFERENCES profiles(user_id) ON DELETE RESTRICT |
| public.teacher_intake_challenges.teacher_intake_challenges_application_id_fkey | FOREIGN KEY (application_id) REFERENCES teacher_applications(id) ON DELETE RESTRICT |
| public.teacher_intake_challenges.teacher_intake_challenges_check | CHECK ((expires_at > created_at)) |
| public.teacher_intake_challenges.teacher_intake_challenges_check1 | CHECK (((consumed_at IS NULL) OR (consumed_at >= created_at))) |
| public.teacher_intake_challenges.teacher_intake_challenges_check2 | CHECK ((((purpose = 'submit'::text) AND (actor_id IS NOT NULL) AND (application_id IS NULL) AND (email_hash IS NULL)) OR ((purpose = 'track'::text) AND (application_id IS NOT NULL) AND (email_hash IS NOT NULL)))) |
| public.teacher_intake_challenges.teacher_intake_challenges_email_hash_check | CHECK ((email_hash ~ '^[a-f0-9]{64}$'::text)) |
| public.teacher_intake_challenges.teacher_intake_challenges_ip_hash_check | CHECK ((ip_hash ~ '^[a-f0-9]{64}$'::text)) |
| public.teacher_intake_challenges.teacher_intake_challenges_pkey | PRIMARY KEY (id) |
| public.teacher_intake_challenges.teacher_intake_challenges_purpose_check | CHECK ((purpose = ANY (ARRAY['submit'::text, 'track'::text]))) |
| public.teacher_intake_rate_limits.teacher_intake_rate_limits_attempt_count_check | CHECK ((attempt_count > 0)) |
| public.teacher_intake_rate_limits.teacher_intake_rate_limits_pkey | PRIMARY KEY (scope, subject_key) |
| public.teacher_intake_rate_limits.teacher_intake_rate_limits_scope_check | CHECK ((scope = ANY (ARRAY['submit'::text, 'track'::text]))) |
| public.teacher_intake_rate_limits.teacher_intake_rate_limits_subject_key_check | CHECK (((subject_key = ANY (ARRAY['user'::text, 'ip'::text])) OR (subject_key ~~ 'user:%'::text) OR (subject_key ~~ 'ip:%'::text))) |
| public.teacher_profiles.teacher_profiles_experience_years_check | CHECK ((experience_years >= 0)) |
| public.teacher_profiles.teacher_profiles_onboarding_details_check | CHECK ((jsonb_typeof(onboarding_details) = 'object'::text)) |
| public.teacher_profiles.teacher_profiles_pkey | PRIMARY KEY (user_id) |
| public.teacher_profiles.teacher_profiles_portrait_path_check | CHECK ((portrait_path ~ '^/teachers/[a-z0-9-]+[.]webp$'::text)) |
| public.teacher_profiles.teacher_profiles_session_rate_minor_check | CHECK ((session_rate_minor >= 0)) |
| public.teacher_profiles.teacher_profiles_subject_id_fkey | FOREIGN KEY (subject_id) REFERENCES subjects(id) |
| public.teacher_profiles.teacher_profiles_user_id_fkey | FOREIGN KEY (user_id) REFERENCES profiles(user_id) ON DELETE CASCADE |

## function entries (121)

| Name | Details |
|---|---|
| academic.eligible(p_exam uuid, p_student uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.finalize_due() | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.finish(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.freeze_before_scope_change() | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.freeze_rosters() | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.manage(p_course uuid, p_group uuid, p_actor uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| academic.protect_question() | security_definer=false, anon_execute=false, authenticated_execute=false |
| academic.protect_version() | security_definer=false, anon_execute=false, authenticated_execute=false |
| academic.send_reminders() | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.access_allowed(p_student uuid, p_course uuid, p_group uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.activate(p_order uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.adjust_refunded_earnings() | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.allowed(p_actor uuid, p_course uuid, p_permission text) | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.current_state(p_order finance.orders, p_ent finance.entitlements, p_refunded numeric, p_confirmed boolean) | security_definer=false, anon_execute=false, authenticated_execute=false |
| finance.enrollment_approved() | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.immutable() | security_definer=false, anon_execute=false, authenticated_execute=false |
| finance.log(p_action text, p_id uuid, p_prior jsonb, p_current jsonb, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.member_added() | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.send_expiry_notices() | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.share_amount(p_order uuid, p_rate integer) | security_definer=true, anon_execute=false, authenticated_execute=false |
| finance.student_scope(p_actor uuid, p_student uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.acknowledge_legacy_enrollment_as_admin(p_course uuid, p_requester uuid, p_note text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.approve_group_join_request_as_admin(p_request uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.assign_created_account_role(account_id uuid, assigned_role text) | security_definer=false, anon_execute=false, authenticated_execute=false |
| public.assign_message_case(p_thread uuid, p_assignee uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.assign_owner_role(account_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.assign_service_request(p_request uuid, p_category text, p_staff uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.can_read_course_lessons(p_course_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.complete_teacher_onboarding(p_user uuid, p_application uuid, p_profile jsonb) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.consume_teacher_tracking_admission(p_actor_id uuid, p_ip_hash text) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.discard_teacher_intake_challenge(p_challenge uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.exam_accommodate(p_exam uuid, p_student uuid, p_extra integer, p_attempt uuid, p_deadline timestamp with time zone, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_attempt_history() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_attempt_view(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_author_scopes() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_available() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_bank(p_title text, p_questions jsonb) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_begin(p_exam uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_expire(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_grade_question(p_attempt uuid, p_ordinal integer, p_points numeric, p_feedback text, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_grade_queue(p_version uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_grade_view(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_item_report(p_version uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_release(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_release_answers(p_exam uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_reports() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_results() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_save_answer(p_attempt uuid, p_ordinal integer, p_sequence integer, p_response jsonb) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_save_draft(p_exam uuid, p_course uuid, p_group uuid, p_settings jsonb, p_questions jsonb) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_set_scope(p_actor uuid, p_course uuid, p_role text, p_grant boolean, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_staff_preview(p_version uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_staff_versions() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_submit(p_attempt uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.exam_transition(p_version uuid, p_state text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_accounting_recognition(p_order uuid, p_request uuid, p_minor bigint, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_accounting_summary(p_from timestamp with time zone, p_until timestamp with time zone) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_agreement(p_teacher uuid, p_course uuid, p_group uuid, p_mode text, p_fixed bigint, p_rate integer, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_approve_earning(p_earning uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_approve_payout(p_earning uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_approve_refund(p_refund uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_calculate_earning(p_agreement uuid, p_order uuid, p_session uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_cancel_order(p_order uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_catalog() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_coupon(p_offer uuid, p_code text, p_fixed bigint, p_rate integer, p_start timestamp with time zone, p_end timestamp with time zone, p_total integer, p_per_payer integer, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_coupon_enabled(p_coupon uuid, p_enabled boolean, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_create_offer(p_course uuid, p_group uuid, p_title text, p_kind text, p_minor bigint, p_days integer, p_grace integer, p_from timestamp with time zone, p_until timestamp with time zone, p_access_from timestamp with time zone) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_delegate(p_actor uuid, p_course uuid, p_permission text, p_grant boolean, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_enable_course(p_course uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_expense(p_course uuid, p_group uuid, p_request uuid, p_minor bigint, p_detail text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_learning_access(p_course uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_manual_discount(p_offer uuid, p_payer uuid, p_minor bigint, p_expires timestamp with time zone, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_method(p_kind text, p_account text, p_label text, p_instructions text, p_enabled boolean) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_my_orders() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_place_order(p_offer uuid, p_student uuid, p_request uuid, p_code text, p_renewal uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_receipt_insert_allowed(p_name text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_receipt_read_allowed(p_name text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_record_payout(p_payout uuid, p_reference text, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_report(p_from timestamp with time zone, p_until timestamp with time zone) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_report_clock() | security_definer=false, anon_execute=false, authenticated_execute=true |
| public.finance_request_refund(p_claim uuid, p_minor bigint, p_request uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_review_payment(p_claim uuid, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_settle_payment(p_claim uuid, p_confirm boolean, p_verified_minor bigint, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_settle_refund(p_refund uuid, p_reference text, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_staff_queue() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_submit_payment(p_order uuid, p_method uuid, p_reference text, p_request uuid, p_receipt text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_suspend(p_order uuid, p_suspend boolean, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_teacher_statement() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_transactions(p_from timestamp with time zone, p_until timestamp with time zone) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.finance_transition_offer(p_offer uuid, p_publish boolean, p_reason text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.manage_class_session(p_session uuid, p_group uuid, p_teacher uuid, p_title text, p_starts_at timestamp with time zone, p_duration integer, p_cancel boolean) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.mark_message_thread_read(p_thread uuid, p_message uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.mark_messaging_ticket_read(p_ticket uuid, p_reply uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.mark_notifications_read(p_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.message_administration_queue() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_case_assignees() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_contact_list() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_open_ticket(p_request uuid, p_title text, p_body text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_reply_to_ticket(p_ticket uuid, p_request uuid, p_body text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_thread_history(p_thread uuid, p_before timestamp with time zone, p_before_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_thread_list() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_ticket_history(p_ticket uuid, p_before timestamp with time zone, p_before_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.messaging_tickets() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.open_message_thread(p_kind text, p_scope uuid, p_counterpart uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.owner_change_managed_account(p_account uuid, p_kind text, p_expected text, p_value text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.owner_service_assignment_queue() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.publish_in_app_announcement(p_audience text, p_target text, p_body text, p_request uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.read_lesson_progress(p_portal text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.record_session_attendance(p_session uuid, p_student uuid, p_status text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.reporting_activity(p_from date, p_until date, p_course uuid, p_group uuid, p_grade text, p_subject text, p_teacher uuid, p_stage text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.request_course_enrollment(p_course uuid, p_student uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.reserve_group_seat(p_group uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.review_course_enrollment_as_admin(p_course uuid, p_requester uuid, p_status text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.review_teacher_application_as_admin(p_application uuid, p_status text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.rls_auto_enable() | security_definer=true, anon_execute=true, authenticated_execute=true |
| public.save_learning_group(p_actor uuid, p_group uuid, p_course uuid, p_teacher uuid, p_name text, p_capacity integer, p_fee_minor bigint, p_weekday integer, p_time time without time zone, p_active boolean, p_students uuid[]) | security_definer=true, anon_execute=false, authenticated_execute=false |
| public.save_learning_group(p_group uuid, p_course uuid, p_teacher uuid, p_name text, p_capacity integer, p_fee_minor bigint, p_weekday integer, p_time time without time zone, p_active boolean, p_students uuid[]) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.send_message(p_thread uuid, p_request uuid, p_body text) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.service_escalation_targets() | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.submit_teacher_application(p_challenge uuid, p_subject_id text, p_profile jsonb) | security_definer=true, anon_execute=false, authenticated_execute=true |
| public.track_teacher_application(p_challenge uuid) | security_definer=true, anon_execute=true, authenticated_execute=true |
| public.update_assigned_service_request(p_request uuid, p_action text, p_value text, p_manager uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |

## grant entries (30)

| Name | Details |
|---|---|
| public.account_roles.authenticated | SELECT |
| public.chat_messages.authenticated | SELECT |
| public.chat_participants.authenticated | SELECT |
| public.chat_threads.authenticated | SELECT |
| public.class_sessions.authenticated | SELECT |
| public.course_enrollment_review_audit.authenticated | SELECT |
| public.course_enrollment_review_events.authenticated | SELECT |
| public.course_enrollments.authenticated | SELECT |
| public.course_units.anon | SELECT |
| public.course_units.authenticated | SELECT |
| public.courses.anon | SELECT |
| public.courses.authenticated | SELECT |
| public.grades.anon | SELECT |
| public.grades.authenticated | SELECT |
| public.guardian_links.authenticated | SELECT |
| public.in_app_notifications.authenticated | SELECT |
| public.lesson_completions.authenticated | SELECT |
| public.lessons.authenticated | SELECT |
| public.owner_account_activity.authenticated | SELECT |
| public.profiles.authenticated | SELECT |
| public.roles.authenticated | SELECT |
| public.session_attendance.authenticated | SELECT |
| public.session_attendance_events.authenticated | SELECT |
| public.session_roster_entries.authenticated | SELECT |
| public.session_roster_snapshots.authenticated | SELECT |
| public.stages.anon | SELECT |
| public.stages.authenticated | SELECT |
| public.subjects.anon | SELECT |
| public.subjects.authenticated | SELECT |
| public.support_request_activity.authenticated | SELECT |

## index entries (154)

| Name | Details |
|---|---|
| academic.accommodations_pkey | CREATE UNIQUE INDEX accommodations_pkey ON academic.accommodations USING btree (exam, student) |
| academic.answer_reviews_pkey | CREATE UNIQUE INDEX answer_reviews_pkey ON academic.answer_reviews USING btree (exam) |
| academic.answers_pkey | CREATE UNIQUE INDEX answers_pkey ON academic.answers USING btree (attempt, ordinal) |
| academic.attempts_id_version_key | CREATE UNIQUE INDEX attempts_id_version_key ON academic.attempts USING btree (id, version) |
| academic.attempts_pkey | CREATE UNIQUE INDEX attempts_pkey ON academic.attempts USING btree (id) |
| academic.audit_pkey | CREATE UNIQUE INDEX audit_pkey ON academic.audit USING btree (id) |
| academic.bank_pkey | CREATE UNIQUE INDEX bank_pkey ON academic.bank USING btree (id) |
| academic.exam_current_published | CREATE UNIQUE INDEX exam_current_published ON academic.versions USING btree (exam) WHERE (state = 'published'::text) |
| academic.exam_due_attempts | CREATE INDEX exam_due_attempts ON academic.attempts USING btree (deadline) WHERE (submitted_at IS NULL) |
| academic.exam_one_open_attempt | CREATE UNIQUE INDEX exam_one_open_attempt ON academic.attempts USING btree (exam, student) WHERE (submitted_at IS NULL) |
| academic.exam_rosters_due | CREATE INDEX exam_rosters_due ON academic.versions USING btree (closes_at, id) WHERE ((state <> 'draft'::text) AND (roster_frozen_at IS NULL)) |
| academic.exams_pkey | CREATE UNIQUE INDEX exams_pkey ON academic.exams USING btree (id) |
| academic.grade_history_pkey | CREATE UNIQUE INDEX grade_history_pkey ON academic.grade_history USING btree (attempt, ordinal, revision) |
| academic.questions_pkey | CREATE UNIQUE INDEX questions_pkey ON academic.questions USING btree (version, ordinal) |
| academic.releases_pkey | CREATE UNIQUE INDEX releases_pkey ON academic.releases USING btree (attempt, revision) |
| academic.rosters_pkey | CREATE UNIQUE INDEX rosters_pkey ON academic.rosters USING btree (version, student) |
| academic.scopes_pkey | CREATE UNIQUE INDEX scopes_pkey ON academic.scopes USING btree (actor, course, permission) |
| academic.versions_exam_revision_key | CREATE UNIQUE INDEX versions_exam_revision_key ON academic.versions USING btree (exam, revision) |
| academic.versions_pkey | CREATE UNIQUE INDEX versions_pkey ON academic.versions USING btree (id) |
| finance.agreements_pkey | CREATE UNIQUE INDEX agreements_pkey ON finance.agreements USING btree (id) |
| finance.audit_pkey | CREATE UNIQUE INDEX audit_pkey ON finance.audit USING btree (id) |
| finance.claims_pkey | CREATE UNIQUE INDEX claims_pkey ON finance.claims USING btree (id) |
| finance.claims_submitted_by_request_id_key | CREATE UNIQUE INDEX claims_submitted_by_request_id_key ON finance.claims USING btree (submitted_by, request_id) |
| finance.coupons_offer_code_key | CREATE UNIQUE INDEX coupons_offer_code_key ON finance.coupons USING btree (offer, code) |
| finance.coupons_pkey | CREATE UNIQUE INDEX coupons_pkey ON finance.coupons USING btree (id) |
| finance.delegations_pkey | CREATE UNIQUE INDEX delegations_pkey ON finance.delegations USING btree (actor, course, permission) |
| finance.earnings_pkey | CREATE UNIQUE INDEX earnings_pkey ON finance.earnings USING btree (id) |
| finance.earnings_teacher_order_id_session_id_key | CREATE UNIQUE INDEX earnings_teacher_order_id_session_id_key ON finance.earnings USING btree (teacher, order_id, session_id) NULLS NOT DISTINCT |
| finance.entitlements_pkey | CREATE UNIQUE INDEX entitlements_pkey ON finance.entitlements USING btree (order_id) |
| finance.expenses_actor_request_id_key | CREATE UNIQUE INDEX expenses_actor_request_id_key ON finance.expenses USING btree (actor, request_id) |
| finance.expenses_pkey | CREATE UNIQUE INDEX expenses_pkey ON finance.expenses USING btree (id) |
| finance.finance_one_pending_payment | CREATE UNIQUE INDEX finance_one_pending_payment ON finance.claims USING btree (order_id) WHERE (state = ANY (ARRAY['pending'::text, 'under_review'::text, 'confirmed'::text])) |
| finance.finance_orders_course | CREATE INDEX finance_orders_course ON finance.orders USING btree (course, created_at) |
| finance.finance_posting_course_date | CREATE INDEX finance_posting_course_date ON finance.postings USING btree (course, posted_at) |
| finance.finance_refund_settlement_reference | CREATE UNIQUE INDEX finance_refund_settlement_reference ON finance.refunds USING btree (claim, settlement_reference) WHERE (settlement_reference IS NOT NULL) |
| finance.finance_single_renewal | CREATE UNIQUE INDEX finance_single_renewal ON finance.orders USING btree (renewal_of) WHERE ((renewal_of IS NOT NULL) AND (cancelled_at IS NULL)) |
| finance.finance_student_entitlements | CREATE INDEX finance_student_entitlements ON finance.entitlements USING btree (student, course, group_id, grace_ends_at) WHERE (revoked_at IS NULL) |
| finance.finance_unique_payment_reference | CREATE UNIQUE INDEX finance_unique_payment_reference ON finance.claims USING btree (method, reference_code) |
| finance.flags_pkey | CREATE UNIQUE INDEX flags_pkey ON finance.flags USING btree (id) |
| finance.legacy_access_course_student_group_id_key | CREATE UNIQUE INDEX legacy_access_course_student_group_id_key ON finance.legacy_access USING btree (course, student, group_id) NULLS NOT DISTINCT |
| finance.managed_courses_pkey | CREATE UNIQUE INDEX managed_courses_pkey ON finance.managed_courses USING btree (course) |
| finance.methods_kind_account_scope_key | CREATE UNIQUE INDEX methods_kind_account_scope_key ON finance.methods USING btree (kind, account_scope) |
| finance.methods_pkey | CREATE UNIQUE INDEX methods_pkey ON finance.methods USING btree (id) |
| finance.offers_pkey | CREATE UNIQUE INDEX offers_pkey ON finance.offers USING btree (id) |
| finance.orders_payer_request_id_key | CREATE UNIQUE INDEX orders_payer_request_id_key ON finance.orders USING btree (payer, request_id) |
| finance.orders_pkey | CREATE UNIQUE INDEX orders_pkey ON finance.orders USING btree (id) |
| finance.payouts_earning_key | CREATE UNIQUE INDEX payouts_earning_key ON finance.payouts USING btree (earning) |
| finance.payouts_pkey | CREATE UNIQUE INDEX payouts_pkey ON finance.payouts USING btree (id) |
| finance.payouts_reference_code_key | CREATE UNIQUE INDEX payouts_reference_code_key ON finance.payouts USING btree (reference_code) |
| finance.postings_kind_source_key | CREATE UNIQUE INDEX postings_kind_source_key ON finance.postings USING btree (kind, source) |
| finance.postings_pkey | CREATE UNIQUE INDEX postings_pkey ON finance.postings USING btree (id) |
| finance.refunds_pkey | CREATE UNIQUE INDEX refunds_pkey ON finance.refunds USING btree (id) |
| finance.refunds_requested_by_request_id_key | CREATE UNIQUE INDEX refunds_requested_by_request_id_key ON finance.refunds USING btree (requested_by, request_id) |
| public.account_roles_pkey | CREATE UNIQUE INDEX account_roles_pkey ON public.account_roles USING btree (user_id, role_code) |
| public.account_roles_role_code_idx | CREATE INDEX account_roles_role_code_idx ON public.account_roles USING btree (role_code) |
| public.chat_academic_scope | CREATE UNIQUE INDEX chat_academic_scope ON public.chat_threads USING btree (course_id, requester_id, counterpart_id) WHERE (kind = 'academic'::text) |
| public.chat_admin_queue | CREATE INDEX chat_admin_queue ON public.chat_threads USING btree (created_at, id) WHERE ((kind = 'administration'::text) AND (counterpart_id IS NULL)) |
| public.chat_message_history | CREATE INDEX chat_message_history ON public.chat_messages USING btree (thread_id, created_at DESC, id DESC) |
| public.chat_message_request | CREATE UNIQUE INDEX chat_message_request ON public.chat_messages USING btree (thread_id, sender_id, client_request_id) |
| public.chat_messages_pkey | CREATE UNIQUE INDEX chat_messages_pkey ON public.chat_messages USING btree (id) |
| public.chat_messages_sender_id_idx | CREATE INDEX chat_messages_sender_id_idx ON public.chat_messages USING btree (sender_id) |
| public.chat_messages_thread_id_idx | CREATE INDEX chat_messages_thread_id_idx ON public.chat_messages USING btree (thread_id, created_at) |
| public.chat_participants_pkey | CREATE UNIQUE INDEX chat_participants_pkey ON public.chat_participants USING btree (thread_id, user_id) |
| public.chat_participants_user_id_idx | CREATE INDEX chat_participants_user_id_idx ON public.chat_participants USING btree (user_id) |
| public.chat_sender_rate | CREATE INDEX chat_sender_rate ON public.chat_messages USING btree (sender_id, created_at DESC) |
| public.chat_threads_group_id_key | CREATE UNIQUE INDEX chat_threads_group_id_key ON public.chat_threads USING btree (group_id) |
| public.chat_threads_pkey | CREATE UNIQUE INDEX chat_threads_pkey ON public.chat_threads USING btree (id) |
| public.class_sessions_group_id_idx | CREATE INDEX class_sessions_group_id_idx ON public.class_sessions USING btree (group_id, starts_at) |
| public.class_sessions_pkey | CREATE UNIQUE INDEX class_sessions_pkey ON public.class_sessions USING btree (id) |
| public.class_sessions_teacher_id_idx | CREATE INDEX class_sessions_teacher_id_idx ON public.class_sessions USING btree (teacher_id, starts_at) |
| public.course_assignment_submissions_pkey | CREATE UNIQUE INDEX course_assignment_submissions_pkey ON public.course_assignment_submissions USING btree (assignment_id, student_id) |
| public.course_assignment_submissions_student_id_idx | CREATE INDEX course_assignment_submissions_student_id_idx ON public.course_assignment_submissions USING btree (student_id) |
| public.course_assignments_course_id_idx | CREATE INDEX course_assignments_course_id_idx ON public.course_assignments USING btree (course_id) |
| public.course_assignments_pkey | CREATE UNIQUE INDEX course_assignments_pkey ON public.course_assignments USING btree (id) |
| public.course_enrollment_one_legacy_acknowledgment_idx | CREATE UNIQUE INDEX course_enrollment_one_legacy_acknowledgment_idx ON public.course_enrollment_review_events USING btree (course_id, requester_id) WHERE (event_type = 'legacy_acknowledged'::text) |
| public.course_enrollment_one_review_event_idx | CREATE UNIQUE INDEX course_enrollment_one_review_event_idx ON public.course_enrollment_review_events USING btree (course_id, requester_id) WHERE (event_type = 'reviewed'::text) |
| public.course_enrollment_review_events_pkey | CREATE UNIQUE INDEX course_enrollment_review_events_pkey ON public.course_enrollment_review_events USING btree (id) |
| public.course_enrollments_course_id_idx | CREATE INDEX course_enrollments_course_id_idx ON public.course_enrollments USING btree (course_id) |
| public.course_enrollments_pkey | CREATE UNIQUE INDEX course_enrollments_pkey ON public.course_enrollments USING btree (requester_id, course_id) |
| public.course_enrollments_student_course_active_idx | CREATE UNIQUE INDEX course_enrollments_student_course_active_idx ON public.course_enrollments USING btree (student_id, course_id) WHERE ((student_id IS NOT NULL) AND (status = 'active'::text)) |
| public.course_enrollments_student_id_idx | CREATE INDEX course_enrollments_student_id_idx ON public.course_enrollments USING btree (student_id) |
| public.course_units_course_id_position_key | CREATE UNIQUE INDEX course_units_course_id_position_key ON public.course_units USING btree (course_id, "position") |
| public.course_units_pkey | CREATE UNIQUE INDEX course_units_pkey ON public.course_units USING btree (id) |
| public.courses_catalog_idx | CREATE INDEX courses_catalog_idx ON public.courses USING btree (grade_id, subject_id, track, status) |
| public.courses_pkey | CREATE UNIQUE INDEX courses_pkey ON public.courses USING btree (id) |
| public.courses_slug_key | CREATE UNIQUE INDEX courses_slug_key ON public.courses USING btree (slug) |
| public.courses_subject_id_idx | CREATE INDEX courses_subject_id_idx ON public.courses USING btree (subject_id) |
| public.courses_teacher_id_idx | CREATE INDEX courses_teacher_id_idx ON public.courses USING btree (teacher_id) |
| public.grades_pkey | CREATE UNIQUE INDEX grades_pkey ON public.grades USING btree (id) |
| public.grades_stage_id_position_key | CREATE UNIQUE INDEX grades_stage_id_position_key ON public.grades USING btree (stage_id, "position") |
| public.group_join_requests_group_status_idx | CREATE INDEX group_join_requests_group_status_idx ON public.group_join_requests USING btree (group_id, status, expires_at) |
| public.group_join_requests_open_idx | CREATE UNIQUE INDEX group_join_requests_open_idx ON public.group_join_requests USING btree (group_id, student_id) WHERE (status = ANY (ARRAY['reserved'::text, 'paid'::text])) |
| public.group_join_requests_pkey | CREATE UNIQUE INDEX group_join_requests_pkey ON public.group_join_requests USING btree (id) |
| public.group_join_requests_reviewed_by_idx | CREATE INDEX group_join_requests_reviewed_by_idx ON public.group_join_requests USING btree (reviewed_by) |
| public.group_join_requests_student_id_idx | CREATE INDEX group_join_requests_student_id_idx ON public.group_join_requests USING btree (student_id) |
| public.group_members_pkey | CREATE UNIQUE INDEX group_members_pkey ON public.group_members USING btree (group_id, student_id) |
| public.group_members_student_id_idx | CREATE INDEX group_members_student_id_idx ON public.group_members USING btree (student_id) |
| public.group_payments_pkey | CREATE UNIQUE INDEX group_payments_pkey ON public.group_payments USING btree (id) |
| public.group_payments_provider_provider_reference_key | CREATE UNIQUE INDEX group_payments_provider_provider_reference_key ON public.group_payments USING btree (provider, provider_reference) |
| public.group_payments_request_id_idx | CREATE INDEX group_payments_request_id_idx ON public.group_payments USING btree (request_id) |
| public.guardian_links_pkey | CREATE UNIQUE INDEX guardian_links_pkey ON public.guardian_links USING btree (guardian_id, student_id) |
| public.guardian_links_student_id_idx | CREATE INDEX guardian_links_student_id_idx ON public.guardian_links USING btree (student_id) |
| public.in_app_notifications_pkey | CREATE UNIQUE INDEX in_app_notifications_pkey ON public.in_app_notifications USING btree (id) |
| public.in_app_notifications_recipient_id_event_type_event_key_key | CREATE UNIQUE INDEX in_app_notifications_recipient_id_event_type_event_key_key ON public.in_app_notifications USING btree (recipient_id, event_type, event_key) |
| public.learning_groups_course_id_idx | CREATE INDEX learning_groups_course_id_idx ON public.learning_groups USING btree (course_id) |
| public.learning_groups_pkey | CREATE UNIQUE INDEX learning_groups_pkey ON public.learning_groups USING btree (id) |
| public.learning_groups_teacher_id_idx | CREATE INDEX learning_groups_teacher_id_idx ON public.learning_groups USING btree (teacher_id) |
| public.lesson_completions_lesson_idx | CREATE INDEX lesson_completions_lesson_idx ON public.lesson_completions USING btree (lesson_id) |
| public.lesson_completions_pkey | CREATE UNIQUE INDEX lesson_completions_pkey ON public.lesson_completions USING btree (student_id, lesson_id) |
| public.lessons_pkey | CREATE UNIQUE INDEX lessons_pkey ON public.lessons USING btree (id) |
| public.lessons_unit_id_position_key | CREATE UNIQUE INDEX lessons_unit_id_position_key ON public.lessons USING btree (unit_id, "position") |
| public.notification_recipient_history | CREATE INDEX notification_recipient_history ON public.in_app_notifications USING btree (recipient_id, created_at DESC, id DESC) |
| public.notification_recipient_unread | CREATE INDEX notification_recipient_unread ON public.in_app_notifications USING btree (recipient_id) WHERE (read_at IS NULL) |
| public.owner_account_activity_pkey | CREATE UNIQUE INDEX owner_account_activity_pkey ON public.owner_account_activity USING btree (id) |
| public.permissions_pkey | CREATE UNIQUE INDEX permissions_pkey ON public.permissions USING btree (code) |
| public.profiles_pkey | CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (user_id) |
| public.role_permissions_permission_code_idx | CREATE INDEX role_permissions_permission_code_idx ON public.role_permissions USING btree (permission_code) |
| public.role_permissions_pkey | CREATE UNIQUE INDEX role_permissions_pkey ON public.role_permissions USING btree (role_code, permission_code) |
| public.roles_pkey | CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (code) |
| public.session_attendance_events_pkey | CREATE UNIQUE INDEX session_attendance_events_pkey ON public.session_attendance_events USING btree (id) |
| public.session_attendance_events_session_student_idx | CREATE INDEX session_attendance_events_session_student_idx ON public.session_attendance_events USING btree (session_id, student_id, marked_at DESC) |
| public.session_attendance_pkey | CREATE UNIQUE INDEX session_attendance_pkey ON public.session_attendance USING btree (session_id, student_id) |
| public.session_attendance_student_id_idx | CREATE INDEX session_attendance_student_id_idx ON public.session_attendance USING btree (student_id) |
| public.session_roster_entries_pkey | CREATE UNIQUE INDEX session_roster_entries_pkey ON public.session_roster_entries USING btree (session_id, student_id) |
| public.session_roster_entries_student_idx | CREATE INDEX session_roster_entries_student_idx ON public.session_roster_entries USING btree (student_id, session_id) |
| public.session_roster_snapshots_pkey | CREATE UNIQUE INDEX session_roster_snapshots_pkey ON public.session_roster_snapshots USING btree (session_id) |
| public.site_settings_pkey | CREATE UNIQUE INDEX site_settings_pkey ON public.site_settings USING btree (id) |
| public.stages_pkey | CREATE UNIQUE INDEX stages_pkey ON public.stages USING btree (id) |
| public.stages_position_key | CREATE UNIQUE INDEX stages_position_key ON public.stages USING btree ("position") |
| public.subjects_pkey | CREATE UNIQUE INDEX subjects_pkey ON public.subjects USING btree (id) |
| public.support_replies_author_id_idx | CREATE INDEX support_replies_author_id_idx ON public.support_replies USING btree (author_id) |
| public.support_replies_pkey | CREATE UNIQUE INDEX support_replies_pkey ON public.support_replies USING btree (id) |
| public.support_replies_request_id_idx | CREATE INDEX support_replies_request_id_idx ON public.support_replies USING btree (request_id, created_at) |
| public.support_reply_history | CREATE INDEX support_reply_history ON public.support_replies USING btree (request_id, created_at, id) |
| public.support_reply_request_key | CREATE UNIQUE INDEX support_reply_request_key ON public.support_replies USING btree (request_id, author_id, client_request_id) |
| public.support_request_activity_pkey | CREATE UNIQUE INDEX support_request_activity_pkey ON public.support_request_activity USING btree (id) |
| public.support_request_activity_request_idx | CREATE INDEX support_request_activity_request_idx ON public.support_request_activity USING btree (request_id, id) |
| public.support_requests_assigned_staff_idx | CREATE INDEX support_requests_assigned_staff_idx ON public.support_requests USING btree (assigned_staff_id) WHERE (assigned_staff_id IS NOT NULL) |
| public.support_requests_escalated_manager_idx | CREATE INDEX support_requests_escalated_manager_idx ON public.support_requests USING btree (escalated_manager_id) WHERE (escalated_manager_id IS NOT NULL) |
| public.support_requests_pkey | CREATE UNIQUE INDEX support_requests_pkey ON public.support_requests USING btree (id) |
| public.support_requests_queue_idx | CREATE INDEX support_requests_queue_idx ON public.support_requests USING btree (status, created_at DESC) |
| public.support_requests_requester_id_idx | CREATE INDEX support_requests_requester_id_idx ON public.support_requests USING btree (requester_id) |
| public.support_ticket_request_key | CREATE UNIQUE INDEX support_ticket_request_key ON public.support_requests USING btree (requester_id, client_request_id) |
| public.teacher_applications_one_pending_per_subject | CREATE UNIQUE INDEX teacher_applications_one_pending_per_subject ON public.teacher_applications USING btree (lower(email), subject_id) WHERE (status = 'pending'::text) |
| public.teacher_applications_pkey | CREATE UNIQUE INDEX teacher_applications_pkey ON public.teacher_applications USING btree (id) |
| public.teacher_applications_requester_id_idx | CREATE INDEX teacher_applications_requester_id_idx ON public.teacher_applications USING btree (requester_id) |
| public.teacher_applications_subject_id_idx | CREATE INDEX teacher_applications_subject_id_idx ON public.teacher_applications USING btree (subject_id) |
| public.teacher_earnings_approved_by_idx | CREATE INDEX teacher_earnings_approved_by_idx ON public.teacher_earnings USING btree (approved_by) |
| public.teacher_earnings_pkey | CREATE UNIQUE INDEX teacher_earnings_pkey ON public.teacher_earnings USING btree (session_id) |
| public.teacher_intake_challenges_expiry_idx | CREATE INDEX teacher_intake_challenges_expiry_idx ON public.teacher_intake_challenges USING btree (expires_at) WHERE (consumed_at IS NULL) |
| public.teacher_intake_challenges_pkey | CREATE UNIQUE INDEX teacher_intake_challenges_pkey ON public.teacher_intake_challenges USING btree (id) |
| public.teacher_intake_rate_limits_pkey | CREATE UNIQUE INDEX teacher_intake_rate_limits_pkey ON public.teacher_intake_rate_limits USING btree (scope, subject_key) |
| public.teacher_profiles_pkey | CREATE UNIQUE INDEX teacher_profiles_pkey ON public.teacher_profiles USING btree (user_id) |
| public.teacher_profiles_subject_id_idx | CREATE INDEX teacher_profiles_subject_id_idx ON public.teacher_profiles USING btree (subject_id) |

## migration entries (38)

| Name | Details |
|---|---|
| 20261119195502 | liveschool_foundation |
| 20261119200035 | move_liveschool_tables_to_public |
| 20261119200657 | account_access_and_demo_settings |
| 20261119201120 | assign_created_account_role |
| 20261121173824 | site_social_links |
| 20261121174659 | live_registration |
| 20261121181610 | recover_catalog_drafts |
| 20261121181841 | teacher_profiles_and_course_assignments |
| 20261121220418 | support_dashboard_counts |
| 20261121225719 | live_portal_operational_read_access |
| 20261121230134 | enforce_active_chat_membership |
| 20261121230350 | live_course_assignments |
| 20261122143000 | separate_owner_from_learner_roles |
| 20261123100000 | save_learning_group |
| 20261123110000 | unify_teacher_onboarding |
| 20261123123000 | add_chat_thread_insert_policies |
| 20261123130000 | restore_direct_chat |
| 20261123140000 | fix_chat_rls_participant_check |
| 20261124000000 | atomic_enrollment_review |
| 20261124010000 | unified_database_reconciliation |
| 20261126150000 | fix_attendance_status_transition |
| 20261126170000 | phase02_authorization_isolation |
| 20261127120000 | customer_service_scope |
| 20261127130000 | owner_administration |
| 20261128013202 | student_lesson_completions |
| 20261128105156 | manage_class_sessions |
| 20261128150000 | messaging |
| 20261128150100 | messaging_reminders |
| 20261128160000 | exam_core |
| 20261128160100 | exam_jobs |
| 20261128170000 | finance_core |
| 20261128170100 | finance_access |
| 20261128170200 | finance_receipts |
| 20261128170300 | finance_compensation |
| 20261128170400 | finance_reads |
| 20261128170500 | finance_jobs |
| 20261128170600 | finance_accounting |
| 20261128180000 | reporting_activity |

## policy entries (41)

| Name | Details |
|---|---|
| public.account_roles.Customer service can read own role | SELECT {authenticated} USING ((user_id = ( SELECT auth.uid() AS uid)) AND (role_code = 'customer_service'::text) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['customer_service'::text])) CHECK  |
| public.account_roles.Read own roles | SELECT {authenticated} USING ((user_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'support'::text, 'teacher'::text, 'student'::text, 'parent'::text])) CHECK  |
| public.chat_messages.Read messages in joined threads | SELECT {authenticated} USING liveschool_internal.messaging_can_read(thread_id) CHECK  |
| public.chat_messages.Send messages to joined threads | INSERT {authenticated} USING  CHECK ((sender_id = ( SELECT auth.uid() AS uid)) AND (attachment_key IS NULL) AND ((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000)) AND liveschool_internal.can_access_group_chat(thread_id)) |
| public.chat_participants.Read own thread memberships | SELECT {authenticated} USING ((user_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.messaging_can_read(thread_id)) CHECK  |
| public.chat_threads.Read joined threads | SELECT {authenticated} USING liveschool_internal.messaging_can_read(id) CHECK  |
| public.class_sessions.Read accessible sessions | SELECT {authenticated} USING liveschool_internal.can_access_attendance_session(id) CHECK  |
| public.course_enrollment_review_events.Administrators can read enrollment review events | SELECT {authenticated} USING liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['admin'::text, 'owner'::text]) CHECK  |
| public.course_enrollments.Administrators can read course enrollments | SELECT {authenticated} USING liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['admin'::text, 'owner'::text]) CHECK  |
| public.course_enrollments.Guardians can read linked student enrollments | SELECT {authenticated} USING (liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['parent'::text]) AND liveschool_internal.has_active_role(student_id, ARRAY['student'::text]) AND (EXISTS ( SELECT 1    FROM guardian_links gl   WHERE ((gl.guardian_id = ( SELECT auth.uid() AS uid)) AND (gl.student_id = course_enrollments.student_id))))) CHECK  |
| public.course_enrollments.Requesters can read their unresolved legacy enrollments | SELECT {authenticated} USING ((student_id IS NULL) AND (requester_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'support'::text, 'teacher'::text, 'student'::text, 'parent'::text])) CHECK  |
| public.course_enrollments.Students can read their authoritative enrollments | SELECT {authenticated} USING ((student_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['student'::text])) CHECK  |
| public.course_units.Read published course units | SELECT {anon,authenticated} USING (EXISTS ( SELECT 1    FROM courses c   WHERE ((c.id = course_units.course_id) AND (c.status = 'published'::text)))) CHECK  |
| public.courses.Read published courses | SELECT {anon,authenticated} USING (status = 'published'::text) CHECK  |
| public.grades.Read grades | SELECT {anon,authenticated} USING true CHECK  |
| public.guardian_links.Guardians can read their links | SELECT {authenticated} USING ((guardian_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['parent'::text]) AND liveschool_internal.has_active_role(student_id, ARRAY['student'::text])) CHECK  |
| public.in_app_notifications.Read own authorized notifications | SELECT {authenticated} USING ((recipient_id = ( SELECT auth.uid() AS uid)) AND ( SELECT liveschool_internal.messaging_is_active() AS messaging_is_active) AND ((thread_id IS NULL) OR liveschool_internal.messaging_can_read(thread_id)) AND ((learner_id IS NULL) OR liveschool_internal.messaging_guardian_notification_visible(learner_id)) AND ((event_type <> 'support_reply'::text) OR liveschool_internal.messaging_support_notification_visible(source_id))) CHECK  |
| public.learning_groups.Read active public groups | SELECT {anon,authenticated} USING (active AND (EXISTS ( SELECT 1    FROM courses c   WHERE ((c.id = learning_groups.course_id) AND (c.status = 'published'::text))))) CHECK  |
| public.lesson_completions.Students read their accessible lesson completions | SELECT {authenticated} USING ((student_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['student'::text])) CHECK  |
| public.lesson_completions.Students record their accessible lesson completions | INSERT {authenticated} USING  CHECK ((student_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['student'::text]) AND (EXISTS ( SELECT 1    FROM (lessons l      JOIN course_units u ON ((u.id = l.unit_id)))   WHERE ((l.id = lesson_completions.lesson_id) AND liveschool_internal.can_read_course_lessons(u.course_id) AND (EXISTS ( SELECT 1            FROM course_enrollments e           WHERE ((e.course_id = u.course_id) AND (e.student_id = ( SELECT auth.uid() AS uid)) AND (e.status = 'active'::text)))))))) |
| public.lessons.Read authorized course lessons | SELECT {authenticated} USING liveschool_internal.can_read_course_lessons(( SELECT u.course_id    FROM course_units u   WHERE (u.id = lessons.unit_id))) CHECK  |
| public.owner_account_activity.Active owners read account activity | SELECT {authenticated} USING liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['owner'::text]) CHECK  |
| public.profiles.Customer service can read own active profile | SELECT {authenticated} USING ((user_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['customer_service'::text])) CHECK  |
| public.profiles.Guardians can read linked student profiles | SELECT {authenticated} USING (liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['parent'::text]) AND liveschool_internal.has_active_role(user_id, ARRAY['student'::text]) AND (EXISTS ( SELECT 1    FROM guardian_links gl   WHERE ((gl.guardian_id = ( SELECT auth.uid() AS uid)) AND (gl.student_id = profiles.user_id))))) CHECK  |
| public.profiles.Read own profile | SELECT {authenticated} USING ((user_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'support'::text, 'teacher'::text, 'student'::text, 'parent'::text])) CHECK  |
| public.roles.Read role labels | SELECT {authenticated} USING true CHECK  |
| public.session_attendance.Read accessible attendance | SELECT {authenticated} USING liveschool_internal.can_read_attendance_row(session_id, student_id) CHECK  |
| public.session_attendance_events.Read accessible attendance events | SELECT {authenticated} USING liveschool_internal.can_read_attendance_row(session_id, student_id) CHECK  |
| public.session_roster_entries.Read accessible roster entries | SELECT {authenticated} USING liveschool_internal.can_read_attendance_row(session_id, student_id) CHECK  |
| public.session_roster_snapshots.Read accessible roster snapshots | SELECT {authenticated} USING liveschool_internal.can_access_attendance_session(session_id) CHECK  |
| public.site_settings.Demo visibility is public | SELECT {anon,authenticated} USING true CHECK  |
| public.stages.Read stages | SELECT {anon,authenticated} USING true CHECK  |
| public.subjects.Read subjects | SELECT {anon,authenticated} USING true CHECK  |
| public.support_replies.Scoped service request replies | SELECT {authenticated} USING (EXISTS ( SELECT 1    FROM support_requests r   WHERE (r.id = support_replies.request_id))) CHECK  |
| public.support_request_activity.Scoped service request activity | SELECT {authenticated} USING (EXISTS ( SELECT 1    FROM support_requests r   WHERE (r.id = support_request_activity.request_id))) CHECK  |
| public.support_requests.Assigned staff can read their service requests | SELECT {authenticated} USING (((assigned_staff_id = ( SELECT auth.uid() AS uid)) AND (((service_category = 'technical'::text) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['support'::text])) OR ((service_category = ANY (ARRAY['general'::text, 'registration'::text, 'enrollment'::text, 'complaint'::text])) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['customer_service'::text])))) OR ((escalated_manager_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['manager'::text]))) CHECK  |
| public.teacher_applications.Administrators can read teacher applications | SELECT {authenticated} USING liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['admin'::text, 'owner'::text]) CHECK  |
| public.teacher_applications.Requesters can read their own teacher applications | SELECT {authenticated} USING ((requester_id = ( SELECT auth.uid() AS uid)) AND liveschool_internal.has_active_role(( SELECT auth.uid() AS uid), ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'support'::text, 'teacher'::text, 'student'::text, 'parent'::text])) CHECK  |
| public.teacher_profiles.Read active teacher profiles | SELECT {anon,authenticated} USING liveschool_internal.is_active_teacher(user_id) CHECK  |
| storage.objects.Finance receipt scoped read | SELECT {authenticated} USING ((bucket_id = 'finance-receipts'::text) AND finance_receipt_read_allowed(name)) CHECK  |
| storage.objects.Finance receipt upload | INSERT {authenticated} USING  CHECK ((bucket_id = 'finance-receipts'::text) AND finance_receipt_insert_allowed(name)) |

## table entries (70)

| Name | Details |
|---|---|
| academic.accommodations | RLS=true |
| academic.answer_reviews | RLS=true |
| academic.answers | RLS=true |
| academic.attempts | RLS=true |
| academic.audit | RLS=true |
| academic.bank | RLS=true |
| academic.exams | RLS=true |
| academic.grade_history | RLS=true |
| academic.questions | RLS=true |
| academic.releases | RLS=true |
| academic.rosters | RLS=true |
| academic.scopes | RLS=true |
| academic.versions | RLS=true |
| finance.agreements | RLS=true |
| finance.audit | RLS=true |
| finance.claims | RLS=true |
| finance.coupons | RLS=true |
| finance.delegations | RLS=true |
| finance.earnings | RLS=true |
| finance.entitlements | RLS=true |
| finance.expenses | RLS=true |
| finance.flags | RLS=true |
| finance.legacy_access | RLS=true |
| finance.managed_courses | RLS=true |
| finance.methods | RLS=true |
| finance.offers | RLS=true |
| finance.orders | RLS=true |
| finance.payouts | RLS=true |
| finance.postings | RLS=true |
| finance.refunds | RLS=true |
| public.account_roles | RLS=true |
| public.chat_messages | RLS=true |
| public.chat_participants | RLS=true |
| public.chat_threads | RLS=true |
| public.class_sessions | RLS=true |
| public.course_assignment_submissions | RLS=true |
| public.course_assignments | RLS=true |
| public.course_enrollment_review_events | RLS=true |
| public.course_enrollments | RLS=true |
| public.course_units | RLS=true |
| public.courses | RLS=true |
| public.grades | RLS=true |
| public.group_join_requests | RLS=true |
| public.group_members | RLS=true |
| public.group_payments | RLS=true |
| public.guardian_links | RLS=true |
| public.in_app_notifications | RLS=true |
| public.learning_groups | RLS=true |
| public.lesson_completions | RLS=true |
| public.lessons | RLS=true |
| public.owner_account_activity | RLS=true |
| public.permissions | RLS=true |
| public.profiles | RLS=true |
| public.role_permissions | RLS=true |
| public.roles | RLS=true |
| public.session_attendance | RLS=true |
| public.session_attendance_events | RLS=true |
| public.session_roster_entries | RLS=true |
| public.session_roster_snapshots | RLS=true |
| public.site_settings | RLS=true |
| public.stages | RLS=true |
| public.subjects | RLS=true |
| public.support_replies | RLS=true |
| public.support_request_activity | RLS=true |
| public.support_requests | RLS=true |
| public.teacher_applications | RLS=true |
| public.teacher_earnings | RLS=true |
| public.teacher_intake_challenges | RLS=true |
| public.teacher_intake_rate_limits | RLS=true |
| public.teacher_profiles | RLS=true |

## trigger entries (68)

| Name | Details |
|---|---|
| academic.questions.exam_freeze_questions | DELETE BEFORE EXECUTE FUNCTION academic.protect_question() |
| academic.questions.exam_freeze_questions | INSERT BEFORE EXECUTE FUNCTION academic.protect_question() |
| academic.questions.exam_freeze_questions | UPDATE BEFORE EXECUTE FUNCTION academic.protect_question() |
| academic.versions.exam_freeze_version | DELETE BEFORE EXECUTE FUNCTION academic.protect_version() |
| academic.versions.exam_freeze_version | UPDATE BEFORE EXECUTE FUNCTION academic.protect_version() |
| finance.agreements.finance_agreement_immutable | DELETE BEFORE EXECUTE FUNCTION finance.immutable() |
| finance.agreements.finance_agreement_immutable | UPDATE BEFORE EXECUTE FUNCTION finance.immutable() |
| finance.audit.finance_audit_immutable | DELETE BEFORE EXECUTE FUNCTION finance.immutable() |
| finance.audit.finance_audit_immutable | UPDATE BEFORE EXECUTE FUNCTION finance.immutable() |
| finance.postings.finance_adjust_after_refund | INSERT AFTER EXECUTE FUNCTION finance.adjust_refunded_earnings() |
| finance.postings.finance_posting_immutable | DELETE BEFORE EXECUTE FUNCTION finance.immutable() |
| finance.postings.finance_posting_immutable | UPDATE BEFORE EXECUTE FUNCTION finance.immutable() |
| public.account_roles.exams_role_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.account_roles.exams_role_roster | INSERT BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.account_roles.exams_role_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.class_sessions.class_session_teacher_consistency | INSERT BEFORE EXECUTE FUNCTION liveschool_internal.validate_class_session() |
| public.class_sessions.class_session_teacher_consistency | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.validate_class_session() |
| public.class_sessions.notify_session_change | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.class_sessions.session_roster_capture | INSERT AFTER EXECUTE FUNCTION liveschool_internal.capture_session_roster_on_insert() |
| public.course_assignment_submissions.notify_assignment_submission | INSERT AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.course_assignment_submissions.notify_assignment_submission | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.course_assignments.notify_new_assignment | INSERT AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.course_enrollment_review_events.enrollment_review_events_immutable | DELETE BEFORE EXECUTE FUNCTION liveschool_internal.reject_enrollment_review_event_mutation() |
| public.course_enrollment_review_events.enrollment_review_events_immutable | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.reject_enrollment_review_event_mutation() |
| public.course_enrollments.enrollment_identity_guard | INSERT BEFORE EXECUTE FUNCTION liveschool_internal.validate_enrollment_identity() |
| public.course_enrollments.enrollment_identity_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.validate_enrollment_identity() |
| public.course_enrollments.enrollment_review_audit | INSERT BEFORE EXECUTE FUNCTION liveschool_internal.enforce_enrollment_review_audit() |
| public.course_enrollments.enrollment_review_audit | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.enforce_enrollment_review_audit() |
| public.course_enrollments.exams_enrollment_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.course_enrollments.exams_enrollment_roster | INSERT BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.course_enrollments.exams_enrollment_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.course_enrollments.finance_approved_enrollment | INSERT AFTER EXECUTE FUNCTION finance.enrollment_approved() |
| public.course_enrollments.finance_approved_enrollment | UPDATE AFTER EXECUTE FUNCTION finance.enrollment_approved() |
| public.course_enrollments.notify_enrollment_decision | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.courses.course_archive_enrollment_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.prevent_course_archive_with_active_enrollments() |
| public.courses.exams_course_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.courses.exams_course_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.group_join_requests.group_request_capacity_guard | INSERT AFTER EXECUTE FUNCTION liveschool_internal.enforce_group_capacity() |
| public.group_join_requests.group_request_capacity_guard | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.enforce_group_capacity() |
| public.group_join_requests.group_request_lifecycle_guard | INSERT BEFORE EXECUTE FUNCTION liveschool_internal.prepare_group_request_write() |
| public.group_join_requests.group_request_lifecycle_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.prepare_group_request_write() |
| public.group_members.exams_membership_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.group_members.exams_membership_roster | INSERT BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.group_members.exams_membership_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.group_members.finance_group_membership | INSERT AFTER EXECUTE FUNCTION finance.member_added() |
| public.group_members.group_member_capacity_guard | INSERT AFTER EXECUTE FUNCTION liveschool_internal.enforce_group_capacity() |
| public.group_members.group_member_capacity_guard | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.enforce_group_capacity() |
| public.group_members.group_member_enrollment_guard | INSERT BEFORE EXECUTE FUNCTION liveschool_internal.validate_group_member_enrollment() |
| public.group_members.group_member_enrollment_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.validate_group_member_enrollment() |
| public.in_app_notifications.signal_notification_insert | INSERT AFTER EXECUTE FUNCTION liveschool_internal.signal_notification_insert() |
| public.learning_groups.exams_group_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.learning_groups.exams_group_roster | INSERT BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.learning_groups.exams_group_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.learning_groups.group_capacity_change_guard | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.enforce_group_capacity() |
| public.learning_groups.group_course_member_enrollment_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.validate_group_course_members() |
| public.learning_groups.group_session_history_guard | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.protect_group_session_history() |
| public.profiles.exams_account_roster | DELETE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.profiles.exams_account_roster | UPDATE BEFORE EXECUTE FUNCTION academic.freeze_before_scope_change() |
| public.session_attendance.notify_attendance_change | INSERT AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.session_attendance.notify_attendance_change | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.session_attendance_events.session_attendance_events_immutable | DELETE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.session_attendance_events.session_attendance_events_immutable | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.session_roster_entries.session_roster_entries_immutable | DELETE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.session_roster_entries.session_roster_entries_immutable | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.session_roster_snapshots.session_roster_snapshots_immutable | DELETE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.session_roster_snapshots.session_roster_snapshots_immutable | UPDATE BEFORE EXECUTE FUNCTION liveschool_internal.reject_attendance_history_mutation() |
| public.support_replies.notify_support_response | INSERT AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |
| public.teacher_applications.notify_teacher_review | UPDATE AFTER EXECUTE FUNCTION liveschool_internal.notify_application_event() |

## view entries (1)

| Name | Details |
|---|---|
| public.course_enrollment_review_audit | updatable=NO |

## Private application schema and Realtime

| Type | Name | Details |
|---|---|---|
| internal_function | liveschool_internal.can_access_attendance_session(p_session_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.can_access_group_chat(p_thread_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.can_read_attendance_row(p_session_id uuid, p_student_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.can_read_course_lessons(p_course_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.capture_session_roster_on_insert() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.consume_teacher_intake_limit(p_scope text, p_subject_key text, p_max_attempts integer, p_window interval) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.create_account_profile() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.enforce_enrollment_review_audit() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.enforce_group_capacity() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.expire_group_reservations() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.group_occupied_seats(p_group_id uuid, p_at timestamp with time zone) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.has_active_course_enrollment(p_student_id uuid, p_course_id uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.has_active_role(p_user_id uuid, p_roles text[]) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.is_active_teacher(p_user_id uuid) | security_definer=true, anon_execute=true, authenticated_execute=true |
| internal_function | liveschool_internal.messaging_academic(p_user uuid, p_teacher uuid, p_course uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.messaging_active(p_user uuid, p_roles text[]) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.messaging_can_read(p_thread uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.messaging_guardian_notification_visible(p_learner uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.messaging_is_active() | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.messaging_member(p_thread uuid, p_user uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.messaging_signal(p_user uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.messaging_support_notification_visible(p_ticket uuid) | security_definer=true, anon_execute=false, authenticated_execute=true |
| internal_function | liveschool_internal.messaging_ticket(p_ticket uuid, p_actor uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.notify_application_event() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.notify_event(p_user uuid, p_type text, p_key text, p_source uuid, p_learner uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.notify_learner(p_student uuid, p_type text, p_key text, p_source uuid) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.notify_session(p_session uuid, p_type text, p_key text) | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.notify_upcoming_sessions() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.prepare_group_request_write() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.prevent_course_archive_with_active_enrollments() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.protect_group_session_history() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.reject_attendance_history_mutation() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.reject_enrollment_review_event_mutation() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.signal_notification_insert() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.validate_class_session() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.validate_enrollment_identity() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.validate_group_course_members() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_function | liveschool_internal.validate_group_member_enrollment() | security_definer=true, anon_execute=false, authenticated_execute=false |
| internal_table | liveschool_internal.announcement_batches | RLS=true |
| policy | realtime.messages.Receive own LiveSchool refresh signals | SELECT {authenticated} USING ((extension = 'broadcast'::text) AND (topic = realtime.topic()) AND (realtime.topic() = ('liveschool:inbox:'::text &#124;&#124; (( SELECT auth.uid() AS uid))::text)) AND ( SELECT liveschool_internal.messaging_is_active() AS messaging_is_active)) CHECK  |
