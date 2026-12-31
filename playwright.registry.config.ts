import base from "./playwright.interactions.config";
if(!base.webServer||Array.isArray(base.webServer))throw Error("Local server required");
const config={
  ...base,
  testMatch:"interaction-registry.ts",
  grep:/Interaction registry /,
  outputDir:"test-results/registry-browser",
  webServer:{...base.webServer,env:{...base.webServer.env,LIVESCHOOL_INTERACTION_TEST:"1"}},
};
export default config;
