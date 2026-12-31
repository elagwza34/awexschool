import base from "./playwright.v21-guest.config";
const config={...base,name:"legacy-session",grep:/Audit (manager|customer_service|support|student|parent|teacher|admin)$/,testMatch:"usability.spec.ts",outputDir:"test-results/usability",workers:1};
export default config;
