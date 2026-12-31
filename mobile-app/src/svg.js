// The web's line drawings (src/web/drawing.js) are SVG strings styled by CSS
// classes. react-native-svg has no style sheet, so this turns each class into
// the attributes the web's CSS gives it (the ".vignette" and ".house-section"
// rules in src/styles.css), and drops what native SVG cannot show. No drawing in
// the app has words.

import { colors } from "./colors.js";

const base = { fill: "none", stroke: colors.ink, "stroke-width": "1.4", "stroke-linecap": "round", "stroke-linejoin": "round" };

// Later classes win, as they do in the style sheet.
const classes = {
  sheet: { fill: colors.sheet, stroke: "none" },
  grid: { fill: "url(#section-grid)", stroke: "none" },
  earth: { fill: "url(#section-earth)", stroke: "none" },
  "grid-line": { stroke: "#dbe5f0", "stroke-width": "1" },
  "earth-line": { stroke: "#c2d0df", "stroke-width": "0.65" }, // half as wide as on the website, see EARTH
  heavy: { "stroke-width": "2.4" },
  wall: { "stroke-width": "4.2", "stroke-linecap": "square", "stroke-linejoin": "miter" },
  fine: { "stroke-width": "0.9" },
  proposed: { "stroke-dasharray": "9 6" },
  dashed: { "stroke-dasharray": "4 5" },
  accent: { fill: colors.brand },
  "fill-paper": { fill: colors.paper },
  "fill-sheet": { fill: colors.sheet },
  "zone-fill": { fill: "none", stroke: "none" },
};

// The slanting lines of the earth around the house. The website turns a pattern of
// upright ones by 45 degrees. react-native-svg (15.15.4) turns what is in each tile, but
// not the tiles, and of the line only a dot is left in each. So here the tile stands
// upright and the line slants, with what of the next two lines touches its corners. It is
// 9 points times the root of 2 wide, as the lines then are 9 points apart. And they are
// half as wide as the website says, because there the edge of the tile cuts them in half.
const EARTH = `<pattern id="section-earth" width="12.728" height="12.728" patternUnits="userSpaceOnUse">
          <path d="M0 0L12.728 -12.728M0 12.728L12.728 0M0 25.456L12.728 12.728" class="earth-line" />
        </pattern>`;

const attrs = (map) => Object.entries(map).map(([key, value]) => `${key}="${value}"`).join(" ");
const styleFor = (tag, classList) => Object.assign(["path", "rect", "circle"].includes(tag) ? { ...base } : {}, ...classList.map((name) => classes[name]));

/** Returns an SVG string react-native-svg's SvgXml can draw as the web does. */
export function nativeSvg(svg) {
  return svg
    .replace(/<pattern id="section-earth"[\s\S]*?<\/pattern>/, EARTH)
    .replace(/<a\b[^>]*>/g, "<g>")
    .replace(/<\/a>/g, "</g>")
    .replace(/\s(role|aria-[\w-]+|focusable|pathLength|data-[\w-]+)="[^"]*"/g, "")
    .replace(/<(\w+)([^>]*?)(\/?)>/g, (whole, tag, rest, selfClosing) => {
      const classMatch = rest.match(/\sclass="([^"]*)"/);
      const classList = classMatch ? classMatch[1].split(/\s+/).filter(Boolean) : [];
      let cleaned = rest.replace(/\sclass="[^"]*"/, "");
      if (tag === "svg") cleaned = cleaned.replace(/\s(width|height)="[^"]*"/g, "");
      const style = styleFor(tag, classList);
      const extra = Object.keys(style).length ? ` ${attrs(style)}` : "";
      return `<${tag}${cleaned}${extra}${selfClosing ? " /" : ""}>`;
    });
}

/** The drawing of a type of project without the pale ground behind its lines, for a part that is white all over. */
export const withoutGround = (svg) => svg.replace(/<rect [^>]*class="sheet" \/>/, "");

/**
 * The house of the website's front page without its labels, which are links there, and its
 * measures: on a phone nobody could read them. What is left is cut closer, to 580 by 384.
 */
export const houseWithoutWords = (svg) => svg.replace(/<g class="(zone-tag|dims)"[\s\S]*?<\/g>/g, "").replace(/viewBox="[^"]*"/, 'viewBox="0 96 580 384"');
