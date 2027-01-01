// Who is taken along as the conversation grows, and who is left where they read
// (src/following.js). The browser check sees the page move, but has no finger to draw it with.
// So here one does, on a page that says of itself what React Native's ScrollView says on an
// iPhone, in the same order. Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createFollowing } from "../src/following.js";

const LINE = 22;

// A page of 600 points with so much in it, from its end or its top. `went` are the ways to
// the end that the app has begun, each as whether it is animated. Down is a positive number.
function page({ content = 2000, height = 600, atEnd = true } = {}) {
  const is = { y: 0, content: 0, height: 0 };
  const went = [];
  let asked = []; // the ways to the end that have not been gone yet
  let way = null; // on which the page runs on since a finger has let it go: { from, to }
  const says = (target) => ({
    contentOffset: { y: is.y },
    ...(target === undefined ? {} : { targetContentOffset: { y: target } }),
    contentSize: { height: is.content },
    layoutMeasurement: { height: is.height },
  });
  const following = createFollowing({ atEnd, toEnd: (animated) => asked.push(animated) });
  const goes = () => {
    for (const animated of asked.splice(0)) {
      went.push(animated);
      way = null;
      is.y = Math.max(0, is.content - is.height);
      following.moved(says());
      following.rested(says()); // which an iPhone says at the end of such a way too
    }
  };
  // (It does not stand beyond its end.)
  const to = (y) => {
    is.y = Math.min(y, Math.max(0, is.content - is.height));
    following.moved(says());
    goes();
  };
  const phone = {
    went,
    following,
    says,
    left: () => is.content - is.height - is.y,
    // The conversation gets longer, by lines or by so much, or the page higher or lower.
    grows(lines = 1, by = LINE) {
      for (let line = 0; line < lines; line += 1) {
        is.content += by;
        following.grew(390, is.content, true);
        goes();
      }
    },
    becomes(high) {
      is.height = high;
      return following.laidOut(high);
    },
    // A finger takes hold of the page, draws it (the last bit of that is told only as the
    // finger leaves), and lets it go, so that it runs on by so much or not at all. How far it
    // has got on that way is a share of it, and at last it rests.
    takes() {
      way = null;
      following.held(says());
    },
    draws(by) {
      const from = is.y;
      for (let step = 1; step < 10; step += 1) to(from + (by * step) / 10);
      is.y = from + by;
    },
    letsGo(by = 0) {
      way = by ? { from: is.y, to: is.y + by } : null;
      following.letGo(says(is.y + by));
      goes();
    },
    runs(share) {
      if (way) to(way.from + (way.to - way.from) * share);
    },
    rests() {
      if (way) following.rested(says());
    },
    // It moves without a finger, as by VoiceOver. An iPhone tells the end of such a way too,
    // and where that was once more.
    jumps(by) {
      to(is.y + by);
      following.moved(says());
      following.rested(says());
      goes();
    },
    // Whether one more line takes the page along.
    follows() {
      went.length = 0;
      phone.grows();
      return went.length > 0;
    },
  };
  phone.becomes(height);
  phone.grows(1, content);
  went.length = 0;
  return phone;
}

test("who draws the page up is left to read there, and back at the end goes along again", () => {
  const phone = page();
  phone.grows(2);
  assert.deepEqual([phone.went.splice(0), phone.left()], [[true, true], 0]);
  phone.takes();
  phone.draws(-300);
  phone.grows(2);
  phone.letsGo();
  phone.grows(3);
  assert.deepEqual([phone.went, phone.left()], [[], 300 + 5 * LINE]);
  // A few points above the end are the end for a finger.
  phone.takes();
  phone.draws(phone.left() - 30);
  phone.letsGo();
  assert.deepEqual([phone.went, phone.left()], [[], 30]);
  assert.deepEqual([phone.follows(), phone.left()], [true, 0]);
});

test("a flick up is never taken back, however short a way the finger has made", () => {
  for (const drawn of [3, 10, 20, 30, 45, 80]) {
    for (let moment = 0; moment <= 20; moment += 1) {
      const phone = page();
      phone.takes();
      phone.draws(-drawn);
      phone.letsGo(-400);
      for (let step = 0; step <= 20; step += 1) {
        phone.runs(step / 20);
        if (step >= moment) phone.grows();
      }
      phone.rests();
      phone.grows(2);
      assert.deepEqual(phone.went, [], `drawn by ${drawn}, and a line at step ${moment} of 20`);
    }
  }
});

