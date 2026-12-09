// Browser ES6 module entry point for Walled City Express.

import { CityApplication } from "./core/CityApplication.js";

const app = new CityApplication();
if (typeof window !== "undefined") {
  window.__cityApp = app;
}
app.start();
