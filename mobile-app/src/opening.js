// How long the logo stays as the app opens: until what Home shows is known, so that
// Home does not build itself anew under the finger. No React in here, for the tests.

// After the fonts are there, in milliseconds. Whatever has not come by then comes to
// the open app, and Home says that it is loading.
export const LONGEST = 1000;

/**
 * fonts, ticks: whether they are there; account: whether it is known who is signed in,
 * and uid, who that is, or null; requests and reviews: the status of theirs
 * (stores/requests.js, reviews-store.js), which decide what stands at the top of Home:
 * "idle" until they have begun to load; waited: how long, since the fonts are there.
 */
export function canOpen({ fonts, ticks, account, uid, requests, reviews, waited }) {
  if (!fonts) return false;
  if (waited >= LONGEST) return true;
  const onItsWay = (status) => ["idle", "loading"].includes(status);
  return ticks && account && (uid === null || ![requests, reviews].some(onItsWay));
}
