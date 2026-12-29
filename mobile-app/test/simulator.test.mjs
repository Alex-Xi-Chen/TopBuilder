// How the simulator run gives the flows to Maestro and tells their results
// (simulator/run.cjs), and how its pictures come back out of a job's log
// (simulator/pictures.mjs). No simulator here: xcrun, maestro and sips are
// stand-ins found first on the PATH, which write down how they are called, do
// what a test tells them to, and print and save what the real ones do. Also
// what every flow has to keep to, because the pictures and logs are public.
// Runs with the other app tests: npm run test:app.
import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { FLOWS, flowsIn, walk } = require("./simulator/run.cjs");
const { people } = require("./app-check/data.cjs");
const PICTURES = fileURLToPath(new URL("simulator/pictures.mjs", import.meta.url));

// ------------------------------------------------------------ the stand-ins

const base = fs.mkdtempSync(path.join(os.tmpdir(), "simulator-test-"));
const tools = path.join(base, "tools");
const flows = path.join(base, "flows");
const pictures = path.join(base, "pictures");
const app = path.join(base, "Made up.app");
const switches = path.join(base, "switches"); // the folder with what simulators have switched off

// One program under three names. `plan` says what goes wrong:
//
//   boots    how often the simulator starts before it no longer does
//   crashes  the app's last words, if it closes as soon as it is opened
//   ignores  the simulator does not read what is to be switched off
//   fails    for each call of maestro in turn, the flows that fail and why
//   silent   the calls of maestro that break off without a word about any flow
//   breaks   the calls that break off after the first flow
//   stops    the calls that say nothing more after the first flow, and do not end
//   talks    the calls that go on talking after the first flow, and do not end
//   twice    the calls that tell each result twice
const PROGRAM = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const tools = path.dirname(process.argv[1]);
const name = path.basename(process.argv[1]);
const args = process.argv.slice(2);
const calls = path.join(tools, "calls");
const before = fs.readFileSync(calls, "utf8").split("\\n").filter((line) => line.startsWith(JSON.stringify([name, ...args.slice(0, 2)]).slice(0, -1))).length;
fs.appendFileSync(calls, JSON.stringify([name, ...args]) + "\\n");
const { boots = 99, crashes, ignores, fails = [], silent = [], breaks = [], stops = [], talks = [], twice = [] } = JSON.parse(fs.readFileSync(path.join(tools, "plan"), "utf8"));
const save = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const forever = () => setInterval(() => {}, 1000);
// What the simulator's launchd is to leave out. It reads that as it starts.
const list = path.join(tools, "..", "switches", "com.apple.CoreSimulator.SimDevice.UDID-1", "disabled.plist");
const types = [{ name: "iPhone SE (3rd generation)", identifier: "type.se3" }, { name: "iPad (A16)", identifier: "type.ipad" }];

