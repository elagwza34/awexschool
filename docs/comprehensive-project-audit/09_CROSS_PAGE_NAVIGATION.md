# Cross-page navigation and context

| Flow | Existing path | Missing evidence or improvement |
|---|---|---|
| Teacher to assigned courses | Teacher course list and course detail links | Link profile/teacher record directly to authorized assigned courses. |
| Course to enrolled learners or groups | Separate Admin catalog and enrollment/group sections | Preserve course ID and authorized date/filter scope. |
| Group to schedule or attendance | Separate teacher group, sessions, schedule, attendance routes | Use group/session selection in scoped URLs. |
| Session to attendance | Teacher attendance has session controls | Preserve selected session across edit, cancel and return; recheck late change/frozen roster. |
| Student to progress or subscriptions | Progress and Finance in role navigation; old subscriptions preview has its own route | Define selected student/course link contract and canonical subscription destination. |
| Subscription to payments | Finance renders customer orders and payment workflows | Fresh per-record link and filters review remains open. |
| Exam to results | Exam attempt and management pages | Test API/state consistency through grading, publish and correction. |
| Assignment to submissions | Teacher assignment workspace | Preserve selected assignment/group through reload and pagination. |
| Support request to worker | Staff workspace assignment/escalation and reply actions | Explicit case deep link and scoped employee link should be reviewed. |
| Notification to record | Thread, ticket and teacher application routes retain identifiers | Most other notices retain only the module. LS-005. |
| Message notification to conversation | Canonical helper and six aliases | Prior production refresh, back, invalid and unauthorized checks passed. |
| Report to record | Report metric links and pagination retain prior query | Current drill-down shows aggregate rows; scope future record-level detail separately. |

Verify allowed or stale IDs at page and RPC layers. Cases for approval include nested active state, filters after browser back, reload, selected learner and loss of access. The [historical acceptance](../dashboard-routing-and-chat/10_CONTROL_ACCEPTANCE.md) covers message context explicitly.
