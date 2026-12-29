import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Image, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import appConfig from "../../app.json";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getIdTokenResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { copy } from "../web/content";
import { MATCH_ID } from "../web/data";
import { useApp } from "../app-context";
import { auth } from "../firebase";
import { deleteAccount, deletionCheck, moderationCopy, senderName } from "../moderation";
import { authErrorMessage, deleteUserProfile, displayName, loadInquiries, providerLabel, saveUserProfile, sendNow } from "../services";
import { colors, fonts, radius, type } from "../theme";
import { ask, Button, Card, Check, Field, H2, H3, LinkText, moveFocusTo, Notice, P, Photo, Screen, Small, Tabs } from "../ui";
import { toWrite } from "../review-parts";
import { draftsKey } from "../review-writing";
import { removeKey } from "../storage";
import { emulatorHost } from "../test-build";
import { LegalLinks } from "./match";
import { ReviewsPanel } from "./reviews";
import { formatDate, isEmail, showFieldErrors } from "./shared";

// The pages the web lists in its footer, in the same groups.
const moreGroups = [
  ["Homeowners", [["how", copy.nav.how], ["help", copy.help.title]]],
  ["Contractors", [["pros", copy.pros.formTitle], ["review", copy.review.title]]],
  ["Company", [["about", "About"], ["contact", copy.contact.title], ["privacy", copy.legal.privacy.title], ["terms", copy.legal.terms.title]]],
];