const programs = {
  xcrun: {
    list: () => console.log(JSON.stringify({ runtimes: [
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
      if (args[3] === "log") console.log("Timestamp                       Ty Process[PID:TID]\\n2026-12-24 12:36:01.234 E  TopBuilderHome[7:8] [com.facebook.react.log:javascript] the app's own error");
      if (args[3] !== "launchctl") return;
      const off = [...fs.readFileSync(path.join(tools, "off"), "utf8").matchAll(/<key>(.+)<\\/key>/g)];
      console.log(["disabled services = {", ...off.map(([, job]) => '\\t"' + job + '" => disabled'), '\\t"com.apple.kept" => enabled', "}"].join("\\n"));
    },
    // Some systems forget the list over it.
    shutdown: () => fs.rmSync(list, { force: true }),
    // The app is a process of the same Mac: this one's parent goes on, itself does not.
    launch: () => {
      if (crashes) save(args.find((arg) => arg.startsWith("--stderr=")).slice(9), crashes);
      console.log(args.at(-1) + ": " + (crashes ? process.pid : process.ppid));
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
    for (const file of args.filter((arg) => arg.endsWith(".yaml"))) {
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
      save(path.join(out, "commands.json"), JSON.stringify([
        { command: { launchAppCommand: { appId: "com.topbuilderhome.app" } }, metadata: { status: "COMPLETED", timestamp: 1798115761000, duration: 8120, sequenceNumber: 1 } },
        { command: { runFlowCommand: { sourceDescription: "parts/log-in.yaml", commands: [{ tapOnElement: { selector: { textRegex: "Log in" } } }] } }, metadata: { ...last, timestamp: 1798115770000, duration: 17400, sequenceNumber: 2 } },
        { command: { tapOnElement: { selector: { textRegex: "Log in", optional: false } } }, metadata: { ...last, timestamp: 1798115770000, duration: 17380, sequenceNumber: 3 } },
      ]));
      const result = why === undefined ? "[Passed] " + flow + " (12s)" : "[Failed] " + flow + " (1m 5s)" + (why && " (" + why + ")");
      for (let times = twice.includes(call) ? 2 : 1; times > 0; times -= 1) console.log(result);
      if (stops.includes(call) || talks.includes(call)) {
        // The driver, a program of its own that Maestro has started.
        save(path.join(tools, "driver"), String(require("node:child_process").spawn("sleep", ["60"], { stdio: "ignore" }).pid));
        if (talks.includes(call)) setInterval(() => console.log("still at it"), 100);
        return forever();
      }
      if (breaks.includes(call)) process.exit(1);
    }
    process.exit(failed ? 1 : 0);
  },
  // A JPEG begins and ends with these bytes.
  sips: () => save(args[args.indexOf("--out") + 1], Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from(args.join(" ") + "\\n" + fs.readFileSync(args.find((arg) => arg.endsWith(".png")), "utf8")), Buffer.from([0xff, 0xd9])])),
};
if (name === "xcrun") programs.xcrun[args[1]]?.();
else programs[name]();
`;

fs.mkdirSync(tools);
for (const name of ["xcrun", "maestro", "sips"]) fs.writeFileSync(path.join(tools, name), PROGRAM, { mode: 0o755 });
fs.mkdirSync(app);
const PATH = process.env.PATH;
process.env.PATH = `${tools}${path.delimiter}${PATH}`;
after(() => {
  process.env.PATH = PATH;
  fs.rmSync(base, { recursive: true, force: true });
});

// The flows of a test: each takes the pictures named.
function write(taken) {
  fs.rmSync(flows, { recursive: true, force: true });
  fs.mkdirSync(path.join(flows, "parts"), { recursive: true });
  fs.writeFileSync(path.join(flows, "parts", "log-in.yaml"), "a part that several flows use\n");
  for (const [flow, names] of Object.entries(taken)) fs.writeFileSync(path.join(flows, `${flow}.yaml`), names.map((name) => `- takeScreenshot: ${name}\n`).join(""));
}

beforeEach(() => write({ home: ["home"], first: [], "request-large": ["request-large-text"] }));

// Walks through the flows on the made-up simulator. Resolves to what the run
// said, by line, whether it was good, and how the programs were called.
async function run(plan = {}, options = {}) {
  fs.writeFileSync(path.join(tools, "calls"), "");
  fs.writeFileSync(path.join(tools, "plan"), JSON.stringify(plan));
  const printed = [];
  const calls = () =>
    fs
      .readFileSync(path.join(tools, "calls"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  const limits = { call: 5000, boot: 1500, open: 100, quiet: 1500, all: 60000, ...options.limits };
  fs.rmSync(switches, { recursive: true, force: true });
  let good;
  let error;
  try {
    good = await walk({ name: "pretend", os: "18.6", device: "iPhone SE (3rd generation)", app, flows, pictures, switches, print: (text) => printed.push(...text.split("\n")), ...options, limits });
  } catch (reason) {
    error = reason;
  }
  const results = printed.filter((line) => /^(PASS|FAIL) /.test(line));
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
  return { good, error, printed, results, given, simctl, inside, calls: calls() };
}

// ----------------------------------------------------------------- the run

test("all flows go to Maestro in one call, first.yaml before the others, and those in -large in one more at the large text size", async () => {
  const { good, results, printed, given, simctl, calls } = await run();
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["request-large.yaml"]], "and the parts in a folder of their own are no flows");
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s)", "PASS  pretend > request-large (12s)"]);
  assert.ok(printed.includes("3/3 flows passed"));
  assert.deepEqual(simctl, [
    "list runtimes --json",
    "create TopBuilder pretend type.se3 runtime.18-6",
    "boot UDID-1",
    "bootstatus UDID-1",
    `install UDID-1 ${app}`,
    "launch UDID-1 com.topbuilderhome.app",
    "ui UDID-1 content_size large",
    "ui UDID-1 content_size accessibility-large",
    "shutdown UDID-1",
    "delete UDID-1",
  ]);
  const maestro = calls.find(([program]) => program === "maestro");
  assert.equal(maestro[maestro.indexOf("--udid") + 1], "UDID-1");
  assert.ok(maestro.includes(`PEOPLE=${JSON.stringify(people)}`));
});

test("a flow that fails is tried once more after a restart, alone, and its line says so", async () => {
  const { good, results, given, simctl } = await run({ fails: [{ home: "Element not found: Log in" }] });
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s, second try)", "PASS  pretend > request-large (12s)"]);
  assert.deepEqual(simctl.slice(6, 11), ["ui UDID-1 content_size large", "shutdown UDID-1", "boot UDID-1", "bootstatus UDID-1", "ui UDID-1 content_size large"]);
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
  assert.ok(printed.includes(`It runs, with ${off.length} of iOS's own jobs switched off`));
  assert.deepEqual(fs.readdirSync(switches), [], "and nothing of it is left behind");
});

