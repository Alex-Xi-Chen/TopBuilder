// Makes files again of the pictures that run.cjs printed into a job's log:
//
//   node pictures.mjs <log> <folder>
//
// It writes <folder>/<name>.jpg for each and prints the paths. A picture that
// the log does not hold whole, or under a name that is none for a file, is told
// and left out, and the exit code is then 1.
import fs from "node:fs";
import path from "node:path";

const [log, folder] = process.argv.slice(2);
if (!log || !folder) {
  console.error("Usage: node pictures.mjs <log> <folder>");
  process.exit(2);
}

// In a job's log GitHub puts the time before every line, and a byte order mark
// before the first.
const TIME = /^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /;
// A name that is a file's name and nothing else, so that a log cannot write
// outside the folder.
const BEGIN = /^-----BEGIN PICTURE ([\w-]+)-----$/;
const SIZE = /^\d+(?= bytes$)/;
const END = "-----END PICTURE-----";

fs.mkdirSync(folder, { recursive: true });
let name = "";
let size = 0;
let text = "";
let cut = 0;

function close(whole) {
  const picture = Buffer.from(text, "base64");
  // A JPEG begins with FF D8 and ends with FF D9.
  if (whole && size > 3 && picture.length === size && picture.readUInt16BE(0) === 0xffd8 && picture.readUInt16BE(size - 2) === 0xffd9) {
    const file = path.join(folder, `${name}.jpg`);
    fs.writeFileSync(file, picture);
    console.log(file);
  } else {
    cut += 1;
    console.error(`${name}: the log does not hold the whole picture.`);
  }
  name = "";
  size = 0;
  text = "";
}

for (const line of fs.readFileSync(log, "utf8").split(/\r?\n/)) {
  const said = line.replace(TIME, "");
  if (said.startsWith("-----BEGIN PICTURE ")) {
    if (name) close(false);
    name = said.match(BEGIN)?.[1] || "";
    if (name) continue;
    cut += 1;
    console.error(`${said} This is no name for a file.`);
  } else if (name && said === END) close(true);
  else if (name && !size && SIZE.test(said)) size = Number(said.match(SIZE)[0]);
  // Another program's line may stand in between.
  else if (name && /^[A-Za-z0-9+/]+=*$/.test(said)) text += said;
}
if (name) close(false);
process.exit(cut ? 1 : 0);
