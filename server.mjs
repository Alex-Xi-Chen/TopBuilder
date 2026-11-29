// Minimal static server for local development: `npm run dev`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const port = Number(process.env.PORT || 4173);
const root = process.cwd();

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const server = createServer(async (request, response) => {
  let pathname = "/";
  try {
    pathname = decodeURIComponent(new URL(request.url || "/", `http://localhost:${port}`).pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  const cleanPath = normalize(pathname === "/" ? "/index.html" : pathname);
  const filePath = join(root, cleanPath);
  if (!filePath.startsWith(root + sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const body = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": types[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch {
    // Missing assets are real 404s; only extension-less paths fall back to the app shell.
    if (extname(cleanPath)) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }
    const body = await readFile(join(root, "index.html"));
    response.writeHead(200, { "Content-Type": types[".html"], "Cache-Control": "no-store" });
    response.end(body);
  }
});

server.listen(port, () => {
  console.log(`TopBuilder running at http://localhost:${port}`);
});
