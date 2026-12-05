# Dashboard navigation and account payments

## Role changes

| Role | Before | Local change |
|---|---|---|
| Student | Separate finance link and a combined communication/report group | My Account contains Payments. Chats uses /messages, and Reports opens /reports?domain=academic. |
| Owner and Admin | Notification sidebar link and a sidebar sign-out form | Shared header bell. The user name opens My Account for sign-out. Existing role-specific administration links remain. |
| Teacher, Parent, Manager, Customer Service and Support | Dashboard notification shortcut with a separate notification list route | Shared header bell and the existing role-specific destinations. My Account holds sign-out. |

All authenticated dashboards have a single-row, horizontally scrollable mobile navigation. The active item is scrolled into view. Desktop navigation retains the existing grouping. The public-site header retains its social links. The compact dashboard header omits public social and sign-out controls.

The bell uses existing inbox subscriptions, scoped notification reads and the existing mark-as-read RPC. It hides the zero badge, shows 99+ above 99, and supports keyboard opening and Escape. The old notification page returns to My Account, where the bell is available. The student finance URL redirects to the Payments anchor in My Account. Both finance views reuse the authorized finance component. Student reports use the existing academic reporting RPC and its server-side scope.

## Verification and rollout

The opt-in read-only browser assertions use approved role sessions and widths 320, 375, 390, 768 and 1440. Configure LIVESCHOOL_QA_DASHBOARD_UX=1 only against a running candidate instance with approved sessions. Authenticated screenshots, interactive notification counts and live finance operations require fixtures. Production deployment remains blocked by the open authorization incident and those release checks.

The dashboard patch requires no SQL. The local security commit is separate. See [the open incident report](18_STUDENT_AUTHORIZATION_INCIDENT.md).

Local checks passed on the candidate: TypeScript, optimized production build, 384 unit tests, isolated PostgreSQL security contracts, and 16 Chromium auth and chat regressions. ESLint completed with five existing warnings in the admin chat sidebar and zero errors. The Chromium run covered guest controls and public/guest responsive behavior. Authenticated dashboard responsive screenshots and live role workflows remain pending.
