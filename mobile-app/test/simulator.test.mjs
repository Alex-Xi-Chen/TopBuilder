// How the simulator run gives the flows to Maestro and tells their results
// (simulator/run.cjs), and how its pictures come back out of a job's log
// (simulator/pictures.mjs). No simulator here: xcrun, maestro, xcodebuild and
// sips are stand-ins found first on the PATH, which write down how they are
// called, do what a test tells them to, and print and save what the real ones
// do. Also when the command refuses to start and with what it exits, and what
// every flow has to keep to, because the pictures and logs are public.
// Runs with the other app tests: npm run test:app.
import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseAllDocuments } from "yaml"; // comes with Metro
import { texts as appTexts } from "../src/app-copy.js";
import { copy } from "../src/web/content.js";

const require = createRequire(import.meta.url);
const { FLOWS, flowsIn, SWIPE, walk } = require("./simulator/run.cjs");
const { AUTH, BUSINESS, FIRESTORE, jobPlan, people, texts } = require("./app-check/data.cjs");
const RUN = fileURLToPath(new URL("simulator/run.cjs", import.meta.url));
const PICTURES = fileURLToPath(new URL("simulator/pictures.mjs", import.meta.url));

// ------------------------------------------------------------ the stand-ins

const base = fs.mkdtempSync(path.join(os.tmpdir(), "simulator-test-"));
const tools = path.join(base, "tools");
const flows = path.join(base, "flows");
const pictures = path.join(base, "pictures");
const app = path.join(base, "Made up.app");
const switches = path.join(base, "switches"); // the folder with what simulators have switched off
const spare = path.join(base, "spare"); // the folder for what the run makes for itself

// One program under four names. `plan` says what goes wrong:
//
//   boots    how often the simulator starts before it no longer does
//   crashes  the app's last words, if it closes as soon as it is opened
//   unnamed  the app is opened, but simctl does not tell its process
//   is       the type and the system of the simulator, if not the ones asked for
//   ignores  the simulator does not read what is to be switched off
//   fails    for each call of maestro in turn, the flows that fail and why
//   cuts     for each call, the flow of whose list of steps only half is written
//   dies     for each call, the flow during which it breaks off, with half a list
//   silent   the calls of maestro that break off without a word about any flow
//   breaks   the calls that break off after the first flow
//   stops    the calls that say nothing more after the first flow, and do not end
//   talks    the calls that go on talking after the first flow, and do not end
//   holds    the calls that end and leave a program behind, which holds their output open
//   twice    the calls that tell each result twice
//   swipes   for each call of xcodebuild in turn, the tests of the swipe that fail and why,
//            or that do not run (null), and how many steps it tells of before them, or
//            "no build", or "no end": it hangs, or "bad end": all its tests pass, and it fails
//
// What a private flow must not tell is a contractor's name: it stands in the
// reasons that a test gives, in that flow's steps and in the phone's log.
const PROGRAM = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const tools = path.dirname(process.argv[1]);
const name = path.basename(process.argv[1]);
const args = process.argv.slice(2);
const calls = path.join(tools, "calls");
const before = fs.readFileSync(calls, "utf8").split("\\n").filter((line) => line.startsWith(JSON.stringify([name, ...args.slice(0, 2)]).slice(0, -1))).length;
fs.appendFileSync(calls, JSON.stringify([name, ...args]) + "\\n");
const { boots = 99, crashes, unnamed, is, ignores, fails = [], cuts = [], dies = [], silent = [], breaks = [], stops = [], talks = [], holds = [], twice = [], swipes = [] } = JSON.parse(fs.readFileSync(path.join(tools, "plan"), "utf8"));
const save = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const forever = () => setInterval(() => {}, 1000);
// A program of its own that goes on for a minute.
const leave = (options) => save(path.join(tools, "driver"), String(require("node:child_process").spawn("sleep", ["60"], options).pid));
const isPrivate = (flow) => flow.startsWith("private-");
// The flows of a call begin half a minute after each other, and in the middle of a second.
const began = (index) => 1798115761400 + index * 30000;
// What the simulator's launchd is to leave out. It reads that as it starts.
const list = path.join(tools, "..", "switches", "com.apple.CoreSimulator.SimDevice.UDID-1", "disabled.plist");
const types = [{ name: "iPhone SE (3rd generation)", identifier: "type.se3" }, { name: "iPad (A16)", identifier: "type.ipad" }];

const called = () => fs.readFileSync(calls, "utf8").trim().split("\\n").map((line) => JSON.parse(line));
const created = () => called().find(([, , command]) => command === "create").slice(-2);

