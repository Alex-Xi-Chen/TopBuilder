// The web's line drawings (src/web/drawing.js) are SVG strings styled by CSS
// classes. react-native-svg has no style sheet, so this turns each class into
// the attributes the web's CSS gives it (the ".vignette" and ".house-section"
// rules in src/styles.css), and drops what native SVG cannot show.

import { colors } from "./theme";

const base = { fill: "none", stroke: colors.ink, "stroke-width": "1.4", "stroke-linecap": "round", "stroke-linejoin": "round" };

// Later classes win, as they do in the style sheet.
const classes = {
  sheet: { fill: colors.sheet, stroke: "none" },
  grid: { fill: "url(#section-grid)", stroke: "none" },
  earth: { fill: "url(#section-earth)", stroke: "none" },
  "grid-line": { stroke: "#dbe5f0", "stroke-width": "1" },
  "earth-line": { stroke: "#c2d0df", "stroke-width": "1.3" },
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

const attrs = (map) => Object.entries(map).map(([key, value]) => `${key}="${value}"`).join(" ");

function styleFor(tag, classList, inside) {
  const style = tag === "path" || tag === "rect" || tag === "circle" ? { ...base } : {};
  if (inside.dims && tag === "path") Object.assign(style, { stroke: "#4b6687", "stroke-width": "0.9" });
  if (inside.tag && tag === "rect") Object.assign(style, { fill: colors.paper, stroke: colors.ink, "stroke-width": "1.2" });
  classList.forEach((name) => Object.assign(style, classes[name] || {}));
  if (tag === "text") {
    // In the phone's own font, as all text that is no title (see theme.js). Without a
    // name a browser would take one with serifs.
    style["font-family"] = "System";
    Object.assign(style, inside.tag ? { fill: colors.ink, "font-size": "11.5", "font-weight": "600" } : { fill: "#4b6687", "font-size": "10", "font-weight": "500" });
  }
  return style;
}

/** Returns an SVG string react-native-svg's SvgXml can draw as the web does. */
export function nativeSvg(svg) {
  const inside = { dims: 0, tag: 0 };
  const stack = [];
  return svg
    .replace(/<a\b[^>]*>/g, "<g>")
    .replace(/<\/a>/g, "</g>")
    .replace(/\s(role|aria-[\w-]+|focusable|pathLength|data-[\w-]+)="[^"]*"/g, "")
    .replace(/<(\/?)([\w]+)([^>]*?)(\/?)>/g, (whole, closing, tag, rest, selfClosing) => {
      if (closing) {
        const open = stack.pop();
        if (open) inside[open] -= 1;
        return whole;
      }
      const classMatch = rest.match(/\sclass="([^"]*)"/);
      const classList = classMatch ? classMatch[1].split(/\s+/).filter(Boolean) : [];
      let cleaned = rest.replace(/\sclass="[^"]*"/, "");
      if (tag === "svg") cleaned = cleaned.replace(/\s(width|height)="[^"]*"/g, "");
      const marker = tag === "g" && classList.includes("dims") ? "dims" : tag === "g" && classList.includes("zone-tag") ? "tag" : null;
      if (!selfClosing) {
        stack.push(marker);
        if (marker) inside[marker] += 1;
      }
      const style = styleFor(tag, classList, inside);
      const extra = Object.keys(style).length ? ` ${attrs(style)}` : "";
      return `<${tag}${cleaned}${extra}${selfClosing ? " /" : ""}>`;
    });
}