test("a simulator that starts with all of iOS is told, and its flows run all the same", async () => {
  const { good, printed } = await run({ ignores: true });
  assert.equal(good, true);
  assert.ok(printed.includes("It runs, with 0 of iOS's own jobs switched off: expect it to be slow (see OFF in run.cjs)"));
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
  assert.ok(printed.includes("2/3 flows passed"));
  assert.equal(fs.readFileSync(path.join(pictures, "home-failed.png"), "utf8"), "home when it failed in call 2");
  assert.ok(printed.includes("-----BEGIN PICTURE home-failed-----"));
});

test("a flow that fails without a reason names its step at least", async () => {
  const { results } = await run({ fails: [{ home: "" }, { home: "" }] });
  assert.equal(results[1], "FAIL  pretend > home (1m 5s, second try): step 3 tapOnElement: Maestro gave no reason");
});

test("a flow that fails tells its steps with their seconds, and what the app wrote into the phone's log", async () => {
  const { printed, inside } = await run({ fails: [{ home: "Element not found: Log in" }] });
  assert.match(inside.find((call) => call.includes(" log show ")), /^spawn UDID-1 log show .*--start @1798115761 /, "since the flow began");
  const from = printed.indexOf("::group::home, first try");
  assert.deepEqual(printed.slice(from, printed.indexOf("::endgroup::", from)), [
    "::group::home, first try",
    "    8.1 s  1 launchApp",
    "   17.4 s  2 runFlow parts/log-in.yaml FAILED",
    "   17.4 s  3 tapOnElement \"Log in\" FAILED",
    "2026-12-24 12:36:01.234 E  TopBuilderHome[7:8] [com.facebook.react.log:javascript] the app's own error",
  ]);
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
  assert.equal(always.results.length, 3);
  for (const line of always.results) assert.match(line, /^FAIL .*Maestro did not tell how it ended.*iOS driver not ready in time$/, "without the lines that tell where in its code it was");
  assert.ok(always.printed.includes("the driver's own error"));
  assert.ok(always.printed.includes("0/3 flows passed"));
});

