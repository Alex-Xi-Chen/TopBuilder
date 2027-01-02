// Walks through the app on an iPhone or iPad simulator with Maestro, against
// the Firestore and Auth emulators and the stand-in for the assistant service.
// .github/workflows/app-simulators.yml runs it on GitHub's Macs after a push
// that touches the app, once for each kind of simulator:
//
//   run.cjs --name small-18 --os 18.6 --device "iPhone SE (3rd generation)"
//
// The flows are the files directly in flows/. To add one, add a file there,
// named with letters, digits, _ and - and ending in .yaml: it runs by itself.
// Anything else there ends the run at once, as it would never run. All run on
// one phone, by name, so each begins with starting the app anew, and waits for
// its first page:
//
//   appId: com.topbuilderhome.app
//   ---
//   - runFlow: parts/start.yaml     # nothing stored, nobody signed in
//
// Maestro finds a thing by its whole name, the one VoiceOver has: every word that
// can be read in it, or its accessibilityLabel. "Kitchen remodel.*" finds a row that
// goes on after these words, "Kitchen remodel" does not. An icon is not in a name.
// Of several things with one name it takes the first that iOS tells it of, and that can
// be the page's button behind a question with the same one. `below` and `rightOf` leave
// out what is elsewhere, but do not look for the nearest.
//
// To log in as one of `people` in ../app-check/data.cjs (their jobs and
// requests are there too):
//
//   - runFlow:
//       file: parts/log-in.yaml
//       env:
//         WHO: planning
//
// To type into a field, which must be empty, without a letter getting lost.
// FIELD is its name for VoiceOver or its hint. The page may not hold the text
// yet, neither as a text nor as such a name or hint: the part would take it for
// typed.
//
//   - runFlow:
//       file: parts/type.yaml
//       env:
//         FIELD: Search guides
//         TEXT: permit
//
// To pull a page down so that it loads again. The flow fails if a short message then
// says that it could not. FAILED is what that message begins with on this page.
//
//   - runFlow:
//       file: parts/pull.yaml
//       env:
//         FAILED: "Not refreshed.*"
//
// To take a picture, under a name that no other flow uses. It is a file's name
// too, and stands in the log: letters, digits, _ and -.
//
//   - takeScreenshot: home
//
// For large text, end the file's name in -large: the flow then runs at the text
// size accessibility-large.
//
// For steps that only some simulators take, OS is the version of iOS and DEVICE the kind
// of phone in Apple's words, such as "iPhone 17" or "iPad Air 11-inch (M4)":
//
//   - runFlow:
//       when:
//         true: ${OS >= 26 && !DEVICE.startsWith("iPad")}
//       commands:
//         - swipe: ...
//
// The log and the pictures are public. A flow that shows a contractor or a
// review, or logs in as anyone but `planning`, gets a name that starts with
// private-: it takes no picture, what Maestro saves of it is deleted, and the
// log names the step it failed on but not why. test/simulator.test.mjs holds
// the flows to that, and to how they begin.
//
// After the flows a finger is drawn in from the left edge of the screen, which
// goes one page back. Maestro's finger jumps, and iOS does not take it for one
// that comes from there. So this is a test for Xcode itself, in swipe/, and
// counts as one more flow, `swipe-from-edge`. What has to be measured on a phone,
// because a browser lays it out by other rules, is measured there too.
//
// flows/parts/ is for what several flows share; nothing there runs by itself.
// first.yaml runs before all others. A mistake in how one flow is written stops
// all of them: `maestro check-syntax <file>` finds it on any computer with Java
// (the workflow says where it gets Maestro from, and which version). The
// simulator runs without much of what iOS does for itself (OFF, below), and all
// flows together have a limit of time (LIMITS).
//
// Each flow gets one line, PASS or FAIL, once Maestro has ended. One that fails
// is tried once more, after the simulator has been restarted, and its line says
// so. At the end the run prints "N/N flows passed", and exits with 1 if one
// failed or if something the flows need did not start. A second try finds what
// the first has stored: a flow must bear that. Folded away in the log are each
// flow's steps with their seconds, and after a failure what the app wrote into
// the phone's log. The pictures go to test/shots/<name>/, with one of the screen
// each flow failed on, even if its second try passed, and into the log, where
// pictures.mjs finds them.
"use strict";

