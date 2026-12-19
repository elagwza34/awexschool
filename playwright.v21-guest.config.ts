import guest from "./playwright.teacher-guest.config";
if (!guest.webServer || Array.isArray(guest.webServer)) throw Error("Expected loopback guest fixture");
const acceptance = {
  ...guest,
  webServer: { ...guest.webServer, command: "npm run start -- --port 3101" },
};

export default acceptance;
