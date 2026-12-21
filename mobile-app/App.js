// TopBuilder for iOS and Android. It follows the public website
// (topbuilderhome.com): renovation guides, project checklists, a request to be
// matched with a contractor, a help centre, an account that lists the
// requests sent and the two-way reviews of finished jobs, and contractors'
// public profiles. The text, guides, checklists, drawings and the reviews'
// rules come from the web app (see scripts/sync-web.mjs).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./src/firebase";
import { AppContext } from "./src/app-context";
import { loadUserProfile } from "./src/services";
import { CHECKS_KEY, LIST_KEY, readJson, writeJson } from "./src/storage";
import { checklists } from "./src/web/checklists";
import { serviceKeys } from "./src/web/data";
import { copy } from "./src/web/content";
import { colors, fontFiles, fonts } from "./src/theme";
import { Badge, Button, P, QuestionHost, tabRole } from "./src/ui";
import { useReviewsStore } from "./src/reviews-store";
import { toWrite } from "./src/review-parts";
import { checkId } from "./src/screens/shared";
import { HomeScreen } from "./src/screens/home";
import { GuideScreen, GuidesScreen } from "./src/screens/guides";
import { ChecklistsScreen } from "./src/screens/checklists";
import { MatchScreen, newMatch } from "./src/screens/match";
import { AccountScreen, AuthScreen } from "./src/screens/account";
import { WriteReviewScreen } from "./src/screens/reviews";
import { ContractorScreen } from "./src/screens/contractor";
import { AboutScreen, ContactScreen, HelpScreen, HowScreen, LegalScreen, ProsScreen, ReviewScreen } from "./src/screens/pages";
import { AssistantScreen } from "./src/screens/assistant";
import { TourScreen } from "./src/screens/tour";

const tabs = [
  ["home", "Home", "home-outline", "home"],
  ["guides", copy.nav.guides, "book-outline", "book"],
  ["checklists", copy.nav.checklists, "checkbox-outline", "checkbox"],
  ["match", copy.nav.match, "paper-plane-outline", "paper-plane"],
  ["account", copy.nav.account, "person-outline", "person"],
];

const screens = {
  home: HomeScreen,
  guides: GuidesScreen,
  guide: GuideScreen,
  checklists: ChecklistsScreen,
  match: MatchScreen,
  account: AccountScreen,
  login: AuthScreen,
  register: AuthScreen,
  writeReview: WriteReviewScreen,
  contractor: ContractorScreen,
  help: HelpScreen,
  how: HowScreen,
  pros: ProsScreen,
  about: AboutScreen,
  review: ReviewScreen,
  contact: ContactScreen,
  privacy: LegalScreen,
  terms: LegalScreen,
  assistant: AssistantScreen,
  tour: TourScreen,
};