function MoreLinks() {
  const { nav } = useApp();
  return (
    <View style={{ gap: 20 }}>
      <H2>More</H2>
      {moreGroups.map(([title, links]) => (
        <View key={title}>
          <Text style={styles.groupTitle}>{title}</Text>
          {links.map(([route, label]) => (
            <Pressable key={route} onPress={() => nav.push(route)} style={({ pressed }) => [styles.moreLink, pressed && { backgroundColor: colors.sheet }]} accessibilityRole="link">
              <Text style={styles.moreText}>{label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
            </Pressable>
          ))}
        </View>
      ))}
      {/* The simulator's flows read "(test)" here before they type anything (test/simulator/). */}
      <Small style={{ textAlign: "center" }}>{`TopBuilder ${appConfig.expo.version}${emulatorHost ? " (test)" : ""}`}</Small>
    </View>
  );
}

// The signed-in Account's tabs, as on the website: `params.tab` picks one.
const accountTabs = ["requests", "reviews", "profile"];
const tabTitles = { requests: copy.account.messagesTitle, reviews: copy.account.reviewsTitle, profile: copy.account.profileTitle };

// Where the signed-in Account was scrolled: { uid, params, y }. Account is the
// first screen of its tab, and only the top screen of a stack is drawn, so
// after a contractor's profile, the review form, a page from More, Ask or
// another tab, it is drawn again from the top. It goes back to where it was,
// as the website does for a page gone back to, when it is drawn again for the
// same account with the same params (Back, the tab bar), once what it shows
// reaches that far: the requests come a moment after it is drawn. Not when it
// is opened anew, with params of its own: Account → Requests after a request
// is sent, say, or the review just sent, which it shows. Kept at each scroll
// and each change of tab, so nothing has to be saved on the way out.
let place = null;

export function AccountScreen({ params }) {
  const app = useApp();
  const { nav, user } = app;
  const requests = useRef(null);
  const scrollRef = useRef(null);
  const [refreshing, setRefreshing] = useState(false);
  // How far this Account is scrolled; the place to go back to (see place),
  // until it is reached, or the person scrolls or picks a tab first; and the
  // scroll view's height and its content's, which say when it can be reached.
  const offset = useRef(0);
  const restoring = useRef(null);
  if (restoring.current === null) restoring.current = user && place?.uid === user.uid && place.params === params ? Math.max(0, place.y) : 0;
  const sizes = useRef({ view: 0, content: 0 });
  useEffect(() => {
    if (user && !restoring.current) place = { uid: user.uid, params, y: offset.current };
  });

  if (!app.authReady) {
    return (
      <Screen>
        <P>{copy.account.loading}</P>
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <Photo name="auth" style={{ aspectRatio: 1618 / 972 }} />
        <Text style={type.h1} accessibilityRole="header">{copy.nav.account}</Text>
        <Text style={type.lead}>{`${copy.auth.aside} ${copy.help.items.account[1].replace(/^No\. /, "")}`}</Text>
        <View style={{ gap: 12 }}>
          <Button block onPress={() => nav.push("login")}>{copy.auth.login}</Button>
          <Button block variant="secondary" onPress={() => nav.push("register")}>{copy.auth.freeSignup}</Button>
        </View>
        {/* Blocking works signed out too, and the list is the phone's. */}
        <BlockedPeople />
        <View style={styles.rule} />
        <MoreLinks />
      </Screen>
    );
  }

  const tab = accountTabs.includes(params?.tab) ? params.tab : "requests";
  const name = displayName(user, app.profile);
  const tabs = [
    { key: "requests", label: copy.account.messages },
    { key: "reviews", label: copy.account.reviews, badge: app.reviewsWaiting, badgeLabel: toWrite(app.reviewsWaiting) },
    { key: "profile", label: copy.account.profile },
  ];
  // Pull-to-refresh, on every tab: the reviews are loaded again (their count
  // is on the Reviews tab, which every tab shows), and so are the requests
  // while they are shown. The lists stay on screen until the new ones come,
  // and when they cannot be loaded, which a toast then says on the tab that
  // shows them.
  // Every tab has the RefreshControl so that the screen keeps one shape: a
  // ScrollView with one is a different tree from a ScrollView without, and a
  // switch between them would build the whole screen again, losing the
  // scroll position and the focus on the tab just chosen.
  function refresh() {
    setRefreshing(true);
    Promise.all([app.reloadReviews({ quiet: true, asked: tab === "reviews" }), tab === "requests" ? requests.current?.reload() : null]).finally(() => setRefreshing(false));
  }
  // See place.
  function scrolled(event) {
    offset.current = event.nativeEvent.contentOffset.y;
    place = { uid: user.uid, params, y: offset.current };
  }
  function reach() {
    const { view, content } = sizes.current;
    const y = restoring.current;
    if (!y || !view || content - view < y - 1) return;
    restoring.current = 0;
    offset.current = y;
    scrollRef.current?.scrollTo({ y, animated: false });
  }
  function pickTab(key) {
    restoring.current = 0;
    nav.setParams({ tab: key, jobId: undefined });
  }
  return (
    <Screen
      scrollRef={scrollRef}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.ink3} colors={[colors.ink]} />}
      onScroll={scrolled}
      onScrollEndDrag={scrolled}
      onMomentumScrollEnd={scrolled}
      scrollEventThrottle={100}
      onScrollBeginDrag={() => {
        restoring.current = 0;
      }}
      onLayout={(event) => {
        sizes.current.view = event.nativeEvent.layout.height;
        reach();
      }}
      onContentSizeChange={(width, height) => {
        sizes.current.content = height;
        reach();
      }}
    >
      <View style={styles.who}>
        {user.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.avatar} />
        ) : (
          <View style={styles.avatar}><Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || "T"}</Text></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={type.h2} accessibilityRole="header">{name}</Text>
          <Small>{user.email || ""}</Small>
        </View>
      </View>
      {!user.emailVerified && providerLabel(user) !== "Google" ? <VerifyBanner /> : null}
      <Tabs items={tabs} value={tab} onChange={pickTab} />
      <H2>{tabTitles[tab]}</H2>
      {tab === "requests" ? <Requests ref={requests} /> : null}
      {/* After a review is sent, `params.jobId` is its job: the panel shows its card once, then forgets it. */}
      {tab === "reviews" ? (
        <ReviewsPanel
          showJob={params?.jobId}
          scrollTo={(y) => scrollRef.current?.scrollTo({ y, animated: true })}
          onShown={() => nav.setParams({ jobId: undefined })}
        />
      ) : null}
      {tab === "profile" ? (
        <>
          <ProfileForm />
          <BlockedPeople />
          <LogOut />
        </>
      ) : null}
      <View style={styles.rule} />
      <MoreLinks />
    </Screen>
  );
}

// The people blocked on this phone (see moderation.js), when there are any,
// with a way to see their reviews again: in Profile, and on Account signed
// out, as the list is the phone's and blocking works signed out.
function BlockedPeople() {
  const { blocked, unblockAll, toast } = useApp();
  if (!blocked.length) return null;
  // The card goes once everyone is unblocked: the toast says it is done.
  function unblock() {
    unblockAll();
    toast(moderationCopy.unblockedToast);
  }
  function confirm() {
    ask(moderationCopy.unblockTitle, moderationCopy.unblockText, [
      { text: moderationCopy.cancel, style: "cancel" },
      { text: moderationCopy.unblockAll, onPress: unblock },
    ]);
  }
  return (
    <Card style={styles.blocked}>
      <H3>{moderationCopy.blockedPeople(blocked.length)}</H3>
      <Small>{moderationCopy.blockedNote}</Small>
      <Button variant="secondary" onPress={confirm}>{moderationCopy.unblockAll}</Button>
    </Card>
  );
}

