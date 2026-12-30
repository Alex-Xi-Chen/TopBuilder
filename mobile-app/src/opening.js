// How long the logo stays as the app opens: until what Home shows is known, so that
// Home does not build itself anew under the finger. No React in here, for the tests.

// After the fonts are there, in milliseconds. Whatever has not come by then comes to
// the open app, and Home says that it is loading.
export const LONGEST = 1000;

/**
 * fonts, ticks: whether they are there; account: whether it is known who is signed in,
 * and uid, who that is, or null; reviews: the status of their reviews (reviews-store.js),
 * "idle" until it has begun to load them; waited: how long, since the fonts are there.
 */
export function canOpen({ fonts, ticks, account, uid, reviews, waited }) {
  if (!fonts) return false;
  if (waited >= LONGEST) return true;
  return ticks && account && (uid === null || !["idle", "loading"].includes(reviews));
}