const programs = {
  xcrun: {
    list: () => console.log(JSON.stringify(args[2] === "devices" ? { devices: {
      "runtime.26-5": [{ udid: "UDID-0", deviceTypeIdentifier: "type.ipad" }],
      [is?.[1] || created()[1]]: [{ udid: "UDID-1", deviceTypeIdentifier: is?.[0] || created()[0] }],
    } } : { runtimes: [
      { name: "iOS 18.6", version: "18.6", isAvailable: true, identifier: "runtime.18-6", supportedDeviceTypes: types },
      { name: "iOS 26.5", version: "26.5", isAvailable: true, identifier: "runtime.26-5", supportedDeviceTypes: types.slice(1) },
      { name: "iOS 26.9", version: "26.9", isAvailable: false, identifier: "runtime.26-9", supportedDeviceTypes: types },
      { name: "tvOS 18.6", version: "18.6", isAvailable: true, identifier: "runtime.tv", supportedDeviceTypes: [] },
    ] })),
    create: () => console.log("UDID-1"),
    boot: () => save(path.join(tools, "off"), ignores ? "" : fs.readFileSync(list, "utf8")),
    bootstatus: () => {
      console.log("Monitoring boot status for a made-up phone.");
      if (before < boots) return console.log("Finished");
      console.log("\\tWaiting on Data Migration");
      forever();
    },
    // Runs a program inside the simulator: here one that reads its log, or tells what is switched off.
    spawn: () => {
      if (args[3] === "log") {
        // The app has written two lines in each flow: in its last second, and right before the next begins.
        // And one while Xcode drew its finger.
        const at = (option, otherwise) => (args.includes(option) ? Number(args[args.indexOf(option) + 1].slice(1)) * 1000 : otherwise);
        const flows = called().findLast(([program]) => program === "maestro").filter((arg) => arg.endsWith(".yaml")).map((file) => path.basename(file, ".yaml"));
        const swiped = fs.existsSync(path.join(tools, "swiped")) ? [[Number(fs.readFileSync(path.join(tools, "swiped"), "utf8")), "the app's own error in the swipe"]] : [];
        const lines = [...flows.flatMap((flow, index) => [26100, 29900].map((after) => [began(index) + after, "the app's own error" + (isPrivate(flow) ? " about Test Contractor Co." : "")])), ...swiped].filter(([time]) => time >= at("--start", 0) && time <= at("--end", Infinity));
        console.log(["Timestamp                       Ty Process[PID:TID]", ...lines.map(([time, text]) => new Date(time).toISOString().replace("T", " ").slice(0, 23) + " E  TopBuilderHome[7:8] [com.facebook.react.log:javascript] " + text)].join("\\n"));
      }
      if (args[3] !== "launchctl") return;
      const off = [...fs.readFileSync(path.join(tools, "off"), "utf8").matchAll(/<key>(.+)<\\/key>/g)];
      console.log(["disabled services = {", ...off.map(([, job]) => '\\t"' + job + '" => disabled'), '\\t"com.apple.kept" => enabled', "}"].join("\\n"));
    },
    // Some systems forget the list over it.
    shutdown: () => fs.rmSync(list, { force: true }),
    // The app is a process of the same Mac: this one's parent goes on, itself does not.
    launch: () => {
      if (crashes) save(args.find((arg) => arg.startsWith("--stderr=")).slice(9), crashes);
      console.log(args.at(-1) + ": " + (unnamed ? "" : crashes ? process.pid : process.ppid));
    },
  },
  maestro: () => {
    const call = before;
    const folder = args[args.indexOf("--debug-output") + 1];
    save(path.join(folder, "maestro.log"), "Test Contractor Co.");
    if (silent.includes(call)) {
      console.log("Running on UDID-1");
      console.error("IOSDriverTimeoutException: iOS driver not ready in time\\n\\tat xcuitest.installer.start(Installer.kt:134)\\n\\t... 9 more");
      save(path.join(folder, "xctest_runner_2026-12-24_123601.log"), "Testing started\\nthe driver's own error\\n");
      process.exit(1);
    }
    console.log("Waiting for flows to complete...");
    let failed = 0;
    for (const [index, file] of args.filter((arg) => arg.endsWith(".yaml")).entries()) {
      const flow = path.basename(file, ".yaml");
      const out = path.join(folder, flow);
      for (const [, picture] of fs.readFileSync(file, "utf8").matchAll(/takeScreenshot: (\\S+)/g)) save(path.join(out, "takeScreenshot", picture + ".png"), picture + " in call " + (call + 1));
      const why = fails[call]?.[flow];
      const shot = "screenshots/step-003-tapOnElement.png";
      const last = why === undefined ? { status: "COMPLETED" } : { status: "FAILED", error: { message: why }, artifacts: [{ type: "SCREEN_HIERARCHY", path: "screen-hierarchy/step-003.json" }, { type: "SCREENSHOT", path: shot }] };
      if (why !== undefined) {
        failed += 1;
        save(path.join(out, shot), flow + " when it failed in call " + (call + 1));
      }
      const text = isPrivate(flow) ? "Review Test Contractor Co." : "Log in";
      const steps = JSON.stringify([
        { command: { launchAppCommand: { appId: "com.topbuilderhome.app" } }, metadata: { status: "COMPLETED", timestamp: began(index), duration: 8120, sequenceNumber: 1 } },
        { command: { runFlowCommand: { sourceDescription: "parts/log-in.yaml", commands: [{ tapOnElement: { selector: { textRegex: text } } }] } }, metadata: { ...last, timestamp: began(index) + 9000, duration: 17400, sequenceNumber: 2 } },
        // Beside a step's own words stands what its variables were at the time.
        { command: { tapOnElement: { selector: { textRegex: "\${FIELD}", optional: false } } }, metadata: { ...last, timestamp: began(index) + 9000, duration: 17380, sequenceNumber: 3, evaluatedCommand: { tapOnElement: { selector: { textRegex: text, optional: false } } } } },
      ]);
      save(path.join(out, "commands.json"), [cuts[call], dies[call]].includes(flow) ? steps.slice(0, steps.length / 2) : steps);
      if (dies[call] === flow) process.exit(137);
      const result = why === undefined ? "[Passed] " + flow + " (12s)" : "[Failed] " + flow + " (1m 5s)" + (why && " (" + why + ")");
      for (let times = twice.includes(call) ? 2 : 1; times > 0; times -= 1) console.log(result);
      if (stops.includes(call) || talks.includes(call)) {
        leave({ stdio: "ignore" }); // Maestro's driver
        if (talks.includes(call)) setInterval(() => console.log("still at it"), 100);
        return forever();
      }
      if (breaks.includes(call)) process.exit(1);
    }
    if (holds.includes(call)) leave({ stdio: "inherit", detached: true });
    process.exit(failed ? 1 : 0);
  },
  // Builds the test that is in the project's folder, and runs what is written there.
  xcodebuild: () => {
    const project = path.dirname(args[args.indexOf("-project") + 1]);
    const file = path.join(project, "SwipeTests.swift");
    const plan = swipes[before] || {};
    save(path.join(tools, "swiped"), String(Math.ceil(Date.now() / 1000) * 1000)); // the log is asked for in whole seconds
    console.log("Command line invocation:\\n    /Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild " + args.join(" "));
    if (plan === "no build") {
      console.log(file + ":9:7: error: cannot find 'finger' in scope\\n** TEST FAILED **");
      process.exit(65);
    }
    if (plan === "no end") {
      leave({ stdio: "inherit" }); // what runs the tests
      console.log("Testing started");
      return forever();
    }
    console.log("Test Suite 'SwipeTests' started at 2026-12-24 12:40:01.000.");
    // (At once: of hundreds of single lines some would not be out yet when it ends.)
    if (plan.steps) console.log(Array.from({ length: plan.steps }, (_, step) => "    t = " + (step + 1) + ".00s Tap").join("\\n"));
    if (plan.picture) save(path.join(process.env.TEST_RUNNER_PICTURES, plan.picture + ".png"), plan.picture + " by Xcode");
    let failed = plan === "bad end" ? 1 : 0;
    for (const [, test] of fs.readFileSync(file, "utf8").matchAll(/func (test\\w+)/g)) {
      if (plan[test] === null) continue;
      const name = "'-[Swipe.SwipeTests " + test + "]'";
      console.log("Test Case " + name + " started.");
      if (plan[test]) {
        failed += 1;
        console.log(file + ":25: error: " + name.slice(1, -1) + " : " + plan[test]);
      }
      console.log("Test Case " + name + (plan[test] ? " failed" : " passed") + " (31.700 seconds).");
    }
    console.log(failed ? "** TEST FAILED **" : "** TEST SUCCEEDED **");
    process.exit(failed ? 65 : 0);
  },
  // A JPEG begins and ends with these bytes.
  sips: () => save(args[args.indexOf("--out") + 1], Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from(args.join(" ") + "\\n" + fs.readFileSync(args.find((arg) => arg.endsWith(".png")), "utf8")), Buffer.from([0xff, 0xd9])])),
};
if (name === "xcrun") programs.xcrun[args[1]]?.();
else programs[name]();
`;

fs.mkdirSync(tools);
for (const name of ["xcrun", "maestro", "xcodebuild", "sips"]) fs.writeFileSync(path.join(tools, name), PROGRAM, { mode: 0o755 });
fs.mkdirSync(app);
fs.mkdirSync(spare);
const { PATH, TMPDIR } = process.env;
process.env.PATH = `${tools}${path.delimiter}${PATH}`;
process.env.TMPDIR = spare;
after(() => {
  process.env.PATH = PATH;
  if (TMPDIR === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = TMPDIR;
  fs.rmSync(base, { recursive: true, force: true });
});

// The files in the folder of flows, by path, in place of those of the test before.
function writeFiles(files) {
  fs.rmSync(flows, { recursive: true, force: true });
  fs.mkdirSync(path.join(flows, "parts"), { recursive: true });
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(flows, file), text);
}

// The flows of a test: each takes the pictures named.
function write(taken) {
  const texts = Object.entries(taken).map(([flow, names]) => [`${flow}.yaml`, names.map((name) => `- takeScreenshot: ${name}\n`).join("")]);
  writeFiles({ "parts/log-in.yaml": "a part that several flows use\n", ...Object.fromEntries(texts) });
}

beforeEach(() => write({ home: ["home"], first: [], "request-large": ["request-large-text"] }));

// Walks through the flows on the made-up simulator. Resolves to what the run
// said, by line, whether it was good, and how the programs were called. Holds
// what is true whatever goes wrong: each flow has one line, and so has the swipe
// from the edge, which comes last, the number at the end and the result are what
// these lines say, and nothing is left behind.
async function run(plan = {}, options = {}) {
  fs.writeFileSync(path.join(tools, "calls"), "");
  fs.writeFileSync(path.join(tools, "plan"), JSON.stringify(plan));
  const printed = [];
  const calls = () =>
    fs
      .readFileSync(path.join(tools, "calls"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  const limits = { call: 5000, boot: 1500, open: 100, quiet: 1500, xcode: 5000, all: 60000, ...options.limits };
  // What another test's run left behind is that test's fault.
  for (const folder of [switches, spare]) fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(spare);
  let good;
  let error;
  try {
    good = await walk({ name: "pretend", os: "18.6", device: "iPhone SE (3rd generation)", app, flows, pictures, switches, print: (text) => printed.push(...text.split("\n")), ...options, limits });
  } catch (reason) {
    error = reason;
  }
  const results = printed.filter((line) => /^(PASS|FAIL) /.test(line));
  assert.deepEqual(fs.readdirSync(spare), []);
  let swipe;
  if (!error) {
    const names = flowsIn(flows);
    const passed = results.filter((line) => line.startsWith("PASS")).length;
    assert.equal(printed.at(-1), `${passed}/${names.length + 1} flows passed`);
    assert.equal(good, names.length > 0 && passed === names.length + 1);
    swipe = results.pop();
    assert.ok(swipe.slice(6).startsWith(`pretend > ${SWIPE}`), swipe);
    assert.deepEqual(results.map((line) => line.match(/^\w+ {2}pretend > ([\w-]+)/)?.[1]).sort(), [...names].sort());
  }
  // What Maestro was given, call by call, and what was done with the simulator.
  const given = calls()
    .filter(([program]) => program === "maestro")
    .map((call) => call.filter((arg) => arg.endsWith(".yaml")).map((file) => path.relative(flows, file)));
  // What runs inside the simulator is apart from that.
  const all = calls()
    .filter(([program]) => program === "xcrun")
    .map(([, , ...rest]) => rest.filter((arg) => !arg.startsWith("--stderr=")).join(" "));
  const simctl = all.filter((call) => !call.startsWith("spawn"));
  const inside = all.filter((call) => call.startsWith("spawn"));
  return { good, error, printed, results, swipe, given, simctl, inside, calls: calls() };
}

// ----------------------------------------------------------------- the run

test("all flows go to Maestro in one call, first.yaml before the others, and those in -large in one more at the large text size", async () => {
  const { good, results, given, simctl, calls } = await run();
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["request-large.yaml"]], "and the parts in a folder of their own are no flows");
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s)", "PASS  pretend > request-large (12s)"]);
  assert.deepEqual(simctl, [
    "list runtimes --json",
    "create TopBuilder pretend type.se3 runtime.18-6",
    "boot UDID-1",
    "bootstatus UDID-1",
    `install UDID-1 ${app}`,
    "launch UDID-1 com.topbuilderhome.app",
    "list devices --json",
    "ui UDID-1 content_size large",
    "ui UDID-1 content_size accessibility-large",
    "ui UDID-1 content_size large",
    "uninstall UDID-1 com.topbuilderhome.app",
    `install UDID-1 ${app}`,
    "shutdown UDID-1",
    "delete UDID-1",
  ]);
  const maestro = calls.find(([program]) => program === "maestro");
  assert.equal(maestro[maestro.indexOf("--udid") + 1], "UDID-1");
  assert.ok(maestro.includes(`PEOPLE=${JSON.stringify(people)}`));
  assert.ok(maestro.includes("OS=18.6"));
  assert.ok(maestro.includes("DEVICE=iPhone SE (3rd generation)"));
});

test("a flow that fails is tried once more after a restart, alone, and its line says so", async () => {
  const { good, results, given, simctl } = await run({ fails: [{ home: "Element not found: Log in" }] });
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s, second try)", "PASS  pretend > request-large (12s)"]);
  assert.deepEqual(simctl.slice(7, 12), ["ui UDID-1 content_size large", "shutdown UDID-1", "boot UDID-1", "bootstatus UDID-1", "ui UDID-1 content_size large"]);
});

test("what iOS does for itself is switched off whenever the simulator starts, and what the flows need is not", async () => {
  const { good, printed } = await run({ fails: [{ home: "Element not found: Log in" }] });
  assert.equal(good, true);
  const read = fs.readFileSync(path.join(tools, "off"), "utf8"); // at the second start
  assert.match(read, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<!DOCTYPE plist [^\n]+>\n<plist version="1\.0">\n<dict>\n(\t<key>[\w.-]+<\/key><true\/>\n)+<\/dict>\n<\/plist>\n$/);
  const off = [...read.matchAll(/<key>(.+)<\/key>/g)].map(([, job]) => job);
  assert.equal(new Set(off).size, off.length);
  for (const job of ["PosterBoard", "chronod", "healthd", "intelligenceplatformd"]) assert.ok(off.includes(`com.apple.${job}`), job);
  // The Home Screen, the screen, apps, the share sheet, the driver, and what an iPhone cannot start without.
  for (const job of ["SpringBoard", "backboardd", "runningboardd", "sharingd", "testmanagerd", "gamed", "nanoregistryd"]) assert.ok(!off.includes(`com.apple.${job}`), job);
  assert.ok(printed.includes(`It runs (se3, 18-6), with ${off.length} of iOS's own jobs switched off`));
  assert.deepEqual(fs.readdirSync(switches), [], "and nothing of it is left behind");
});

