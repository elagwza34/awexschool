# Dashboard control acceptance

This matrix tracks executed controls separately from the earlier URL-only route matrix. No result is inferred from a route returning HTTP 200. Production mutation tests use only the dedicated QA cohort.

| Control area | This release coverage |
| --- | --- |
| Legacy chat aliases | All six through the guest login gate. Authenticated valid-thread, invalid-thread, and repeated-value checks passed for each alias. |
| Canonical conversation navigation | Valid, invalid, repeated and unauthorized conversation selection, refresh, browser back, notifications and ticket links. |
| Shared dashboard controls | Role login, Messages shortcut, search and sign-out tested per role. |
| Academic, finance and admin mutations | Existing scoped integration evidence remains applicable. Exhaustive fresh per-control production acceptance remains open. |
| Receipt upload controls | Blocked pending verified capacity. No production flag change. |

## Executed production scenarios on faa842a

Verified 57 of 57 executed scenarios across all eight roles. The second Student account exercised the unauthorized deep-link case. Conversation persistence was checked against an existing dedicated QA message. The isolated build covered the six guest redirects in Chromium, Firefox, and WebKit.

| QA role | Control scenario | Result |
| --- | --- | --- |
| owner | dashboard login | PASS |
| owner | dashboard Messages shortcut | PASS |
| owner | inbox search no-match and clear | PASS |
| admin | dashboard login | PASS |
| admin | dashboard Messages shortcut | PASS |
| admin | inbox search no-match and clear | PASS |
| manager | dashboard login | PASS |
| manager | dashboard Messages shortcut | PASS |
| manager | inbox search no-match and clear | PASS |
| customer_service | dashboard login | PASS |
| customer_service | dashboard Messages shortcut | PASS |
| customer_service | inbox search no-match and clear | PASS |
| support | dashboard login | PASS |
| support | dashboard Messages shortcut | PASS |
| support | inbox search no-match and clear | PASS |
| teacher | dashboard login | PASS |
| teacher | dashboard Messages shortcut | PASS |
| teacher | inbox search no-match and clear | PASS |
| student1 | dashboard login | PASS |
| student1 | dashboard Messages shortcut | PASS |
| student1 | inbox search no-match and clear | PASS |
| parent1 | dashboard login | PASS |
| parent1 | dashboard Messages shortcut | PASS |
| parent1 | inbox search no-match and clear | PASS |
| admin | /admin/chat valid thread redirect | PASS |
| admin | /admin/chat invalid and repeated selection | PASS |
| teacher | /teacher/chat valid thread redirect | PASS |
| teacher | /teacher/chat invalid and repeated selection | PASS |
| teacher | /teacher/admin-chat valid thread redirect | PASS |
| teacher | /teacher/admin-chat invalid and repeated selection | PASS |
| student1 | /student/chat valid thread redirect | PASS |
| student1 | /student/chat invalid and repeated selection | PASS |
| student1 | /student/admin-chat valid thread redirect | PASS |
| student1 | /student/admin-chat invalid and repeated selection | PASS |
| parent1 | /parent/admin-chat valid thread redirect | PASS |
| parent1 | /parent/admin-chat invalid and repeated selection | PASS |
| teacher | selected thread survives refresh | PASS |
| teacher | inbox links and browser back | PASS |
| teacher | message notification destination | PASS |
| student1 | support ticket alias | PASS |
| student2 | unauthorized direct link survives login and is denied | PASS |
| owner | schedule calendar and sessions tabs | PASS |
| admin | schedule calendar and sessions tabs | PASS |
| teacher | calendar date input and day/week toggle | PASS |
| student1 | calendar date input and day/week toggle | PASS |
| parent1 | calendar date input and day/week toggle | PASS |
| manager | staff queue search and status filter | PASS |
| customer_service | staff queue search and status filter | PASS |
| support | staff queue search and status filter | PASS |
| owner | sign out and protected inbox denial | PASS |
| admin | sign out and protected inbox denial | PASS |
| manager | sign out and protected inbox denial | PASS |
| customer_service | sign out and protected inbox denial | PASS |
| support | sign out and protected inbox denial | PASS |
| teacher | sign out and protected inbox denial | PASS |
| student1 | sign out and protected inbox denial | PASS |
| parent1 | sign out and protected inbox denial | PASS |

This release verified the controls above. Exhaustive dashboard edit, save, archive, and payment control acceptance remains open. Receipt upload acceptance remains gated by verified Storage capacity.
