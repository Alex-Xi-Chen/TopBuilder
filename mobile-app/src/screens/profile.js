// Profile: the name of the account, which can be changed, its email and the way it signs in,
// which cannot, and its deletion.
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { deleteUser, getIdTokenResult, updateProfile } from "firebase/auth";
import { texts } from "../app-copy";
import { Field } from "../fields";
import { auth } from "../firebase";
import { deleteAccount, deletionCheck, moderationCopy, senderName } from "../moderation";
import { draftsKey } from "../review-writing";
import { authErrorMessage, deleteUserProfile, displayName, providerLabel, saveUserProfile, sendNow, stillSignedIn } from "../services";
import { removeKey } from "../storage";
import { account, messages } from "../stores";
import { useStore } from "../stores/use-store";
import { type } from "../theme";
import { ask, Button, Group, Heading, Nothing, Row, Screen, Text } from "../ui";
import { copy } from "../web/content";
import { LoggedOut } from "./account";

export function ProfileScreen() {
  const { ready, user, profile } = useStore(account.store);
  // The name as typed. Until something is, it is the account's (null), which can still change:
  // the account's record comes a moment after the sign-in. It is kept here, where it stays
  // while a sign-in that ended by itself has nothing to show.
  const [typed, setTyped] = useState(null);
  let page;
  if (!ready) page = <Nothing>{copy.account.loading}</Nothing>;
  else if (!user) page = <LoggedOut />;
  else page = <Profile user={user} profile={profile} typed={typed} setTyped={setTyped} />;
  return <Screen>{page}</Screen>;
}

function Profile({ user, profile, typed, setTyped }) {
  const { uid } = user;
  const navigation = useNavigation();
  const name = typed ?? displayName(user, profile);
  // Whether there is something to save: what has been typed is not what the account's record
  // has, or that could not be read.
  const isNew = typed !== null && typed.trim() !== profile?.name;
  const [error, setError] = useState("");
  // What is being done, one thing at a time, each shown on its own button: "save" (the name),
  // "check" (whether the account can be deleted, before the question) or "delete".
  const [doing, setDoing] = useState(null);
  const say = (text) => stillSignedIn(uid) && messages.say(text);

  async function save() {
    const clean = name.trim();
    if (!clean) {
      setError(texts.account.nameMissing);
      return;
    }
    setDoing("save");
    try {
      await updateProfile(user, { displayName: clean });
      account.setProfile(await saveUserProfile(user, { name: clean }));
      // What has been typed since then stays.
      setTyped((now) => (now === name ? null : now));
      say(copy.account.profileSaved);
    } catch {
      say(copy.errors.sendFailed);
    }
    setDoing(null);
  }

  // A token Firebase issues for the session of `current` now (a forced refresh),
  // for its claims: the server's own times (see deletionCheck in
  // moderation.js).
  const tokenClaims = (current) => () => getIdTokenResult(current, true).then((result) => result.claims);

  // What the check before the question, or the deletion, came to, other than a deleted account.
  function tell(result) {
    if (!stillSignedIn(uid)) return;
    if (result === "sign-in-again") messages.say(moderationCopy.signInAgain);
    else if (result === "not-sent") ask(moderationCopy.notDeleted, moderationCopy.notDeletedText);
  }

  // Asks first, only once a token Firebase issues now shows the account can be
  // deleted: when Firebase would refuse (see remove), or there is no
  // connection, the person is told so instead of being asked. remove checks
  // again, as the question can stay open for minutes. Who has left the page by
  // the time of an answer is neither asked nor told: the question could come in
  // the place of another one, with Delete where Log out was about to be pressed.
  async function confirmDelete() {
    const isHere = () => stillSignedIn(uid) && navigation.isFocused();
    setDoing("check");
    let check = null;
    try {
      check = await deletionCheck(tokenClaims(user));
    } catch (failure) {
      if (isHere()) messages.say(authErrorMessage(failure));
    }
    setDoing(null);
    if (!isHere()) return;
    if (check !== "ready") {
      tell(check);
      return;
    }
    ask(moderationCopy.deleteTitle, moderationCopy.deleteText, [
      { text: texts.question.cancel, style: "cancel" },
      { text: moderationCopy.delete, style: "destructive", onPress: remove },
    ]);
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
  //
  // It is the account that was asked about, or none: the question may have been open while
  // that sign-in ended and somebody else logged in. And the request goes out with the
  // sign-in of that moment, which has to be this account's too. Who has logged out by then
  // has deleted nothing; who does so later waits until it is over (`deleting`).
  async function remove() {
    if (!stillSignedIn(uid)) return;
    const current = auth.currentUser;
    let over = () => {};
    let stays = false; // whether the account is known to be still there
    setDoing("delete");
    try {
      const deletion = deleteAccount({
        user: current,
        tokenClaims: tokenClaims(current),
        send: async (message) => {
          if (!stillSignedIn(uid)) return false;
          over = account.deleting();
          return sendNow("contactMessages", { name: senderName(profile?.name || current.displayName), email: current.email || "", message });
        },
        deleteProfile: (signedIn) => deleteUserProfile(signedIn, deletion),
        deleteSignIn: (signedIn) => account.leave(() => deleteUser(signedIn)),
        forgetDrafts: (id) => removeKey(draftsKey(id)),
      });
      const result = await deletion;
      stays = result !== "deleted";
      if (stays) tell(result);
      else if (!auth.currentUser) messages.say(moderationCopy.deleted);
    } catch (failure) {
      // Once staff are asked only the end of the sign-in fails with this: it may have arrived
      // all the same, and only its answer been lost.
      stays = failure?.code !== "auth/network-request-failed";
      say(authErrorMessage(failure));
    } finally {
      setDoing(null);
      over(stays);
    }
  }

  return (
    <>
      <Field
        label={copy.account.name}
        value={name}
        onChangeText={(value) => {
          setTyped(value);
          setError("");
        }}
        error={error}
        maxLength={100}
        autoComplete="name"
        textContentType="name"
      />
      <Button block onPress={save} busy={doing === "save"} disabled={!isNew || !!doing}>{doing === "save" ? copy.auth.working : copy.account.saveProfile}</Button>
      <Group>
        <Row title={copy.account.email} detail={user.email || ""} />
        <Row title={copy.account.provider} detail={profile?.provider || providerLabel(user)} />
      </Group>
      <View style={styles.delete}>
        <Heading>{texts.account.delete}</Heading>
        <Text style={type.second}>{moderationCopy.deleteNote}</Text>
      </View>
      <Button block variant="secondary" danger icon="trash-outline" onPress={confirmDelete} busy={doing === "check" || doing === "delete"} disabled={!!doing}>
        {doing === "delete" ? moderationCopy.deleting : texts.account.delete}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  delete: { gap: 8, marginTop: 12 },
});
