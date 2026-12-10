// Copied from src/guides.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// Renovation guides written for homeowners and small-business owners in
// Ontario. Each guide: [id, category, title, summary, sections, takeaways].
// Sections are [heading, paragraph] pairs. General information only; rules
// differ by municipality, so guides point readers to confirm locally.

const raw = [
  // ------------------------------------------------------------------ home
  ["whole-home-budget", "home", "How to set a realistic whole-home renovation budget",
    "A budget that survives contact with an old house has three parts: the work you can see, the work you can't, and a cushion for the difference.",
    [
      ["Start with what the house needs, not what you want", "List the work in two columns. The first is anything tied to safety, structure, water, or building code: wiring, plumbing, roof, foundation, insulation. The second is everything you would enjoy: finishes, layout changes, built-ins. Fund the first column fully before the second gets a dollar. Finishes can be upgraded later; wiring behind new tile cannot."],
      ["Count the costs that never appear on the quote", "A contractor's price usually covers labour and materials for a defined scope. It often leaves out design and engineering fees, permit fees, HST at 13 percent, appliances, window coverings, and the cost of living somewhere else if the house is unliveable. Ask each bidder what is excluded, then add those lines yourself."],
      ["Carry a real contingency", "Set aside 10 to 15 percent of the construction cost for a newer home and closer to 20 percent for a house built before the 1960s, where knob-and-tube wiring, galvanized pipes, or missing headers are common discoveries. Treat it as money already spent. If it survives to the end, that is when you choose the nicer faucet."],
      ["Decide in advance what gets cut", "Before work starts, rank the optional items from most to least important. When a surprise eats into the budget, you remove the lowest items without reopening every decision under pressure. Share the list with your contractor so they can plan the sequence around what might be dropped."],
    ],
    ["Fund safety, structure, and water before finishes.", "Add fees, HST, appliances, and temporary housing to the quote.", "Hold 10 to 20 percent in reserve, more for older homes.", "Rank the nice-to-haves before you need to cut one."]],

  ["contractor-estimates", "home", "How to compare contractor estimates fairly",
    "Three quotes for the same house can differ by tens of thousands of dollars and all be honest. The difference is almost always in what each one assumes.",
    [
      ["Give every bidder the same information", "Quotes are only comparable when they price the same job. Write a one-page scope, attach any drawings, and walk each contractor through the house with the same list. If one bidder suggests a better approach, share the idea with the others or ask for it as a separate line."],
      ["Read the allowances", "An allowance is a placeholder amount for something not yet chosen, such as tile at a set price per square foot. Low allowances make a quote look cheaper than the finished job will be. Compare them line by line and ask what happens when your selections cost more."],
      ["Look for what is missing", "Check whether each quote includes demolition and disposal, permits, electrical and plumbing rough-ins, patching and painting adjacent rooms, and final cleaning. A shorter quote is not a simpler job. Ask the contractor to confirm in writing which of these are included."],
      ["Weigh the things that are not numbers", "Ask how many jobs they run at once, who is on site each day, how changes are priced, and how often you will get updates. Confirm liability insurance and a current WSIB clearance certificate. A contractor who answers these plainly is telling you how the project will feel."],
    ],
    ["Send every bidder the same written scope.", "Compare allowances, not just totals.", "Ask each contractor to list exclusions.", "Confirm insurance and WSIB clearance before you sign."]],

  ["renovation-sequence", "home", "The right order to renovate a house",
    "Trades work in a sequence for a reason: each stage covers up the one before it. Getting the order wrong means paying to open finished surfaces again.",
    [
      ["Design and permits come first", "Finalize the layout and apply for permits before anyone swings a hammer. Structural changes, new plumbing locations, and most additions need a building permit in Ontario, and electrical work needs a notification filed with the Electrical Safety Authority. Demolishing first and designing later leaves a house open while paperwork catches up."],
      ["Structure, then everything inside the walls", "After demolition, framing and structural work go first. Then come the rough-ins: plumbing, heating and cooling ducts, and wiring, usually in that order because pipes are the least flexible and wires the most. Inspections happen while the walls are still open."],
      ["Close up from the top down", "Insulation and vapour barrier follow the rough-in inspections, then drywall, taping, and primer. Flooring and tile go in before cabinets in most rooms, and trim follows cabinets. Painting is split: one coat before floors and fixtures, the final coat near the end."],
      ["Leave the delicate work for last", "Countertops are measured only after cabinets are fixed in place. Plumbing fixtures, light fixtures, hardware, and appliances go in last so they are not damaged by other trades. Finish with a walk-through and a written list of anything left to correct."],
    ],
    ["Finish design and permits before demolition.", "Rough-ins go plumbing, ducts, then wiring.", "Countertops are templated after cabinets are installed.", "End with a written deficiency list."]],

  ["living-through-renovation", "home", "Living at home during a renovation",
    "Staying put saves rent, but it changes how the work has to be done. Plan for it with your contractor before the schedule is set.",
    [
      ["Decide honestly whether to stay", "You can usually live through a kitchen or a single bathroom. It gets hard when the only bathroom is out of service, when heat or water will be off for days, or when asbestos or lead paint has to be removed. Ask your contractor which weeks will be the worst and consider leaving only for those."],
      ["Set up a temporary kitchen", "Move the fridge, a microwave, a kettle, and a hot plate to a room with a sink nearby, even a laundry tub. Use the basement or a spare bedroom, not a room next to the work. Stock paper plates for the weeks when washing dishes in a bathtub loses its charm."],
      ["Contain the dust", "Ask for plastic barriers with zippered doors, floor protection on the path to the work area, and covers on return-air vents so the furnace does not spread dust through the house. Agree on a daily sweep. Fine drywall dust travels further than anyone expects."],
      ["Agree on house rules", "Settle working hours, where tools are stored overnight, which bathroom the crew uses, and how the house is secured at the end of each day. Fix a regular time each week to walk the site together. Small irritations stay small when there is a set time to raise them."],
    ],
    ["Find out which weeks you will lose water, heat, or the only bathroom.", "Build a temporary kitchen away from the work.", "Cover return-air vents to stop dust spreading.", "Hold a weekly walk-through at a fixed time."]],

  ["renovation-contract", "home", "What a good renovation contract includes",
    "A contract is the one document both sides will reread when something goes wrong. It should describe the job so clearly that a stranger could tell whether it was finished.",
    [
      ["A scope tied to drawings", "The contract should list the work room by room and refer to dated drawings and a specification of materials. Brand, model, and finish matter: 'porcelain floor tile' can mean ten prices. Anything agreed in conversation but not written down does not exist when memories differ."],
      ["Payments that follow progress", "Tie each payment to a milestone you can see, such as rough-ins passing inspection, rather than to dates. Keep the deposit modest. In Ontario the Construction Act generally requires owners to hold back 10 percent of each payment until the lien period ends; ask how the contractor handles holdback."],
      ["A written process for changes", "Changes are normal. What matters is that each one is priced and signed before the work is done. The contract should say that no extra is payable without a written change order showing the cost and the effect on the schedule."],
      ["Dates, warranty, and responsibilities", "Look for a start date, a target completion date, the warranty period on workmanship, and who obtains permits and books inspections. The contractor should name their liability insurer and provide a WSIB clearance certificate. Ontario's consumer protection rules also set out what a home renovation agreement must contain."],
    ],
    ["List materials by brand, model, and finish.", "Pay on visible milestones, not calendar dates.", "No change is payable without a signed change order.", "Ask how the 10 percent holdback will be handled."]],

  ["older-home-surprises", "home", "What older GTA homes hide behind the walls",
    "Houses built before the 1970s were made with materials no one uses now. Knowing what is likely in yours turns a surprise into a line in the budget.",
    [
      ["Old wiring", "Homes from before about 1950 may still have knob-and-tube wiring, and some built from the mid-1960s to the late 1970s have aluminum branch circuits. Neither is automatically dangerous, but both affect insurance and both need a licensed electrical contractor to assess. Opening walls is the cheapest moment to replace them."],
      ["Old pipes", "Galvanized steel supply lines corrode from the inside and reduce water pressure over decades. Some older homes are also connected to the street by a lead service pipe. Cast iron drain stacks can last a century and then crack. Ask your plumber to scope the drains with a camera before you tile over them."],
      ["Asbestos and lead", "Asbestos was used in plaster, floor tiles, pipe wrap, and vermiculite attic insulation until the 1980s, and lead was common in paint before 1960. They are harmless while sealed and hazardous when cut or sanded. Have suspect materials tested before demolition; Ontario has specific rules for how contractors must handle asbestos."],
      ["Structure altered by earlier owners", "Decades of renovations leave their mark: joists notched for plumbing, walls removed without a proper beam, chimneys left unsupported in the attic. An engineer's visit before you finalize the design costs little compared with discovering the problem after the drywall is up."],
    ],
    ["Have wiring assessed by a licensed electrical contractor.", "Scope old drains with a camera before closing floors.", "Test for asbestos and lead before any demolition.", "Bring in an engineer if walls or floors have been altered."]],

  // --------------------------------------------------------------- kitchen
  ["kitchen-layout", "kitchen", "Choosing a kitchen layout that fits the room",
    "Layout decides how a kitchen works every day for the next twenty years. The right one depends on the shape of the room more than on taste.",
    [
      ["Start from the room, not the photo", "Measure the room, mark doors, windows, and the plumbing stack, and note which walls are structural. A galley suits a long narrow room. An L-shape opens a corner room to the rest of the floor. A U-shape gives the most counter in a closed room. Islands need width that many older Toronto houses do not have."],
      ["Keep the working triangle short", "The sink, the cooking surface, and the fridge are the three points you walk between constantly. Keep each leg of that triangle roughly between four and nine feet, and keep the path clear of a through-route to the back door. The sink earns the best position because it is used most."],
      ["Moving plumbing and gas costs more than moving cabinets", "Relocating a sink means new drain and vent lines, and a moved gas range needs a licensed gas fitter. Shifting either by a few feet along the same wall is usually simple. Crossing the room or changing floors is where costs climb, so decide whether the new position is worth it."],
      ["Test it at full size", "Before ordering cabinets, tape the layout on the floor and stand cardboard boxes where the island and appliances will go. Open imaginary doors and walk through cooking a meal. Problems that hide in a drawing become obvious in ten minutes of pretending."],
    ],
    ["Let the room's shape pick the layout.", "Keep sink, stove, and fridge within a few steps of each other.", "Budget extra if the sink or gas line crosses the room.", "Tape the plan on the floor before ordering."]],

  ["kitchen-island-size", "kitchen", "Kitchen island sizes that actually work",
    "An island that is too big makes a kitchen harder to use than no island at all. The space around it matters more than the island itself.",
    [
      ["Clearances come first", "A widely used guideline is 42 inches of clear floor between the island and the counter opposite for one cook, and 48 inches where two people work back to back. Anything under 36 inches feels tight every time the dishwasher is open. Measure from the edge of the countertops and appliance handles, not the cabinet boxes."],
      ["A useful island has a minimum size", "Below about four feet long and two feet deep, an island is a cart. If the room cannot give you that plus the clearances, a peninsula attached to a wall gives the same counter and seating while using one fewer walkway."],
      ["Plan seating by the stool", "Allow about 24 inches of width for each seat. The overhang for knees should be around 15 inches at standard counter height and 12 inches at bar height. Deep overhangs in stone need brackets or a steel support, so tell the fabricator early."],
      ["Check what collides", "Open the oven, the dishwasher, and the fridge on your floor plan at the same time. Doors should not hit the island or each other, and someone seated should not block the path to the fridge. Put the dishwasher beside the sink, never across an aisle from it."],
    ],
    ["Allow 42 inches around the island, 48 for two cooks.", "Under four feet by two, choose a peninsula.", "Give each stool 24 inches of width.", "Open every appliance door on the plan at once."]],

  ["kitchen-storage", "kitchen", "Small kitchen, smarter storage",
    "A compact kitchen runs out of reachable space long before it runs out of cabinets. The fix is choosing what goes where.",
    [
      ["Put daily items between knee and shoulder", "The most valuable storage in any kitchen sits between about two and five feet off the floor. Everyday plates, glasses, pans, and oils belong there. High shelves and deep corners are for the stand mixer and the roasting pan that comes out twice a year."],
      ["Choose drawers over doors below the counter", "A base cabinet with shelves makes you kneel and reach to the back. Deep drawers bring the contents out to you and hold more in the same footprint. They cost more per cabinet and are worth it for every cabinet you open daily."],
      ["Use the full height of the room", "Run upper cabinets to the ceiling instead of leaving a dust shelf on top, and keep a folding step stool in a toe-kick drawer. A shallow floor-to-ceiling pantry only twelve inches deep stores more usable food than a deep cupboard because nothing hides behind anything else."],
      ["Clear the counter by design", "Counters disappear under appliances. Give the toaster and coffee maker a dedicated spot with an outlet inside a cabinet with a lift-up door, mount a rail for utensils, and add a pull-out for bins. Every item with a home is one less on the counter."],
    ],
    ["Store everyday items between knee and shoulder height.", "Pick deep drawers for base cabinets.", "Take cabinets to the ceiling.", "Give small appliances an enclosed spot with power."]],

  ["kitchen-countertops", "kitchen", "Countertop materials compared honestly",
    "Every countertop material has one thing it does badly. Choose the weakness you can live with.",
    [
      ["Quartz", "Engineered quartz is crushed stone bound in resin. It does not need sealing, resists stains, and comes in consistent patterns, which is why it dominates new kitchens. The resin is its weak point: a hot pan set straight on the surface can scorch it, and it is not suited to outdoor use."],
      ["Granite and marble", "Granite handles heat and hard use but should be sealed periodically to resist stains. Marble is softer and reacts with acids, so lemon juice and wine leave dull marks called etching no matter how carefully it is sealed. People who love marble accept the patina; people who want it to stay perfect should choose something else."],
      ["Laminate and solid surface", "Modern laminate is the most affordable option and looks far better than it did a generation ago, though it cannot be repaired once chipped or burned and limits you to drop-in sinks. Solid surface can be sanded to remove scratches and joined with invisible seams, but it marks more easily than stone."],
      ["Wood and porcelain", "Butcher block is warm, quiet, and repairable, and needs regular oiling and care around the sink. Large-format porcelain slabs shrug off heat, stains, and sunlight and can be very thin, but edges can chip and fabrication needs a shop experienced with the material."],
    ],
    ["Quartz: low maintenance, keep hot pans off it.", "Marble will etch; decide if you mind.", "Laminate is affordable but cannot be repaired.", "Ask who fabricates and installs before choosing porcelain."]],

  ["kitchen-timeline", "kitchen", "How long a kitchen remodel really takes",
    "The weeks of noise in your house are the short part. Most of a kitchen project happens before the old cabinets come out.",
    [
      ["Design and decisions", "Allow a month or more to settle the layout, choose cabinets, appliances, counters, tile, and fixtures, and get quotes. Rushing this stage is the main cause of changes later, and changes during construction are the main cause of delay. Order nothing until the layout is final."],
      ["Waiting for cabinets", "Custom and semi-custom cabinets commonly take six to twelve weeks from order to delivery, and some appliances take as long. A good contractor will not start demolition until delivery dates are confirmed, so the kitchen is not torn apart while everyone waits."],
      ["Construction", "With materials on hand, a kitchen that keeps its layout often takes four to eight weeks: demolition, rough plumbing and electrical, inspections, drywall, flooring, cabinets, then counters. Moving walls or plumbing, or uncovering old wiring, extends that."],
      ["The countertop gap", "Stone counters are measured only once the cabinets are installed and level, then cut in a shop. That step usually adds one to two weeks during which the kitchen looks nearly finished but has no sink. Plan for it, and ask whether a temporary plywood top and sink can be set up."],
    ],
    ["Finish every selection before ordering.", "Do not demolish until cabinets have a delivery date.", "Expect four to eight weeks of construction for a same-layout kitchen.", "Plan for one to two weeks without counters."]],

  ["kitchen-lighting", "kitchen", "Kitchen lighting in three layers",
    "One grid of pot lights makes a kitchen bright and still leaves you chopping in your own shadow. Good kitchens use three kinds of light on separate switches.",
    [
      ["General light", "Recessed fixtures or a central fitting give even light for moving around the room. Space them to wash the fronts of the cabinets rather than the middle of the floor, and put them on a dimmer. General light sets the level; it is not what you work by."],
      ["Task light", "Under-cabinet LED strips are the single most useful light in a kitchen because they put light on the counter in front of you instead of behind your head. Choose a continuous strip in a channel with a diffuser to avoid dots reflecting in a polished countertop."],
      ["Feature light", "Pendants over an island, a light inside glass-fronted cabinets, or a strip above the upper cabinets add depth in the evening when the working lights are off. Hang pendants roughly 30 to 36 inches above the island surface so they light the counter without blocking the view across it."],
      ["Colour and control", "Use the same colour temperature throughout, usually 2700K to 3000K for a warm white, and look for a colour rendering index of 90 or more so food looks like food. Put each layer on its own dimmer. All of this is wired at rough-in, so decide before the drywall goes up."],
    ],
    ["Put general, task, and feature lighting on separate switches.", "Under-cabinet strips matter more than extra pot lights.", "Match colour temperature across every fixture.", "Fix the lighting plan before drywall."]],

  // -------------------------------------------------------------- bathroom
  ["bathroom-waterproofing", "bathroom", "Bathroom waterproofing questions to ask",
    "Tile and grout are not waterproof. What keeps water out of your framing is a layer you will never see once the job is done, so ask about it before it is covered.",
    [
      ["What is behind the tile?", "Ask which waterproofing system will be used: a sheet membrane, a liquid-applied membrane, or foam board. Any of them works when installed as the manufacturer specifies. What does not work is tile set directly on drywall, or mixing products from different systems that were never tested together."],
      ["How does water reach the drain?", "The shower floor should slope about a quarter inch per foot towards the drain, and the waterproofing itself should be sloped, not just the tile on top. Benches, niches, and window sills inside the shower need the same slope so water never sits."],
      ["Will it be tested?", "A flood test means plugging the drain, filling the shower pan with water, marking the level, and checking it a day later. It takes almost no labour and catches leaks while they can still be fixed for the price of a tube of sealant. Ask for it in the contract."],
      ["Where does the membrane stop?", "Find out how far the waterproofing extends beyond the shower. Good practice carries it over the curb, up the walls to at least the shower head, and across the bathroom floor in front of the shower or tub. Corners and the joint around the drain are where most failures begin."],
    ],
    ["Ask for one complete waterproofing system from a single manufacturer.", "The membrane, not just the tile, must slope to the drain.", "Put a 24-hour flood test in the contract.", "Check how far the membrane extends beyond the shower."]],

  ["tile-selection", "bathroom", "Choosing tile that works with real-life maintenance",
    "A tile is a surface you will clean for twenty years. Pick it for how it behaves wet, dirty, and under bare feet as well as how it looks in the showroom.",
    [
      ["Porcelain for floors and wet areas", "Porcelain is denser and absorbs less water than ordinary ceramic, which makes it the default for floors and showers. Ceramic is easier to cut and perfectly good on walls. Natural stone is beautiful and needs sealing and gentler cleaners for the rest of its life."],
      ["Check the grip", "Polished tile is slippery when wet. For bathroom floors look for a matte or textured finish and ask for the wet slip rating; a dynamic coefficient of friction of 0.42 or higher is the common benchmark for level interior floors. Small mosaics on a shower floor add grip through their many grout lines."],
      ["Size changes the job", "Large-format tiles mean fewer grout lines to clean, but they need a very flat floor and more skill to set, which raises labour cost. On a sloped shower floor, tiles larger than a few inches cannot follow the slope without awkward cuts unless you use a linear drain."],
      ["Grout is half the maintenance", "Narrow joints with a colour-matched grout hide the most. White cement grout on a floor will not stay white. Epoxy and other stain-resistant grouts cost more and are harder to install, and repay it in the shower, where ordinary grout stains first."],
    ],
    ["Use porcelain on floors and in showers.", "Choose matte or textured tile underfoot.", "Large tiles need a flatter floor and a skilled setter.", "Spend on stain-resistant grout in the shower."]],

  ["bathroom-ventilation", "bathroom", "Bathroom fans: sizing, ducting, and noise",
    "A bathroom fan has one job, removing moist air before it condenses inside the walls. Most of the ones that fail are installed badly, not undersized.",
    [
      ["Size it to the room", "A simple rule is one cubic foot per minute of airflow for each square foot of floor in bathrooms up to about 100 square feet, with more for a separate toilet room or a large steam-prone shower. A fan that is slightly too big does no harm."],
      ["Send the air outside", "The duct must end outdoors through a wall or roof cap. Fans that blow into the attic or soffit move the moisture to a place where it does more damage. Use rigid or semi-rigid duct, keep the run short with few bends, and insulate it where it passes through cold space so it does not drip."],
      ["Buy the quiet one", "Fan noise is measured in sones. Models rated around one sone or less are quiet enough that people leave them running, which is the whole point. A loud fan gets switched off before the room is dry."],
      ["Make it run long enough", "The fan should run for about twenty minutes after a shower. A countdown timer or a humidity-sensing switch does this without anyone remembering. Leave a gap under the bathroom door so replacement air can get in."],
    ],
    ["Allow roughly 1 cfm per square foot of floor.", "Duct to the outdoors, never into the attic.", "Choose a fan rated about one sone or quieter.", "Fit a timer or humidity switch."]],

  ["curbless-shower", "bathroom", "Is a curbless shower right for your bathroom?",
    "A shower you can walk straight into looks clean and works for every age. It also asks more of the floor structure than a standard shower does.",
    [
      ["The floor has to drop", "For water to drain without a curb, the shower floor must sit lower than the rest of the room. That means recessing the subfloor between the joists, using a thin pre-sloped foam tray, or raising the bathroom floor to meet it. Joists cannot simply be notched; anything that cuts into structure needs an engineer's approval."],
      ["Drain choice shapes the tile", "A linear drain along one wall lets the floor slope in a single plane, so large tiles can run straight into the shower. A centre drain needs a four-way slope and small tiles. Decide on the drain before the framing work, because it fixes where the low point is."],
      ["More of the room gets wet", "Without a curb, splashes travel. Waterproof the whole bathroom floor, not just the shower, and consider a fixed glass panel. Put the shower head on the wall facing away from the door, and allow a generous shower area so spray lands inside it."],
      ["When a low curb is the better answer", "On a concrete slab, in a condo, or over joists that cannot be altered, a curbless shower may not be practical. A low curb of two inches or so gives most of the look and much less risk. It is a sensible fallback, not a failure."],
    ],
    ["Check whether the subfloor can be recessed before committing.", "Choose the drain type before framing.", "Waterproof the entire bathroom floor.", "A two-inch curb is a sound alternative."]],

  ["small-bathroom-layout", "bathroom", "Making a small bathroom work",
    "Many GTA bathrooms are about five feet by eight. You cannot add floor area, but you can stop wasting it.",
    [
      ["Keep the toilet where the stack is", "The toilet drains into the main stack, and moving it more than a short distance means reworking large pipes under the floor. The sink and shower are easier to move. If the budget is tight, redesign around the existing toilet position."],
      ["Swap the tub for a shower, if you can", "A walk-in shower in place of a tub makes a small room feel larger and is easier to use. Keep at least one bathtub somewhere in the house if you may sell to a family. Allow a shower at least 32 to 36 inches wide for comfort."],
      ["Free the floor", "A wall-hung vanity and a wall-mounted toilet with the tank inside the wall expose more floor, which is what makes a room read as bigger. A pocket door or an outward-swinging door returns the space a hinged door sweeps through. Check clearances in front of each fixture before you order."],
      ["Build storage into the walls", "The gaps between studs are free space. A recessed medicine cabinet, a niche in the shower, and a shallow cabinet above the toilet hold most of what a bathroom needs without projecting into the room. Plan them before plumbing and wiring are run through those bays."],
    ],
    ["Design around the existing toilet location.", "A shower in place of a tub opens a small room.", "Wall-hung fixtures and a pocket door free the floor.", "Plan recessed storage before rough-in."]],

  ["bathroom-heated-floor", "bathroom", "Heated bathroom floors: what to know before tiling",
    "Electric floor heat is one of the few luxuries that is simple to add during a renovation and almost impossible to add afterwards.",
    [
      ["How it works", "Thin heating cables or mats are laid on the subfloor and embedded in mortar under the tile. A wall thermostat with a sensor in the floor switches them on and off. In most bathrooms the system warms the tile for comfort; it does not replace the room's main heat."],
      ["It is electrical work", "The system needs its own circuit sized to the heated area, a thermostat with built-in ground-fault protection, and a notification filed with the Electrical Safety Authority like any other new wiring. The electrician and the tile setter must coordinate, because the cable goes in between their two jobs."],
      ["Heat only the floor you stand on", "Cables do not go under the vanity, the toilet, or a built-in tub. Mark the open floor area and buy the mat for that size; cables cannot be cut shorter on site. Extending heat into the shower floor is possible with products rated for it."],
      ["Test before, during, and after", "The installer should measure the cable's electrical resistance when it comes out of the box, after it is laid, and again after the tile is set, and record the readings on the warranty card. A cable nicked by a trowel is easy to fix before the tile goes down and very costly afterwards."],
    ],
    ["Add floor heat during the renovation, not later.", "It needs a dedicated circuit and an ESA notification.", "Size the mat to the open floor only.", "Insist on resistance tests at three stages."]],

  // -------------------------------------------------------------- basement
  ["basement-moisture", "basement", "Fix moisture before you finish a basement",
    "Finishing a damp basement hides the problem behind drywall until it becomes mould. Every dollar spent on water control comes before any dollar spent on finishes.",
    [
      ["Look for the signs", "White powdery deposits on the concrete, peeling paint, rust at the bottom of the furnace, a musty smell, and stains where the wall meets the floor all point to water. Tape a square of clear plastic to the slab for two days; droplets underneath mean moisture is coming up through the concrete."],
      ["Start outside", "Most basement water begins as rain landing too close to the house. Extend downspouts a couple of metres from the foundation, clean the eavestroughs, and regrade soil so it slopes away from the walls. These are the cheapest fixes and often the most effective."],
      ["Then deal with the foundation", "Persistent leaks need more: sealing cracks, an interior drainage channel leading to a sump pump, or excavating to waterproof the outside of the wall. Ask about a battery backup for the pump, since storms that flood basements also cut power."],
      ["Protect against the sewer", "A backwater valve stops sewage flowing back into the basement when the street sewer is overloaded. Some municipalities, Toronto among them, have offered subsidies for backwater valves and sump pumps; check what is currently available before the work is done, because approval often has to come first."],
    ],
    ["Test the slab with taped-down plastic for 48 hours.", "Fix grading and downspouts first.", "Add a battery backup to any sump pump.", "Ask your municipality about flood-protection subsidies."]],

  ["basement-suite", "basement", "Planning a legal basement apartment",
    "A second unit can pay for its own renovation, but only a legal one is insurable and safe. The rules are about getting people out in a fire.",
    [
      ["Check that your property allows it", "Ontario now permits additional residential units on most urban residential lots, but each municipality sets details such as parking and entrances, and many require second units to be registered or licensed. Confirm with your municipal building department before you design anything."],
      ["Height, light, and exits", "The Building Code sets minimum ceiling heights, window sizes, and a safe way out for a basement unit, with some allowances for existing houses. Low ceilings and small windows are the most common reasons a basement cannot be legalized without major work, so have these measured first."],
      ["Fire separation and alarms", "The unit must be separated from the rest of the house by rated walls, ceilings, and doors, and smoke and carbon monoxide alarms generally need to be interconnected so one triggers all. Shared heating ducts between units need attention too. This work is hidden in ceilings, so it is planned at the start."],
      ["Permits and inspections", "Creating a second unit requires a building permit and inspections at several stages, plus electrical inspection through the Electrical Safety Authority. Keep the final paperwork. Insurers and future buyers will ask for it, and it is what makes the rental income count when you refinance."],
    ],
    ["Confirm zoning and registration rules with your municipality.", "Measure ceiling height and windows before designing.", "Plan fire separation and interconnected alarms early.", "Keep the permit and inspection records."]],

  ["basement-ceiling-height", "basement", "Low basement ceilings: options from simple to major",
    "Older houses often have basements just under seven feet. There are ways to gain headroom, and they differ in cost by a factor of fifty.",
    [
      ["Move what hangs down", "Ducts, drain pipes, and beams usually sit lower than the joists themselves. Rerouting a duct trunk along a wall, replacing a wide duct with two flatter ones, and tidying plumbing can recover several inches across most of the room for a modest cost."],
      ["Choose a thin ceiling", "Drywall fixed directly to the joists loses the least height. A suspended tile ceiling loses several inches but keeps access to pipes and wiring. Slim LED fixtures need almost no depth. Painting an open ceiling one dark colour is a legitimate choice where height is tightest."],
      ["Lower the floor", "Real height comes from digging. Underpinning extends the foundation walls downward in sections so the floor can be lowered. Bench footing leaves the old footing in place and builds a ledge inside it, which is cheaper and gives up floor area around the perimeter."],
      ["Know what lowering involves", "Both methods are structural work that needs an engineer's design, a building permit, and a contractor who does this regularly. Plumbing drains under the slab usually have to be lowered or pumped. Get the house assessed before buying a property on the assumption that the basement can be dug out."],
    ],
    ["Reroute ducts and pipes before considering excavation.", "Drywall on the joists keeps the most height.", "Underpinning gains height; benching costs floor area.", "Lowering a floor needs an engineer and a permit."]],

  ["basement-insulation-floors", "basement", "Basement walls and floors: what goes against the concrete",
    "Concrete below ground is always a little damp and always cool. Materials that work upstairs fail down here unless the assembly is designed for that.",
    [
      ["Keep wood and paper off the concrete", "Wood studs and paper-faced drywall touching a foundation wall or slab will eventually absorb moisture. Use a pressure-treated bottom plate with a gasket under it, hold framing slightly off the wall, and choose mould-resistant board for the lower part of the walls."],
      ["Insulate with materials that tolerate moisture", "Rigid foam boards or closed-cell spray foam applied to the foundation wall are commonly used because they do not hold water and they keep warm indoor air from reaching cold concrete. Ask your contractor how the wall manages vapour and how it satisfies the local inspector."],
      ["Lift the floor off the slab", "A subfloor makes the room warmer and protects the finished floor. Options include dimpled plastic panels topped with wood, or rigid foam under plywood. Each uses an inch or more of ceiling height, so decide before you set stair and door heights."],
      ["Pick flooring that forgives water", "Luxury vinyl plank, tile, and sealed concrete survive a minor leak. Solid hardwood does not belong in a basement, and ordinary laminate swells when wet. If you want carpet, use tiles that can be lifted and dried."],
    ],
    ["Separate all wood from concrete.", "Use foam insulation against foundation walls.", "Account for subfloor thickness in ceiling height.", "Choose vinyl plank or tile over hardwood."]],

  ["basement-lighting", "basement", "Lighting a basement so it stops feeling like one",
    "Basements feel like basements because of low ceilings, small windows, and one flat sheet of light. All three can be softened.",
    [
      ["Use slim fixtures, and more of them", "Thin LED fixtures fit ceilings with almost no cavity. Use more fixtures at lower brightness rather than a few bright ones, and put them on dimmers. Even coverage with no dark corners does more than raw brightness to make a low room comfortable."],
      ["Light the walls", "Light aimed at walls makes a room feel wider and taller than light aimed at the floor. Place a row of fixtures close to a feature wall, add a strip above built-in shelving, or use wall sconces. Table and floor lamps help too, because light at eye level reads as a living room."],
      ["Borrow daylight", "Enlarging a window well, replacing a small window with a larger one, or fitting a glazed door to a walkout changes a basement more than any fixture. Cutting a bigger opening in a foundation wall is structural work and needs a permit and a proper lintel."],
      ["Help the light travel", "Pale walls and ceilings, a light floor, and a few glossy surfaces bounce light further. Avoid dividing the space into small dark rooms where an open plan would do. Use glass in interior doors to carry light from windowed rooms into the middle."],
    ],
    ["More fixtures at lower output beat a few bright ones.", "Aim light at walls, not just the floor.", "A larger window is structural work but transforms the room.", "Keep finishes pale and the plan open."]],

  ["basement-radon", "basement", "Radon and finished basements",
    "Radon is a radioactive gas from the ground that collects in basements. You cannot see or smell it, and testing is cheap, so test before you spend money finishing the space.",
    [
      ["Why it matters", "Long-term exposure to radon is the leading cause of lung cancer in people who have never smoked. It enters through cracks, floor drains, and gaps around pipes, and levels vary house to house on the same street. The only way to know yours is to measure."],
      ["How to test", "Health Canada recommends a long-term test of at least three months, ideally over the heating season, with the detector placed in the lowest level where someone spends several hours a day. Kits are inexpensive and are mailed to a lab for the result."],
      ["What the number means", "The Canadian guideline is 200 becquerels per cubic metre. Above that, Health Canada advises reducing the level, sooner if the reading is much higher. There is no completely safe level, so many people act on readings below the guideline when they are renovating anyway."],
      ["Fixing it during a renovation", "The standard fix is a pipe through the slab connected to a small fan that vents soil gas outdoors. It is far easier to install before floors and walls are finished. Use a contractor certified under the Canadian National Radon Proficiency Program and retest afterwards."],
    ],
    ["Test for at least three months before finishing.", "The Canadian guideline is 200 Bq/m³.", "Install mitigation before floors and walls go in.", "Use a C-NRPP certified professional and retest."]],

  // -------------------------------------------------------------- addition
  ["addition-up-or-out", "addition", "Building up or building out",
    "Both add the same square footage on paper. They differ in cost, in disruption, and in what your lot and your foundation will allow.",
    [
      ["What zoning permits", "Every lot has limits on height, how much of it can be covered by building, and how close you can build to each boundary. A rear addition uses up yard and lot coverage; a second storey runs into height limits. Look up your zoning before you favour either."],
      ["Building out", "A ground-floor addition needs a new foundation dug below the frost line, which is the expensive part, but the existing house stays mostly intact while it is built. You lose garden, and the middle of the house can end up darker unless the design brings light in."],
      ["Building up", "A second storey keeps the yard and avoids new foundations, but the existing walls and footings must be able to carry the load, which an engineer has to confirm. The roof comes off, so most families move out for several months, and every room below is affected."],
      ["Compare the whole cost", "Building up often costs more per square foot once you include structural reinforcement, new stairs that take space from the ground floor, temporary housing, and repairs to the rooms below. Building out is simpler to price. Ask a designer to sketch both before you commit."],
    ],
    ["Check height, coverage, and setback limits first.", "Out needs a foundation but leaves the house liveable.", "Up needs an engineer and usually a move-out.", "Price both options, including temporary housing."]],

  ["addition-foundation", "addition", "Joining a new addition to an old house",
    "The line where new meets old is where additions crack, leak, and feel like a different building. Most of the care goes into that joint.",
    [
      ["New foundations move differently", "An old house finished settling decades ago. A new foundation will settle slightly in its first years. Footings must go below the frost line and bear on undisturbed soil, and the designer has to decide whether to tie the two structures rigidly together or allow a controlled joint between them."],
      ["Opening the old wall", "Connecting the spaces means cutting through an exterior wall that holds up the house. That opening needs a beam and posts sized by an engineer, with loads carried down to proper footings. Temporary supports stay in place until the new beam is carrying the weight."],
      ["Keep water out of the seam", "Where the new roof meets the old wall, flashing and membrane have to be layered so water runs over each joint, not into it. Flat or low-slope roofs against a wall are especially unforgiving. Ask how this junction is detailed on the drawings."],
      ["Heating and floor levels", "The existing furnace may not have the capacity or duct reach for the new space; a separate heat pump for the addition is often the cleaner answer. Decide early whether the floors will meet level, since old floors are rarely flat and a step is hard to remove later."],
    ],
    ["Footings go below the frost line on undisturbed soil.", "An engineer sizes the beam for any opening in the old wall.", "Ask to see the roof-to-wall flashing detail.", "Check heating capacity before extending ducts."]],

  ["adu-design", "addition", "Planning a garden suite or laneway house",
    "A small second house in the back yard can hold family or a tenant. Whether your lot can take one depends on a few measurements you can check in an afternoon.",
    [
      ["Start with access and distances", "The rules that rule out most lots concern emergency access: how far the suite's door is from the street and how wide the path to it is. Setbacks from property lines and the main house, and the maximum footprint and height, come next. Measure these before you fall for a floor plan."],
      ["Services come from the main house", "Water, sewer, and electricity usually run underground from the existing house, which may need a larger electrical service to cope. Trenching through a finished garden and under a driveway is a real cost. Find out early where the lines can run."],
      ["Design for privacy on both sides", "Place windows so the suite does not look straight into the main house or the neighbours' yards, and give each dwelling its own outdoor space and path. Sound and light at night matter as much as views. A suite that feels independent is easier to rent and easier to live beside."],
      ["Compare ways to build", "Site-built, panelized, and factory-built modular suites differ in schedule, price certainty, and design freedom. Modular needs crane access to the yard. Ask each builder what is included, particularly foundations, service connections, and permits, since these are often quoted separately."],
    ],
    ["Measure access distance and path width first.", "Budget for trenching services from the main house.", "Give each dwelling private outdoor space.", "Check what each builder's price leaves out."]],

  ["permit-timeline", "addition", "Permit timelines homeowners should expect",
    "The permit office is rarely the slow part. Most of the waiting happens before a complete application is ever submitted.",
    [
      ["What needs a permit", "In Ontario you generally need a building permit for additions, structural changes, new or relocated plumbing, changes to heating systems, new openings in exterior walls, and finishing a basement as living space. Painting, flooring, and replacing cabinets in the same place usually do not. When unsure, ask the municipality before starting."],
      ["Zoning comes before the Building Code", "The municipality first checks that the proposal fits the zoning by-law. If it does not, you need a minor variance from the Committee of Adjustment, which involves a public notice and a hearing and commonly adds a few months. Many homeowners learn this only after drawings are finished."],
      ["Review of a complete application", "Ontario sets target times for municipalities to review a complete application, as short as ten business days for a house. The clock only applies when everything required is submitted. Missing drawings, engineering, or forms restart the conversation, which is why complete applications matter."],
      ["Inspections during the work", "A permit lists the stages at which an inspector must see the work, such as footings, framing, plumbing, insulation, and final. Covering work before it is inspected can mean opening it up again. Agree with your contractor who books each inspection and keep the signed-off permit card."],
    ],
    ["Ask the municipality if your project needs a permit.", "Check zoning before paying for full drawings.", "Submit a complete application to keep review short.", "Never cover work before its inspection."]],

  ["addition-design-team", "addition", "Who draws the plans: architect, designer, or engineer",
    "An addition needs drawings a municipality will accept and a builder can price. Several kinds of professional can produce them, and they are not interchangeable.",
    [
      ["Architects", "An architect licensed in Ontario can design any building and will usually lead the project from concept through construction, coordinating engineers and reviewing the builder's work. For a complex addition, a tight site, or a house you care about architecturally, that continuity is what you are paying for."],
      ["Qualified designers", "For houses, Ontario also allows drawings to be prepared by designers who hold a Building Code Identification Number, known as a BCIN, showing they have passed provincial exams. Many design-build firms and technologists work this way. It is often the economical route for a straightforward addition."],
      ["Engineers", "A structural engineer designs the parts that hold the building up: beams over new openings, foundations, underpinning, and anything unusual. Their stamped drawings are submitted with the permit application. Most additions need one for at least part of the work, whoever does the overall design."],
      ["Choosing who leads", "Decide whether you want an independent designer who then helps you tender the job to builders, or a design-build firm that does both under one contract. The first gives you competing prices and an advocate; the second gives one point of responsibility. Either works with clear drawings and scope."],
    ],
    ["Architects suit complex or design-led projects.", "A BCIN designer can prepare permit drawings for a house.", "Structural changes need an engineer's stamped drawings.", "Choose between independent design and design-build."]],

  ["addition-neighbours", "addition", "Variances, hearings, and your neighbours",
    "If your addition does not fit the zoning by-law exactly, you will ask a public committee for permission, and your neighbours will be told. How you handle that shapes the result.",
    [
      ["What a minor variance is", "A minor variance is permission to depart slightly from a zoning rule, such as building a little closer to the lot line or a little taller than allowed. A local Committee of Adjustment decides whether the request is minor, appropriate, and in keeping with the intent of the by-law and official plan."],
      ["How the process runs", "You apply with drawings and a fee. The municipality posts a sign and mails notice to owners near your property, staff may comment, and a public hearing is scheduled. After the decision there is a set period in which it can be appealed. From application to a final decision typically takes a few months."],
      ["Talk to neighbours before the notice arrives", "A letter from the city is a poor way to learn that the house next door is growing. Show neighbours the drawings beforehand, explain what you are asking for, and listen. Concerns about windows, shadows, and drainage can often be designed out, and letters of support carry weight."],
      ["Ask for what you need and no more", "Committees look at whether each variance is necessary. A design that needs one small variance is treated very differently from one that needs six. Have your designer test whether a modest change removes a variance altogether, and be ready to explain why the remaining ones matter."],
    ],
    ["A variance must be minor and fit the intent of the by-law.", "Allow a few months for notice, hearing, and appeal period.", "Show neighbours the drawings before the city does.", "Reduce the number of variances wherever the design allows."]],

  // ------------------------------------------------------------ commercial
  ["commercial-lease-fitout", "commercial", "Read your lease before you design the space",
    "For a tenant, the lease decides who pays for what, what you may change, and what you must undo when you leave. Read it with your contractor before the first sketch.",
    [
      ["Landlord's work and tenant's work", "Leases usually include a schedule dividing construction between landlord and tenant. Check what condition the space will be handed over in: bare shell, existing finishes, working heating and cooling, a washroom. Gaps between what you assumed and what the schedule says become your cost."],
      ["Allowances and rent-free time", "A tenant improvement allowance is money the landlord contributes to your build-out, normally paid after the work is finished and proven with invoices, so you finance it first. A fixturing period is time to build before rent starts. Both are negotiated before signing, not after."],
      ["Approvals and house rules", "Most leases require the landlord to approve your drawings and your contractor, and set rules for working hours, deliveries, noise, and insurance. Some require you to use the building's own trades for work on fire alarm or sprinkler systems. Build the approval time into your schedule."],
      ["What happens at the end", "A restoration clause can oblige you to remove everything you installed and return the space to its original state. Negotiate which improvements may stay. It is far cheaper to settle this in the lease than to demolish a kitchen in your final month."],
    ],
    ["Confirm the handover condition in writing.", "Allowances are usually paid after you have spent the money.", "Allow time for landlord approval of drawings.", "Negotiate the restoration clause before signing."]],

  ["cafe-before-opening", "commercial", "Cafe build-out: what to settle before construction",
    "A cafe is a small space with the plumbing, ventilation, and inspection load of a much bigger one. The decisions that hurt most to change are the ones buried in floors and ceilings.",
    [
      ["Talk to public health first", "Food premises in Ontario must meet provincial regulations enforced by the local public health unit, covering handwashing sinks, dishwashing, surfaces that can be cleaned, and storage. Many units will review plans before you build. Changing a sink location on paper costs nothing."],
      ["Plan the plumbing around the counter", "Espresso machines, ice makers, dishwashers, and several sinks all need water and drains, and many municipalities require a grease interceptor. Lay out the bar equipment before the floor is cut for drains. Moving a drain after the slab is patched is the classic expensive change."],
      ["Check power and ventilation", "Commercial espresso machines, ovens, and refrigeration draw more power than a retail unit may have. Confirm the electrical service early. Simple baking and reheating may not need a full exhaust hood, but cooking that produces grease does, and that is a major system."],
      ["Work backwards from opening day", "List every approval needed to open: building permit final, electrical inspection, fire inspection, public health, and a business licence. Each has its own lead time. Staff training and stocking need a finished space, so leave at least a week between the last inspection and the first customer."],
    ],
    ["Have public health review the plan before building.", "Fix equipment positions before cutting floor drains.", "Confirm electrical capacity for your machines.", "List every approval and its lead time."]],

  ["restaurant-kitchen-exhaust", "commercial", "Commercial kitchen ventilation basics",
    "The exhaust system is often the single largest cost in a restaurant build and the one that decides whether a space can be a restaurant at all.",
    [
      ["When a full hood is required", "Cooking that produces grease-laden vapour, such as frying, grilling, and most range-top cooking, requires a commercial hood with a fire suppression system built to the standards referenced by Ontario's building and fire codes. Equipment that only produces heat or steam has lighter requirements."],
      ["The duct needs a route out", "Grease duct is welded steel that must run to the outdoors, usually up to the roof, with clearances from anything combustible and access doors for cleaning. In a multi-storey building, whether a shaft exists for it is the first question. Ask before you sign a lease."],
      ["Air out means air in", "Every cubic foot of air the hood removes must be replaced, and in a Canadian winter that replacement air has to be heated. A make-up air unit is part of the system. Without it the kitchen pulls air through the front door and exhaust fans underperform."],
      ["It is engineered and inspected", "A mechanical engineer designs the hood, duct, fan, and make-up air together, and the drawings go in with the permit. The suppression system is installed and certified by a specialist, and the whole assembly needs regular professional cleaning for as long as you operate."],
    ],
    ["Grease-producing cooking needs a hood with fire suppression.", "Confirm a duct route to the roof before leasing.", "Budget for heated make-up air.", "The system must be engineered, permitted, and cleaned regularly."]],

  ["office-fitout", "commercial", "Office fit-out: what to check before you accept the space",
    "The last week of an office project decides whether you inherit a working space or a list of small problems. Know what to ask for at handover.",
    [
      ["Walk it with a list", "Before final payment, walk every room with the contractor and record anything incomplete or defective: doors that do not latch, damaged ceiling tiles, missing cover plates, paint touch-ups. One shared, dated list with a completion date for each item avoids weeks of back-and-forth."],
      ["Test the systems, not just the finishes", "Check that every outlet and data port works, that each room's temperature can be controlled, and that lighting controls do what was specified. Ask for the air balancing report, which shows each room is receiving its designed airflow, and the cable test results for network wiring."],
      ["Collect the paperwork", "You should receive as-built drawings showing what was actually installed, operating manuals and warranties for equipment, and inspection certificates, including fire alarm verification where the system was altered. Keep them together; your landlord may require copies and the next renovation will need them."],
      ["Confirm you may occupy", "Where a permit was required, the space generally cannot be occupied until the final inspection is passed. Make sure the permit is closed, not just that the work is finished. An open permit can surface years later when the building is sold or refinanced."],
    ],
    ["Keep one dated deficiency list with deadlines.", "Ask for the air balancing and cable test reports.", "Collect as-builts, manuals, and warranties.", "Confirm the permit has been closed."]],

  ["retail-accessibility", "commercial", "Accessibility in small commercial spaces",
    "Making a shop or office usable by everyone is partly law and mostly detail. The inexpensive time to get it right is while the walls are open.",
    [
      ["When the rules apply", "Ontario's Building Code sets barrier-free requirements that apply to new construction and to extensive renovations, with the specifics depending on the size and use of the space. Your designer should confirm early which requirements your project triggers, since they affect the layout."],
      ["Getting in", "Look at the route from the sidewalk to the door: a level or gently ramped approach, a door wide enough for a wheelchair, a threshold low enough to roll over, and hardware that works with a closed fist. A power door operator is sometimes required and often worth adding regardless."],
      ["Moving around", "Keep aisles and corridors clear and wide, provide turning space where people need to change direction, and put part of the service counter at a height usable from a seated position. Good, even lighting and clear contrast between floors, walls, and doors help people with low vision."],
      ["Washrooms", "An accessible washroom needs more floor area than a standard one for turning and transfer, plus grab bars, a suitable sink, and reachable fixtures. Because it takes space, it should be placed on the plan first, not fitted into whatever is left."],
    ],
    ["Confirm which barrier-free requirements your renovation triggers.", "Check the whole route from sidewalk to counter.", "Lower part of the service counter.", "Place the accessible washroom on the plan first."]],

  ["commercial-after-hours", "commercial", "Renovating while the business stays open",
    "Closing for a renovation costs revenue; staying open costs time and money on the build. Most businesses do a mix, and the plan needs to be explicit about which is which.",
    [
      ["Divide the work into phases", "Split the space so one area is under construction while the rest trades normally, then swap. Each phase needs its own temporary walls, exits, and services. Phasing extends the schedule, so compare its cost against a short full closure before assuming staying open is cheaper."],
      ["Night and weekend work", "Noisy, dusty, or disruptive tasks can be done after hours. Expect to pay a premium for that labour and to lose some efficiency, since crews set up and clean up every shift. Check your lease and local noise by-laws for permitted hours."],
      ["Keep customers and staff safe", "Construction areas must be physically separated with solid, dust-tight partitions, not tape. Exits, fire alarms, sprinklers, and emergency lighting have to stay in working order throughout, and any temporary shutdown needs to be planned with the landlord and the fire department's requirements in mind."],
      ["Tell people what is happening", "Post clear signs about what is open, where the entrance is, and when the work will end. Brief staff weekly so they can answer questions. Customers forgive disruption they understand, and a visible finish date gives them a reason to return."],
    ],
    ["Cost a phased build against a short closure.", "Budget a premium for after-hours labour.", "Life-safety systems must stay live during the work.", "Sign the entrance and publish the finish date."]],
];

const WORDS_PER_MINUTE = 220;

export const guides = raw.map(([id, category, title, summary, sections, takeaways]) => {
  const words = [summary, ...sections.flat(), ...takeaways].join(" ").split(/\s+/).length;
  return { id, category, title, summary, sections, takeaways, minutes: Math.max(2, Math.round(words / WORDS_PER_MINUTE)) };
});

export const guidesUpdated = "November 2026";
