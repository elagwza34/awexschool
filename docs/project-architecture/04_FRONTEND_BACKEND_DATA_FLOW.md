# Frontend and backend data flow

The proxy enforces public and protected routes. A portal boundary and its server page verify the authenticated account before reading scope-specific data. The page passes only required values to its presentation. A form posts to its feature Server Action, which validates input and verifies role and record scope before invoking the authoritative table or RPC. The action returns a typed outcome or redirects to the existing feedback state. PostgREST errors remain distinct from valid empty results.

See the [attendance example](13_COMPLETE_REAL_FEATURE_EXAMPLE.md).
