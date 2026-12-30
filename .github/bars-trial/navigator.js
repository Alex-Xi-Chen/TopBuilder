// The app's navigation: five tabs, each with its own stack of pages, and one
// sheet that slides up over them, with a stack of its own. Which page opens
// where is in routes.js, what opens it in open.js, the bars in header.js.
import React, { createContext, useContext, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { NavigationContainer, useIsFocused } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppContext } from "../app-context";
import { toWrite } from "../review-parts";
import { colors, fonts } from "../theme";
import { copy } from "../web/content";
import { guides } from "../web/guides";
import { AccountScreen, AuthScreen } from "../screens/account";
import { AssistantScreen } from "../screens/assistant";
import { ChecklistsScreen } from "../screens/checklists";
import { ContractorScreen } from "../screens/contractor";
import { GuideScreen, GuidesScreen } from "../screens/guides";
import { HomeScreen } from "../screens/home";
import { MatchScreen } from "../screens/match";
import { AboutScreen, ContactScreen, HelpScreen, HowScreen, LegalScreen, ProsScreen, ReviewScreen } from "../screens/pages";
import { WriteReviewScreen } from "../screens/reviews";
import { TourScreen } from "../screens/tour";
import { bar, close, glass, largeTitle, seeThrough, strip, theme } from "./header";
import { navigationRef, unknown } from "./open";
import { pages, sheetPages, tabs, titles } from "./routes";
import { trial } from "./trial";

// How far down the screen the sheet begins; 0 in the tabs.
const SheetTop = createContext(0);

// One of today's screens as a page. Until it is rebuilt it stands above the
// keyboard as it did: in a KeyboardAvoidingView, which has to be told how far
// down the screen it begins.
const behavior = Platform.OS === "ios" ? "padding" : undefined;
const today = (Screen, solid) =>
  function Page({ route }) {
    const top = useContext(SheetTop);
    const headerHeight = useHeaderHeight();
    // The trial: under a bar it is seen through, the page begins at the very top.
    const barHeight = seeThrough && !solid ? 0 : headerHeight;
    return (
      <KeyboardAvoidingView style={styles.fill} behavior={behavior} keyboardVerticalOffset={top + barHeight}>
        <Screen route={route} />
      </KeyboardAvoidingView>
    );
  };

// The same with a large title. iOS shrinks it only while the page's ScrollView
// is the very first view of the screen: any view around it, and the title stays
// large and lies over the text. So what keeps this page above the keyboard
// stands under it, empty: as the keyboard opens it grows by as much as that
// covers, and the page gets as much shorter. Such a page begins at the very top
// of the screen, under the bar.
const titled = (Screen) =>
  function Page({ route }) {
    return (
      <>
        <Screen route={route} />
        {strip ? <Strip /> : null}
        <KeyboardAvoidingView behavior={behavior} />
      </>
    );
  };

// The trial: the page's colour under the clock and the small title.
function Strip() {
  const { top } = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.strip, { height: top + (Platform.isPad ? 50 : 54) }]} />;
}

// The trial: what keeps Ask's input above iOS's own tab bar. Ask does not begin
// with a ScrollView, so its bar stays as it is in every variant.
const Ask = today(AssistantScreen, true);
const askBar = seeThrough ? { headerTransparent: undefined, headerBlurEffect: undefined, scrollEdgeEffects: undefined } : undefined;
const inset = {
  own: (page) => (
    <SafeAreaProvider>
      <SafeAreaView edges={["bottom"]} style={styles.fill}>{page}</SafeAreaView>
    </SafeAreaProvider>
  ),
  screens(page) {
    const { SafeAreaView: Inside } = require("react-native-screens/experimental");
    return <Inside edges={{ bottom: true }} style={styles.fill}>{page}</Inside>;
  },
}[trial.inset];
const AskInTab = inset ? (props) => inset(<Ask {...props} />) : Ask;
const Account = today(AccountScreen);
const Auth = today(AuthScreen);
const Legal = today(LegalScreen);
const screens = {
  Home: titled(HomeScreen),
  Guides: titled(GuidesScreen),
  Checklists: titled(ChecklistsScreen),
  Ask: AskInTab,
  Account: titled(AccountScreen),
  GuideType: today(GuidesScreen),
  Guide: today(GuideScreen),
  Checklist: today(ChecklistsScreen),
  Contractor: today(ContractorScreen),
  Tour: today(TourScreen),
  Requests: Account,
  Reviews: Account,
  Profile: Account,
  Help: today(HelpScreen),
  How: today(HowScreen),
  ForContractors: today(ProsScreen),
  HowWeReview: today(ReviewScreen),
  About: today(AboutScreen),
  Privacy: Legal,
  Terms: Legal,
};

