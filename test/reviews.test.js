// Pure review logic: `node --test test/*.test.js`.

import test from "node:test";
import assert from "node:assert/strict";

import {
  REVIEW_DAYS, LIST_MARGIN_MS, toMillis, reviewDeadline, reviewId, otherSide,
  roleIn, jobStage, validateReview, reviewTextProblem, summarize, publishFields, reviewDocument, listTime, clockOffsetFrom, visibleCount,
  onPublicProfile, publishedEarly, isDocumentId, metaDescription, DESCRIPTION_MAX,
} from "../src/reviews.js";

const DAY = 86400000;
const now = Date.UTC(2026, 11, 17, 12);
const completed = now - 3 * DAY;
const job = { homeownerUid: "h1", contractorUid: "c1", completedAt: { toMillis: () => completed } };
const deadline = completed + REVIEW_DAYS * DAY;
const mine = { rating: 5 };
const none = { state: "none" };
const text = "x".repeat(20);

test("toMillis accepts timestamps, dates and finite numbers only", () => {
  assert.equal(toMillis({ toMillis: () => 7 }), 7);
  assert.equal(toMillis(new Date(9)), 9);
  assert.equal(toMillis(11), 11);
  for (const bad of ["2026-12-01", NaN, Infinity, null, undefined, {}, new Date("x")]) {
    assert.equal(toMillis(bad), null);
  }
});

test("reviewDeadline is completedAt plus 14 days, or null", () => {
  assert.equal(reviewDeadline(job), completed + 14 * DAY);
  assert.equal(reviewDeadline({ completedAt: "2026-12-01" }), null);
  assert.equal(reviewDeadline({}), null);
  assert.equal(reviewDeadline({ completedAt: NaN }), null);
});

test("jobStage without an own review", () => {
  const stage = (t, j = job) => jobStage({ job: j, own: null, other: none, now: t });
  assert.equal(stage(now), "write");
  assert.equal(stage(completed - 60000), "upcoming");
  assert.equal(stage(completed), "write");
  assert.equal(stage(deadline - 1), "write");
  assert.equal(stage(deadline), "closed");
  assert.equal(stage(now, { completedAt: "2026-12-01" }), "upcoming");
});

test("jobStage with an own review", () => {
  const stage = (other, t) => jobStage({ job, own: mine, other, now: t });
  assert.equal(stage({ state: "visible" }, now), "published");
  assert.equal(stage(none, now), "sent");
  assert.equal(stage({ state: "hidden" }, now), "sent");
  assert.equal(stage(none, deadline), "published");
  assert.equal(stage({ state: "hidden" }, deadline + DAY), "published");
});

test("validateReview", () => {
  const ok = { rating: 4, scores: [1, 2, 3, 4, 5], text };
  assert.deepEqual(validateReview(ok, "homeowner"), {});
  assert.deepEqual(validateReview({ ...ok, rating: 0 }, "homeowner"), { rating: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4, 0, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [4, 4.5, 4, 4, 4] }, "homeowner"), { scores: true });
  assert.deepEqual(validateReview({ ...ok, scores: [1, 5, 3, 2] }, "contractor"), {});
  assert.deepEqual(validateReview({ ...ok, text: ` ${"x".repeat(19)} ` }, "homeowner"), { text: true });
  assert.deepEqual(validateReview({ ...ok, text: "x".repeat(2000) }, "homeowner"), {});
  assert.deepEqual(validateReview({ ...ok, text: "x".repeat(2001) }, "homeowner"), { text: true });
  assert.deepEqual(validateReview({}, "contractor"), { rating: true, scores: true, text: true });
});