// At the end of Profile, as on the website: a small red action. It asks
// first, as one tap would otherwise end the session.
function LogOut() {
  const app = useApp();
  function logOut() {
    signOut(auth).then(() => app.toast(copy.auth.logoutSuccess)).catch(() => app.toast(copy.errors.generic));
  }
  function confirm() {
    if (Platform.OS === "web") {
      if (globalThis.confirm?.("Log out?")) logOut();
      return;
    }
    Alert.alert("Log out?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: copy.account.signOut, style: "destructive", onPress: logOut },
    ]);
  }
  return (
    <Pressable onPress={confirm} accessibilityRole="button" style={({ pressed }) => [styles.logOut, pressed && { opacity: 0.6 }]}>
      <Text style={styles.logOutText}>{copy.account.signOut}</Text>
    </Pressable>
  );
}

function VerifyBanner() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      app.toast(copy.account.verifySent);
    } catch (error) {
      app.toast(authErrorMessage(error));
    }
    setBusy(false);
  }
  async function refresh() {
    setBusy(true);
    try {
      await auth.currentUser.reload();
      app.refreshUser();
      app.toast(auth.currentUser.emailVerified ? copy.account.verifyDone : copy.account.verifyPending);
    } catch (error) {
      app.toast(authErrorMessage(error));
    }
    setBusy(false);
  }
  return (
    <Notice icon="mail-outline">
      <View style={{ gap: 8 }}>
        <Text style={styles.noticeTitle}>{copy.account.verifyTitle}</Text>
        <Text style={styles.noticeText}>{copy.account.verifyCopy}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button size="sm" variant="secondary" onPress={resend} disabled={busy}>{copy.account.verifyResend}</Button>
          <Button size="sm" variant="secondary" onPress={refresh} disabled={busy}>{copy.account.verifyRefresh}</Button>
        </View>
      </View>
    </Notice>
  );
}

