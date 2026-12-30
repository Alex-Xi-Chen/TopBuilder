// The words of the prototype: the site's own words it repeats, and the new ones for draft B.
// Anything a person typed goes through esc() before it becomes part of a page or an email.
const W = (() => {
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const lines = (value) => esc(value).replace(/\r?\n/g, "<br>");

  // ------------------------------------------------ the form, as on the site today
  const services = {
    home: ["Home renovation", "Several rooms at once, or a full gut and rebuild."],
    kitchen: ["Kitchen remodel", "New layout, cabinets, counters, and lighting."],
    bathroom: ["Bathroom remodel", "Showers, tubs, tile, and everything behind it."],
    basement: ["Basement finish", "Finished living space or a legal second unit."],
    addition: ["Addition or new build", "More floor area, up or out, or a garden suite."],
    commercial: ["Commercial project", "Shops, offices, cafes, and restaurants."],
  };
  const timelines = [["asap", "As soon as possible"], ["1-3", "In 1 to 3 months"], ["3-6", "In 3 to 6 months"], ["research", "Just researching for now"]];
  const budgets = [["", "Not sure yet"], ["under-25", "Under $25,000"], ["25-75", "$25,000 to $75,000"], ["75-150", "$75,000 to $150,000"], ["over-150", "Over $150,000"]];
  const label = (list, value) => (list.find(([key]) => key === value) || ["", ""])[1];

  const name = (a) => services[a.service][0];
  // "Basement finish" would read as "the end" on a page that shows progress, so it is just the basement there.
  const thing = (a) => (a.service === "basement" ? "basement" : name(a).toLowerCase());
  // The title of the request page, in the same words as the emails.
  const title = (a) => thing(a).replace(/^./, (c) => c.toUpperCase());
  const aThing = (a) => (a.service === "basement" ? "your " : /^[aeiou]/.test(thing(a)) ? "an " : "a ") + thing(a);
  // The request page never shows more than the first three characters of the postal code. Without one, no area is named.
  const near = (a) => (a.postal ? ` near ${esc(a.postal.slice(0, 3))}` : "");
  // The promise, in the same words everywhere.
  const promise = (date, one = "a contractor") => `We will email you our answer by <b>${date}</b>. If we have not found ${one} by then, we will tell you.`;
  const write = `<span class="nb"><button class="link" type="button" data-do="write">write to us</button>.</span>`, Write = write.replace(">w", ">W");

  const form = {
    title: "Get matched with a contractor",
    lead: "Three short steps, and it is free. You check everything before it is sent.",
    steps: ["Project", "Details", "Check"],
    service: "What are you working on?",
    postal: "Postal code of the property (optional)",
    postalHint: "The first three characters are enough, for example M5V.",
    outside: (postal) => `We are starting in the Greater Toronto Area and may not have a contractor near ${esc(postal)} yet. You can still send the request and we will tell you either way.`,
    timeline: "When would you like to start?",
    choose: "Choose one",
    description: "Describe the project",
    descriptionHint: "Rooms involved, rough size, what you want changed, and anything you already know about the building.",
    budget: "Budget range (optional)",
    check: "Check your request",
    rows: { service: "Project", postal: "Postal code", timeline: "Start", budget: "Budget", description: "Details" },
    none: "Not given",
    edit: "Edit",
    showAll: "Show all",
    limit: (most) => `You have reached the limit of ${most} characters. Longer text is cut off.`,
    name: "Your name",
    email: "Email",
    emailHint: "This is where we send our answer, and a link to a page that shows how your request is going.",
    phone: "Phone (optional)",
    replaces: "This replaces the request you have already sent.",
    promise: "We will email you our answer <b>within five business days</b>. If we have not found a contractor by then, we will tell you.",
    given: "If we find a contractor, we give them your request, your name and your contact details.",
    consent: `We use these details to reply to you. Your contact details are your email address and, if you enter one, your phone number. We do not sell them. By sending a request you agree to the <a class="link" href="https://topbuilderhome.com/#terms" data-do="nothere">Terms</a> and <a class="link" href="https://topbuilderhome.com/#privacy" data-do="nothere">Privacy Policy</a>.`,
    back: "Back",
    next: "Continue",
    save: "Save and go back to the check",
    send: "Send request",
    sending: "Sending…",
    errors: {
      service: "Choose a project type to continue.",
      postal: "Enter a Canadian postal code, for example M5V 2T6 or L3R.",
      timeline: "Choose when you would like to start.",
      description: "Write a few words about the project, at least 10 characters.",
      name: "Enter your name.",
      email: "Enter an email address, for example name@example.com.",
    },
    asideTitle: "What happens next",
    aside: [
      "We email you a link to your request page. It shows how your request is going. You do not need an account.",
      "We read your request and look for a contractor.",
      "We email you our answer within five business days. If we have not found a contractor by then, we tell you.",
      "If we find one, we email you their name and phone number, and we give them your request and your contact details. You do not have to hire them.",
    ],
    sentTitle: "You have sent this request",
    sentText: (a) => `Your request for ${aThing(a)} is with us. Open your request page to see how it is going, to change it or to close it.`,
    sentOpen: "Open your request page",
    another: "Send another request",
  };

  // ------------------------------------------------ the request page
  const statusAgain = { none: "No other contractor yet" }; // after an introduction
  const status = { received: "Received", looking: "Looking for a contractor", question: "Waiting for your answer", introduced: "Contractor found", none: "No contractor yet", late: "Our answer is late", closed: "Closed" };

  // One sentence that says where the request stands. r is the request, d formats a date.
  const lead = {
    received: (r, d) => `We have your request. ${promise(d(r.due))}${r.pending ? "" : " You do not need to do anything until then."}`,
    looking: (r, d) => `We ${r.again ? "are looking for another contractor" : `have ${r.changed ? "your change" : "read your request"} and are looking for a contractor`}${near(r.a)}. ${promise(d(r.due), "one")}`,
    question: (r, d) => `We need your answer before we can go on. The question is in our email of <b>${d(r.asked)}</b>.`,
    introduced: (r, d) => `We introduced you to ${r.fits > 1 ? "another" : "a"} contractor by email on <b>${d(r.introduced)}</b>.`,
    none: (r, d) => `We have not found ${r.again ? "another" : "a"} contractor${near(r.a)} for your project yet. We will look again and email you by <b>${d(r.due)}</b>.`,
    late: (r, d) => `We promised you ${r.status === "none" ? "an email" : "an answer"} by <b>${d(r.due)}</b>. We are late, and we are sorry.`,
    closed: (r) => (r.byUs ? "We do not have a contractor for this project, so we have closed your request. You can send a new one at any time." : "This request is closed. You can send a new one at any time."),
  };

  const track = {
    received: "You sent your request",
    read: "We read your request",
    question: "We asked you a question by email",
    answered: "We read your answer",
    changed: "You changed your request",
    introduced: "We introduced you to a contractor",
    introducedAgain: "We introduced you to another contractor",
    other: "You asked for another contractor",
    none: "No contractor yet",
    noneAgain: "No other contractor yet",
    closed: "You closed your request",
    closedByUs: "We closed your request",
    reopened: "We opened your request again",
    willLook: "We look for a contractor",
    looking: "We are looking for a contractor",
    lookingAgain: "We are looking for another contractor",
    readOn: (date) => `We read your request on ${date}`,
    answer: "We email you our answer",
    answerBy: (date) => `By ${date}`,
    waiting: "We are waiting for your answer",
    answerAfter: "Within five business days after your reply",
    again: "We look again",
    againBy: (date) => `We email you by ${date}`,
    lateBy: (date) => `We promised this by ${date}. It is late.`,
  };

  const page = {
    kind: "Your request page",
    progress: "Progress",
    first: (email) => `We are emailing the link to this page to <b>${esc(email)}</b>. No email after a few minutes? Check your spam folder or ${write}`,
    sendTo: (email) => `We send our emails to <b>${esc(email)}</b>.`,
    wrong: `Wrong email address? <button class="link" type="button" data-do="resend">Correct it and send again</button>`,
    once: "If you send someone the link to this page, they see how your request is going, but not your name, email or phone. Only this phone or computer shows your email address.",
    private: (subject, date) => `What you sent is in our email “${subject}” of ${date}. To protect your privacy, it is not shown here.`,
    question: "<b>Reply to that email with your answer.</b> To protect your privacy, the question is not shown here.",
    replied: `Already answered? This page changes when we have read your answer. No email from us five business days after your answer? ${Write}`,
    find: (subject) => `Cannot find the email? Search for “${subject}”, look in your spam folder, or ${write}`,
    introduced: "<b>The contractor’s name, phone number and email address are in that email.</b> To protect your privacy, they are not shown here.",
    call: "Call or email them, or wait until they contact you. You do not have to hire them.",
    account: `After the job, you can write a review of the contractor. For that, <button class="link" type="button" data-do="account">create an account</button> with the same email address, and tell us when the job is finished.`,
    stays: "Your request stays open. You do not need to do anything.",
    late: `<b>Your request is still open.</b> You do not need to send it again. We do not have a new date yet. Our staff see your request on their list every business day until you have an answer. Would you like to ask about it? Reply to our last email or ${write}`,
    reopen: "Closed by mistake? Reply to our last email, and we will open it again.",
    can: "What you can do",
    wait: "While you wait",
    hire: "Before you hire",
    checklist: (a) => `Open the ${thing(a)} checklist`,
    guides: (a) => `Read the ${thing(a)} guides`,
    change: ["Change request", "A different start time, budget or description, or something to add."],
    changeNone: ["Change request", "A later start or a higher budget, for example, may make it easier to find a contractor. After you confirm, we email you our answer within five business days."],
    changeOutside: ["Change request", "A different start time, budget or description, or something to add. After you confirm, we email you our answer within five business days."],
    changeQuestion: ["Change request", "A different start time or budget, or something to add. To answer our question, reply to our email."],
    close: ["Close request", "We will stop looking. You can send a new request at any time."],
    closeIntroduced: ["Close request", "You do not have to do this. Close it if you no longer need us."],
    other: ["Ask for another contractor", "If this one does not answer, if you do not want them, or if you want a second quote."],
    confirmNote: "If you ask for one of these, we first send you an email, to make sure that it is you. Nothing changes until you confirm.",
    again: "Send a new request",
    pendingTitle: "Check your email to confirm",
    sending: "We are sending you an email.",
    sentOn: (date) => `We sent you an email on <b>${date}</b>.`,
    pending: {
      change: "Its button opens a page where you confirm the change you asked for. Until you confirm it there, your request stays as it is.",
      close: "Its button opens a page where you confirm that you want to close your request. Until you confirm it there, your request stays open.",
      other: "Its button opens a page where you confirm that you want another contractor. We start to look only after that.",
    },
    noEmail: `No email after a few minutes? Check your spam folder or ${write}`,
    // Right after one email was answered, while another one still waits.
    moreTitle: "One more to confirm",
    more: {
      change: "There is also a change that you asked for and have not confirmed yet. It has its own email. If you still want it, confirm it there. If not, you do not need to do anything.",
      close: "You also asked us to close your request and have not confirmed that yet. It has its own email. If you still want it, confirm it there. If not, you do not need to do anything.",
      other: "You also asked for another contractor and have not confirmed that yet. It has its own email. If you still want it, confirm it there. If not, you do not need to do anything.",
    },
    // Where the button in the email leads.
    sure: {
      change: ["Change your request?", "Yes, make this change", "No, keep it as it is"],
      close: ["Close your request?", "Yes, close my request", "No, keep it open"],
      other: ["Look for another contractor?", "Yes, look for another contractor", "No, not now"],
    },
    flash: {
      change: "Thank you. Your request has been changed.",
      answer: "Thank you. Your request has been changed. Is the answer to our question in this change? Then you do not need to reply.",
      tell: "Thank you. Your request has been changed. The contractor has your earlier request, so please tell them about this change yourself.",
      close: "Thank you. Your request is closed.",
      other: "Thank you. We are looking for another contractor.",
      same: "Your request already says this. Nothing was changed.",
      kept: "Nothing was changed.",
      used: "This was already confirmed. You do not need to do it again.",
      over: "This email no longer works, because the request is closed. Nothing was changed.",
    },
    gone: ["This link no longer works", "The request was replaced or deleted. You can send a new one at any time."],
  };

  const again = (due) => ` After you confirm, we email you our answer within five business days.${due ? ` That replaces the date you have now, ${due}.` : ""}`;
  const ask = {
    change: {
      title: "Change your request",
      lead: (subject, date, due) => `Fill in only what is different. What you sent before is in our email “${subject}” of ${date}.${again(due)}`,
      question: (date) => `To answer our question, reply to our email of ${date}. Use this form only to change something else. Fill in only what is different.`,
      where: (date) => `To answer our question of ${date}, enter the postal code here, or reply to that email. Fill in only what is different.${again()}`,
      postal: "Postal code of the property",
      timeline: "New start time",
      budget: "New budget",
      same: "No change",
      text: "What else should change, or what do you want to add? (optional)",
      note: `Another project or another property? <button class="link" type="button" data-do="another">Send a new request</button> instead. New email address or phone number? ${Write}`,
      submit: "Ask for this change",
      error: "Choose or write at least one change.",
    },
    close: {
      title: "Close your request?",
      lead: "After you confirm, we stop looking for a contractor. You get one last email that says your request is closed. You can send a new request at any time.",
      introduced: "After you confirm, we do not look for anyone else. You get one last email that says your request is closed.",
      tell: "We do not tell the contractor. They have your contact details and may still contact you, so please tell them yourself.",
      submit: "Ask to close",
    },
    other: {
      title: "Ask for another contractor",
      lead: "After you confirm, we look for another contractor and email you our answer within five business days. You can still hire the contractor you already have, or compare quotes.",
      text: "What should be different? (optional)",
      hint: "For example: did not call back, not available before the summer, or outside my budget.",
      submit: "Ask for another contractor",
    },
    confirm: "We first send you an email with a button. Nothing changes until you confirm. This way, nobody else can change your request.",
    back: "Back",
  };

  // ------------------------------------------------ the emails
  // Made-up companies from the site's demonstration version. 555-01xx numbers and .example addresses reach nobody.
  const contractors = {
    home: [["Harbour & Pine Renovations", "Toronto", "(416) 555-0118", "hello@harbourpine.example"], ["Clearspace Renovation", "Richmond Hill", "(905) 555-0127", "hello@clearspace.example"]],
    kitchen: [["Kestrel Kitchen & Bath", "Mississauga", "(905) 555-0142", "hello@kestrel.example"], ["Willow & Wren Kitchens", "Oakville", "(905) 555-0163", "hello@willowwren.example"]],
    bathroom: [["Bright Basin Bathrooms", "Vaughan", "(905) 555-0134", "hello@brightbasin.example"], ["Quarterbond Tile & Stone", "Markham", "(905) 555-0171", "hello@quarterbond.example"]],
    basement: [["Lower Level Basements", "Brampton", "(905) 555-0156", "hello@lowerlevel.example"], ["Underfoot Basement Co.", "Richmond Hill", "(905) 555-0189", "hello@underfoot.example"]],
    addition: [["Fieldstone Additions", "Oakville", "(905) 555-0145", "hello@fieldstone.example"], ["Ninebark Build Co.", "Toronto", "(416) 555-0192", "hello@ninebark.example"]],
    commercial: [["Oakridge Commercial", "Mississauga", "(905) 555-0114", "hello@oakridge.example"], ["Copper Kettle Fit-Outs", "Toronto", "(416) 555-0177", "hello@copperkettle.example"]],
  };
  const company = (a, n) => contractors[a.service][(n - 1) % 2];

  const condo = "<b>Is the property a house or a condo?</b> In a condo, the building’s management often has to approve the work first, and not every contractor works in condos.";
  const questions = {
    home: condo, kitchen: condo, bathroom: condo,
    basement: "<b>How high is the basement now, from the floor to the ceiling or the wooden beams?</b> A rough number is fine, for example 7 feet.",
    addition: "<b>Do you have drawings yet?</b> If not, we look for a contractor who works with a designer.",
    commercial: "<b>Do you rent or own the space?</b> If you rent, has the landlord agreed to the work yet?",
  };
  const where = "<b>Where is the property?</b> The first three characters of the postal code are enough, for example M5V.";

  const summary = (a, phone) => [
    [form.rows.service, name(a)], [form.rows.postal, a.postal || form.none], [form.rows.timeline, label(timelines, a.timeline)],
    [form.rows.budget, label(budgets, a.budget)], [form.rows.description, a.description], ...(a.changes || []).map((text) => ["Added", text]),
    ["Name", a.name], ...(phone ? [["Phone", a.phone || form.none]] : []),
  ];
  const dl = (rows) => `<dl>${rows.map(([key, value, action]) => `<div><dt>${key}</dt><dd>${action ? `<button class="ml-link" type="button" data-do="${action}">${lines(value)}</button>` : lines(value)}</dd></div>`).join("")}</dl>`;
  // The form does not know what the request says now, because anyone with the link can open it. The email says it.
  const now = (is) => (is ? ". Your request already says this." : "");
  const nowToo = (is) => (is ? "\nYour request already says this." : ""); // after the homeowner's own words, on a line of its own
  const changeRows = (c, a) => [
    ...(c.postal ? [[form.rows.postal, c.postal + now(c.postal === a.postal)]] : []), ...(c.timeline ? [["New start time", label(timelines, c.timeline) + now(c.timeline === a.timeline)]] : []),
    ...(c.budget ? [["New budget", label(budgets, c.budget) + now(c.budget === a.budget)]] : []), ...(c.text ? [["Also", c.text + nowToo((a.changes || []).includes(c.text))]] : []),
  ];
  // What was asked for, as rows: in the email, and again where its button leads.
  const wanted = (item, a) => (item.kind === "change" ? dl(changeRows(item.data, a)) : item.data.text ? dl([["What should be different", item.data.text]]) : "");

  const open = `<p><a class="ml-btn" href="#request">Open your request page</a></p>`;
  const toConfirm = `<p><button class="ml-btn" type="button" data-do="visit">Open the page to confirm</button></p>`;
  const notYou = "<p>If you did not ask for this, do nothing. Your request stays as it is. We check with you first, so that nobody else can change your request.</p>";
  const notSent = "<p>If you did not send this request, reply to tell us, and we will delete it.</p>";
  const keep = "<p>We still have what you sent. If you want us to delete it, reply and say so.</p>";
  const sorry = (m) => (m.late ? "<p>We are later than we promised, and we are sorry.</p>" : "");
  // Something was asked for on the page and never confirmed. The next news says so, or a homeowner would think that it counted.
  const waits = (m, d) => m.waits.map((item) => (item.kind === "close"
    ? `<p>On <b>${d(item.d)}</b>, we were asked to close your request. This was not confirmed, so it is still open. You can still confirm it from our email of that day.</p>`
    : `<p>On <b>${d(item.d)}</b>, we were asked to change your request. This change was not confirmed, so we have not made it. You can still confirm it from our email of that day.</p>`)).join("");
  // While a question is open there is no date, and after an introduction nobody is looking any more.
  const goesOn = (m, d, date) => (m.status === "question" ? `We still need your answer to the question in our email of <b>${d(m.asked)}</b>. Please reply to that email.` : m.status === "introduced" ? "" : date);

  // m holds what was true when the email was sent: the answers, the dates, the contractor, what was asked.
  const mails = {
    receipt: {
      subject: (m) => `We have your request for ${aThing(m.a)}`,
      body: (m, d) => `<p>We have your request for ${aThing(m.a)}. ${promise(d(m.due))} You do not need to do anything until then.</p>${open}
        ${m.a.postal ? "" : "<p>You did not give a postal code. You can add it on your request page with “Change request”, so that we can look for a contractor who works there.</p>"}
        <p>Keep this email. Its button takes you back to your request page, and you do not need an account. If you want to show someone how your request is going, send them the link to that page, not this email. They do not see your name, email or phone there.</p>
        <h2>What you sent</h2>${dl(summary(m.a))}
        <p>You can change your request, add something to it or close it on your request page.</p>
        <p>If you did not send this request, someone typed your email address by mistake. Reply to tell us, and we will delete the request.</p>`,
    },
    looking: {
      subject: (m) => `We are looking for a contractor for your ${thing(m.a)}`,
      body: (m, d) => `${sorry(m)}<p>We read your request today and are looking for a contractor${near(m.a)}. ${promise(d(m.due), "one")}</p>${waits(m, d) || "<p>You do not need to do anything.</p>"}${open}${notSent}`,
    },
    question: {
      subject: (m) => `A question about your ${thing(m.a)}`,
      body: (m, d) => `${sorry(m)}<p>We are looking for a contractor for your ${thing(m.a)} and need to know one thing first.</p><p>${m.a.postal ? questions[m.a.service] : where}</p><p><b>Please reply to this email.</b>${m.late ? "" : ` The old date, ${d(m.was)}, no longer counts.`} After your reply, we will go on looking and email you within five business days. If you reply today, that is by <b>${d(m.due)}</b>.</p>${waits(m, d)}`,
    },
    answered: {
      subject: () => "Thank you for your answer",
      body: (m, d) => `<p>We have read your answer and are looking for a contractor${near(m.a)}. We will email you by <b>${d(m.due)}</b>. If we have not found one by then, we will tell you.</p>${waits(m, d)}${open}`,
    },
    introduction: {
      subject: (m) => `${m.fits > 1 ? "Another" : "A"} contractor for your ${thing(m.a)}`,
      body: (m, d) => { const [title, city, phone, email] = company(m.a, m.fits); return `${sorry(m)}<p><b>${esc(title)}</b> in ${city} does this kind of work${near(m.a)} and would like to talk with you about your project.</p>
        <p class="p-note">${proto.company}</p>${dl([["Company", title], ["Phone", phone, "call"], ["Email", email, "email"]])}
        <p>Call or email them to talk about your project. They have your request and your contact details, so they may contact you first. You do not have to hire them.</p>
        <p>If you reply to this email, your message goes to TopBuilder, not to the contractor.</p>${waits(m, d)}
        <p>Before this introduction, we reviewed their business details, the services they offer, the area they cover and examples of past projects. Before you hire anyone, ask for references and proof of insurance.</p>
        <p>If they do not answer, if you do not want them, or if you would like a second quote, ask for another contractor on your request page.</p>${open}`; },
    },
    none: {
      subject: (m) => (m.nones > 1 ? `Still no ${m.again ? "other " : ""}contractor for your ${thing(m.a)}` : `No ${m.again ? "other " : ""}contractor yet for your ${thing(m.a)}`),
      body: (m, d) => `${sorry(m)}<p>We have not found ${m.again ? "another" : "a"} contractor${near(m.a)} for your project yet. <b>Your request stays open.</b> We will look again and email you by <b>${d(m.due)}</b>.</p>${waits(m, d)}
        <p>You can wait.${m.waits.length ? "" : " You do not need to do anything."} You can also look for a contractor yourself in the meantime.</p>
        <p>${m.a.outside ? "We are starting in the Greater Toronto Area, and your property is outside it. You can leave your request open, or close it on your request page." : "Or you can change your request. A later start or a higher budget, for example, may make it easier to find a contractor. You can change or close it on your request page."}</p>${open}${notSent}`,
    },
    late: {
      subject: (m) => `Our answer about your ${thing(m.a)} is late`,
      body: (m, d) => `<p>We promised you ${m.status === "none" ? "an email" : "an answer"} by <b>${d(m.due)}</b>. We are late, and we are sorry.</p><p><b>Your request is still open.</b> You do not need to send it again. We do not have a new date yet. Our staff see your request on their list every business day until you have an answer.</p>${waits(m, d)}<p>Would you like to ask about it? Reply to this email.</p>${open}`,
    },
    cannot: {
      subject: (m) => `We cannot help with your ${thing(m.a)}`,
      body: (m) => `${sorry(m)}<p>We have read your request for ${aThing(m.a)}. We do not have a contractor for this project and do not expect to find one soon, so <b>we have closed your request</b>.</p><p>You can send a new request at any time, for example if the project changes.</p>${keep}`,
    },
    confirmChange: {
      subject: () => "Please confirm the change to your request",
      body: (m) => `<p>You asked us to change your request for ${aThing(m.a)}:</p>${wanted(m.ask, m.a)}${m.same ? `<p><b>There is nothing to confirm.</b> Your request stays as it is.</p><p><button class="ml-btn" type="button" data-do="visit">Open your request page</button></p>` : `<p><b>Nothing has changed yet.</b> To make this change, open the page and confirm.</p>${toConfirm}${notYou}`}`,
    },
    confirmClose: {
      subject: () => "Please confirm: close your request?",
      body: (m) => `<p>You asked us to close your request for ${aThing(m.a)}. <b>It is still open.</b> To close it, open the page and confirm.</p>${toConfirm}${notYou}`,
    },
    confirmOther: {
      subject: () => "Please confirm: look for another contractor?",
      body: (m) => `<p>You asked us to look for another contractor for your ${thing(m.a)}.</p>${wanted(m.ask)}<p><b>We have not started yet.</b> To start, open the page and confirm.</p>${toConfirm}${notYou}`,
    },
    changed: {
      subject: () => "Your request has been changed",
      body: (m, d) => `${sorry(m)}<p>Thank you for confirming. ${m.answers ? `This also answers our question of <b>${d(m.answers)}</b>, so you do not need to reply to it. ` : ""}${m.status === "introduced" ? `The contractor has your earlier request, so please tell them about this change yourself. Their phone number is in our email of <b>${d(m.introduced)}</b>.` : goesOn(m, d, `We will email you our answer by <b>${d(m.due)}</b>.${m.was === m.due ? "" : " This date replaces the one we gave you before."} If we have not found a contractor by then, we will tell you.`)}</p>${m.status === "question" && m.ask.data.text ? "<p>Is the answer already in this change? Then you do not need to reply.</p>" : ""}${open}<h2>Your request now</h2>${dl(summary(m.a, true))}<p>Is something wrong here? Reply to this email, and we will correct it.</p>`,
    },
    closed: {
      subject: () => "Your request is closed",
      body: (m) => `${sorry(m)}<p>Your request for ${aThing(m.a)} is closed. We are no longer looking for a contractor. You can send a new request at any time.</p><p>Closed by mistake? Reply to this email, and we will open it again.</p>${keep}`,
    },
    reopened: {
      subject: () => "Your request is open again",
      body: (m, d) => `<p>We have opened your request for ${aThing(m.a)} again. ${goesOn(m, d, promise(d(m.due)))}</p>${open}`,
    },
    again: {
      subject: () => "We are looking for another contractor",
      body: (m, d) => `<p>Thank you for confirming. We are looking for another contractor${near(m.a)}. ${promise(d(m.due), "one")}</p><p>You can still hire the contractor you already have.</p>${open}<p>If you did not ask for this, reply to this email, and we will stop looking.</p>`,
    },
    auto: {
      subject: () => "We have your email",
      body: () => "<p>Thank you. We have your email, and a person will read it. We will answer your email <b>within five business days</b>.</p>",
    },
  };

  // Other email in the inbox, so that ours has to be found.
  const others = [
    { from: "Dr. Example Dental", subject: "Reminder: your cleaning on January 21", d: "2027-01-03" },
    { from: "Gym", subject: "New opening hours from January 4", d: "2027-01-03" },
    { from: "Maya", subject: "Photos from New Year", d: "2027-01-02" },
    { from: "Pharmacy", subject: "Your order is ready", d: "2027-01-06" },
    { from: "Maya", subject: "Dinner on Saturday?", d: "2027-01-08" },
    { from: "City library", subject: "Your book is due on Friday", d: "2027-01-10" }, // not on January 11: in story 2 nothing new comes on that day
    { from: "Garage", subject: "Your car is ready", d: "2027-01-12" },
    { from: "Dr. Example Dental", subject: "See you on Thursday, January 21", d: "2027-01-12" },
    { from: "Phone company", subject: "Your January bill", d: "2027-01-13" },
    { from: "Grocery store", subject: "This week’s prices", d: "2027-01-14" },
    { from: "Maya", subject: "Photos from the weekend", d: "2027-01-18" },
  ];

  // ------------------------------------------------ around the site: what belongs to the prototype
  const proto = {
    label: "Prototype",
    site: "TopBuilder",
    mail: "Email",
    menu: "Prototype menu",
    intro: "This is a prototype. Nothing you type is sent or leaves this browser.",
    madeUp: "Prototype: please do not use your real name or email address. The emails arrive under “Email” at the top of this page.",
    card: "Prototype: use the name and the email address on your card. The emails arrive under “Email” at the top of this page.",
    company: "Prototype: this company is invented.",
    newMail: (n) => (n === 1 ? "1 new email" : `${n} new emails`),
    next: "Go to a later day",
    undo: "Go back one step",
    back: (date) => `It is ${date} again.`,
    nextTitle: "What happens next?",
    nextLead: "Choose one. The date moves, the page changes, and the emails arrive.",
    later: (n) => (n === 1 ? "The next day" : `${n} days later`),
    toMail: "Open your email",
    toSite: "Open topbuilderhome.com",
    // What a test starts with, where it starts after the request was sent.
    scenes: {
      "test-2": "Two days ago you asked TopBuilder to find a contractor for your bathroom: a walk-in shower where the tub is now, and new tile. You live in a house.",
      "test-3": "A week ago you asked TopBuilder to find a contractor for your basement: a bedroom, a bathroom with a shower, and a place for the laundry. You wanted to start as soon as possible and to spend less than $25,000.",
    },
    events: {
      read: ["TopBuilder reads the request", "Staff set the status. The email goes out by itself."],
      question: ["TopBuilder has a question", "Staff write the question into the request and set the status. The email goes out by itself."],
      answered: ["TopBuilder reads your answer", "Staff set the status back. The email goes out by itself."],
      fit: ["A contractor fits", "The contractor has said yes. Staff write the introduction and set the status. The email goes out by itself."],
      nobody: ["Nobody fits yet", "Staff set the status. The email goes out by itself."],
      cannot: ["TopBuilder cannot help", "Staff close the request. The email goes out by itself."],
      late: ["The date passes without an answer", "Nobody does anything. The page and one email say so by themselves."],
      reopened: ["TopBuilder opens the request again", "Staff read your reply and set the status back. The email goes out by itself."],
    },
    idle: {
      question: "TopBuilder waits for your answer. Reply to the question in Email first.",
      introduced: "Nothing more comes from TopBuilder, unless you ask for another contractor on the request page.",
      closed: "Nothing more happens, unless you reply to the last email and ask to open the request again.",
      closedByUs: "Nothing more happens to this request. You can send a new one.",
    },
    waiting: "You asked for something on the request page. Confirm it in Email to go on with it.",
    notHere: "This link is not part of the prototype.",
    account: "Accounts are not part of the prototype.",
    call: "In a real email, this calls the contractor. This company is invented.",
    email: "In a real email, this starts an email to the contractor. This company is invented.",
    filler: "This email is only here to fill the inbox.",
    empty: "Please write your reply first.",
    replied: "Prototype: on the real site, staff read this reply and answer it. The request page does not change here.",
    older: "This email is about your first request. The prototype follows only the newest one.",
    write: "On the real site this opens the contact page. The address is contact@topbuilderhome.com.",
    screens: "All screens",
    over: "Start over",
    about: "About this prototype",
    leave: "Leave the test",
    again: "Start this test again",
    // These delete what was typed, so they ask first.
    sure: { over: ["Start over?", "Yes, start over"], leave: ["Leave the test?", "Yes, leave the test"], again: ["Start this test again?", "Yes, start again"] },
    lost: "Everything typed and sent so far is deleted.",
    stay: "No, go on",
  };

  return { esc, lines, services, timelines, budgets, label, name, title, thing, aThing, near, form, status, statusAgain, lead, track, page, ask, wanted, mails, others, company, proto, dl };
})();
if (typeof module !== "undefined") module.exports = W;
