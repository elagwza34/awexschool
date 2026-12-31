import base from "./playwright.interactions.config";
const config={...base,testMatch:"mobile-ui.ts",grep:/Mobile UI /,outputDir:"test-results/mobile-ui"};
export default config;