const sheetScreens = {
  RequestProject: today(MatchScreen),
  LogIn: Auth,
  CreateAccount: Auth,
  WriteReview: today(WriteReviewScreen),
  Contact: today(ContactScreen),
  // The bar with the text field ends above the phone's home bar; in a tab the
  // tab bar lies between them.
  Ask: function AskInSheet(props) {
    return (
      <SafeAreaView edges={["bottom"]} style={styles.fill}>
        <Ask {...props} />
      </SafeAreaView>
    );
  },
  Privacy: Legal,
  Terms: Legal,
};

// What a page has beside its title: the pages that carry names of their own,
// the large titles, and the 3D tour, where a swipe across the page turns the
// model, so that only one from the edge goes back.
const ofType = (words, all) => ({ route }) => ({ title: words(copy.serviceShort[route.params?.service]) || all });
const accountPart = ({ route }) => ({ title: titles[{ requests: "Requests", reviews: "Reviews", profile: "Profile" }[route.params?.tab] || route.name] });
const options = {
  Home: largeTitle,
  Guides: largeTitle,
  Checklists: largeTitle,
  Ask: askBar,
  Account: largeTitle,
  GuideType: ofType((type) => type && `${type} guides`, titles.Guides),
  Guide: ({ route }) => ({ title: guides.find(({ id }) => id === route.params?.id)?.title || titles.Guides }),
  Checklist: ofType((type) => type && `${type} checklist`, titles.Checklists),
  Contractor: { title: "" }, // its name, once it is loaded
  Requests: accountPart,
  Reviews: accountPart,
  Profile: accountPart,
  Tour: { fullScreenGestureEnabled: false },
};

// The pages of the sheet that Tasks 14 and 15 build: today's forms hold all
// their pages in one. Any other name without a page is a mistake, as links to
// it would do nothing, and shows as soon as the app starts (see unknown()).
const toCome = ["RequestDetails", "RequestContact", "RequestSent", "Report", "ContactSent", "Apply", "ApplySent"];

const pagesOf = (Stack, names, components) => {
  const missing = names.find((name) => !components[name] && !toCome.includes(name));
  if (missing) unknown(missing);
  return names
    .filter((name) => components[name])
    .map((name) => (
      <Stack.Screen
        key={name}
        name={name}
        component={components[name]}
        options={(props) => ({ title: titles[name], ...(typeof options[name] === "function" ? options[name](props) : options[name]) })}
      />
    ));
};

// Each tab has its own stack, with its first screen and the pages that open in
// any tab.
const stacks = Object.fromEntries(
  tabs.map(({ tab, first }) => {
    const Stack = createNativeStackNavigator();
    const screensOfTab = pagesOf(Stack, [first, ...pages], screens);
    return [tab, () => <Stack.Navigator screenOptions={bar}>{screensOfTab}</Stack.Navigator>];
  }),
);

// The short message (App.js says it). A native sheet covers everything that is
// drawn beneath it, so the message is drawn over the tabs and again in the
// sheet; only the one in front shows. It is not a live region as well: toast()
// has it said, and TalkBack would say it twice.
function Message() {
  const { toastText } = useContext(AppContext);
  const inFront = useIsFocused();
  return toastText && inFront ? (
    <View style={styles.message} accessibilityRole="alert" pointerEvents="none">
      <Text style={styles.messageText}>{toastText}</Text>
    </View>
  ) : null;
}