// The requests sent from this account, newest first. `ref.current.reload()`
// loads them again for pull-to-refresh, keeping the list on screen until the
// new one comes, and when they cannot be loaded, which a toast then says (as
// on the Reviews tab, see reloadReviews); it resolves once the load is over.
function Requests({ ref }) {
  const app = useApp();
  const { toast } = app;
  const [state, setState] = useState({ status: "loading", items: [] });
  const uid = app.user.uid;
  // The newest load: what any other brings back is dropped. `shown`: the
  // latest state, for a load begun before a redraw.
  const newest = useRef(0);
  const shown = useRef(state);
  const show = useCallback((next) => {
    shown.current = next;
    setState(next);
  }, []);

  const load = useCallback(
    async (quiet) => {
      const id = (newest.current += 1);
      const keep = quiet && shown.current.status === "ready";
      if (!keep) show({ ...shown.current, status: "loading" });
      try {
        const items = await loadInquiries(uid);
        if (newest.current === id) show({ status: "ready", items });
      } catch {
        if (newest.current !== id) return;
        if (keep) toast(copy.account.messagesFailed);
        else show({ status: "error", items: [] });
      }
    },
    [uid, show, toast],
  );

  useEffect(() => {
    load(false);
    return () => {
      newest.current += 1; // gone, or loading again: what was on its way is dropped
    };
  }, [load, app.requestsVersion]);

  useImperativeHandle(ref, () => ({ reload: () => load(true) }), [load]);

  if (state.status === "loading") return <P>{copy.account.messagesLoading}</P>;
  if (state.status === "error") {
    return (
      <View style={styles.empty}>
        <P>{copy.account.messagesFailed}</P>
        <Button variant="secondary" onPress={app.requestsChanged}>Try again</Button>
      </View>
    );
  }
  if (!state.items.length) {
    return (
      <View style={styles.empty}>
        <P>{copy.account.messagesEmpty}</P>
        <Button onPress={() => app.nav.openTab("match")}>{copy.account.messagesEmptyButton}</Button>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {state.items.map((item) => {
        const title = item.contractorId === MATCH_ID ? copy.account.matchRequest : copy.account.requestTo(item.contractorName);
        const status = copy.account.status[item.status] ? item.status : "new";
        const meta = [copy.services[item.service], formatDate(item.createdAt?.toDate?.())].filter(Boolean).join("  ·  ");
        return (
          <Card key={item.id} style={{ gap: 8, padding: 16 }}>
            <View style={styles.inquiryHead}>
              <H3 style={{ flex: 1 }}>{title}</H3>
              <Text style={[styles.status, status !== "new" && styles.statusOk]}>{copy.account.status[status]}</Text>
            </View>
            {meta ? <Small>{meta}</Small> : null}
            <P numberOfLines={6} style={{ color: colors.ink2 }}>{item.message}</P>
          </Card>
        );
      })}
    </View>
  );
}

function ProfileForm() {
  const app = useApp();
  const user = app.user;
  const [name, setName] = useState(displayName(user, app.profile));
  // What the form is doing, one thing at a time, each shown on its own
  // button: "save" (the name), "check" (whether the account can be deleted,
  // before the question) or "delete".
  const [doing, setDoing] = useState(null);
  const [error, setError] = useState("");

  async function save() {
    const clean = name.trim();
    if (!clean) {
      setError("Enter your name.");
      return;
    }
    setDoing("save");
    try {
      await updateProfile(auth.currentUser, { displayName: clean });
      const profile = await saveUserProfile(auth.currentUser, { name: clean });
      app.setProfile(profile);
      app.toast(copy.account.profileSaved);
    } catch {
      app.toast(copy.errors.sendFailed);
    }
    setDoing(null);
  }

  return (
    <Card>
      <Field label={copy.account.name} value={name} onChangeText={(value) => { setName(value); setError(""); }} error={error} maxLength={100} autoComplete="name" textContentType="name" />
      <Field label={copy.account.email} value={user.email || ""} editable={false} />
      <Field label={copy.account.provider} value={app.profile?.provider || providerLabel(user)} editable={false} />
      <Button onPress={save} busy={doing === "save"} disabled={!!doing}>{doing === "save" ? copy.auth.working : copy.account.saveProfile}</Button>
      <View style={styles.rule} />
      <H3>Delete account</H3>
      <Small>{moderationCopy.deleteNote}</Small>
      <Button variant="secondary" icon="trash-outline" onPress={confirmDelete} busy={doing === "check" || doing === "delete"} disabled={!!doing}>
        {doing === "delete" ? moderationCopy.deleting : "Delete account"}
      </Button>
    </Card>
  );

  // A token Firebase issues for `account`'s session now (a forced refresh),
  // for its claims: the server's own times (see deletionCheck in
  // moderation.js).
  function tokenClaims(account) {
    return () => getIdTokenResult(account, true).then((result) => result.claims);
  }

  // What a deletion, or the check before its question, came to.
  function tell(result) {
    if (result === "deleted") app.toast(moderationCopy.deleted);
    else if (result === "sign-in-again") app.toast(moderationCopy.signInAgain);
    else if (result === "not-sent") ask(moderationCopy.notDeleted, moderationCopy.notDeletedText);
  }

  // Deletes the account (see deleteAccount in moderation.js). Staff are asked
  // first, with a message from this account while it is still signed in, to
  // remove what the app cannot: the reviews, the project records, a
  // contractor profile and the requests. Then the profile and the sign-in go,
  // and the account's review drafts on this phone, which can no longer be
  // sent. The request is sent at once or not at all (sendNow), and waited for
  // however long it takes: a request that is not sent deletes nothing, and
  // does not reach staff later. Firebase deletes a sign-in only within about
  // five minutes of the sign-in that began the session, and refuses later
  // (auth/requires-recent-login), after the profile would have gone: past four
  // minutes, by a token Firebase issues then, the person is told to log in
  // again, before anything is sent.
  async function remove() {
    const current = auth.currentUser;
    if (!current) return;
    setDoing("delete");
    try {
      const result = await deleteAccount({
        user: current,
        tokenClaims: tokenClaims(current),
        send: (message) => sendNow("contactMessages", { name: senderName(app.profile?.name || current.displayName), email: current.email || "", message }),
        deleteProfile: deleteUserProfile,
        deleteSignIn: deleteUser,
        forgetDrafts: (uid) => removeKey(draftsKey(uid)),
      });
      tell(result);
    } catch (error) {
      app.toast(authErrorMessage(error));
    }
    setDoing(null);
  }

  // Asks first, only once a token Firebase issues now shows the account can be
  // deleted: when Firebase would refuse (see remove), or there is no
  // connection, the person is told so instead of being asked. remove checks
  // again, as the question can stay open for minutes.
  async function confirmDelete() {
    const current = auth.currentUser;
    if (!current) return;
    setDoing("check");
    let check = null;
    try {
      check = await deletionCheck(tokenClaims(current));
    } catch (error) {
      app.toast(authErrorMessage(error));
    }
    setDoing(null);
    if (check !== "ready") {
      tell(check);
      return;
    }
    ask(moderationCopy.deleteTitle, moderationCopy.deleteText, [
      { text: moderationCopy.cancel, style: "cancel" },
      { text: moderationCopy.delete, style: "destructive", onPress: remove },
    ]);
  }
}

// The fields of the two forms, in the order shown: those checked before an
// account is signed in to or made.
const loginChecked = ["email", "password"];
const registerChecked = ["name", "email", "password", "confirm", "agree"];

// Log in and Create account. The name, email and Terms tick are kept at app
// level (`authDraft`, see App.js), shared by the two, so that Back, the Terms
// or another tab does not lose them and the email typed in one is there in
// the other. The passwords are kept only with the screen they were typed in,
// in its params: only the top screen of a stack is drawn, so they last while
// it is under the Terms, Ask or another tab, and go when it closes (Back, its
// tab pressed to go back to the first screen, the switch between Log in and
// Create account, a sign-in) or an account signs out (see App.js). A password
// left in a screen given up on is not filled in the next one, where whoever
// opens it could show it, and the two screens never pass one to the other.
// Sent with a field to fix, the form scrolls to the first and focuses it, and
// VoiceOver and TalkBack say how many fields need attention; a sign-in that
// fails says why, at the top. Signed in, it goes back to the screen that
// opened it: Account, or the request form's step 3 (see MatchScreen).
export function AuthScreen({ route, params }) {
  const app = useApp();
  const { nav, authDraft, setAuthDraft } = app;
  const isLogin = route === "login";
  // Opened while signed in: a log-in screen left open on one tab while the
  // person signed in on another (from the request form, say). It has nothing
  // to do, so it closes.
  const stale = useRef(Boolean(app.user)).current;
  useEffect(() => {
    if (stale) nav.back();
  }, []);
  const values = { name: "", email: "", agree: false, ...authDraft, password: params?.password || "", confirm: params?.confirm || "" };
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  // The scroll view, and each field's place in it and its input (or, for the
  // Terms, the check box), by key.
  const scrollRef = useRef(null);
  const places = useRef({});
  const inputs = useRef({});
  const placeAt = (key) => (event) => {
    places.current[key] = event.nativeEvent.layout.y;
  };
  const inputOf = (key) => (element) => {
    inputs.current[key] = element;
  };

  const set = (key) => (value) => {
    if (key === "password" || key === "confirm") nav.setParams({ [key]: value });
    else setAuthDraft((draft) => ({ ...draft, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };
  const field = (key) => ({ value: values[key], onChangeText: set(key), error: errors[key], inputRef: inputOf(key) });
  function showErrors(next) {
    setErrors(next);
    showFieldErrors(next, isLogin ? loginChecked : registerChecked, {
      scrollRef,
      placeOf: (key) => places.current[key],
      focus: (key) => (key === "agree" ? moveFocusTo(inputs.current.agree) : inputs.current[key]?.focus()),
    });
  }

  async function submit() {
    const email = values.email.trim();
    const name = values.name.trim();
    const next = {};
    if (!isLogin && !name) next.name = "Enter your name.";
    if (!isEmail(email)) next.email = copy.authErrors["auth/invalid-email"];
    if (values.password.length < 6) next.password = isLogin ? copy.authErrors["auth/missing-password"] : copy.authErrors["auth/weak-password"];
    if (!isLogin && values.confirm !== values.password) next.confirm = copy.auth.passwordMismatch;
    if (!isLogin && !values.agree) next.agree = "Agree to the Terms and Privacy Policy to continue.";
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setBusy(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, values.password);
        app.toast(copy.auth.loginSuccess);
      } else {
        const credential = await createUserWithEmailAndPassword(auth, email, values.password);
        await updateProfile(credential.user, { displayName: name });
        saveUserProfile(credential.user, { name }).then(app.setProfile).catch(() => {});
        sendEmailVerification(credential.user).catch(() => {});
        app.refreshUser();
        app.toast(copy.auth.registerSuccess);
      }
      // The passwords, used, close with the screen.
      nav.back();
    } catch (error) {
      const message = authErrorMessage(error);
      setErrors({ form: message });
      // The reason is shown at the top of the form, which may be out of sight.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      AccessibilityInfo.announceForAccessibility(message);
    }
    setBusy(false);
  }

  async function reset() {
    const email = values.email.trim();
    if (!isEmail(email)) {
      showErrors({ email: copy.auth.resetNeedsEmail });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      app.toast(copy.auth.resetSent);
    } catch (error) {
      // Firebase does not say whether the account exists; neither do we.
      app.toast(error?.code === "auth/invalid-email" ? copy.authErrors["auth/invalid-email"] : copy.auth.resetSent);
    }
  }

  if (stale) return null;
  return (
    <Screen scrollRef={scrollRef}>
      <Image source={require("../../assets/logo.png")} style={styles.logo} accessibilityLabel="TopBuilder" />
      <Text style={type.h1} accessibilityRole="header">{isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}</Text>
      {errors.form ? <Notice icon="alert-circle-outline">{errors.form}</Notice> : null}
      {!isLogin ? <Field label={copy.auth.name} {...field("name")} onLayout={placeAt("name")} autoComplete="name" textContentType="name" maxLength={100} /> : null}
      <Field
        label={copy.auth.email}
        {...field("email")}
        onLayout={placeAt("email")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType={isLogin ? "username" : "emailAddress"}
      />
      <View onLayout={placeAt("password")}>
        <Field
          label={copy.auth.password}
          {...field("password")}
          hint={isLogin ? undefined : copy.auth.passwordHint}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={isLogin ? "current-password" : "new-password"}
          textContentType={isLogin ? "password" : "newPassword"}
        />
        <Pressable onPress={() => setVisible(!visible)} style={styles.eye} accessibilityRole="button" accessibilityLabel={visible ? copy.auth.hidePassword : copy.auth.showPassword}>
          <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={22} color={colors.ink} />
        </Pressable>
      </View>
      {isLogin ? (
        <LinkText onPress={reset}>{copy.auth.forgot}</LinkText>
      ) : (
        <>
          <Field label={copy.auth.confirmPassword} {...field("confirm")} onLayout={placeAt("confirm")} secureTextEntry={!visible} autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
          <Check
            small
            checked={values.agree}
            onToggle={() => {
              setAuthDraft((draft) => ({ ...draft, agree: !draft.agree }));
              setErrors((current) => ({ ...current, agree: undefined }));
            }}
            ref={inputOf("agree")}
            onLayout={placeAt("agree")}
            accessibilityHint={errors.agree}
          >
            <Text style={[type.small, { color: colors.ink }]}>
              {`${copy.auth.agreePrefix} `}
              <LegalLinks />
            </Text>
          </Check>
          {errors.agree ? <Text style={styles.errorText}>{errors.agree}</Text> : null}
        </>
      )}
      <Button block onPress={submit} busy={busy}>{busy ? copy.auth.working : isLogin ? copy.auth.login : copy.auth.register}</Button>
      <P>
        {`${isLogin ? copy.auth.noAccount : copy.auth.hasAccount} `}
        <LinkText inline onPress={() => nav.replace(isLogin ? "register" : "login")}>{isLogin ? copy.auth.freeSignup : copy.auth.login}</LinkText>
      </P>
      <Small>Google sign-in is not in the app yet. If you created your account with Google on topbuilderhome.com, keep using it there.</Small>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 8 },
  groupTitle: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.ink3, marginBottom: 4 },
  moreLink: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 50, borderBottomWidth: 1, borderBottomColor: colors.line },
  moreText: { fontFamily: fonts.medium, fontSize: 17, color: colors.ink },
  who: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 8 },
  avatar: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink },
  noticeTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  noticeText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink },
  empty: { gap: 14, alignItems: "flex-start", padding: 20, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.sheet },
  inquiryHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  status: { borderRadius: radius.sm, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 2, backgroundColor: colors.sheet, fontFamily: fonts.semibold, fontSize: 13, color: colors.ink2 },
  statusOk: { backgroundColor: colors.okWash, color: colors.ok },
  logo: { width: 165, height: 40, resizeMode: "contain" },
  eye: { position: "absolute", right: 4, top: 30, width: 44, height: 46, alignItems: "center", justifyContent: "center" },
  errorText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.danger },
  blocked: { gap: 10, padding: 18 },
  logOut: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  logOutText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.danger, textDecorationLine: "underline", textDecorationColor: colors.line2 },
});
