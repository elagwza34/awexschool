# Chat and notifications

Production has base chat, support tickets, notifications, and a private per-user Broadcast policy. The local remedial migration adds one conversation per active class, limits membership to its current teacher and students, and adds activity notifications. The production backing column and RPC are present.

The original pending migration would overwrite the existing finance entitlement predicate for student group chat. Use the corrected copy referenced in the owner handoff. Standard messages, support, assignment notifications, notification read state and live Broadcast still need authenticated production verification. Course review and decision notification delivery to roleless applicants remain open. The production decision trigger already serves linked requesters.

The production remedial chat migration is verified. All six inspected chat routines match the corrected workspace, including the finance predicate, and the notification trigger is enabled. Parent class visibility stays separate from chat membership. Authenticated message persistence, unread updates and realtime delivery remain unverified on production.
