# TopBuilder assistant service

A Cloudflare Worker that answers renovation questions from the site's own guides, using a model on Workers AI. The website's assistant panel calls it; the scripted replies in `src/assistant.js` remain the fallback whenever the service cannot answer.

It runs on Cloudflare's free plan. There is no API key in the code: the Worker reaches the model through its `AI` binding.

## What it does

1. The page sends the conversation (`POST /chat`).
2. The Worker finds the passages of the guides and help answers that bear on the question (`src/retrieval.js` at the repository root, shared with the page).
3. It tells the model to answer only from those passages (`src/prompt.js`) and passes the reply back as it is written.

A second route, `POST /draft`, turns a conversation into the fields of a "Get matched" request. Only values the form itself accepts are returned; the visitor still checks and sends the request.

| Route | Body | Answer |
| --- | --- | --- |
| `POST /chat` | `{ messages: [{ role, content }], service? }` | `text/event-stream`, the model's own stream. The header `x-assistant-sources` lists the guides the answer was given to read. |
| `POST /draft` | `{ messages: [{ role, content }] }` | `{ service, postal, timeline, budget, description }` |
| `GET /health` | | `{ ok, guides, models }` |

Errors are JSON, `{ "error": code }`:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `bad_request` | The body is not a conversation the service accepts |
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

## Settings

In `wrangler.jsonc`:

| Setting | What it is |
| --- | --- |
| `vars.ALLOWED_ORIGINS` | The pages allowed to call the service, separated by commas |
| `vars.MODELS` | The models to try, in order |
| `ratelimits` | The short-term limit per visitor: 8 messages a minute |

Cloudflare retires models from time to time. When the first model in `MODELS` is gone or busy, the next one is used, so the list should always hold more than one. Current models and their prices are at <https://developers.cloudflare.com/workers-ai/platform/pricing/>. Models of the older generation (Granite, Llama, Mistral) take different parameters; `modelInputs` in `src/index.js` decides by name.

## The free allowance

Workers AI gives 10,000 Neurons a day at no charge. A question with its excerpts is roughly 1,200 input tokens and 250 output tokens, which on Gemma 4 comes to about 18 Neurons, so a day covers around 500 answers. Without a payment method on the Cloudflare account there is nothing to be charged for: when the allowance is used up, the service answers `quota` until midnight UTC and the page falls back to its scripted replies.

## Deploying

`.github/workflows/assistant.yml` tests and deploys the service when anything it is built from changes. It needs two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; `docs/ai-assistant-setup.zh-CN.md` explains how the site owner gets them.

After a deploy the workflow asks the service one real question and prints the answer in its log.

## Tests

```bash
node --test assistant-worker/test/*.test.js
```

The model is replaced by a stand-in, because Workers AI cannot be run outside Cloudflare. Everything else is the real code. To check that the configuration is valid without deploying:

```bash
cd assistant-worker
npm install
npx wrangler deploy --dry-run
```
