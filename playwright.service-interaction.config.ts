import base from "./playwright.interactions.config";
if(!base.webServer||Array.isArray(base.webServer))throw Error("Loopback test server required");
const config={
  ...base,
  testMatch:"service-interaction.ts",
  grep:/Connected customer service transitions/,
  webServer:{...base.webServer,env:{...base.webServer.env,INTERACTION_DB_SECRET:"",PGPASSWORD:""}},
};
export default config;
