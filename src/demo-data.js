// Demonstration data. Every company, person, project and review in this file
// is made up. It is loaded only by the demo version at /demo/ and never by
// the public site.

const C = (id, name, tagline, city, founded, crew, replies, rating, reviewCount, services, areas, tags, credentials, about, projects, reviews) => ({
  id, name, tagline, city, founded, crew, replies, rating, reviewCount, services, areas, tags, credentials, about,
  projects: projects.map(([title, service, area, weeks, summary, finishes]) => ({ title, service, area, weeks, summary, finishes })),
  reviews: reviews.map(([person, area, service, date, stars, text]) => ({ name: person, area, service, date, rating: stars, text })),
});

const insured = "Liability insurance on file";
const wsib = "WSIB clearance on file";

const list = [
  C("harbour-pine", "Harbour & Pine Renovations", "Whole-home renovations for older Toronto houses", "Toronto", 2011, 14, "within 4 hours", 4.9, 132,
    ["home", "kitchen", "bathroom"], ["Toronto", "East York", "Etobicoke"], ["Design-build", "Older homes", "Fixed-price contracts"],
    [insured, wsib, "BCIN-qualified designer on staff"],
    ["Harbour & Pine takes on houses built before 1960, the kind with knob-and-tube in the walls and a kitchen that was last touched in the seventies. The team designs and builds under one contract, so the person who drew the plan is on site when a wall is opened.", "Whole-house projects run four to eight months. Every job gets a site lead who sends a written update each Friday with photos, the week's spending against budget, and what is happening next."],
    [
      ["Riverdale semi, full gut", "home", "Riverdale", 26, "Rewired, replumbed, and reinsulated a 1912 semi, opened the main floor with a steel beam, and added a second bathroom upstairs.", ["White oak floors", "Plaster-look walls", "Unlacquered brass"]],
      ["Galley kitchen opened to the dining room", "kitchen", "Leslieville", 9, "Removed a bearing wall, moved the range to the outside wall for direct venting, and put an island in the opened room.", ["Painted shaker fronts", "Honed quartz", "Handmade tile"]],
      ["Third-floor ensuite under the roof", "bathroom", "The Beaches", 7, "Fitted a shower, vanity, and toilet into a dormer with a sloped ceiling, with a skylight positioned over the shower.", ["Terrazzo floor", "Fluted glass", "Matte black fittings"]],
    ],
    [
      ["Priya S.", "Riverdale", "home", "2026-09", 5, "They found rotten joists under the old bathroom on day three. We had a price for the fix by the next morning and it matched the final invoice to the dollar. The Friday updates meant we never had to chase anyone."],
      ["Marcus T.", "Leslieville", "kitchen", "2026-06", 5, "Nine weeks, as promised. The site lead talked us out of a second sink we would never have used, and the island he drew instead is now where we eat most meals."],
      ["Helen and Raj", "East York", "home", "2026-03", 4, "Excellent work and a tidy site. We lost two weeks waiting on windows, which was the supplier's doing, but I would have liked to hear about it sooner."],
      ["Danielle O.", "The Beaches", "bathroom", "2025-12", 5, "Fitting a full bathroom under that roof looked impossible. The drawings showed exactly where our heads would clear, and they do."],
    ]),

  C("kestrel-kitchens", "Kestrel Kitchen & Bath", "Kitchens and bathrooms, designed in-house", "Mississauga", 2014, 9, "the same day", 4.8, 96,
    ["kitchen", "bathroom"], ["Mississauga", "Oakville", "Etobicoke"], ["In-house design", "Custom cabinetry", "3D drawings"],
    [insured, wsib, "Licensed plumber on staff"],
    ["Kestrel does two rooms and does them repeatedly. A designer measures your space, draws it in three dimensions, and walks you through the plan before anything is ordered. Cabinets are built by a shop in Mississauga the company has used since it opened.", "Because the team sticks to kitchens and bathrooms, it can give a firm schedule. Demolition never starts until the cabinets have a delivery date."],
    [
      ["Port Credit kitchen with a walk-in pantry", "kitchen", "Port Credit", 8, "Borrowed space from an oversized mudroom to create a pantry, which freed the kitchen walls for windows instead of upper cabinets.", ["Rift-cut oak", "Soapstone counters", "Aged brass pulls"]],
      ["Primary bathroom with a curbless shower", "bathroom", "Lorne Park", 6, "Recessed the subfloor between joists with an engineer's detail so the shower floor runs level with the room.", ["Large-format porcelain", "Linear drain", "Walnut vanity"]],
      ["Condo kitchen within building rules", "kitchen", "City Centre", 5, "Kept plumbing in place to satisfy the condo board, replaced every surface, and scheduled deliveries around the service elevator.", ["Flat-panel laminate", "Compact quartz", "Integrated lighting"]],
    ],
    [
      ["Tomasz K.", "Port Credit", "kitchen", "2026-10", 5, "The 3D drawing was so close to the finished kitchen that my wife put them side by side on her phone. No surprises at any point."],
      ["Aisha M.", "Lorne Park", "bathroom", "2026-07", 5, "Other contractors told us a curbless shower could not be done on our second floor. Kestrel brought an engineer, got it done, and flood-tested it in front of us."],
      ["Gordon P.", "City Centre", "kitchen", "2026-04", 4, "Good result and they handled the condo paperwork themselves. One cabinet door arrived damaged and took three weeks to replace."],
      ["Mei L.", "Clarkson", "kitchen", "2026-01", 5, "They told us not to demolish until the cabinets were confirmed. Our neighbours spent two months without a kitchen with another company. We spent three weeks."],
    ]),

  C("ninebark", "Ninebark Build Co.", "Additions and structural renovations", "Toronto", 2008, 18, "within a day", 4.9, 94,
    ["addition", "basement", "home"], ["Toronto", "North York", "Scarborough"], ["Permit support", "Structural work", "Project management"],
    [insured, wsib, "Structural engineer on retainer"],
    ["Ninebark builds the projects that need an engineer: second storeys, rear additions, underpinned basements, and houses where walls are coming out. The company prepares permit drawings with its own designer and manages the application through to the final inspection.", "Clients get a single schedule that shows every inspection and delivery, updated weekly. The company owns its own shoring and excavation equipment, which keeps structural work from waiting on subcontractors."],
    [
      ["Two-storey rear addition", "addition", "Bloor West Village", 30, "Added 620 square feet over two floors behind a detached house, with a minor variance for depth approved at the first hearing.", ["Standing-seam metal", "Triple-pane windows", "Engineered oak"]],
      ["Basement lowered by underpinning", "basement", "The Junction", 16, "Lowered the slab by 22 inches in sections, replaced the drains, and finished the space as a family room and office.", ["Polished concrete", "Birch plywood millwork", "Recessed lighting"]],
      ["Bungalow topped with a second storey", "addition", "Scarborough Village", 34, "Reinforced the existing foundation, framed a new second floor, and reused the original roof trusses over the garage.", ["Fibre-cement siding", "Black window frames", "Maple stair"]],
    ],
    [
      ["Olivia R.", "Bloor West Village", "addition", "2026-08", 5, "Ninebark went to the committee hearing with us and had already spoken to both neighbours. The variance took ten minutes."],
      ["Devon and Cara", "The Junction", "basement", "2026-05", 5, "Watching them underpin the house in sections was nerve-racking and they explained every stage. Not a single crack upstairs."],
      ["Samuel W.", "Scarborough Village", "addition", "2026-02", 5, "We moved out for five months, as they said we would. The schedule they gave us in week one was right to within eight days."],
      ["Farah N.", "North York", "home", "2025-11", 4, "Solid structural work. Finishing trades were not quite as sharp as the framing crew, though every item on the deficiency list was fixed."],
    ]),

  C("quarterbond", "Quarterbond Tile & Stone", "Tile, stone, and waterproofing specialists", "Markham", 2016, 7, "within 4 hours", 5.0, 128,
    ["bathroom", "kitchen", "commercial"], ["Markham", "Richmond Hill", "Scarborough"], ["Waterproofing", "Large-format tile", "Natural stone"],
    [insured, wsib, "Certified membrane installer"],
    ["Quarterbond sets tile and stone and nothing else. The crew installs complete waterproofing systems from a single manufacturer, flood-tests every shower for 24 hours, and photographs the membrane before any tile covers it.", "Homeowners hire Quarterbond directly for bathrooms and backsplashes. General contractors bring them in for the showers they do not want to warranty themselves."],
    [
      ["Steam shower in book-matched marble", "bathroom", "Unionville", 5, "Sloped the ceiling for condensation, sealed the enclosure with a vapour-rated membrane, and matched the veining across four slabs.", ["Calacatta marble", "Mitred edges", "Brushed nickel"]],
      ["Restaurant floor laid overnight", "commercial", "Markham Centre", 2, "Laid 1,900 square feet of slip-rated porcelain over six nights so the restaurant never closed for service.", ["Slip-rated porcelain", "Epoxy grout", "Cove base"]],
      ["Full-height kitchen backsplash", "kitchen", "Cornell", 1, "Templated and installed a single porcelain slab behind the range with cut-outs for outlets hidden under the upper cabinets.", ["Sintered slab", "Colour-matched silicone", "Hidden outlets"]],
    ],
    [
      ["Jonathan C.", "Unionville", "bathroom", "2026-09", 5, "They sent photos of the membrane and the flood test before tiling. I have never had a trade prove their work like that."],
      ["Lin H.", "Markham Centre", "commercial", "2026-06", 5, "Six nights, no missed service, and the floor was dry and clean for staff every morning. Exactly what they quoted."],
      ["Rebecca A.", "Cornell", "kitchen", "2026-03", 5, "One slab, no seams, outlets out of sight. The installer spent an hour on the layout before making a single cut."],
      ["Navid F.", "Thornhill", "bathroom", "2025-12", 5, "Our last shower leaked into the kitchen ceiling within two years. Quarterbond rebuilt it and explained every layer while doing it."],
    ]),

  C("clearspace", "Clearspace Renovation", "Whole-home renovation with clear budgets", "Richmond Hill", 2013, 12, "the same day", 4.8, 76,
    ["home", "kitchen", "bathroom"], ["Richmond Hill", "Vaughan", "Aurora"], ["Itemized quotes", "Bilingual team", "Design-build"],
    [insured, wsib],
    ["Clearspace prices every job line by line: each room, each trade, each allowance. Clients see where the money goes before signing and can remove or defer items without renegotiating the whole contract.", "The team works in English and Mandarin. Projects range from a single kitchen to full interior renovations of detached homes in York Region."],
    [
      ["Main floor reworked for three generations", "home", "Bayview Hill", 18, "Converted a formal dining room into a ground-floor bedroom with an accessible bathroom, and widened the kitchen for two cooks.", ["Wide-plank maple", "Solid-surface counters", "Pocket doors"]],
      ["Kitchen with a separate wok station", "kitchen", "Oak Ridges", 10, "Built a ventilated secondary kitchen behind the main one with a high-output burner and its own exhaust to the exterior.", ["Stainless counters", "Matte lacquer fronts", "Porcelain floor"]],
      ["Two bathrooms renovated back to back", "bathroom", "Mill Pond", 7, "Shared one plumbing wall between a hall bathroom and an ensuite, which shortened the schedule and the pipe runs.", ["Textured ceramic", "Floating oak vanities", "Backlit mirrors"]],
    ],
    [
      ["Wei Z.", "Bayview Hill", "home", "2026-08", 5, "My parents moved in with us and Clearspace planned the whole floor around them. The quote had forty-one lines and the invoice had forty-one lines."],
      ["Andrea B.", "Oak Ridges", "kitchen", "2026-05", 5, "We cook a lot with high heat. The second kitchen keeps the smoke out of the house and the main kitchen clean."],
      ["Kevin and Mina", "Mill Pond", "bathroom", "2026-02", 4, "Both bathrooms done in seven weeks. Communication was strong during the build and a bit slower once they were finished."],
      ["Sunita D.", "Aurora", "home", "2025-11", 5, "We cut the basement from the scope halfway through to stay on budget. Because the quote was itemized, that took one email."],
    ]),

  C("oakridge", "Oakridge Commercial", "Retail and hospitality build-outs", "Mississauga", 2009, 22, "within a day", 4.7, 63,
    ["commercial"], ["Mississauga", "Brampton", "Toronto"], ["Retail", "After-hours work", "Landlord coordination"],
    [insured, wsib, "Approved contractor for several GTA landlords"],
    ["Oakridge builds shops, clinics, and restaurants in plazas and street-front units. The company handles landlord approvals, permit applications, and inspections, and hands over as-built drawings and manuals at the end.", "Much of the work happens outside trading hours. A dedicated night crew means occupied buildings stay open during a renovation."],
    [
      ["Dental clinic in a plaza unit", "commercial", "Meadowvale", 12, "Divided a former retail unit into five treatment rooms with plumbing, compressed air, and lead-lined walls for imaging.", ["Sheet vinyl", "Solid-core doors", "Acoustic ceiling"]],
      ["Bakery cafe with an open kitchen", "commercial", "Streetsville", 10, "Installed a grease interceptor, a hood for the ovens, and a service counter built to public health requirements.", ["Quarry tile", "Butcher-block counter", "Glazed partition"]],
      ["Boutique refit completed in phases", "commercial", "Square One", 6, "Rebuilt the store half at a time behind hoarding so it traded throughout, with noisy work done overnight.", ["Polished plaster", "Oak slat wall", "Track lighting"]],
    ],
    [
      ["Dr. Amara I.", "Meadowvale", "commercial", "2026-07", 5, "They knew what a dental clinic needs before I explained it. We opened on the date in the lease."],
      ["Stefan G.", "Streetsville", "commercial", "2026-04", 5, "Public health passed us on the first visit. Oakridge had sent them the plans a month earlier."],
      ["Natalie V.", "Square One", "commercial", "2026-01", 4, "We stayed open the entire time, which mattered more than anything. The phasing added cost, as they warned it would."],
      ["Imran Q.", "Brampton", "commercial", "2025-10", 5, "The landlord's requirements ran to thirty pages. Oakridge dealt with all of it and I signed where they told me to."],
    ]),

  C("lower-level", "Lower Level Basements", "Finished basements and legal second units", "Brampton", 2015, 11, "within 4 hours", 4.8, 164,
    ["basement"], ["Brampton", "Mississauga", "Caledon"], ["Second units", "Permits included", "Egress windows"],
    [insured, wsib, "BCIN-qualified designer on staff"],
    ["Lower Level finishes basements, and about half of its projects are legal second units. The company draws the plans, applies for the permit, handles registration with the municipality, and builds the fire separations inspectors look for.", "Every project starts with a moisture and ceiling-height assessment. If a basement cannot be legalized without major work, the client hears that before paying for drawings."],
    [
      ["Two-bedroom registered second unit", "basement", "Mount Pleasant", 12, "Added a side entrance, two egress windows, a rated ceiling, and interconnected alarms, then registered the unit with the city.", ["Vinyl plank", "Quartz counters", "Insulated subfloor"]],
      ["Family room with a home theatre", "basement", "Heart Lake", 7, "Moved the main duct to run beside the beam, where one bulkhead hides both, and built a sound-insulated media wall.", ["Acoustic panels", "Carpet tile", "Dimmable LEDs"]],
      ["In-law suite with a walkout", "basement", "Castlemore", 10, "Enlarged an existing walkout door, added a kitchenette and an accessible bathroom with a roll-in shower.", ["Slip-resistant tile", "Lever hardware", "Under-cabinet lighting"]],
    ],
    [
      ["Harpreet G.", "Mount Pleasant", "basement", "2026-10", 5, "The unit was registered and rented within a month of the final inspection. They told us on the first visit what the city would require."],
      ["Chloe M.", "Heart Lake", "basement", "2026-06", 5, "Moving that duct changed the whole room. I am six foot two and no longer duck anywhere."],
      ["Antonio and Lucia", "Castlemore", "basement", "2026-03", 5, "My mother uses a walker. The shower has no step and the doors are wide. Small things they thought of without being asked."],
      ["Jared P.", "Mississauga", "basement", "2025-12", 4, "Good finish and all permits closed. The start date slipped by three weeks while the permit was issued."],
    ]),

  C("fieldstone", "Fieldstone Additions", "Rear and second-storey additions", "Oakville", 2006, 16, "within a day", 4.9, 58,
    ["addition", "home"], ["Oakville", "Burlington", "Mississauga"], ["Architect-led", "Heritage districts", "Energy upgrades"],
    [insured, wsib, "Member of a regional home builders' association"],
    ["Fieldstone builds additions that look as if they were always part of the house. The firm works with two local architects and has taken a number of projects through heritage review in Oakville's older neighbourhoods.", "Each addition is treated as a chance to improve the whole house: better insulation at the junction, a heat pump sized for the new total, and windows placed for daylight."],
    [
      ["Kitchen and family room addition", "addition", "Old Oakville", 28, "Extended the rear by sixteen feet with a vaulted ceiling, approved by the heritage committee with brick matched to the 1920s original.", ["Reclaimed brick", "Douglas fir beams", "Limestone hearth"]],
      ["Primary suite over the garage", "addition", "Glen Abbey", 20, "Reinforced the garage framing and built a bedroom, dressing room, and bathroom above it, tied into the existing upstairs hall.", ["Wool carpet", "Painted panelling", "Skylights"]],
      ["Sunroom converted to a four-season room", "home", "Bronte", 9, "Replaced a three-season porch with an insulated structure on new footings, heated by its own heat pump.", ["Heated tile floor", "Cedar ceiling", "Folding doors"]],
    ],
    [
      ["Margaret L.", "Old Oakville", "addition", "2026-09", 5, "Heritage review had worried us for a year. Fieldstone had the committee's approval in one meeting and the brick is indistinguishable from the old house."],
      ["Paul and Ines", "Glen Abbey", "addition", "2026-05", 5, "They found the garage walls were not built to carry a floor and showed us the engineer's fix before continuing. Honest from start to finish."],
      ["Trevor S.", "Bronte", "home", "2026-02", 5, "We use the room every day of the year now. It used to be storage from October to May."],
      ["Yasmin K.", "Burlington", "addition", "2025-11", 4, "Beautiful work at a premium price. Worth it for us, though the estimate took nearly a month to arrive."],
    ]),

  C("sorrel-row", "Sorrel Row Design Build", "Design-led renovations for narrow city houses", "Toronto", 2017, 8, "within a day", 4.9, 41,
    ["home", "addition", "kitchen"], ["Toronto", "York"], ["Narrow lots", "Daylight design", "Small crews"],
    [insured, wsib, "Architectural technologist on staff"],
    ["Sorrel Row works on the semis and row houses of downtown Toronto, usually under twenty feet wide. The studio specializes in bringing daylight into the middle of deep, narrow floor plans with light wells, glazed stairs, and rear walls of glass.", "The firm takes on six projects a year. The founder, a trained architectural technologist, designs each one and visits every site twice a week."],
    [
      ["Row house with a central light well", "home", "Trinity Bellwoods", 24, "Cut a skylit opening through two floors beside the stair so daylight reaches the middle of a 15-foot-wide house.", ["Whitewashed ash", "Steel balustrade", "Lime plaster"]],
      ["Rear extension in glass and brick", "addition", "Seaton Village", 18, "Added fourteen feet to the back of a semi, with a glazed end wall facing the garden and a green roof above.", ["Buff brick", "Aluminum sliders", "Concrete floor"]],
      ["Kitchen at the centre of the plan", "kitchen", "Cabbagetown", 8, "Moved the kitchen from the dark rear to the middle of the house, with an island facing the garden.", ["Birch plywood", "Stainless steel", "Cork floor"]],
    ],
    [
      ["Elena V.", "Trinity Bellwoods", "home", "2026-08", 5, "Our house was a tunnel. Now there is sun on the kitchen table at noon. The light well was her idea in the first meeting."],
      ["Duncan F.", "Seaton Village", "addition", "2026-04", 5, "Small firm, and that is the point. The designer was on site twice a week and noticed things before we did."],
      ["Rosa and Ben", "Cabbagetown", "kitchen", "2026-01", 5, "Moving the kitchen sounded radical. They taped it out on the floor and we lived with it for a weekend before agreeing."],
      ["Hiroshi N.", "Little Italy", "home", "2025-10", 4, "The result is exceptional. They are booked far ahead, so we waited seven months to start."],
    ]),

  C("bright-basin", "Bright Basin Bathrooms", "Bathrooms completed in three weeks", "Vaughan", 2018, 6, "within 2 hours", 4.7, 87,
    ["bathroom"], ["Vaughan", "Richmond Hill", "North York"], ["Fixed three-week schedule", "One crew start to finish", "Accessible design"],
    [insured, wsib, "Licensed plumber on staff"],
    ["Bright Basin renovates one bathroom at a time with one crew that stays until it is finished. The standard project takes fifteen working days, and the schedule is set out day by day in the contract.", "The company keeps a short list of fixtures and tile it knows well, which is how it holds the timeline. Clients who want something outside the list can have it, with a longer lead time agreed in advance."],
    [
      ["Hall bathroom, tub replaced with a shower", "bathroom", "Maple", 3, "Removed a tub, built a level-entry shower with a bench and grab-bar blocking in the walls, fitted a double vanity, and retiled the room.", ["Matte porcelain", "Tiled bench", "Thermostatic valve"]],
      ["Powder room under the stairs", "bathroom", "Woodbridge", 2, "Fitted a wall-hung toilet and a corner sink into a space 34 inches wide, with a pocket door.", ["Patterned cement tile", "Wall-hung fixtures", "Aged bronze"]],
      ["Ensuite with a double vanity", "bathroom", "Thornhill Woods", 3, "Rearranged the layout around the existing toilet position to fit a 72-inch vanity and a larger shower.", ["Marble-look porcelain", "Rift oak vanity", "Frameless glass"]],
    ],
    [
      ["Carla R.", "Maple", "bathroom", "2026-10", 5, "Fifteen working days on the contract, finished on day fourteen. The same three people every day."],
      ["Vincent D.", "Woodbridge", "bathroom", "2026-07", 5, "A proper powder room in a space I thought was a closet. The pocket door was their suggestion."],
      ["Nasrin T.", "Thornhill Woods", "bathroom", "2026-04", 4, "Fast and clean. The fixture choices are limited unless you are happy to wait, which they made clear up front."],
      ["George W.", "North York", "bathroom", "2026-01", 5, "They put blocking in the walls for grab bars we do not need yet. Thoughtful, and no extra charge."],
    ]),

  C("tall-order", "Tall Order Carpentry", "Custom cabinetry and built-ins", "Toronto", 2012, 5, "within a day", 5.0, 39,
    ["kitchen", "home"], ["Toronto", "East York"], ["Shop-built cabinetry", "Solid wood", "Small projects welcome"],
    [insured, wsib],
    ["Tall Order is a five-person cabinet shop in the east end that designs, builds, and installs its own work. Kitchens, libraries, mudrooms, and the awkward alcove beside the chimney are all made to measure in solid wood and plywood, never particleboard.", "Clients visit the shop to see their cabinets before they are finished, and choose the stain or paint on the actual doors."],
    [
      ["Inset kitchen in painted maple", "kitchen", "Danforth", 11, "Built face-frame cabinets with inset doors, a plate rack, and an appliance garage with a lift-up door.", ["Painted maple", "Butcher-block island", "Unlacquered brass latches"]],
      ["Floor-to-ceiling library wall", "home", "Riverdale", 4, "Fitted shelving around a fireplace and a radiator, with a rolling ladder and concealed lighting.", ["Stained oak", "Brass ladder rail", "Linen-backed shelves"]],
      ["Mudroom bench and lockers", "home", "Leaside", 2, "Turned a back hall into storage for a family of five, with a drawer for each child and a boot tray on runners.", ["Painted poplar", "Oak bench top", "Cast iron hooks"]],
    ],
    [
      ["Fiona B.", "Danforth", "kitchen", "2026-09", 5, "We chose the paint colour standing in their shop with the real doors in front of us. The inset doors close with a click."],
      ["Adrian M.", "Riverdale", "home", "2026-06", 5, "They scribed the shelves to walls that have not been straight since 1908. You cannot see a gap anywhere."],
      ["Leah and Sam", "Leaside", "home", "2026-03", 5, "A two-week job that changed our mornings. Every child has a drawer and nothing is on the floor."],
      ["Patrick O.", "East York", "kitchen", "2025-12", 5, "Not the cheapest quote we had. Easily the best made thing in our house."],
    ]),

  C("garden-suite-works", "Laneway & Garden Suite Works", "Garden suites and laneway houses", "Toronto", 2019, 10, "within a day", 4.8, 27,
    ["addition"], ["Toronto"], ["Feasibility studies", "Permits included", "Turnkey delivery"],
    [insured, wsib, "BCIN-qualified designer on staff"],
    ["This firm builds one thing: small second houses in Toronto back yards. Work begins with a paid feasibility study that checks fire access, setbacks, services, and trees, and ends with a set of keys.", "Because every project is a variation on the same building type, the firm can quote early with confidence and tell a homeowner within a week whether their lot qualifies."],
    [
      ["One-bedroom garden suite", "addition", "Mimico", 26, "Built a 540-square-foot single-storey suite with a private patio, serviced from the main house through a single trench.", ["Charred cedar", "Polished concrete", "Heat pump"]],
      ["Two-storey laneway house", "addition", "Roncesvalles", 34, "Replaced a failing garage with a two-bedroom house above a parking bay, facing the lane.", ["Corrugated metal", "Plywood interior", "Rooftop solar"]],
      ["Studio suite for a parent", "addition", "East Danforth", 22, "Designed a step-free studio with a wide bathroom, connected to the main house by a covered path.", ["Cork flooring", "Lever taps", "Clerestory windows"]],
    ],
    [
      ["Louise H.", "Mimico", "addition", "2026-08", 5, "The feasibility study told us exactly where the suite could sit and what it would cost before we committed to anything."],
      ["Theo and Mark", "Roncesvalles", "addition", "2026-05", 5, "They dealt with the city, the arborist, and the hydro connection. We chose finishes and that was our entire job."],
      ["Shirin A.", "East Danforth", "addition", "2026-01", 4, "My father lives there now and loves it. Servicing took longer than planned because of a utility delay on the street."],
      ["Colin J.", "The Junction", "addition", "2025-11", 5, "They told us in the first week that our lot did not qualify for a laneway house and suggested a garden suite instead. Saved us a failed application."],
    ]),

  C("copper-kettle", "Copper Kettle Fit-Outs", "Restaurants, cafes, and bars", "Toronto", 2010, 15, "the same day", 4.8, 52,
    ["commercial"], ["Toronto", "Mississauga"], ["Commercial kitchens", "Exhaust systems", "Liquor licence layouts"],
    [insured, wsib, "Mechanical engineer on retainer"],
    ["Copper Kettle builds places that serve food and drink. The founders ran restaurants before they built them, so the conversation starts with the menu, the number of seats, and how the line will move on a Friday night.", "The company coordinates hood design, health approvals, and liquor licence drawings, and stays on call through the first week of service."],
    [
      ["Sixty-seat restaurant with an open line", "commercial", "Ossington", 14, "Routed a new exhaust duct to the roof through two floors of apartments and built a kitchen visible from every table.", ["Zinc bar top", "Encaustic tile", "Blackened steel"]],
      ["Espresso bar in a narrow storefront", "commercial", "Queen West", 6, "Fitted a full coffee bar, a pastry case, an accessible washroom, and bench seating into a unit eighteen feet wide.", ["Terrazzo counter", "Ash millwork", "Glazed brick"]],
      ["Brewery taproom in a warehouse", "commercial", "Stockyards", 16, "Divided production from the public area with a fire-rated glass wall and added accessible washrooms.", ["Sealed concrete", "Reclaimed fir", "Steel mesh"]],
    ],
    [
      ["Camille D.", "Ossington", "commercial", "2026-09", 5, "They redrew my kitchen line after asking how many covers we do on a Saturday. The new layout saves two steps on every plate."],
      ["Joon P.", "Queen West", "commercial", "2026-06", 5, "Eighteen feet wide and it never feels cramped. Passed health inspection on the first visit."],
      ["Erik S.", "Stockyards", "commercial", "2026-02", 5, "They were in the taproom on opening night in case anything failed. Nothing did."],
      ["Bianca R.", "Mississauga", "commercial", "2025-12", 4, "The exhaust system cost more than the first estimate once the duct route was confirmed. They flagged the risk early, to be fair."],
    ]),

  C("redwing", "Redwing Renovations", "Basements and bathrooms in York Region", "Markham", 2015, 9, "within 4 hours", 4.6, 73,
    ["basement", "bathroom"], ["Markham", "Stouffville", "Richmond Hill"], ["Free moisture assessment", "Evening consultations", "Financing available"],
    [insured, wsib],
    ["Redwing finishes basements and renovates bathrooms for families in Markham and the towns north of it. Every basement quote includes a moisture reading of the slab and walls, and the company will not frame a wall it believes will get wet.", "Consultations are offered in the evening and on weekends. The project manager who quotes the job stays with it until the final walk-through."],
    [
      ["Basement with a guest room and gym", "basement", "Berczy Village", 8, "Laid an insulated subfloor, framed a bedroom with an egress window, and fitted rubber flooring in the gym area.", ["Rubber gym floor", "Vinyl plank", "Mirror wall"]],
      ["Basement bathroom with an ejector pump", "bathroom", "Wismer", 4, "Added a three-piece bathroom below the level of the sewer line using a sealed pump system.", ["Subway tile", "Pedestal sink", "Chrome fittings"]],
      ["Playroom with built-in storage", "basement", "Stouffville", 6, "Finished an open basement with cork flooring, a reading nook under the stairs, and a wall of cupboards.", ["Cork floor", "Chalkboard wall", "Painted cupboards"]],
    ],
    [
      ["Grace L.", "Berczy Village", "basement", "2026-10", 5, "They measured moisture before quoting and fixed a downspout first. No other company even mentioned it."],
      ["Omar H.", "Wismer", "bathroom", "2026-07", 4, "The bathroom works well. The pump is a little louder than I expected, which they had mentioned."],
      ["Stephanie and Kyle", "Stouffville", "basement", "2026-04", 5, "Same project manager from the first visit to the last. The reading nook was his idea and the kids live in it."],
      ["Baljit S.", "Richmond Hill", "basement", "2026-01", 4, "Fair price and a decent finish. A couple of paint touch-ups needed a second visit."],
    ]),

  C("larchgate", "Larchgate Home Builders", "Custom homes and major additions", "Vaughan", 2004, 24, "within a day", 4.9, 48,
    ["home", "addition"], ["Vaughan", "King", "Caledon"], ["Custom homes", "Large additions", "Two-year workmanship warranty"],
    [insured, wsib, "Registered new home builder"],
    ["Larchgate has built custom houses in Vaughan and King Township for two decades and applies the same crews to renovations that approach that scale: houses stripped to the frame, or additions that double the floor area.", "The company employs its own framing, trim, and site supervision staff. Clients get an online schedule and a walk-through at each milestone before the next payment is due."],
    [
      ["House stripped to the studs and rebuilt", "home", "Kleinburg", 40, "Kept the foundation and frame of a 1980s house, took out two walls to open the main floor, and rebuilt everything else.", ["Natural stone cladding", "Walnut floors", "Plaster cornices"]],
      ["Addition doubling the floor area", "addition", "Nobleton", 36, "Added a wing with a kitchen, great room, and primary suite, connected to the original house by a glazed link.", ["Timber frame", "Slate roof", "Bluestone terrace"]],
      ["Coach house above a three-car garage", "addition", "King City", 24, "Built a detached garage with a self-contained apartment above for visiting family.", ["Board-and-batten", "Standing-seam roof", "Engineered hardwood"]],
    ],
    [
      ["Roberto C.", "Kleinburg", "home", "2026-07", 5, "A forty-week project that finished in forty-one. The milestone walk-throughs meant we approved everything before paying for it."],
      ["Anita and Dev", "Nobleton", "addition", "2026-03", 5, "The new wing and the old house feel like one building. Their trim carpenters are artists."],
      ["Michael F.", "King City", "addition", "2025-12", 5, "They have built in King for twenty years and it shows in how smoothly the township approvals went."],
      ["Sophie T.", "Caledon", "home", "2025-10", 4, "Top-quality construction. They are a large company and now and then it felt that way when getting quick answers."],
    ]),

  C("tenth-line", "Tenth Line Office Interiors", "Office and clinic interiors", "Mississauga", 2012, 20, "the same day", 4.7, 44,
    ["commercial"], ["Mississauga", "Toronto", "Oakville"], ["Offices", "Medical clinics", "Weekend moves"],
    [insured, wsib, "Health and safety certified"],
    ["Tenth Line fits out offices and clinics between 2,000 and 20,000 square feet. The company plans construction around the client's move date and hands over with air-balancing reports, cable test results, and as-built drawings.", "For occupied offices, work is phased floor by floor or done at night. A move coordinator manages furniture, IT, and the weekend relocation."],
    [
      ["Law office with a boardroom floor", "commercial", "Meadowvale Business Park", 14, "Built thirty private offices, two boardrooms with sound-rated partitions, and a staff cafe over 9,000 square feet.", ["Acoustic glass", "Wool carpet tile", "Walnut veneer"]],
      ["Physiotherapy clinic", "commercial", "Erin Mills", 8, "Created eight treatment rooms, an open gym, and accessible change rooms in a former bank branch.", ["Rubber sports floor", "Antimicrobial surfaces", "Wide doorways"]],
      ["Open-plan refresh while occupied", "commercial", "Airport Corporate Centre", 10, "Replaced ceilings, lighting, and carpet across two floors at night while 120 staff worked there by day.", ["LED panel ceiling", "Recycled carpet tile", "Phone booths"]],
    ],
    [
      ["Katherine M.", "Meadowvale Business Park", "commercial", "2026-08", 5, "We moved in over a weekend and every phone and screen worked on Monday. The handover binder is on my shelf."],
      ["Dr. Luis A.", "Erin Mills", "commercial", "2026-05", 5, "They turned a bank into a clinic and thought about patient flow better than I had."],
      ["Greg H.", "Airport Corporate Centre", "commercial", "2026-02", 4, "Staff arrived each morning to a clean floor. A few ceiling tiles had to be replaced after the fact."],
      ["Nadia B.", "Oakville", "commercial", "2025-11", 5, "The air-balancing report proved every room was getting what was designed. First time a contractor has shown me that."],
    ]),

  C("willow-wren", "Willow & Wren Kitchens", "Kitchen design and renovation", "Oakville", 2016, 7, "within 4 hours", 4.9, 65,
    ["kitchen"], ["Oakville", "Burlington", "Milton"], ["Showroom", "Designer included", "Appliance sourcing"],
    [insured, wsib],
    ["Willow & Wren runs a small showroom in Oakville where clients can open the drawers and stand at an island before choosing anything. A designer is included in every project and stays involved until the last handle is fitted.", "The firm orders appliances on the client's behalf and holds them until installation day, so nothing sits in a garage for two months."],
    [
      ["Kitchen with a scullery", "kitchen", "Southeast Oakville", 12, "Added a second prep space behind the kitchen with the dishwasher, a second sink, and open shelving.", ["Painted beadboard", "Marble counters", "Polished nickel"]],
      ["Townhouse kitchen reconfigured", "kitchen", "River Oaks", 7, "Turned a U-shaped kitchen into an L with a peninsula, gaining seating for three and a clear route to the patio.", ["Slab oak fronts", "White quartz", "Integrated handles"]],
      ["Kitchen for a keen baker", "kitchen", "Alton Village", 9, "Lowered one section of counter for kneading, added a marble pastry slab, and stacked two ovens at eye level.", ["Cool marble inset", "Pale green cabinetry", "Open plate shelves"]],
    ],
    [
      ["Charlotte E.", "Southeast Oakville", "kitchen", "2026-09", 5, "The scullery means the kitchen is always tidy when people come over. Our designer suggested it at the showroom."],
      ["Ravi and Tara", "River Oaks", "kitchen", "2026-06", 5, "We sat at three island heights in the showroom before choosing. Details like that are why it works."],
      ["Monique P.", "Alton Village", "kitchen", "2026-03", 5, "A lowered counter for kneading. Nobody else asked how I use my kitchen."],
      ["Stuart G.", "Milton", "kitchen", "2025-12", 4, "Lovely kitchen. The range was back-ordered, and they lent us an induction plate while we waited."],
    ]),

  C("underfoot", "Underfoot Basement Co.", "Waterproofing, underpinning, and finishing", "Richmond Hill", 2007, 13, "within 4 hours", 4.7, 109,
    ["basement"], ["Richmond Hill", "Markham", "Aurora"], ["Waterproofing", "Underpinning", "Transferable warranty"],
    [insured, wsib, "Structural engineer on retainer"],
    ["Underfoot does the wet and structural work other basement finishers subcontract: exterior waterproofing, interior drainage, sump systems, and lowering floors. Then it finishes the space, so one company is responsible for the basement staying dry.", "Waterproofing carries a written warranty that transfers to the next owner. Every job is photographed stage by stage and the album is handed over at the end."],
    [
      ["Exterior waterproofing on three sides", "basement", "Oak Ridges", 4, "Excavated to the footing, applied a membrane and drainage board, replaced the weeping tile, and regraded the yard.", ["Dimpled drainage board", "New weeping tile", "Window wells"]],
      ["Bench-footed basement, then finished", "basement", "Richvale", 14, "Lowered the floor by 14 inches with bench footings, turned the benches into built-in seating and storage.", ["Built-in bench seating", "Engineered floor", "Wall sconces"]],
      ["Interior drainage with a backup sump", "basement", "Jefferson", 3, "Installed a perimeter drain inside the foundation, a sump with battery backup, and a backwater valve.", ["Battery backup pump", "Backwater valve", "Sealed lid"]],
    ],
    [
      ["Diane F.", "Oak Ridges", "basement", "2026-10", 5, "Our basement leaked every spring for six years. Two springs since and it has stayed completely dry."],
      ["Alexei M.", "Richvale", "basement", "2026-06", 5, "Turning the bench footings into seating was clever. The photo album of the structural work is reassuring to have."],
      ["Joanna W.", "Jefferson", "basement", "2026-04", 4, "Works as described. The crew arrived two days late because of weather on another job."],
      ["Kofi A.", "Aurora", "basement", "2026-01", 5, "We sold last month and the buyer's inspector noted the transferable warranty as a plus."],
    ]),

  C("plumb-level", "Plumb & Level Contracting", "Kitchens, bathrooms, and basements", "Brampton", 2020, 4, "within 2 hours", 4.8, 31,
    ["bathroom", "kitchen", "basement"], ["Brampton", "Georgetown", "Mississauga"], ["Owner on every job", "Small projects welcome", "Clear weekly invoices"],
    [insured, wsib, "Licensed plumber on staff"],
    ["Plumb & Level is a four-person company run by two brothers, a plumber and a carpenter, who are on site for every job. They take on the projects larger firms turn down: a single bathroom, a kitchen refresh, half a basement.", "Clients receive an invoice every Friday showing labour hours and materials for that week, so the cost is never a surprise."],
    [
      ["Kitchen refresh keeping the cabinet boxes", "kitchen", "Fletcher's Meadow", 3, "Replaced doors, drawer fronts, counters, sink, and backsplash, and added under-cabinet lighting, without removing the cabinet boxes.", ["New shaker doors", "Laminate counters", "Ceramic backsplash"]],
      ["Main bathroom for a growing family", "bathroom", "Springdale", 4, "Installed a deep tub with a tiled surround, a double-sink vanity, and a quieter fan ducted to the exterior.", ["Glazed ceramic", "Double vanity", "Humidity-sensing fan"]],
      ["Basement laundry and storage room", "basement", "Georgetown", 3, "Moved the laundry from the furnace room into its own space with a sink, counter, and drying rail.", ["Vinyl sheet floor", "Open shelving", "Utility sink"]],
    ],
    [
      ["Simone C.", "Fletcher's Meadow", "kitchen", "2026-09", 5, "They talked us out of replacing cabinets that were perfectly sound. The kitchen looks new for a third of the price."],
      ["Arjun and Neha", "Springdale", "bathroom", "2026-07", 5, "Both brothers were here every day. The Friday invoices added up exactly to the estimate."],
      ["Wendy K.", "Georgetown", "basement", "2026-04", 5, "Too small a job for everyone else we called. They treated it like it mattered."],
      ["Luca B.", "Mississauga", "bathroom", "2026-01", 4, "Careful work. As a small crew, they could not start for two months."],
    ]),

  C("lakeshore-east", "Lakeshore East Renovations", "Home renovations in Durham Region", "Pickering", 2013, 10, "the same day", 4.7, 69,
    ["home", "bathroom", "basement"], ["Pickering", "Ajax", "Whitby"], ["Aging-in-place design", "Energy retrofits", "Seniors' discount"],
    [insured, wsib, "Certified aging-in-place specialist"],
    ["Lakeshore East renovates houses in Pickering, Ajax, and Whitby, with a particular interest in helping people stay in their homes as they get older. That means wider doors, step-free showers, better lighting, and a bedroom on the main floor where the plan allows.", "The company also does energy retrofits: insulation, air sealing, and heat pumps, and helps clients apply for available rebates."],
    [
      ["Bungalow adapted for accessibility", "home", "Bay Ridges", 12, "Widened five doorways, levelled thresholds, added a roll-in shower, and lowered a section of kitchen counter.", ["Non-slip vinyl", "Rocker switches", "Pull-down shelving"]],
      ["Attic and wall insulation upgrade", "home", "Pickering Village", 3, "Air-sealed and insulated the attic, dense-packed the walls, and replaced an oil furnace with a heat pump.", ["Blown cellulose", "Cold-climate heat pump", "Smart thermostat"]],
      ["Basement bedroom with an egress window", "basement", "South Ajax", 6, "Cut a new window opening with an engineered lintel, added a window well, and finished a bedroom and closet.", ["Egress window", "Carpet tile", "Painted trim"]],
    ],
    [
      ["Eleanor J.", "Bay Ridges", "home", "2026-08", 5, "My husband uses a wheelchair and can now reach every room in his own house. They understood what we needed immediately."],
      ["Brian and Sue", "Pickering Village", "home", "2026-05", 5, "Heating costs dropped by about a third last winter. They filled in the rebate forms for us."],
      ["Tariq M.", "South Ajax", "basement", "2026-02", 4, "The bedroom is exactly what we wanted. Cutting the window made more dust than I was prepared for."],
      ["Irene P.", "Whitby", "bathroom", "2025-11", 5, "They took time to explain everything to my mother, who is 84, and never once talked over her."],
    ]),
];

