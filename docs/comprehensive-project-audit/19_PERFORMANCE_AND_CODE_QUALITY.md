# Performance and code quality

The current production-mode build, typecheck and lint passed. The npm advisory scan returned zero reported vulnerabilities. That is the advisory result for the lockfile at scan time.

Compare with [Phase 02.5 lab baseline](../phase-02-5/04_PERFORMANCE_BASELINE.md), which recorded 255,653 homepage JS bytes and a 1,034,770-byte secondary hero before remediation. Eight fresh loopback lab profiles cover home, home-2, course catalog and login at two widths. The home measured 191,933 script bytes in this capture, compared with 255,653 in the historical observation. Different observation windows and runtime conditions preclude a release-controlled reduction claim. Field Core Web Vitals, representative production query latency and authenticated request waterfalls remain unmeasured.

The service activity query can be bounded and paginated if measurements justify it (LS-010). Prioritize authenticated bundle and query traces for Finance, assessments, reports and message inbox before changing caches or client provider layout. Inspect active Realtime listener lifecycle and request count on long sessions. A large exact count or shared client provider is a hypothesis until profiled.
