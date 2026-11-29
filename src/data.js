// Static data for the TopBuilder web app.

export const serviceKeys = ["home", "kitchen", "bathroom", "basement", "addition", "commercial"];

export const serviceIcons = {
  home: "home",
  kitchen: "kitchen",
  bathroom: "bath",
  basement: "stairs",
  addition: "addition",
  commercial: "building",
};

// Responsive WebP variants live in src/assets as `${base}-${width}.webp`.
export const images = {
  hero: { base: "hero-renovation", w: 1717, h: 916, widths: [640, 1280] },
  addition: { base: "project-addition", w: 1536, h: 1024, widths: [640, 1280] },
  basement: { base: "project-basement", w: 1536, h: 1024, widths: [640, 1280] },
  bathroom: { base: "project-bathroom", w: 1536, h: 1024, widths: [640, 1280] },
  commercial: { base: "project-commercial", w: 1536, h: 1024, widths: [640, 1280] },
  auth: { base: "auth-illustration", w: 1618, h: 972, widths: [640, 1280] },
  advisor: { base: "advisor-portrait", w: 1254, h: 1254, widths: [400] },
};

export const serviceImage = {
  home: "hero",
  kitchen: "hero",
  bathroom: "bathroom",
  basement: "basement",
  addition: "addition",
  commercial: "commercial",
};

// Forward sortation areas (first three characters of a postal code) for the
// cities our current contractors are based in. Toronto covers every "M" code.
export const cityFsas = {
  Markham: ["L3P", "L3R", "L3S", "L3T", "L6B", "L6C", "L6E", "L6G"],
  "Richmond Hill": ["L4B", "L4C", "L4E", "L4S"],
  Mississauga: [
    "L4T", "L4V", "L4W", "L4X", "L4Y", "L4Z", "L5A", "L5B", "L5C", "L5E", "L5G",
    "L5H", "L5J", "L5K", "L5L", "L5M", "L5N", "L5R", "L5T", "L5V", "L5W",
  ],
};

export const contractors = [
  {
    id: "m2-tile",
    name: "M2 Tile & Stone",
    title: "Tile and stone specialist",
    city: "Markham",
    rating: 5.0,
    reviews: 128,
    services: ["kitchen", "bathroom", "commercial"],
    tags: ["Licensed", "Insured", "48h response"],
    blurb: "Detail-focused tile, stone, and waterproofing work for kitchens, bathrooms, and polished commercial spaces.",
    tone: "clay",
  },
  {
    id: "northline",
    name: "Northline Build Co.",
    title: "Addition and structural renovation",
    city: "Toronto",
    rating: 4.9,
    reviews: 94,
    services: ["addition", "basement", "home"],
    tags: ["Permit support", "Project management", "Structural work"],
    blurb: "A practical team for additions, basement suites, and layout changes that need careful coordination.",
    tone: "forest",
  },
  {
    id: "clearspace",
    name: "Clearspace Renovation",
    title: "Whole-home renovation team",
    city: "Richmond Hill",
    rating: 4.8,
    reviews: 76,
    services: ["home", "kitchen", "bathroom"],
    tags: ["Design-build", "Clear budget", "Bilingual"],
    blurb: "Clear scopes, clean finishes, and stage-by-stage updates for homeowners managing a large renovation.",
    tone: "sky",
  },
  {
    id: "oakridge",
    name: "Oakridge Commercial",
    title: "Commercial build-out contractor",
    city: "Mississauga",
    rating: 4.7,
    reviews: 63,
    services: ["commercial", "home", "addition"],
    tags: ["Retail", "Office", "After-hours work"],
    blurb: "Commercial renovations for offices, retail, and hospitality spaces with tidy handoff documentation.",
    tone: "gold",
  },
];