test("a simulator that starts with all of iOS is told, and its flows run all the same", async () => {
  const { good, printed } = await run({ ignores: true });
  assert.equal(good, true);
  assert.ok(printed.includes("It runs (se3, 18-6), with 0 of iOS's own jobs switched off: expect it to be slow (see OFF in run.cjs)"));
});

test("the log names the simulator that runs, not the one that was asked for", async () => {
  const { printed } = await run({ is: ["type.ipad", "runtime.26-5"] });
  assert.match(printed.find((line) => line.startsWith("It runs")), /^It runs \(ipad, 26-5\), with /);
});

test("a flow that fails twice fails the run, with the reason in its line and a picture of the screen", async () => {
  const why = "Assertion is false: \"TopBuilder .* \\(test\\)\" is visible\nPossible causes:\n- a page that loads";
  const { good, results, printed } = await run({ fails: [{ home: why }, { home: why }] });
  assert.equal(good, false);
  assert.deepEqual(results, [
    "PASS  pretend > first (12s)",
    "FAIL  pretend > home (1m 5s, second try): step 3 tapOnElement: Assertion is false: \"TopBuilder .* \\(test\\)\" is visible",
    "PASS  pretend > request-large (12s)",
  ]);
  assert.equal(fs.readFileSync(path.join(pictures, "home-failed.png"), "utf8"), "home when it failed in call 2");
  assert.ok(printed.includes("-----BEGIN PICTURE home-failed-----"));
});

test("a flow that fails without a reason names its step at least", async () => {
  const { results } = await run({ fails: [{ home: "" }, { home: "" }] });
  assert.equal(results[1], "FAIL  pretend > home (1m 5s, second try): step 3 tapOnElement: Maestro gave no reason");
});

test("a flow that fails tells its steps with their seconds, and what the app wrote into the phone's log meanwhile", async () => {
  write({ open: [], "private-reviews": [], request: [] });
  const why = "Element not found: Log in";
  const { printed } = await run({ fails: [{ open: why, request: why }] });
  const told = (flow) => {
    const from = printed.indexOf(`::group::${flow}, first try`);
    return printed.slice(from + 1, printed.indexOf("::endgroup::", from));
  };
  const steps = ["    8.1 s  1 launchApp", "   17.4 s  2 runFlow parts/log-in.yaml FAILED", "   17.4 s  3 tapOnElement \"Log in\" FAILED"];
  // Nothing of the private flow, which began right after the one and ended right before the other.
  assert.deepEqual(told("open"), [...steps, "2026-12-24 12:36:27.500 E  TopBuilderHome[7:8] [com.facebook.react.log:javascript] the app's own error"]);
  assert.deepEqual(told("request"), [...steps, "2026-12-24 12:37:27.500 E  TopBuilderHome[7:8] [com.facebook.react.log:javascript] the app's own error"]);
  assert.doesNotMatch(printed.join("\n"), /Contractor/);
});

