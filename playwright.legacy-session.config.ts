import prebuilt from "./playwright.v21-guest.config";
import guest from "./playwright.teacher-guest.config";
import { startingSessions } from "./tests/legacy-sessions";

const titles = [...startingSessions.keys()].map(title => title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const base = process.env.LIVESCHOOL_PREBUILT_PREVIEW === "1" ? prebuilt : guest;
if (!base.webServer || Array.isArray(base.webServer)) throw Error("Expected loopback web server");
const config = {
  ...base,
  webServer: { ...base.webServer, command: base.webServer.command + " --hostname 127.0.0.1" },
  name: "legacy-session",
  testMatch: ["assignments.spec.ts","content-integration.spec.ts","content.spec.ts","dashboards.spec.ts","enrollments.spec.ts","follow-up.spec.ts","group-chat.spec.ts","group-registration.spec.ts","logic-fixes.spec.ts","management.spec.ts","permissions.spec.ts","refined-ui.spec.ts","sessions-attendance.spec.ts","shared-calendar.spec.ts","staff.spec.ts","student-calendar.spec.ts","student-navigation.spec.ts","student-profile.spec.ts","teacher-finance.spec.ts","teacher-navigation.spec.ts","teacher-subjects.spec.ts"],
  grep: new RegExp(" (?:" + titles.join("|") + ")$"),
  use: { ...base.use, actionTimeout: 7000 },
};
export default config;