const { spawn } = require("node:child_process");
const dns = require("node:dns/promises");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { setTimeout: wait } = require("node:timers/promises");
const { parseArgs } = require("node:util");
const { startStandIn } = require("../app-check/assistant-stand-in.cjs");
const { AUTH, clearEmulators, createPerson, FIRESTORE, jobPlan, PASSWORD, people, requestPlan, seed, seedRequests } = require("../app-check/data.cjs");

const FLOWS = path.join(__dirname, "flows");
// The one test that Xcode does and not Maestro, by the name it has beside the flows.
const SWIPE = "swipe-from-edge";
const SWIPE_FOLDER = path.join(__dirname, "swipe");
const SHOTS = path.join(__dirname, "..", "shots");
// Where the workflow puts the app it has built.
const APP = path.join(__dirname, "..", "..", "build", "TopBuilderHome.app");
const APP_ID = "com.topbuilderhome.app";
// Where a test build asks for the assistant (src/assistant-service.js).
const ASSISTANT_PORT = 8790;
// The real services. A test build asks them for nothing but the website's clock
// (siteTime in src/reviews-store.js), and can do without it. In case one is ever
// built without the switch, the workflow leads these names to this machine, and
// the run does not start before they do.
const REAL = ["firestore.googleapis.com", "identitytoolkit.googleapis.com", "securetoken.googleapis.com", "assistant.topbuilderhome.com", "topbuilderhome.com"];

// What iOS does for itself, as launchd calls it, after "com.apple.": widgets and
// wallpapers, Siri, search, iCloud and the stores, mail and contacts, Safari's
// lists, Screen Time, Health and Home, photos, news and maps, calls and other
// devices, statistics, Wallet and downloads. A new simulator does all of it at
// once, with up to 290 processes. On GitHub's Macs (3 cores, 7 GB) letters that
// were typed got lost over it, the app gave up on Firestore and one Mac died.
// Without it there are about 100, and the flows take a third of the time. These
// ran on iOS 26.5; a name that a system does not know does no harm.
//
// A flow that needs one of them gets it back when its name is taken out here.
// Try a new name on all four simulators. These stay, though it does not show
// why: sharingd for the share sheet, gamed for the start of Maestro's driver,
// assistantd for the keyboard's dictation, and the helpers for a Watch, such as
// nanoregistryd: without them an iPhone, but not an iPad, never finishes starting.
const OFF = `
  PosterBoard chronod liveactivitiesd linkd
  assistant_cdmd siriactionsd siriinferenced siriknowledged sirittsd corespeechd voicebankingd
  intelligenceplatformd intelligencetasksd generativeexperiencesd textunderstandingd modelcatalogd modelmanagerd mlhostd
  suggestd parsecd parsec-fbf searchd spotlightknowledged.updater
  appleaccountd akd amsaccountsd amsengagementd amsondevicestoraged cloudd bird syncdefaultsd cdpd communicationtrustd
  appstored apsd itunescloudd itunesstored storekitd videosubscriptionsd assetsubscriptiond
  icloudmailagent email.maild dataaccess.dataaccessd calaccessd remindd contactsd contacts.postersyncd peopled
  SafariBookmarksSyncAgent Safari.passwordbreachd WebBookmarks.webbookmarksd swcd
  familycircled FamilyControlsAgent askpermissiond ScreenTimeAgent UsageTrackingAgent remotemanagementd managedassetsd
  healthd healthappd homed homeeventsd fitcore fitnesscoachingd fitnessintelligenced activityawardsd activitysharingd
  photoanalysisd mediaanalysisd medialibraryd assetsd
  newsd weatherd navd Maps.mapssyncd MapKit.SnapshotService jetpackassetd GameController.gamecontrollerd
  identityservicesd ids_simd telephonyutilities.callservicesd
  rapportd carkitd wcd tvremoted avatarsd sociallayerd findmy.findmylocated deviceaccessd replicatord StatusKitAgent
  ap.adprivacyd ap.promotedcontentd diagnosticextensionsd geoanalyticsd triald followupd purplebuddy.budd
  passd financed coreidvd businessservicesd ind countryd mobileassetd accessibility.axassetsd ClipServices.clipserviced
`.trim().split(/\s+/);
// A simulator's launchd reads which of its jobs are switched off as it starts,
// from a folder in here that bears the simulator's id. Apple describes that
// nowhere, so the run says how many are off. (simctl's own option for it,
// --disabledJob, does nothing.)
const SWITCHES = "/var/tmp";