test("a small move leaves one at the end, also where the page makes the half of it", () => {
  for (const [drawn, runsOn, stays] of [[40, 0, true], [8, 12, true], [1, 39, true], [20, 21, false], [41, 0, false]]) {
    const moved = () => {
      const phone = page();
      phone.takes();
      phone.draws(-drawn);
      phone.letsGo(-runsOn);
      return phone;
    };
    const what = `${drawn} points by the finger and ${runsOn} after it`;
    const phone = moved();
    for (const share of [0.5, 0.8, 0.95, 1]) phone.runs(share);
    phone.rests();
    assert.deepEqual([phone.went, Math.round(phone.left())], [[], drawn + runsOn]);
    assert.equal(phone.follows(), stays, what);
    // And while the page still runs on.
    const running = moved();
    running.runs(0.5);
    assert.equal(running.follows(), stays, `${what}, and a line in the middle of that`);
  }
});

test("nothing is drawn away from under a finger, and it is made up for as the finger leaves", () => {
  const lines = (phone) => phone.grows(3);
  const touches = (phone) => phone.draws(-5);
  for (const does of [[lines], [touches, lines], [lines, touches], [lines, touches, lines]]) {
    const phone = page();
    phone.takes();
    for (const act of does) act(phone);
    assert.deepEqual(phone.went, []);
    phone.letsGo();
    assert.deepEqual([phone.went, phone.left()], [[true], 0], does.map(({ name }) => name).join(", "));
  }
  // So it is where the finger has stopped the page, and that is told only then.
  const caught = page();
  caught.takes();
  caught.letsGo(-20);
  caught.runs(0.5);
  caught.takes();
  caught.grows(3);
  caught.following.rested(caught.says());
  caught.letsGo();
  assert.deepEqual([caught.went, caught.left()], [[true], 0]);
  // Who goes up under those lines stays there, and so does who was further up before, also if
  // they come down to where the end was.
  for (const [before, drawn] of [[0, -60], [500, -60], [500, 500]]) {
    const phone = page();
    phone.jumps(-before);
    phone.takes();
    phone.grows(3);
    phone.draws(drawn);
    phone.letsGo();
    phone.grows();
    assert.deepEqual([phone.went, phone.left()], [[], before - drawn + 4 * LINE]);
  }
});

test("a flick to the end goes along from then on, unless it is stopped on the way", () => {
  const flicked = () => {
    const phone = page();
    phone.jumps(-900);
    phone.takes();
    phone.draws(100);
    phone.letsGo(800);
    phone.runs(0.3);
    return phone;
  };
  const phone = flicked();
  phone.grows();
  assert.deepEqual([phone.went, phone.left()], [[true], 0]);
  // A touch that stops the page is told as if the finger drew it too.
  const touched = flicked();
  touched.takes();
  touched.letsGo();
  assert.equal(touched.follows(), false);
  // A tap on the status bar takes the page to its top, and nothing may tell that the flick has
  // ended with that.
  const away = flicked();
  away.runs(0.2);
  assert.equal(away.follows(), false);
  away.runs(1); // and something takes it back down
  assert.equal(away.follows(), true);
  // Who leaves for another page meanwhile comes back to the end.
  const left = flicked();
  left.rests();
  assert.equal(left.following.stay(), true);
});

test("on the app's own way to the end one is there already", () => {
  // (The page above is there at once. This one is told by hand.)
  const went = [];
  const following = createFollowing({ atEnd: false, toEnd: (animated) => went.push(animated) });
  const at = (y, content) => ({ contentOffset: { y }, contentSize: { height: content }, layoutMeasurement: { height: 600 } });
  following.laidOut(600);
  following.grew(390, 2000, true);
  following.go();
  following.moved(at(700, 2000));
  following.grew(390, 2100, true);
  assert.deepEqual(went, [true, true], "what comes meanwhile takes it on");
  // Nor does it matter that the first way ends where the end was before, also if it took over
  // from a flick.
  following.rested(at(1400, 2100));
  following.held(at(1400, 2100));
  following.letGo({ ...at(1400, 2100), targetContentOffset: { y: 1500 } });
  following.grew(390, 2200, true);
  following.rested(at(1500, 2200));
  following.grew(390, 2300, true);
  assert.equal(went.length, 4);
  // One that begins as a finger lets go begins where the page is, not where the flick would
  // have ended.
  following.held(at(1670, 2300));
  following.grew(390, 2400, true);
  following.letGo({ ...at(1670, 2400), targetContentOffset: { y: 1700 } });
  following.moved(at(1680, 2400));
  following.grew(390, 2500, true);
  assert.equal(went.length, 6);
});

