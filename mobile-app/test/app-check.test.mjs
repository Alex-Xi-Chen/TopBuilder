// How the browser check runs its groups of steps (app-check/run.cjs): a step
// that fails, a group that breaks off and a step that never ends stop nobody
// else, every step is told and counted, and only a run in which all of them
// passed is a good one. Also what its pages may reach (page.cjs). The groups
// here are made up, and their phones have no browser: that the browser's errors
// and requests do arrive, the check tries itself before each run (tryAlarms).
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const { chosen, finish, newerThan, runGroups, tally, tryAlarms } = require("./app-check/run.cjs");
const { camera, connect } = require("./app-check/page.cjs");

const passes = ["passes", async () => {}];
const fails = ["fails", async () => assert.fail("wrong")];
const neverEnds = ["never ends", () => new Promise(() => {})];

// Runs made-up groups, { mark: steps }. Resolves to how each step was told to
// have ended, by group, and the groups whose phone was closed, in that order.
async function run(groups, { open = () => ({}), limit = 1000 } = {}) {
  const told = Object.fromEntries(Object.keys(groups).map((mark) => [mark, []]));
  const closed = [];
  await runGroups(
    Object.entries(groups).map(([mark, steps]) => ({ mark, steps })),
    {
      limit,
      open: async (group) => ({ problems: [], settle: async () => {}, shot: async () => {}, close: async () => closed.push(group.mark), ...(await open(group)) }),
      report: (mark, name, errors) => told[mark].push([name, ...errors.map((error) => error.message || error)].join(": ")),
    },
  );
  return { told, closed };
}

test("CHECK names groups, a name given twice means two copies, and without it all of them run", () => {
  const marks = (wanted) => chosen(wanted).map(({ mark }) => mark);
  assert.deepEqual(marks("reviews"), ["reviews"]);
  assert.deepEqual(marks("reviews, reviews,reviews"), ["reviews", "reviews-2", "reviews-3"]);
  for (const nothing of [undefined, "", " "]) assert.ok(marks(nothing).includes("reviews"));
  assert.ok(chosen("reviews")[0].steps.length > 0);
});

test("a name CHECK should not hold is an error, never a run without checks", () => {
  assert.throws(() => chosen("review"), /"review".*reviews/);
  assert.throws(() => chosen("reviews,nope"), /"nope"/);
  assert.throws(() => chosen("reviews,"), /""/);
  assert.throws(() => chosen("run"), /"run"/, "a tool beside the groups is no group");
});

test("a step that fails stops neither its group nor another", async () => {
  const { told, closed } = await run({ a: [fails, passes], b: [passes] });
  assert.deepEqual(told, { a: ["fails: wrong", "passes"], b: ["passes"] });
  assert.deepEqual(closed.sort(), ["a", "b"]);
});

test("a step that never ends ends its group, whose steps all count, and the others go on", async () => {
  const slow = ["slow", () => delay(80)];
  const { told, closed } = await run({ a: [passes, neverEnds, passes, passes], b: [slow, passes] }, { limit: 200 });
  assert.deepEqual(told, {
    a: ["passes", "never ends: It did not end within 0.2 s.", "passes: Not run: its group had broken off.", "passes: Not run: its group had broken off."],
    b: ["slow", "passes"],
  });
  assert.deepEqual(closed.sort(), ["a", "b"], "so that what still runs on that phone stops");
});

test("a group whose app does not open, or never does, counts with all its steps", async () => {
  const open = ({ mark }) => {
    if (mark === "a") throw new Error("no account");
    return mark === "b" ? new Promise(() => {}) : {};
  };
  const { told } = await run({ a: [passes, passes], b: [passes, passes], c: [passes] }, { open, limit: 60 });
  const left = "passes: Not run: its group had broken off.";
  assert.deepEqual(told, { a: ["passes: no account", left], b: ["passes: It did not end within 0.06 s.", left], c: ["passes"] });
});

test("what goes wrong on the page fails the step it happens in", async () => {
  const phone = { problems: ["as the app started"] };
  const breaks = ["breaks", async ({ problems }) => problems.push("one", "two")];
  const both = ["fails", async ({ problems }) => {
    problems.push("meanwhile");
    assert.fail("wrong");
  }];
  const { told } = await run({ a: [passes, passes, breaks, both, passes] }, { open: () => phone });
  assert.deepEqual(told.a, ["passes: as the app started", "passes", "breaks: one: two", "fails: wrong: meanwhile", "passes"]);
});

