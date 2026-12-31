import guest from "./playwright.v21-guest.config";
if(!guest.webServer||Array.isArray(guest.webServer))throw Error("Loopback server required");
const url="https://127.0.0.1:3185";
const config={...guest,grep:/Google local HTTP fixture/,outputDir:"test-results/interaction-tls",
  use:{...guest.use,baseURL:url,browserName:"webkit" as const,ignoreHTTPSErrors:true},
  webServer:[{...guest.webServer,command:"npm run start -- --port 3184",url:"http://127.0.0.1:3184/teachers/apply",
    env:{...guest.webServer.env,LIVESCHOOL_WEB_ORIGIN:url,LIVESCHOOL_GOOGLE_ORIGIN:url}},
    {command:"node scripts/test-interaction-tls.mjs",port:3185}]};
export default config;
