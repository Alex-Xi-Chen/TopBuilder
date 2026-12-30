// End-to-end check of the app in a browser, against the Firestore and Auth
// emulators with the repository's rules. It drives the web build made with the
// emulator switch (see src/test-build.js) in Chromium, at a phone's size
// (390×844). Run it from the repository root:
//
//   cd mobile-app && npm run export:test && cd ..
//   npm --prefix test/rules run check:app
//
// The second command starts the emulators (project demo-topbuilder) and runs
// this file, which stops at a build older than the app's files. With
// CHECK=reviews before it only that group of steps runs; more names are
// separated by commas, and a name given twice runs two copies.
//
// The steps are in groups: every file beside this one is a group, but for the
// tools (page.cjs, data.cjs and assistant-stand-in.cjs). It exports
//
//   people  who it needs, by their names in data.cjs: an account is made for each
//   jobs    the finished jobs and reviews it needs, if any (see jobPlan there)
//   steps   [name, async (phone) => …], which run in order, each from where the
//           one before left the app
//
// Each group has a phone (a browser context) with the app open and nobody
// signed in, and gets it as { page, net, people, uid, jobs, own, assistant,
// shot }: see openPhone. Groups share nothing: people, jobs, connection and the
// stand-in for the assistant service are a group's own, and so are a copy's.
// The emulators are emptied once, before the first group.
//
// Nothing reaches the real project, the website or the assistant service: the
// page may reach only 127.0.0.1. A request for anywhere else is stopped and
// fails the step (all but one that is Firestore's own, see NETWORK_TEST in
// page.cjs), and so does an error on the page, up to a MOMENT after the step
// (the first one answers for the app's start too), and a page that crashes or no
// longer answers. Before the first group the check tries whether it still
// notices all but the last of these, and stops if it does not.
//
// Each step prints PASS or FAIL. A step that fails stops nobody; one that never
// ends breaks its group off, and the steps left count as failed. At the end the
// check prints "N/N checks passed", and exits with 1 if anything failed.
// Screenshots go to test/shots/ (not committed), under the group's name: look
// at them for cut-off text, overlaps and wrong states.
//
// It needs Playwright with Chromium, as scripts/app-store-screenshots.mjs does.
"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { copy } = require("../../src/web/content.js");
const { startStandIn } = require("./assistant-stand-in.cjs");
const { AUTH, clearEmulators, createPerson, FIRESTORE, people: everyone, seed } = require("./data.cjs");
const { appTab, camera, connect, showProps } = require("./page.cjs");

const APP = path.join(__dirname, "..", "..");
const ROOT = path.join(APP, "dist-test");
const SHOTS = path.join(APP, "test", "shots");
const TOOLS = ["run", "page", "data", "assistant-stand-in"];
// How many groups run at a time, and how long a step may take, in ms: many
// times what the longest one needs. What it set off has a MOMENT more to go
// wrong. A phone gets CLOSE_LIMIT to let that pass, again for a last picture,
// and again to close.
const AT_ONCE = 3;
const STEP_LIMIT = 120000;
const MOMENT = 100;
const CLOSE_LIMIT = 20000;

// ------------------------------------------------------------ the groups

// The groups that `wanted` (CHECK) names, or all of them, each with its `mark`:
// its name, and a number from the second copy on.
function chosen(wanted = "") {
  const known = fs
    .readdirSync(__dirname)
    .filter((file) => file.endsWith(".cjs"))
    .map((file) => file.slice(0, -4))
    .filter((name) => !TOOLS.includes(name));
  const names = wanted.trim() ? wanted.split(",").map((name) => name.trim()) : known;
  const copies = {};
  return names.map((name) => {
    if (!known.includes(name)) throw new Error(`CHECK: there is no group "${name}". The groups are ${known.join(", ")}.`);
    const group = require(`./${name}.cjs`);
    if (!group.steps?.length) throw new Error(`${name}.cjs has no steps. If it is a tool, name it in TOOLS.`);
    copies[name] = (copies[name] || 0) + 1;
    return { ...group, mark: copies[name] === 1 ? name : `${name}-${copies[name]}` };
  });
}

// `work`, or an error if it has not ended within `ms`.
async function within(ms, work) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`It did not end within ${ms / 1000} s.`), { endless: true })), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

