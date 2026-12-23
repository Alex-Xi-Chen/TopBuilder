// The 3D tour viewer: a renovated room built in code as an architect's model.
// A visitor can turn it, step inside, see it in plan, and switch between
// before and after. Loaded only when a tour is started.
//
//   const tour = await mountTour(container, { scene: "kitchen", seed, palette, notes });
//   tour.setState("before"); tour.setView("inside"); tour.destroy();
//
// Rejects with Error("webgl-unavailable") when the browser cannot draw 3D.
// The container receives three events, each with the new value in `detail`:
// "tour:state" (before or after), "tour:view" (overview, inside or plan) and
// "tour:hotspot" (the id of the note that was opened, or null).
// The rooms, and the notes shown on them, are at the middle of this file.

// three.js r170. The number in the address makes browsers fetch the file again after an upgrade.
import * as THREE from "./vendor/three.module.min.js?r=170";

const INK = "#16202e";
const SHEET = "#eef3f8";
const GRID = "#d3deea";
const BRAND = "#ffad24";
const GLASS = "#bcd9ee";
const DARK = "#3a4654";

const CUT = 1.05; // walls that would hide the room are cut at this height, in metres
const STUB = 0.1; // and the walls nearest the viewer are cut down to this
const EYE = 1.58; // eye height in the inside view
const ORBIT_FOV = 34;
const INSIDE_FOV = 64;
const HOME_POLAR = 0.92; // camera angle from straight above, in the overview
const TAU = Math.PI * 2;

const text = {
  before: "Before",
  after: "After",
  state: "Before or after",
  view: "View",
  views: { overview: "Overview", inside: "Inside", plan: "Plan" },
  stand: "Where to stand",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fullscreen: "Full screen",
  leaveFullscreen: "Leave full screen",
  closeNote: "Close the note",
  hints: { overview: "Drag to turn the model", inside: "Drag to look around", plan: "Drag to turn the plan" },
  states: { before: "before the renovation", after: "after the renovation" },
  label: (room, state, view) =>
    view === "inside"
      ? `3D view from inside ${room}, ${state}. Drag or use the arrow keys to look around.`
      : `3D model of ${room}, ${state}. Drag or use the arrow keys to turn it.`,
};

