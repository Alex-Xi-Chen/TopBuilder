// Account: who is signed in, the way to their requests, reviews and profile (each a page of
// its own), and the app's help and papers. Then the forms that sign somebody in, as in 1.2.0
// until Task 15 rebuilds them.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import appConfig from "../../app.json";
import { useApp } from "../app-context";
import { texts } from "../app-copy";
import { Field } from "../fields";
import { auth } from "../firebase";
import { addressToShow, initialOf, lostByLogOut } from "../format";
import { moderationCopy } from "../moderation";
import { open } from "../nav/open";
import { titles } from "../nav/routes";
import { toWrite } from "../review-parts";
import { useReviews } from "../reviews-store";
import { authErrorMessage, displayName, providerLabel, saveUserProfile, stillSignedIn } from "../services";
import { account, messages, unsent } from "../stores";
import { useStore } from "../stores/use-store";
import { versionLine } from "../test-build";
import { useTextSize } from "../text-size";
import { colors, type } from "../theme";
import { Actions, ask, Button, Check, Group, Heading, Icon, LinkText, Loading, moveFocusTo, Notice, Nothing, P, PageTitle, Pictured, Row, Screen, Small, SmallPrint, Text, usePull, WholeWords } from "../ui";
import { copy } from "../web/content";
import { LegalLinks } from "./match";
import { isEmail, showFieldErrors } from "./shared";

export function AccountScreen() {
  const { ready, user, profile } = useStore(account.store);
  const { reviewsWaiting, reloadReviews } = useReviews();
  const refreshControl = usePull(() => reloadReviews({ quiet: true, asked: true }));
  return (
    <Screen wide contentStyle={styles.page} refreshControl={refreshControl}>
      {!ready ? <Group><Loading>{copy.account.loading}</Loading></Group> : null}
      {ready && !user ? (
        <>
          <Text style={type.body}>{texts.account.lead}</Text>
          <View style={styles.buttons}>
            <Button block onPress={() => open.logIn()}>{copy.auth.login}</Button>
            <Button block variant="secondary" onPress={() => open.createAccount()}>{copy.auth.freeSignup}</Button>
          </View>
        </>
      ) : null}
      {user ? (
        <>
          <Group>
            <Person user={user} name={displayName(user, profile)} />
          </Group>
          {!user.emailVerified && providerLabel(user) !== "Google" ? <VerifyEmail user={user} /> : null}
          <Group>
            <Row title={titles.Requests} onPress={() => open.requests()} />
            <Row title={titles.Reviews} badge={reviewsWaiting} label={reviewsWaiting ? `${titles.Reviews}, ${toWrite(reviewsWaiting)}` : undefined} onPress={() => open.reviews()} />
            <Row title={titles.Profile} onPress={() => open.profile()} />
          </Group>
        </>
      ) : null}
      <BlockedPeople />
      <Group title={texts.account.help}>
        <Row title={titles.Help} onPress={() => open.help()} />
        <Row title={titles.How} onPress={() => open.how()} />
        <Row title={titles.Contact} opens={false} onPress={() => open.contact()} />
      </Group>
      <Group title={texts.account.contractors}>
        <Row title={titles.ForContractors} onPress={() => open.forContractors()} />
        <Row title={titles.HowWeReview} onPress={() => open.howWeReview()} />
      </Group>
      <Group title={texts.account.about}>
        <Row title={titles.About} onPress={() => open.about()} />
        <Row title={titles.Privacy} onPress={() => open.privacy()} />
        <Row title={titles.Terms} onPress={() => open.terms()} />
      </Group>
      {user ? (
        <Group>
          <Row title={copy.account.signOut} danger opens={false} onPress={() => askToLogOut(user.uid)} />
        </Group>
      ) : null}
      <SmallPrint style={styles.version}>{versionLine(appConfig.expo.version)}</SmallPrint>
    </Screen>
  );
}

// In the place of Your requests, Reviews and Profile, which are nobody's while nobody is
// signed in: a page that was open as a sign-in ended by itself, say. Logged in from here, one
// is back on that page.
export function LoggedOut() {
  return <Nothing action={[copy.auth.login, () => open.logIn()]}>{texts.account.loggedOut}</Nothing>;
}

// Their own picture, or the first letter of their name. An email address breaks nowhere but after
// its "@" and its dots, and grows with the phone's text size only as far as the longest part
// between them fits on a line. Beside the picture one of some 25 letters needs a window 300
// points wide, times that size, to stand on one line. So on every phone large text stands
// beneath the picture, where it has the whole line, and on an iPad beside it.
const AVATAR = 60;
function Person({ user, name }) {
  const beneath = useWindowDimensions().width < 300 * useTextSize();
  const beside = beneath ? 0 : AVATAR + 12;
  const picture = user.photoURL ? (
    <Image source={{ uri: user.photoURL }} style={styles.avatar} />
  ) : (
    <View style={styles.avatar}>
      <Text style={styles.initial} maxFontSizeMultiplier={1.6}>{initialOf(name)}</Text>
    </View>
  );
  return (
    <View style={styles.person}>
      <Pictured picture={picture} beneath={beneath}>
        <Heading beside={beside}>{name}</Heading>
        {user.email ? <WholeWords less={2 * 16 + beside} accessibilityLabel={user.email} style={type.second}>{addressToShow(user.email)}</WholeWords> : null}
      </Pictured>
    </View>
  );
}

