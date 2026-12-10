// Copied from src/assistant-config.js by mobile-app/scripts/sync-web.mjs. Do not edit here:
// change the web file and run `npm run sync-web`.

// The production domain for the Cloudflare Worker in assistant-worker/.
//
// An empty address switches the language model off: the assistant then answers
// from the guides in the browser only, as it does in the demonstration version.
export const ASSISTANT_SERVICE = "https://assistant.topbuilderhome.com";