const icons = {
  fullscreen:
    '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  leave:
    '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M8 3v5H3M17 8h-5V3M12 17v-5h5M3 12h5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function seededRandom(seed) {
  let a = 2166136261;
  for (const char of String(seed)) {
    a ^= char.charCodeAt(0);
    a = Math.imul(a, 16777619);
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;

const blend = (hex, other, amount) => `#${new THREE.Color(hex).lerp(new THREE.Color(other), amount).getHexString()}`;
// The worn look of the "before" finishes, and a lighter tone of a finish for floors.
const tired = (hex, amount = 0.45) => blend(hex, "#b9b4a8", amount);
const tint = (hex, amount = 0.3) => blend(hex, "#ffffff", amount);

// The outline of a set of rectangles that touch but do not overlap: every edge
// with wall on one side only, as [u0, y0, u1, y1], with straight runs joined.
// It lets a wall made of several pieces around its openings be drawn as one.
function outline(rects) {
  const us = [...new Set(rects.flatMap((rect) => [rect[0], rect[1]]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((rect) => [rect[2], rect[3]]))].sort((a, b) => a - b);
  const filled = (i, j) => {
    if (i < 0 || j < 0 || i >= us.length - 1 || j >= ys.length - 1) return false;
    const u = (us[i] + us[i + 1]) / 2;
    const y = (ys[j] + ys[j + 1]) / 2;
    return rects.some((rect) => u > rect[0] && u < rect[1] && y > rect[2] && y < rect[3]);
  };
  const segments = [];
  for (let i = 0; i < us.length; i += 1) {
    let run = null;
    for (let j = 0; j < ys.length - 1; j += 1) {
      if (filled(i - 1, j) !== filled(i, j)) {
        if (run) run[3] = ys[j + 1];
        else run = [us[i], ys[j], us[i], ys[j + 1]];
      } else if (run) {
        segments.push(run);
        run = null;
      }
    }
    if (run) segments.push(run);
  }
  for (let j = 0; j < ys.length; j += 1) {
    let run = null;
    for (let i = 0; i < us.length - 1; i += 1) {
      if (filled(i, j - 1) !== filled(i, j)) {
        if (run) run[2] = us[i + 1];
        else run = [us[i], ys[j], us[i + 1], ys[j]];
      } else if (run) {
        segments.push(run);
        run = null;
      }
    }
    if (run) segments.push(run);
  }
  return segments;
}

// ---------------------------------------------------------------------------
// The model builder. Everything is measured in metres and placed by its lowest
// corner: x across, y up, z from the back wall towards the viewer. Each part
// belongs to a state: "both", "before" or "after".
// ---------------------------------------------------------------------------

class Model {
  constructor(palette) {
    this.root = new THREE.Group();
    const layers = () => {
      const groups = { both: new THREE.Group(), before: new THREE.Group(), after: new THREE.Group() };
      Object.values(groups).forEach((group) => this.root.add(group));
      return groups;
    };
    // When the state changes, solids sink into the floor and rise out of it;
    // floors and ceilings swap half way.
    this.solids = layers();
    this.floors = layers();
    this.ceilings = layers();
    this.walls = [];
    this.hung = []; // groups of things that hang from the ceiling, hidden in the plan
    this.state = "both";
    this.parent = null;
    this.materials = new Map();
    this.edge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.62 });
    this.faint = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.14 });
    this.palette = { wood: "#dbb98d", metal: "#2b2f33", tile: "#ece6da", paint: "#f3efe6", ...palette };
  }

  material(colour, kind = "solid") {
    const key = `${colour}|${kind}`;
    if (!this.materials.has(key)) {
      const made =
        kind === "glass"
          ? new THREE.MeshLambertMaterial({ color: colour, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })
          : kind === "flat"
            ? new THREE.MeshBasicMaterial({ color: colour })
            : new THREE.MeshLambertMaterial({ color: colour });
      this.materials.set(key, made);
    }
    return this.materials.get(key);
  }

  // Runs `build` with every new part belonging to `state`.
  in(state, build) {
    const previous = this.state;
    this.state = state;
    build();
    this.state = previous;
  }

  // Runs `build` with every new part added to `parent`.
  within(parent, build) {
    const previous = this.parent;
    this.parent = parent;
    build();
    this.parent = previous;
  }

  // Parts fixed to a wall: they are shown only while that wall stands at full height.
  on(wall, build) {
    const group = new THREE.Group();
    this.solids[this.state].add(group);
    wall.fixed.push(group);
    this.within(group, build);
  }

  // Parts that hang from the ceiling: left out of the plan view.
  hang(build) {
    const group = new THREE.Group();
    this.solids[this.state].add(group);
    this.hung.push(group);
    this.within(group, build);
  }

  add(object) {
    (this.parent || this.solids[this.state]).add(object);
    return object;
  }

  box(x, y, z, w, h, d, colour, { edges = true, shadow = true, kind = "solid" } = {}) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, this.material(colour, kind));
    mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
    mesh.castShadow = shadow && kind === "solid";
    mesh.receiveShadow = kind === "solid";
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), this.edge));
    return this.add(mesh);
  }

  cylinder(cx, y, cz, radius, h, colour, { edges = true, segments = 20 } = {}) {
    const geometry = new THREE.CylinderGeometry(radius, radius, h, segments);
    const mesh = new THREE.Mesh(geometry, this.material(colour));
    mesh.position.set(cx, y + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 40), this.edge));
    return this.add(mesh);
  }

  lines(points, material = this.edge) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return this.add(new THREE.LineSegments(geometry, material));
  }

  // A floor, optionally with tile joints every `tile` metres.
  floor(x, z, w, d, colour, tile = 0) {
    this.within(this.floors[this.state], () => {
      this.box(x, -0.06, z, w, 0.06, d, colour, { shadow: false });
      if (!tile) return;
      const joints = [];
      for (let u = x + tile; u < x + w - 0.02; u += tile) joints.push(u, 0.003, z, u, 0.003, z + d);
      for (let v = z + tile; v < z + d - 0.02; v += tile) joints.push(x, 0.003, v, x + w, 0.003, v);
      this.lines(joints, this.faint);
    });
  }

  // A ceiling. It is drawn only in the inside view.
  roof(x, z, w, d, height) {
    this.within(this.ceilings[this.state], () => this.box(x, height, z, w, 0.06, d, "#f4f2ec", { kind: "flat", edges: false }));
  }

  // A wall along x ("x") or along z ("z") at position `at`, running `from`..`to`.
  // Its thickness lies on the side `normal` (+1 or -1) points to, which for an
  // outside wall is the side away from the room. Openings are
  // { from, to, sill, head, glass }. `inner` marks a partition inside the room.
  //
  // Three versions are built: full height, cut at counter height, and a low
  // stub. The viewer shows whichever keeps the room visible.
  wall(axis, at, from, to, height, { normal = 1, thickness = 0.16, openings = [], colour = null, inner = false, keep = false } = {}) {
    const paint = colour || this.palette.paint;
    const t0 = normal > 0 ? at : at - thickness;
    const t1 = t0 + thickness;
    // Outside walls along x also fill the corners where they meet the side walls.
    const start = axis === "x" && !inner ? from - thickness : from;
    const end = axis === "x" && !inner ? to + thickness : to;
    const gaps = [...openings].sort((a, b) => a.from - b.from);
    const point = (u, y, t) => (axis === "x" ? [u, y, t] : [t, y, u]);
    const slab = (u0, u1, y0, y1, depth0, depth, shade, options) =>
      axis === "x" ? this.box(u0, y0, depth0, u1 - u0, y1 - y0, depth, shade, options) : this.box(depth0, y0, u0, depth, y1 - y0, u1 - u0, shade, options);

    const build = (limit) => {
      const group = new THREE.Group();
      this.solids[this.state].add(group);
      this.within(group, () => {
        const rects = [];
        const piece = (u0, u1, y0, y1) => {
          const top = Math.min(y1, limit);
          if (u1 - u0 > 0.005 && top - y0 > 0.005) rects.push([u0, u1, y0, top]);
        };
        let cursor = start;
        gaps.forEach((gap) => {
          piece(cursor, gap.from, 0, height);
          piece(gap.from, gap.to, 0, gap.sill || 0);
          piece(gap.from, gap.to, gap.head ?? 2.03, height);
          cursor = gap.to;
        });
        piece(cursor, end, 0, height);
        rects.forEach(([u0, u1, y0, y1]) => slab(u0, u1, y0, y1, t0, thickness, paint, { edges: false }));

        const points = [];
        const corners = new Set();
        outline(rects).forEach(([u0, y0, u1, y1]) => {
          points.push(...point(u0, y0, t0), ...point(u1, y1, t0), ...point(u0, y0, t1), ...point(u1, y1, t1));
          corners.add(`${u0}|${y0}`).add(`${u1}|${y1}`);
        });
        corners.forEach((key) => {
          const [u, y] = key.split("|").map(Number);
          points.push(...point(u, y, t0), ...point(u, y, t1));
        });
        this.lines(points);

        gaps.forEach((gap) => {
          const y0 = gap.sill || 0;
          const y1 = Math.min(gap.head ?? 2.03, limit);
          if (!gap.glass || y1 - y0 < 0.4) return;
          const middle = (t0 + t1) / 2;
          const span = gap.to - gap.from;
          slab(gap.from, gap.to, y0, y1, middle - 0.012, 0.024, GLASS, { kind: "glass", edges: false });
          const bays = Math.max(1, Math.round(span / 1.0));
          for (let index = 0; index <= bays; index += 1) {
            const u = gap.from + ((span - 0.04) * index) / bays;
            slab(u, u + 0.04, y0, y1, middle - 0.03, 0.06, INK, { edges: false, shadow: false });
          }
        });
      });
      return group;
    };

    const record = { full: build(height), mid: build(Math.min(height, CUT)), low: inner ? null : build(STUB), fixed: [], axis, normal, inner, keep };
    this.walls.push(record);
    return record;
  }

  // ---- fittings and furniture -------------------------------------------

  // Base cabinets with a counter, running along `axis`. `upper` is the wall
  // that carries wall cabinets above them, if any.
  cabinets(x, z, length, axis, { fronts, top = "#f4f1ea", depth = 0.6, height = 0.86, upper = null, upperColour = null } = {}) {
    const colour = fronts || this.palette.wood;
    const w = axis === "x" ? length : depth;
    const d = axis === "x" ? depth : length;
    this.box(x, 0.1, z, w, height - 0.1, d, colour);
    this.box(x + 0.03, 0, z + 0.03, w - 0.06, 0.1, d - 0.06, INK, { edges: false });
    this.box(x - 0.01, height, z - 0.01, w + 0.02, 0.04, d + 0.02, top);
    // Door joints every 60 cm or so.
    const doors = Math.max(1, Math.round(length / 0.6));
    const joints = [];
    for (let index = 1; index < doors; index += 1) {
      const offset = (length * index) / doors;
      if (axis === "x") joints.push(x + offset, 0.12, z + d + 0.002, x + offset, height - 0.02, z + d + 0.002);
      else joints.push(x + w + 0.002, 0.12, z + offset, x + w + 0.002, height - 0.02, z + offset);
    }
    if (joints.length) this.lines(joints);
    if (upper) {
      this.on(upper, () => {
        const uw = axis === "x" ? length : 0.34;
        const ud = axis === "x" ? 0.34 : length;
        this.box(x, 1.45, z, uw, 0.72, ud, upperColour || colour);
      });
    }
  }

  fridge(x, z, colour = "#c9ccd1") {
    this.box(x, 0, z, 0.9, 1.8, 0.7, colour);
    this.lines([x + 0.45, 0.05, z + 0.702, x + 0.45, 1.75, z + 0.702]);
  }

  // A range along `axis`; `hood` is the wall that carries its hood, if any.
  range(x, z, axis = "x", hood = null) {
    const w = axis === "x" ? 0.76 : 0.64;
    const d = axis === "x" ? 0.64 : 0.76;
    this.box(x, 0, z, w, 0.9, d, "#3a3f46");
    this.box(x + 0.06, 0.9, z + 0.06, w - 0.12, 0.02, d - 0.12, INK, { edges: false, shadow: false });
    if (hood) this.on(hood, () => this.box(x, 1.62, z, axis === "x" ? w : 0.45, 0.38, axis === "x" ? 0.45 : d, this.palette.metal));
  }

  sink(x, z, w = 0.55, d = 0.42, height = 0.9) {
    this.box(x, height - 0.005, z, w, 0.012, d, "#8d949c", { shadow: false });
    this.cylinder(x + w / 2, height, z + 0.05, 0.018, 0.26, this.palette.metal, { edges: false, segments: 8 });
  }

  // An island with its counter overhanging the front (+z) side, where the stools go.
  island(x, z, length, width, { stools = 3, fronts, top = "#f4f1ea" } = {}) {
    this.box(x + 0.05, 0.1, z + 0.05, length - 0.1, 0.78, width - 0.3, fronts || this.palette.wood);
    this.box(x + 0.08, 0, z + 0.08, length - 0.16, 0.1, width - 0.36, INK, { edges: false });
    this.box(x, 0.88, z, length, 0.05, width, top);
    for (let index = 0; index < stools; index += 1) this.stool(x + (length * (index + 0.5)) / stools, z + width + 0.12);
  }

  stool(cx, cz) {
    this.cylinder(cx, 0.62, cz, 0.17, 0.05, this.palette.wood, { segments: 16 });
    this.cylinder(cx, 0, cz, 0.02, 0.62, this.palette.metal, { edges: false, segments: 8 });
    this.cylinder(cx, 0, cz, 0.14, 0.015, this.palette.metal, { edges: false, segments: 16 });
  }

  pendant(cx, cz, height, drop = 0.75) {
    this.lines([cx, height, cz, cx, height - drop, cz]);
    this.cylinder(cx, height - drop - 0.2, cz, 0.13, 0.2, this.palette.metal, { segments: 16 });
  }

  table(x, z, w, d, { height = 0.74, colour } = {}) {
    const wood = colour || this.palette.wood;
    this.box(x, height - 0.04, z, w, 0.04, d, wood);
    [
      [x + 0.06, z + 0.06],
      [x + w - 0.11, z + 0.06],
      [x + 0.06, z + d - 0.11],
      [x + w - 0.11, z + d - 0.11],
    ].forEach(([lx, lz]) => this.box(lx, 0, lz, 0.05, height - 0.04, 0.05, wood, { edges: false }));
  }

  // A chair with its back on the given side: "n" (back wall), "s", "e" or "w".
  chair(cx, cz, back = "n", colour = "#3f4c60") {
    this.box(cx - 0.21, 0.42, cz - 0.21, 0.42, 0.05, 0.42, colour);
    const backs = { n: [cx - 0.21, cz - 0.21, 0.42, 0.04], s: [cx - 0.21, cz + 0.17, 0.42, 0.04], w: [cx - 0.21, cz - 0.21, 0.04, 0.42], e: [cx + 0.17, cz - 0.21, 0.04, 0.42] };
    const [bx, bz, bw, bd] = backs[back];
    this.box(bx, 0.47, bz, bw, 0.4, bd, colour);
    [
      [cx - 0.19, cz - 0.19],
      [cx + 0.15, cz - 0.19],
      [cx - 0.19, cz + 0.15],
      [cx + 0.15, cz + 0.15],
    ].forEach(([lx, lz]) => this.box(lx, 0, lz, 0.04, 0.42, 0.04, colour, { edges: false }));
  }

  // A sofa with its back on the given side.
  sofa(x, z, w, d, back = "n", colour = "#d9d2c4") {
    this.box(x, 0.12, z, w, 0.3, d, colour);
    const t = 0.2;
    if (back === "n") this.box(x, 0.42, z, w, 0.38, t, colour);
    if (back === "s") this.box(x, 0.42, z + d - t, w, 0.38, t, colour);
    if (back === "w") this.box(x, 0.42, z, t, 0.38, d, colour);
    if (back === "e") this.box(x + w - t, 0.42, z, t, 0.38, d, colour);
    if (back === "n" || back === "s") {
      this.box(x, 0.42, z, 0.18, 0.2, d, colour);
      this.box(x + w - 0.18, 0.42, z, 0.18, 0.2, d, colour);
    } else {
      this.box(x, 0.42, z, w, 0.2, 0.18, colour);
      this.box(x, 0.42, z + d - 0.18, w, 0.2, 0.18, colour);
    }
  }

  rug(x, z, w, d, colour = "#c9d3dc") {
    this.box(x, 0, z, w, 0.015, d, colour, { shadow: false });
  }

  shelves(x, z, w, d, height, colour, levels = 4) {
    this.box(x, 0, z, w, height, d, colour);
    const joints = [];
    for (let index = 1; index < levels; index += 1) {
      const y = (height * index) / levels;
      if (w >= d) joints.push(x + 0.02, y, z + d + 0.002, x + w - 0.02, y, z + d + 0.002);
      else joints.push(x + w + 0.002, y, z + 0.02, x + w + 0.002, y, z + d - 0.02);
    }
    this.lines(joints);
  }

  plant(cx, cz, height = 1.1) {
    this.cylinder(cx, 0, cz, 0.16, 0.3, "#c7a086", { segments: 12 });
    this.cylinder(cx, 0.3, cz, 0.26, height - 0.3, "#6f8f72", { segments: 8 });
  }

  tub(x, z, w, d, colour = "#f7f5f0") {
    this.box(x, 0, z, w, 0.52, d, colour);
    this.box(x + 0.07, 0.3, z + 0.07, w - 0.14, 0.225, d - 0.14, "#dfe6ea", { shadow: false });
  }

  // A toilet against the back wall, facing the viewer.
  toilet(x, z, wallHung = false) {
    const colour = "#f7f5f0";
    if (!wallHung) this.box(x, 0.4, z, 0.4, 0.36, 0.16, colour);
    this.box(x + 0.02, wallHung ? 0.18 : 0, z + (wallHung ? 0 : 0.16), 0.36, wallHung ? 0.22 : 0.4, 0.5, colour);
  }

  vanity(x, z, length, axis, { floating = true, colour, basins = 1, top = "#f4f1ea" } = {}) {
    const depth = 0.5;
    const w = axis === "x" ? length : depth;
    const d = axis === "x" ? depth : length;
    this.box(x, floating ? 0.3 : 0, z, w, floating ? 0.52 : 0.82, d, colour || this.palette.wood);
    this.box(x - 0.01, 0.82, z - 0.01, w + 0.02, 0.04, d + 0.02, top);
    for (let index = 0; index < basins; index += 1) {
      const offset = (length * (index + 0.5)) / basins;
      if (axis === "x") this.sink(x + offset - 0.2, z + 0.08, 0.4, 0.3, 0.866);
      else this.sink(x + 0.08, z + offset - 0.2, 0.3, 0.4, 0.866);
    }
  }

  // Straight stairs that climb in the +x direction from (x, z).
  stairs(x, z, width, { steps = 11, rise = 0.2, run = 0.25, colour } = {}) {
    for (let index = 0; index < steps; index += 1) {
      this.box(x + index * run, index * rise, z, (steps - index) * run, rise, width, colour || this.palette.wood);
    }
  }
}

