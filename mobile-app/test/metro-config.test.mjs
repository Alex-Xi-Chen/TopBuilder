// The emulator switch (src/test-build.js) is written into the bundle when the
// app is built, so Metro's cache has to keep builds with and without it apart
// (metro.config.js), or a build can reuse test-build.js built with the other
// setting. Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const configPath = require.resolve("../metro.config.js");

// The cache version metro.config.js gives a build made with the variable set to
// `value` (undefined: not set). Expo loads the file once for each build.
function cacheVersionWith(value) {
  const saved = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR;
  const set = (to) => {
    if (to === undefined) delete process.env.EXPO_PUBLIC_FIREBASE_EMULATOR;
    else process.env.EXPO_PUBLIC_FIREBASE_EMULATOR = to;
  };
  set(value);
  delete require.cache[configPath];
  try {
    return require(configPath).cacheVersion;
  } finally {
    set(saved);
    delete require.cache[configPath];
  }
}

test("Metro's cache version follows the emulator setting", () => {
  const release = cacheVersionWith(undefined);
  const emulator = cacheVersionWith("127.0.0.1");
  assert.notEqual(release, emulator);
  assert.equal(cacheVersionWith(""), release, "an empty value means no emulator, as in test-build.js");
  assert.equal(cacheVersionWith("127.0.0.1"), emulator, "the same setting keeps its cache");
  assert.notEqual(cacheVersionWith("10.0.2.2"), emulator, "another host is another build");
});
