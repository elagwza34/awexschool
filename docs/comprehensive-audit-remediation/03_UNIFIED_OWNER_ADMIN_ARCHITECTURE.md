# Unified Owner and Admin

Both roles use /admin for the canonical administrative home. /owner is retained as a legacy redirect behind its existing role gate. The common administration renderer provides a desktop sidebar and collapsible domains at narrower widths. Shared record routes select this same experience for the administrative persona. The Owner-only domain remains conditional. Account changes continue through owner-scoped server actions and database permissions.

Roles, grants, audit history, existing account identities and RLS remain as deployed. No role inheritance or Supabase migration was introduced. Admin role cannot obtain Owner authority by opening a shared page, manipulating a route or expanding a disclosure. The current home retains existing live counters, review links and Owner-only widgets. Dedicated authenticated visual and action checks are pending.
