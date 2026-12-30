// TopBuilder for iOS and Android. It follows the public website
// (topbuilderhome.com): renovation guides, project checklists, a request to be
// matched with a contractor, a help centre, an account that lists the
// requests sent and the two-way reviews of finished jobs, and contractors'
// public profiles. The text, guides, checklists, drawings and the reviews'
// rules come from the web app (see scripts/sync-web.mjs).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Image, Platform, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./src/firebase";
import { AppContext } from "./src/app-context";
import { loadUserProfile } from "./src/services";
import { CHECKS_KEY, LIST_KEY, readJson, writeJson } from "./src/storage";
import { checklists } from "./src/web/checklists";
import { serviceKeys } from "./src/web/data";
import { colors, fontFiles } from "./src/theme";
import { Button, P, QuestionHost } from "./src/ui";
import { useReviewsStore } from "./src/reviews-store";
import { Navigator } from "./src/nav/navigator";
import { onRequest, open } from "./src/nav/open";
import { checkId } from "./src/screens/shared";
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

function useChecklistTicks() {
  const [checks, setChecks] = useState(() => new Set());
  const [currentList, setCurrent] = useState("");

  useEffect(() => {
    Promise.all([readJson(CHECKS_KEY, []), readJson(LIST_KEY, "")]).then(([ids, list]) => {
      const set = new Set(Array.isArray(ids) ? ids : []);
      setChecks(set);
      if (serviceKeys.includes(list)) {
        setCurrent(list);
      } else {
        // Before a list has been chosen, the one with the most ticks counts as the one in use.
        const ticked = serviceKeys.map((key) => [...set].filter((id) => id.startsWith(`${key}-`)).length);
        const most = Math.max(...ticked);
        if (most) setCurrent(serviceKeys[ticked.indexOf(most)]);
      }
    });
  }, []);

  const setCurrentList = useCallback((service) => {
    if (!serviceKeys.includes(service)) return;
    setCurrent(service);
    writeJson(LIST_KEY, service);
  }, []);

  const toggleCheck = useCallback(
    (service, id) => {
      setChecks((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        writeJson(CHECKS_KEY, [...next]);
        return next;
      });
      setCurrentList(service);
    },
    [setCurrentList],
  );

  const resetChecks = useCallback((service) => {
    setChecks((current) => {
      const next = new Set([...current].filter((id) => !id.startsWith(`${service}-`)));
      writeJson(CHECKS_KEY, [...next]);
      return next;
    });
  }, []);

  const progress = useCallback(
    (service) => {
      let total = 0;
      let done = 0;
      checklists[service].stages.forEach((items, stage) =>
        items.forEach((_, index) => {
          total += 1;
          if (checks.has(checkId(service, stage, index))) done += 1;
        }),
      );
      return { done, total };
    },
    [checks],
  );

  return { checks, currentList, setCurrentList, toggleCheck, resetChecks, progress };
}

function TopBuilderApp() {
  const [user, setUser] = useState(null);
  const [userVersion, setUserVersion] = useState(0);
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [match, setMatch] = useState(newMatch);
  // The fields of the Contact form (see ContactScreen), the contractor
  // application (ProsScreen) and the log-in and register forms (AuthScreen:
  // all but the passwords, which stay with their screen), as typed, held here
  // so that Back or Close does not lose them. The request form (`match`) is
  // held here too.
  const [contactDraft, setContactDraft] = useState({});
  const [prosDraft, setProsDraft] = useState({});
  const [authDraft, setAuthDraft] = useState({});
  const [requestsVersion, setRequestsVersion] = useState(0);
  const [toastText, setToastText] = useState("");
  const toastTimer = useRef(null);
  const ticks = useChecklistTicks();

  useEffect(
    () =>
      onAuthStateChanged(auth, async (next) => {
        setUser(next);
        setAuthReady(true);
        setProfile(null);
        if (next) {
          const stored = await loadUserProfile(next);
          if (auth.currentUser?.uid === next.uid) setProfile(stored);
        }
      }),
    [],
  );

  // What an account's profile says, taken only for the account it belongs to: a
  // new account's name is set after it is signed in, and by then it may have
  // logged out and somebody else be there. What is not said stays as it was.
  const takeProfile = useCallback((given) => {
    if (given.uid === auth.currentUser?.uid) setProfile((held) => ({ ...held, ...given }));
  }, []);

  // A message shown for a few seconds over the tab bar, or in the sheet while
  // that is open (nav/navigator.js draws it). VoiceOver and TalkBack say it
  // too, as it appears where the person may not be looking (or able to look).
  const toast = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToastText(message);
    AccessibilityInfo.announceForAccessibility(message);
    toastTimer.current = setTimeout(() => setToastText(""), Math.min(7000, 2200 + message.length * 35));
  }, []);

  // A review's send can end after its screen has closed: the store tells the user then.
  const reviewsStore = useReviewsStore(user, toast);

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
    const uid = user?.uid || null;
    if (draftsOf.current && draftsOf.current !== uid) {
      setContactDraft({});
      setProsDraft({});
      setAuthDraft({});
      setMatch(newMatch());
      open.startAgain();
    }
    draftsOf.current = uid;
  }, [user]);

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

  const value = {
    user,
    userVersion,
    refreshUser: () => {
      setUser(auth.currentUser);
      setUserVersion((n) => n + 1);
    },
    profile,
    setProfile: takeProfile,
    authReady,
    match,
    setMatch,
    contactDraft,
    setContactDraft,
    prosDraft,
    setProsDraft,
    authDraft,
    setAuthDraft,
    requestsVersion,
    requestsChanged: () => setRequestsVersion((n) => n + 1),
    toast,
    toastText,
    ...ticks,
    ...reviewsStore,
  };

  return (
    <AppContext.Provider value={value}>
      {/* On an iPhone the pages themselves say how the clock looks (see nav/navigator.js). */}
      {Platform.OS === "android" ? <StatusBar barStyle="dark-content" backgroundColor={colors.paper} /> : null}
      <Navigator />
      {/* Questions (see ask in ui.js) are Alerts on a phone; the web build draws them. */}
      {Platform.OS === "web" ? <QuestionHost /> : null}
    </AppContext.Provider>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        {fontsLoaded || fontError ? (
          <TopBuilderApp />
        ) : (
          <View style={[styles.safe, styles.center]}>
            <Image source={require("./assets/logo.png")} style={styles.logo} accessibilityLabel="TopBuilder" />
          </View>
        )}
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  center: { alignItems: "center", justifyContent: "center", gap: 18, padding: 28 },
  logo: { width: 140, height: 34, resizeMode: "contain" },
});
