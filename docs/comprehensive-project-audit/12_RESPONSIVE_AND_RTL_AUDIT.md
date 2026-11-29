# Responsive and RTL audit

See the [runtime matrix](25_RUNTIME_EVIDENCE.md) for the tested viewport/route combinations and evidence. The guest sample includes 320, 375, 390, 768, 1024, 1280, 1440 and 1920px. Messages resolves to the login gate in this sample. A document-width check detects page overflow; internal clipping, menu state and scrolling controls need separate inspection.

Shared navigation uses logical padding, an overflow strip, and scrolls its active link into view. Role hierarchy, visibility and focus at each width require new authenticated evidence. Previous Phase 02.5 role screenshots are historical and still useful when comparing role shell density. Arabic date, currency, identifier and keyboard behavior need assessment with representative populated views, particularly exam scheduling, finance, messages and parent learner selection.

The 56 Chromium observations returned no page-level horizontal overflow, with Arabic RTL on all samples. No responsive issue screenshot was produced because this check returned no overflow or automated rule violations. Scope is six guest public/auth routes plus the Messages login gate.
