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

const files = ["guides.js", "checklists.js", "content.js", "data.js", "drawing.js", "retrieval.js", "assistant.js", "assistant-config.js"];

await mkdir(target, { recursive: true });
for (const file of files) {
  const text = await readFile(path.join(webSrc, file), "utf8");
  // Strip the web's cache-busting query from relative imports.
  const body = text.replace(/(from\s+["']\.\/[\w-]+\.js)\?v=__BUILD__(["'])/g, "$1$2");
  const header = `// Copied from src/${file} by mobile-app/scripts/sync-web.mjs. Do not edit here:\n// change the web file and run \`npm run sync-web\`.\n\n`;
  await writeFile(path.join(target, file), header + body);
  console.log(`copied src/${file}`);
}
