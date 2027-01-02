// Copies the web app's content into the mobile app, so both show the same
// guides, checklists, text, and drawings.
//
//   npm run sync-web
//
// The web app (../src) is the source. Edit the files there, then run this
// script; never edit mobile-app/src/web/ by hand. Metro bundles only files
// inside mobile-app/, which is why these are copies and not imports.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const webSrc = path.resolve(here, "../../src");
const target = path.resolve(here, "../src/web");

const files = ["guides.js", "checklists.js", "content.js", "data.js", "drawing.js", "retrieval.js", "assistant.js", "assistant-config.js", "reviews.js"];

await mkdir(target, { recursive: true });
for (const file of files) {
  const text = await readFile(path.join(webSrc, file), "utf8");
  // Strip the web's cache-busting query from relative imports.
  const body = text.replace(/(from\s+["']\.\/[\w-]+\.js)\?v=__BUILD__(["'])/g, "$1$2");
  const header = `// Copied from src/${file} by mobile-app/scripts/sync-web.mjs. Do not edit here:\n// change the web file and run \`npm run sync-web\`.\n\n`;
  await writeFile(path.join(target, file), header + body);
  console.log(`copied src/${file}`);
}

// The 3D tour. tour.js draws with the browser (WebGL, DOM controls), so the
// app shows it in a WebView: this builds one self-contained page from
// src/tour.js, three.js, and the viewer's own styles in src/styles.css, and
// writes it to src/web/tour-page.js as a string. Nothing is fetched at run time.
{
  const tour = await readFile(path.join(webSrc, "tour.js"), "utf8");
  const three = await readFile(path.join(webSrc, "vendor/three.module.min.js"), "utf8");
  const styles = await readFile(path.join(webSrc, "styles.css"), "utf8");

  const importLine = /import \* as THREE from "\.\/vendor\/three\.module\.min\.js\?r=\d+";/;
  if (!importLine.test(tour)) throw new Error("tour.js no longer imports three.js the way this script expects");
  const start = styles.indexOf("/* The viewer's own controls.");
  const end = styles.indexOf("@media (forced-colors: active)", start);
  if (start < 0 || end < 0) throw new Error("styles.css: the tour viewer's styles were not found");
  const root = styles.match(/:root\s*{[^}]*}/);
  if (!root) throw new Error("styles.css: :root not found");

  // Inside a <script>, "</" would end it early.
  const literal = (value) => JSON.stringify(value).replace(/<\//g, "<\\/").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
${root[0]}
*, *::before, *::after { box-sizing: border-box; }
html, body { height: 100%; margin: 0; overflow: hidden; background: var(--sheet); color: var(--ink);
  font-family: -apple-system, system-ui, Roboto, sans-serif; -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none; }
button { font: inherit; cursor: pointer; }
#tour { position: fixed; inset: 0; }
${styles.slice(start, end)}
/* The app's screen holds only the viewer, so every swipe belongs to the model. */
.tour-view { touch-action: none; }

/* Its buttons look like the app's own: thin pale edges, no shadows, and nothing to press that
   is smaller than 44 by 44. */
.tour-ui button { border: 1px solid var(--line-2); font-weight: 600; }
/* A phone keeps :hover on what was pressed last. */
.tour-ui button:hover { background: var(--paper); }
.tour-ui button[aria-pressed="true"] { z-index: 1; border-color: var(--ink); background: var(--ink); }
.tour-switch { border-radius: 12px; box-shadow: none; }
.tour-switch button, .tour-stands button { min-width: 44px; min-height: 44px; }
.tour-switch button + button { margin-left: -1px; }
.tour-switch button:first-child { border-radius: 12px 0 0 12px; }
.tour-switch button:last-child { border-radius: 0 12px 12px 0; }
.tour-tools button { width: 44px; height: 44px; border-radius: 12px; font-size: 1.375rem; font-weight: 400; }
/* A number has the edge that it has among the notes, and around it a place of 44 by 44. */
.tour-ui .tour-marker, .tour-ui .tour-marker:hover { border-color: var(--ink); background: var(--brand); color: var(--ink); font-weight: 700; }
.tour-ui .tour-marker.is-open { background: var(--ink); color: var(--paper); }
.tour-marker::after { inset: -8px; }
.tour-hint { font-weight: 500; }
.tour-note { border: 1px solid var(--line-2); border-radius: 12px; box-shadow: none; }
.tour-ui .tour-note-close { top: 0; right: 0; width: 44px; height: 44px; border-color: transparent; }
</style></head>
<body><div id="tour"></div>
<script>
(function () {
  function send(message) {
    var text = JSON.stringify(message);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
    else if (window.parent !== window) window.parent.postMessage(text, "*");
  }
  window.onerror = function (message) { send({ type: "failed", reason: String(message) }); };
  // The screen is already the whole viewer; a full-screen button would do nothing useful.
  try { Object.defineProperty(document, "fullscreenEnabled", { get: function () { return false; } }); } catch (e) {}
  var three = URL.createObjectURL(new Blob([${literal(three)}], { type: "text/javascript" }));
  var tour = ${literal(tour)}.replace(${importLine.toString()}, 'import * as THREE from "' + three + '";');
  var url = URL.createObjectURL(new Blob([tour], { type: "text/javascript" }));
  window.__startTour = function (spec) {
    import(url).then(function (module) { return module.mountTour(document.getElementById("tour"), spec); }).then(function (api) {
      window.tour = api;
      var box = document.getElementById("tour");
      box.addEventListener("tour:state", function (event) { send({ type: "state", value: event.detail }); });
      box.addEventListener("tour:view", function (event) { send({ type: "view", value: event.detail }); });
      box.addEventListener("tour:hotspot", function (event) { send({ type: "hotspot", value: event.detail }); });
      send({ type: "ready", hotspots: api.hotspots });
    }).catch(function (error) {
      send({ type: error && error.message === "webgl-unavailable" ? "unsupported" : "failed", reason: String(error && error.message) });
    });
  };
})();
</script></body></html>`;

  const header = "// Built from src/tour.js, src/vendor/three.module.min.js, and src/styles.css by\n// mobile-app/scripts/sync-web.mjs. Do not edit here: change the web files and run\n// `npm run sync-web`. The page waits for window.__startTour(spec).\n\n";
  await writeFile(path.join(target, "tour-page.js"), `${header}export const tourPage = ${JSON.stringify(page)};\n`);
  console.log(`built tour-page.js (${Math.round(page.length / 1024)} KB)`);
}
