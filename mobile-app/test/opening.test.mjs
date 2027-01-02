// How long the logo stays as the app opens (src/opening.js).
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canOpen, LONGEST } from "../src/opening.js";

test("the app opens when everything is known, or a second after the fonts", () => {
  // Everything is known, of nobody or of Anna, but for `change`.
  const nobody = (change) => canOpen({ fonts: true, ticks: true, account: true, uid: null, requests: "idle", reviews: "idle", waited: 0, ...change });
  const anna = (change) => nobody({ uid: "anna", requests: "ready", reviews: "ready", ...change });
  assert.deepEqual([nobody(), anna()], [true, true]);

  // Each thing that is missing keeps the logo there, for a second at most, and so do all
  // of them. `idle` is what the store of the reviews says until it has begun to load them,
  // and that of the requests before it has heard who is there.
  assert.equal(LONGEST, 1000);
  const missing = {
    "the ticks": (waited) => nobody({ ticks: false, waited }),
    "who is signed in": (waited) => nobody({ account: false, waited }),
    "their requests": (waited) => anna({ requests: "loading", waited }),
    "their requests, just after the sign-in is known": (waited) => anna({ requests: "idle", waited }),
    "their reviews": (waited) => anna({ reviews: "loading", waited }),
    "their reviews, just after the sign-in is known": (waited) => anna({ reviews: "idle", waited }),
    "all of it": (waited) => anna({ ticks: false, account: false, requests: "loading", reviews: "loading", waited }),
  };
  for (const [what, open] of Object.entries(missing)) assert.deepEqual([0, 999, 1000].map(open), [false, false, true], what);

  // What could not be loaded is not waited for: Home says so.
  assert.deepEqual([anna({ requests: "failed" }), anna({ reviews: "error" }), anna({ requests: "failed", reviews: "error" })], [true, true, true]);

  // Without the fonts there is nothing to show, however long that takes.
  assert.deepEqual([nobody({ fonts: false }), nobody({ fonts: false, waited: 60000 })], [false, false]);
});
