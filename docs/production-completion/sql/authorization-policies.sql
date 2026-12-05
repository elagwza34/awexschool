-- Read-only authorization inventory for production matrices.
BEGIN READ ONLY;
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN
  ('account_roles', 'profiles', 'teacher_applications', 'teacher_intake_challenges',
   'teacher_intake_rate_limits', 'courses', 'course_units', 'lessons', 'guardian_links',
   'group_members', 'class_sessions', 'session_roster_entries', 'session_roster_snapshots',
   'session_attendance', 'session_attendance_events', 'remedial_classes', 'remedial_memberships',
   'remedial_permissions', 'remedial_activity', 'session_meetings', 'chat_threads', 'chat_participants',
   'chat_messages', 'in_app_notifications', 'support_requests', 'support_replies'))
  OR (schemaname = 'storage' AND tablename = 'objects')
  OR (schemaname = 'realtime' AND tablename = 'messages')
ORDER BY schemaname, tablename, policyname;
COMMIT;
