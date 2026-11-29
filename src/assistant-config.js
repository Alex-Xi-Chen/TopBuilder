// Where the assistant service lives. The service is the Cloudflare Worker in
// assistant-worker/; its address is printed when it is deployed.
//
// An empty address switches the language model off: the assistant then answers
// from the guides in the browser only, as it does in the demonstration version.
export const ASSISTANT_SERVICE = "https://topbuilder-assistant.xichenharbin.workers.dev";
