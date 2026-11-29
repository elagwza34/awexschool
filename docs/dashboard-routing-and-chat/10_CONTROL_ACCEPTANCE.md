# Dashboard control acceptance

This matrix tracks executed controls separately from the earlier URL-only route matrix. No result is inferred from a route returning HTTP 200. Production mutation tests use only the dedicated QA cohort.

| Control area | This release coverage |
| --- | --- |
| Legacy chat aliases | All six through the guest login gate. Authenticated redirect and context checks run separately. |
| Canonical conversation navigation | Valid, invalid, repeated and unauthorized conversation selection, refresh, browser back, notifications and ticket links. |
| Shared dashboard controls | Role login, Messages shortcut, search and sign-out tested per role. |
| Academic, finance and admin mutations | Existing scoped integration evidence remains applicable. Exhaustive fresh per-control production acceptance remains open. |
| Receipt upload controls | Blocked pending verified capacity. No production flag change. |
