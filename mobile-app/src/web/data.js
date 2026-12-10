// Copied from src/data.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Shared reference data for the TopBuilder web app.

export const serviceKeys = ["home", "kitchen", "bathroom", "basement", "addition", "commercial"];

// Match requests are stored in the `inquiries` collection under this id.
export const MATCH_ID = "topbuilder-match";

// Responsive WebP variants live in src/assets as `${base}-${width}.webp`.
export const images = {
  hero: { base: "hero-renovation", w: 1717, h: 916, widths: [640, 1280], alt: "Renovated kitchen with an island, open to a living room" },
  addition: { base: "project-addition", w: 1536, h: 1024, widths: [640, 1280], alt: "Single-storey rear addition with floor-to-ceiling glazing and a patio" },
  basement: { base: "project-basement", w: 1536, h: 1024, widths: [640, 1280], alt: "Finished basement family room with a sectional sofa and built-in shelving" },
  bathroom: { base: "project-bathroom", w: 1536, h: 1024, widths: [640, 1280], alt: "Bathroom with a walk-in shower, wood vanity, and round mirror" },
  commercial: { base: "project-commercial", w: 1536, h: 1024, widths: [640, 1280], alt: "Cafe interior with a wood-slat counter and arched shelving" },
  auth: { base: "auth-illustration", w: 1618, h: 972, widths: [640, 1280], alt: "" },
  // Screens captured from the demonstration version, and the first frame of the example 3D tour.
  shotAssistant: { base: "shot-assistant", w: 1280, h: 860, widths: [640, 1280], alt: "The assistant panel with a short conversation and a drafted request" },
  shotProfile: { base: "shot-profile", w: 1280, h: 860, widths: [640, 1280], alt: "A contractor profile with three finished projects and their materials" },
  shotReviewsWrite: { base: "shot-reviews-write", w: 1280, h: 860, widths: [640, 1280], alt: "The Reviews tab of an account with a review waiting to be written" },
  shotReviewsProfile: { base: "shot-reviews-profile", w: 1280, h: 860, widths: [640, 1280], alt: "The Reviews tab of a contractor profile with scores for five areas" },
  tourPoster: { base: "tour-poster", w: 1280, h: 800, widths: [640, 1280], alt: "" },
};

export const serviceImage = {
  home: "hero",
  kitchen: "hero",
  bathroom: "bathroom",
  basement: "basement",
  addition: "addition",
  commercial: "commercial",
};

// Postal code prefixes inside the Greater Toronto Area: Toronto (M) and the
// regions of Durham, York, Peel and Halton. Other "L" codes are Hamilton,
// Niagara, Barrie and beyond, where the form says a match may not exist yet.
const gtaFsa = /^(M|L1[^A]|L3[PRSTXY]|L4[ABCEGHJKLPSTVWXYZ]|L5|L6|L7|L9[ELNPT])/;

// Forward sortation areas (first three characters of a postal code) for GTA
// cities outside Toronto. Every code starting with "M" is Toronto.
export const cityFsas = {
  Markham: ["L3P", "L3R", "L3S", "L3T", "L6B", "L6C", "L6E", "L6G"],
  "Richmond Hill": ["L4B", "L4C", "L4E", "L4S"],
  Vaughan: ["L4H", "L4J", "L4K", "L4L", "L6A"],
  Mississauga: [
    "L4T", "L4V", "L4W", "L4X", "L4Y", "L4Z", "L5A", "L5B", "L5C", "L5E", "L5G",
    "L5H", "L5J", "L5K", "L5L", "L5M", "L5N", "L5R", "L5T", "L5V", "L5W",
  ],
  Brampton: ["L6P", "L6R", "L6S", "L6T", "L6V", "L6W", "L6X", "L6Y", "L6Z", "L7A"],
  Oakville: ["L6H", "L6J", "L6K", "L6L", "L6M"],
  Pickering: ["L1V", "L1W", "L1X", "L1Y"],
};

export function parsePostal(raw) {
  const value = String(raw || "").trim().toUpperCase();
  if (!value) return { value: "" };
  const match = value.replace(/\s+/g, "").match(/^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])(\d[ABCEGHJ-NPRSTV-Z]\d)?$/);
  if (!match) return { value, invalid: true };
  const fsa = match[1];
  const city = fsa.startsWith("M") ? "Toronto" : Object.keys(cityFsas).find((name) => cityFsas[name].includes(fsa)) || "";
  return { value: match[2] ? `${fsa} ${match[2]}` : fsa, fsa, city, inArea: Boolean(city) || gtaFsa.test(fsa) };
}