// How long things may take, in ms: many times what they need. `quiet` is for
// Maestro, which prints a line when its driver runs, after about two minutes,
// and one when a flow has ended: without any for this long, it hangs. `open` is
// how long the app must stay open to have started. `xcode` is for the tests in
// swipe/, which take up to nine minutes with being built. `all` is for all
// of it, with about a minute for a flow. It is less than the workflow gives the
// job, so that the run still tells how each flow ended and shuts the simulator
// down: with one running, a Mac may never hand over the job's log.
const MINUTE = 60000;
const LIMITS = { call: 5 * MINUTE, boot: 8 * MINUTE, open: 10000, quiet: 8 * MINUTE, xcode: 35 * MINUTE, all: 65 * MINUTE };
const NO_TIME = "the time for all flows is up";

// Something the flows need is not there: the run ends, and says so in one line.
class NotStarted extends Error {}

// ------------------------------------------------------------ the programs

// Runs a program. Resolves to its exit code and the lines it printed: `output`,
// and `all` with its errors among them. It is stopped if it takes longer than
// `limit` ms, or with `heard`, which gets each line of the output as it comes,
// if it prints none for that long, and in any case at the time `end`. What it
// said last is then told, but not to somebody who has heard it. All that it said
// is then in `all` of the error.
function run(program, args, { limit, end = Infinity, heard, env = process.env }) {
  return new Promise((resolve, reject) => {
    // At the head of a group, so that what it has started can be stopped with it.
    const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], env, detached: true });
    const output = [];
    const all = [];
    const stop = () => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // It has ended, and all that is in its group. One that is not holds its output open.
      }
      const why = Date.now() >= end ? NO_TIME : heard ? `it said nothing more for ${limit / 1000} s` : `it took longer than ${limit / 1000} s: ${lastOf(all)}`;
      reject(Object.assign(new Error(why), { all }));
    };
    const setAlarm = () => setTimeout(stop, Math.min(limit, end - Date.now()));
    let alarm = setAlarm();
    createInterface({ input: child.stdout }).on("line", (line) => {
      output.push(line);
      all.push(line);
      if (!heard) return;
      clearTimeout(alarm);
      alarm = setAlarm();
      heard(line);
    });
    createInterface({ input: child.stderr }).on("line", (line) => all.push(line));
    child.on("error", (error) => {
      clearTimeout(alarm);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(alarm);
      resolve({ code, output, all });
    });
  });
}

// The last things a program said, as one line. Not the lines with which Java
// tells where in its code it was.
const lastOf = (lines) => {
  const said = lines.map((line) => line.trim()).filter((line) => line && !/^(at |\.\.\. \d+ more)/.test(line));
  return said.slice(-3).join(" / ").slice(0, 400) || "it said nothing";
};

// ----------------------------------------------------------- the simulator

// The ids by which simctl knows a system and a type of device.
function idsOf(runtimes, system, device) {
  const systems = runtimes.filter(({ name, isAvailable }) => isAvailable && name.startsWith("iOS "));
  const fitting = systems.filter(({ version }) => version === system || version.startsWith(`${system}.`));
  if (!fitting.length) throw new NotStarted(`This Mac has no iOS ${system}. It has: ${systems.map(({ name }) => name).join(", ") || "none"}.`);
  for (const { identifier, supportedDeviceTypes } of fitting) {
    const type = supportedDeviceTypes.find(({ name }) => name === device);
    if (type) return { runtime: identifier, type: type.identifier };
  }
  const devices = fitting.flatMap(({ supportedDeviceTypes }) => supportedDeviceTypes.map(({ name }) => name));
  throw new NotStarted(`This Mac has no ${device} with iOS ${system}. It has: ${devices.join(", ") || "none"}.`);
}