// Two-way reviews. For every contractor: the average score in each category
// homeowners rate (workmanship, communication, schedule, budget, tidiness), and
// the contractor's public reply to one review: [index of the review, text].
const reviewExtras = {
  "harbour-pine": [[4.9, 4.9, 4.7, 4.9, 4.8], [2, "Fair point about the windows. We heard about the delay on a Monday and told you in the Friday update; it should have been a phone call that day. Supplier dates now go to clients as soon as we have them."]],
  "kestrel-kitchens": [[4.9, 4.8, 4.7, 4.8, 4.8], [2, "Three weeks for one door was too long, and we said so to the shop. We now keep a spare door blank for every kitchen in production, so a damaged one can be remade in days."]],
  ninebark: [[4.9, 4.9, 4.9, 4.8, 4.7], [3, "Thank you for the candid note on finishing. We have since brought trim and paint in-house, and the supervisor who runs the framing crew now signs off each room."]],
  "quarterbond": [[5.0, 5.0, 4.9, 5.0, 5.0], [3, "A shower that leaks into a kitchen ceiling is exactly why we photograph the membrane. Yours is on file with the flood-test record if you ever sell the house."]],
  clearspace: [[4.8, 4.7, 4.8, 4.9, 4.8], [2, "You are right that we went quiet after the handover. Every finished project now gets a call at two weeks and again at three months, whether or not anything is outstanding."]],
  oakridge: [[4.8, 4.7, 4.8, 4.5, 4.6], [2, "Phasing a refit around a store that keeps trading always costs more than closing for three weeks. We priced both at the start so the choice was yours, and we are glad staying open was worth it."]],
  "lower-level": [[4.9, 4.8, 4.6, 4.8, 4.8], [3, "Permit timing is the one date we cannot promise, and three weeks is a long wait when the basement is already cleared out. We now ask clients not to empty the space until the permit is in hand."]],
  fieldstone: [[5.0, 4.8, 4.8, 4.7, 4.9], [3, "A month for an estimate tested your patience, and we know it. Ours include the architect's review and an engineer's allowance, which takes time. We should have said so at the first meeting."]],
  "sorrel-row": [[5.0, 5.0, 4.8, 4.8, 4.9], [3, "Seven months is a long wait and we are grateful you held on. Taking six projects a year is what lets the designer be on your site twice a week."]],
  "bright-basin": [[4.7, 4.8, 5.0, 4.7, 4.6], [2, "The short fixture list is how we keep the fifteen-day promise, so thank you for mentioning that we explained it. Anything off the list is possible once the lead time is agreed."]],
  "tall-order": [[5.0, 4.9, 4.9, 4.8, 5.0], [3, "We will never be the lowest quote, because the boxes are plywood and the doors are solid wood. Thank you for saying it was worth it."]],
  "garden-suite-works": [[4.8, 4.9, 4.6, 4.8, 4.7], [2, "The utility's work on your street was outside our control, but the wait was real for your family. We now apply for the service connection the day the permit is issued, not at framing."]],
  "copper-kettle": [[4.9, 4.9, 4.8, 4.5, 4.7], [3, "Exhaust is the number that moves most on a restaurant job, because the duct route is only certain once the ceilings are open. We now quote it as a range with the worst case stated."]],
  redwing: [[4.6, 4.7, 4.6, 4.7, 4.5], [3, "A second visit for paint should not have been needed. Our project managers now walk every room with the client and a roll of tape before the painters leave."]],
  larchgate: [[5.0, 4.7, 4.9, 4.8, 4.9], [3, "Understood. Each client now has one named coordinator with a direct line, so a quick question gets a quick answer."]],
  "tenth-line": [[4.7, 4.8, 4.9, 4.7, 4.6], [2, "Night work in an occupied office means some ceiling tiles get marked, however careful the crew is. We have added an inspection before staff arrive so marked tiles are swapped the same morning."]],
  "willow-wren": [[4.9, 5.0, 4.7, 4.8, 4.9], [3, "Back-orders are the part of a kitchen nobody controls. The loan plate is yours for as long as any appliance is late; we are glad it helped."]],
  underfoot: [[4.8, 4.6, 4.5, 4.8, 4.6], [2, "Excavation stops when the ground is saturated, and that pushed your start. We should have called the evening before, not on the morning."]],
  "plumb-level": [[4.9, 4.9, 4.6, 4.9, 4.8], [3, "With four of us there is always a queue, and we would sooner say two months than promise two weeks and miss it. Thank you for waiting."]],
  "lakeshore-east": [[4.7, 4.9, 4.7, 4.7, 4.5], [2, "Cutting concrete indoors is dusty even with a wet saw and plastic walls. We now show clients photos of the process beforehand and offer to do it while the family is out."]],
};

