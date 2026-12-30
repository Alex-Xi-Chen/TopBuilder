// TopBuilder for iOS and Android. It follows the public website
// (topbuilderhome.com): renovation guides, project checklists, a request to be
// matched with a contractor, a help centre, an account that lists the
// requests sent and the two-way reviews of finished jobs, and contractors'
// public profiles. The text, guides, checklists, drawings and the reviews'
// rules come from the web app (see scripts/sync-web.mjs).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Image, Platform, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { AppContext, BegunRequest } from "./src/app-context";
import { onReturnToForeground } from "./src/foreground";
import { plain } from "./src/format";
import { canOpen, LONGEST } from "./src/opening";
import { writeJson } from "./src/storage";
import { account, checklists, messages, requests } from "./src/stores";
import { LIST_KEY, listInUse, progress } from "./src/stores/checklists";
import { useStore } from "./src/stores/use-store";
import { colors, fontFiles } from "./src/theme";
import { Button, iconFont, P, QuestionHost } from "./src/ui";
import { ReviewsProvider, useReviewDrafts, useReviews } from "./src/reviews-store";
import { Navigator } from "./src/nav/navigator";
import { onRequest, open } from "./src/nav/open";
import { newMatch } from "./src/screens/match";

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={[styles.safe, styles.center]}>
          <Image source={require("./assets/logo.png")} style={styles.logo} />
          <P style={{ textAlign: "center" }}>The app had trouble loading. Try again, or reopen it.</P>
          <Button onPress={() => this.setState({ error: null })}>Try again</Button>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

// Chooses a list on today's Checklists, where that is a press of its own. (On the
// rebuilt one only a tick chooses, see stores/checklists.js.)
function setCurrentList(service) {
  checklists.store.set((now) => ({ ...now, saved: service }));
  writeJson(LIST_KEY, service);
}

function TopBuilderApp() {
  const { ready: authReady, user, uid, version: userVersion, profile } = useStore(account.store);
  const ticks = useStore(checklists.store);
  const reviews = useReviews();
  const reviewDrafts = useReviewDrafts();
  const [match, setMatch] = useState(newMatch);
  // The fields of the Contact form (see ContactScreen), the contractor
  // application (ProsScreen) and the log-in and register forms (AuthScreen:
  // all but the passwords, which stay with their screen), as typed, held here
  // so that Back or Close does not lose them. The request form (`match`) is
  // held here too.
  const [contactDraft, setContactDraft] = useState({});
  const [prosDraft, setProsDraft] = useState({});
  const [authDraft, setAuthDraft] = useState({});

  // The forms held here start again empty when the account signed in signs
  // out (or is deleted), or another signs in after it: what one person typed
  // is not shown to the next. That takes in the request form, with the name
  // and email the account filled in and a request sent (its done screen shows
  // the email). The tabs start again at their first screens, so that nothing a
  // page holds itself (a password, a search, a text not sent) stays either, in
  // front or under another. Signing in from signed out keeps it all, as the
  // same person usually does both.
  const draftsOf = useRef(null);
  useEffect(() => {
    if (draftsOf.current && draftsOf.current !== uid) {
      setContactDraft({});
      setProsDraft({});
      setAuthDraft({});
      setMatch(newMatch());
      open.startAgain();
    }
    draftsOf.current = uid;
  }, [uid]);

  // What opening the request form does to its draft (see `open` in
  // nav/open.js): a finished request starts over, a draft in progress keeps
  // what was typed, and on the first page the project type asked for is chosen.
  useEffect(
    () =>
      onRequest((service) =>
        setMatch((draft) => {
          const base = draft.done ? newMatch() : draft;
          return service && base.step === 1 ? { ...base, service, errors: {} } : base;
        }),
      ),
    [],
  );

  // What Home says of the request begun here (see BegunRequest): from the first
  // letter typed, or the second step.
  const { step, service, done } = match;
  const typed = ["postal", "description", "name", "email", "phone"].some((field) => plain(match[field]));
  const started = !done && (step > 1 || typed);
  const begun = useMemo(() => ({ started, service, step }), [started, service, step]);

  // The list that today's Checklists begins with stays its list until another is
  // chosen, also once its ticks are cleared.
  const firstList = useMemo(() => (ticks.ready ? listInUse(ticks) : ""), [ticks.ready]);

  const value = useMemo(
    () => ({
      authReady,
      user,
      userVersion,
      refreshUser: account.refresh,
      profile,
      setProfile: account.setProfile,
      match,
      setMatch,
      contactDraft,
      setContactDraft,
      prosDraft,
      setProsDraft,
      authDraft,
      setAuthDraft,
      requestsChanged: requests.arrived,
      toast: messages.say,
      checks: ticks.checks,
      currentList: ticks.saved || firstList,
      setCurrentList,
      toggleCheck: checklists.toggle,
      resetChecks: checklists.clear,
      progress: (service) => progress(ticks.checks, service),
      ...reviews,
      ...reviewDrafts,
    }),
    [authReady, user, userVersion, profile, match, contactDraft, prosDraft, authDraft, ticks, firstList, reviews, reviewDrafts],
  );

  return (
    <AppContext.Provider value={value}>
      {/* On an iPhone the pages themselves say how the clock looks (see nav/navigator.js). */}
      {Platform.OS === "android" ? <StatusBar barStyle="dark-content" backgroundColor={colors.paper} /> : null}
      <BegunRequest.Provider value={begun}>
        <Navigator />
      </BegunRequest.Provider>
      {/* Questions (see ask in ui.js) are Alerts on a phone; the web build draws them. */}
      {Platform.OS === "web" ? <QuestionHost /> : null}
    </AppContext.Provider>
  );
}

// The logo until Home can be shown as it is going to stay (see opening.js), then the
// app, whatever has to be loaded again later.
function Opening({ fonts, children }) {
  const ticks = useStore(checklists.store, (now) => now.ready);
  const known = useStore(account.store, (now) => now.ready);
  const uid = useStore(account.store, (now) => now.uid);
  const { reviews } = useReviews();
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!fonts) return undefined;
    const timer = setTimeout(() => setWaited(LONGEST), LONGEST);
    return () => clearTimeout(timer);
  }, [fonts]);
  const opened = useRef(false);
  opened.current ||= canOpen({ fonts, ticks, account: known, uid, reviews: reviews.status, waited });
  if (opened.current) return children;
  return (
    <View style={[styles.safe, styles.center]}>
      <Image source={require("./assets/logo.png")} style={styles.logo} accessibilityLabel="TopBuilder" />
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ ...fontFiles, ...iconFont });
  // What the stores follow for as long as the app is open, from its first moment: who
  // is signed in, and the app's return to the foreground (the reviews have their own,
  // see reviews-store.js).
  useEffect(() => {
    checklists.load();
    const stops = [account.start(), onReturnToForeground(AppState, requests.seen)];
    return () => stops.forEach((stop) => stop());
  }, []);
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <ReviewsProvider>
          <Opening fonts={!!(fontsLoaded || fontError)}>
            <TopBuilderApp />
          </Opening>
        </ReviewsProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  center: { alignItems: "center", justifyContent: "center", gap: 18, padding: 28 },
  logo: { width: 140, height: 34, resizeMode: "contain" },
});
