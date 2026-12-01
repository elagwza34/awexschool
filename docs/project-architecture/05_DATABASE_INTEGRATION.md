# Database integration

Use src/lib/supabase/browser.ts for the public browser client and src/lib/supabase/server.ts for verified sessions. Browser subscriptions and RLS reads use the session. Use privileged server access only when the existing workflow requires it and an explicit server guard has verified authorization. Provisioning and data migrations use supabase/migrations. Historical bundles are archived in docs/database-history and should be treated as historical evidence. Current SQL contracts live in tests/database and supabase/tests.

- 20261201120000_remedial_classes.sql يضيف الفصول والعضويات والتفويض وسجل النشاط.
- 20261201121000_manual_session_meetings.sql يربط رابط المشاركة بالحصة القائمة.
- 20261201122000_remedial_messaging.sql يربط المحادثة بالفصل ويعيد استخدام تخزين الرسائل والإشعارات.