// Projects that come with a 3D tour: [index of the project, kind of room, notes].
// Each note is pinned to a named point of that room (the rooms and their points
// are in tour.js): { point: [title, text] }. The notes have to agree with the
// project's summary, because the two are shown side by side.
const tours = {
  "harbour-pine": [
    1,
    "kitchen",
    {
      wall: ["Bearing wall removed", "The wall between the galley and the dining room held up the floor above. A beam sized by the engineer went in before the wall came down."],
      island: ["Island in the old galley", "The island stands in what was the galley, beside the old wall line. Its stools face the cook, and there is room to walk all the way around it."],
      range: ["Range moved to the outside wall", "On an outside wall the hood ducts straight out. In the old layout the duct would have had to cross the whole ceiling."],
      door: ["Door to the garden", "The rear window became a sliding door, which brings daylight into what had been the darkest room in the house."],
      sink: ["Wider window over the sink", "The side window was widened and the sink moved under it, with the fridge at the end of the same counter."],
    },
  ],
  "bright-basin": [
    0,
    "bathroom",
    {
      shower: ["Shower in place of the tub", "The tub came out and a shower with a bench went in on the same drain line, so the plumbing barely moved."],
      curbless: ["Nothing to step over", "The shower floor meets the room floor without a curb. A drain along the edge takes the water, and one fixed glass panel keeps the splash in."],
      niche: ["Niche, and blocking behind the tile", "The niche keeps bottles off the floor. Solid blocking is fixed between the studs all round, so grab bars can be added later without opening the walls."],
      vanity: ["Wall-hung vanity", "Two basins on a vanity fixed to the wall, which leaves the floor clear to clean underneath."],
    },
  ],
  "lower-level": [
    1,
    "basement",
    {
      window: ["Larger window", "The old window was too small to count as a way out. The new one is large enough to climb through and lets in far more light."],
      bulkhead: ["One bulkhead instead of three", "The main duct now runs beside the beam, and a single box hides both, along with the two posts. Everywhere else the ceiling is at full height."],
      utility: ["Furnace room closed off", "The furnace and the water heater are behind a partition with a solid door, which also keeps their noise out of the room."],
      floor: ["Insulated subfloor", "Insulated panels went down over the slab before the flooring, so the floor is warm and a little damp cannot reach it."],
      media: ["Media wall", "Shelving and the screen share one built-in wall. Mineral wool behind it keeps the sound out of the bedrooms above."],
    },
  ],
  "sorrel-row": [
    1,
    "addition",
    {
      opening: ["Old back wall opened", "Most of the old rear wall came out. A beam over the opening carries the floor above, so the kitchen and the new room work as one space."],
      glass: ["Glazed end wall", "The end wall is glass almost from corner to corner, with sliding panels that open the room to the garden."],
      footing: ["New foundation", "The extension stands on its own footings, taken down below the frost line and tied to the house so the two do not move apart."],
      table: ["A place to eat", "The old kitchen had no room for a table. The new room seats six, with a sofa at the garden end."],
    },
  ],
  "copper-kettle": [
    1,
    "cafe",
    {
      counter: ["Counter facing the door", "Customers see the pastry case and the menu as they walk in. The queue forms along the counter, clear of the tables."],
      bench: ["Bench along the wall", "A fixed bench with small tables seats more people than loose chairs would in a room this narrow, and leaves the aisle clear."],
      washroom: ["Accessible washroom", "The washroom has a wide door, a grab bar and space to turn a wheelchair. It was the largest single cost after the bar itself."],
      sink: ["Hand sink at the bar", "Staff have their own hand sink within reach of the machine, separate from the prep sink in the back room, as the health inspector requires."],
    },
  ],
  larchgate: [
    0,
    "home",
    {
      walls: ["Two walls out", "The living room, the dining room and the kitchen were three separate rooms. Two beams now carry what the walls did, and the floor reads as one space."],
      kitchen: ["Kitchen kept at one end", "The kitchen stayed where the plumbing and the gas already were, and gained an island that faces the table."],
      dining: ["Table at the centre", "The dining table sits between the island and the sofa, within sight of both."],
      doors: ["Wider openings to the garden", "The small rear windows became a pair of doors and a long window, so daylight reaches the middle of the floor."],
    },
  ],
};

