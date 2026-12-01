# Deleted files register

- write_attendance.py, write_attendance_part1.py and write_attendance_part2.py were one-off writers for the already checked-in attendance implementation. The dependency search found no operational callers. Their source remains recoverable from 59bda05.
- server.log was a 235-byte local Next startup log for loopback port 3100. Its only content was the standard startup command and readiness timings.
- playwright.reuse.config.ts and start-test-server.bat were pre-existing untracked local tooling and were preserved. They are excluded from these commits.