export const posts = [
  {
    id: "adu-design",
    title: "How to plan an ADU that fits your property",
    category: "addition",
    date: "2026-05-18",
    minutes: 6,
    excerpt:
      "A practical guide to layout, permits, privacy, and construction coordination for homeowners considering an accessory dwelling unit.",
    sections: [
      [
        "1. Start with the property constraints",
        "Before style decisions, confirm setbacks, lot coverage, parking rules, servicing, and access. These constraints shape the realistic size and placement of an ADU more than inspiration images do.",
      ],
      [
        "2. Design privacy from the beginning",
        "Think through window placement, outdoor paths, lighting, and sound separation. A good ADU feels independent without making the main home feel exposed.",
      ],
      [
        "3. Compare build methods early",
        "Site-built, modular, and hybrid approaches each affect schedule, budget, inspection steps, and finish flexibility. Ask contractors to explain tradeoffs before choosing.",
      ],
    ],
  },
  {
    id: "cafe-before-opening",
    title: "Cafe build-out checklist before opening",
    category: "commercial",
    date: "2026-05-09",
    minutes: 5,
    excerpt:
      "What owners should confirm before handoff, from millwork and lighting to inspections, equipment clearances, and punch-list documentation.",
    sections: [
      [
        "1. Confirm inspection dependencies",
        "Commercial projects can stall when inspections are sequenced late. Map electrical, plumbing, fire, and health requirements before finish work closes walls and ceilings.",
      ],
      [
        "2. Protect the opening-week workflow",
        "Test staff movement, counter depth, storage access, and cleaning zones. Small workflow issues become expensive once equipment is installed.",
      ],
    ],
  },
  {
    id: "kitchen-storage",
    title: "Small kitchen, smarter storage",
    category: "kitchen",
    date: "2026-04-28",
    minutes: 4,
    excerpt:
      "How cabinet planning, appliance placement, and island sizing can make a compact kitchen easier to use every day.",
    sections: [
      [
        "1. Prioritize daily reach zones",
        "Store frequently used items between shoulder and knee height, and reserve deep or high cabinets for seasonal pieces.",
      ],
      [
        "2. Leave enough landing space",
        "Small kitchens need clear landing zones beside the sink, range, and refrigerator. These surfaces make cooking feel less crowded.",
      ],
    ],
  },
  {
    id: "basement-suite",
    title: "Basement suite planning checklist",
    category: "basement",
    date: "2026-04-10",
    minutes: 5,
    excerpt: "A homeowner checklist for ceiling height, egress, moisture control, sound separation, and permit conversations.",
    sections: [
      [
        "1. Start with safety requirements",
        "Egress, smoke alarms, ventilation, and stair conditions should be reviewed before finishes are priced.",
      ],
    ],
  },
  {
    id: "bathroom-waterproofing",
    title: "Bathroom waterproofing questions to ask",
    category: "bathroom",
    date: "2026-03-22",
    minutes: 4,
    excerpt: "Questions that help homeowners compare waterproofing scope, tile prep, slope, drains, and warranty coverage.",
    sections: [
      [
        "1. Ask what is behind the tile",
        "The visible tile matters, but substrate, membrane, corners, and drain detailing usually determine long-term durability.",
      ],
    ],
  },
  {
    id: "whole-home-budget",
    title: "How to set a realistic whole-home renovation budget",
    category: "home",
    date: "2026-03-11",
    minutes: 7,
    excerpt:
      "A practical budgeting framework for scope, materials, contingency, and sequencing when renovating more than one room.",
    sections: [
      [
        "1. Separate must-haves from upgrades",
        "Start with code, safety, structural, and moisture-related work before allocating budget to finish upgrades.",
      ],
    ],
  },
  {
    id: "permit-timeline",
    title: "Permit timelines homeowners should expect",
    category: "addition",
    date: "2026-02-26",
    minutes: 5,
    excerpt: "What usually affects permit timing, from drawings and zoning review to revisions and inspection scheduling.",
    sections: [
      [
        "1. Build review time into the plan",
        "Permit time should be part of the project schedule, not an afterthought added after contractor selection.",
      ],
    ],
  },
  {
    id: "tile-selection",
    title: "Choosing tile that works with real-life maintenance",
    category: "bathroom",
    date: "2026-02-12",
    minutes: 4,
    excerpt: "A guide to tile size, grout lines, slip resistance, and maintenance expectations for bathrooms and entries.",
    sections: [
      [
        "1. Ask about grout and cleaning",
        "The tile may be beautiful, but grout width, finish texture, and cleaning routine decide how it feels after move-in.",
      ],
    ],
  },
  {
    id: "office-fitout",
    title: "Office fit-out details that improve handoff",
    category: "commercial",
    date: "2026-01-30",
    minutes: 6,
    excerpt:
      "Key items to confirm before a commercial space is handed over, including lighting scenes, data drops, and deficiency tracking.",
    sections: [
      [
        "1. Document deficiencies clearly",
        "A shared deficiency list keeps owners, contractors, and property managers aligned before occupancy.",
      ],
    ],
  },
  {
    id: "basement-lighting",
    title: "Lighting ideas for a brighter basement",
    category: "basement",
    date: "2026-01-18",
    minutes: 3,
    excerpt: "How layered lighting, reflective finishes, and fixture placement make lower-level rooms feel more comfortable.",
    sections: [
      [
        "1. Layer the lighting",
        "Use general, task, and accent lighting together so the basement does not rely on one flat ceiling grid.",
      ],
    ],
  },
  {
    id: "contractor-estimates",
    title: "How to compare contractor estimates fairly",
    category: "home",
    date: "2025-12-20",
    minutes: 5,
    excerpt:
      "Look beyond the final number by comparing scope assumptions, allowances, exclusions, timing, and communication quality.",
    sections: [
      [
        "1. Compare scope line by line",
        "Two estimates can look different because they include different assumptions. Ask each contractor to clarify inclusions and exclusions.",
      ],
    ],
  },
  {
    id: "kitchen-island-size",
    title: "Kitchen island sizes that actually work",
    category: "kitchen",
    date: "2025-12-02",
    minutes: 4,
    excerpt: "A quick guide to walkway clearance, seating overhang, storage depth, and appliance conflicts around kitchen islands.",
    sections: [
      [
        "1. Keep walkways comfortable",
        "An island that is too large can make a kitchen harder to use. Confirm clearances before committing to cabinetry.",
      ],
    ],
  },
];
