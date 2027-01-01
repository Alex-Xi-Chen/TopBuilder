// The short message that says what has just happened: { text, id }, "" for none.
// `id` goes up with each one, so that the same words again are a new message. It
// stays a few seconds, longer the more there is to read, and is said aloud once.
// One that says what is still being done stays as long as that takes (`work`, a
// promise), or until the next message.
import { createStore } from "./store.js";

// `announce(text)` has VoiceOver or TalkBack say it, as it appears where the
// person may not be looking, or able to look.
export function createMessages({ announce }) {
  const store = createStore({ text: "", id: 0 });
  let timer;
  return {
    store,
    say(text, work) {
      clearTimeout(timer);
      store.set(({ id }) => ({ text, id: id + 1 }));
      announce(text);
      const mine = store.get();
      const end = () => store.set((now) => (now === mine ? { ...now, text: "" } : now));
      if (work) work.then(end, end);
      else timer = setTimeout(end, Math.min(7000, 2200 + text.length * 35));
    },
  };
}