test("a flow that Maestro tells nothing of has not passed", async () => {
  // Once: everything passes at the second try.
  const once = await run({ silent: [0] });
  assert.equal(once.good, true);
  assert.deepEqual(once.given, [["first.yaml", "home.yaml"], ["first.yaml", "home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(once.results.slice(0, 2), ["PASS  pretend > first (12s, second try)", "PASS  pretend > home (12s, second try)"]);
  // Always: nothing passes, and the last thing it said is the reason.
  const always = await run({ silent: [0, 1, 2, 3] });
  assert.equal(always.good, false);
  for (const line of always.results) assert.match(line, /^FAIL .*Maestro did not tell how it ended.*iOS driver not ready in time$/, "without the lines that tell where in its code it was");
  assert.ok(always.printed.includes("the driver's own error"));
});

test("a list of steps that is cut off costs a flow nothing but its steps in the log", async () => {
  const { good, given, printed } = await run({ cuts: ["home"] });
  assert.equal(good, true);
  assert.equal(given.length, 2, "nothing is tried again");
  const from = printed.indexOf("::group::home, first try");
  assert.deepEqual(printed.slice(from, from + 3), ["::group::home, first try", "(Maestro left no list of its steps that can be read)", "::endgroup::"]);
});

test("a Maestro that breaks off while it writes a flow's steps loses neither the flows before it nor their results", async () => {
  const { good, results, given } = await run({ dies: ["home"], fails: [{}, { home: "Element not found: Log in" }] });
  assert.equal(good, false);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results, [
    "PASS  pretend > first (12s)",
    "FAIL  pretend > home (1m 5s, second try): step 3 tapOnElement: Element not found: Log in",
    "PASS  pretend > request-large (12s)",
  ]);
});

// `takeScreenshot: guides/search` makes a folder.
test("a picture that cannot be kept fails its flow, and no other", async () => {
  write({ first: [], guides: ["guides-top", "guides/search"], home: ["home"], "guides-large": ["guides/large"], "home-large": ["home-large-text"] });
  const why = "its pictures could not be kept: guides is a folder, and a picture's name has no slash";
  // The second call of the large ones finds no driver.
  const { good, results, given } = await run({ silent: [3] });
  assert.equal(good, false);
  assert.deepEqual(given, [["first.yaml", "guides.yaml", "home.yaml"], ["guides.yaml"], ["guides-large.yaml", "home-large.yaml"], ["guides-large.yaml"]]);
  assert.deepEqual(results.slice(0, 4), [
    "PASS  pretend > first (12s)",
    "PASS  pretend > home (12s)",
    `FAIL  pretend > guides (12s, second try): ${why}`,
    "PASS  pretend > home-large (12s)",
  ]);
  assert.match(results[4], /^FAIL {2}pretend > guides-large \(second try\): Maestro did not tell how it ended/);
  // The reason that Maestro gives comes first.
  const failed = await run({ fails: [{ guides: "Element not found: Search" }, { guides: "Element not found: Search" }] });
  assert.ok(failed.results.includes("FAIL  pretend > guides (1m 5s, second try): step 3 tapOnElement: Element not found: Search"));
});

test("a Maestro that says nothing any more is stopped, and the flows it had told of keep their results", async () => {
  const { good, results, given } = await run({ stops: [0] });
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s, second try)", "PASS  pretend > request-large (12s)"]);
});

test("a Maestro that has ended is not waited for without end, though another program holds its output open", async () => {
  const { good, given } = await run({ holds: [0] });
  const other = Number(fs.readFileSync(path.join(tools, "driver"), "utf8"));
  assert.equal(runs(other), true, "it was there all the time");
  process.kill(other);
  assert.equal(good, true);
  assert.equal(given.length, 2, "and what Maestro told counts");
});

// Whether a program still runs. One that has ended can stay in the list of
// programs as "Z" until somebody asks how it ended.
function runs(pid) {
  try {
    return !execFileSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).startsWith("Z");
  } catch {
    return false;
  }
}

test("a run that takes too long ends by itself, with a line for each flow, and leaves nothing behind", async () => {
  const { good, results, given, simctl } = await run({ talks: [0] }, { limits: { all: 2500 } });
  assert.equal(good, false);
  assert.deepEqual(given, [["first.yaml", "home.yaml"]], "no time for a second try");
  assert.deepEqual(results, [
    "PASS  pretend > first (12s)",
    "FAIL  pretend > home: Maestro did not tell how it ended: the time for all flows is up",
    "FAIL  pretend > request-large: the time for all flows is up",
  ]);
  assert.deepEqual(simctl.slice(-2), ["shutdown UDID-1", "delete UDID-1"]);
  assert.equal(runs(Number(fs.readFileSync(path.join(tools, "driver"), "utf8"))), false, "what Maestro had started is stopped with it");
});

test("a simulator that does not start ends the run at once, with one line for a reason", async () => {
  const { error, results, given, simctl } = await run({ boots: 0 });
  assert.equal(error?.message, "The simulator did not start: it took longer than 1.5 s: Monitoring boot status for a made-up phone. / Waiting on Data Migration.");
  assert.deepEqual([results, given], [[], []], "nothing was tried");
  assert.deepEqual(simctl.slice(-2), ["shutdown UDID-1", "delete UDID-1"]);
});

test("an app that closes as soon as it is opened ends the run at once, with what it said of it", async () => {
  const crashes = "a warning\n*** Terminating app due to uncaught exception 'RCTFatalException: No such view'\n*** First throw call stack:\n(\n\t0 CoreFoundation 0x1\n)\n";
  const { error, results, given, simctl } = await run({ crashes });
  assert.equal(error?.message, "The app did not start: it closed within 0.1 s: *** Terminating app due to uncaught exception 'RCTFatalException: No such view'.");
  assert.deepEqual([results, given], [[], []], "nothing was tried");
  assert.deepEqual(simctl.slice(-2), ["shutdown UDID-1", "delete UDID-1"]);
});

test("an app whose process simctl does not tell has not started", async () => {
  const { error, given } = await run({ unnamed: true });
  assert.equal(error?.message, 'The app did not start: simctl told no process of it, but "com.topbuilderhome.app:".');
  assert.deepEqual(given, []);
});

test("a result that Maestro tells twice counts once", async () => {
  const fails = [{ home: "Element not found: Log in" }, { home: "Element not found: Log in" }];
  const { good, printed } = await run({ fails, twice: [0, 1, 2] });
  assert.equal(good, false);
  assert.equal(printed.at(-1), "3/4 flows passed");
});

test("a simulator that does not come back fails the flows that waited for it, and never passes one", async () => {
  const { good, results, given } = await run({ boots: 1, fails: [{ home: "Element not found: Log in" }] });
  assert.equal(good, false);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results.slice(0, 2), ["PASS  pretend > first (12s)", "FAIL  pretend > home (second try): the simulator did not start again: it took longer than 1.5 s: Monitoring boot status for a made-up phone. / Waiting on Data Migration"]);
});

test("a system or a device the Mac does not have is told with what it has", async () => {
  const system = await run({}, { os: "26.9" });
  assert.equal(system.error?.message, "This Mac has no iOS 26.9. It has: iOS 18.6, iOS 26.5.");
  const device = await run({}, { os: "26.5" });
  assert.equal(device.error?.message, "This Mac has no iPhone SE (3rd generation) with iOS 26.5. It has: iPad (A16).");
  for (const { given, simctl } of [system, device]) assert.deepEqual([given, simctl], [[], ["list runtimes --json"]]);
});

test("a run without flows is no good one", async () => {
  write({});
  const { good, printed } = await run();
  assert.equal(good, false);
  assert.equal(printed.at(-1), "1/1 flows passed", "which is the swipe");
});

