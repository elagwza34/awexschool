# Teacher identity documents

The applicant form on `/account/teacher` posts multipart data to `/account/teacher/documents`.
The proxy applies applicant session checks and a 6 MiB request limit. The handler in
`src/features/teachers/submit-teacher-documents.ts` accepts same-origin identity submissions only.
`recordIntake` checks the applicant, acceptance and agreement version, validates up to 5 MiB
of files, and confirms the stored actor before acknowledging receipt. Retries retain the first submission.
