# Production acceptance

Starting release a0e0e52 and 38 applied migrations. The backup waiver remains in effect, and recovery and Storage quota remain unverified. The release does not change payment configuration, receipt uploads, or Site Lock settings.

## Production evidence

Hostinger completed deployment of ef18714ac622c98f01018e7cdc6a715145a036fd from GitHub main. The production migration ledger remained at 38 entries, and receipt uploads were disabled. The home and reports routes returned HTTP 401 to an unsigned browser both before and after, consistent with the existing global Site Lock.

Eight authenticated QA roles opened 14 dashboard and workflow screens. Each screen was sampled at eight widths with zero document-level horizontal overflow. Every role opened its compact notification panel, triggered history loading, and verified that the panel fit at 320 CSS pixels. All ten dedicated QA profiles and Auth accounts were retired. The QA course returned to draft and the group to inactive.

For the same set of screens, initial notification history requests fell from 34 to 2 across the 1.1-second observation windows. The two remaining history requests were on the full notifications page. Initial unread requests moved from 34 to 32. Request counts include the existing reconciliation behavior.