test("what is wrong in a picture is told with its step, which goes on", async () => {
  const taken = [];
  const page = {
    getByRole: () => ({ first: () => ({ waitFor: async () => {} }) }),
    waitForTimeout: delay,
    screenshot: async ({ path: file }) => taken.push(file),
    // One fault for each that asks: an icon that is read out, a line that does not wrap,
    // and a button that is too low (of these two only fitsAPhone's look is given OLD_TICK).
    locator: () => ({ ariaSnapshot: async () => '- button "\u{E000} Share"' }),
    evaluate: async (look, OLD_TICK) => (OLD_TICK ? { low: ["20.0: Share"] } : ["Share and save"]),
  };
  const problems = [];
  const shot = camera(page, "shots/a", problems);
  await shot("home");
  await shot("failed-step"); // of a step that has failed: it is only taken
  assert.deepEqual(taken, ["shots/a-01-home.png", "shots/a-02-failed-step.png"]);
  assert.equal(problems.length, 3, problems.join("\n"));
  assert.match(problems[0], /^In the picture "home": an icon is read out/);
  assert.match(problems[1], /^In the picture "home": a line that does not wrap on a phone[^]*Share and save/);
  assert.match(problems[2], /^In the picture "home": it does not fit a phone[^]*\nlow: 20\.0: Share$/);

  // A page that cannot be asked is told with the reason, by each that asks it.
  problems.length = 0;
  page.locator = () => ({ ariaSnapshot: async () => "" });
  page.evaluate = async () => assert.fail("The page is gone.");
  await shot("guides");
  assert.deepEqual(problems, Array(2).fill('In the picture "guides": The page is gone.'));
});

test("what breaks a moment after a step is still told with it, also after the last one", async () => {
  const problems = [];
  const breaks = ["breaks later", async () => void setTimeout(() => problems.push("late"), 20)];
  const { told } = await run({ a: [breaks, passes, breaks] }, { open: () => ({ problems, settle: () => delay(60) }) });
  assert.deepEqual(told.a, ["breaks later: late", "passes", "breaks later: late"]);
});

test("a phone that cannot be closed or photographed, or does not answer, holds up nobody", async () => {
  const never = () => new Promise(() => {});
  const gone = async () => assert.fail("gone");
  const withPhone = (broken) => run({ a: [fails, passes], b: [passes] }, { open: ({ mark }) => (mark === "a" ? broken : {}), limit: 60 });
  for (const broken of [{ close: never }, { close: gone }, { shot: never }, { shot: gone }, { settle: gone }]) {
    assert.deepEqual((await withPhone(broken)).told, { a: ["fails: wrong", "passes"], b: ["passes"] });
  }
  // A page that has frozen by the end of a step did not pass it, also not the last one.
  const frozen = "The page no longer answers.";
  assert.deepEqual((await withPhone({ settle: never })).told, { a: [`fails: wrong: ${frozen}`, `passes: ${frozen}`], b: ["passes"] });
});

test("three groups run at a time, the longest first", async () => {
  const began = [];
  let running = 0;
  let most = 0;
  const step = ["step", () => delay(20)];
  const open = ({ mark }) => {
    began.push(mark);
    running += 1;
    most = Math.max(most, running);
    return { close: async () => (running -= 1) };
  };
  await run({ short: [step], longest: [step, step, step, step], long: [step, step, step], middle: [step, step], last: [step] }, { open });
  assert.equal(most, 3);
  assert.deepEqual(began, ["longest", "long", "middle", "short", "last"]);
});

test("a run is good only if it had checks and every one of them passed", () => {
  // `planned` steps, told with these errors each, and what reached no step.
  const result = (planned, told, strays = []) => {
    const printed = [];
    const { report, stray, verdict } = tally([{ steps: Array(planned).fill(passes) }], (line) => printed.push(line.trim()));
    told.forEach((errors, index) => report("a", `step ${index + 1}`, errors));
    strays.forEach(stray);
    return [verdict(), ...printed];
  };
  assert.deepEqual(result(2, [[], []]), [true, "PASS  a > step 1", "PASS  a > step 2", "2/2 checks passed"]);
  assert.deepEqual(result(2, [[], ["one", "two"]]), [false, "PASS  a > step 1", "FAIL  a > step 2\n      one\n      two", "1/2 checks passed"]);
  assert.deepEqual(result(2, [[]]), [false, "PASS  a > step 1", "1/2 checks passed"], "a step nobody told of counts");
  assert.deepEqual(result(1, [[]], ["lost"]), [false, "PASS  a > step 1", "FAIL  run > an error that no step waited for\n      lost", "1/2 checks passed"]);
  assert.deepEqual(result(0, []), [false, "0/0 checks passed"]);
});

test("only a good run ends with exit code 0", async (t) => {
  const codes = [];
  t.mock.method(process, "exit", (code) => codes.push(code));
  t.mock.method(console, "error", () => {});
  for (const main of [async () => true, async () => false, async () => {}, async () => assert.fail("no test build")]) await finish(main());
  assert.deepEqual(codes, [0, 1, 1, 1]);
});

