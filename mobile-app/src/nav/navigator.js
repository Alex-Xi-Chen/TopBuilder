// The app's navigation: five tabs, each with its own stack of pages, and one
// sheet that slides up over them, with a stack of its own. Which page opens
// where is in routes.js, what opens it in open.js, the bars in header.js.
import React, { createContext, useContext, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AppContext } from "../app-context";
import { texts } from "../app-copy";
import { SheetFoot } from "../keyboard";
import { MessageBar } from "../message-bar";
import { toWrite } from "../review-parts";
import { colors } from "../theme";
import { Icon } from "../ui";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";
import { AccountScreen, AuthScreen } from "../screens/account";
import { AskScreen } from "../screens/ask";
import { ChecklistScreen, ChecklistsScreen, shareList } from "../screens/checklists";
import { ContractorScreen } from "../screens/contractor";
import { GuideScreen, GuidesScreen, GuideTypeScreen } from "../screens/guides";
import { HomeScreen } from "../screens/home";
import { MatchScreen } from "../screens/match";
import { AboutScreen, ContactScreen, HelpScreen, HowScreen, LegalScreen, ProsScreen, ReviewScreen } from "../screens/pages";
import { ProfileScreen } from "../screens/profile";
import { RequestsScreen } from "../screens/requests";
import { ReviewsScreen, WriteReviewScreen } from "../screens/reviews";
import { TourScreen } from "../screens/tour";
import { bar, barButton, close, ground, largeTitle, theme } from "./header";
import { navigationRef, unknown } from "./open";
import { pages, sheetPages, tabs, titles } from "./routes";

// How far down the screen the sheet begins; 0 in the tabs.
const SheetTop = createContext(0);

// One of today's screens as a page. Until it is rebuilt it stands above the
// keyboard as it did: in a KeyboardAvoidingView, which has to be told how far
// down the screen it begins. (Profile is rebuilt, and has a field in it: what
// stands below that could not be reached otherwise while the keyboard is open.)
const behavior = Platform.OS === "ios" ? "padding" : undefined;
const today = (Screen) =>
  function Page({ route }) {
    const top = useContext(SheetTop);
    const barHeight = useHeaderHeight();
    return (
      <KeyboardAvoidingView style={styles.fill} behavior={behavior} keyboardVerticalOffset={top + barHeight}>
        <Screen route={route} />
      </KeyboardAvoidingView>
    );
  };

// The same with a search in the bar, and with a large title. iOS shrinks that only
// while the page's ScrollView is the very first view of the screen: any view around
// it, and the title stays large and lies over the text. So what keeps this page
// above the keyboard stands under it, empty: as the keyboard opens it grows by as
// much as that covers, and the page gets as much shorter. Such a page begins at the
// very top of the screen, under the bar.
const titled = (Screen) =>
  function Page({ route }) {
    return (
      <>
        <Screen route={route} />
        <KeyboardAvoidingView behavior={behavior} />
      </>
    );
  };

const Auth = today(AuthScreen);
const screens = {
  Home: HomeScreen,
  Guides: titled(GuidesScreen),
  Checklists: ChecklistsScreen,
  Ask: AskScreen,
  Account: AccountScreen,
  GuideType: GuideTypeScreen,
  Guide: GuideScreen,
  Checklist: ChecklistScreen,
  Contractor: ContractorScreen,
  Tour: TourScreen,
  Requests: RequestsScreen,
  Reviews: ReviewsScreen,
  Profile: today(ProfileScreen),
  Help: titled(HelpScreen),
  How: HowScreen,
  ForContractors: today(ProsScreen), // for the form at its end, until Task 15
  HowWeReview: ReviewScreen,
  About: AboutScreen,
  Privacy: LegalScreen,
  Terms: LegalScreen,
};

const sheetScreens = {
  RequestProject: today(MatchScreen),
  LogIn: Auth,
  CreateAccount: Auth,
  WriteReview: today(WriteReviewScreen),
  Contact: today(ContactScreen),
  Ask: AskScreen,
  Privacy: LegalScreen,
  Terms: LegalScreen,
};