// Makes a simulator, starts it, and installs and opens the app. Resolves to
//
//   udid               its id
//   is()               its device and its system, as simctl names them
//   off()              how many of iOS's own jobs it runs without
//   textSize(size)     sets the size of the text, in simctl's words
//   restart()          shuts it down and starts it again, with all that is on it
//   reinstall()        puts the app on it anew, without what it has stored
//   log(since, until)  the errors of the app and of its connections, by line
//   close()            shuts it down and deletes it
async function openPhone({ name, system, device, app, switches, limits }) {
  let udid = "";
  let own; // the folder in which launchd finds what is switched off
  const simctl = async (args, limit = limits.call) => {
    const { code, output, all } = await run("xcrun", ["simctl", ...args], { limit });
    if (code !== 0) throw new Error(lastOf(all));
    return output.join("\n");
  };
  // Every time, as not every system keeps the list when it is shut down.
  const switchOff = () => {
    fs.mkdirSync(own, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      path.join(own, "disabled.plist"),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${OFF.map((job) => `\t<key>com.apple.${job}</key><true/>\n`).join("")}</dict>
</plist>
`,
    );
  };
  const start = async () => {
    switchOff();
    await simctl(["boot", udid]);
    await simctl(["bootstatus", udid], limits.boot); // ends when it can be used
  };
  const shutDown = () => simctl(["shutdown", udid]).catch(() => {}); // it may be down already
  const close = async () => {
    if (!udid) return;
    await shutDown();
    await simctl(["delete", udid]).catch(() => {});
    fs.rmSync(own, { recursive: true, force: true });
  };
  // One that crashes as it opens would cost every flow the time it waits.
  const open = async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
    const errors = path.join(work, "errors.txt");
    try {
      const told = await simctl(["launch", `--stderr=${errors}`, udid, APP_ID]);
      const pid = Number(told.split(": ")[1]); // a process of this Mac
      if (!(pid > 0)) throw new Error(`simctl told no process of it, but "${told.trim()}"`);
      await wait(limits.open);
      try {
        process.kill(pid, 0); // sends nothing, and fails if there is no such process
      } catch {
        const said = fs.existsSync(errors) ? fs.readFileSync(errors, "utf8").split("\n") : [];
        throw new Error(`it closed within ${limits.open / 1000} s: ${said.find((line) => line.includes("Terminating app")) || lastOf(said)}`);
      }
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  };
  const needed = (what, work) =>
    work.catch(async (error) => {
      await close();
      throw new NotStarted(`${what}: ${error.message}.`);
    });

  const { runtimes } = JSON.parse(await needed("The Mac did not tell its simulators", simctl(["list", "runtimes", "--json"])));
  const { runtime, type } = idsOf(runtimes, system, device);
  udid = (await needed("The simulator could not be made", simctl(["create", `TopBuilder ${name}`, type, runtime]))).trim();
  own = path.join(switches, `com.apple.CoreSimulator.SimDevice.${udid}`);
  await needed("The simulator did not start", start());
  await needed("The app could not be installed", simctl(["install", udid, app]));
  await needed("The app did not start", open());
  return {
    udid,
    // The ends of their ids, such as "iPhone-17, iOS-26-5".
    is: async () => {
      const { devices } = JSON.parse(await simctl(["list", "devices", "--json"]));
      for (const [system, all] of Object.entries(devices)) {
        const itself = all.find((device) => device.udid === udid);
        if (itself) return [itself.deviceTypeIdentifier, system].map((id) => id.split(".").at(-1)).join(", ");
      }
      throw new Error("it is not in its list");
    },
    // Each in a line of its own: "com.apple.chronod" => disabled, or => true.
    off: async () => (await simctl(["spawn", udid, "launchctl", "print-disabled", "system"])).match(/=> *(disabled|true)/g)?.length || 0,
    textSize: (size) => simctl(["ui", udid, "content_size", size]),
    restart: async () => {
      await shutDown();
      await start().catch((error) => {
        throw new Error(`the simulator did not start again: ${error.message}`);
      });
    },
    reinstall: async () => {
      await simctl(["uninstall", udid, APP_ID]);
      await simctl(["install", udid, app]);
    },
    // A release build of React Native writes nothing else into it. In whole
    // seconds, as `log` wants them, but none in which the flow before may still
    // have run: that can have been a private one, as can the one after it, whose
    // first second shows nothing yet.
    log: async (since, until) => {
      const errors = 'process == "TopBuilderHome" AND (subsystem == "com.facebook.react.log" OR (subsystem == "com.apple.CFNetwork" AND messageType == error))';
      const lines = await simctl(["spawn", udid, "log", "show", "--style", "compact", "--start", `@${Math.ceil(since / 1000)}`, "--end", `@${Math.ceil(until / 1000)}`, "--predicate", errors], MINUTE);
      return lines.split("\n").slice(1, 41); // the first names the columns
    },
    close,
  };
}

// --------------------------------------------------------------- the flows

// The names of the flows, in the order in which they run. What would never run,
// or has a name with which its result could not be read (ENDED), must not go
// unnoticed. (A Mac leaves a .DS_Store in every folder it has shown.)
function flowsIn(folder) {
  const files = fs.readdirSync(folder, { withFileTypes: true }).filter(({ name }) => name !== "parts" && name !== ".DS_Store");
  const other = files.filter((file) => !file.isFile() || !/^[\w-]+\.yaml$/.test(file.name)).map(({ name }) => name);
  if (other.length) throw new NotStarted(`No flows, but in flows/: ${other.sort().join(", ")}. A flow is a file <name>.yaml, its name of letters, digits, _ and -.`);
  const names = files.map(({ name }) => name.slice(0, -5));
  return names.sort((a, b) => (b === "first") - (a === "first") || (a < b ? -1 : 1));
}

const isLarge = (flow) => flow.endsWith("-large");
const isPrivate = (flow) => flow.startsWith("private-");

// The steps a flow has run, from Maestro's own list of them. None if there is no
// such list, or half of one, as when Maestro broke off. A step of a part is
// written with variables ("${FIELD}"); what they were stands beside it, unless
// the step was never run.
function stepsOf(folder) {
  try {
    return JSON.parse(fs.readFileSync(path.join(folder, "commands.json"), "utf8")).map(({ command: written, metadata }) => {
      const command = metadata.evaluatedCommand || written;
      const [[kind, { commands, sourceDescription } = {}] = ["unknown"]] = Object.entries(command); // such as "tapOnElement" or "assertConditionCommand"
      const [, text] = JSON.stringify(command).match(/"textRegex":("(?:[^"\\]|\\.)*")/) || [];
      const seconds = (metadata.duration || 0) / 1000; // a step that did not end has none
      return {
        name: `${metadata.sequenceNumber} ${kind.replace(/Command$/, "")}`,
        on: commands ? sourceDescription : text, // the file of a part, or the text a step is about, in quotes
        status: metadata.status,
        reason: metadata.error?.message,
        began: metadata.timestamp,
        seconds,
        ended: metadata.timestamp + seconds * 1000,
        picture: metadata.artifacts?.find((file) => file.path.endsWith(".png"))?.path,
      };
    });
  } catch {
    return [];
  }
}

// Copies the pictures a flow has taken. A slash in a name makes a folder of it.
// That is an error here, whatever a system does when it is told to copy one.
function keepPictures(from, to) {
  if (!fs.existsSync(from)) return;
  for (const file of fs.readdirSync(from, { withFileTypes: true })) {
    if (!file.isFile()) throw new Error(`${file.name} is a folder, and a picture's name has no slash`);
    fs.copyFileSync(path.join(from, file.name), path.join(to, file.name));
  }
}

// Why a flow has not passed, in one line. `ended` is what Maestro told of it, if
// anything, `step` the one it failed on, if known, and `last` how Maestro ended.
// What a private flow looked for can be a contractor's name, so of that flow
// only the step is told.
function whyNot(flow, ended, step, last) {
  if (!ended) return `Maestro did not tell how it ended${last}`;
  if (isPrivate(flow)) return `step ${step?.name || "unknown"} (why is not told, as this log is public)`;
  const reason = (ended.reason || step?.reason || "Maestro gave no reason").split("\n")[0];
  return step ? `step ${step.name}: ${reason}` : reason;
}

// How Maestro tells that a flow has ended: "[Failed] open (1m 5s) (reason)".
// The reason can go on in further lines.
const ENDED = /^\[(Passed|Failed)\] (\S+) \(([^)]*)\)(?: \((.*?)\)?)?$/;

