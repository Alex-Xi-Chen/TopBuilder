// When the app is back on the screen after being away: `onBack` is called each
// time it goes from "background" to "active". iOS also reports "inactive",
// then "active" again, while Control Center, the notification list, a look at
// the app switcher or a system sheet such as Face ID covers the app for a
// moment: the app never left, so that is not a return. (Android and the web
// build report only "background" and "active".) `appState` is React Native's
// AppState; it is passed in so that Node tests can run this. Returns the
// function that stops it.
export function onReturnToForeground(appState, onBack) {
  let last = appState.currentState;
  const subscription = appState.addEventListener("change", (next) => {
    const back = last === "background" && next === "active";
    last = next;
    if (back) onBack();
  });
  return () => subscription.remove();
}