test("what moves the page up without a finger leaves the end at once", () => {
  const phone = page();
  phone.jumps(-20);
  assert.equal(phone.follows(), false);
  // Back down, the last points are the end again.
  phone.jumps(phone.left() - 30);
  assert.deepEqual([phone.follows(), phone.left()], [true, 0]);
  // After a finger's move as well, with a run-on that has come to rest or without one.
  for (const [before, drawn, runsOn] of [[0, -10, -10], [0, -10, 0], [300, 300, 0]]) {
    const moved = page();
    moved.jumps(-before);
    moved.takes();
    moved.draws(drawn);
    moved.letsGo(runsOn);
    moved.runs(1);
    moved.rests();
    moved.jumps(-20);
    assert.equal(moved.follows(), false, `drawn by ${drawn}, and ${runsOn} more`);
  }
});

test("as the keyboard opens and closes, only who is at the end stays there", () => {
  const phone = page();
  assert.deepEqual([phone.becomes(300), phone.becomes(300)], [true, false], "lower, and as it was");
  assert.equal(phone.following.stay(), true);
  phone.jumps(0);
  assert.deepEqual([phone.went, phone.left()], [[false], 0], "at once: the keyboard does not wait");
  // Not away from under a finger, and not for who reads further up.
  phone.takes();
  assert.deepEqual([phone.becomes(600), phone.following.stay()], [false, false]);
  const reader = page();
  reader.jumps(-400);
  assert.deepEqual([reader.becomes(300), reader.following.stay()], [false, false]);
  // Who reads a little above the end stands at it once the page is higher again, and is there.
  const near = page({ height: 300 });
  near.jumps(-100);
  near.becomes(600);
  near.jumps(0);
  assert.deepEqual([near.left(), near.follows()], [0, true]);
  // So it is where a finger has drawn the page, which closes the keyboard: the page may rest
  // at its end, or that near to it, though the finger let it go to a place well above.
  for (const [runsOn, above, stays] of [[-80, 0, true], [-310, 30, true], [-330, 50, false]]) {
    const drawn = page({ height: 300 });
    drawn.takes();
    drawn.draws(-20);
    drawn.letsGo(runsOn);
    drawn.becomes(600);
    drawn.runs(1);
    drawn.rests();
    assert.deepEqual([drawn.left(), drawn.follows()], [above, stays]);
  }
  // Nor is who reads at the top of a short one moved as it has room again. Then they see its
  // end too, and go along.
  const short = page({ content: 620 });
  short.becomes(300);
  short.jumps(-320);
  assert.deepEqual([short.becomes(600), short.follows()], [false, true]);
  assert.equal(createFollowing({ atEnd: true }).laidOut(600), false, "drawn for the first time");
});

test("the way to the end is seen only where somebody sees the same lines get more", () => {
  const phone = page();
  phone.following.grew(390, 2022, true); // a line more
  phone.following.grew(500, 1700, true); // another width, as an iPad is turned
  phone.following.grew(500, 1722, false); // not in front
  phone.jumps(0);
  assert.deepEqual(phone.went, [true, false, false]);
});

test("a conversation begins at its top, and is at its end where all of it is in sight", () => {
  const long = page({ content: 900, atEnd: false });
  assert.deepEqual([long.left(), long.follows()], [300, false]);
  const short = page({ content: 620, atEnd: false });
  assert.equal(short.follows(), true);
  // What one says goes to the end from anywhere.
  long.following.go();
  long.jumps(0);
  assert.deepEqual([long.went, long.left()], [[true], 0]);
  assert.equal(long.follows(), true);
});

test("a page that is hidden in the web build says nothing of where somebody reads", () => {
  const phone = page();
  phone.jumps(-400);
  phone.following.moved({ contentOffset: { y: 0 }, contentSize: { height: 0 }, layoutMeasurement: { height: 0 } });
  assert.equal(phone.follows(), false);
});
