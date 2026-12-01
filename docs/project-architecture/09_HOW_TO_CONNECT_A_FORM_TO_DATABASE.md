# Connect a form to the database

Use a feature Server Action. Parse and validate FormData on the server, retrieve the authenticated role, and authorize the target record before writing. Prefer existing transactional RPCs for multi-record operations. Preserve the current redirect or typed error contract. Verify that a successful form response matches a durable row after refresh, and that an unauthorized or invalid request leaves it unchanged.