test("reviewTextProblem leaves ordinary text alone", () => {
  // Prices, years, measurements and abbreviations.
  assert.equal(reviewTextProblem("Great work on our kitchen. They finished in 3 weeks and stayed within the $12,000 budget."), null);
  assert.equal(reviewTextProblem("We renovated in 2025 2026 and 2027 in stages."), null);
  assert.equal(reviewTextProblem("The 10x12 ft deck used 3/4 inch boards; Dr. Smith next door liked it too."), null);
  assert.equal(reviewTextProblem("e.g. the trim, i.e. the baseboards."), null);
  assert.equal(reviewTextProblem("Quotes ran from $8,500–$12,000 for the 2025–2026 work."), null);
  // A capitalised word after a full stop with the space left out starts the
  // next sentence: it is not a web address.
  assert.equal(reviewTextProblem("The job was done on time.Me and my husband are thrilled."), null);
  assert.equal(reviewTextProblem("Phases: 1.Demo 2.Framing 3.Site cleanup, all on schedule."), null);
  assert.equal(reviewTextProblem("Workmanship 10/10.Co-op board signed off quickly."), null);
  // No matches inside words.
  assert.equal(reviewTextProblem("The class assessment went well and the crew was classic old-school."), null);
  assert.equal(reviewTextProblem("Our neighbours from Pakistan and Scunthorpe both hired them."), null);
  // A name is not an insult: Kike is short for Enrique.
  assert.equal(reviewTextProblem("Kike and his crew finished the tiling a day early, very tidy."), null);
  // More than 10 digits in a row is not a phone number.
  assert.equal(reviewTextProblem("The serial number 416555019912 is on the furnace."), null);
  // Nor is a product or order number whose area or exchange code would start
  // with 0 or 1: in North America both start with 2 to 9.
  assert.equal(reviewTextProblem("Store SKU 1000771234 for the vanity, if anyone wants the same one."), null);
  assert.equal(reviewTextProblem("Home Depot SKU 1001234567 for the toilet — same one they recommended."), null);
  assert.equal(reviewTextProblem("Our Wayfair order 4120391847 was late but they rescheduled fast."), null);
  // English words written right against Chinese text are words of their own.
  assert.equal(reviewTextProblem("师傅做的deck很漂亮，class act。"), null);
  // The prolonged sound mark counts as a dash only between groups of digits.
  assert.equal(reviewTextProblem("キッチンのリフォームはスムーズで、コーヒーも出してくれました。"), null);
  // A list of sizes with the ideographic comma, and full stops after numbers.
  assert.equal(reviewTextProblem("瓷砖尺寸有300、600、1200三种，都很合适。"), null);
  assert.equal(reviewTextProblem("总共花了12000元。2026年3月完工。"), null);
  // A sentence that ends in a number, then one that starts with a range: an
  // ideographic or full-width full stop counts only when it separates both
  // groups, as in a phone number.
  assert.equal(reviewTextProblem("层高是280。600-1200宽的柜子都放得下。"), null);
  assert.equal(reviewTextProblem("报价单上写的是 350．600－1200 元每平"), null);
  assert.equal(reviewTextProblem("２７０。８００〜１２００円のプランもあります。"), null);
  // The same in English, where a space follows the full stop, and a number at
  // the end of a line followed by a range on the next.
  assert.equal(reviewTextProblem("Total was 850. 300-1200 is what others quoted."), null);
  assert.equal(reviewTextProblem("The ceiling is 280. 600-1200 wide cabinets fit."), null);
  assert.equal(reviewTextProblem("Our budget was 850\n300-1200 is typical for this work."), null);
  // The longest review there can be, with emoji and line breaks.
  const long = "Tidy, careful and on time 👍\nWould hire again 🏠\n\n".repeat(40);
  assert.equal(long.length, 2000);
  assert.equal(reviewTextProblem(long), null);
});