// For an email that is not verified yet. The link in it is opened in a browser, and nobody
// tells the app: the person does, with the second button.
function VerifyEmail({ user }) {
  const [busy, setBusy] = useState(false);
  const run = (action) => async () => {
    const say = (text) => stillSignedIn(user.uid) && messages.say(text);
    setBusy(true);
    await action().then(say, (error) => say(authErrorMessage(error)));
    setBusy(false);
  };
  const resend = run(async () => {
    await sendEmailVerification(user);
    return copy.account.verifySent;
  });
  const look = run(async () => {
    await user.reload();
    account.refresh();
    return user.emailVerified ? copy.account.verifyDone : copy.account.verifyPending;
  });
  return (
    <Notice icon="mail-outline">
      <View style={styles.verify}>
        <Text style={styles.verifyTitle}>{copy.account.verifyTitle}</Text>
        <Text style={styles.verifyText}>{copy.account.verifyCopy}</Text>
        <Actions>
          <Button size="sm" variant="secondary" onPress={resend} disabled={busy}>{copy.account.verifyResend}</Button>
          <Button size="sm" variant="secondary" onPress={look} disabled={busy}>{copy.account.verifyRefresh}</Button>
        </Actions>
      </View>
    </Notice>
  );
}

// The people blocked on this phone (see moderation.js), if there are any, and the way to see
// their reviews again. Signed in or not: blocking works signed out, and the list is the
// phone's. It goes once everyone is unblocked, and the message says that it is done.
function BlockedPeople() {
  const { blocked, unblockAll } = useReviews();
  if (!blocked.length) return null;
  const confirm = () =>
    ask(moderationCopy.unblockTitle, moderationCopy.unblockText, [
      { text: texts.question.cancel, style: "cancel" },
      {
        text: moderationCopy.unblockAll,
        onPress: () => {
          unblockAll();
          messages.say(moderationCopy.unblockedToast);
        },
      },
    ]);
  return (
    <Group title={moderationCopy.blockedPeople(blocked.length)} note={moderationCopy.blockedNote}>
      <Row title={moderationCopy.unblockAll} opens={false} onPress={confirm} />
    </Group>
  );
}

// One press would end the session. What goes with it see in stores/index.js; what of that is
// kept nowhere the question names. Once staff have been asked to delete the account, that is
// done first (`deleting` in stores/account.js). If it comes to nothing its person is logged
// out all the same, and has to know that the account is still there. Where nobody knows that,
// the message stays that says what went wrong: "Logged out." would take its place at once.
function askToLogOut(uid) {
  const logOut = async () => {
    if (!stillSignedIn(uid)) return;
    const deletion = account.deletion();
    let words = copy.auth.logoutSuccess;
    if (deletion) {
      messages.say(moderationCopy.deleting, deletion);
      words = (await deletion) ? moderationCopy.notDeleted : "";
      if (!stillSignedIn(uid)) return;
    }
    account.leave(() => signOut(auth)).then(
      () => words && messages.say(words),
      () => messages.say(copy.errors.generic),
    );
  };
  ask(texts.account.logOutTitle, lostByLogOut(unsent()), [
    { text: texts.question.cancel, style: "cancel" },
    { text: copy.account.signOut, style: "destructive", onPress: logOut },
  ]);
}

// The fields of the two forms, in the order shown: those checked before an
// account is signed in to or made.
const loginChecked = ["email", "password"];
const registerChecked = ["name", "email", "password", "confirm", "agree"];

