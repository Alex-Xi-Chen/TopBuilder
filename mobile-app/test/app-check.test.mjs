// How the browser check runs its groups of steps (app-check/run.cjs): a step
// that fails, a group that breaks off and a step that never ends stop nobody
// else, and every step is told and counted. The groups here are made up, and
// their phones have no browser. Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const { chosen, runGroups } = createRequire(import.meta.url)("./app-check/run.cjs");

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
      open: async (group) => ({ problems: [], shot: async () => {}, close: async () => closed.push(group.mark), ...(await open(group)) }),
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

test("a phone that cannot be closed or photographed holds up nobody", async () => {
  const never = () => new Promise(() => {});
  for (const broken of [{ close: never }, { close: async () => assert.fail("gone") }, { shot: never }, { shot: async () => assert.fail("gone") }]) {
    const { told } = await run({ a: [fails, passes], b: [passes] }, { open: ({ mark }) => (mark === "a" ? broken : {}), limit: 60 });
    assert.deepEqual(told, { a: ["fails: wrong", "passes"], b: ["passes"] });
  }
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