test("reviewTextProblem finds contact details", () => {
  assert.equal(reviewTextProblem("Call me at 416-555-0199."), "contact");
  assert.equal(reviewTextProblem("(416) 555 0199"), "contact");
  assert.equal(reviewTextProblem("+1 416 555 0199"), "contact");
  assert.equal(reviewTextProblem("4165550199"), "contact");
  assert.equal(reviewTextProblem("Call 416.555.0199 after five."), "contact");
  assert.equal(reviewTextProblem("Call 416.555-0199 after five."), "contact");
  // Groups apart with a no-break space, a non-breaking hyphen or a dash, as in
  // a number copied from a web page or a contact card.
  assert.equal(reviewTextProblem("Call 416\u00a0555\u00a00199 any time."), "contact");
  assert.equal(reviewTextProblem("Call +1\u00a0(416)\u00a0555\u20110199 any time."), "contact");
  assert.equal(reviewTextProblem("Call 416\u2013555\u20130199 any time."), "contact");
  assert.equal(reviewTextProblem("write to jane.doe@example.com"), "contact");
  // As an input method for Chinese or Japanese types it: full-width brackets,
  // dashes and digits. And a minus sign for a dash.
  assert.equal(reviewTextProblem("有问题打电话（416）555-0199找王师傅"), "contact");
  assert.equal(reviewTextProblem("电话：416－555－0199"), "contact");
  assert.equal(reviewTextProblem("電話：４１６－５５５－０１９９"), "contact");
  assert.equal(reviewTextProblem("Call (416)\u2212555\u22120199"), "contact");
  // In kana mode a Japanese input method types "-" as the prolonged sound
  // mark, full or half width.
  assert.equal(reviewTextProblem("電話は416ー555ー0199です"), "contact");
  assert.equal(reviewTextProblem("電話は４１６ー５５５ー０１９９です"), "contact");
  assert.equal(reviewTextProblem("電話は416ｰ555ｰ0199です"), "contact");
  // And the full stops and the plus that such input methods type.
  assert.equal(reviewTextProblem("電話は４１６．５５５．０１９９です"), "contact");
  assert.equal(reviewTextProblem("电话416。555。0199"), "contact");
  assert.equal(reviewTextProblem("電話は416｡555｡0199です"), "contact");
  assert.equal(reviewTextProblem("電話は（416）．555．0199です"), "contact");
  assert.equal(reviewTextProblem("電話：＋１４１６５５５０１９９"), "contact");
  assert.equal(reviewTextProblem("電話：＋１ ４１６ ５５５ ０１９９"), "contact");
  // A toll-free number, with the 1 before it.
  assert.equal(reviewTextProblem("Text 1-800-555-0199 for photos."), "contact");
});

test("reviewTextProblem finds links", () => {
  assert.equal(reviewTextProblem("See https://example.com/photos"), "link");
  assert.equal(reviewTextProblem("www.example.com"), "link");
  assert.equal(reviewTextProblem("photos at example.ca"), "link");
  assert.equal(reviewTextProblem("topbuilderhome.com"), "link");
  // http://, https:// and www. in any case, and capitals before the suffix.
  assert.equal(reviewTextProblem("See HTTPS://EXAMPLE.CA/photos"), "link");
  assert.equal(reviewTextProblem("Photos at WWW.EXAMPLE.COM"), "link");
  assert.equal(reviewTextProblem("Their photos are on TopBuilderHome.com too."), "link");
  // Short links, whose hosts end in other suffixes.
  assert.equal(reviewTextProblem("Video of the finished basement: youtu.be/dQw4w9WgXcQ"), "link");
  assert.equal(reviewTextProblem("Before and after photos: bit.ly/3xYzAbC"), "link");
  assert.equal(reviewTextProblem("All their links are at linktr.ee/daverenos"), "link");
  assert.equal(reviewTextProblem("Map to their showroom: goo.gl/maps/AbCdEf"), "link");
});

test("reviewTextProblem finds abusive words", () => {
  assert.equal(reviewTextProblem("The foreman was an ASSHOLE to my wife."), "language");
  assert.equal(reviewTextProblem("Rude assholes, and they left a mess."), "language");
  // Written right against Chinese or Japanese text, with no space between.
  assert.equal(reviewTextProblem("这个老板就是个asshole，别找他"), "language");
  assert.equal(reviewTextProblem("這個師傅是個bastard，騙了我們的定金"), "language");
  assert.equal(reviewTextProblem("その職人はassholeだった"), "language");
});

test("reviewTextProblem checks contact first", () => {
  assert.equal(reviewTextProblem("Call that asshole at 416-555-0199 before you hire him."), "contact");
  // Then links, then words.
  assert.equal(reviewTextProblem("That asshole has photos at example.com."), "link");
});

test("summarize", () => {
  assert.equal(summarize([], 5), null);
  const reviews = [
    { rating: 4, scores: [4, 4, 4, 4, 4] },
    { rating: 5, scores: [5, 5, 5, 5, 3] },
  ];
  assert.deepEqual(summarize(reviews, 5), { count: 2, rating: 4.5, scores: [4.5, 4.5, 4.5, 4.5, 3.5] });
});

