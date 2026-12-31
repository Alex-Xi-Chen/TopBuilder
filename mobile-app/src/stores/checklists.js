// The ticks in the checklists and the list being worked on, as the phone keeps
// them: { ready, saved, checks }.
//
// `ready` once they have been read. `saved` is the list chosen, "" for none, and
// `checks` a set of the ticked items' ids (checkId in format.js).
import { checkId } from "../format.js";
import { checklists } from "../web/checklists.js";
import { serviceKeys } from "../web/data.js";
import { createStore } from "./store.js";

// The web app's localStorage keys, and 1.2.0's: what they hold keeps its shape.
export const CHECKS_KEY = "topbuilder:checks";
export const LIST_KEY = "topbuilder:checklist";

// The items of one list in their order, as [id, text, stage].
const itemsOf = (service) => checklists[service].stages.flatMap((items, stage) => items.map((text, index) => [checkId(service, stage, index), text, stage]));

// How many items of a list are ticked, or of one of its stages, by its number from 0 on.
export function progress(checks, service, stage) {
  const items = itemsOf(service).filter((item) => stage === undefined || item[2] === stage);
  return { done: items.filter(([id]) => checks.has(id)).length, total: items.length };
}

// The first item that is not ticked, or null.
export const nextItem = (checks, service) => itemsOf(service).find(([id]) => !checks.has(id))?.[1] ?? null;

const isOf = (service) => (id) => id.startsWith(`${service}-`);

// The list last ticked in. Before one was chosen it is the one with the most
// ticks, and "" without any.
export function listInUse({ saved, checks }) {
  if (saved) return saved;
  const ticked = serviceKeys.map((service) => [...checks].filter(isOf(service)).length);
  const most = Math.max(...ticked);
  return most ? serviceKeys[ticked.indexOf(most)] : "";
}

// `read(key, fallback)` and `write(key, value)` are those of storage.js.
export function createChecklists({ read, write }) {
  const store = createStore({ ready: false, saved: "", checks: new Set() });
  // What is ticked before the saved ticks have been read shows at once, but may
  // not be written over them: it waits here, and is done again on top of them.
  const early = [];
  let loading = null;

  function keep(checks, list) {
    write(CHECKS_KEY, [...checks]);
    if (list) write(LIST_KEY, list);
  }

  // `step` makes the next set of ticks out of the last one. `list` is the list
  // that is in use from now on, if this chooses one.
  function change(step, list = "") {
    store.set((now) => ({ ...now, saved: list || now.saved, checks: step(now.checks) }));
    const { ready, checks } = store.get();
    if (ready) keep(checks, list);
    else early.push(step);
  }

  return {
    store,
    // Reads what the phone keeps, once however often it is called.
    load() {
      loading ||= Promise.all([read(CHECKS_KEY, []), read(LIST_KEY, "")]).then(([ids, list]) => {
        const kept = new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []);
        store.set((now) => ({
          ready: true,
          saved: now.saved || (serviceKeys.includes(list) ? list : ""),
          checks: early.reduce((checks, step) => step(checks), kept),
        }));
        if (early.length) keep(store.get().checks, store.get().saved);
      });
      return loading;
    },
    // Ticks an item, or takes its tick away. Either chooses its list.
    toggle(service, id) {
      const off = store.get().checks.has(id);
      change((checks) => new Set(off ? [...checks].filter((other) => other !== id) : [...checks, id]), service);
    },
    // Takes all ticks of one list away.
    clear: (service) => change((checks) => new Set([...checks].filter((id) => !isOf(service)(id)))),
  };
}