export const contractors = list.map((item, index) => {
  const [scores, [replyTo, replyText]] = reviewExtras[item.id];
  const [tourAt, tourScene, tourNotes] = tours[item.id] || [-1, "", null];
  return {
    ...item,
    tone: index % 6,
    scores,
    projects: item.projects.map((project, position) => (position === tourAt ? { ...project, tour: tourScene, tourNotes } : project)),
    reviews: item.reviews.map((review, position) => (position === replyTo ? { ...review, reply: replyText } : review)),
  };
});

export const demoUser = {
  uid: "demo-user",
  name: "Alex Morgan",
  email: "alex.morgan@example.com",
  area: "Mississauga",
};

export const demoSaved = ["harbour-pine", "bright-basin", "garden-suite-works"];

export const demoRequests = [
  { contractorId: "kestrel-kitchens", contractorName: "Kestrel Kitchen & Bath", service: "kitchen", status: "replied", date: "2026-11-18", message: "We have a 1990s kitchen, about 12 by 14 feet, and want to replace everything and add an island if there is room. Hoping to start in February." },
  { contractorId: "lower-level", contractorName: "Lower Level Basements", service: "basement", status: "quoted", date: "2026-11-06", message: "Unfinished basement, roughly 800 square feet, ceiling just over seven feet. We would like a legal one-bedroom unit with a side entrance." },
  { contractorId: "bright-basin", contractorName: "Bright Basin Bathrooms", service: "bathroom", status: "new", date: "2026-11-25", message: "Hall bathroom with a leaking tub surround. We want to replace the tub with a shower and retile the floor." },
];