test("what is no flow among the flows ends the run at once: it would never run, or its result would not be understood", async () => {
  write({ home: ["home"], "two words": [] });
  fs.writeFileSync(path.join(flows, "late.yml"), "");
  for (const folder of ["more", "old.yaml"]) fs.mkdirSync(path.join(flows, folder));
  fs.writeFileSync(path.join(flows, ".DS_Store"), ""); // a Mac leaves one in each folder it has shown
  const { error, given, simctl } = await run();
  assert.equal(error?.message, "No flows, but in flows/: late.yml, more, old.yaml, two words.yaml. A flow is a file <name>.yaml, its name of letters, digits, _ and -.");
  assert.deepEqual([given, simctl], [[], []]);
});

test("nothing of a private flow is kept or told: no picture, and a step instead of a reason", async () => {
  write({ "private-reviews": ["reviews"], home: ["home"] });
  const why = "Element not found: Review Test Contractor Co.";
  const { good, results, printed } = await run({ fails: [{ home: "Element not found: Log in", "private-reviews": why }, { "private-reviews": why }] });
  assert.equal(good, false);
  assert.deepEqual(results, ["PASS  pretend > home (12s, second try)", "FAIL  pretend > private-reviews (1m 5s, second try): step 3 tapOnElement (why is not told, as this log is public)"]);
  assert.deepEqual(fs.readdirSync(pictures), ["home-failed.png", "home.png"]);
  // Neither its steps nor what the phone's log says of its time: both name the contractor here.
  assert.doesNotMatch(printed.join("\n"), /Contractor/);
  assert.deepEqual(printed.filter((line) => line.startsWith("::group::")), ["::group::home, first try", "::group::home, second try", "::group::swipe-from-edge, first try"]);
  assert.equal(printed.filter((line) => line.includes("BEGIN PICTURE")).length, 2);
});

test("nothing of a private flow is told as the last words of a Maestro that broke off", async () => {
  write({ "private-reviews": [], search: [] });
  const why = "Element not found: Review\nTest Contractor Co.";
  const { results, printed } = await run({ fails: [{ "private-reviews": why }, { "private-reviews": why }], breaks: [0, 1] });
  assert.equal(results.at(-1), "FAIL  pretend > search (second try): Maestro did not tell how it ended (its last words are not told, as this log is public)");
  assert.doesNotMatch(printed.join("\n"), /Contractor/);
});

// ----------------------------------------------- the swipe from the edge

// The tests in swipe/, as the real xcodebuild finds them.
const [GUIDE, TOUR] = [...fs.readFileSync(new URL("simulator/swipe/SwipeTests.swift", import.meta.url), "utf8").matchAll(/func (test\w+)/g)].map(([, name]) => name);

test("after the flows Xcode draws a finger in from the edge, on the same simulator and with nothing stored in the app", async () => {
  const { good, swipe, calls, printed } = await run();
  assert.equal(good, true);
  assert.match(swipe, /^PASS {2}pretend > swipe-from-edge \(\d+s\)$/);
  const after = calls.slice(calls.findLastIndex(([program]) => program === "maestro") + 1);
  const [reset, removed, installed, drawn] = after.map((call) => call.join(" "));
  assert.equal(reset, "xcrun simctl ui UDID-1 content_size large");
  assert.equal(removed, "xcrun simctl uninstall UDID-1 com.topbuilderhome.app");
  assert.equal(installed, `xcrun simctl install UDID-1 ${app}`);
  assert.match(drawn, /^xcodebuild test -project \S+\/swipe\/Swipe\.xcodeproj -scheme Swipe -destination id=UDID-1 /);
  // Folded away, what each test did.
  const from = printed.indexOf("::group::swipe-from-edge, first try");
  assert.ok(printed.slice(from, printed.indexOf("::endgroup::", from)).includes(`Test Case '-[Swipe.SwipeTests ${TOUR}]' passed (31.700 seconds).`));
});

test("a picture that is taken while Xcode draws lies with those of the flows, and is in the log", async () => {
  const { good, printed } = await run({ swipes: [{ picture: "home-back" }] });
  assert.equal(good, true);
  assert.equal(fs.readFileSync(path.join(pictures, "home-back.png"), "utf8"), "home-back by Xcode");
  assert.deepEqual(printed.filter((line) => line.startsWith("-----BEGIN PICTURE")).map((line) => line.split(" ")[2]), ["home-back-----", "home-----", "request-large-text-----"]);
});

test("a swipe that does not go back is tried once more after a restart, and fails the run with its reason", async () => {
  const why = { [GUIDE]: "XCTAssertTrue failed - a swipe from the edge did not go back to Home" };
  const once = await run({ swipes: [why] });
  assert.equal(once.good, true);
  assert.match(once.swipe, /^PASS {2}pretend > swipe-from-edge \(\d+s, second try\)$/);
  const anew = ["ui UDID-1 content_size large", "uninstall UDID-1 com.topbuilderhome.app", `install UDID-1 ${app}`];
  assert.deepEqual(once.simctl.slice(-11, -2), [...anew, "shutdown UDID-1", "boot UDID-1", "bootstatus UDID-1", ...anew]);
  const always = await run({ swipes: [why, why] });
  assert.equal(always.good, false);
  assert.match(always.swipe, /^FAIL {2}pretend > swipe-from-edge \(\d+s, second try\): XCTAssertTrue failed - a swipe from the edge did not go back to Home$/);
  assert.equal(always.printed.at(-1), "3/4 flows passed");
});

// What is folded away in the log of one try of the swipe.
const told = ({ printed }, attempt) => {
  const from = printed.indexOf(`::group::swipe-from-edge, ${attempt} try`);
  assert.notEqual(from, -1, attempt);
  return printed.slice(from + 1, printed.indexOf("::endgroup::", from)).join("\n");
};

