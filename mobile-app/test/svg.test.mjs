// The website's line drawings as the app draws them (src/svg.js): with nothing in
// them that react-native-svg shows in another way than a browser does. It can only
// be seen on a phone; here it is held by the drawings' own text.
// Runs with the other app tests: npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { colors } from "../src/colors.js";
import { houseWithoutWords, nativeSvg, withoutGround } from "../src/svg.js";
import { serviceKeys } from "../src/web/data.js";
import { houseSection, messageArt, vignette } from "../src/web/drawing.js";

const website = houseSection((service) => `#match/${service}`, (service) => `Get matched for ${service}`);
const house = nativeSvg(houseWithoutWords(website));
// All that the app shows.
const drawings = { house, message: nativeSvg(messageArt()), ...Object.fromEntries(serviceKeys.map((service) => [service, nativeSvg(vignette(service))])) };

const attribute = (text, name) => text.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
const pattern = (svg, id) => svg.match(new RegExp(`<pattern id="${id}"[\\s\\S]*?</pattern>`))[0];

// It turns what is in a pattern's tile, but not the tiles (15.15.4): of a slanting
// line each tile then shows a dot.
test("no drawing has a pattern that is turned", () => {
  assert.match(website, /patternTransform/);
  assert.deepEqual(Object.keys(drawings).filter((name) => drawings[name].includes("patternTransform")), []);
});

test("the earth around the house has the website's slanting lines", () => {
  // There a tile holds one upright line and is turned by 45 degrees, so the lines lie
  // where x + y is a whole number of times what the tile is wide, by the root of 2.
  const theirs = pattern(website, "section-earth");
  assert.deepEqual([attribute(theirs, "patternTransform"), attribute(theirs, "d")], ["rotate(45)", "M0 0V9"]);
  const apart = attribute(theirs, "width") * Math.SQRT2;
  const ours = pattern(house, "section-earth");
  for (const side of ["width", "height"]) assert.ok(Math.abs(attribute(ours, side) - apart) < 0.001, `${side}: ${attribute(ours, side)}`);
  // The line through the tile, and those that only touch two of its corners.
  const ends = [...attribute(ours, "d").matchAll(/M(\S+) (\S+)L(\S+) ([^M\s]+)/g)].map(([, ...numbers]) => numbers.map(Number));
  assert.deepEqual(ends.map(([x1, y1, x2, y2]) => [Math.round((x1 + y1) / apart), Math.round((x2 + y2) / apart)]), [[0, 0], [1, 1], [2, 2]]);
  for (const [x1, y1, x2, y2] of ends) assert.ok(Math.abs(x1 + y1 - (x2 + y2)) < 0.001 && x1 !== x2);
  // Their tile cuts the line in half.
  assert.equal(attribute(ours, "stroke-width"), "0.65");
});

// On Guides a drawing lies on a white tile, which is one part with its words: with the pale
// ground of its own it would look like a piece of the page around it.
test("the drawing of a type without its ground has all of its lines, and nothing that is filled", () => {
  const parts = (svg) => svg.match(/<(path|rect|circle)\b[^>]*>/g);
  const isFilled = (part) => attribute(part, "fill") !== "none";
  for (const service of serviceKeys) {
    const all = parts(drawings[service]);
    assert.deepEqual(all.filter(isFilled).map((part) => attribute(part, "fill")), [colors.sheet], service);
    assert.deepEqual(parts(nativeSvg(withoutGround(vignette(service)))), all.filter((part) => !isFilled(part)), service);
  }
});

test("Home's house says nothing and leads nowhere", () => {
  // The website's labels are links, in boxes of their own, and its measures have lines.
  assert.ok(["<a ", "<text", 'class="zone-tag"', 'class="dims"'].every((part) => website.includes(part)));
  assert.doesNotMatch(houseWithoutWords(website), /<text|zone-tag|dims/);
  assert.doesNotMatch(house, /<text|<a |href/);
  // Nothing else has gone with them: every room still has its things in it.
  const rooms = (svg) => svg.match(/<g class="(zone|room)-art">[\s\S]*?<\/g>/g);
  assert.equal(rooms(website).length, 8);
  assert.deepEqual(rooms(houseWithoutWords(website)), rooms(website));
  assert.equal(house.match(/<g\b/g).length, house.match(/<\/g>/g).length);
});
