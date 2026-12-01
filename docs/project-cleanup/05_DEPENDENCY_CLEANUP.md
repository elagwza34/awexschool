# Dependency cleanup

Removed the direct @radix-ui/react-slot declaration. Button uses the public radix-ui/slot entry point. Dialog, Label and Tabs also use public per-primitive entry points. The installed exports were compared to the earlier barrel exports by identity. The transitive Slot package and all pinned versions remain unchanged.
