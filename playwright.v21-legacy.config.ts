import config from "./playwright.legacy.config";

const acceptance = {
  ...config,
  use: { ...config.use, actionTimeout: 7000 },
  workers: 2,
  fullyParallel: true,
};

export default acceptance;
