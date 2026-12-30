// The short message that says what has just happened: { text, id }, "" for none.
// `id` goes up with each one, so that the same words again are a new message. It
// stays a few seconds, longer the more there is to read, and is said aloud once.
import { createStore } from "./store.js";

// `announce(text)` has VoiceOver or TalkBack say it, as it appears where the
// person may not be looking, or able to look.
export function createMessages({ announce }) {
  const store = createStore({ text: "", id: 0 });
  let timer;
  return {
    store,
    say(text) {
      clearTimeout(timer);
      store.set(({ id }) => ({ text, id: id + 1 }));
      announce(text);
      timer = setTimeout(() => store.set((now) => ({ ...now, text: "" })), Math.min(7000, 2200 + text.length * 35));
    },
  };
}
