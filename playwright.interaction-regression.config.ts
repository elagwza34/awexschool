import guest from "./playwright.v21-guest.config";
const config={
  ...guest,
  timeout:120000,
  projects:[
    {name:"chromium",use:{browserName:"chromium" as const}},
    {name:"firefox",use:{browserName:"firefox" as const}},
    // The Secure cookie exchange is run separately over HTTPS using test:interactions:tls.
    {name:"webkit",use:{browserName:"webkit" as const},grepInvert:/Google local HTTP fixture/},
  ],
};
export default config;
