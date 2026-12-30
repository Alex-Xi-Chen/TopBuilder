// Parts of topbuilderhome.com that the prototype repeats unchanged: drawings, icons, links and the postal code check.
const SITE = (() => {
// Postal code prefixes inside the Greater Toronto Area: Toronto (M) and the
// regions of Durham, York, Peel and Halton. Other "L" codes are Hamilton,
// Niagara, Barrie and beyond, where the form says a match may not exist yet.
const gtaFsa = /^(M|L1[^A]|L3[PRSTXY]|L4[ABCEGHJKLPSTVWXYZ]|L5|L6|L7|L9[ELNPT])/;

// Forward sortation areas (first three characters of a postal code) for GTA
// cities outside Toronto. Every code starting with "M" is Toronto.
const cityFsas = {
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

function parsePostal(raw) {
  const value = String(raw || "").trim().toUpperCase();
  if (!value) return { value: "" };
  const match = value.replace(/\s+/g, "").match(/^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])(\d[ABCEGHJ-NPRSTV-Z]\d)?$/);
  if (!match) return { value, invalid: true };
  const fsa = match[1];
  const city = fsa.startsWith("M") ? "Toronto" : Object.keys(cityFsas).find((name) => cityFsas[name].includes(fsa)) || "";
  return { value: match[2] ? `${fsa} ${match[2]}` : fsa, fsa, city, inArea: Boolean(city) || gtaFsa.test(fsa) };
}
const drawings = {
  "home": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M44 150V74H196V150\" class=\"wall\" /> <path d=\"M30 78L120 22L210 78\" class=\"wall\" /> <path d=\"M44 112H196\" class=\"heavy\" /> <path d=\"M62 84h30v20h-30zM77 84v20M148 84h30v20h-30zM163 84v20M62 122h30v20h-30zM77 122v20\" /> <path d=\"M150 150v-30h24v30M168 136h2\" class=\"heavy\" /> <path d=\"M150 40V26h14v23\" /> </svg>",
  "kitchen": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M34 150V34H206V150\" class=\"wall\" /><path d=\"M34 34H206\" class=\"heavy\" /> <path d=\"M46 118h54.4v32\" /> <path d=\"M44 116h59.4\" class=\"heavy\" /> <path d=\"M64.4 118v32M82.8 118v32\" class=\"fine\" /> <path d=\"M129.6 120h54.4v30h-54.4z\" /> <path d=\"M124.8 118h64\" class=\"heavy\" /> <path d=\"M145.6 40v33M171.2 40v33\" class=\"fine\" /> <path d=\"M139.6 80a6 7 0 0 1 12 0zM165.2 80a6 7 0 0 1 12 0z\" /> </svg>",
  "bathroom": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M34 150V34H206V150\" class=\"wall\" /><path d=\"M34 34H206\" class=\"heavy\" /> <path d=\"M46 128h76.8v12a10 10 0 0 1-10 10h-56.8a10 10 0 0 1-10-10z\" /> <path d=\"M43 126h82.8\" class=\"heavy\" /> <path d=\"M116.8 126v-33h-10\" /> <path d=\"M103.8 98h8\" class=\"heavy\" /> <rect x=\"148.8\" y=\"124\" width=\"40\" height=\"26\" /> <path d=\"M144 122h49.6\" class=\"heavy\" /> <path d=\"M168 122v-8h-6\" /> <rect x=\"152\" y=\"50\" width=\"33.6\" height=\"33\" rx=\"2\" /> <path d=\"M158.4 57l5 -4M164.8 64l8 -7\" class=\"fine\" /> </svg>",
  "basement": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M22 54H218\" class=\"heavy\" /><path d=\"M30 54V150H210V54\" class=\"wall\" /> <path d=\"M44 60h7.6v15h7.6v15h7.6v15h7.6v15h7.6v15h7.6v15\" /> <path d=\"M44 62l45.4 88\" class=\"fine\" /> <path d=\"M103.2 150v-15h40.3v15M103.2 135v-11h40.3v11\" /> <path d=\"M123.4 135v15\" class=\"fine\" /> <rect x=\"163.7\" y=\"87\" width=\"28.6\" height=\"25.2\" rx=\"1.5\" /> <path d=\"M160.3 139h35.3v11M160.3 139v11\" /> <path d=\"M150.2 60v4M168.7 60v4M187.2 60v4\" class=\"heavy\" /> </svg>",
  "addition": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M24 150V40H92V150\" class=\"wall\" /><path d=\"M92 72H222M214 72V150\" class=\"wall proposed\" /> <path d=\"M117.6 80v70M143.6 80v70M169.5 80v70M195.5 80v70\" class=\"fine\" /> <path d=\"M94 80h118\" class=\"fine\" /> <path d=\"M124.7 130h56.6M131.8 130v20M174.2 130v20\" /> <path d=\"M112.9 150v-13h9M121.9 150v-13M193.1 150v-13h-9M184.1 150v-13\" class=\"fine\" /><path d=\"M40 60h36v30h-36zM58 60v30\" class=\"fine\" /> </svg>",
  "commercial": "<svg class=\"vignette \" viewBox=\"0 0 240 170\" aria-hidden=\"true\" focusable=\"false\"> <rect width=\"240\" height=\"170\" class=\"sheet\" /> <path d=\"M10 150H230\" class=\"heavy\" /> <path d=\"M62 150V44H178V150\" class=\"wall\" /><path d=\"M56 44H184\" class=\"heavy\" /> <rect x=\"68\" y=\"52\" width=\"104\" height=\"13\" /> <path d=\"M76 58.5h88\" class=\"fine\" /> <path d=\"M64 70h112l-5 13h-102z\" /> <path d=\"M93.3 70l-3 13M120 70v13M146.7 70l3 13\" class=\"fine\" /> <rect x=\"70\" y=\"90\" width=\"58\" height=\"48\" /> <path d=\"M99 90v48\" class=\"fine\" /> <rect x=\"138.6\" y=\"90\" width=\"27.8\" height=\"60\" /> <path d=\"M143.2 120h4\" class=\"heavy\" /> </svg>"
};
const icons = {
  "user": "<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>",
  "menu": "<path d='M4 7h16'/><path d='M4 12h16'/><path d='M4 17h16'/>",
  "close": "<path d='M6 6l12 12'/><path d='M18 6 6 18'/>",
  "check": "<path d='m5 12.5 4.5 4.5L19 7.5'/>",
  "info": "<circle cx='12' cy='12' r='9'/><path d='M12 11v5'/><path d='M12 8h.01'/>",
  "mail": "<rect x='3' y='5' width='18' height='14' rx='2'/><path d='m3 7 9 6 9-6'/>",
  "calendar": "<rect x='4' y='5' width='16' height='15' rx='2'/><path d='M4 10h16'/><path d='M8 3v4'/><path d='M16 3v4'/>",
  "reply": "<path d='M9 7 4 12l5 5'/><path d='M4 12h9a7 7 0 0 1 7 7'/>",
  "back": "<path d='m15 6-6 6 6 6'/>",
  "chevron": "<path d='m9 6 6 6-6 6'/>"
};
const nav = [["how","How it works"],["guides","Guides"],["checklists","Checklists"],["pros","For contractors"]];
const footer = {
  "blurb": "TopBuilder connects people planning a renovation with contractors in the Greater Toronto Area.",
  "groups": [
    [
      "Homeowners",
      [
        [
          "Get matched",
          "match"
        ],
        [
          "How it works",
          "how"
        ],
        [
          "Guides",
          "guides"
        ],
        [
          "Checklists",
          "checklists"
        ],
        [
          "Help centre",
          "help"
        ]
      ]
    ],
    [
      "Contractors",
      [
        [
          "Apply to join",
          "pros"
        ],
        [
          "How we review contractors",
          "review"
        ]
      ]
    ],
    [
      "Company",
      [
        [
          "About",
          "about"
        ],
        [
          "Contact",
          "contact"
        ],
        [
          "Privacy Policy",
          "privacy"
        ],
        [
          "Terms",
          "terms"
        ]
      ]
    ]
  ],
  "rights": "All rights reserved."
};
const home = {
  "title": "Renovate with a plan and the right contractor.",
  "lead": "TopBuilder is a new renovation marketplace for the Greater Toronto Area. Tell us what you are building and we will introduce you to a local contractor who does that work. The guides and checklists are free to use in the meantime.",
  "primary": "Get matched",
  "secondary": "Read the guides"
};
return { parsePostal, drawings, icons, nav, footer, home };
})();
if (typeof module !== "undefined") module.exports = SITE;
