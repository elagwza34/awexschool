# Database performance

Repository indexes already cover session start by group or teacher, enrollment by course, lesson completions by lesson, support queue status and creation time, support assignment and escalation, and finance postings by course and date. Validate these against scoped reporting execution plans before adding indexes.

The Admin dashboard runs separate exact counts over the same tables. A scoped aggregate can compute these counts in one scan per source using SQL FILTER clauses. No reporting query plans or latency figures have been verified.

The initial RPC rejects periods longer than 93 days. A fixture EXPLAIN ANALYZE returned in 1.847 ms with 38 shared buffer hits. That is a small-data smoke measurement of the function call. Production-size execution plans, nested aggregate plans, and latency benchmarks remain pending.

The revised activity query shares the scoped session, finance posting, and support case inputs between related metrics. The local 92-day smoke test over 10,000 isolated support fixtures returned in 14.334 ms with 176 shared-buffer hits. The seed count assertion passed and the fixture transaction rolled back. This measurement does not establish production latency or cost.
