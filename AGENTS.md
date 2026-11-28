# LiveSchool workspace

- The only authorized development workspace is `D:/Projects-code/liveschool`.
- Before running development commands, verify the working directory and the root returned by `git rev-parse --show-toplevel`. Correct any mismatch before proceeding.
- Keep application source, tests, and development scripts inside the canonical repository. Never store standalone migrations outside the canonical repository. Store executable migrations in `supabase/migrations` and project documentation in `docs`.
- Do not create external worktrees, duplicate repositories, AppData or temporary implementation directories, or standalone external implementation files. Any new external development workspace requires explicit authorization.
- Installed tools, generated operating-system temporary files, securely stored credentials, and backups are exceptions. Keep credentials and database backups out of Git.
- Leave Phase 02.4 pending until it is complete and validated.