let nextKey = 1;
const entry = (name, params = {}) => ({ name, params, key: `${name}-${nextKey++}` });
const initialStacks = () => Object.fromEntries(tabs.map(([tab]) => [tab, [entry(tab)]]));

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
  const [tab, setTab] = useState("home");
  const [stacks, setStacks] = useState(initialStacks);
  const [user, setUser] = useState(null);
  const [userVersion, setUserVersion] = useState(0);
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [match, setMatch] = useState(newMatch);
  // The Contact form's fields as typed (see ContactScreen), held here so that
  // Ask, Back or another tab does not lose them.
  const [contactDraft, setContactDraft] = useState({});
  const [guideQuery, setGuideQuery] = useState("");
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

  const toast = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToastText(message);
    toastTimer.current = setTimeout(() => setToastText(""), Math.min(7000, 2200 + message.length * 35));
  }, []);

  // A review's send can end after its screen has closed: the store tells the user then.
  const reviewsStore = useReviewsStore(user, toast);

  // The forms held here start again empty when the account signed in signs
  // out (or is deleted), or another signs in after it: what one person typed
  // is not shown to the next. Signing in from signed out keeps them, as the
  // same person usually does both.
  const draftsOf = useRef(null);
  useEffect(() => {
    const uid = user?.uid || null;
    if (draftsOf.current && draftsOf.current !== uid) setContactDraft({});
    draftsOf.current = uid;
  }, [user]);

  const stack = stacks[tab];
  const current = stack[stack.length - 1];

  const nav = useMemo(() => {
    const change = (fn) => setStacks((all) => ({ ...all, [tab]: fn(all[tab]) }));
    return {
      push: (name, params) => change((list) => [...list, entry(name, params)]),
      replace: (name, params) => change((list) => [...list.slice(0, -1), entry(name, params)]),
      back: () => change((list) => (list.length > 1 ? list.slice(0, -1) : list)),
      // Back to the screen named, or to the root of this tab.
      backTo: (name) =>
        change((list) => {
          const index = list.map((item) => item.name).lastIndexOf(name);
          return index >= 0 ? list.slice(0, index + 1) : list.slice(0, 1);
        }),
      setParams: (params) => change((list) => [...list.slice(0, -1), { ...list[list.length - 1], params: { ...list[list.length - 1].params, ...params } }]),
      // Goes to a tab's first screen, with new parameters if given.
      openTab: (name, params) => {
        setTab(name);
        setStacks((all) => {
          const root = all[name][0];
          return { ...all, [name]: [params ? { ...root, params: { ...root.params, ...params } } : root] };
        });
        if (name === "match") {
          setMatch((draft) => {
            // A finished request starts over; a draft in progress keeps what was typed.
            const base = draft.done ? newMatch() : draft;
            return params?.service && base.step === 1 ? { ...base, service: params.service, errors: {} } : base;
          });
        }
      },
    };
  }, [tab]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length > 1) {
        nav.back();
        return true;
      }
      if (tab !== "home") {
        setTab("home");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [nav, stack.length, tab]);

  function pressTab(name) {
    // Pressing the tab you are on goes back to its first screen.
    if (name === tab) {
      setStacks((all) => ({ ...all, [name]: all[name].slice(0, 1) }));
      return;
    }
    setTab(name);
  }

  const value = {
    nav,
    tab,
    user,
    userVersion,
    refreshUser: () => {
      setUser(auth.currentUser);
      setUserVersion((n) => n + 1);
    },
    profile,
    setProfile,
    authReady,
    match,
    setMatch,
    contactDraft,
    setContactDraft,
    guideQuery,
    setGuideQuery,
    requestsVersion,
    requestsChanged: () => setRequestsVersion((n) => n + 1),
    toast,
    ...ticks,
    ...reviewsStore,
  };

  const Current = screens[current.name] || HomeScreen;
  const canGoBack = stack.length > 1;

  return (
    <AppContext.Provider value={value}>
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.paper} />
        <View style={styles.header}>
          {canGoBack ? (
            <Pressable onPress={nav.back} style={styles.back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
              <Ionicons name="chevron-back" size={24} color={colors.ink} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => nav.openTab("home")} accessibilityRole="link" accessibilityLabel="TopBuilder home">
              <Image source={require("./assets/logo.png")} style={styles.logo} />
            </Pressable>
          )}
          {current.name !== "assistant" ? (
            <Pressable onPress={() => nav.push("assistant")} style={({ pressed }) => [styles.ask, pressed && { backgroundColor: colors.sheet }]} accessibilityRole="button" accessibilityLabel={copy.assistant.launcher} hitSlop={6}>
              <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.ink} />
              <Text style={styles.askText}>Ask</Text>
            </Pressable>
          ) : null}
        </View>
        <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Current key={current.key} route={current.name} params={current.params} />
        </KeyboardAvoidingView>
        {toastText ? (
          <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert" pointerEvents="none">
            <Text style={styles.toastText}>{toastText}</Text>
          </View>
        ) : null}
        <SafeAreaView edges={["bottom"]} style={styles.tabBarWrap}>
          <View style={styles.tabBar} accessibilityRole="tablist">
            {tabs.map(([name, label, icon, activeIcon]) => {
              const active = name === tab;
              // The reviews waiting to be written, while signed in.
              const badge = name === "account" && user ? reviewsStore.reviewsWaiting : 0;
              return (
                <Pressable key={name} onPress={() => pressTab(name)} style={styles.tab} accessibilityRole={tabRole} accessibilityState={{ selected: active }} accessibilityLabel={badge ? `${label}, ${toWrite(badge)}` : label}>
                  <View style={[styles.tabMark, active && styles.tabMarkActive]} />
                  <View>
                    <Ionicons name={active ? activeIcon : icon} size={22} color={active ? colors.ink : colors.ink3} />
                    <Badge count={badge} style={styles.tabBadge} />
                  </View>
                  <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
        {/* Questions (see ask in ui.js) are Alerts on a phone; the web build draws them. */}
        {Platform.OS === "web" ? <QuestionHost /> : null}
      </SafeAreaView>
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
  header: {
    height: 60,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.paper,
  },
  logo: { width: 140, height: 34, resizeMode: "contain" },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -6, minHeight: 44 },
  backText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  ask: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 12, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6 },
  askText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  body: { flex: 1, backgroundColor: colors.paper },
  tabBarWrap: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.line },
  tabBar: { flexDirection: "row", height: 60 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  tabMark: { position: "absolute", top: 0, height: 3, width: 32, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  tabMarkActive: { backgroundColor: colors.brand },
  tabText: { fontFamily: fonts.medium, fontSize: 11, color: colors.ink3 },
  tabTextActive: { fontFamily: fonts.semibold, color: colors.ink },
  tabBadge: { position: "absolute", top: -7, left: 13 },
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 96,
    borderRadius: 6,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  toastText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.paper },
});
