# LiveSchool UX Remediation — Forms and Financial UX Changes

## Forms and date/time controls (Priority 4)

### Verified existing behavior
Localized date/time controls are already in place:

| Control | Implementation | Timezone |
|---|---|---|
| Exam `opens_at` / `closes_at` | `type="datetime-local"` with `cairoOperationInput()` | Africa/Cairo |
| Exam `deadline` (accommodation) | `type="datetime-local"` with `cairoOperationInput()` | Africa/Cairo |
| Remedial class `starts` / `ends` | `type="date"` (HTML5 date input) | Server-stored |
| Remedial session `starts` | `type="datetime-local"` with `cairoSessionInput()` | Africa/Cairo |
| Finance report `from` / `until` | `type="date"` | Server-stored |

Server-side validation:
- `parseCairoSessionStart` validates `datetime-local` values against Cairo offset candidates (UTC+2/UTC+3 DST-aware)
- `cairoOperationInput` round-trips values through Cairo formatting
- Finance `dateBound` validates `YYYY-MM-DD` and rejects out-of-range timestamps

### Not addressed (deferred)
- LS-009 residual: No split date/time controls with explicit persisted timezone in all forms — existing `datetime-local` is acceptable but could be enhanced
- Unsaved-change warnings before navigating away from dirty forms (UX-007)
- Concurrent update handling (optimistic locking / last-write-wins detection)

## Financial UX (Priority 4)

### Verified existing behavior

**LS-013 — URL-based payment success claims:**
Existing unit tests confirm Finance feedback is tied to authorized server action result, not URL state. The `FinanceWorkspace` renders status based on RPC results, not `query.status` alone.

**LS-014 — Unavailable report timestamps:**
`financeReportRange` returns `null` when `finance_report_clock` is unavailable, rendering "تعذّر تحديد فترة التقرير. اختر تاريخ بداية ونهاية صالحين." instead of Unix Epoch.

**LS-006 — CSV export sanitization:**
`financeTransactionsCsv` in `src/features/finance/export.ts`:
- Quotes all text fields with RFC 4180 escaping (`""` for embedded quotes)
- Neutralizes formula prefixes (`=`, `+`, `@`, `-`, tab, CR, LF)
- Prepends UTF-8 BOM (`\uFEFF`)
- Uses CRLF line endings
- Validates `amount_minor` as signed integer and `id` as safe non-negative integer
Unit tests confirm CSV preserves negative numeric entries and rejects formula/delimiter injections.

### Not addressed (deferred)
- Finance uploaded receipts remain disabled (LS-011 — commercial configuration gate)
- Finance CSV encoding verified; no changes needed
