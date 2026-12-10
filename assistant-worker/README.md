# TopBuilder assistant service

A Cloudflare Worker that answers renovation questions from the site's own guides, using a model on Workers AI. The assistant panel on the public site calls it (`src/assistant.js`; the address is in `src/assistant-config.js`). Whenever the service cannot answer, the panel replies from the guides in the browser.

It runs on Cloudflare's free plan. There is no API key in the code: the Worker reaches the model through its `AI` binding.

## What it does

1. The page sends the conversation (`POST /chat`).
2. The Worker finds the passages of the guides and help answers that bear on the question (`src/retrieval.js` at the repository root, shared with the page) and picks what the model is to read:
   - Four passages, without any that match less than half as well as the best. The two best matches for the visitor's own words always keep their places. The other two go to the best of a wider search, which also follows the visitor's wording to the guides' ("fogs up" to moisture, "move out" to living at home, "before I sign" to the contract; `pointsTo` in `src/retrieval.js`): the model can tell what applies, so it may be shown a guide that is worded differently from the question. Such a word counts for less than the visitor's own, and a passage is never quoted by the page, or linked under an answer, on the strength of one. The wider search also counts the words found only in a guide's summary or takeaways ("restaurant", "handover"), which the page's own search leaves out.
   - The rest of one guide, up to six passages in all. A search finds the right guide more often than the right section of it, so the guide whose passages match best is read whole.
   - Each guide's summary, before its first section: a section seldom says what its guide is about, and a summary sometimes holds the answer.
   - A follow-up that leans on the question before it ("and how long would that take?") is searched together with that question; a new question is searched on its own.
3. It tells the model to answer only from those passages and from a few lines that are always true of TopBuilder (`src/prompt.js`), and passes the reply back as it is written.

A second route, `POST /draft`, turns a conversation into the fields of a "Get matched" request. Only values the form itself accepts are returned; the visitor still checks and sends the request.

| Route | Body | Answer |
| --- | --- | --- |
| `POST /chat` | `{ messages: [{ role, content }], service? }` | `text/event-stream`, the model's own stream. The header `x-assistant-sources` lists the guides, two at most, with a passage that answers the question; the page links to them. |
| `POST /draft` | `{ messages: [{ role, content }] }` | `{ service, postal, timeline, budget, description }` |
| `GET /health` | | `{ ok, guides, models }` |

Errors are JSON, `{ "error": code }`:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `bad_request` | The body is not a conversation the service accepts: at most 12 turns of at most 800 characters, 6,000 in all, starting with the visitor, taking turns, and ending with the visitor |
| 403 | `forbidden` | The call did not come from a page on the allowed list |
| 413 | `too_large` | The body is over 16,000 characters |
| 422 | `no_draft` | The model's answer could not be read as a request |
| 429 | `rate_limited` | More than 8 messages in a minute from one visitor |
| 429 | `quota` | The day's free model allowance is used up; it resets at 00:00 UTC |
| 503 | `unavailable` | No model could answer |

## Privacy

- Nothing is stored. The Worker has no database.
- The text of a conversation is never written to the logs. A failed model call logs the model's name and the error only.
- Cloudflare states that Workers AI does not keep prompts or replies after answering and does not train models on them: <https://developers.cloudflare.com/workers-ai/platform/data-usage/>.
- Do not put AI Gateway in front of the service without turning its logging off. It records prompts by default.
- The page does not send everything typed into the panel: the answers to the questions of a request (postal code, budget and so on) stay in the browser. See `conversationFor()` in `src/assistant.js`.

## Limits

- A visitor may send 8 messages a minute (`ratelimits` in `wrangler.jsonc`), counted per address. There is no daily limit per visitor: the Origin check stops other websites from using the service in a browser, but a script can call it directly (the app's header name is in the app and is no secret) and use up the day's free allowance. Nothing is charged when that happens, and the page falls back to its own replies until midnight UTC. A daily budget per address would need a counter store (a Durable Object or KV) and is not built.
- A body is read up to 16,000 characters and no further, whatever length it claims.

## Settings

In `wrangler.jsonc`:

| Setting | What it is |
| --- | --- |
| `vars.ALLOWED_ORIGINS` | The pages allowed to call the service, separated by commas |
| `vars.APP_CLIENTS` | The app names allowed to call without an Origin, in the `x-topbuilder-app` header, separated by commas. `none` turns app calls off |
| `vars.MODELS` | The models to try, in order |
| `ratelimits` | The short-term limit per visitor: 8 messages a minute |

Cloudflare retires models from time to time. When the first model in `MODELS` is gone or busy, the next one is used, so the list should always hold more than one. The same happens when a model is slow to begin an answer: the first is given 6 seconds and the second 5 (`MODEL_PATIENCE`, in milliseconds, changes that), and the last is waited for. Gemma mostly begins within two seconds but now and then takes ten or more, and the page gives up after fifteen. Current models and their prices are at <https://developers.cloudflare.com/workers-ai/platform/pricing/>. Models of the older generation (Granite, Llama, Mistral) take different parameters; `modelInputs` in `src/index.js` decides by name.

## The free allowance

Workers AI gives 10,000 Neurons a day at no charge. An answer takes 1,100 to 1,900 input tokens, depending on how much of the guides goes with the question, and 20 to 160 output tokens. On Gemma 4 that is 6 to 17 Neurons, about 13 on average: about 1,000 of the input tokens are the instructions, which do not change and are billed at half price once Cloudflare has cached them. A day therefore covers some 750 answers, and at least 580. Questions the page answers itself use none. Without a payment method on the Cloudflare account there is nothing to be charged for: when the allowance is used up, the service answers `quota` until midnight UTC and the page falls back to its scripted replies.

## Deploying

`.github/workflows/assistant.yml` tests and deploys the service when anything it is built from changes on `main`. It needs two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; `docs/ai-assistant-setup.zh-CN.md` explains how the site owner gets them.

The production Worker belongs to the Cloudflare account that hosts `topbuilderhome.com`. Attach `assistant.topbuilderhome.com` under the Worker's **Domains and routes** in the dashboard. Wrangler keeps the production and preview `workers.dev` URLs off. After each deploy the workflow checks the custom domain and asks the service a real question.

## Tests

```bash
node --test assistant-worker/test/*.test.js
```

The model is replaced by a stand-in, because Workers AI cannot be run outside Cloudflare. Everything else is the real code. `test/recall.test.js` holds some ninety questions worded as a visitor would word them, each with the guide that answers it, and checks that the guide is among the passages the model is given; for some it checks that the very section is. When a question on the site is answered with "the guides do not cover that" although a guide does, add it there and teach `src/retrieval.js` the wording: as a spelling when it is the same thing by another name (a coffee shop is a cafe), in `pointsTo` when it only leads there. The same file pins the cases where a pointer once went wrong: a phrase used in another sense ("can radon build up") and a pointer that pushed out the passage that answered. To check that the configuration is valid without deploying:

```bash
cd assistant-worker
npm install
npx wrangler deploy --dry-run
```