test("a swipe that fails tells what Xcode said, and what the app wrote into the phone's log meanwhile", async () => {
  const why = { [TOUR]: "XCTAssertFalse failed - a finger drawn across the model went back to Home" };
  const always = await run({ swipes: [why, why] });
  for (const attempt of ["first", "second"]) {
    assert.match(told(always, attempt), new RegExp(`${TOUR}\\]' failed \\(31\\.700 seconds\\)`));
    assert.match(told(always, attempt), /the app's own error in the swipe$/);
  }
  const once = await run({ swipes: [why] });
  assert.match(told(once, "first"), /the app's own error in the swipe$/);
  assert.doesNotMatch(told(once, "second"), /the app's own error/, "nothing to look for once it passes");
});

test("a swipe that fails tells all its steps, and one that passes only the last", async () => {
  const both = await run({ swipes: [{ [GUIDE]: "XCTAssertTrue failed - a swipe from the edge did not go back to Home", steps: 500 }, { steps: 500 }] });
  assert.equal(both.good, true);
  assert.match(told(both, "first"), /t = 1\.00s Tap\n/, "what went wrong may have begun early");
  assert.doesNotMatch(told(both, "second"), /t = 1\.00s Tap\n/);
  assert.match(told(both, "second"), /t = 500\.00s Tap\n/);
});

// A run with an Xcode that hangs in as many tries as `swipes` says, and is stopped after
// `seconds`. On a busy machine the stand-in may not have come to where it hangs by then, or
// the good one after it not to its end: that says nothing of the run, so then all get twice
// the time.
async function runWithHanging(swipes) {
  for (let xcode = 1500; ; xcode *= 2) {
    const ran = await run({ swipes }, { limits: { xcode } });
    const begun = ran.printed.filter((line) => line === "Testing started").length;
    const stopped = ran.printed.filter((line) => line.includes("it took longer than")).length;
    if ((begun === swipes.length && stopped === swipes.length) || xcode > 20000) return { ...ran, seconds: xcode / 1000 };
  }
}

test("an Xcode that hangs is stopped with all it has started, and the swipe is tried once more", async () => {
  const once = await runWithHanging(["no end"]);
  assert.equal(once.good, true);
  assert.match(once.swipe, /^PASS {2}pretend > swipe-from-edge \(\d+s, second try\)$/);
  assert.equal(runs(Number(fs.readFileSync(path.join(tools, "driver"), "utf8"))), false);
  // It tells what it has done until then, or nobody finds out where it hung.
  assert.match(told(once, "first"), /^Testing started\n[^]*the app's own error in the swipe$/m);
  const always = await runWithHanging(["no end", "no end"]);
  assert.equal(always.good, false);
  const [began, ...rest] = always.swipe.split(": ");
  assert.deepEqual([began, rest[0]], ["FAIL  pretend > swipe-from-edge (second try)", `it took longer than ${always.seconds} s`]);
  assert.match(always.swipe, /Testing started$/);
  assert.equal(always.printed.at(-1), "3/4 flows passed");
});

test("an Xcode that hangs until the time for all flows is up is not tried again", async () => {
  const { good, swipe, calls, simctl } = await run({ swipes: ["no end"] }, { limits: { xcode: 60000, all: 6000 } });
  assert.equal(good, false);
  assert.match(swipe, /^FAIL {2}pretend > swipe-from-edge: the time for all flows is up$/);
  assert.equal(calls.filter(([program]) => program === "xcodebuild").length, 1);
  assert.deepEqual(simctl.slice(-2), ["shutdown UDID-1", "delete UDID-1"]);
});

test("a swipe has not passed if Xcode ends badly, though it told of all tests as passed", async () => {
  const { good, swipe } = await run({ swipes: ["bad end", "bad end"] });
  assert.equal(good, false);
  assert.match(swipe, /^FAIL .*: Xcode ended with 65: .*\*\* TEST FAILED \*\*$/);
});

test("a swipe has not passed if there is no test of it", async () => {
  const empty = path.join(base, "swipe");
  fs.mkdirSync(empty, { recursive: true });
  fs.writeFileSync(path.join(empty, "SwipeTests.swift"), "final class SwipeTests: XCTestCase {}\n");
  const { good, swipe } = await run({}, { swipeFolder: empty });
  assert.equal(good, false);
  assert.match(swipe, /^FAIL .*: there is no test in swipe\/: .*\*\* TEST SUCCEEDED \*\*$/);
});

test("a swipe of which Xcode does not tell that it went back has not passed", async () => {
  const left = await run({ swipes: [{ [TOUR]: null }, { [TOUR]: null }] });
  assert.equal(left.good, false);
  assert.match(left.swipe, new RegExp(`: Xcode did not tell how ${TOUR} ended`));
  const broken = await run({ swipes: ["no build", "no build"] });
  assert.equal(broken.good, false);
  assert.match(broken.swipe, /: cannot find 'finger' in scope$/);
});

// ------------------------------------------------------------- the command

const SIMULATOR = ["--name", "pretend", "--os", "18.6", "--device", "iPhone SE (3rd generation)"];
const EMULATORS = { FIRESTORE_EMULATOR_HOST: FIRESTORE, FIREBASE_AUTH_EMULATOR_HOST: AUTH };
const REAL = ["firestore.googleapis.com", "identitytoolkit.googleapis.com", "securetoken.googleapis.com", "assistant.topbuilderhome.com", "topbuilderhome.com"];

// Runs Node in a process of its own, as what counts of the command in the end
// is its exit code. Returns that and the lines it printed.
function finish(args, env) {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", ...args], { encoding: "utf8", env: { ...process.env, ...env }, timeout: 20000 });
  return { code: status, said: `${stdout}${stderr}`.trim().split("\n") };
}

// The command as the workflow starts it, with other parts in place of those that
// need the emulators, which only say that they were called. The rest is what
// main() takes by itself: it asks for names where it always does, only that the
// answers are ours. `out` is a host that leads out of this machine. `ends` is how
// a walk ends that takes the place of the real one, as code. Without it the real
// one walks, and does not wait to see whether the app stays open.
function start({ app = base, out, ends } = {}) {
  const pretend = `async ({ name, os, device, app }) => {
    console.log(["walked:", name, os, device, app].join(" "));
    ${ends}
  }`;
  const program = `
    require("node:dns/promises").lookup = async (host) => {
      console.log("looked up " + host);
      return [{ address: "127.0.0.1" }, { address: host === ${JSON.stringify(out || "")} ? "203.0.113.7" : "::1" }];
    };
    require("node:timers/promises").setTimeout = async () => {};
    require(${JSON.stringify(RUN)}).start(${JSON.stringify(SIMULATOR)}, {
      app: ${JSON.stringify(app)},
      fill: async () => console.log("filled the emulators"),
      standIn: async () => ({ close: async () => console.log("closed the stand-in") }),
      walkThrough: ${ends ? pretend : undefined},
    });
  `;
  return finish(["--eval", program], EMULATORS);
}

test("the command tells in one line why it does not start, and ends with 1", () => {
  assert.deepEqual(finish([RUN], EMULATORS), { code: 1, said: ["FAIL  run.cjs: It is not said which simulator: --name, --os, --device."] });
  for (const emulator of Object.keys(EMULATORS)) {
    const { code, said } = finish([RUN, ...SIMULATOR], { ...EMULATORS, [emulator]: undefined });
    assert.equal(code, 1);
    assert.equal(said.length, 1);
    assert.match(said[0], /^FAIL {2}pretend: The emulators do not run /, emulator);
  }
  const nowhere = path.join(base, "nowhere.app");
  assert.deepEqual(start({ app: nowhere }), { code: 1, said: [`FAIL  pretend: There is no app in ${nowhere}: the workflow builds it and puts it there.`] });
});

test("the command stores and starts nothing while one of the real services can be reached", () => {
  for (const out of REAL) {
    const { code, said } = start({ out });
    assert.equal(code, 1);
    assert.deepEqual(said, [
      ...REAL.slice(0, REAL.indexOf(out) + 1).map((host) => `looked up ${host}`),
      `FAIL  pretend: ${out} leads out of this machine: lead it to 127.0.0.1 in /etc/hosts first, as the workflow does.`,
    ]);
  }
});

test("the command ends with 0 if all flows passed, and with 1 if one failed or an error came that no flow waited for", () => {
  const steps = [...REAL.map((host) => `looked up ${host}`), "filled the emulators", `walked: pretend 18.6 iPhone SE (3rd generation) ${base}`];
  assert.deepEqual(start({ ends: "return true;" }), { code: 0, said: [...steps, "closed the stand-in"] });
  assert.deepEqual(start({ ends: "return false;" }), { code: 1, said: [...steps, "closed the stand-in"] });
  const broken = start({ ends: `throw new Error("a mistake in walk()");` });
  assert.equal(broken.code, 1);
  assert.equal(broken.said[steps.length], "FAIL  pretend: Error: a mistake in walk()");
  for (const stray of [`setTimeout(() => { throw new Error("in the stand-in"); });`, `Promise.reject(new Error("in the stand-in"));`]) {
    const { code, said } = start({ ends: `${stray} await new Promise((resolve) => setTimeout(resolve, 50)); return true;` });
    assert.equal(code, 1);
    assert.equal(said[steps.length], "FAIL  pretend > an error that no flow waited for: Error: in the stand-in");
    assert.equal(said.at(-1), "closed the stand-in", "and the run went on to its end");
  }
});

test("the command walks through the flows of this app, unless a test puts something else in the walk's place", () => {
  fs.writeFileSync(path.join(tools, "calls"), "");
  // The pretend launchd reads its list elsewhere than the real one.
  fs.writeFileSync(path.join(tools, "plan"), JSON.stringify({ ignores: true }));
  const taken = path.join(path.dirname(PICTURES), "..", "shots", "pretend");
  try {
    const { code, said } = start();
    const large = (flow) => flow.endsWith("-large");
    const names = flowsIn(FLOWS).sort((a, b) => large(a) - large(b));
    const results = said.filter((line) => /^(PASS|FAIL) /.test(line));
    assert.match(results.pop(), /^PASS {2}pretend > swipe-from-edge \(/);
    assert.deepEqual(results, names.map((flow) => `PASS  pretend > ${flow} (12s)`));
    assert.deepEqual(said.slice(-2), [`${names.length + 1}/${names.length + 1} flows passed`, "closed the stand-in"]);
    assert.equal(code, 0);
    assert.ok(fs.readdirSync(taken).length > 0, "with the pictures where the workflow looks for them");
  } finally {
    fs.rmSync(taken, { recursive: true, force: true });
  }
});

// ------------------------------------------------------------- the pictures

// A job's log as GitHub gives it: a mark at its beginning, the time before
// every line, and lines of others among ours.
const asLog = (lines) => `\uFEFF${lines.map((line, index) => `2026-12-24T12:36:${String(index % 60).padStart(2, "0")}.1798586Z ${line}`).join("\n")}\n`;

// Runs pictures.mjs on a log. Resolves to its exit code, what it said and the files it made.
function unpack(log) {
  const file = path.join(base, "job.log");
  const folder = path.join(base, "unpacked", "here");
  fs.rmSync(path.join(base, "unpacked"), { recursive: true, force: true });
  fs.writeFileSync(file, log);
  let code = 0;
  let said = "";
  try {
    said = execFileSync(process.execPath, [PICTURES, file, folder], { encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    code = error.status;
    said = error.stdout + error.stderr;
  }
  return { code, said, folder, files: fs.readdirSync(path.join(base, "unpacked"), { recursive: true }).filter((name) => name.includes(".")).sort() };
}

test("the pictures come back out of a job's log as they were", async () => {
  const { printed } = await run();
  const begin = printed.findIndex((line) => line.startsWith("-----BEGIN PICTURE"));
  // A line of another program may come between, and one that has nothing to do with it all.
  const { code, files, folder } = unpack(asLog(["Run npm ci", ...printed.slice(0, begin + 1), "i  emulators: a word in between", ...printed.slice(begin + 1)]));
  assert.equal(code, 0);
  assert.deepEqual(files, ["here/home.jpg", "here/request-large-text.jpg"]);
  const picture = fs.readFileSync(path.join(folder, "home.jpg"));
  assert.deepEqual([...picture.subarray(0, 2), ...picture.subarray(-2)], [0xff, 0xd8, 0xff, 0xd9]);
  assert.match(picture.toString("latin1"), /-Z 900 .*\nhome in call 1/, "at most 900 pixels high");
});

// A small picture as it stands in the log: its name, its size, three lines of
// it and the end. `without` is the first line that is missing, and how many are.
const inLog = (name, ...without) => {
  const lines = [`-----BEGIN PICTURE ${name}-----`, "9 bytes", "/9gB", "AgME", "Bf/Z", "-----END PICTURE-----"];
  if (without.length) lines.splice(...without);
  return lines;
};

test("a picture the log does not hold whole is told, and the others are there", () => {
  const { code, said, files } = unpack(
    asLog([
      ...inLog("begun", 4, 2),
      ...inLog("without-its-middle", 3, 1), // begins and ends as a JPEG does
      ...inLog("without-its-size", 1, 1),
      ...inLog("empty", 1, 4),
      ...inLog("whole"),
      ...inLog("without-its-end", 5, 1),
    ]),
  );
  assert.equal(code, 1);
  assert.deepEqual(said.match(/^[\w-]+(?=: the log does not hold the whole picture)/gm), ["begun", "without-its-middle", "without-its-size", "empty", "without-its-end"]);
  assert.deepEqual(files, ["here/whole.jpg"]);
});

test("a log cannot put a file anywhere else, and a name that is none for a file is told", () => {
  const { code, said, files } = unpack(asLog(["../outside", "two words", "guide.2", "home"].flatMap((name) => inLog(name))));
  assert.equal(code, 1);
  for (const name of ["../outside", "two words", "guide.2"]) assert.ok(said.includes(`-----BEGIN PICTURE ${name}-----`), name);
  assert.deepEqual(files, ["here/home.jpg"]);
});

// ------------------------------------------------- what the walk is made with

const read = (file) => fs.readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
const WORKFLOW = "../../.github/workflows/app-simulators.yml";

test("the app that is walked through is built with the Xcode that eas.json names for the release", () => {
  const image = JSON.parse(read("../eas.json")).build.production.ios?.image;
  const version = image?.split("-xcode-")[1];
  assert.ok(version, "eas.json names none, so it could change by itself");
  // The lines that choose one, and not those that only speak of it.
  const lines = read(WORKFLOW).split("\n").filter((line) => !/^\s*#/.test(line));
  const chosen = lines.flatMap((line) => [...line.matchAll(/xcode-select (?:-s|--switch) (\S+)/g)].map(([, app]) => app));
  assert.deepEqual(chosen, [`/Applications/Xcode_${version}.app`], `not with ${image}`);
});

test("packages that could not be fetched are fetched a second time", () => {
  // Stands in for npm: so many tries of each install fail before one does not.
  const npm = fs.mkdtempSync(path.join(base, "npm-"));
  fs.writeFileSync(path.join(npm, "npm"), `#!/bin/sh\necho "$*" >> "$LOG"\n[ "$(grep -cxF -- "$*" "$LOG")" -gt "$FAILS" ]\n`, { mode: 0o755 });
  const { jobs } = parseAllDocuments(read(WORKFLOW))[0].toJS();
  const installs = Object.values(jobs).flatMap(({ steps }) => steps.map(({ run }) => run)).filter((run) => /\bnpm\b/.test(run));
  // Each step with whether it ends well, and the folders it has asked for, run as GitHub does.
  const tried = (fails) =>
    installs.map((run, step) => {
      const LOG = path.join(npm, `${fails}-${step}`);
      const { status } = spawnSync("bash", ["-e", "-c", run], { env: { PATH: `${npm}:${process.env.PATH}`, LOG, FAILS: String(fails) } });
      return [status === 0, ...fs.readFileSync(LOG, "utf8").trim().split("\n").map((call) => /--prefix (\S+)/.exec(call)?.[1] ?? "here")];
    });
  assert.deepEqual(tried(0), [[true, "here"], [true, "mobile-app", "test/rules"]]);
  assert.deepEqual(tried(1), [[true, "here", "here"], [true, "mobile-app", "mobile-app", "test/rules", "test/rules"]]);
  assert.deepEqual(tried(2), [[false, "here", "here"], [false, "mobile-app", "mobile-app"]]);
});

// ---------------------------------------------------------------- the flows

// All that stands under a name in what YAML makes of a file, however deep.
const under = (name, value) =>
  value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [...(key === name ? [inner] : []), ...under(name, inner)]) : [];

// A flow as Maestro runs it, with the parts it uses and those that they use:
//
//   written  the text of each file
//   heads    what stands above the steps in each
//   read     what YAML makes of each
//   first    the step that the flow begins with
function readFlow(file) {
  const text = fs.readFileSync(file, "utf8");
  if (!file.endsWith(".yaml")) return { written: [text], heads: [], read: [] }; // a script
  const documents = parseAllDocuments(text);
  const [error] = documents.flatMap(({ errors }) => errors);
  assert.ok(!error && documents.length === 2, `${file}: ${error?.message || "a flow is a head, --- and its steps"}`);
  const read = documents.map((document) => document.toJS());
  const [head, [step]] = read;
  const part = (name) => readFlow(path.join(path.dirname(file), name));
  const parts = ["runFlow", "runScript", "file"].flatMap((key) => under(key, read)).filter((name) => typeof name === "string").map(part);
  // A part that runs only `when` something is so may not run at all.
  const used = typeof step.runFlow === "string" ? step.runFlow : !step.runFlow?.when && step.runFlow?.file;
  return {
    written: [text, ...parts.flatMap(({ written }) => written)],
    heads: [head, ...parts.flatMap(({ heads }) => heads)],
    read: [...read, ...parts.flatMap(({ read }) => read)],
    first: used ? part(used).first : step,
  };
}

// The contractor, the people with jobs, and what their screens show.
const SECRETS = [
  BUSINESS,
  ...Object.keys(people).filter((who) => who !== "planning").flatMap((who) => Object.values(people[who])),
  ...Object.values(jobPlan).map(({ title }) => title),
  ...Object.values(texts),
];

// What is wrong with the flows of a folder. Anybody can read the repository's
// job logs and see its pictures. So a flow that is not private logs in as
// nobody but `planning`, whose screens show neither a contractor nor a review,
// and begins with a new app, or somebody else could still be logged in.
function faultsIn(folder) {
  const faults = [];
  const taken = {};
  for (const flow of flowsIn(folder)) {
    const { written, heads, read, first } = readFlow(path.join(folder, `${flow}.yaml`));
    const fault = (text) => faults.push(`${flow} ${text}`);
    if (first?.launchApp?.clearState !== true) fault("does not begin with a new app");
    // With a `name` Maestro would tell its result under that, and there are steps
    // that run before the first (onFlowStart).
    for (const key of new Set(heads.flatMap(Object.keys))) if (key !== "appId") fault(`has "${key}" above its steps`);
    const signedIn = under("WHO", read);
    for (const who of signedIn) if (!people[who]) fault(`logs in as ${who}, who is not in app-check/data.cjs`);
    const pictures = under("takeScreenshot", read).map((picture) => picture.path || picture);
    if (flow.startsWith("private-")) {
      for (const name of pictures) fault(`is private and takes the picture ${name}`);
      continue;
    }
    for (const who of signedIn) if (people[who] && who !== "planning") fault(`logs in as ${who} and is not private`);
    if (written.some((text) => /PEOPLE(?!\)(\[WHO\]|\.planning\b))/.test(text))) fault("takes somebody out of PEOPLE without WHO");
    for (const secret of SECRETS) if (written.some((text) => text.includes(secret))) fault(`says "${secret}" and is not private`);
    for (const name of pictures) {
      if (!/^[\w-]+$/.test(name)) fault(`takes the picture ${name}, which is no name for a file and a line of the log`);
      const same = name.toLowerCase(); // for the disk of a Mac
      if (taken[same]) fault(`takes the picture ${name}, as ${taken[same]} does`);
      taken[same] = flow;
    }
  }
  return faults;
}

test("the flows keep contractors and reviews out of the pictures, and each picture has a name of its own", () => {
  const names = flowsIn(FLOWS);
  assert.equal(names[0], "first");
  assert.ok(names.includes("open"));
  assert.deepEqual(faultsIn(FLOWS), []);
  assert.ok(Object.values(jobPlan).every(({ homeowner }) => homeowner !== "planning"), "with a job, this homeowner would see a contractor");
});

test("a page that a flow pulls down would be heard if it could not load: the flow listens for that page's own words", () => {
  const { account, liveReviews } = copy;
  const { notRefreshed } = appTexts.home;
  // Of each pull, all that its page may say then.
  const says = {
    account: [[liveReviews.loadFailed], [account.messagesFailed]],
    home: [[notRefreshed], [notRefreshed]],
    "private-reviews": [[liveReviews.loadFailed], [liveReviews.failed, liveReviews.reviewsFailed]],
  };
  for (const flow of flowsIn(FLOWS)) {
    const listens = under("FAILED", readFlow(path.join(FLOWS, `${flow}.yaml`)).read);
    assert.equal(listens.length, says[flow]?.length ?? 0, flow);
    for (const [index, words] of listens.entries()) for (const said of says[flow][index]) assert.match(said, new RegExp(`^(?:${words})$`), flow);
  }
});

test("a flow that would show what nobody may see is found, also when a part of it does", () => {
  const flow = (...steps) => `appId: com.topbuilderhome.app\n---\n${JSON.stringify(steps)}\n`; // which is YAML too
  const begin = { runFlow: "parts/start.yaml" };
  const logIn = (WHO, file = "parts/log-in.yaml") => ({ runFlow: { file, env: { WHO } } });
  const type = (TEXT) => ({ runFlow: { file: "parts/type.yaml", env: { TEXT } } });
  const picture = (name) => ({ takeScreenshot: name });
  const right = {
    "parts/start.yaml": flow({ launchApp: { clearState: true } }),
    "parts/log-in.yaml": flow({ runFlow: { file: "type.yaml", env: { TEXT: "${JSON.parse(PEOPLE)[WHO].email}" } } }),
    "parts/type.yaml": flow({ inputText: "${TEXT}" }),
    "open.yaml": flow(begin, logIn("planning"), type("permit"), picture("home")),
    "trial.yaml": flow({ launchApp: { clearState: true, arguments: { bars: "clear" } } }, picture("bars")),
    "private-reviews.yaml": flow(begin, logIn("contractor"), { assertVisible: people.homeowner.display }, { assertVisible: BUSINESS }),
  };
  const faultsWith = (files) => {
    writeFiles({ ...right, ...files });
    return faultsIn(flows);
  };
  assert.deepEqual(faultsWith({}), []);
  const search = (...steps) => ({ "search.yaml": flow(begin, ...steps) });
  const inPart = (...steps) => ({ ...search({ runFlow: "parts/page.yaml" }), "parts/page.yaml": flow(...steps) });
  const byHand = "appId: com.topbuilderhome.app\n---\n- runFlow: 'parts/start.yaml'\n- runFlow:\n    file: 'parts/log-in.yaml'\n    env:\n      WHO: 'homeowner'\n";
  const wrong = [
    [{ "search.yaml": byHand }, "search logs in as homeowner and is not private"],
    [inPart(logIn("homeowner", "log-in.yaml")), "search logs in as homeowner and is not private"],
    [search(type(people.homeowner.email)), `search says "${people.homeowner.email}" and is not private`],
    [search(type("${JSON.parse(PEOPLE).homeowner.email}")), "search takes somebody out of PEOPLE without WHO"],
    [search({ assertVisible: "Review Test Contractor" }), `search says "${people.contractor.name}" and is not private`],
    [{ "search.yaml": flow({ launchApp: "com.topbuilderhome.app" }) }, "search does not begin with a new app"],
    [{ "search.yaml": flow({ launchApp: { clearState: false } }) }, "search does not begin with a new app"],
    [{ "search.yaml": flow({ runFlow: { file: "parts/start.yaml", when: { visible: "Log in" } } }) }, "search does not begin with a new app"],
    [{ "search.yaml": `name: guides\n${flow(begin)}` }, 'search has "name" above its steps'],
    [inPart(picture("home")), "search takes the picture home, as open does"],
    [search(picture({ path: "Home" })), "search takes the picture Home, as open does"],
    [inPart(picture("guides/search")), "search takes the picture guides/search, which is no name for a file and a line of the log"],
    [{ ...inPart(picture("page")), "search.yaml": flow(begin), "private-more.yaml": flow(begin, { runFlow: "parts/page.yaml" }) }, "private-more is private and takes the picture page"],
    [{ "private-more.yaml": flow(begin, logIn("nobody")) }, "private-more logs in as nobody, who is not in app-check/data.cjs"],
  ];
  for (const [files, fault] of wrong) assert.deepEqual(faultsWith(files), [fault]);
});