test("reviewDocument: exactly the fields the rules check, copied from the job", () => {
  const stored = { seconds: 1765800000, nanoseconds: 123456000, toMillis: () => 1765800000123.456 };
  const staffJob = {
    id: "j1", homeownerUid: "h1", contractorUid: "c1", contractorName: "Maple & Oak", homeownerDisplay: "Alex C.",
    title: "Kitchen remodel in Leslieville", service: "kitchen", completedAt: stored,
  };
  const time = { server: () => "SERVER", at: (seconds, nanoseconds) => ({ seconds, nanoseconds }) };
  const draft = { rating: 4, scores: [4, 5, 4, 3, 4], text: `  ${"x".repeat(30)}\n\nSecond paragraph.  ` };
  const first = reviewDocument({ job: staffJob, role: "homeowner", uid: "h1", draft, second: false }, time);
  assert.deepEqual(Object.keys(first).sort(), [
    "aboutUid", "authorDisplay", "authorUid", "completedAt", "createdAt", "jobId", "rating", "scores", "service", "side", "text", "visibleFrom",
  ]);
  assert.equal("title" in first, false);
  assert.deepEqual(
    { ...first, completedAt: null },
    {
      jobId: "j1", side: "homeowner", authorUid: "h1", aboutUid: "c1", rating: 4, scores: [4, 5, 4, 3, 4],
      text: `${"x".repeat(30)}\n\nSecond paragraph.`, service: "kitchen", authorDisplay: "Alex C.", completedAt: null,
      createdAt: "SERVER", visibleFrom: { seconds: 1765800000 + REVIEW_DAYS * 86400, nanoseconds: 123456000 },
    },
  );
  assert.equal(first.completedAt, stored);
  assert.notEqual(first.scores, draft.scores);
});

test("reviewDocument: the contractor's side, and a second review visible from the time of writing", () => {
  const staffJob = { id: "j2", homeownerUid: "h1", contractorUid: "c1", contractorName: "Maple & Oak", homeownerDisplay: "Alex C.", service: "bathroom", completedAt: { seconds: 100, nanoseconds: 0 } };
  const time = { server: () => "SERVER", at: () => "DEADLINE" };
  const draft = { rating: 5, scores: [5, 4, 5, 5], text: "Clear scope, and paid on the day." };
  const second = reviewDocument({ job: staffJob, role: "contractor", uid: "c1", draft, second: true }, time);
  assert.equal(second.side, "contractor");
  assert.equal(second.authorUid, "c1");
  assert.equal(second.aboutUid, "h1");
  assert.equal(second.authorDisplay, "Maple & Oak");
  assert.deepEqual(second.scores, [5, 4, 5, 5]);
  assert.equal(second.createdAt, "SERVER");
  assert.equal(second.visibleFrom, "SERVER");
  assert.equal(reviewDocument({ job: staffJob, role: "contractor", uid: "c1", draft, second: false }, time).visibleFrom, "DEADLINE");
});

test("only a paired homeowner review gets the live public marker", () => {
  const job = { id: "j", homeownerUid: "hh", contractorUid: "cc", completedAt: { seconds: 1, nanoseconds: 0 } };
  const time = { server: () => "NOW", at: () => "DEADLINE" };
  const draft = { text, rating: 5, scores: [5, 5, 5, 5, 5] };
  for (const role of ["homeowner", "contractor"]) {
    const args = { job, role, uid: job[role + "Uid"], draft };
    const first = reviewDocument({ ...args, second: false }, time);
    const second = reviewDocument({ ...args, second: true }, time);
    assert.equal("paired" in first, false);
    assert.equal(second.paired, role === "homeowner" ? true : undefined);
    assert.equal(second.visibleFrom, "NOW");
    assert.deepEqual({ ...first, ...publishFields(role, "NOW") }, second);
  }
});

