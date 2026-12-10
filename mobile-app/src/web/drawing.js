// Copied from src/drawing.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Line drawings in the style of an architect's section: the house on the home
// page (each room is a link to a project type) and a small vignette per
// project type for cards and headers.

const f = (value) => Math.round(value * 10) / 10;

// Each room draws inside the box (x, y, w, h); the floor is the bottom edge.
const rooms = {
  kitchen(x, y, w, h) {
    const floor = y + h;
    return `
      <path d="M${f(x + 6)} ${f(floor - 32)}h${f(w * 0.34)}v32" />
      <path d="M${f(x + 4)} ${f(floor - 34)}h${f(w * 0.34 + 5)}" class="heavy" />
      <path d="M${f(x + 6 + w * 0.115)} ${f(floor - 32)}v32M${f(x + 6 + w * 0.23)} ${f(floor - 32)}v32" class="fine" />
      <path d="M${f(x + w * 0.56)} ${f(floor - 30)}h${f(w * 0.34)}v30h-${f(w * 0.34)}z" />
      <path d="M${f(x + w * 0.53)} ${f(floor - 32)}h${f(w * 0.4)}" class="heavy" />
      <path d="M${f(x + w * 0.66)} ${f(y)}v${f(h * 0.3)}M${f(x + w * 0.82)} ${f(y)}v${f(h * 0.3)}" class="fine" />
      <path d="M${f(x + w * 0.66 - 6)} ${f(y + h * 0.3 + 7)}a6 7 0 0 1 12 0zM${f(x + w * 0.82 - 6)} ${f(y + h * 0.3 + 7)}a6 7 0 0 1 12 0z" />`;
  },
  bathroom(x, y, w, h) {
    const floor = y + h;
    return `
      <path d="M${f(x + 6)} ${f(floor - 22)}h${f(w * 0.48)}v12a10 10 0 0 1-10 10h-${f(w * 0.48 - 20)}a10 10 0 0 1-10-10z" />
      <path d="M${f(x + 3)} ${f(floor - 24)}h${f(w * 0.48 + 6)}" class="heavy" />
      <path d="M${f(x + w * 0.48)} ${f(floor - 24)}v-${f(h * 0.3)}h-10" />
      <path d="M${f(x + w * 0.48 - 13)} ${f(floor - 24 - h * 0.3 + 5)}h8" class="heavy" />
      <rect x="${f(x + w * 0.68)}" y="${f(floor - 26)}" width="${f(w * 0.25)}" height="26" />
      <path d="M${f(x + w * 0.65)} ${f(floor - 28)}h${f(w * 0.31)}" class="heavy" />
      <path d="M${f(x + w * 0.8)} ${f(floor - 28)}v-8h-6" />
      <rect x="${f(x + w * 0.7)}" y="${f(y + 10)}" width="${f(w * 0.21)}" height="${f(h * 0.3)}" rx="2" />
      <path d="M${f(x + w * 0.74)} ${f(y + 17)}l5 -4M${f(x + w * 0.78)} ${f(y + 24)}l8 -7" class="fine" />`;
  },
  bedroom(x, y, w, h) {
    const floor = y + h;
    return `
      <path d="M${f(x + w * 0.2)} ${f(floor)}v-14h${f(w * 0.56)}v14" />
      <path d="M${f(x + w * 0.2)} ${f(floor - 14)}v-18M${f(x + w * 0.2)} ${f(floor - 20)}h${f(w * 0.2)}v6" />
      <rect x="${f(x + w * 0.5)}" y="${f(y + 14)}" width="${f(w * 0.28)}" height="${f(h * 0.36)}" />
      <path d="M${f(x + w * 0.64)} ${f(y + 14)}v${f(h * 0.36)}" class="fine" />`;
  },
  living(x, y, w, h) {
    const floor = y + h;
    return `
      <path d="M${f(x + w * 0.14)} ${f(floor)}v-16h${f(w * 0.5)}v16M${f(x + w * 0.14)} ${f(floor - 16)}v-12h${f(w * 0.5)}v12" />
      <path d="M${f(x + w * 0.39)} ${f(floor - 16)}v16" class="fine" />
      <path d="M${f(x + w * 0.82)} ${f(floor)}v-${f(h * 0.62)}" />
      <path d="M${f(x + w * 0.82 - 8)} ${f(floor - h * 0.62)}l3 -11h10l3 11z" />
      <rect x="${f(x + w * 0.24)}" y="${f(y + 12)}" width="${f(w * 0.26)}" height="${f(h * 0.24)}" />`;
  },
  basement(x, y, w, h) {
    const floor = y + h;
    const step = h / 6;
    let stairs = `M${f(x + 8)} ${f(y)}`;
    for (let i = 0; i < 6; i += 1) stairs += `h${f(w * 0.045)}v${f(step)}`;
    return `
      <path d="${stairs}" />
      <path d="M${f(x + 8)} ${f(y + 2)}l${f(w * 0.27)} ${f(h - 2)}" class="fine" />
      <path d="M${f(x + w * 0.4)} ${f(floor)}v-15h${f(w * 0.24)}v15M${f(x + w * 0.4)} ${f(floor - 15)}v-11h${f(w * 0.24)}v11" />
      <path d="M${f(x + w * 0.52)} ${f(floor - 15)}v15" class="fine" />
      <rect x="${f(x + w * 0.76)}" y="${f(y + h * 0.3)}" width="${f(w * 0.17)}" height="${f(h * 0.28)}" rx="1.5" />
      <path d="M${f(x + w * 0.74)} ${f(floor - 11)}h${f(w * 0.21)}v11M${f(x + w * 0.74)} ${f(floor - 11)}v11" />
      <path d="M${f(x + w * 0.68)} ${f(y)}v4M${f(x + w * 0.79)} ${f(y)}v4M${f(x + w * 0.9)} ${f(y)}v4" class="heavy" />`;
  },
  addition(x, y, w, h) {
    const floor = y + h;
    return `
      <path d="M${f(x + w * 0.2)} ${f(y + 8)}v${f(h - 8)}M${f(x + w * 0.42)} ${f(y + 8)}v${f(h - 8)}M${f(x + w * 0.64)} ${f(y + 8)}v${f(h - 8)}M${f(x + w * 0.86)} ${f(y + 8)}v${f(h - 8)}" class="fine" />
      <path d="M${f(x)} ${f(y + 8)}h${f(w)}" class="fine" />
      <path d="M${f(x + w * 0.26)} ${f(floor - 20)}h${f(w * 0.48)}M${f(x + w * 0.32)} ${f(floor - 20)}v20M${f(x + w * 0.68)} ${f(floor - 20)}v20" />
      <path d="M${f(x + w * 0.16)} ${f(floor)}v-13h9M${f(x + w * 0.16 + 9)} ${f(floor)}v-13M${f(x + w * 0.84)} ${f(floor)}v-13h-9M${f(x + w * 0.84 - 9)} ${f(floor)}v-13" class="fine" />`;
  },
  commercial(x, y, w, h) {
    const floor = y + h;
    return `
      <rect x="${f(x + 6)}" y="${f(y + 6)}" width="${f(w - 12)}" height="13" />
      <path d="M${f(x + 14)} ${f(y + 12.5)}h${f(w - 28)}" class="fine" />
      <path d="M${f(x + 2)} ${f(y + 24)}h${f(w - 4)}l-5 13h-${f(w - 14)}z" />
      <path d="M${f(x + w * 0.27)} ${f(y + 24)}l-3 13M${f(x + w * 0.5)} ${f(y + 24)}v13M${f(x + w * 0.73)} ${f(y + 24)}l3 13" class="fine" />
      <rect x="${f(x + 8)}" y="${f(y + 44)}" width="${f(w * 0.5)}" height="${f(h - 44 - 12)}" />
      <path d="M${f(x + 8 + w * 0.25)} ${f(y + 44)}v${f(h - 56)}" class="fine" />
      <rect x="${f(x + w * 0.66)}" y="${f(y + 44)}" width="${f(w * 0.24)}" height="${f(h - 44)}" />
      <path d="M${f(x + w * 0.7)} ${f(floor - (h - 44) / 2)}h4" class="heavy" />`;
  },
};

