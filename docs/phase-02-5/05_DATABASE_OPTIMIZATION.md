# Database optimization

The compact notification badge maintains the existing scoped unread request. The five-row history query waits for the disclosure to open. The full notifications page suppresses the duplicate compact instance. Realtime subscriptions and reconciliation retain their existing authorization.

Existing recipient history and unread indexes remain available. The production read-only owner history plan returned zero rows in 1.78 ms with seven shared buffer hits. This sparse plan did not justify a new index or a migration.

Paired authenticated production observations recorded 34 to 2 initial notification-history reads across 14 screens. All compact panels deferred history until opened. The full notifications page handled the remaining two reads from its own component.
