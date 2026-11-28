# Test results

The final Windows unit run passed all 324 tests, including both 30-second Site Lock contention subtests. The earlier batched-fixture run passed the targeted suite but timed out in the full suite. The final change separated the fixture setup budget from the contention deadline and retained every assertion.

Analytics browser, database, export, performance and production acceptance tests remain pending.