test("onPublicProfile: a homeowner review the rules' public list allows, paired or visible by now", () => {
  const at = (ms) => ({ toMillis: () => ms });
  const hidden = { side: "homeowner", visibleFrom: at(deadline) };
  assert.equal(onPublicProfile(hidden, now), false);
  assert.equal(onPublicProfile(hidden, deadline), true);
  // Just published as a pair, at the server's time, on a device whose clock is
  // 5 seconds behind (or a fraction of a millisecond, in whole milliseconds).
  assert.equal(onPublicProfile({ ...hidden, visibleFrom: at(now + 5000), paired: true }, now), true);
  assert.equal(onPublicProfile({ ...hidden, visibleFrom: at(now + 0.2), paired: true }, now), true);
  // Published without the marker (an older version of the site): by the clock.
  assert.equal(onPublicProfile({ ...hidden, visibleFrom: at(now - 1000) }, now), true);
  assert.equal(onPublicProfile({ ...hidden, visibleFrom: at(now + 5000) }, now), false);
  // Reviews of homeowners are never on a public profile.
  assert.equal(onPublicProfile({ side: "contractor", visibleFrom: at(now - DAY), paired: true }, now), false);
  for (const missing of [null, undefined, { side: "homeowner" }]) assert.equal(onPublicProfile(missing, now), false);
});

test("publishedEarly: a stored review made public before the end of the review period", () => {
  const at = (ms) => ({ toMillis: () => ms });
  // A Timestamp as the SDK gives it, here with nanoseconds finer than a millisecond.
  const stamp = (seconds, nanoseconds) => ({ seconds, nanoseconds, toMillis: () => seconds * 1000 + nanoseconds / 1e6 });
  const staffJob = { ...job, id: "j", contractorName: "Maple & Oak", homeownerDisplay: "Alex C.", service: "kitchen", completedAt: stamp(completed / 1000, 123456789) };
  const time = { server: () => at(now), at: stamp };
  for (const role of ["homeowner", "contractor"]) {
    const args = { job: staffJob, role, uid: staffJob[`${role}Uid`], draft: { rating: 5, scores: role === "homeowner" ? [5, 5, 5, 5, 5] : [5, 5, 5, 5], text } };
    // Sent first, written now: hidden until exactly the time reviewDeadline gives.
    const first = reviewDocument({ ...args, second: false }, time);
    assert.equal(toMillis(first.visibleFrom), reviewDeadline(first));
    assert.equal(publishedEarly(first), false);
    // Sent second: visible from the time it was written.
    assert.equal(publishedEarly(reviewDocument({ ...args, second: true }, time)), true);
    // Published a day after it was written by the other side's update, at that
    // update's server time: later than createdAt, still before the deadline.
    const since = { ...first, ...publishFields(role, at(now + DAY)) };
    assert.equal(publishedEarly(since), true);
    // By the time alone, as the contractor's side is published (no marker).
    assert.equal(publishedEarly({ ...first, visibleFrom: at(reviewDeadline(first) - 1) }), true);
    assert.equal(publishedEarly({ ...first, visibleFrom: at(reviewDeadline(first) + 1) }), false);
  }
  // The homeowner's side published with its pair carries the marker.
  assert.equal(publishedEarly({ side: "homeowner", completedAt: at(completed), visibleFrom: at(deadline), paired: true }), true);
  // Without a usable time there is nothing to go by.
  for (const missing of [null, undefined, {}, { visibleFrom: at(now) }, { completedAt: at(completed) }]) assert.equal(publishedEarly(missing), false);
});

test("listTime: the profile's time queries stay a minute behind the corrected clock", () => {
  assert.equal(LIST_MARGIN_MS, 60000);
  assert.equal(listTime(now), now - 60000);
  assert.equal(listTime(now, 0), now - 60000);
  // A device clock found to run 400 ms fast (offset from the site's Date header).
  assert.equal(listTime(now, -400), now - 60400);
  assert.equal(listTime(now, 5000), now - 55000);
  for (const missing of [undefined, null, NaN]) assert.equal(listTime(now, missing), now - 60000);
});

test("clockOffsetFrom: the offset in use after the site's clock is read again", () => {
  // Within half a minute of the site's clock (the device's clock was set right,
  // give or take the Date header's whole seconds and the trip): none.
  for (const error of [0, -800, 600, -30000, 30000]) assert.equal(clockOffsetFrom(now + error, now), 0);
  // Further off, either way: the error as measured.
  assert.equal(clockOffsetFrom(now - 300000, now), -300000);
  assert.equal(clockOffsetFrom(now - 30001, now), -30001);
  assert.equal(clockOffsetFrom(now + 120000, now), 120000);
});

