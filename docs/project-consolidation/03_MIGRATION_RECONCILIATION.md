# Migration reconciliation

The canonical executable directory contains 38 migration files. The production ledger returned 37 entries through 20261128170600_finance_accounting.sql. The sole new candidate is 20261128180000_reporting_activity.sql. Tracked migrations match deployed baseline a67ac78. No production SQL writes were performed.

Verification fixtures and historical deployment scripts are outside the executable chain. Preserve applied migration contents and do not replay historical scripts.
