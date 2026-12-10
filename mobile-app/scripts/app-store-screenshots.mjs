// Takes the App Store screenshots from the app itself, rendered in a browser
// by React Native for Web, at the sizes App Store Connect asks for:
// iPhone 6.5" (1242 x 2688) and iPad 12.9" (2048 x 2732).
//
//   npx expo export --platform web --output-dir dist
//   node scripts/app-store-screenshots.mjs
//
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
// The browser rendering is close to the phone's but not identical: check the
// pictures against a simulator before uploading.

import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const root = normalize(join(process.cwd(), "dist"));
if (!existsSync(join(root, "index.html"))) {
  console.error("Run `npx expo export --platform web --output-dir dist` first.");
  process.exit(1);
}

const types = { ".html": "text/html", ".js": "text/javascript", ".ttf": "font/ttf", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
const server = createServer((req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  const file = path.startsWith(root) && existsSync(path) && statSync(path).isFile() ? path : join(root, "index.html");
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

// Each shot: taps (button text) and a scroll distance, from a fresh start.
const shots = [
  { name: "1", taps: [], scroll: 0 },
  { name: "2", taps: ["Guides", "How to compare contractor estimates fairly"], scroll: 0 },
  { name: "3", taps: ["Get matched", "Kitchen remodel"], scroll: 0 },
];
const devices = [
  { prefix: "iphone-65", viewport: { width: 414, height: 896 }, deviceScaleFactor: 3 },
  { prefix: "ipad-129", viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2 },
];

const browser = await chromium.launch();
for (const device of devices) {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    for (const text of shot.taps) {
      await page.getByText(text, { exact: true }).first().click();
      await page.waitForTimeout(600);
    }
    if (shot.scroll) {
      await page.mouse.move(device.viewport.width / 2, device.viewport.height / 2);
      await page.mouse.wheel(0, shot.scroll);
      await page.waitForTimeout(500);
    }
    const file = `app-store-screenshots/${device.prefix}-${shot.name}.png`;
    await page.screenshot({ path: file });
    console.log(`saved ${file}`);
    await page.close();
  }
}
await browser.close();
server.close();