// Finished projects of the demo account. Each has two reviews: `yours` (the
// homeowner's, scored on workmanship, communication, schedule, budget and
// tidiness) and `theirs` (the contractor's review of the homeowner, scored on
// clear scope, communication, site access and payment). A project with no
// `yours` is still waiting for the homeowner's review; the contractor's stays
// hidden until it is written or the review period (`closes`) ends.
// A date so many days from today, as YYYY-MM-DD. The review that is still open
// uses it, so it is always inside its 14 days whenever the demo is opened.
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

export const demoProjects = [
  {
    id: "hall-built-ins",
    contractorId: "tall-order",
    title: "Front hall bench and coat cupboards",
    service: "home",
    completed: day(-8),
    closes: day(6),
    yours: null,
    theirs: {
      rating: 5,
      scores: [5, 5, 5, 5],
      date: day(-6),
      text: "Alex had measurements and photos ready before our first visit and chose the paint colour in one trip to the shop. The hall was cleared for us every morning, and the final payment arrived the day we finished.",
    },
  },
  {
    id: "powder-room",
    contractorId: "bright-basin",
    title: "Powder room refit",
    service: "bathroom",
    completed: "2026-06-12",
    yours: {
      rating: 5,
      scores: [5, 5, 5, 4, 5],
      date: "2026-06-16",
      text: "Ten working days for a powder room, with the same two people throughout. They found a slow leak at the shut-off valve and replaced it without turning it into an extra. The tile choice was limited, as they had said it would be.",
      reply: "Thank you. The valve was a ten-minute fix and it would have been wrong to charge for it.",
    },
    theirs: {
      rating: 5,
      scores: [5, 5, 5, 5],
      date: "2026-06-15",
      text: "Every decision was made before we started, so nothing held up the schedule. Alex answered texts within the hour all ten days and kept the driveway clear for deliveries.",
    },
  },
  {
    id: "backsplash-lighting",
    contractorId: "plumb-level",
    title: "Kitchen backsplash and under-cabinet lighting",
    service: "kitchen",
    completed: "2025-10-17",
    yours: {
      rating: 4,
      scores: [5, 4, 4, 5, 4],
      date: "2025-10-21",
      text: "The backsplash is dead level and the lighting transformed the counters. They started a week later than planned because the job before ours ran over, and let us know the Friday before.",
    },
    theirs: {
      rating: 5,
      scores: [4, 5, 5, 5],
      date: "2025-10-20",
      text: "A pleasure to work for. One change to the tile layout after we had started cost half a day, which Alex accepted without argument, and each weekly invoice was paid the same evening.",
    },
  },
];