// The trial's other tab bar is iOS's own. Its part of the library throws in the
// web build, so it is loaded only where it is tried.
const Tabs = trial.tabs === "native" ? require("@react-navigation/bottom-tabs/unstable").createNativeBottomTabNavigator() : createBottomTabNavigator();
function TabsScreen() {
  const { reviewsWaiting } = useContext(AppContext);
  return (
    <View style={styles.fill}>
      <Tabs.Navigator screenOptions={{ headerShown: false, tabBarInactiveTintColor: colors.ink3 }}>
        {tabs.map(({ tab, first, label, icon, iconOn, symbol }) => {
          // The reviews the person can write now. (Two in the trial, where the
          // only person pictures are kept of has none.)
          const waiting = first === "Account" ? (trial.tabs ? 2 : reviewsWaiting) : 0;
          return (
            <Tabs.Screen
              key={tab}
              name={tab}
              component={stacks[tab]}
              options={{
                title: label,
                tabBarIcon: ({ focused, color, size }) => <Ionicons name={focused ? iconOn : icon} size={size} color={color} />,
                tabBarBadge: waiting > 99 ? "99+" : waiting || undefined,
                tabBarAccessibilityLabel: waiting ? `${label}, ${toWrite(waiting)}` : label,
                tabBarButtonTestID: `tab-${first}`,
                ...(trial.tabs === "native" && {
                  tabBarIcon: ({ focused }) => ({ type: "sfSymbol", name: focused && symbol !== "checklist" ? `${symbol}.fill` : symbol }),
                  tabBarBadgeStyle: { backgroundColor: colors.ink },
                }),
              }}
            />
          );
        })}
      </Tabs.Navigator>
      <Message />
    </View>
  );
}

const Sheet = createNativeStackNavigator();
const screensOfSheet = pagesOf(Sheet, sheetPages, sheetScreens);
function SheetScreen() {
  // As wide as the window, the sheet ends where the screen ends: on an iPhone,
  // and on an iPad held upright. A narrower one stands in the middle.
  const screen = useWindowDimensions();
  const [own, setOwn] = useState(screen);
  const free = screen.height - own.height;
  return (
    <SheetTop.Provider value={own.width < screen.width ? free / 2 : free}>
      <View style={styles.fill} onLayout={(event) => setOwn(event.nativeEvent.layout)}>
        <Sheet.Navigator screenOptions={(props) => ({ ...bar(props), ...close })}>{screensOfSheet}</Sheet.Navigator>
        <Message />
      </View>
    </SheetTop.Provider>
  );
}

// The clock at the top of the screen is dark. Before iOS 26 it is light over an
// iPhone's open sheet, as the page beneath is then drawn back on black. From iOS
// 26 on that page stays where it is, as on an iPad, and is only dimmed to a light
// grey, on which a light clock could not be read. iOS asks the page under the
// sheet for the colour, not the sheet, so it is the tabs that say so.
// The third trial: "ink" says it from iOS 26 on too, where iOS turned the clock
// white by itself over a dark part of a page.
const saysSo = trial.bars === "ink" || (!Platform.isPad && !glass);
const clock = ({ navigation }) =>
  Platform.OS === "ios" && saysSo ? { statusBarStyle: !Platform.isPad && !glass && navigation.getState().index ? "light" : "dark" } : null;

const Root = createNativeStackNavigator();
export function Navigator({ onReady }) {
  return (
    <NavigationContainer ref={navigationRef} theme={theme} onReady={onReady}>
      <Root.Navigator screenOptions={{ headerShown: false }}>
        <Root.Screen name="Tabs" component={TabsScreen} options={clock} />
        <Root.Screen name="Sheet" component={SheetScreen} options={{ presentation: "modal" }} />
      </Root.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.paper },
  strip: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.paper },
  message: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 96,
    borderRadius: 6,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  messageText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.paper },
});
