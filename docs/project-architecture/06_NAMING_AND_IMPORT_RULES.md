# Naming and import rules

Use kebab-case filenames and descriptive exported functions. Use @/ for cross-module dependencies and relative paths within a module. A route may import a dashboard or feature. Features own validation, data access and business rules. Shared helpers and UI should stay independent of feature data and role page composition. Server-only credentials belong in infrastructure and must never flow to client components. Match existing Next.js client and server directives when moving code.
