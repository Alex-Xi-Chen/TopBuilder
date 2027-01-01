// Who is taken along as a conversation grows. Who is at its end stays there: as an answer
// grows, a message is added, or the keyboard takes a part of the page. Who reads further up
// is left alone.
//
// A finger decides that as it lets the page go, by where the page will come to rest, and that
// holds until it has: on its way there the page passes places that say nothing of where
// somebody wants to read. What moves the page up without a finger, as VoiceOver does, leaves
// the end at once: an answer that grows meanwhile would take it back.
//
// It knows neither React nor the phone, so that Node tests can run it.

// How near to the end somebody counts as being there, in points: a finger that only touches
// the page may move it a little.
const NEAR = 40;

// `toEnd(animated)` moves the page to its end. What the functions below take is what a
// ScrollView says of itself: its own events, or a width and a height.
export function createFollowing({ atEnd, toEnd }) {
  let y = 0; // where the page is
  let height = 0; // how high it is
  let width = 0;
  let content = 0; // how high is all that it holds
  let under = null; // while a finger holds the page: how high all that was as it took hold
  let missed = false; // it has grown since then
  let runsOn = 0; // which way the page moves by itself since a finger has let it go: down 1, up -1

  // Where all of it is in sight, or nearly, one is at its end.
  const fits = () => {
    if (content && content <= height + NEAR) atEnd = true;
  };

  return {
    // onScroll. (In the web build a page that is hidden is nothing high, and so is what it holds.)
    moved({ contentOffset, contentSize, layoutMeasurement }) {
      if (!layoutMeasurement.height) return;
      const way = Math.sign(contentOffset.y - y);
      y = contentOffset.y;
      // (Where a way has ended an iPhone tells once more, from the same place.)
      if (!way || under !== null || way === runsOn) return;
      // A page that turns does not run on any more: it comes back from beyond its end, or
      // something else moves it, as a tap on the status bar does.
      runsOn = 0;
      const left = contentSize.height - layoutMeasurement.height - y;
      atEnd = way < 0 ? left <= 1 : atEnd || left <= NEAR;
    },
    // onScrollBeginDrag, also of a touch that stops the page
    held({ contentSize }) {
      under = contentSize.height;
    },
    // onScrollEndDrag. An iPhone says there where the page will come to rest.
    letGo({ contentOffset, targetContentOffset: target = contentOffset, contentSize, layoutMeasurement }) {
      // For who was at the end, what has come under the finger is no way that it has made.
      const end = (atEnd ? under : contentSize.height) - layoutMeasurement.height;
      atEnd = end - target.y <= NEAR;
      y = contentOffset.y;
      runsOn = Math.sign(target.y - y);
      if (missed && atEnd) toEnd(true);
      under = null;
      missed = false;
    },
    // onMomentumScrollEnd. Where the page has got higher on its way, as the keyboard closes under
    // a finger that draws it, it may rest at its end after all.
    rested({ contentOffset, contentSize, layoutMeasurement }) {
      if (runsOn && contentSize.height - layoutMeasurement.height - contentOffset.y <= NEAR) atEnd = true;
      runsOn = 0;
    },
    // Goes to the end, from anywhere.
    go() {
      atEnd = true;
      toEnd(true);
    },
    // Is at the end at once, for who was there, and says whether that is so. Never away from
    // under a finger.
    stay() {
      if (!atEnd || under !== null) return false;
      toEnd(false);
      return true;
    },
    // onLayout. Gives whether the page, which gets higher or lower, has to stay at its end
    // meanwhile.
    laidOut(high) {
      const stays = atEnd && under === null && Boolean(height) && height !== high;
      height = high;
      fits();
      return stays;
    },
    // onContentSizeChange. At once where nobody sees the page (`seen`), where it is drawn for
    // the first time, or where its width has changed.
    grew(wide, high, seen) {
      if (under !== null) missed = true;
      else if (atEnd) toEnd(seen && width === wide);
      width = wide;
      content = high;
      fits();
    },
  };
}