// What a page has beside its title: the pages that carry names of their own,
// the large titles, the pale ground under white groups, a bar that is empty until
// the title in the page has gone (useTitleOnceGone), a checklist's button to share it,
// and the 3D tour, where a swipe across the page turns the model, so that only one from
// the edge goes back.
const ofType = (titleOf, all) => ({ route }) => {
  const type = copy.serviceShort[route.params?.service];
  return { title: type ? titleOf(type) : all };
};
const shareButtons = Object.fromEntries(
  serviceKeys.map((service) => [service, barButton({ label: texts.checklists.share, symbol: "square.and.arrow.up", icon: "share-outline", onPress: () => shareList(service) })]),
);
const options = {
  Home: largeTitle(colors.sheet),
  Guides: largeTitle(colors.sheet),
  Checklists: largeTitle(colors.sheet),
  Ask: ground(colors.sheet),
  Account: largeTitle(colors.sheet),
  GuideType: (props) => ({ ...ground(colors.sheet), ...ofType(texts.guides.title, titles.Guides)(props) }),
  Guide: { headerTitle: "" },
  Checklist: (props) => ({ ...ground(colors.sheet), ...ofType(texts.checklists.title, titles.Checklists)(props), ...shareButtons[props.route.params?.service] }),
  Contractor: { ...ground(colors.sheet), headerTitle: "" },
  Requests: ground(colors.sheet),
  Reviews: ground(colors.sheet),
  Profile: ground(colors.sheet),
  Help: ground(colors.sheet),
  How: ground(colors.sheet),
  ForContractors: ground(colors.sheet),
  HowWeReview: ground(colors.sheet),
  About: ground(colors.sheet),
  Tour: { ...ground(colors.sheet), fullScreenGestureEnabled: false },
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

const Tabs = createBottomTabNavigator();
function TabsScreen() {
  const { reviewsWaiting } = useContext(AppContext);
  return (
    <View style={styles.fill}>
      <Tabs.Navigator screenOptions={{ headerShown: false, tabBarInactiveTintColor: colors.ink3 }}>
        {tabs.map(({ tab, first, label, icon, iconOn }) => {
          // The reviews the person can write now.
          const waiting = first === "Account" ? reviewsWaiting : 0;
          return (
            <Tabs.Screen
              key={tab}
              name={tab}
              component={stacks[tab]}
              options={{
                title: label,
                tabBarIcon: ({ focused, color, size }) => <Icon name={focused ? iconOn : icon} size={size} color={color} />,
                tabBarBadge: waiting > 99 ? "99+" : waiting || undefined,
                tabBarBadgeStyle: waiting > 99 ? styles.wideBadge : undefined,
                tabBarAccessibilityLabel: waiting ? `${label}, ${toWrite(waiting)}` : label,
                tabBarButtonTestID: `tab-${first}`,
              }}
            />
          );
        })}
      </Tabs.Navigator>
      <MessageBar place="tabs" />
    </View>
  );
}

const Sheet = createNativeStackNavigator();
const screensOfSheet = pagesOf(Sheet, sheetPages, sheetScreens);
function SheetScreen() {
  // As wide as the window, the sheet ends where the screen ends: on an iPhone,
  // and on an iPad held upright. A narrower one stands in the middle, or nearly:
  // iOS 26 puts it 5 points higher on an iPad on its side, so that a field at its
  // foot stands that much farther above the keyboard.
  const screen = useWindowDimensions();
  const [own, setOwn] = useState(screen);
  const free = screen.height - own.height;
  const below = own.width < screen.width ? free / 2 : 0;
  return (
    <SheetTop.Provider value={free - below}>
      <SheetFoot.Provider value={below}>
        <View style={styles.fill} onLayout={(event) => setOwn(event.nativeEvent.layout)}>
          <Sheet.Navigator screenOptions={(props) => ({ ...bar(props), ...close })}>{screensOfSheet}</Sheet.Navigator>
          <MessageBar place="sheet" />
        </View>
      </SheetFoot.Provider>
    </SheetTop.Provider>
  );
}

// The clock at the top of the screen is dark, and iOS has to be told: by itself
// iOS 26 turns it white over a dark part of a page, white on the white bar. It is
// light only over an iPhone's open sheet before iOS 26, where the page beneath is
// drawn back on black. From iOS 26 on that page stays where it is, as on an iPad,
// and is only dimmed to a light grey, on which a light clock could not be read.
// iOS asks the page under the sheet for the colour, not the sheet, so it is the
// tabs that say so.
const onBlack = Platform.OS === "ios" && !Platform.isPad && parseInt(Platform.Version, 10) < 26;
const clock = ({ navigation }) => (Platform.OS === "ios" ? { statusBarStyle: onBlack && navigation.getState().index ? "light" : "dark" } : null);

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
  fill: { flex: 1 },
  // The library keeps a badge within the 31 points of the icon, and "99+" needs a
  // few more: it became "9…".
  wideBadge: { minWidth: 36 },
});