test("a Maestro that says nothing any more is stopped, and the flows it had told of keep their results", async () => {
  const { good, results, given } = await run({ stops: [0] });
  assert.equal(good, true);
  assert.deepEqual(given, [["first.yaml", "home.yaml"], ["home.yaml"], ["request-large.yaml"]]);
  assert.deepEqual(results, ["PASS  pretend > first (12s)", "PASS  pretend > home (12s, second try)", "PASS  pretend > request-large (12s)"]);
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
  const { good, results, given, printed, simctl } = await run({ talks: [0] }, { limits: { all: 2500 } });
  assert.equal(good, false);
  assert.deepEqual(given, [["first.yaml", "home.yaml"]], "no time for a second try");
  assert.deepEqual(results, [
    "PASS  pretend > first (12s)",
    "FAIL  pretend > home: Maestro did not tell how it ended: the time for all flows is up",
    "FAIL  pretend > request-large: the time for all flows is up",
  ]);
  assert.ok(printed.includes("1/3 flows passed"));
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

test("a result that Maestro tells twice counts once", async () => {
  const fails = [{ home: "Element not found: Log in" }, { home: "Element not found: Log in" }];
  const { good, printed } = await run({ fails, twice: [0, 1, 2] });
  assert.equal(good, false);
  assert.ok(printed.includes("2/3 flows passed"));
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
  assert.ok(printed.includes("0/0 flows passed"));
});

test("nothing of a private flow is kept or told: no picture, and a step instead of a reason", async () => {
  write({ "private-reviews": ["reviews"], home: ["home"] });
  const why = "Element not found: Review Test Contractor Co.";
  const { good, results, printed } = await run({ fails: [{ "private-reviews": why }, { "private-reviews": why }] });
  assert.equal(good, false);
  assert.deepEqual(results, ["PASS  pretend > home (12s)", "FAIL  pretend > private-reviews (1m 5s, second try): step 3 tapOnElement (why is not told, as this log is public)"]);
  assert.deepEqual(fs.readdirSync(pictures), ["home.png"]);
  assert.doesNotMatch(printed.join("\n"), /Contractor/);
  assert.equal(printed.filter((line) => line.includes("BEGIN PICTURE")).length, 1);
});

test("nothing of a private flow is told as the last words of a Maestro that broke off", async () => {
  write({ "private-reviews": [], search: [] });
  const why = "Element not found: Review\nTest Contractor Co.";
  const { results, printed } = await run({ fails: [{ "private-reviews": why }, { "private-reviews": why }], breaks: [0, 1] });
  assert.equal(results.at(-1), "FAIL  pretend > search (second try): Maestro did not tell how it ended (its last words are not told, as this log is public)");
  assert.doesNotMatch(printed.join("\n"), /Contractor/);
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

test("a picture the log does not hold whole is told, and the others are there", () => {
  const whole = Buffer.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]).toString("base64");
  const { code, said, files } = unpack(asLog(["-----BEGIN PICTURE cut-----", whole.slice(0, 4), "-----BEGIN PICTURE whole-----", whole, "-----END PICTURE-----", "-----BEGIN PICTURE last-----", whole]));
  assert.equal(code, 1);
  assert.match(said, /cut/);
  assert.match(said, /last/);
  assert.deepEqual(files, ["here/whole.jpg"]);
});

test("a log cannot put a file anywhere else", () => {
  const whole = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const { files } = unpack(asLog(["-----BEGIN PICTURE ../outside-----", whole, "-----END PICTURE-----", "-----BEGIN PICTURE home-----", whole, "-----END PICTURE-----"]));
  assert.deepEqual(files, ["here/home.jpg"]);
});

// ---------------------------------------------------------------- the flows

// Anybody can read the repository's job logs and see its pictures.
test("the flows keep contractors and reviews out of the pictures, and each picture has a name of its own", () => {
  const names = flowsIn(FLOWS);
  assert.equal(names[0], "first");
  assert.ok(names.includes("open"));
  const seen = {};
  for (const flow of names) {
    const text = fs.readFileSync(path.join(FLOWS, `${flow}.yaml`), "utf8");
    const taken = [...text.matchAll(/^\s*-?\s*(?:takeScreenshot|path): *"?([^"\s#]+)/gm)].map(([, name]) => name);
    const signedIn = [...text.matchAll(/\bWHO: *"?(\w+)/g)].map(([, who]) => who);
    for (const who of signedIn) assert.ok(people[who], `${flow}: there is no "${who}" in app-check/data.cjs`);
    if (flow.startsWith("private-")) assert.deepEqual(taken, [], `${flow} is private and takes a picture`);
    else assert.deepEqual(signedIn.filter((who) => who !== "planning"), [], `${flow} is not private, and only the homeowner without jobs sees neither contractor nor review`);
    for (const name of taken) {
      assert.match(name, /^[\w-]+$/, `${flow}: a picture's name is a file's and stands in the log`);
      assert.equal(seen[name], undefined, `${flow} and ${seen[name]} both take "${name}"`);
      seen[name] = flow;
    }
    assert.doesNotMatch(text, /^name:/m, `${flow}: Maestro would tell its result under another name`);
  }
});