// Log in and Create account. The name, email and Terms tick are kept at app
// level (`authDraft`, see App.js), shared by the two, so that Back or Close
// does not lose them and the email typed in one is there in the other. There
// too: whether a sign-in is on its way (`busy`) and why the last one failed
// (`failed`), as the form can be closed, or the other one take its place, before
// it ends. The passwords are kept only here, with the page they were typed in:
// they last while it lies under the Terms, and go with it (Back, Close, the
// switch between Log in and Create account, a sign-in). A password left in a
// page given up on is not filled in the next one, where whoever opens it could
// show it, and the two pages never pass one to the other.
// Sent with a field to fix, the form scrolls to the first and focuses it, and
// VoiceOver and TalkBack say how many fields need attention; a sign-in that
// fails says why, at the top of the form that is open by then, until the next
// change or try. Signed in, it goes back to where it was opened: Account, or
// the request form's step 3 (see MatchScreen).
export function AuthScreen({ route }) {
  const app = useApp();
  const { nav, authDraft, setAuthDraft } = app;
  const isLogin = route.name === "LogIn";
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const values = { name: "", email: "", agree: false, ...authDraft, ...passwords };
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState({});
  const { busy = false, failed = "" } = authDraft;
  const keep = (patch) => setAuthDraft((draft) => ({ ...draft, ...patch }));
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
    if (key in passwords) setPasswords((current) => ({ ...current, [key]: value }));
    keep(key in passwords ? { failed: "" } : { [key]: value, failed: "" });
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const field = (key) => ({ value: values[key], onChangeText: set(key), error: errors[key], inputRef: inputOf(key) });

  // The sign-in is complete: the page goes, and the passwords with it, also when
  // it was the other of the two that sent it. A page closed or left in the
  // meantime is not there any more, and nothing that is open by then moves.
  useEffect(() => {
    if (app.user && !busy) nav.back();
  }, [app.user, busy, nav]);

  // The reason is shown at the top of the form, which may be out of sight.
  useEffect(() => {
    if (failed) scrollRef.current?.scrollToTop();
  }, [failed]);

  function showErrors(next) {
    keep({ failed: "" });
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
    let reason = "";
    keep({ busy: true, failed: "" });
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, values.password);
        app.toast(copy.auth.loginSuccess);
      } else {
        const credential = await createUserWithEmailAndPassword(auth, email, values.password);
        // The account is there even if its name could not be set: that can be
        // put right in Profile.
        await updateProfile(credential.user, { displayName: name }).catch(() => {});
        // Its record, read at the sign-in, may have come with the email's name in
        // place of this one, which the form beneath is about to take over.
        app.setProfile({ uid: credential.user.uid, name });
        saveUserProfile(credential.user, { name }).then(app.setProfile).catch(() => {});
        sendEmailVerification(credential.user).catch(() => {});
        app.refreshUser();
        // By now the person may have logged out again, and somebody else be there.
        if (auth.currentUser?.uid === credential.user.uid) app.toast(copy.auth.registerSuccess);
      }
    } catch (error) {
      reason = authErrorMessage(error);
      AccessibilityInfo.announceForAccessibility(reason);
    }
    keep({ busy: false, failed: reason });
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

  // To the other of the two. A reason that was read here stays behind.
  function change() {
    keep({ failed: "" });
    nav.replace(isLogin ? "register" : "login");
  }

  return (
    <Screen scrollRef={scrollRef}>
      <Image source={require("../../assets/logo.png")} style={styles.logo} accessibilityLabel="TopBuilder" />
      <PageTitle>{isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}</PageTitle>
      {failed ? <Notice icon="alert-circle-outline">{failed}</Notice> : null}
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
      <Field
        label={copy.auth.password}
        {...field("password")}
        onLayout={placeAt("password")}
        hint={isLogin ? undefined : copy.auth.passwordHint}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isLogin ? "current-password" : "new-password"}
        textContentType={isLogin ? "password" : "newPassword"}
        button={
          <Pressable onPress={() => setVisible(!visible)} style={styles.eye} accessibilityRole="button" accessibilityLabel={visible ? copy.auth.hidePassword : copy.auth.showPassword}>
            <Icon name={visible ? "eye-off-outline" : "eye-outline"} size={22} color={colors.ink} />
          </Pressable>
        }
      />
      {isLogin ? (
        <LinkText onPress={reset}>{copy.auth.forgot}</LinkText>
      ) : (
        <>
          <Field label={copy.auth.confirmPassword} {...field("confirm")} onLayout={placeAt("confirm")} secureTextEntry={!visible} autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
          <Check
            small
            checked={values.agree}
            onToggle={() => set("agree")(!values.agree)}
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
        <LinkText inline onPress={change}>{isLogin ? copy.auth.freeSignup : copy.auth.login}</LinkText>
      </P>
      <Small>Google sign-in is not in the app yet. If you created your account with Google on topbuilderhome.com, keep using it there.</Small>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 24 },
  buttons: { gap: 12 },
  person: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12 },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  initial: { fontWeight: "700", fontSize: 24, lineHeight: 30, color: colors.ink },
  verify: { gap: 10 },
  verifyTitle: { ...type.row, fontWeight: "600" },
  verifyText: { ...type.second, color: colors.ink },
  version: { textAlign: "center" },

  // For the forms of 1.2.0.
  logo: { width: 165, height: 40, resizeMode: "contain" },
  eye: { height: 44, alignItems: "center", justifyContent: "center" },
  errorText: { fontWeight: "600", fontSize: 15, color: colors.danger },
});