const zoneLabels = {
  home: "Whole home",
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  basement: "Basement",
  addition: "Addition",
  commercial: "Commercial",
};

function zone(service, href, label, hit, body, labelAt) {
  const [lx, ly] = labelAt;
  const width = zoneLabels[service].length * 7.1 + 18;
  return `
    <a class="zone" href="${href}" data-zone="${service}" aria-label="${label}">
      <path class="zone-fill" d="${hit}" />
      <g class="zone-art">${body}</g>
      <g class="zone-tag" transform="translate(${f(lx - width / 2)} ${f(ly)})">
        <rect width="${f(width)}" height="20" rx="3" />
        <text x="${f(width / 2)}" y="14" text-anchor="middle">${zoneLabels[service]}</text>
      </g>
    </a>`;
}

/**
 * The house section used as the hero. `hrefFor(service)` returns the link for
 * a project type; `labelFor(service)` its accessible name.
 */
export function houseSection(hrefFor, labelFor) {
  const grade = 372;
  const hx = 176; // house left
  const hw = 236; // house width
  const mid = hx + hw * 0.56; // partition between left and right rooms
  const upper = 196;
  const main = 284;
  const base = 462;
  const ax = hx + hw; // addition starts at the back wall
  const aw = 128;
  const sx = 26; // storefront
  const sw = 104;

  const tag = { kitchen: 34, bathroom: 39, basement: 39 }; // half label widths, to tuck labels into a corner
  const zones = [
    zone("home", hrefFor("home"), labelFor("home"),
      `M${hx - 14} ${upper}L${hx + hw / 2} 112L${hx + hw + 14} ${upper}z`,
      `<path d="M${hx + hw * 0.24} ${upper}L${hx + hw / 2} 130L${hx + hw * 0.76} ${upper}" class="fine" />`,
      [hx + hw / 2, 162]),
    zone("bathroom", hrefFor("bathroom"), labelFor("bathroom"),
      `M${hx} ${upper}H${f(mid)}V${main}H${hx}z`, rooms.bathroom(hx + 4, upper + 4, mid - hx - 8, main - upper - 8), [hx + 12 + tag.bathroom, upper + 10]),
    zone("kitchen", hrefFor("kitchen"), labelFor("kitchen"),
      `M${hx} ${main}H${f(mid)}V${grade}H${hx}z`, rooms.kitchen(hx + 4, main + 4, mid - hx - 8, grade - main - 8), [hx + 12 + tag.kitchen, main + 10]),
    zone("basement", hrefFor("basement"), labelFor("basement"),
      `M${hx} ${grade}H${hx + hw}V${base}H${hx}z`, rooms.basement(hx + 6, grade + 6, hw - 12, base - grade - 12), [hx + hw * 0.36 + tag.basement, grade + 12]),
    zone("addition", hrefFor("addition"), labelFor("addition"),
      `M${ax} ${main + 14}H${ax + aw}V${grade}H${ax}z`, rooms.addition(ax + 2, main + 14, aw - 4, grade - main - 14), [ax + aw / 2 + 4, main - 16]),
    zone("commercial", hrefFor("commercial"), labelFor("commercial"),
      `M${sx} ${main + 2}H${sx + sw}V${grade}H${sx}z`, rooms.commercial(sx, main + 2, sw, grade - main - 2), [sx + sw / 2, main - 26]),
  ].join("");

  return `
    <svg class="house-section" viewBox="0 56 580 444" role="group" aria-label="Section drawing of a house. Choose the part you are working on.">
      <defs>
        <pattern id="section-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" class="grid-line" />
        </pattern>
        <pattern id="section-earth" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V9" class="earth-line" />
        </pattern>
      </defs>
      <rect y="56" width="580" height="444" class="sheet" />
      <rect y="56" width="580" height="444" class="grid" />
      <path d="M0 ${grade}H${hx - 10}V${base + 10}H${hx + hw + 10}V${grade}H580V500H0z" class="earth" />

      <g class="draw structure">
        <path d="M8 ${grade}H${hx - 10}M${hx + hw + 10} ${grade}H572" pathLength="1" class="heavy" />
        <path d="M${hx - 5} ${grade}V${base + 5}H${hx + hw + 5}V${grade}" pathLength="1" class="wall" />
        <path d="M${hx} ${grade}V${upper}H${hx + hw}V${grade}" pathLength="1" class="wall" />
        <path d="M${hx - 18} ${upper + 4}L${hx + hw / 2} 108L${hx + hw + 18} ${upper + 4}" pathLength="1" class="wall" />
        <path d="M${hx} ${main}H${hx + hw}M${hx} ${grade}H${hx + hw}" pathLength="1" class="heavy" />
        <path d="M${f(mid)} ${upper}V${f(main - 30)}M${f(mid)} ${main}V${f(grade - 34)}" pathLength="1" class="heavy" />
        <path d="M${f(hx + hw * 0.7)} 138V120h16v29" pathLength="1" />
        <path d="M${sx} ${grade}V${main}H${sx + sw}V${grade}" pathLength="1" class="wall" />
        <path d="M${sx - 4} ${main}H${sx + sw + 4}" pathLength="1" class="heavy" />
      </g>

      <g class="furnish">
        <path d="M${ax + 3} ${main + 12}H${ax + aw + 8}M${ax + aw} ${main + 12}V${grade}" class="wall proposed" />
        <g class="room-art">${rooms.bedroom(mid + 4, upper + 4, hx + hw - mid - 8, main - upper - 8)}</g>
        <g class="room-art">${rooms.living(mid + 4, main + 4, hx + hw - mid - 8, grade - main - 8)}</g>
        <g class="dims">
          <path d="M${hx} 84H${hx + hw}M${hx} 78v12M${hx + hw} 78v12M${hx - 4} 88l8 -8M${hx + hw - 4} 88l8 -8" />
          <text x="${hx + hw / 2}" y="76" text-anchor="middle">24'-0"</text>
          <path d="M150 ${upper}V${grade}M144 ${upper}h12M144 ${main}h12M144 ${grade}h12M146 ${upper + 4}l8 -8M146 ${main + 4}l8 -8M146 ${grade + 4}l8 -8" />
          <text transform="translate(142 ${(upper + main) / 2}) rotate(-90)" text-anchor="middle">8'-0"</text>
          <text transform="translate(142 ${(main + grade) / 2}) rotate(-90)" text-anchor="middle">9'-0"</text>
          <text x="566" y="486" text-anchor="end">Section A-A, not to scale</text>
        </g>
        ${zones}
      </g>
    </svg>`;
}

