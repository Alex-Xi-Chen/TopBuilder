// End-to-end check of the app in a browser, against the Firestore and Auth
// emulators with the repository's rules. It drives the web build made with the
// emulator switch (see src/test-build.js) in Chromium, at a phone's size
// (390×844). Run it from the repository root:
//
//   cd mobile-app && npm run export:test && cd ..
//   npm --prefix test/rules run check:app
//
// The second command starts the emulators (project demo-topbuilder) and runs
// this file. With CHECK=reviews before it only that group of steps runs; more
// names are separated by commas, and a name given twice runs two copies.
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
// fails the step, and so does an error on the page (the first step answers for
// the app's start too).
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
const { appTab, camera, connect } = require("./page.cjs");

const ROOT = path.join(__dirname, "..", "..", "dist-test");
const SHOTS = path.join(__dirname, "..", "shots");
const TOOLS = ["run", "page", "data", "assistant-stand-in"];
// How many groups run at a time, and how long a step may take, in ms: many
// times what the longest one needs. A phone gets CLOSE_LIMIT for a last
// picture, and again to close.
const AT_ONCE = 3;
const STEP_LIMIT = 120000;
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
    // What went wrong on the page meanwhile, which may be why the step failed.
    if (phone) errors.push(...phone.problems.splice(0));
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
//   shot       takes a screenshot: shot("name")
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
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => problems.push(`An error on the page: ${error.message}`));
  page.on("dialog", (question) => question.accept()); // "Log out?"
  const shot = camera(page, path.join(SHOTS, mark));
  try {
    await page.goto(address);
    await appTab(page, copy.nav.account).waitFor({ timeout: 30000 });
  } catch (error) {
    // Why is more likely in what went wrong on the page than in the error here.
    await shot("did-not-open").catch(() => {});
    throw new Error(["The app did not open.", ...problems, error].map((reason) => reason.message || reason).join("\n"));
  }
  const close = () => Promise.all([context.close(), assistant.close()]);
  return { page, net, people, uid, jobs, own, assistant, shot, problems, close };
}

// --------------------------------------------------------------- the run

async function main() {
  const groups = chosen(process.env.CHECK);
  if (process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE || process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH) {
    throw new Error(`Run this under the emulators (${FIRESTORE} and ${AUTH}): npm --prefix test/rules run check:app`);
  }
  // A build without the emulator switch would use the real project.
  const bundles = path.join(ROOT, "_expo", "static", "js", "web");
  const built = fs.existsSync(bundles) && fs.readdirSync(bundles).some((name) => fs.readFileSync(path.join(bundles, name), "utf8").includes('"127.0.0.1"'));
  if (!built) throw new Error(`No test build in ${ROOT}: run \`npm run export:test\` in mobile-app first.`);
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });

  // Counted from what is to run, not from what happened to.
  let checks = groups.reduce((sum, { steps }) => sum + steps.length, 0);
  let passed = 0;
  const report = (mark, name, errors) => {
    if (!errors.length) passed += 1;
    const details = errors.map((error) => `\n      ${String(error?.stack || error).split("\n").slice(0, 8).join("\n      ")}`);
    console.log(`${errors.length ? "FAIL" : "PASS"}  ${mark} > ${name}${details.join("")}`);
  };
  // An error that reaches no step, such as that of a promise nobody waits for,
  // is one more check that failed, and stops nobody.
  const stray = (error) => {
    checks += 1;
    report("run", "an error that no step waited for", [error]);
  };
  process.on("unhandledRejection", stray);
  process.on("uncaughtException", stray);

  await clearEmulators();
  const server = await serve();
  const browser = await require("playwright").chromium.launch();
  await runGroups(groups, { report, open: (group) => openPhone(browser, `http://127.0.0.1:${server.address().port}/`, group) });
  await within(CLOSE_LIMIT, browser.close()).catch(() => {});
  console.log(`\n${passed}/${checks} checks passed`);
  return passed === checks;
}

module.exports = { chosen, runGroups };

if (require.main === module) {
  main().then(
    (ok) => process.exit(ok ? 0 : 1),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
