import guest from "./playwright.v21-guest.config";
const engine = process.env.INTERACTION_BROWSER;
const browserName = engine === "firefox" || engine === "webkit" ? engine : "chromium";
const config = {
  ...guest,
  use: { ...guest.use, browserName },
  name: "legacy-session",
  testMatch: "functional-interactions.ts",
  grep: /^(?!.*parent evidence across twelve workspaces)/,
  outputDir: "test-results/functional-interactions",
};
export default config;
