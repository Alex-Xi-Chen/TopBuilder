// The two vibrations (src/haptics.js), on a phone that vibrates and on one that refuses.
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// What makes a phone vibrate is not there in Node: the file gets a stand-in for it here.
let vibrate;
globalThis.expoHaptics = {
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
  impactAsync: (style) => vibrate("impact", style),
  notificationAsync: (type) => vibrate("notification", type),
};
const source = fs.readFileSync(new URL("../src/haptics.js", import.meta.url), "utf8");
const inNode = source.replace(/^import (\{.*\}) from "expo-haptics";$/m, "const $1 = globalThis.expoHaptics;");
const { success, tick } = await import(`data:text/javascript,${encodeURIComponent(inNode)}`);

test("a phone that refuses to vibrate, or cannot, breaks nothing", async () => {
  const asked = [];
  for (const refuses of [false, true]) {
    vibrate = async (...what) => {
      asked.push(what.join(" "));
      if (refuses) throw new Error("This phone cannot vibrate.");
    };
    await tick();
    await success();
  }
  assert.deepEqual(asked, ["impact light", "notification success", "impact light", "notification success"]);
});
