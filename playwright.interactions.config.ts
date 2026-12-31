import guest from "./playwright.v21-guest.config";
const config = {
  ...guest,
  name: "legacy-session",
  testMatch: "functional-interactions.ts",
  grep: /^(?!.*parent evidence across twelve workspaces)/,
  outputDir: "test-results/functional-interactions",
};
export default config;