// One group's steps on a phone of its own. Reports each of them once, also
// those that cannot run any more.
async function runGroup({ mark, steps, ...needs }, { open, report, limit }) {
  const closing = (work) => within(Math.min(limit, CLOSE_LIMIT), work).catch(() => {});
  let phone = null;
  let brokenOff = false;
  for (const [name, step] of steps) {
    if (brokenOff) {
      report(mark, name, ["Not run: its group had broken off."]);
      continue;
    }
    const errors = [];
    try {
      phone ||= await within(limit, open({ mark, ...needs }));
      await within(limit, step(phone));
    } catch (error) {
      errors.push(error);
      // Without a phone, or with a step still running on it, there is no going on.
      brokenOff = !phone || Boolean(error?.endless);
    }
    // What went wrong on the page meanwhile, which may be why the step failed,
    // or in the moment after it. After the last step nobody else would tell,
    // also not that the page has frozen.
    if (phone) {
      const end = await within(Math.min(limit, CLOSE_LIMIT), phone.settle()).catch((error) => error);
      if (end?.endless) errors.push("The page no longer answers.");
      errors.push(...phone.problems.splice(0));
    }
    report(mark, name, errors);
    if (phone && errors.length) await closing(phone.shot(`failed-${name.replace(/\W+/g, "-")}`));
    if (phone && brokenOff) await closing(phone.close());
  }
  if (phone && !brokenOff) await closing(phone.close());
}

// Runs the groups, AT_ONCE at a time and the longest first, so that no long
// one is left for the end. `open(group)` resolves to a group's phone, and
// `report(mark, name, errors)` is told how each step ended.
async function runGroups(groups, { open, report, limit = STEP_LIMIT }) {
  const waiting = [...groups].sort((a, b) => b.steps.length - a.steps.length);
  const work = async () => {
    while (waiting.length) await runGroup(waiting.shift(), { open, report, limit });
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

// The count of a run: how many checks there are comes from what is to run, not
// from what happened to. `report` is told how each step ended, and prints it.
// An error that reaches no step, such as that of a promise nobody waits for, is
// for `stray`: one more check that failed. `verdict` prints the result, and is
// true only if there were checks and every one of them passed.
function tally(groups, print = console.log) {
  let checks = groups.reduce((sum, { steps }) => sum + steps.length, 0);
  let passed = 0;
  function report(mark, name, errors) {
    if (!errors.length) passed += 1;
    const details = errors.map((error) => `\n      ${String(error?.stack || error).split("\n").slice(0, 8).join("\n      ")}`);
    print(`${errors.length ? "FAIL" : "PASS"}  ${mark} > ${name}${details.join("")}`);
  }
  function stray(error) {
    checks += 1;
    report("run", "an error that no step waited for", [error]);
  }
  function verdict() {
    print(`\n${passed}/${checks} checks passed`);
    return checks > 0 && passed === checks;
  }
  return { report, stray, verdict };
}

// Ends the process once `run` has ended: with 0 only if its verdict is true.
const finish = (run) =>
  run.then(
    (good) => process.exit(good ? 0 : 1),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );

// ------------------------------------------------------------ the alarms

// What must fail the step it happens in, though the step itself passes: each a
// step, with the error it must get. A check that no longer notices one of these
// still prints "N/N checks passed", so main() tries them before anything else.
// The other host is a name of this machine: nothing leaves it, even if nothing
// stops the request.
const alarms = [
  [
    "an error on the page",
    ({ page }) => page.evaluate(() => void setTimeout(() => { throw new Error("made up"); }, 30)),
    "An error on the page: made up",
  ],
  [
    "a request for another host",
    async ({ page }) => {
      const answered = await page.evaluate(() => fetch(location.origin.replace("127.0.0.1", "elsewhere.localhost"), { mode: "no-cors" }).then(() => true, () => false));
      if (answered) throw new Error("A request for another host was let through.");
    },
    "A request for another host, stopped: GET http://elsewhere.localhost",
  ],
  [
    "a WebSocket to another host",
    ({ page }) => page.evaluate(() => new Promise((resolve) => (new WebSocket(location.origin.replace("http://127.0.0.1", "ws://elsewhere.localhost")).onclose = () => resolve()))),
    "A request for another host, stopped: WebSocket ws://elsewhere.localhost",
  ],
  // The last one, as nothing works on that page afterwards.
  ["a page that crashes", ({ page }) => page.goto("chrome://crash").catch(() => {}), "The page crashed."],
];

// Tries them on a phone like any other. Fails if one is not noticed, or if the
// app does not open.
async function tryAlarms(open) {
  const report = (mark, name, errors) => {
    const broken = errors.find((error) => error instanceof Error);
    if (broken) throw broken;
    const [, , expected] = alarms.find(([alarm]) => alarm === name);
    if (errors.some((error) => error.startsWith(expected))) return;
    throw new Error(`The check no longer notices ${name}, so its result would say nothing. It should have told "${expected}", and told ${errors.join("; ") || "nothing"}.`);
  };
  // No pictures of what fails on purpose.
  const opened = async (group) => ({ ...(await open(group)), shot: async () => {} });
  await runGroups([{ mark: "alarms", steps: alarms }], { open: opened, report });
}

// ------------------------------------------------------------- the phone

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".webp": "image/webp", ".ico": "image/x-icon" };

// The build, as a web server gives it: any path the files do not have is the app.
function serve() {
  const server = http.createServer((request, response) => {
    let file = path.join(ROOT, "index.html");
    try {
      const wanted = path.join(ROOT, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
      if (wanted.startsWith(ROOT + path.sep) && fs.statSync(wanted).isFile()) file = wanted;
    } catch {
      // Not a file of the build.
    }
    response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// The first file the app is built from that is newer than `bundle`, if any.
function newerThan(bundle, app = APP) {
  const built = fs.statSync(bundle).mtimeMs;
  const inside = (folder) => fs.readdirSync(path.join(app, folder), { recursive: true }).map((file) => path.join(folder, file));
  return ["App.js", "app.json", "index.js", ...inside("src"), ...inside("assets")].find((file) => {
    const now = fs.statSync(path.join(app, file));
    return now.isFile() && now.mtimeMs > built;
  });
}

// Makes a group's people and jobs, opens the app at `address` on a phone of its
// own, and resolves to what its steps get:
//
//   page       Playwright's page
//   net        what a step can do to its connection (see connect in page.cjs)
//   people     the people it asked for, by name, with addresses of their own
//   uid        their accounts' ids, by name
//   jobs       its jobs, by id
//   own        the id a job or review of data.cjs has in this group: own("job-write")
//   assistant  its stand-in for the assistant service (see assistant-stand-in.cjs)
//   shot       takes a screenshot: shot("name"). It also asks the page for what a phone
//              would show or read out wrong, which fails the step (see camera in page.cjs)
//
// The runner also gets `problems`, what went wrong on the page, `settle`, which
// gives the page the moment after a step, and `close`.
async function openPhone(browser, address, { mark, people: names = [], jobs: plan = {} }) {
  const own = (id) => `${mark}-${id}`;
  const people = {};
  const uid = {};
  for (const name of names) {
    people[name] = { ...everyone[name], email: own(everyone[name].email) };
    uid[name] = await createPerson(people[name]);
  }
  const jobs = await seed(uid, Object.fromEntries(Object.entries(plan).map(([id, job]) => [own(id), job])));

  const assistant = await startStandIn();
  const problems = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: "America/Toronto" });
  const net = await connect(context, { assistant, problems });
  await context.addInitScript(showProps);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => problems.push(`An error on the page: ${error.message}`));
  page.on("crash", () => problems.push("The page crashed."));
  const shot = camera(page, path.join(SHOTS, mark), problems);
  const settle = () => page.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), MOMENT);
  const close = () => Promise.all([context.close(), assistant.close()]);
  try {
    await page.goto(address);
    await appTab(page, copy.nav.account).waitFor({ timeout: 30000 });
  } catch (error) {
    // Why is more likely in what went wrong on the page than in the error here.
    await shot("failed-to-open").catch(() => {});
    await within(CLOSE_LIMIT, close()).catch(() => {});
    throw new Error(["The app did not open.", ...problems, error].map((reason) => reason.message || reason).join("\n"));
  }
  return { page, net, people, uid, jobs, own, assistant, shot, problems, settle, close };
}

