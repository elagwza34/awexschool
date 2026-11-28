# Migration reconciliation

The canonical executable directory contains 38 migration files. The production ledger returned 37 entries through 20261128170600_finance_accounting.sql. The sole new candidate is 20261128180000_reporting_activity.sql. Tracked migrations match deployed baseline a67ac78. No production SQL writes were performed.

Verification fixtures and historical deployment scripts are outside the executable chain. Preserve applied migration contents and do not replay historical scripts.

A branch-tip hash comparison found one historical content conflict. Version 20261124010000 has blob f80a6323 on the old Phase 01 remediation and integration branches and blob 190056d7 on the deployed baseline and canonical main. The deployed-baseline version remains executable. The older version is recoverable through its branches and was excluded from the active chain.