test("visibleCount: what a time query up to a cutoff should count, from what the profile knows", () => {
  const times = [now - 3 * DAY, now - 10000, now - 1000, now + 5000, null];
  assert.equal(visibleCount(times, now), 3);
  assert.equal(visibleCount(times, now - 10000), 2);
  assert.equal(visibleCount(times, now, now - 10000), 1);
  assert.equal(visibleCount(times, now + 5000, now - 1000), 1);
  assert.equal(visibleCount(times, now - 4 * DAY), 0);
  assert.equal(visibleCount([], now), 0);
});

test("roles and ids", () => {
  assert.equal(roleIn(job, "h1"), "homeowner");
  assert.equal(roleIn(job, "c1"), "contractor");
  assert.equal(roleIn(job, "zz"), null);
  assert.equal(reviewId("j1", "homeowner"), "j1_homeowner");
  assert.equal(otherSide("homeowner"), "contractor");
  assert.equal(otherSide("contractor"), "homeowner");
});

test("isDocumentId: Firestore's rules for a document id, which a profile link must meet to be read", () => {
  // Uids and ordinary ids; dots and underscores are fine short of the reserved forms.
  for (const id of ["c1", "Xk9_-z", "a.b", "...", "___", "__x", "x__", "_x_", "x".repeat(1500), "\u00e9".repeat(750)]) {
    assert.equal(isDocumentId(id), true, id.slice(0, 20));
  }
  // Empty, a slash anywhere (the SDK would read another path or throw), a dot
  // or two, reserved, over 1,500 bytes of UTF-8 (751 two-byte characters is
  // 1,502), and anything but a string.
  for (const id of ["", "a/b", "/c1", "c1/", "/", ".", "..", "__x__", "____", "__\n__", "x".repeat(1501), "\u00e9".repeat(751), null, undefined, 7, ["c1"]]) {
    assert.equal(isDocumentId(id), false, String(id).slice(0, 20));
  }
});

test("metaDescription: the first paragraph, spaces collapsed, clipped at a word to 160 characters", () => {
  assert.equal(DESCRIPTION_MAX, 160);
  // Short: as it is, with its spaces collapsed; only the first paragraph with text.
  assert.equal(metaDescription("  A crew\tof  six. "), "A crew of six.");
  assert.equal(metaDescription("\n \n  First part,\tsaid  once.\n\nSecond part.\nThird."), "First part, said once.");
  assert.equal(metaDescription("Windows line ends.\r\n\r\nSecond."), "Windows line ends.");
  for (const empty of ["", "  \n\t\n ", null, undefined, 7]) assert.equal(metaDescription(empty), "");
  // Exactly 160 characters: not cut.
  const exact = `${"word ".repeat(31)}abcde`;
  assert.equal(exact.length, 160);
  assert.equal(metaDescription(exact), exact);
  // One more: the word that crosses the limit goes, and "…" marks the cut.
  assert.equal(metaDescription(`${exact}f`), `${"word ".repeat(31).trim()}…`);
  // A space right after the 159th character: all 159 fit.
  const fits = `${"abcdefgh ".repeat(17)}abcdef`;
  assert.equal(fits.length, 159);
  assert.equal(metaDescription(`${fits} and more words here`), `${fits}…`);
  // Punctuation left at the cut is dropped before the "…".
  assert.equal(metaDescription(`${"word ".repeat(30)}last, ${"x".repeat(20)}`), `${"word ".repeat(30)}last…`);
  // One word longer than the limit is cut inside it.
  assert.equal(metaDescription("y".repeat(300)), `${"y".repeat(159)}…`);
  // Characters, not UTF-16 units: an emoji is never split in half.
  const clipped = metaDescription("\u{1F3E0}".repeat(200));
  assert.equal(Array.from(clipped).length, 160);
  assert.equal(clipped, `${"\u{1F3E0}".repeat(159)}…`);
  // A custom limit.
  assert.equal(metaDescription("one two three four", 10), "one two…");
});
