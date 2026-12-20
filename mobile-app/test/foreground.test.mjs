// When the app counts as back in the foreground (src/foreground.js), which is
// when the reviews are loaded again: on a return from the background, not when
// iOS covers the app for a moment. Runs with the other app tests:
// npm run test:app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { onReturnToForeground } from "../src/foreground.js";

// React Native's AppState, as far as onReturnToForeground uses it: the state
// now, and "change" events, sent here by `go` in the order given.
function fakeAppState(currentState) {
  const listeners = new Set();
  return {
    currentState,
    addEventListener(type, listener) {
      assert.equal(type, "change");
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    go(...states) {
      for (const state of states) {
        this.currentState = state;
        for (const listener of [...listeners]) listener(state);
      }
    },
  };
}

function counting(appState) {
  const counter = { returns: 0 };
  counter.stop = onReturnToForeground(appState, () => {
    counter.returns += 1;
  });
  return counter;
}

test("iOS covering the app for a moment is not a return to the foreground", () => {
  const appState = fakeAppState("active");
  const counter = counting(appState);
  // Control Center, the notification list, a look at the app switcher, a
  // system sheet such as Face ID: iOS reports "inactive", then "active".
  appState.go("inactive", "active");
  appState.go("inactive", "active");
  assert.equal(counter.returns, 0);
});

test("a return from the background counts once, on iOS, Android and the web build", () => {
  const appState = fakeAppState("active");
  const counter = counting(appState);
  // iOS: "inactive" on the way out, "background", then "active" again.
  appState.go("inactive", "background", "active");
  assert.equal(counter.returns, 1);
  // Android and the web build report only "background" and "active".
  appState.go("background", "active");
  assert.equal(counter.returns, 2);
  appState.go("active");
  assert.equal(counter.returns, 2);
});

test("the first state counts as where the app was", () => {
  // Opened from the background: a return.
  const away = fakeAppState("background");
  const fromAway = counting(away);
  away.go("active");
  assert.equal(fromAway.returns, 1);
  // Starting up, before iOS has said anything: not a return.
  const starting = fakeAppState("unknown");
  const fromStart = counting(starting);
  starting.go("active");
  assert.equal(fromStart.returns, 0);
});

test("nothing is called once stopped", () => {
  const appState = fakeAppState("active");
  const counter = counting(appState);
  counter.stop();
  appState.go("background", "active");
  assert.equal(counter.returns, 0);
});