// ---------------------------------------------------------------------------
// The rooms. Each one builds its model and returns its size, the notes shown
// on it (`at` is the point a note is pinned to), and the places a visitor can
// stand in the inside view (`at` and `look` are floor positions [x, z]).
// ---------------------------------------------------------------------------

const scenes = {
  kitchen(m, random) {
    const w = 6.6 + random() * 0.6;
    const d = 4.5 + random() * 0.5;
    const h = 2.6;
    const t = 0.24;
    const split = w - 2.6; // where the wall between the kitchen and the dining room stood
    const stools = 3 + Math.floor(random() * 2);
    const floor = tint(m.palette.wood, 0.35);
    const oldFronts = tired("#d8c39a", 0.3);
    const oldTop = "#cfc7b6";

    const back = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t });
    m.wall("z", w, 0, d, h, { thickness: t, openings: [{ from: 0.5, to: 1.45 }] });
    m.roof(-t, -t, w + 2 * t, d + 2 * t, h);

    m.in("before", () => {
      m.floor(0, 0, split, d, "#cdbf9f", 0.3);
      m.floor(split, 0, w - split, d, tired(floor, 0.3));
      m.wall("z", 0, 0, d, h, { normal: -1, thickness: t, openings: [{ from: 1.7, to: 2.6, sill: 1.05, head: 2.05, glass: true }] });
      m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: 1.4, to: 2.6, sill: 0.95, head: 2.05, glass: true }] });
      // The wall that came out, with its doorway.
      m.wall("z", split, 0, d, h, { thickness: 0.14, inner: true, openings: [{ from: d - 1.5, to: d - 0.6 }] });
      m.cabinets(0.02, 0.02, 2.4, "x", { fronts: oldFronts, top: oldTop, upper: back });
      m.fridge(2.5, 0.02, "#d8d4c8");
      m.cabinets(0.02, 0.66, 1.9, "z", { fronts: oldFronts, top: oldTop });
      m.sink(0.1, 1.2, 0.42, 0.55);
      // The old range stood against the wall that came out.
      m.range(split - 0.66, 1.0, "z");
      m.table(w - 1.75, 1.9, 0.9, 1.3, { colour: tired("#8a5a3b", 0.3) });
      m.chair(w - 2.0, 2.55, "w", "#8b8f96");
      m.chair(w - 0.6, 2.55, "e", "#8b8f96");
    });

    m.in("after", () => {
      m.floor(0, 0, w, d, floor);
      m.wall("z", 0, 0, d, h, { normal: -1, thickness: t, openings: [{ from: 1.3, to: 3.1, sill: 1.05, head: 2.1, glass: true }] });
      m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: 0.9, to: 3.9, head: 2.2, glass: true }] });
      // The beam that replaced the wall.
      m.hang(() => m.box(split, h - 0.24, 0, 0.14, 0.24, d, BRAND));
      m.fridge(0.02, 0.02);
      m.cabinets(0.95, 0.02, 1.25, "x", { upper: back });
      m.range(2.2, 0.02, "x", back);
      m.cabinets(2.96, 0.02, 1.4, "x", { upper: back });
      m.cabinets(0.02, 0.74, 2.7, "z");
      m.sink(0.1, 1.9, 0.42, 0.56);
      m.island(1.5, 2.2, 2.3, 1.0, { stools, fronts: DARK });
      m.hang(() => [0.2, 0.5, 0.8].forEach((part) => m.pendant(1.5 + 2.3 * part, 2.7, h)));
      m.table(w - 1.6, 1.9, 0.9, 1.8);
      [2.3, 3.3].forEach((cz) => {
        m.chair(w - 1.88, cz, "w");
        m.chair(w - 0.42, cz, "e");
      });
      m.hang(() => m.pendant(w - 1.15, 2.8, h, 0.9));
      m.plant(w - 0.45, d - 0.45);
    });

    return {
      w,
      d,
      h,
      name: "a kitchen",
      hotspots: [
        { id: "wall", at: [split + 0.07, h - 0.12, d * 0.7], title: "Wall removed", text: "The wall between the kitchen and the dining room came out. A beam at the ceiling now carries the floor above." },
        { id: "island", at: [2.65, 1.0, 2.7], title: "Island", text: `The island adds 2.3 metres of counter and seats ${stools}, with room to walk all the way around it.` },
        { id: "range", at: [2.58, 1.25, 0.35], title: "Range on the outside wall", text: "The range moved to the outside wall, so the hood vents straight outdoors instead of through a long duct." },
        { id: "door", at: [2.4, 1.2, d], title: "Sliding door to the garden", text: "A wide sliding door replaced the old window and brings daylight to the middle of the room." },
        { id: "sink", at: [0.32, 1.0, 2.18], title: "Sink under the window", text: "The sink sits under a wider window, with the fridge a few steps away along the same counter." },
      ],
      stands: [
        { name: "From the doorway", at: [w - 0.75, 1.0], look: [1.8, 2.8] },
        { name: "At the island", at: [2.65, 4.0], look: [2.6, 0.3] },
        { name: "By the sink", at: [1.1, 1.5], look: [w - 1.2, 3.0] },
      ],
    };
  },

  bathroom(m, random) {
    const w = 2.9 + random() * 0.4;
    const d = 2.7 + random() * 0.3;
    const h = 2.4;
    const t = 0.16;
    const { tile, metal } = m.palette;

    const back = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t, openings: [{ from: w - 1.15, to: w - 0.45, sill: 1.3, head: 2.0, glass: true }] });
    const left = m.wall("z", 0, 0, d, h, { normal: -1, thickness: t });
    const right = m.wall("z", w, 0, d, h, { thickness: t });
    m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: w - 1.05, to: w - 0.25 }] });
    m.roof(-t, -t, w + 2 * t, d + 2 * t, h);

    m.in("before", () => {
      m.floor(0, 0, w, d, "#d6cbb3", 0.3);
      m.tub(0.02, 0.02, 1.52, 0.76, "#ece7da");
      m.box(0.02, 1.95, 0.8, 1.52, 0.025, 0.025, "#8d949c", { edges: false }); // curtain rail
      m.toilet(1.75, 0.02);
      m.vanity(0.02, 1.3, 0.7, "z", { floating: false, colour: tired("#b98b5e", 0.35), top: "#d8d2c4" });
      m.on(left, () => m.box(0.005, 1.15, 1.35, 0.02, 0.6, 0.6, GLASS, { kind: "glass" }));
    });

    m.in("after", () => {
      m.floor(0, 0, w, d, tile, 0.6);
      // The shower: floor level with the room, a drain along its edge, one glass panel.
      m.box(0.02, 0.001, 0.02, 1.5, 0.012, 0.95, tired(tile, 0.3), { shadow: false });
      m.box(0.02, 0.013, 0.9, 1.5, 0.004, 0.05, "#7b838c", { edges: false, shadow: false });
      m.box(0.02, 0, 0.965, 1.0, 2.0, 0.012, GLASS, { kind: "glass" });
      m.box(0.02, 0, 0.02, 0.4, 0.45, 0.93, tile); // bench
      m.on(back, () => {
        m.box(0.95, 1.1, 0, 0.45, 0.32, 0.015, DARK, { shadow: false }); // niche
        m.box(0.69, 2.0, 0, 0.03, 0.03, 0.22, metal, { edges: false });
        m.cylinder(0.705, 1.97, 0.22, 0.11, 0.02, metal, { segments: 16 });
      });
      m.toilet(1.85, 0.02, true);
      m.vanity(0.02, 1.15, 1.45, "z", { basins: 2 });
      m.on(left, () => {
        m.box(0.005, 1.1, 1.2, 0.02, 0.8, 1.35, GLASS, { kind: "glass" }); // mirror
        [1.08, 2.67].forEach((cz) => m.cylinder(0.06, 1.72, cz, 0.035, 0.2, metal, { segments: 10 }));
      });
      m.on(right, () => m.box(w - 0.05, 1.15, 0.9, 0.03, 0.03, 0.6, metal, { edges: false })); // towel rail
    });

    return {
      w,
      d,
      h,
      name: "a bathroom",
      hotspots: [
        { id: "shower", at: [0.75, 1.0, 0.5], title: "Tub out, shower in", text: "The tub nobody used gave way to a walk-in shower with a bench along one side." },
        { id: "curbless", at: [1.25, 0.15, 0.95], title: "No step at the shower", text: "The shower floor runs level with the room and slopes to a drain along its edge, behind a single glass panel." },
        { id: "niche", at: [1.17, 1.26, 0.03], title: "Niche in the wall", text: "A recess between the studs holds bottles, so nothing sits on the floor or hangs from the taps." },
        { id: "vanity", at: [0.3, 0.95, 1.9], title: "Double vanity", text: "A wall-hung vanity with two basins replaced the single one. The floor underneath stays clear and easy to clean." },
      ],
      stands: [
        { name: "From the door", at: [w - 0.65, d - 0.4], look: [0.5, 0.6] },
        { name: "By the window", at: [w - 0.75, 1.0], look: [0.2, 2.0] },
      ],
    };
  },

  basement(m, random) {
    const w = 7.2 + random() * 0.8;
    const d = 5.0 + random() * 0.4;
    const h = 2.25;
    const t = 0.28;
    const util = w - 2.0; // the utility room starts here
    const line = 2.0; // the beam, its posts and the main duct run along this line
    const posts = [util * 0.36, util * 0.72];
    const stairsAt = w - 3.05;
    const { paint } = m.palette;
    const floor = tint(m.palette.wood, 0.2);
    const crate = tired("#8a5a3b", 0.45);

    const shell = (colour, window) => {
      const back = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t, colour, openings: [window] });
      const left = m.wall("z", 0, 0, d, h, { normal: -1, thickness: t, colour });
      m.wall("z", w, 0, d, h, { thickness: t, colour });
      m.wall("x", d, 0, w, h, { thickness: t, colour });
      return { back, left };
    };

    m.roof(-t, -t, w + 2 * t, d + 2 * t, h);
    m.stairs(stairsAt, d - 1.05, 0.95, { colour: "#c9b38e" });
    // The furnace and the water heater stay where they were.
    m.box(w - 1.5, 0, 0.3, 0.6, 1.4, 0.7, "#a7adb3");
    m.cylinder(w - 0.5, 0, 0.6, 0.26, 1.5, "#d8d4c8", { segments: 16 });

    m.in("before", () => {
      m.floor(0, 0, w, d, "#b9bcbd");
      shell("#c9c6bf", { from: 1.6, to: 2.4, sill: 1.6, head: 2.0, glass: true });
      posts.forEach((x) => m.cylinder(x, 0, line, 0.05, h, "#7b838c", { edges: false, segments: 10 }));
      m.hang(() => m.box(0.2, h - 0.34, line - 0.25, util - 0.4, 0.3, 0.5, "#a7adb3"));
      m.box(0.3, 0, 0.3, 1.1, 0.45, 0.6, crate);
      m.box(0.45, 0.45, 0.35, 0.7, 0.4, 0.5, crate);
      m.box(1.6, 0, 0.3, 0.7, 0.9, 0.5, crate);
      m.shelves(0.02, 2.9, 0.45, 1.6, 1.8, "#8d949c", 4);
    });

    m.in("after", () => {
      m.floor(0, 0, w, d, floor);
      const { back } = shell(paint, { from: 1.2, to: 2.5, sill: 0.95, head: 2.0, glass: true });
      // The utility room, closed off.
      m.wall("z", util, 0, d - 1.3, h, { normal: -1, thickness: 0.12, inner: true, openings: [{ from: 1.6, to: 2.4 }] });
      m.wall("x", d - 1.3, util, w, h, { normal: -1, thickness: 0.12, inner: true });
      // The duct boxed in, and the two posts with it.
      m.hang(() => m.box(0, h - 0.4, line - 0.35, util - 0.12, 0.4, 0.7, paint));
      posts.forEach((x) => m.box(x - 0.11, 0, line - 0.11, 0.22, h - 0.4, 0.22, paint));
      // Media wall and seating.
      m.shelves(0.02, 2.7, 0.38, d - 3.0, 1.9, DARK, 4);
      m.box(0.41, 0.85, 2.7 + (d - 3.0) / 2 - 0.65, 0.04, 0.75, 1.3, "#1c232d");
      m.rug(0.9, 2.7, 1.8, d - 3.1);
      m.sofa(2.7, 2.75, 0.95, d - 3.1, "e");
      m.table(1.45, 3.1, 0.7, 1.1, { height: 0.4 });
      // Kitchenette, and a table under the new window.
      m.cabinets(2.9, 0.02, 1.8, "x", { fronts: DARK, upper: back });
      m.sink(3.6, 0.1, 0.42, 0.36);
      m.table(0.9, 0.55, 1.2, 0.7);
      m.chair(1.5, 0.3, "n");
      m.chair(1.5, 1.5, "s");
      m.plant(0.45, 2.25);
    });

    return {
      w,
      d,
      h,
      name: "a basement",
      hotspots: [
        { id: "window", at: [1.85, 1.5, 0], title: "Egress window", text: "The small window was enlarged to one a person can climb out of, which a basement bedroom or apartment needs." },
        { id: "bulkhead", at: [util * 0.5, h - 0.2, line], title: "Duct boxed in", text: "The main duct and the two posts are boxed in along one line, so the rest of the ceiling keeps its full height." },
        { id: "utility", at: [util - 0.06, 1.3, 2.0], title: "Utility room closed off", text: "The furnace and the water heater sit behind a partition with a door, with the clearances they need." },
        { id: "floor", at: [3.9, 0.05, 3.3], title: "Warm floor", text: "An insulated subfloor went down before the finished floor, so it is warm underfoot and stays dry." },
        { id: "media", at: [0.4, 1.3, 2.7 + (d - 3.0) / 2], title: "Media wall", text: "Storage and the screen share one built-in wall, which leaves the middle of the room open." },
      ],
      stands: [
        { name: "From the stairs", at: [Math.max(stairsAt - 0.5, 4.05), d - 0.6], look: [0.5, 2.6] },
        { name: "By the sofa", at: [2.42, 3.7], look: [0.2, 3.7] },
        { name: "At the kitchenette", at: [3.8, 1.2], look: [1.3, 4.0] },
      ],
    };
  },

  addition(m, random) {
    const w = 6.2 + random() * 0.6;
    const old = 2.2; // depth of the strip of the existing house that is shown
    const out = 4.2 + random() * 0.5; // how far the addition reaches
    const d = old + out;
    const h = 2.7;
    const t = 0.24;
    const cx = w / 2;
    const floor = tint(m.palette.wood, 0.25);
    const deck = tired("#b7774a", 0.3);

    m.floor(0, 0, w, old, "#d9c7a8");
    const back = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t });
    m.wall("z", 0, 0, old, h, { normal: -1, thickness: t });
    m.wall("z", w, 0, old, h, { thickness: t });
    m.roof(-t, -t, w + 2 * t, old + t, h);
    m.cabinets(0.02, 0.02, 3.2, "x", { upper: back });
    m.fridge(3.3, 0.02);

    m.in("before", () => {
      // The old back wall, with a deck behind it.
      m.wall("x", old, 0, w, h, { thickness: t, openings: [{ from: 0.9, to: 2.1, sill: 0.95, head: 2.05, glass: true }, { from: w - 1.7, to: w - 0.8, glass: true }] });
      m.box(w - 3.4, -0.2, old + t, 3.2, 0.18, 2.6, deck);
      m.box(w - 3.4, 0.86, old + t + 2.55, 3.2, 0.05, 0.05, deck, { edges: false });
      for (let x = w - 3.4; x < w - 0.15; x += 0.63) m.box(x, -0.02, old + t + 2.55, 0.05, 0.88, 0.05, deck, { edges: false });
      m.table(w - 2.7, old + 1.0, 1.1, 0.7, { colour: tired("#8a5a3b", 0.4) });
      m.chair(w - 2.15, old + 0.75, "n", "#8b8f96");
      m.chair(w - 2.15, old + 1.95, "s", "#8b8f96");
    });

    m.in("after", () => {
      m.floor(0, old, w, out, floor);
      // What is left of the old back wall, and the beam over the opening.
      m.wall("x", old, 0, 0.9, h, { thickness: t, inner: true, keep: true });
      m.wall("x", old, w - 0.9, w, h, { thickness: t, inner: true, keep: true });
      m.hang(() => m.box(0.9, h - 0.3, old, w - 1.8, 0.3, t, BRAND));
      m.wall("z", 0, old, d, h, { normal: -1, thickness: t, openings: [{ from: old + 1.2, to: old + 2.6, sill: 0.9, head: 2.1, glass: true }] });
      m.wall("z", w, old, d, h, { thickness: t });
      m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: 0.5, to: w - 0.5, head: 2.4, glass: true }] });
      m.roof(-t, old, w + 2 * t, out + t, h);
      m.table(cx - 1.1, old + 1.4, 2.2, 1.0);
      [-0.7, 0, 0.7].forEach((offset) => {
        m.chair(cx + offset, old + 1.15, "n");
        m.chair(cx + offset, old + 2.65, "s");
      });
      m.hang(() => [-0.5, 0.5].forEach((offset) => m.pendant(cx + offset, old + 1.9, h, 0.9)));
      m.sofa(0.3, d - 2.6, 0.9, 2.0, "w");
      m.rug(0.25, d - 2.75, 1.7, 2.3);
      m.shelves(w - 0.42, old + 0.9, 0.4, 1.8, 0.85, DARK, 2);
      m.plant(w - 0.5, d - 0.55, 1.4);
      // The new foundation shows as a band under the addition.
      m.box(-t, -0.5, old + t, w + 2 * t, 0.44, out, "#a7adb3", { shadow: false });
    });

    return {
      w,
      d,
      h,
      name: "a rear addition",
      hotspots: [
        { id: "opening", at: [cx, h - 0.15, old + 0.12], title: "Back wall opened", text: "Most of the old back wall came out. A beam over the opening carries the storey above, so the kitchen and the new room read as one." },
        { id: "glass", at: [cx, 1.3, d], title: "Wall of glass", text: "The new end wall is glazed almost from corner to corner and faces the garden." },
        { id: "footing", at: [w + 0.1, -0.25, old + out * 0.6], title: "New foundation", text: "The addition sits on its own foundation, taken below the frost line and tied to the house." },
        { id: "table", at: [cx, 0.85, old + 1.9], title: "Room for a real table", text: "The old kitchen had no place to eat. The new room seats six with space to walk around the table." },
      ],
      stands: [
        { name: "From the kitchen", at: [cx + 1.4, 1.1], look: [1.2, d - 0.5] },
        { name: "From the garden end", at: [w - 1.1, d - 0.9], look: [1.5, old + 0.6] },
      ],
    };
  },

  cafe(m, random) {
    const w = 5.2 + random() * 0.6;
    const d = 8.2 + random() * 0.8;
    const h = 3.1;
    const t = 0.22;
    const back = 2.0; // depth of the prep room and the washroom at the rear
    const bar = back + 0.6; // where the back bar starts
    const half = w / 2;
    const { wood, tile, metal } = m.palette;
    const top = "#f4f1ea";
    const bench = back + 1.0;
    const benchLength = d - bench - 1.1;
    const tables = Math.floor(benchLength / 1.3);

    const rear = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t });
    const left = m.wall("z", 0, 0, d, h, { normal: -1, thickness: t });
    m.wall("z", w, 0, d, h, { thickness: t });
    m.wall("x", d, 0, w, h, {
      thickness: t,
      openings: [
        { from: 0.3, to: 1.6, sill: 0.5, head: 2.6, glass: true },
        { from: 1.9, to: 2.9, head: 2.2, glass: true },
        { from: 3.2, to: w - 0.3, sill: 0.5, head: 2.6, glass: true },
      ],
    });
    m.roof(-t, -t, w + 2 * t, d + 2 * t, h);

    m.in("before", () => {
      m.floor(0, 0, w, d, "#bfc1c0");
      m.wall("x", 3.4, 0, w - 1.2, h, { thickness: 0.1, inner: true, colour: "#d3cfc6" });
      m.box(0.3, 0, 0.3, 1.4, 0.8, 0.6, tired("#8a5a3b", 0.5));
      m.box(w - 1.1, 0, 5.0, 0.8, 0.5, 1.2, tired("#8a5a3b", 0.5));
      m.box(w - 1.0, 0.5, 5.2, 0.6, 0.4, 0.8, tired("#8a5a3b", 0.5));
    });

    m.in("after", () => {
      m.floor(0, 0, w, d, tile, 0.6);
      // Rear: the prep room behind the bar, and the washroom.
      m.wall("x", back, 0, w, h, { thickness: 0.12, inner: true, openings: [{ from: 0.55, to: 1.45 }, { from: w - 1.45, to: w - 0.5 }] });
      m.wall("z", half, 0, back, h, { thickness: 0.12, inner: true });
      m.cabinets(0.1, 0.02, half - 0.25, "x", { fronts: "#c9ccd1", top: "#b9bdc3" });
      m.sink(0.4, 0.1, 0.5, 0.4);
      m.toilet(w - 1.05, 0.02);
      m.vanity(w - 0.52, 1.05, 0.6, "z");
      m.on(rear, () => m.box(w - 1.95, 0.85, 0, 0.7, 0.04, 0.06, metal, { edges: false })); // grab bar
      // The back bar along the wall, and the counter that faces the room.
      m.cabinets(0.02, bar, 3.4, "z", { fronts: wood, top });
      m.sink(0.1, bar + 0.3, 0.4, 0.42);
      m.box(0.1, 0.9, bar + 1.4, 0.45, 0.42, 0.6, metal); // espresso machine
      m.on(left, () => {
        m.box(0, 1.5, bar + 0.2, 0.26, 0.04, 3.0, wood);
        m.box(0, 1.9, bar + 0.2, 0.26, 0.04, 3.0, wood);
      });
      m.cabinets(1.55, bar + 0.6, 2.8, "z", { fronts: wood, top, depth: 0.65, height: 0.95 });
      m.cabinets(0.64, bar + 3.4, 1.56, "x", { fronts: wood, top, depth: 0.65, height: 0.95 });
      m.box(1.63, 0.99, bar + 2.2, 0.5, 0.4, 1.0, GLASS, { kind: "glass" }); // pastry case
      m.box(1.7, 0.99, bar + 1.0, 0.3, 0.28, 0.35, DARK); // till
      m.hang(() => [0.2, 0.5, 0.8].forEach((part) => m.pendant(1.87, bar + 0.6 + 2.8 * part, h, 1.0)));
      // A bench along the other wall, with small tables.
      m.box(w - 0.5, 0, bench, 0.48, 0.45, benchLength, wood);
      m.box(w - 0.12, 0.45, bench, 0.1, 0.45, benchLength, "#3f4c60");
      for (let index = 0; index < tables; index += 1) {
        const tz = bench + 0.3 + index * 1.3;
        m.table(w - 1.2, tz, 0.6, 0.6, { colour: top });
        m.chair(w - 1.5, tz + 0.3, "w");
      }
      m.plant(w - 0.45, d - 0.5, 1.5);
    });

    return {
      w,
      d,
      h,
      name: "a cafe",
      hotspots: [
        { id: "counter", at: [1.87, 1.2, bar + 2.7], title: "Counter faces the door", text: "Customers see the counter and the pastry case as they walk in, and the line forms away from the tables." },
        { id: "bench", at: [w - 0.3, 0.8, bench + benchLength * 0.5], title: "Bench seating", text: "One long bench along the wall fits more seats into a narrow room than loose chairs would." },
        { id: "washroom", at: [w - 1.0, 1.2, back], title: "Accessible washroom", text: "The washroom has a wide door, a grab bar and room to turn a wheelchair, which a new food premises has to provide." },
        { id: "sink", at: [0.3, 1.05, bar + 0.5], title: "Hand sink at the bar", text: "A separate hand sink sits within reach of the staff, as public health inspectors expect." },
      ],
      stands: [
        { name: "From the door", at: [2.4, d - 0.7], look: [1.9, back + 1.0] },
        { name: "Behind the counter", at: [1.08, bar + 1.8], look: [w - 0.6, d - 1.6] },
        { name: "By the tables", at: [2.9, back + 1.8], look: [0.8, d - 2.4] },
      ],
    };
  },

  home(m, random) {
    const w = 8.4 + random() * 0.8;
    const d = 5.0 + random() * 0.5;
    const h = 2.6;
    const t = 0.24;
    const a = w * 0.38; // the old wall between the living room and the dining room
    const b = w * 0.68; // the old wall between the dining room and the kitchen
    const mid = (a + b) / 2;
    const islandLength = w - b - 1.15;
    const floor = tint(m.palette.wood, 0.25);
    const grey = "#8b8f96";

    const back = m.wall("x", 0, 0, w, h, { normal: -1, thickness: t, openings: [{ from: 0.9, to: 2.3, sill: 0.9, head: 2.1, glass: true }] });
    m.wall("z", 0, 0, d, h, { normal: -1, thickness: t });
    m.wall("z", w, 0, d, h, { thickness: t });
    m.roof(-t, -t, w + 2 * t, d + 2 * t, h);

    m.in("before", () => {
      m.floor(0, 0, w, d, tired("#c9a074", 0.4));
      m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: 1.0, to: 2.0, sill: 0.95, head: 2.05, glass: true }, { from: b + 0.6, to: b + 1.6, sill: 1.05, head: 2.05, glass: true }] });
      m.wall("z", a, 0, d, h, { thickness: 0.14, inner: true, openings: [{ from: 1.9, to: 2.8 }] });
      m.wall("z", b, 0, d, h, { thickness: 0.14, inner: true, openings: [{ from: 1.9, to: 2.8 }] });
      m.sofa(0.5, 3.6, 2.0, 0.9, "s", tired(grey, 0.2));
      m.table(mid - 0.65, 1.9, 1.3, 0.9, { colour: tired("#8a5a3b", 0.35) });
      m.chair(mid, 1.65, "n", grey);
      m.chair(mid, 3.05, "s", grey);
      m.cabinets(b + 0.16, 0.02, w - b - 1.15, "x", { fronts: tired("#d8c39a", 0.3), top: "#cfc7b6", upper: back });
      m.fridge(w - 0.95, 0.02, "#d8d4c8");
    });

    m.in("after", () => {
      m.floor(0, 0, w, d, floor);
      m.wall("x", d, 0, w, h, { thickness: t, openings: [{ from: 0.8, to: 3.0, head: 2.2, glass: true }, { from: b - 0.6, to: w - 0.6, sill: 0.95, head: 2.2, glass: true }] });
      // Two beams where the walls stood.
      m.hang(() => {
        m.box(a, h - 0.24, 0, 0.14, 0.24, d, BRAND);
        m.box(b, h - 0.24, 0, 0.14, 0.24, d, BRAND);
      });
      // Living area.
      m.shelves(0.02, 1.3, 0.38, 2.6, 1.9, DARK, 4);
      m.box(0.41, 0.85, 1.95, 0.04, 0.75, 1.3, "#1c232d");
      m.rug(0.7, 1.4, 1.4, 2.6);
      m.sofa(2.1, 1.45, 0.9, 2.3, "e");
      m.table(1.1, 2.05, 0.6, 1.1, { height: 0.4 });
      m.plant(0.5, 0.5, 1.5);
      // The table in the middle.
      m.table(mid - 0.5, 1.6, 1.0, 2.0);
      [2.1, 3.1].forEach((cz) => {
        m.chair(mid - 0.78, cz, "w");
        m.chair(mid + 0.78, cz, "e");
      });
      m.hang(() => m.pendant(mid, 2.6, h, 0.9));
      // The kitchen at the far end.
      m.cabinets(b + 0.4, 0.02, w - b - 2.15, "x", { upper: back });
      m.range(w - 1.73, 0.02, "x", back);
      m.fridge(w - 0.95, 0.02);
      m.island(b + 0.4, 2.2, islandLength, 1.0, { stools: islandLength > 1.7 ? 3 : 2, fronts: DARK });
      m.hang(() => [0.3, 0.7].forEach((part) => m.pendant(b + 0.4 + islandLength * part, 2.7, h)));
    });

    return {
      w,
      d,
      h,
      name: "the main floor of a house",
      hotspots: [
        { id: "walls", at: [a + 0.07, h - 0.12, d * 0.5], title: "Two walls removed", text: "Three small rooms became one. Two beams at the ceiling carry what the walls used to hold up." },
        { id: "kitchen", at: [b + 0.4 + islandLength / 2, 1.0, 2.7], title: "Kitchen at the far end", text: "The kitchen keeps its plumbing where it was and gains an island that faces the rest of the floor." },
        { id: "dining", at: [mid, 0.85, 2.6], title: "Table in the middle", text: "The dining table sits between the kitchen and the sofa, which is where people gather anyway." },
        { id: "doors", at: [1.9, 1.2, d], title: "Bigger openings at the back", text: "The rear windows were widened, one of them into doors, so daylight reaches the middle of a deep floor." },
      ],
      stands: [
        { name: "From the living room", at: [1.6, 0.9], look: [w - 1.6, 3.3] },
        { name: "At the island", at: [b + 1.2, 4.1], look: [1.5, 1.8] },
        { name: "At the table", at: [mid, 4.3], look: [mid, 0.4] },
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// The viewer
// ---------------------------------------------------------------------------

function element(tag, className, attributes = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

export async function mountTour(container, options = {}) {
  const reducedMotion = options.reducedMotion ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sceneName = Object.prototype.hasOwnProperty.call(scenes, options.scene) ? options.scene : "kitchen";
  const random = seededRandom(`${sceneName}|${options.seed || "tour"}`);

  const canvas = element("canvas", "tour-view", { role: "img", tabindex: "0" });
  // Asking for the context ourselves keeps a browser without 3D quiet: no error in the console.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: "low-power" });
  if (!gl) throw new Error("webgl-unavailable");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  } catch {
    throw new Error("webgl-unavailable");
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // ---- the model, on its drafting-paper ground ---------------------------------
  const model = new Model(options.palette);
  const room = scenes[sceneName](model, random);
  // A project can pin notes of its own to the room's points: { point: [title, text] }.
  const { notes } = options;
  const hotspots = notes ? room.hotspots.filter((spot) => notes[spot.id]).map((spot) => ({ ...spot, title: notes[spot.id][0], text: notes[spot.id][1] })) : room.hotspots;
  const mirrored = random() > 0.5;
  model.root.position.set((mirrored ? room.w : -room.w) / 2, 0, -room.d / 2);
  if (mirrored) model.root.scale.x = -1;
  model.root.updateMatrixWorld(true);
  const toWorld = (x, y, z) => model.root.localToWorld(new THREE.Vector3(x, y, z));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SHEET);
  scene.add(model.root);
  scene.add(new THREE.HemisphereLight("#ffffff", "#dfe6ee", 2.5));
  const reach = Math.max(room.w, room.d);
  const sun = new THREE.DirectionalLight("#fff4e2", 1.3);
  // From the side away from the camera, so shadows fall where they can be seen.
  sun.position.set((mirrored ? 1 : -1) * reach * 0.7, reach * 1.5, reach * 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 });
  sun.shadow.bias = -0.0015;
  sun.shadow.radius = 4;
  scene.add(sun);

  const groundSize = Math.ceil(reach * 3);
  const grid = new THREE.GridHelper(groundSize, groundSize * 2, GRID, GRID);
  grid.position.y = -0.07;
  scene.add(grid);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), new THREE.ShadowMaterial({ opacity: 0.14 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.065;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- where the camera is -------------------------------------------------------
  // Turning and zooming ease `view` towards `goal`. A change of view, or of
  // standing point, is a flight from the camera's pose to the new one.
  const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.05, 200);
  const scratch = new THREE.PerspectiveCamera();
  const target = new THREE.Vector3(0, room.h * 0.3, 0);
  const radius = Math.hypot(room.w, room.d, room.h) / 2;
  const homeAzimuth = mirrored ? -0.62 : 0.62;
  const view = { name: "overview", azimuth: homeAzimuth, polar: HOME_POLAR, zoom: 1, stand: 0, yaw: 0, pitch: 0, fov: INSIDE_FOV };
  const goal = { ...view };
  const eased = ["azimuth", "polar", "zoom", "yaw", "pitch", "fov"];
  let orbitName = "overview"; // the last view from outside, which decides how walls are cut
  let fitDistance = 10;
  let flight = null;

  function standPoint(index) {
    const stand = room.stands[index];
    const at = toWorld(stand.at[0], EYE, stand.at[1]);
    const look = toWorld(stand.look[0], EYE, stand.look[1]);
    return { at, yaw: Math.atan2(look.x - at.x, look.z - at.z) };
  }

  function pose(position, lookAt, fov) {
    scratch.position.copy(position);
    scratch.lookAt(lookAt);
    return { position, quaternion: scratch.quaternion.clone(), fov };
  }

  function poseOf(v) {
    if (v.name === "inside") {
      const eye = standPoint(v.stand).at;
      const ahead = new THREE.Vector3(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch));
      return pose(eye, ahead.add(eye), v.fov);
    }
    const offset = new THREE.Vector3(Math.sin(v.polar) * Math.sin(v.azimuth), Math.cos(v.polar), Math.sin(v.polar) * Math.cos(v.azimuth));
    return pose(offset.multiplyScalar(fitDistance * v.zoom).add(target), target, ORBIT_FOV);
  }

  // Into the room, out of it, or from one standing point to the next: the camera
  // travels in a straight line from where it is to where it is going. `turn` is
  // the part of the flight in which it turns to face the new way: late on the
  // way in and early on the way out, so the room stays in the picture.
  function flyTo(change, duration, turn = [0, 1]) {
    const from = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    Object.assign(goal, change);
    Object.assign(view, goal);
    flight = reducedMotion ? null : { from, to: poseOf(view), start: 0, duration, turn };
    requestRender();
  }

  // From one outside view to another the camera swings around the model, which
  // stays in the middle of the picture.
  function swingTo(change, duration) {
    const from = { azimuth: view.azimuth, polar: view.polar, zoom: view.zoom };
    Object.assign(goal, change);
    view.name = goal.name;
    if (reducedMotion) Object.assign(view, goal);
    flight = reducedMotion ? null : { swing: true, from, to: { azimuth: goal.azimuth, polar: goal.polar, zoom: goal.zoom }, start: 0, duration };
    requestRender();
  }

  function fit() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const vertical = (ORBIT_FOV * Math.PI) / 180;
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
    fitDistance = (radius * 1.06) / Math.sin(Math.min(vertical, horizontal) / 2);
    requestRender();
  }

  // ---- before and after -------------------------------------------------------------
  let state = options.state === "before" ? "before" : "after";
  let mix = state === "after" ? 1 : 0; // 0 = before, 1 = after
  let mixGoal = mix;

  function applyMix() {
    // The old room sinks into the floor first, then the new one rises.
    const sunk = ease(clamp(mix * 2, 0, 1));
    const risen = ease(clamp(mix * 2 - 1, 0, 1));
    model.solids.before.visible = sunk < 0.999;
    model.solids.before.scale.y = Math.max(0.001, 1 - sunk);
    model.solids.after.visible = risen > 0.001;
    model.solids.after.scale.y = Math.max(0.001, risen);
    model.floors.before.visible = mix < 0.5;
    model.floors.after.visible = mix >= 0.5;
  }

  // Cuts the walls so the room stays visible from where the camera is.
  function arrange() {
    const at = camera.position;
    const within = at.y < room.h && Math.abs(at.x) < room.w / 2 && Math.abs(at.z) < room.d / 2;
    const mode = within ? "inside" : orbitName;
    const length = Math.hypot(at.x, at.z) || 1;
    const side = mirrored ? -1 : 1;
    model.walls.forEach((wall) => {
      let show = "full";
      if (mode === "plan") show = "mid";
      else if (mode === "overview") {
        const facing = wall.axis === "x" ? (wall.normal * at.z) / length : (wall.normal * side * at.x) / length;
        if (wall.inner) show = wall.keep ? "full" : "mid";
        else if (facing > 0.15) show = "low";
      }
      wall.full.visible = show === "full";
      wall.mid.visible = show === "mid";
      if (wall.low) wall.low.visible = show === "low";
      wall.fixed.forEach((group) => {
        group.visible = show === "full";
      });
    });
    model.hung.forEach((group) => {
      group.visible = mode !== "plan";
    });
    model.ceilings.both.visible = mode === "inside";
    model.ceilings.before.visible = mode === "inside" && mix < 0.5;
    model.ceilings.after.visible = mode === "inside" && mix >= 0.5;
  }

  // ---- drawing, only when something changed --------------------------------------------
  let frame = 0;
  let onScreen = true;
  let destroyed = false;
  let last = 0;

  function requestRender() {
    if (frame || destroyed || !onScreen || document.hidden) return;
    frame = window.requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = 0;
    if (destroyed) return;
    const delta = clamp((time - last) / 1000, 0.001, 0.05);
    last = time;
    let moving = false;

    if (flight) {
      if (!flight.start) flight.start = time;
      const t = clamp((time - flight.start) / flight.duration, 0, 1);
      const k = ease(t);
      if (flight.swing) {
        ["azimuth", "polar", "zoom"].forEach((key) => {
          view[key] = lerp(flight.from[key], flight.to[key], k);
        });
        const next = poseOf(view);
        camera.position.copy(next.position);
        camera.quaternion.copy(next.quaternion);
        camera.fov = next.fov;
      } else {
        const turned = ease(clamp((t - flight.turn[0]) / (flight.turn[1] - flight.turn[0]), 0, 1));
        camera.position.lerpVectors(flight.from.position, flight.to.position, k);
        camera.quaternion.slerpQuaternions(flight.from.quaternion, flight.to.quaternion, turned);
        camera.fov = lerp(flight.from.fov, flight.to.fov, turned);
      }
      if (k >= 1) {
        flight = null;
        syncControls();
      }
      moving = true;
    } else {
      const follow = reducedMotion ? 1 : 1 - Math.exp(-delta * 14);
      eased.forEach((key) => {
        const gap = goal[key] - view[key];
        if (Math.abs(gap) > 0.0004) {
          view[key] += gap * follow;
          moving = true;
        } else {
          view[key] = goal[key];
        }
      });
      const next = poseOf(view);
      camera.position.copy(next.position);
      camera.quaternion.copy(next.quaternion);
      camera.fov = next.fov;
    }
    camera.updateProjectionMatrix();

    if (mix !== mixGoal) {
      const step = reducedMotion ? 1 : delta / 1.1;
      mix = mixGoal > mix ? Math.min(mixGoal, mix + step) : Math.max(mixGoal, mix - step);
      applyMix();
      moving = moving || mix !== mixGoal;
    }

    arrange();
    renderer.render(scene, camera);
    placeMarkers();
    if (moving) requestRender();
  }

  // ---- the controls drawn over the model ----------------------------------------------------
  const ui = element("div", "tour-ui");
  const markerLayer = element("div", "tour-markers");
  const top = element("div", "tour-top");
  const foot = element("div", "tour-foot");
  const note = element("div", "tour-note", { "aria-live": "polite" });
  const hint = element("p", "tour-hint");
  const bar = element("div", "tour-bar");
  note.hidden = true;
  let openNote = null;

  const markers = hotspots.map((spot, index) => {
    const button = element("button", "tour-marker", { type: "button", "aria-label": `${index + 1}. ${spot.title}`, "aria-expanded": "false" });
    button.textContent = String(index + 1);
    button.hidden = true;
    button.addEventListener("click", () => showNote(openNote === spot.id ? null : spot.id));
    markerLayer.append(button);
    return { spot, button };
  });

  function showNote(id) {
    if (id === openNote) return;
    openNote = id;
    const entry = markers.find((marker) => marker.spot.id === id);
    markers.forEach((marker) => {
      marker.button.setAttribute("aria-expanded", String(marker === entry));
      marker.button.classList.toggle("is-open", marker === entry);
    });
    note.textContent = "";
    note.hidden = !entry;
    if (entry) {
      hint.hidden = true;
      const title = element("b");
      title.textContent = `${markers.indexOf(entry) + 1}. ${entry.spot.title}`;
      const body = element("span");
      body.textContent = entry.spot.text;
      const close = element("button", "tour-note-close", { type: "button", "aria-label": text.closeNote });
      close.textContent = "×";
      close.addEventListener("click", () => {
        showNote(null);
        handFocus(entry.button.hidden ? canvas : entry.button);
      });
      note.append(title, body, close);
    }
    requestRender(); // the note changes how much of the picture is free for markers
    container.dispatchEvent(new CustomEvent("tour:hotspot", { detail: id }));
  }

  // The focus moves within the viewer, which the visitor is looking at: the page
  // must not scroll under their pointer. (The page keeps a margin at the bottom
  // of the window for the assistant button, and a picture near the bottom of the
  // window would otherwise scroll up.) Only what is out of the window altogether
  // is brought into it, as the browser would.
  function handFocus(target) {
    target.focus({ preventScroll: true });
    const box = target.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= window.innerHeight) target.scrollIntoView({ block: "nearest" });
  }

  const projected = new THREE.Vector3();
  const APART = 44; // markers keep at least this many pixels between their centres
  function placeMarkers() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    const shown = mix >= 1 && !flight;
    // Markers stay clear of the switches and of an open note. The hint is only a line of text and may be covered.
    const floor = height - bar.offsetHeight - (note.hidden ? 0 : note.offsetHeight + 8) - 38;
    const placed = [];
    markers.forEach(({ spot, button }) => {
      projected.copy(toWorld(...spot.at)).project(camera);
      const x = ((projected.x + 1) / 2) * width;
      const y = ((1 - projected.y) / 2) * height;
      const visible = shown && projected.z > -1 && projected.z < 1 && x > 18 && x < width - 18 && y > 18 && y < floor;
      if (visible) placed.push({ button, x, y });
      else if (document.activeElement === button) handFocus(canvas);
      button.hidden = !visible;
    });
    // Two notes about nearby things would sit on top of each other: push them apart.
    for (let pass = 0; pass < 4; pass += 1) {
      placed.forEach((one, index) => {
        placed.slice(index + 1).forEach((other) => {
          const dx = other.x - one.x || 0.01;
          const dy = other.y - one.y;
          const gap = Math.hypot(dx, dy);
          if (gap >= APART) return;
          const push = (APART - gap) / 2 / gap;
          one.x -= dx * push;
          one.y -= dy * push;
          other.x += dx * push;
          other.y += dy * push;
        });
      });
    }
    placed.forEach(({ button, x, y }) => {
      button.style.transform = `translate(${Math.round(clamp(x, 18, width - 18))}px, ${Math.round(clamp(y, 18, floor))}px)`;
    });
    if (!shown && openNote) showNote(null);
  }

  function segmented(label, entries, onChoose, className = "tour-switch") {
    const group = element("div", className, { role: "group", "aria-label": label });
    const buttons = entries.map(([value, title]) => {
      const button = element("button", "", { type: "button", "aria-pressed": "false" });
      button.textContent = title;
      button.addEventListener("click", () => onChoose(value));
      group.append(button);
      return [value, button];
    });
    return { group, set: (current) => buttons.forEach(([value, button]) => button.setAttribute("aria-pressed", String(value === current))) };
  }

  const stateSwitch = segmented(text.state, [["before", text.before], ["after", text.after]], (value) => api.setState(value));
  const viewSwitch = segmented(text.view, Object.entries(text.views), (value) => api.setView(value));
  const standSwitch = segmented(text.stand, room.stands.map((stand, index) => [index, stand.name]), (index) => moveToStand(index), "tour-stands");

  const tools = element("div", "tour-tools");
  const tool = (label, content, onClick) => {
    const button = element("button", "", { type: "button", "aria-label": label, title: label });
    button.innerHTML = content;
    button.addEventListener("click", onClick);
    tools.append(button);
    return button;
  };
  tool(text.zoomIn, "+", () => zoomBy(0.8));
  tool(text.zoomOut, "−", () => zoomBy(1.25));
  const canFullscreen = Boolean(document.fullscreenEnabled && container.requestFullscreen);
  const fullscreenButton = canFullscreen
    ? tool(text.fullscreen, icons.fullscreen, () => {
        if (document.fullscreenElement === container) document.exitFullscreen();
        else container.requestFullscreen().catch(() => {});
      })
    : null;

  top.append(standSwitch.group, tools);
  bar.append(stateSwitch.group, viewSwitch.group);
  foot.append(hint, note, bar);
  ui.append(markerLayer, top, foot);
  if (options.controls === false) ui.hidden = true;

  // Brings the buttons, the hint and the picture's description in line with the state and view.
  function syncControls() {
    stateSwitch.set(state);
    viewSwitch.set(view.name);
    standSwitch.set(view.stand);
    standSwitch.group.hidden = view.name !== "inside";
    hint.textContent = text.hints[view.name];
    canvas.setAttribute("aria-label", text.label(room.name, text.states[state], view.name));
    canvas.classList.toggle("is-fixed", Boolean(flight));
  }

  // ---- moving around ---------------------------------------------------------------------------
  const facing = (index) => ({ stand: index, yaw: standPoint(index).yaw, pitch: -0.04 });

  function zoomBy(factor) {
    if (flight) return;
    if (view.name === "inside") goal.fov = clamp(goal.fov * factor, 38, 76);
    else goal.zoom = clamp(goal.zoom * factor, 0.45, 1.5);
    requestRender();
  }

  function turn(dx, dy) {
    if (flight) return;
    if (view.name === "inside") {
      goal.yaw += dx * 0.0045;
      goal.pitch = clamp(goal.pitch + dy * 0.0035, -0.55, 0.55);
    } else {
      goal.azimuth -= dx * 0.008;
      if (view.name === "overview") goal.polar = clamp(goal.polar - dy * 0.006, 0.3, 1.38);
    }
    requestRender();
  }

  function moveToStand(index) {
    if (view.name !== "inside" || index === view.stand) return;
    flyTo(facing(index), 900);
    syncControls();
  }

  const pointers = new Map();
  let spread = 0;
  let held = null; // the tilt when the current touch began
  let engaged = false; // the wheel zooms only after a click or a touch on the model

  function onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    engaged = true;
    hint.hidden = true;
    spread = 0;
    if (!pointers.size) held = { polar: goal.polar, pitch: goal.pitch };
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; dragging still works inside the canvas.
    }
    canvas.classList.add("is-dragging");
  }

  function onPointerMove(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    point.x = event.clientX;
    point.y = event.clientY;
    if (pointers.size === 1) {
      turn(dx, dy);
    } else if (pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      const now = Math.hypot(first.x - second.x, first.y - second.y);
      if (spread && now) zoomBy(spread / now);
      spread = now;
    }
  }

  function onPointerUp(event) {
    pointers.delete(event.pointerId);
    spread = 0;
    if (!pointers.size) canvas.classList.remove("is-dragging");
  }

  // The browser takes a vertical swipe over as a page scroll and cancels the
  // pointer. Whatever tilt the first few pixels gave the model is undone.
  function onPointerCancel(event) {
    if (pointers.size === 1 && pointers.has(event.pointerId) && held && !flight) {
      goal.polar = held.polar;
      goal.pitch = held.pitch;
      requestRender();
    }
    onPointerUp(event);
  }

  function onWheel(event) {
    if (!engaged) return; // until then the wheel scrolls the page
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
    zoomBy(Math.exp(clamp(pixels, -160, 160) * (event.ctrlKey ? 0.012 : 0.0016)));
  }

  function onKeyDown(event) {
    // Ctrl, Cmd and Alt combinations belong to the browser: page zoom, Back, and so on.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = 0.14;
    const inside = view.name === "inside";
    if (event.key === "ArrowLeft") turn(inside ? step / 0.0045 : -step / 0.008, 0);
    else if (event.key === "ArrowRight") turn(inside ? -step / 0.0045 : step / 0.008, 0);
    else if (event.key === "ArrowUp") turn(0, inside ? step / 0.007 : step / 0.006);
    else if (event.key === "ArrowDown") turn(0, inside ? -step / 0.007 : -step / 0.006);
    else if (event.key === "+" || event.key === "=") zoomBy(0.85);
    else if (event.key === "-" || event.key === "_") zoomBy(1.18);
    else if (event.key === "Home") api.setView(view.name);
    else return;
    event.preventDefault();
    hint.hidden = true;
  }

  // Esc closes an open note first, before a dialog around the viewer gets to see the key.
  function onEscape(event) {
    if (event.key !== "Escape" || !openNote) return;
    const entry = markers.find((marker) => marker.spot.id === openNote);
    const fromNote = note.contains(document.activeElement);
    event.preventDefault();
    event.stopPropagation();
    showNote(null);
    if (entry && !entry.button.hidden) handFocus(entry.button);
    else if (fromNote) handFocus(canvas);
  }

  function onOutsidePointer(event) {
    if (!container.contains(event.target)) engaged = false;
  }

  function onFocusOut(event) {
    if (event.relatedTarget && !container.contains(event.relatedTarget)) engaged = false;
  }

  function onFullscreenChange() {
    const full = document.fullscreenElement === container;
    if (fullscreenButton) {
      fullscreenButton.innerHTML = full ? icons.leave : icons.fullscreen;
      fullscreenButton.setAttribute("aria-label", full ? text.leaveFullscreen : text.fullscreen);
      fullscreenButton.title = full ? text.leaveFullscreen : text.fullscreen;
    }
    fit();
  }

  const onVisibility = () => requestRender();

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKeyDown);
  canvas.addEventListener("webglcontextrestored", requestRender);
  container.addEventListener("keydown", onEscape);
  container.addEventListener("focusout", onFocusOut);
  document.addEventListener("pointerdown", onOutsidePointer);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("fullscreenchange", onFullscreenChange);

  const resizeObserver = new ResizeObserver(fit);
  const visibilityObserver = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    requestRender();
  });

  // ---- what the page can call ---------------------------------------------------------------------
  const api = {
    hotspots: hotspots.map(({ id, title, text: body }) => ({ id, title, text: body })),
    getState: () => state,
    getView: () => view.name,
    setState(name) {
      if ((name !== "before" && name !== "after") || name === state) return;
      state = name;
      mixGoal = name === "after" ? 1 : 0;
      syncControls();
      container.dispatchEvent(new CustomEvent("tour:state", { detail: name }));
      requestRender();
    },
    setView(name) {
      if (!Object.prototype.hasOwnProperty.call(text.views, name)) return;
      const from = view.name;
      const same = (change) => from === name && !flight && Object.entries(change).every(([key, value]) => key === "name" || Math.abs(goal[key] - value) < 0.001);
      if (name === "inside") {
        const change = { name, ...facing(goal.stand), fov: INSIDE_FOV };
        if (same(change)) return; // already there: nothing to do
        if (from === "inside") flyTo(change, 500);
        else flyTo(change, 1400, [0.45, 1]);
      } else {
        const home = name === "plan" ? 0 : homeAzimuth;
        const azimuth = home + Math.round((goal.azimuth - home) / TAU) * TAU;
        const change = { name, azimuth, polar: name === "plan" ? 0.001 : HOME_POLAR, zoom: 1 };
        if (same(change)) return;
        orbitName = name;
        // While the camera is still on its way out of the room it has to carry on
        // from where it is, not from the angles it is heading for.
        if (from === "inside" || (flight && !flight.swing)) flyTo(change, 1400, [0, 0.55]);
        else swingTo(change, 800);
      }
      syncControls();
      if (name !== from) container.dispatchEvent(new CustomEvent("tour:view", { detail: name }));
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("pointerdown", onOutsidePointer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      container.removeEventListener("keydown", onEscape);
      container.removeEventListener("focusout", onFocusOut);
      if (document.fullscreenElement === container) document.exitFullscreen().catch(() => {});
      scene.traverse((object) => {
        object.geometry?.dispose();
        [object.material].flat().forEach((material) => material?.dispose());
      });
      renderer.dispose();
      renderer.forceContextLoss();
      container.textContent = "";
      container.classList.remove("tour-host");
    },
  };

  // ---- first frame ---------------------------------------------------------------------------------
  container.textContent = "";
  container.classList.add("tour-host");
  container.append(canvas, ui);
  if (options.view === "plan") {
    orbitName = "plan";
    Object.assign(goal, { name: "plan", azimuth: 0, polar: 0.001 });
  } else if (options.view === "inside") {
    Object.assign(goal, { name: "inside", ...facing(0) });
  }
  Object.assign(view, goal);
  applyMix();
  syncControls();
  fit();
  draw(performance.now());
  resizeObserver.observe(container);
  visibilityObserver.observe(container);
  return api;
}
