// How long the logo stays as the app opens (src/opening.js).
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canOpen, LONGEST } from "../src/opening.js";

test("the app opens when everything is known, or a second after the fonts", () => {
  // Everything is known, of nobody or of Anna, but for `change`.
  const nobody = (change) => canOpen({ fonts: true, ticks: true, account: true, uid: null, reviews: "idle", waited: 0, ...change });
  const anna = (change) => nobody({ uid: "anna", reviews: "ready", ...change });
  assert.deepEqual([nobody(), anna()], [true, true]);

  // Each thing that is missing keeps the logo there, for a second at most. `idle` is
  // what the store of the reviews says until it has begun to load them.
  const missing = {
    "the ticks": nobody({ ticks: false }),
    "who is signed in": nobody({ account: false }),
    "their reviews": anna({ reviews: "loading" }),
    "their reviews, just after the sign-in is known": anna({ reviews: "idle" }),
  };
  for (const [what, open] of Object.entries(missing)) assert.equal(open, false, what);
  const late = { ticks: false, account: false, reviews: "loading" };
  assert.equal(LONGEST, 1000);
  assert.deepEqual([anna({ ...late, waited: 999 }), anna({ ...late, waited: 1000 })], [false, true]);

  // Reviews that could not be loaded are not waited for: Home says so.
  assert.equal(anna({ reviews: "error" }), true);

  // Without the fonts there is nothing to show, however long that takes.
  assert.deepEqual([nobody({ fonts: false }), nobody({ fonts: false, waited: 60000 })], [false, false]);
});
