# Two-way reviews: rulings and deferred issues

Record dated 2026-12-18. It keeps the decisions ("rulings") and the deferred minor issues logged while two-way reviews were built and released, so they outlive the git-ignored execution ledger `.superpowers/sdd/2026-12-17-two-way-reviews/progress.md`. All 20 rulings and all 44 deferred minors are listed in ledger order (`Ln` is the ledger line). Each was checked against the code, tests and docs at `71fdc95` (branch `claude/awesome-hawking-n0uh2b`, identical to `main` and live on topbuilderhome.com). File:line references are at `71fdc95`.

Commits referred to: Tasks 1–6 `78efe92`..`6c0c391`; final fix wave `7ac30fd`, `6dff054`, `54a4f49`; doc fix `612cac0`; `3a27f0b` and `77c0a1b`, made by another author outside this workflow and already live; main fix wave `dffe135`, `be3d09a`, `bdd574a`, `fd0de63`; flaky-check fix `71fdc95`.

Status meanings: **RESOLVED**, a commit fixed it (for #31 only, the confirmation it asked for was given); **OPEN**, still true at `71fdc95`; **OBSOLETE**, the code or premise changed so the point no longer applies.

Totals: rulings 19 hold, 1 superseded in part. Deferred minors 14 resolved, 27 open, 3 obsolete.

## Rulings

1. **Review packages (L28).** Reviewers build their own review package with the skill's script from the BASE/HEAD the implementer reports (a Workflow controller cannot run bash between agents). *Cost if wrong:* one script call per review. **Holds:** process rule for the run; nothing later replaced it.
2. **Fix rounds (L29).** Each fix round dispatches a fresh implementer with the brief, report and findings, the skill's fallback since a Workflow cannot resume an agent. *Cost if wrong:* some re-reading per round. **Holds:** both later fix waves ran this way (`final-fix-brief.md`, `main-fix-brief.md`).
3. **Browser checks on port 4173 (L30).** Browser checks run against the dev server on port 4173, restarted by the implementer if down. *Cost if wrong:* none. **Holds:** README (`README.md:106`) and both fix briefs use 4173; release runs on stamped builds and on the live site were extra runs, not a change.
4. **Plan's "63 cases" (L45).** The plan's "63 cases" stays as written; the source had 64 and all 64 are ported. *Cost if wrong:* none. **Holds:** the plan is unchanged since `0302ad1` (plan:63); the suite now has 65 cases (64 ported plus `admin/x`).
5. **Composite index (L46).** Task 3 adds `firestore.indexes.json` (`reviews`: `aboutUid`, `side`, `visibleFrom`), the guide covers deploying it, and the release deploys rules and indexes together. *Cost if wrong:* one extra file. **Holds:** the file is unchanged, the owner published it (ledger L109), and the profile's time query still needs it.
6. **Task 3 scratchpad edits (L86).** Accept Task 3's scratchpad edits: `stub.js` gains `Timestamp`/`writeBatch`, and verify-next's `#profile/ninebark` now expects "not found". *Cost if wrong:* a scratchpad check passes when it should fail. **Holds:** the scratchpad suites stayed green through release (verify-next 227 on `71fdc95b`), and the stub has only been extended since (L112).
7. **Task 4/5 scratchpad edits (L87).** Accept Task 4's tab-list edit and Task 5's wording updates in verify-new and verify-review. *Cost if wrong:* as above. **Holds:** verify-new 88 and verify-review 29 passed on the live site (L127).
8. **C1, no probing of hidden reviews (L91).** The update rule uses `exists()`, so the counterpart must already be stored, and either party may publish a hidden review. The client sends the second review alone, then updates the other only if it is hidden, and a load repairs a half-published pair. *Cost if wrong:* a brief window where the second review is public and the first still hidden. **Holds:** `firestore.rules:191-198` and `src/main.js:3200`. Later work extended it: `77c0a1b` writes the `paired` marker with the publish, and `be3d09a` lets an open tab repair a pair live (`src/main.js:3033-3039`).
9. **I2, no title in reviews (L92).** Drop `title` from review documents. The Privacy Policy states the completion date and account identifier and covers reviews under "How long we keep it". *Cost if wrong:* staff must look up the job to see a review's project title. **Holds:** `reviewFields()` has no title (`firestore.rules:115-117`; a create with one is refused, `test/rules/reviews.rules.test.mjs:205`); policy at `src/content.js:719`, `:724`.
10. **I3, fresh profile (L93).** Reload a ready profile entered again after 60 s. The homeowner's published card says the review appears on the profile "within minutes", and the guide's test run and Task 7 wait 5 minutes and reload. *Cost if wrong:* one extra read per return visit. **Superseded in part.** The 60 s reload remains (`src/main.js:415`), but the wait is gone:
    - `77c0a1b`'s paired listener shows a pair on an open profile at once, and the guide's test step 5 now expects an automatic update (`docs/reviews-admin.zh-CN.md:138`);
    - the card now says the review "is now on the contractor's public profile" (`src/content.js:370`), shown only once it is (`71fdc95`).
11. **M3, request link on a profile (L94).** Keep the plain link to the request form and add one sentence: TopBuilder matches requests, and the visitor can name this contractor. *Cost if wrong:* one line of copy. **Holds:** `src/main.js:2507-2508`, `src/content.js:347`.
12. **Scope of the final fix wave (L95).** M2, M4, M5, M6 and the triage SHOULD items go into one fix wave, and every other deferred minor stays deferred. *Cost if wrong:* a longer deferred list. **Holds:** done in `7ac30fd`..`54a4f49`; the rest is the list below.
13. **Declined-to-judge points (L96).** These stand as they are: the demo screenshots; a guide line for the `completedAt` time zone; the temporary live-test profile; mobile-app sync-web copying public wording (to be mentioned to the owner); staff console access; emoji at the 20-character minimum; unlimited profile reads; far-behind device clocks; writing again after a removal. *Cost if wrong:* the owner may want a policy change later. **Holds:** no later commit changed these points. Notes on where they stand now:
    - The profile list read is still unlimited. Only open-profile polling is now capped.
    - Pairs no longer depend on the device clock (paired listener).
    - `mobile-app/` is unchanged and keeps the old caption (`mobile-app/src/web/content.js:213`).
    - The ledger does not record whether the sync-web point reached the owner.
14. **Residual doc lines (L101).** The guide's time zone line and the README demo section are load-bearing: one doc-only edit, no second code wave. *Cost if wrong:* none. **Holds:** fixed in `612cac0` (`docs/reviews-admin.zh-CN.md:86-88`, `README.md:39`).
15. **Plan stays a record (L102).** The plan's batch/`existsAfter`/`writeBatch` text stays; the spec carries dated notes. *Cost if wrong:* a reader of the plan alone sees the old flow. **Holds:** plan unchanged since `0302ad1` (plan:40, :78); spec notes at spec:58-59, :65, :68.
16. **verify-assistant expectation (L107).** `verify-assistant.cjs:251` now expects "Open for finished projects", the home feature wording Task 5 changed by design. *Cost if wrong:* none. **Holds:** wording at `src/content.js:70`; verify-assistant 49/49 on `71fdc95b` (L126).
17. **Live outside commits (L111).** Treat `3a27f0b` and `77c0a1b` as outside work already live: review them independently and run every suite against the live site rather than revert. *Cost if wrong:* a defect in them stays live until the review lands. **Holds:** the review found 10 Minor issues, fixed in `dffe135`..`bdd574a` plus `71fdc95` and released (L127).
18. **Fix them all, rules untouched (L114).** Fix all of them in one client/test/docs wave, with rules and indexes untouched, then re-review. *Cost if wrong:* one fix wave of effort, and merge risk with other edits. **Holds:** `git diff 77c0a1b 71fdc95 -- firestore.rules firestore.indexes.json` is empty; the re-review found all 8 items addressed.
19. **Open-profile budget (L115).** Count polling every 10 min, at most 2 aggregation reads per tick, stopping after 2 h; a 60 s time-query margin; a deadline passing while drafting keeps the form with a notice and lets the server decide. *Cost if wrong:* a one-sided release can take up to about 11 min to appear on an open profile. **Holds:** `src/main.js:2697-2698`, `src/reviews.js:81`, `src/main.js:2088-2091`, `src/content.js:375`. One known exception is minor 42.
20. **No re-review agent for `71fdc95` (L124).** A 14-line src change, read by the controller, with red-then-green tests and 10 clean runs. *Cost if wrong:* a defect reaches the live check. **Holds:** released with live reviews.check 169/169 (L127); nothing since contradicts it.

## Deferred minors

1. **Task 1 (L37).** The symlink `test/rules/firestore.rules` checks out as a plain text file where symlinks are unsupported. **OPEN:** still a symlink (git mode 120000, used by `test/rules/firebase.json:2`). Dev-only: the emulator's boot rules would be a one-line text file (not tried), but the tests load `../../firestore.rules` themselves (`test/rules/reviews.rules.test.mjs:17`).
2. **Task 1 (L38).** The text rule checks raw size 20–2000 and trimmed size ≥ 20, so the page must send `text.trim()`. **RESOLVED:** trimmed since `822d6ed`; now `reviewDocument` sends `draft.text.trim()` (`src/reviews.js:107`, `7ac30fd`), pinned by `test/rules/reviews.rules.test.mjs:321`.
3. **Task 1 (L39).** The reviews rules tests depend on their order; add a comment saying so. **OPEN:** no such note. For example, `:226` describes state written by earlier tests, and the paired count test expects ids created at `:392`/`:400` (`:440`). Running one test alone can fail misleadingly.
4. **Task 1 (L40).** The ported "write denied" case now hits `contractors/x`, which has rules; add a case for a path no rule matches. **RESOLVED:** `7ac30fd`, `admin/x` case at `test/rules/existing.rules.test.mjs:124`.
5. **Task 1 (L41).** No test pins a second review sent alone. **RESOLVED:** it became the normal path with C1; `7ac30fd` added `test/rules/reviews.rules.test.mjs:242` and the page-document cases `:312`, `:317`.
6. **Task 2 (L48).** `summarize` returns NaN for malformed reviews. **OPEN:** `src/reviews.js:63-72` is unchanged. No effect today, because every caller filters with `wellFormed` first (`src/main.js:2189-2190`; profile rows via `publicReviewRows`, `:2808-2815`).
7. **Task 2 (L49).** No test for `jobStage` with an own review and an invalid `completedAt` (it returns "sent"). **OPEN:** `test/reviews.test.js:47-54` covers valid dates only. No user effect: such jobs are skipped before any stage is computed (`src/main.js:3085`).
8. **Task 3 (L54).** A malformed profile id (`#profile/a%2Fb`, `__x__`) makes the SDK throw `invalid-argument`, shown as "could not be loaded. Check your connection" instead of "not found". **OPEN:** the catch still maps only `permission-denied` to missing (`src/main.js:2735-2741`), and no id check precedes `getDoc`. A mangled link shows a misleading connection message.
9. **Task 3 (L55).** An unknown service key renders an empty span, and `serviceLabel` indexes `copy.services` unchecked, so `constructor` prints function source. **OPEN:** `src/main.js:749` and `:2527` are unchanged, and `serviceLabel` is `copy.services[key] || ""` (`:161`). A job whose `service` staff mistyped shows a blank gap, or a JavaScript function's text, on public review cards.
10. **Task 3 (L56).** The profile has no heading above the review list and no "out of 5" after the big rating. **RESOLVED:** `6dff054`, sr-only "out of 5" (`src/main.js:2499`) and an `h2` "Reviews" (`:2524`); check `test/browser/reviews.check.cjs:282`.
11. **Task 3 (L57).** The live profile duplicates the demo's "How reviews work" block. **OPEN:** still duplicated (`src/main.js:2446-2450`, `:2516-2520`); refactor only.
12. **Task 3 (L58).** The profile hard-codes `href="#match"` instead of using `hrefFor()`. **OPEN:** `src/main.js:2507`; same output as `hrefFor("match")`, no effect.
13. **Task 3 (L59).** The profile's meta description is the whole intro, and an empty `name` gives an empty `h1`. **OPEN:** the guide part is done (`docs/reviews-admin.zh-CN.md:60`, `54a4f49`). The route still uses the whole intro (`src/main.js:321`), and the page does not guard an empty name.
14. **Task 3 (L60).** The stub's `onAuthStateChanged` unsubscribe splices `indexOf(callback)`, so a second call removes the last listener. **OPEN:** `test/browser/firebase-stub.js:184`. Test-only: nothing unsubscribes twice today.
15. **Task 3 (L61).** The stub's `writeBatch().commit` logs a batch as accepted before applying it. **OBSOLETE:** the page sends no batches since C1, and `7ac30fd` removed `writeBatch` from the stub (`test/browser/firebase-stub.js:38`) and from `src/firebase.js`.
16. **Task 3 (L62).** The profile's `fromCache` branch and a stale load arriving after a move to another profile are untested. **OPEN:** the stub always answers `fromCache: false` (`test/browser/firebase-stub.js:241`, `:326`), and no check delays a load and navigates away. The guards at `src/main.js:2792` and `:2745` are unpinned, so a regression would pass the checks.
17. **Task 3 (L63).** `settle()` swallows its 5 s timeout, and each step adds a fixed 150 ms sleep. **OPEN:** `test/browser/reviews.check.cjs:145`, `:147-151`. This makes failures harder to read but does not hide them.
18. **Task 3 (L64).** Playwright is not declared and there is no npm script, so the checks cannot run from a fresh clone. **RESOLVED:** `54a4f49` added `check:browser` (`package.json:11`) and the README requirement note (`README.md:103-106`).
19. **Task 3 (L65).** `task-3-report.md` summarises the GREEN run instead of pasting it. **OBSOLETE:** it is a git-ignored note about a 32-check run. The same file, now 169 checks, has since been run in full on `71fdc95` and on the live site (L126-127).
20. **Task 4 (L67).** `second = state !== 'none'` batches an update of an already-visible review, so both attempts fail after staff remove one side of a pair. **RESOLVED:** this was re-graded I4. `7ac30fd` updates the other review only when it is hidden (`src/main.js:3200`); check `test/browser/reviews.check.cjs:806`.
21. **Task 4 (L68).** A numeric `completedAt` shows "Write your review", then throws on send. **RESOLVED:** `7ac30fd` skips such jobs with a warning (`src/main.js:3085`); check `test/browser/reviews.check.cjs:1148`.
22. **Task 4 (L69).** Text over 2,000 characters after trimming gets the "at least a sentence or two" message. **OPEN:** still the only text message (`src/main.js:2219`). Unreachable through the form, whose textarea has `maxlength="2000"` (`:2121`).
23. **Task 4 (L70).** The Reviews tab never reloads after a successful load. **RESOLVED:** `7ac30fd` added `reloadLiveReviews` (`src/main.js:2317`, called at `:406` and `:3641`), and `3a27f0b` added live per-job watchers (`:2973`); check `test/browser/reviews.check.cjs:1065`.
24. **Task 4 (L71).** `theyWroteHidden` repeats `waitingTheirs` word for word. **OPEN:** `src/content.js:365` and `:318`; duplication only.
25. **Task 4 (L72).** `LiveReviewForm` duplicates the demo `ReviewForm`, and the first-error focus selector is copied. **OPEN:** `src/main.js:1915-1938` and `:2104-2131`, with selectors at `:2038` and `:2224`; refactor only.
26. **Task 4 (L73).** `wellFormed` and `reviewDeadline` are each evaluated twice per item. **OPEN:** half fixed. The job filter computes once (`src/main.js:3085`, `7ac30fd`), but `publicReviewRows` still calls `wellFormed` twice (`:2812-2813`). The cost is negligible.
27. **Task 4 (L74).** No check covers a contractor writing second, or the slow-send path. **RESOLVED:** slow-connection checks from `6d2b935` (`test/browser/reviews.check.cjs:699-749`) and contractor-second checks from `7ac30fd` (`:1118-1129`).
28. **Task 4 (L75).** The checks' `say()` hard-codes `Intl.DateTimeFormat('en-CA', …)`. **OPEN:** `test/browser/reviews.check.cjs:187`, matching `src/main.js:154` today. A change to the site's date format would break checks with confusing diffs.
29. **Task 4 (L76).** A late success resets `state.live`, dropping a draft open for another job. **OPEN:** `watchLateReview` still sets `state.live = newLive()` (`src/main.js:2297`). Rare, but the text typed for the other job is lost.
30. **Task 4 (L77).** After the final refusal, "published" is inferred from `visibleFrom <= createdAt`, so a first review the other side has since published reports "sent". **OPEN:** `src/main.js:3196-3198`. The other side now publishes with an update instead of a batch, with the same result. Toast wording only.
31. **Task 5 (L79).** The new Privacy Policy and Terms also show on `/demo/`; confirm this is intended. **RESOLVED** by decision, with no code change: the final review's triage confirmed it ("the text is true there too"), and `demoCopy` (`src/content.js:772` on) still has no `legal` override.
32. **Task 5 (L80).** `how.statusText.demo` is unused and could be removed. **OBSOLETE:** the premise is wrong. The "Compare" step's `["Contractor profiles", "demo"]` (`src/content.js:175`, the same at `57ff10d`) renders it on the public How it works page (`src/main.js:1458`), so removing it would blank that line.
33. **Task 5 (L81).** The Help check asserts the new answers are present, not that the old wording is gone. **OPEN:** `test/browser/reviews.check.cjs:1302`; optional tightening.
34. **Task 6 (L83).** The guide must say `services` is a non-empty array, or the profile breaks. **RESOLVED:** the page never broke (`Array.isArray` fallback since `7672ba8`, `src/main.js:2724`), and `54a4f49` added the guide line (`docs/reviews-admin.zh-CN.md:61`).
35. **Task 6 (L84).** The guide must say that deleting one side of a published pair leaves the other public. **RESOLVED:** `54a4f49`, `docs/reviews-admin.zh-CN.md:117`.
36. **Task 6 (L85).** The guide's "must match exactly" for `contractors` fields is only advice, since the rules do not validate them. **OPEN:** the wording is unchanged (`docs/reviews-admin.zh-CN.md:45`). The notes at `:59-62` (`54a4f49`) now say what happens with wrong values; no effect.
37. **Final fix wave (L103).** The stub does not check a create's score ranges, text length, window or copied fields. **OPEN:** partly fixed. `be3d09a` enforces the window (`test/browser/firebase-stub.js:340-342`), but scores, text length, `createdAt` and copied job fields are still unchecked (`:336-350`). The rules tests cover them with page-built documents (`test/rules/reviews.rules.test.mjs:309-321`).
38. **Final fix wave (L104).** Re-entering `#account` during an in-flight repair can show "waiting" until the next visit. **RESOLVED:** `3a27f0b`'s per-job watcher re-reads a pair whose other side is still hidden after 30 s while the tab is open (`src/main.js:2991-2995`), so the card corrects itself.
39. **Final fix wave (L105).** The global `.review-text` rule also lets demo reviews typed with newlines show paragraphs and long links wrap. **OPEN:** `src/styles.css:2474-2481` (`6dff054`). Demo data renders identically; only text typed in the demo form looks different.
40. **Main fix wave (L118).** The live repair can race the counterpart's publish, and the refused side keeps a card without the "on the profile" line until reload. **RESOLVED:** in `71fdc95` a refused repair re-reads the pair (`src/main.js:3037-3039`), and the line follows `onPublicProfile` (`src/reviews.js:129-133`, `src/main.js:2157`); check mode "published first" (`test/browser/reviews.check.cjs:951-959`).
41. **Main fix wave (L119).** `clockOffset` is set once per page, so a later device-clock correction delays deadline releases until reload. **OPEN:** set only on a refused time query and never reset (`src/main.js:2701`, `:2786`, `:2948`). A one-sided release on an open profile can appear late by the old offset, never early.
42. **Main fix wave (L120).** A refused first count after a clock jump costs 3 aggregation requests once. **OPEN:** `reviewsChanged` (`src/main.js:2937-2958`) sends the refused count, the retry and the range count, once per correction. This costs reads only.
43. **Main fix wave (L121).** `axe-reviews` does not scan the new late notice. **OPEN:** the script lives in the session scratchpad (`release/axe-reviews.cjs`), not the repo, and has no late-notice state. The notice reuses `.notice`, which is scanned elsewhere.
44. **Main fix wave (L125).** `hiddenSides` uses the device clock to decide whether to publish one's own review, so a slow clock can send one refused update. **OPEN:** `src/main.js:3121`. Only a console warning; nothing wrong is shown.

## Open items worth doing next

Ordered by user impact, highest first.

1. #29: a late-arriving send drops a review draft typed for another job (lost text).
2. #9: a mistyped job `service` shows a blank gap or function text on public review cards; check `review.service` against `serviceKeys`.
3. #8: a mangled profile link says "check your connection" instead of "not found".
4. #41: after a device clock is corrected, an open profile releases one-sided reviews late until reload.
5. #13: the profile's meta description is the whole intro; an empty `name` still gives a blank title.
6. #30: a rare path toasts "sent" for a review that is already published.
7. #16: the profile's offline (`fromCache`) and stale-load guards have no checks.
8. #37: the stub accepts out-of-range scores, bad text length and wrong copied fields (rules tests cover them).
9. #42: a refused count costs 3 aggregation requests once per clock correction.
10. #44: a slow device clock can send one refused publish update (console warning only).
11. #22: the over-2,000-characters message is wrong, but unreachable through the form.
12. #39: demo reviews typed with newlines now show paragraphs (demo-only).
13. #6: `summarize` would return NaN for malformed input; callers filter today.
14. #7: no unit test for `jobStage` with an own review and an invalid date.
15. #36: the guide's "must match exactly" overstates what the rules enforce.
16. #43: the axe scan does not cover the late notice.
17. #17: `settle()` hides its own timeout.
18. #33: the Help check does not assert that the old wording is gone.
19. #28: `say()` duplicates the site's date format.
20. #14: the stub's unsubscribe is not idempotent.
21. #3: the rules tests need a note that they run in order.
22. #1: the rules-test symlink fails without symlink support.
23. #24: duplicate string `theyWroteHidden`/`waitingTheirs`.
24. #25: duplicated review form markup and focus selector.
25. #11: duplicated "How reviews work" block.
26. #26: `wellFormed` evaluated twice in `publicReviewRows`.
27. #12: hard-coded `#match` instead of `hrefFor("match")`.
