// Copied from src/checklists.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Project checklists, one per project type. Each has four stages in the
// order the work happens. Items are kept short so they can be ticked off.

export const stageNames = ["Plan", "Hire", "Build", "Finish"];

export const checklists = {
  home: {
    intro: "For renovations that touch several rooms at once. Work through the stages in order; each one is cheaper to get right than to revisit.",
    stages: [
      [
        "List every room's work and split it into must-do and nice-to-have",
        "Have wiring, plumbing, and structure assessed before finalizing scope",
        "Set a budget with a 10 to 20 percent contingency, more for an older house",
        "Decide whether you will live in the house during the work",
        "Confirm with your municipality which parts need a building permit",
      ],
      [
        "Write a one-page scope and give the same copy to every bidder",
        "Collect at least three written quotes and compare their exclusions",
        "Check each contractor's liability insurance and WSIB clearance",
        "Call two recent clients of your preferred contractor",
        "Sign a contract with milestone payments and a change-order process",
      ],
      [
        "Clear and protect the rooms next to the work area",
        "Agree on working hours, site access, and a weekly walk-through time",
        "See that rough-in inspections are passed before walls are closed",
        "Approve every change in writing, with its price, before it is built",
        "Photograph open walls so you know where pipes and wires run",
      ],
      [
        "Walk through with the contractor and write a deficiency list",
        "Collect permit sign-offs, warranties, and manuals",
        "Test every outlet, tap, window, and door yourself",
        "Hold back the final payment until the list is complete",
        "File paint colours, tile names, and product codes for future repairs",
      ],
    ],
  },
  kitchen: {
    intro: "Kitchens have the longest ordering times of any room. Most of this list happens before the old cabinets come out.",
    stages: [
      [
        "Measure the room and mark windows, doors, and the plumbing stack",
        "Choose a layout and tape it on the floor at full size",
        "Pick appliances first; cabinets are built around their dimensions",
        "Decide whether the sink or gas range will move",
        "Plan lighting in three layers before choosing fixtures",
      ],
      [
        "Ask who measures, who orders, and who is responsible if cabinets do not fit",
        "Confirm the electrician is a licensed electrical contractor",
        "Get cabinet and countertop quotes that name door style, box material, and hardware",
        "Agree on delivery dates before a demolition date is set",
      ],
      [
        "Set up a temporary kitchen with a fridge, microwave, and sink access",
        "Check cabinets against the order as soon as they are delivered",
        "Confirm outlet and switch positions before drywall",
        "Be present for the countertop template appointment",
        "Keep hot pans and tools off new counters until the job is done",
      ],
      [
        "Run every appliance through a full cycle",
        "Check that doors and drawers are aligned and soft-close works",
        "Seal stone counters if the material needs it",
        "Register appliance warranties",
      ],
    ],
  },
  bathroom: {
    intro: "A bathroom is small, wet, and full of trades working in sequence. The steps you cannot see afterwards matter most.",
    stages: [
      [
        "Decide whether the toilet stays where it is",
        "Choose tub, shower, or both, and keep one bathtub in the house",
        "Select tile, fixtures, and vanity before work starts",
        "Check the fan ducts to the outdoors, not into the attic",
        "Consider heated floors now; they are very hard to add later",
      ],
      [
        "Ask which waterproofing system the contractor uses and why",
        "Write a 24-hour flood test of the shower into the contract",
        "Confirm who supplies fixtures and who handles returns",
        "Check the plumber and electrician are licensed",
      ],
      [
        "Arrange access to another bathroom for the duration",
        "Look at the waterproofing before any tile goes on",
        "Witness the flood test or ask for dated photos",
        "Confirm niche, valve, and shower head heights on the open wall",
        "Approve the tile layout before the first row is set",
      ],
      [
        "Run the shower for ten minutes and check the floor below for leaks",
        "Check the fan clears a steamed-up mirror within minutes",
        "Inspect caulking at every change of plane",
        "Wait for grout and sealant to cure before regular use",
      ],
    ],
  },
  basement: {
    intro: "Water, height, and safe exits decide what a basement can become. Settle those three before thinking about finishes.",
    stages: [
      [
        "Check for moisture through at least one heavy rain",
        "Start a long-term radon test",
        "Measure ceiling height under ducts and beams, not just under joists",
        "Decide the use: family room, bedroom, or separate apartment",
        "Ask your municipality about permits and second-unit rules",
      ],
      [
        "Choose a contractor who finishes basements regularly",
        "Ask how walls will be insulated against the foundation",
        "Get a separate price for any waterproofing or sump work",
        "Confirm an engineer is involved if floors will be lowered",
      ],
      [
        "Fix grading, downspouts, and leaks before framing starts",
        "Install a backwater valve and sump backup if recommended",
        "Reroute ducts and pipes for headroom before the ceiling is framed",
        "Have egress windows and fire separation inspected where required",
        "Leave access panels for shut-off valves and cleanouts",
      ],
      [
        "Test smoke and carbon monoxide alarms on every level",
        "Run a dehumidifier through the first summer",
        "Retest for radon once the space is finished",
        "Keep the closed permit with your house documents",
      ],
    ],
  },
  addition: {
    intro: "An addition is a small new building attached to an old one. The paperwork starts months before the digging.",
    stages: [
      [
        "Look up your lot's zoning: height, coverage, and setbacks",
        "Compare building up with building out",
        "Hire a designer or architect and commission a survey",
        "Talk to neighbours before any public notice goes out",
        "Apply for a minor variance if the design needs one",
      ],
      [
        "Tender with complete permit drawings, not sketches",
        "Choose a builder with additions on similar houses",
        "Confirm who coordinates the structural engineer",
        "Agree how weather delays and unforeseen conditions are handled",
      ],
      [
        "Wait for the building permit before any excavation",
        "Have utility lines located before digging",
        "Check footing and framing inspections are passed",
        "Review the flashing where the new roof meets the old wall",
        "Decide where the opening to the existing house will be protected from dust",
      ],
      [
        "Confirm final inspection and that the permit is closed",
        "Check heating and cooling reach every new room",
        "Update your home insurance for the added area",
        "Restore grading and landscaping so water drains away",
      ],
    ],
  },
  commercial: {
    intro: "For shops, offices, and restaurants. Your lease and your opening date shape every decision on this list.",
    stages: [
      [
        "Read the lease for landlord's work, allowances, and restoration terms",
        "Confirm the space's electrical capacity and ventilation",
        "List every approval needed to open and its lead time",
        "Check which accessibility requirements the renovation triggers",
        "Set an opening date and work backwards from it",
      ],
      [
        "Choose a contractor with experience in your type of business",
        "Submit drawings and contractor details for landlord approval",
        "Ask for a schedule that shows inspections and equipment deliveries",
        "Confirm who obtains the building permit",
      ],
      [
        "Follow the building's rules on hours, deliveries, and noise",
        "Order long-lead equipment as soon as drawings are approved",
        "Keep fire alarm, sprinklers, and exits working if the building is occupied",
        "Hold weekly site meetings and circulate written notes",
      ],
      [
        "Pass final building, electrical, fire, and health inspections as applicable",
        "Collect as-built drawings, manuals, and warranties",
        "Complete the deficiency walk-through before final payment",
        "Allow a week between the last inspection and opening day",
      ],
    ],
  },
};