test("a check that does not notice what must fail a step says so, and does not run", async () => {
  // Tries the alarms on a phone that notices these problems at each in turn.
  const trial = (noticed, answered = false) => {
    const problems = [];
    let alarm = 0;
    const go = async () => {
      problems.push(...noticed[alarm]);
      alarm += 1;
      return answered;
    };
    return tryAlarms(() => ({ page: { evaluate: go, goto: go }, problems, settle: async () => {}, close: async () => {} }));
  };
  const stopped = "A request for another host, stopped:";
  const all = [["An error on the page: made up"], [`${stopped} GET http://elsewhere.localhost:1/`], [`${stopped} WebSocket ws://elsewhere.localhost:1/`], ["The page crashed."]];
  await trial(all);
  // An error of the app itself neither stops the check, as the groups tell of
  // it, nor passes for the one expected.
  const own = "An error on the page: as the app started";
  await trial(all.with(0, [own, ...all[0]]));
  for (const [index, what] of ["an error on the page", "a request for another host", "a WebSocket to another host", "a page that crashes"].entries()) {
    for (const noticed of [[], [own]]) {
      await assert.rejects(trial(all.with(index, noticed)), new RegExp(`no longer notices ${what}.* told ${noticed[0] || "nothing"}\\.$`));
    }
  }
  await assert.rejects(trial(all, true), /let through/);
  await assert.rejects(tryAlarms(() => assert.fail("The app did not open.")), /^AssertionError.*The app did not open/);
});

test("a page reaches 127.0.0.1 only, the website is answered in its place, and anything else is stopped and told", async () => {
  const problems = [];
  let route;
  const context = { on() {}, route: async (pattern, handler) => (route = handler), routeWebSocket: async () => {} };
  const net = await connect(context, { assistant: { port: 5 }, problems });
  const ask = async (method, url) => {
    let end = "waits";
    await route({
      request: () => ({ method: () => method, url: () => url }),
      continue: async ({ url: to = url }) => (end = `goes to ${to}`),
      fulfill: async () => (end = "answered here"),
      abort: async () => (end = "stopped"),
    });
    return end;
  };
  assert.equal(await ask("POST", "http://127.0.0.1:9099/x"), "goes to http://127.0.0.1:9099/x");
  assert.equal(await ask("POST", "http://127.0.0.1:8790/chat"), "goes to http://127.0.0.1:5/chat", "the group's own stand-in");
  assert.equal(await ask("HEAD", "https://topbuilderhome.com/?clock=1"), "answered here");
  assert.equal(await ask("GET", "https://www.topbuilderhome.com/"), "answered here");
  assert.deepEqual(problems.splice(0), []);
  assert.equal(await ask("GET", "https://elsewhere.test/x?not=told"), "stopped");
  assert.equal(await ask("POST", "https://topbuilderhome.com/form"), "stopped", "nothing is sent to the website");
  const told = ["A request for another host, stopped: GET https://elsewhere.test/x", "A request for another host, stopped: POST https://topbuilderhome.com/form"];
  assert.deepEqual(problems.splice(0), told);

  // Where Firestore's client looks for a network once its channel has failed:
  // stopped like the rest, but no mistake of the app's. Only that one picture.
  assert.equal(await ask("GET", "https://www.google.com/images/cleardot.gif?zx=made-up"), "stopped");
  assert.deepEqual(problems.splice(0), []);
  assert.equal(await ask("GET", "https://www.google.com/images/other.gif"), "stopped");
  assert.equal(await ask("POST", "https://www.google.com/images/cleardot.gif"), "stopped");
  assert.equal(problems.splice(0).length, 2);

  // Without a connection the website does not answer either, and what may not
  // be asked is told all the same.
  net.fail = () => true;
  const ends = [await ask("HEAD", "https://topbuilderhome.com/"), await ask("POST", "http://127.0.0.1:9099/x"), await ask("GET", "https://elsewhere.test/x")];
  assert.deepEqual([ends, problems], [["stopped", "stopped", "stopped"], [told[0]]]);
  // What is held must never go on to the real website.
  net.fail = null;
  net.hold = () => true;
  assert.deepEqual([await ask("POST", "http://127.0.0.1:9099/x"), await ask("HEAD", "https://topbuilderhome.com/")], ["waits", "answered here"]);
});

test("a build older than a file of the app is found out", (t) => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), "app-check-"));
  t.after(() => fs.rmSync(app, { recursive: true }));
  const write = (file, seconds) => {
    const full = path.join(app, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, "");
    fs.utimesSync(full, seconds, seconds);
    return full;
  };
  const sources = ["App.js", "app.json", "index.js", "assets/photo.webp", "src/theme.js", "src/screens/home.js"].map(path.normalize);
  for (const file of sources) write(file, 1000);
  const bundle = write("dist-test/bundle.js", 2000);
  assert.equal(newerThan(bundle, app), undefined);
  for (const file of sources) {
    write(file, 3000);
    assert.equal(newerThan(bundle, app), file);
    write(file, 1000);
  }
});
