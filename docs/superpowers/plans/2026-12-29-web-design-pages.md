# Web design pages: plan

> **For agentic workers:** the owner has asked for the work to start, so this plan is carried out in the same session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** one private web page with three tabs (audit, blueprint, drafts), ready for the owner to pick a draft.

**Architecture:** a static `index.html` with a stylesheet, a small script and screenshots, published as an artifact. The hash (`#audit`, `#blueprint`, `#drafts`) chooses the tab. The source stays with the published page (now also in `design/review/`, where a fourth tab, `#test`, came with the prototype).

**Tech Stack:** HTML, CSS, plain JavaScript; Playwright for checks and screenshots.

**Spec:** `docs/superpowers/specs/2026-12-29-web-design-pages-design.md`

## Global Constraints

- No change to the live site, `/demo/`, the rules or the mail script.
- Forms are filled in only on `/demo/`. Every request to another host is blocked during the checks.
- English pages, the site's colours and Archivo. Readable at 360, 720 and 1280 px wide, in light and dark.
- A finding that cannot be reproduced is left out.

## Review Focus

1. A claim that was true when it was first noted but is not true of this version: each one is run again (Task 1).
2. A step in the blueprint that sounds plausible but is written nowhere: drawn as unknown (Task 3).
3. Opening a link that ends in `#blueprint` or `#drafts`: that tab opens, and the browser's Back button returns to the previous one (Task 5).
4. A narrow screen: wide drawings scroll inside their own frame, never the page (Task 5).
5. Example data mistaken for real requests: every drawing that uses it says so (Tasks 2 to 4).

### Task 1: Check the findings

- [x] Run each finding in a browser on `/demo/`, or view-only on a local copy of the public site; log what was seen.
- [x] Confirm the findings that rest on code or rules by reading the lines they cite.
- [x] Take the screenshots the audit uses.

### Task 2: Audit

- [x] Conclusion first, then the path with the problems marked on it, the ten heuristics, and the findings by severity, each with what was seen, the principle, the fix and whether the prototype covers it.
- [x] State who checked, when, on which version, and what was not tested.

### Task 3: Workflow and blueprint

- [x] The homeowner's workflow today, with its decision points and dead ends.
- [x] The blueprint: homeowner, website and email, staff, systems, contractor. Unknown steps marked.

### Task 4: Drafts

- [x] What all drafts share: the check before sending, and the statuses with who changes each.
- [x] Three drafts that differ in where the homeowner learns what is happening, each shown right after sending, while waiting, when a contractor fits and when nobody does.
- [x] One comparison and a recommendation.

### Task 5: Check and publish

- [x] Fact check against the code by readers who did not write the pages; fix what they find, then check the changed parts again.
- [x] Check sizes, themes, keyboard, links and the console.
- [x] Publish privately and give the owner the link and the one decision to make.
