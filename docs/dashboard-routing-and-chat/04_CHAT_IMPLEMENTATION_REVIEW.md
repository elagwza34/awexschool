# Chat implementation review

The deployed inbox is the persistent RPC-backed workflow. Legacy chat components retain their isolated preview behavior and redirect to that inbox in production. Conversation history uses existing timestamp and ID cursors. The inbox uses the existing private Realtime channel and periodic reconnection reconciliation. Scope decisions remain in the existing database functions and policies.
