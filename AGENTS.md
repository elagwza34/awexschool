# LiveSchool workspace

- The only authorized development workspace is `D:/Projects-code/liveschool`.
- Before running development commands, verify the working directory and the root returned by `git rev-parse --show-toplevel`. Correct any mismatch before proceeding.
- Keep application source, tests, and development scripts inside the canonical repository. Never store standalone migrations outside the canonical repository. Store executable migrations in `supabase/migrations` and project documentation in `docs`.
- Do not create external worktrees, duplicate repositories, AppData or temporary implementation directories, or standalone external implementation files. Any new external development workspace requires explicit authorization.
- Installed tools, generated operating-system temporary files, securely stored credentials, and backups are exceptions. Keep credentials and database backups out of Git.
- Leave Phase 02.4 pending until it is complete and validated.

## Module boundaries

- Keep one presentation module for each of the seven dashboard interfaces under src/dashboards. Owner and Admin share src/dashboards/admin and the /admin route with their existing server authorization.
- Keep Next.js routes thin and put reusable business rules, validation and operations in the owning feature under src/features. Avoid creating empty folders or duplicate implementations.
- Put dependency-free reusable helpers and generic components under src/shared. Keep Supabase clients under src/lib/supabase and server secrets behind server-only boundaries.
- Use descriptive kebab-case filenames, @/ for cross-module imports, and relative imports within a module. Preserve route metadata and server/client directives during moves.
- Keep applied migration files byte-for-byte unchanged. Verify new migrations and behavior locally with the appropriate isolated database tests.
- Update the developer guides for module or route ownership changes. Run TypeScript, ESLint, unit tests and applicable browser or database contracts before committing structural changes.

ترجع وظائف فصول التقوية إلى src/features/remedial-classes، وتُستخدم قواعد العضوية في محادثة الفصل. أي رابط اجتماعات يمر عبر src/features/integrations/meetings، وتظل صلاحية الانضمام في قاعدة البيانات. تحقق من العزل قبل تغيير نطاق أي محادثة أو رابط مشاركة.