/** A framed drawing of one project type, for cards and article headers. */
export function vignette(service, className = "") {
  const draw = rooms[service] || rooms.living;
  let art = "";
  if (service === "home") {
    art = `
      <path d="M44 150V74H196V150" class="wall" />
      <path d="M30 78L120 22L210 78" class="wall" />
      <path d="M44 112H196" class="heavy" />
      <path d="M62 84h30v20h-30zM77 84v20M148 84h30v20h-30zM163 84v20M62 122h30v20h-30zM77 122v20" />
      <path d="M150 150v-30h24v30M168 136h2" class="heavy" />
      <path d="M150 40V26h14v23" />`;
  } else if (service === "commercial") {
    art = `<path d="M62 150V44H178V150" class="wall" /><path d="M56 44H184" class="heavy" />${rooms.commercial(62, 46, 116, 104)}`;
  } else if (service === "addition") {
    art = `<path d="M24 150V40H92V150" class="wall" /><path d="M92 72H222M214 72V150" class="wall proposed" />${rooms.addition(94, 72, 118, 78)}<path d="M40 60h36v30h-36zM58 60v30" class="fine" />`;
  } else if (service === "basement") {
    art = `<path d="M22 54H218" class="heavy" /><path d="M30 54V150H210V54" class="wall" />${rooms.basement(36, 60, 168, 90)}`;
  } else {
    art = `<path d="M34 150V34H206V150" class="wall" /><path d="M34 34H206" class="heavy" />${draw(40, 40, 160, 110)}`;
  }
  return `
    <svg class="vignette ${className}" viewBox="0 0 240 170" aria-hidden="true" focusable="false">
      <rect width="240" height="170" class="sheet" />
      <path d="M10 150H230" class="heavy" />
      ${art}
    </svg>`;
}