// --------------------------------------------------------------- the run

async function main() {
  const groups = chosen(process.env.CHECK);
  if (process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE || process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH) {
    throw new Error(`Run this under the emulators (${FIRESTORE} and ${AUTH}): npm --prefix test/rules run check:app`);
  }
  // A build without the emulator switch would use the real project.
  const bundles = path.join(ROOT, "_expo", "static", "js", "web");
  const built = fs.existsSync(bundles) ? fs.readdirSync(bundles).map((name) => path.join(bundles, name)) : [];
  const bundle = built.find((file) => fs.readFileSync(file, "utf8").includes('"127.0.0.1"'));
  if (!bundle) throw new Error(`No test build in ${ROOT}: run \`npm run export:test\` in mobile-app first.`);
  const changed = newerThan(bundle);
  if (changed) throw new Error(`The build in ${ROOT} is older than ${changed}: run \`npm run export:test\` in mobile-app again.`);
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });

  const { report, stray, verdict } = tally(groups);
  // Also for the promises that nobody waits for: Node brings their errors here.
  process.on("uncaughtException", stray);

  await clearEmulators();
  const server = await serve();
  // A second net under the one in page.cjs: whatever is not on this machine is
  // asked of a proxy that is not there. (A rule for names would not do: where
  // the environment names a proxy, that proxy looks them up.)
  const browser = await require("playwright").chromium.launch({ proxy: { server: "http://127.0.0.1:1", bypass: "127.0.0.1" } });
  const open = (group) => openPhone(browser, `http://127.0.0.1:${server.address().port}/`, group);
  await tryAlarms(open);
  await runGroups(groups, { open, report });
  await within(CLOSE_LIMIT, browser.close()).catch(() => {});
  return verdict();
}

module.exports = { chosen, finish, newerThan, runGroups, tally, tryAlarms };

if (require.main === module) finish(main());
