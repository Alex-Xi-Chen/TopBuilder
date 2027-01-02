// The app's own texts, by screen: what the app says that the website does not, or
// says in other words. The website's texts come from web/content.js, unchanged, also
// where a screen of the app needs just the same words ("Clear ticks", "Send
// review"). The titles in the bars are in nav/routes.js; the words about reports,
// blocking and deleting an account are in moderation.js, those of the review form in
// review-writing.js. No React in here, so that the tests can read it.

// A type of project as the website names it ("Kitchen remodel"), in a sentence.
const project = (type) => `${/^[aeiou]/i.test(type) ? "an" : "a"} ${type.charAt(0).toLowerCase()}${type.slice(1)}`;

// General information, as the end of Guides and of each guide says.
const guidesNote = "General information, not advice about your particular building.";

// What can be done with each room of the 3D tour, as the website says it of the kitchen.
const tryIt = "Turn the model, step inside, or switch to before.";

export const texts = {
  home: {
    lead: "TopBuilder helps you plan a renovation in the Greater Toronto Area, with free guides and a checklist for each type of project.",
    toDo: "To do",
    seeAll: "See all",
    seeAllOf: (count) => `See all ${count}`,
    review: (name) => `Review ${name}`,
    until: (date) => `until ${date}`,
    untilAlone: (date) => `Until ${date}`, // of a job without a title
    unsure: (date) => `It may not have reached us. Check it and send it again by ${date}.`,
    // Its last sentence stays in one piece: on the smallest iPhone a line held nothing but "free."
    match: "Tell us about your project. When we have a contractor who fits, we introduce you. It\u00a0is\u00a0free.",
    continue: "Continue your request",
    continueAt: (type, step) => `${type} · step ${step} of 3`,
    sent: (date) => `Sent ${date}`,
    // By what could not be loaded.
    notLoaded: {
      requests: "Your requests could not be loaded.",
      reviews: "Your reviews could not be loaded.",
      both: "Your requests and reviews could not be loaded.",
    },
    notRefreshed: "Not refreshed. Check your connection and try again.",
    checklist: "Your checklist",
    checklistLoading: "Loading your checklist…",
    next: (item) => `Next: ${item}`,
    start: "Start a checklist",
    startNote: "Kitchen, bathroom, basement, and more",
    tourNote: "Six example rooms",
    // In place of a name that staff left out.
    contractor: "the contractor",
    client: "the client",
  },
  guides: {
    title: (type) => `${type} guides`,
    byProject: "By project",
    note: guidesNote,
    noteOf: (month) => `${guidesNote} Updated ${month}.`,
  },
  checklists: {
    title: (type) => `${type} checklist`,
    none: "Not started",
    all: (total) => `All ${total} done`,
    stage: (done, total) => `${done} of ${total}`,
    note: "Your ticks are saved on this device.",
    // Asked before the ticks go: by the list's title, and how far it is.
    clearTitle: "Clear ticks?",
    clear: (title, state) => `${title}: ${state}. This cannot be undone.`,
    share: "Share",
    // The last line of a list that is shared.
    from: (service) => `From the TopBuilder checklists: https://topbuilderhome.com/#checklists/${service}`,
  },
  ask: {
    // The website's note in two parts: the line that always stands under the field, and what the
    // conversation begins with.
    note: "AI answers can be wrong. Leave out personal details.",
    model: "An AI model writes these answers from our guides.",
    // What becomes of the words typed there. The website's answer to this speaks of the
    // browser and its page.
    kept: "What you type here is sent to the assistant service so that an AI model can write a reply. We do not store conversations, and they are gone when you close the app. Your answers to the questions I ask while filling in a request stay on your phone until you send the request yourself.",
    filled: "Filled in from your conversation. Check it, then add how to reach you.",
    replaceTitle: "Replace the request you started?",
    replace: "Replace",
    keep: "Keep mine",
  },
  account: {
    lead: "You can send a request without an account. With one, you see the requests you send while logged in, and review your contractor after the job.",
    help: "Help",
    contractors: "Contractors",
    about: "About",
    loggedOut: "You are logged out.",
    logOutTitle: "Log out?",
    // Beneath it, what goes for good with the one who logs out, of that which there is (see
    // lostByLogOut in format.js).
    unsent: { request: "your unsent request", message: "your unsent message", application: "your unsent application", talk: "your conversation with the assistant" },
    lost: (what) => `${what} will be lost. This cannot be undone.`,
    // Of a request that somebody has answered: how answers come, at the address it was sent with.
    answer: (email) => `Replies come by email${email ? `, to ${email}` : ""}. Nothing there? Check your spam folder.`,
    nameMissing: "Enter your name.",
    delete: "Delete account",
  },
  contractor: {
    // The website shows its page for an address it does not know.
    missing: "This profile is not available.",
  },
  pros: {
    // The website's step says "below", where its form is; the app's is in the sheet.
    tellUs: "Tell us about your company",
  },
  legal: {
    // The Privacy Policy describes the website. The app collects the same things, except for
    // what it keeps on the phone, so a short note says how the app differs.
    privacy: "This policy also covers the TopBuilder app. The app sends the same requests, applications, and messages as the website, to the same place, and its assistant works as the website's does. It keeps your checklist ticks and your sign-in on your phone, and uses no analytics or advertising. In the app, review drafts and the people you block are kept only on this phone. If you block someone while signed in, the app also lets us know, so that we can look into it.",
    terms: "These terms also apply when you use the TopBuilder app.",
    latest: "The latest version is always at topbuilderhome.com.",
  },
  tour: {
    rooms: { kitchen: "Kitchen", bathroom: "Bathroom", basement: "Basement", addition: "Addition", cafe: "Café", home: "Whole floor" },
    // Each room is an example, and this is the only place that says so. The kitchen's sentence
    // is the website's (copy.how.tourLead).
    leads: {
      bathroom: `An example bathroom: the tub came out and a walk-in shower with no step went in. ${tryIt}`,
      basement: `An example basement: a larger window, one tidy bulkhead, and a warm floor turned storage into a family room. ${tryIt}`,
      addition: `An example rear addition: the old back wall opened onto a new room with a wall of glass. ${tryIt}`,
      cafe: `An example café: a narrow shop fitted with a counter by the door, bench seating, and an accessible washroom. ${tryIt}`,
      home: `An example main floor: two walls came out, so the kitchen, dining room, and living room became one space. ${tryIt}`,
    },
    unsupported: "This phone cannot show the 3D tour.",
    failed: "The 3D tour could not be started.",
  },
  // A web page or an email that nothing on the phone can open.
  notOpened: "This phone could not open that link.",
  // In every form of the sheet.
  sheet: {
    close: "Close",
    done: "Done",
  },
  // In every question (`ask` in ui.js).
  question: {
    cancel: "Cancel",
  },
  // How it stands with something sent, on Home and in the short messages.
  sending: {
    request: "Sending your request…",
    requestFailed: "Your request was not sent. Open it to try again.",
    // The website has these two words as well (copy.inquiry.sent). They stand here beside
    // the two messages like them, which it has not.
    requestSent: "Request sent.",
    messageSent: "Message sent.",
    applicationSent: "Application sent.",
    unsure: "We could not confirm that this was sent. Check your connection and send it again. It cannot arrive twice.",
  },
  request: {
    started: (type) => `You have started a request for ${project(type)}.`,
    continue: "Continue it",
    startNew: "Start a new one",
    account: "Log in or create an account to track this request",
  },
  application: {
    another: "Send another application",
  },
};
