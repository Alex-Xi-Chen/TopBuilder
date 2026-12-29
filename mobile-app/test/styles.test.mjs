// What the app's styles may not use. The browser check cannot find it, because
// the web build still has what a phone no longer has. Runs with the other app
// tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const app = new URL("../", import.meta.url);

// React Native 0.86 has dropped it, so that on a phone `...StyleSheet.absoluteFillObject`
// adds nothing, without an error: what should lie over a page stands in the middle of it.
test("no style is made of absoluteFillObject: absoluteFill has taken its place", () => {
  const files = ["App.js", ...fs.readdirSync(new URL("src/", app), { recursive: true }).filter((file) => file.endsWith(".js")).map((file) => `src/${file}`)];
  assert.ok(files.includes("src/screens/tour.js"));
  assert.deepEqual(files.filter((file) => fs.readFileSync(new URL(file, app), "utf8").includes("absoluteFillObject")), []);
});