// Gives flows to Maestro in one call, as starting its driver takes about two
// minutes. Resolves to how each has ended, by name: `good`, which only a flow is
// that Maestro told of as passed and whose pictures are there, `time`, and `why`
// it is not good. The pictures go to `pictures`, and `tell(what, lines)` hears
// more than fits a line.
async function callMaestro(flows, { folder, phone, system, device, pictures, limits, end, tell }) {
  // A folder inside one of ours, because Maestro tidies the one above its own.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
  const saved = path.join(work, "maestro");
  const ended = {};
  const heard = (line) => {
    const [, result, flow, time, reason] = line.match(ENDED) || [];
    if (flows.includes(flow)) ended[flow] ??= { good: result === "Passed", time, reason };
  };
  const args = [
    ...["test", "--no-ansi", "--udid", phone.udid, "--debug-output", saved, "--flatten-debug-output"],
    // Asked for a report, Maestro tells of a single flow as it does of several.
    // The report itself is of no use: it comes last, and never if Maestro breaks off.
    ...["--format", "JUNIT", "--output", path.join(work, "report.xml")],
    ...["-e", `PEOPLE=${JSON.stringify(people)}`, "-e", `PASSWORD=${PASSWORD}`, "-e", `OS=${system}`, "-e", `DEVICE=${device}`],
    ...flows.map((flow) => path.join(folder, `${flow}.yaml`)),
  ];
  const env = { ...process.env, MAESTRO_CLI_NO_ANALYTICS: "1", MAESTRO_DRIVER_STARTUP_TIMEOUT: String(4 * MINUTE) };
  // The flows run in the order given: it came as far as the first it has not told of.
  const cameToPrivate = () => flows.slice(0, Object.keys(ended).length + 1).some(isPrivate);
  try {
    const last = await run("maestro", args, { limit: limits.quiet, end, heard, env }).then(
      ({ all }) => (cameToPrivate() ? " (its last words are not told, as this log is public)" : `: ${lastOf(all)}`),
      (error) => `: ${error.message}`,
    );
    const results = {};
    for (const flow of flows) {
      const own = path.join(saved, flow);
      const steps = stepsOf(own);
      const good = Boolean(ended[flow]?.good);
      // The use of a part stands in the list too, before the part's own steps.
      const step = good ? undefined : steps.findLast(({ status }) => status === "FAILED");
      const result = { good, time: ended[flow]?.time, why: good ? undefined : whyNot(flow, ended[flow], step, last) };
      results[flow] = result;
      if (isPrivate(flow)) continue;
      // Trouble with its files fails this flow, and leaves the others' results alone.
      try {
        keepPictures(path.join(own, "takeScreenshot"), pictures);
        if (step?.picture) fs.copyFileSync(path.join(own, step.picture), path.join(pictures, `${flow}-failed.png`));
      } catch (error) {
        result.good = false;
        result.why ??= `its pictures could not be kept: ${error.message}`;
      }
      const list = steps.map(({ name, on, status, seconds }) => [`${seconds.toFixed(1).padStart(7)} s `, name, on, status !== "COMPLETED" && status].filter(Boolean).join(" "));
      if (!list.length) list.push("(Maestro left no list of its steps that can be read)");
      tell(flow, [...list, ...(step ? await phone.log(steps[0].began, steps.at(-1).ended).catch((error) => [`(The phone's log could not be read: ${error.message})`]) : [])]);
    }
    // Not even the first flow was told of: perhaps its driver did not start.
    if (!Object.keys(ended).length && !cameToPrivate()) {
      const [log] = fs.existsSync(saved) ? fs.readdirSync(saved).filter((file) => file.startsWith("xctest_runner")) : [];
      if (log) tell("Maestro's driver", fs.readFileSync(path.join(saved, log), "utf8").trim().split("\n").slice(-40));
    }
    return results;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// -------------------------------------------------- the swipe from the edge

// Lets Xcode build the tests in swipe/ and run them on the phone. Resolves to how
// it ended, as callMaestro does. It is good only if Xcode ended well, and there
// is a test, and each was told of as passed: any of the three can be missing
// without the others. A picture that a test takes goes to `pictures` too.
async function swipe([name], { swipeFolder, phone, pictures, limits, end, tell }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
  const began = Date.now();
  // Tells what Xcode said: the last of it if all passed, or else everything. What went wrong
  // may have begun early, and of one that hung nothing else says where.
  const tellSteps = async (all, good) => {
    const from = Math.max(0, all.findIndex((line) => line.startsWith("Test Suite"))); // all of it, if it was not built
    tell(name, good ? all.slice(from).slice(-200) : [...all.slice(from), ...(await phone.log(began, Date.now()).catch(() => []))]);
  };
  try {
    await phone.reinstall(); // nothing is stored, and nobody still logged in
    const args = ["test", "-project", path.join(swipeFolder, "Swipe.xcodeproj"), "-scheme", "Swipe", "-destination", `id=${phone.udid}`, "-derivedDataPath", work, "-only-testing:Swipe/SwipeTests/testTrial"]; // (the trial)
    // Xcode hands on to the tests what begins so, without its beginning.
    const env = { ...process.env, TEST_RUNNER_PICTURES: pictures };
    const { code, all } = await run("xcodebuild", args, { limit: limits.xcode, end, env }).catch(async (error) => {
      if (error.all) await tellSteps(error.all, false);
      throw error;
    });
    const time = `${Math.round((Date.now() - began) / 1000)}s`;
    const tests = [...fs.readFileSync(path.join(swipeFolder, "SwipeTests.swift"), "utf8").matchAll(/func (test\w+)/g)].map(([, test]) => test).filter((test) => test === "testTrial"); // (the trial)
    const left = tests.find((test) => !all.some((line) => line.includes(`${test}]' passed`)));
    const good = code === 0 && tests.length > 0 && !left;
    const [, reason] = all.join("\n").match(/ error: (?:-\[.*?\] : )?(.*)/) || [];
    const missing = left ? `Xcode did not tell how ${left} ended` : tests.length ? `Xcode ended with ${code}` : "there is no test in swipe/";
    await tellSteps(all, good);
    return { [name]: { good, time, why: good ? undefined : reason || `${missing}: ${lastOf(all)}` } };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------ the pictures

// Prints the pictures small and as text, in case their folder cannot be had
// from GitHub: pictures.mjs makes files of them again.
async function printPictures(folder, { limits, print }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
  const small = path.join(work, "small.jpg");
  for (const file of fs.readdirSync(folder).filter((file) => !file.startsWith("trial")).sort()) { // (the trial)
    const { code, all } = await run("sips", ["-Z", "900", "-s", "format", "jpeg", "-s", "formatOptions", "60", path.join(folder, file), "--out", small], { limit: limits.call });
    if (code !== 0) {
      print(`(${file} could not be made small: ${lastOf(all)})`);
      continue;
    }
    const picture = fs.readFileSync(small);
    print(`-----BEGIN PICTURE ${path.parse(file).name}-----`);
    print(`${picture.length} bytes`); // or a line that got lost would not be noticed
    print(picture.toString("base64").match(/.{1,1000}/g).join("\n"));
    print("-----END PICTURE-----");
  }
  fs.rmSync(work, { recursive: true, force: true });
}

// ----------------------------------------------------------------- the run

// Runs the flows of a folder on a new simulator and tells how each ended.
// Resolves to whether there were any and all of them passed.
async function walk({ name, os: system, device, app = APP, flows: folder = FLOWS, swipeFolder = SWIPE_FOLDER, pictures = path.join(SHOTS, name), switches = SWITCHES, limits = LIMITS, print = console.log }) {
  const flows = flowsIn(folder).filter((flow) => (name.startsWith("ipad") ? /^(ask(-\d)?|navigation|trial-back-\d)$/.test(flow) : flow === "first")); // (the trial)
  fs.rmSync(pictures, { recursive: true, force: true });
  fs.mkdirSync(pictures, { recursive: true });
  // The number at the end and the result are read off this and nothing else.
  const passed = new Set();

  print(`Starting ${device} with iOS ${system}`);
  const end = Date.now() + limits.all;
  const phone = await openPhone({ name, system, device, app, switches, limits });
  const is = await phone.is().catch((error) => `simctl does not tell what: ${error.message}`);
  const off = await phone.off().catch(() => 0);
  print(`It runs (${is}), with ${off} of iOS's own jobs switched off${off ? "" : ": expect it to be slow (see OFF in run.cjs)"}`);
  // Resolves to how each flow ended, as `call` does, and never fails itself.
  const attempt = async (call, left, size, second) => {
    // GitHub folds away what stands between these marks.
    const tell = (what, lines) => print([`::group::${what}, ${second ? "second" : "first"} try`, ...lines.map((line) => line.slice(0, 400)), "::endgroup::"].join("\n"));
    try {
      if (Date.now() >= end) throw new Error(NO_TIME);
      if (second) await phone.restart();
      await phone.textSize(size);
      return await call(left, { folder, swipeFolder, phone, system, device, pictures, limits, end, tell });
    } catch (error) {
      return Object.fromEntries(left.map((flow) => [flow, { good: false, why: error.message }]));
    }
  };
  try {
    // "large" is the size an iPhone comes with.
    for (const [call, part, size] of [
      [callMaestro, flows.filter((flow) => !isLarge(flow)), "large"],
      [callMaestro, flows.filter(isLarge), "accessibility-large"],
      [swipe, [SWIPE], "large"],
    ]) {
      let left = part;
      for (const second of [false]) { // (the trial)
        if (!left.length) break;
        print(`${call === swipe ? "Xcode" : "Maestro"}: ${left.join(", ")} at the text size ${size} (the Mac's load is ${os.loadavg()[0].toFixed(0)})`);
        const results = await attempt(call, left, size, second);
        const last = second || Date.now() >= end;
        for (const flow of left) {
          const { good, time, why } = results[flow];
          const notes = [time, second && "second try"].filter(Boolean).join(", ");
          const line = `${name} > ${flow}${notes && ` (${notes})`}`;
          if (good) {
            passed.add(flow);
            print(`PASS  ${line}`);
          } else if (last) print(`FAIL  ${line}: ${why}`);
          else print(`      ${flow} did not pass and is tried once more: ${why}`);
        }
        left = left.filter((flow) => !passed.has(flow));
        if (last) break;
      }
    }
  } finally {
    await phone.close();
  }
  await printPictures(pictures, { limits, print });
  print(`\n${passed.size}/${flows.length + 1} flows passed`);
  return flows.length > 0 && passed.size === flows.length + 1;
}

// Puts everyone and everything of data.cjs into the emulators.
async function store() {
  await clearEmulators();
  const uids = {};
  for (const [who, person] of Object.entries(people)) uids[who] = await createPerson(person);
  await seed(uids, jobPlan);
  for (const [who, requests] of Object.entries(requestPlan)) await seedRequests({ uid: uids[who], ...people[who] }, requests);
}

// What the command does. The second argument is for test/simulator.test.mjs,
// which puts other parts in place of these.
async function main(values, { app = APP, lookup = dns.lookup, fill = store, standIn = startStandIn, walkThrough = walk } = {}) {
  const missing = ["name", "os", "device"].filter((option) => !values[option]);
  if (missing.length) throw new NotStarted(`It is not said which simulator: --${missing.join(", --")}.`);
  if (process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE || process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH) {
    throw new NotStarted(`The emulators do not run (${FIRESTORE} and ${AUTH}): start this with "firebase emulators:exec", as the workflow does.`);
  }
  if (!fs.existsSync(app)) throw new NotStarted(`There is no app in ${app}: the workflow builds it and puts it there.`);
  for (const host of REAL) {
    const found = await lookup(host, { all: true }).catch(() => []);
    if (found.some(({ address }) => address !== "127.0.0.1" && address !== "::1")) throw new NotStarted(`${host} leads out of this machine: lead it to 127.0.0.1 in /etc/hosts first, as the workflow does.`);
  }
  const needed = (what, work) =>
    work.catch((error) => {
      throw new NotStarted(`${what}: ${error.message}.`);
    });
  await needed("The emulators did not take the data", fill());
  const assistant = await needed("The stand-in for the assistant service did not start", standIn({ port: ASSISTANT_PORT }));
  // An error that nobody waits for, such as one in the stand-in, stops no flow,
  // but the run is no good one.
  let stray = false;
  process.on("uncaughtException", (error) => {
    stray = true;
    console.log(`FAIL  ${values.name} > an error that no flow waited for: ${error.stack}`);
  });
  const good = await walkThrough({ ...values, app });
  await assistant.close();
  return good && !stray;
}

// Runs the command and ends the process: with 0 only if all is well.
function start(args, parts) {
  const { values } = parseArgs({ args, options: { name: { type: "string" }, os: { type: "string" }, device: { type: "string" } } });
  const end = (good) => process.stdout.write("", () => process.exit(good ? 0 : 1)); // once all has been printed
  main(values, parts).then(end, (error) => {
    // A trace is of use only for a mistake in here.
    console.log(`FAIL  ${values.name || "run.cjs"}: ${error instanceof NotStarted ? error.message : error.stack}`);
    end(false);
  });
}

module.exports = { FLOWS, flowsIn, start, SWIPE, walk };

if (require.main === module) start(process.argv.slice(2));