// ---------------------------------------------------------------------------
// Material boards: a small, unique composition of finishes for each project
// (tile, wood, paint, metal), generated from the project's id.
// ---------------------------------------------------------------------------

function hash(text) {
  let value = 2166136261;
  for (const char of text) {
    value ^= char.charCodeAt(0);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tiles = ["#ece6da", "#cdd8cc", "#3c4954", "#c7a086", "#2e4a62", "#d7d2c8", "#8ea3a0", "#f1ece3", "#b9c4cc", "#5d6f5e"];
const woods = ["#dbb98d", "#b98b5e", "#8a5a3b", "#e6d2ac", "#6f4a34", "#c9a074"];
const paints = ["#f3efe6", "#dfe6e2", "#c8d5df", "#e9dac6", "#2f3a45", "#a9b7a4", "#d9c4b8", "#f0e2c8"];
const metals = ["#c7a24c", "#2b2f33", "#b9bdc3", "#9a6b4b"];

const isDark = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 120;
};

// Picks a colour from the finish names when they mention a known material,
// so the board matches the list printed beside it.
function fromNames(names, table) {
  const text = names.join(" ").toLowerCase();
  const hit = table.find(([words]) => words.some((word) => text.includes(word)));
  return hit ? hit[1] : null;
}

const woodWords = [
  [["walnut"], "#7a5236"], [["smoked", "reclaimed fir", "douglas fir", "fir "], "#b9824f"], [["cedar", "teak"], "#b7774a"],
  [["cork"], "#b98b5e"], [["maple", "birch", "ash", "plywood"], "#e6d2ac"], [["oak", "butcher"], "#dbb98d"],
];
const metalWords = [
  [["brass"], "#c7a24c"], [["black", "iron", "blackened"], "#2b2f33"], [["bronze", "copper"], "#9a6b4b"],
  [["nickel", "chrome", "stainless", "steel", "zinc", "aluminium"], "#b9bdc3"],
];
const tileWords = [
  [["soapstone", "slate", "charred", "blackened"], "#3c4954"], [["green"], "#5d6f5e"], [["brick", "terracotta", "quarry", "encaustic", "cement tile"], "#c7a086"],
  [["concrete"], "#b9c4cc"], [["marble", "quartz", "calacatta", "porcelain", "plaster", "limestone"], "#f1ece3"],
];

// Rotates through a list by seed and position, so one contractor's projects differ.
const rotate = (seed, index, list, salt) => list[(hash(`${seed.replace(/-\d+$/, "")}|${salt}`) + index * 3) % list.length];

/** The four finish colours of a project, taken from its finish names where they name a known material. */
export function finishPalette(seed, names = [], index = 0) {
  return {
    tile: fromNames(names, tileWords) || rotate(seed, index, tiles, "tile"),
    wood: fromNames(names, woodWords) || rotate(seed, index, woods, "wood"),
    paint: rotate(seed, index, paints, "paint"),
    metal: fromNames(names, metalWords) || rotate(seed, index, metals, "metal"),
  };
}

export function finishBoard(seed, names = [], index = 0) {
  const next = random(hash(seed));
  const text = names.join(" ").toLowerCase();
  const pick = (list, salt) => rotate(seed, index, list, salt);
  const id = `fb-${hash(seed).toString(36)}`;
  const { tile, wood, paint, metal } = finishPalette(seed, names, index);
  const grout = isDark(tile) ? "rgba(255,255,255,0.34)" : "rgba(22,32,46,0.26)";
  const line = `fill="none" stroke="${grout}" stroke-width="1.4"`;
  const patterns = {
    stack: `<pattern id="${id}" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" ${line}/></pattern>`,
    brick: `<pattern id="${id}" width="40" height="30" patternUnits="userSpaceOnUse"><path d="M0 0H40M0 15H40M0 0V15M20 15V30" ${line}/></pattern>`,
    herringbone: `<pattern id="${id}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H30M0 15H15M15 0V30M0 15V30" ${line}/></pattern>`,
    diamond: `<pattern id="${id}" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M22 0H0V22" ${line}/></pattern>`,
    plank: `<pattern id="${id}" width="14" height="70" patternUnits="userSpaceOnUse"><path d="M0 0V70M0 0H14" ${line}/></pattern>`,
  };
  let kind = pick(["stack", "brick", "herringbone", "diamond", "plank", "terrazzo", "slab"], "kind");
  if (text.includes("terrazzo")) kind = "terrazzo";
  else if (/slab|marble|quartz|concrete|plaster|soapstone|solid-surface|stainless counter|zinc/.test(text)) kind = "slab";
  else if (/subway|brick/.test(text)) kind = "brick";
  else if (/herringbone/.test(text)) kind = "herringbone";
  let surface = "";
  if (patterns[kind]) {
    surface = `<defs>${patterns[kind]}</defs><rect x="16" y="16" width="150" height="168" fill="url(#${id})"/>`;
  } else if (kind === "terrazzo") {
    const chips = [];
    for (let i = 0; i < 46; i += 1) {
      const cx = 22 + next() * 138;
      const cy = 22 + next() * 156;
      const r = 2 + next() * 5;
      const colour = [wood, paint, metal, "#ffffff", "#7d8794"][Math.floor(next() * 5)];
      chips.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r)}" ry="${f(r * (0.5 + next() * 0.5))}" transform="rotate(${Math.round(next() * 180)} ${f(cx)} ${f(cy)})" fill="${colour}" opacity="0.85"/>`);
    }
    surface = chips.join("");
  } else {
    // A stone or plaster slab: plain, with a few soft veins.
    const veins = [];
    for (let i = 0; i < 4; i += 1) {
      const y = 30 + next() * 130;
      veins.push(`<path d="M16 ${f(y)}C${f(50 + next() * 20)} ${f(y - 22 + next() * 44)} ${f(110 + next() * 20)} ${f(y - 22 + next() * 44)} 166 ${f(y - 16 + next() * 32)}" fill="none" stroke="${grout}" stroke-width="${f(0.8 + next() * 1.4)}"/>`);
    }
    surface = veins.join("");
  }
  const grain = [];
  for (let i = 0; i < 6; i += 1) {
    const y = 22 + i * 12 + next() * 5;
    grain.push(`<path d="M178 ${f(y)}C${f(205 + next() * 20)} ${f(y - 4 + next() * 8)} ${f(250 + next() * 20)} ${f(y - 4 + next() * 8)} 304 ${f(y + next() * 4 - 2)}" fill="none" stroke="rgba(22,32,46,0.2)" stroke-width="1"/>`);
  }
  return `
    <svg class="finish-board" viewBox="0 0 320 200" aria-hidden="true" focusable="false">
      <rect width="320" height="200" fill="#f5f2ec"/>
      <rect x="16" y="16" width="150" height="168" fill="${tile}"/>
      ${surface}
      <rect x="16" y="16" width="150" height="168" fill="none" stroke="rgba(22,32,46,0.35)"/>
      <rect x="178" y="16" width="126" height="78" fill="${wood}"/>
      ${grain.join("")}
      <rect x="178" y="16" width="126" height="78" fill="none" stroke="rgba(22,32,46,0.35)"/>
      <rect x="178" y="106" width="58" height="78" fill="${paint}" stroke="rgba(22,32,46,0.35)"/>
      <circle cx="274" cy="145" r="30" fill="${metal}" stroke="rgba(22,32,46,0.35)"/>
      <path d="M254 136a22 22 0 0 1 26 -12" fill="none" stroke="${isDark(metal) ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.6)"}" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
}


// ---------------------------------------------------------------------------
// Small drawings for the three features on the home page.
// ---------------------------------------------------------------------------

const featureDrawings = {
  // Two speech bubbles facing each other, each holding a row of stars.
  reviews: `
    <path d="M26 34h112v62H76l-22 20V96H26z" class="wall" />
    <path d="M102 74h112v62h-28v20l-22-20h-62z" class="wall fill-sheet" />
    <path d="M48 58l5 10 11 1.6-8 7.8 1.9 11L48 83l-9.9 5.4 1.9-11-8-7.8 11-1.6zM84 58l5 10 11 1.6-8 7.8 1.9 11L84 83l-9.9 5.4 1.9-11-8-7.8 11-1.6z" class="accent" />
    <path d="M128 98l5 10 11 1.6-8 7.8 1.9 11-9.9-5.4-9.9 5.4 1.9-11-8-7.8 11-1.6zM164 98l5 10 11 1.6-8 7.8 1.9 11-9.9-5.4-9.9 5.4 1.9-11-8-7.8 11-1.6z" class="accent" />`,
  // A room drawn as an open box, with an arrow turning around it.
  tour: `
    <path d="M120 30l72 34v64l-72 30-72-30V64z" class="wall" />
    <path d="M48 64l72 30 72-30M120 94v64" class="heavy" />
    <path d="M70 118v-22l22 9v22zM142 123l28-12v-30l-28 12z" class="fine" />
    <path d="M96 122h34v20M108 122v-14h14" />
    <path d="M26 122c0 22 42 40 94 40s94-18 94-40" class="fine dashed" />
    <path d="M214 122l-9 9M214 122l-11-5" class="heavy" />`,
  // A chat bubble with a pencil, and the request it fills in.
  assistant: `
    <path d="M24 30h118v70H74l-24 22v-22H24z" class="wall" />
    <path d="M42 52h82M42 66h82M42 80h46" class="fine" />
    <rect x="136" y="72" width="82" height="76" class="wall fill-sheet" />
    <path d="M150 92h54M150 108h54M150 124h30" class="fine" />
    <path d="M196 126l-9 3 3-9 26-26 6 6z" class="accent" />
    <path d="M150 92l4 4 8-9" class="heavy" />`,
};

/**
 * A framed drawing of a message received: a letter that has come through the
 * door and landed on the mat, marked with a tick. Shown after a message is sent.
 */
export function messageArt() {
  return `
    <svg class="vignette message-art" viewBox="0 0 240 170" aria-hidden="true" focusable="false">
      <rect width="240" height="170" class="sheet" />
      <path d="M96 20h84" class="wall" />
      <path d="M104 20v10h68V20" class="heavy" />
      <path d="M118 44v12M138 38v16M158 44v12" class="fine dashed" />
      <path d="M10 150H230" class="heavy" />
      <path d="M36 150v-8h168v8" class="heavy fill-sheet" />
      <g class="letter">
        <path d="M62 70h116v70H62z" class="wall fill-paper" />
        <path d="M62 70l58 40 58-40" class="heavy" />
        <path d="M62 140l42-37M178 140l-42-37" class="fine" />
      </g>
      <g class="tick">
        <path d="M178 46a22 22 0 1 0 0.01 0z" class="accent" />
        <path d="M168 68l8 8 14-17" class="heavy" />
      </g>
    </svg>`;
}

/** A framed drawing for one of the home page features: "reviews", "tour" or "assistant". */
export function featureArt(kind) {
  return `
    <svg class="vignette feature-art" viewBox="0 0 240 170" aria-hidden="true" focusable="false">
      <rect width="240" height="170" class="sheet" />
      ${featureDrawings[kind] || ""}
    </svg>`;
}
