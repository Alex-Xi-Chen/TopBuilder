import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { copy } from "../web/content";
import { MATCH_ID, parsePostal, serviceKeys } from "../web/data";
import { useApp } from "../app-context";
import { Field, FieldError } from "../fields";
import { labelIn } from "../format";
import { sendDocument, displayName } from "../services";
import { theseForms } from "../stores";
import { useTextSize } from "../text-size";
import { colors, LARGE_TEXT_SCALE, radius, type } from "../theme";
import { Actions, Button, Card, H2, Icon, LinkText, Notice, Options, P, PageHead, PageTitle, Screen, SidePanel, Small, Text, Vignette } from "../ui";
import { isEmail } from "./shared";

export const newMatch = (service = "") => ({
  step: 1,
  service,
  postal: "",
  timeline: "asap",
  description: "",
  budget: "",
  name: "",
  email: "",
  phone: "",
  errors: {},
  done: null,
  // Set when "Log in or create an account" on step 3 is pressed, or step 2 is
  // left while a sign-in is on its way, until the account signed in to has
  // filled in the name and email (see MatchScreen).
  signingIn: false,
});

// Read as one element, "Step 2 of 3: Details", not as the six words and
// numbers in it.
function Stepper({ current }) {
  const names = copy.match.stepNames;
  return (
    <View style={styles.stepper} accessible accessibilityLabel={`${copy.match.stepOf(current, names.length)}: ${names[current - 1]}`}>
      {copy.match.stepNames.map((name, index) => {
        const number = index + 1;
        const status = number < current ? "done" : number === current ? "current" : "todo";
        return (
          <View key={name} style={styles.stepperItem}>
            <View style={[styles.stepperMark, status === "current" && styles.stepperCurrent, status === "done" && styles.stepperDone]}>
              {status === "done" ? <Icon name="checkmark" size={16} color={colors.paper} /> : <Text style={[styles.stepperNumber, status === "todo" && { color: colors.ink3 }]} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{number}</Text>}
            </View>
            <Text style={[styles.stepperName, status === "todo" && { color: colors.ink3 }]}>{name}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function LegalLinks() {
  const { nav } = useApp();
  return (
    <>
      <LinkText inline onPress={() => nav.push("terms")}>{copy.auth.terms}</LinkText>
      {` ${copy.auth.and} `}
      <LinkText inline onPress={() => nav.push("privacy")}>{copy.auth.privacy}</LinkText>
    </>
  );
}

export function MatchScreen() {
  const app = useApp();
  const { match, setMatch } = app;
  const { width } = useWindowDimensions();
  const fontScale = useTextSize();
  const scrollRef = useRef(null);
  const [sending, setSending] = useState(false);
  const user = app.user;

  // Signed in from step 3, or while step 2 was left (see below): the account
  // fills in the name and email left empty, as it does on the way to step 3 when
  // signed in already. Only once the sign-in is complete (`busy`, see
  // AuthScreen): an account just made gets its name a moment after it is signed
  // in, wherever the person is then.
  const { busy } = app.authDraft;
  useEffect(() => {
    if (busy || !match.signingIn || !user) return;
    setMatch((current) => ({
      ...current,
      signingIn: false,
      name: current.name || displayName(user, app.profile),
      email: current.email || user.email || "",
      errors: { ...current.errors, name: undefined, email: undefined },
    }));
  }, [busy, match.signingIn, user]);

  if (match.done) return <MatchDone />;

  const update = (patch) => setMatch((current) => ({ ...current, ...patch, errors: { ...current.errors, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) } }));
  const toTop = () => scrollRef.current?.scrollToTop();
  const postal = parsePostal(match.postal);

  async function next() {
    const errors = {};
    const patch = {};
    if (match.step === 1) {
      if (!serviceKeys.includes(match.service)) errors.service = copy.match.errors.service;
      if (postal.invalid) errors.postal = copy.match.errors.postal;
      else patch.postal = postal.value;
    }
    if (match.step === 2) {
      patch.description = match.description.trim();
      if (patch.description.length < 10) errors.description = copy.match.errors.description;
      // Fill in what the account already knows; the person can change it. While
      // a sign-in is on its way, the effect above does it once that is complete.
      if (busy) {
        patch.signingIn = true;
      } else if (user) {
        patch.name = match.name || displayName(user, app.profile);
        patch.email = match.email || user.email || "";
      }
    }
    if (match.step === 3) {
      patch.name = match.name.trim();
      patch.email = match.email.trim();
      patch.phone = match.phone.trim();
      if (!patch.name) errors.name = "Enter your name.";
      if (!isEmail(patch.email)) errors.email = copy.authErrors["auth/invalid-email"];
    }
    if (Object.keys(errors).length) {
      setMatch((current) => ({ ...current, ...patch, errors }));
      if (errors.service) toTop();
      return;
    }
    if (match.step < 3) {
      setMatch((current) => ({ ...current, ...patch, errors: {}, step: current.step + 1 }));
      toTop();
      return;
    }
    const final = { ...match, ...patch };
    const details = [`Timeline: ${labelIn(copy.match.timelines, final.timeline || "asap")}`];
    if (final.budget) details.push(`Budget: ${labelIn(copy.match.budgets, final.budget)}`);
    setSending(true);
    const stillTheirs = theseForms();
    const result = await sendDocument("inquiries", {
      contractorId: MATCH_ID,
      contractorName: copy.match.contractorName,
      name: final.name,
      email: final.email,
      phone: final.phone || "",
      service: final.service,
      postal: final.postal || "",
      message: `${final.description}\n\n${details.join("\n")}`,
      status: "new",
    });
    // The list is to have it once it has arrived, now or later, also if its person has
    // logged out meanwhile: they may be back by then.
    if (result.ok) app.requestsChanged();
    else result.arrival?.then(() => app.requestsChanged(), () => {});
    if (!stillTheirs()) return;
    setSending(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    // `uid`: the account the request was sent from, if any; only that account
    // has it in its requests.
    setMatch({ ...newMatch(), done: { service: final.service, email: final.email, uid: user?.uid || null } });
    toTop();
  }

  let body = null;
  if (match.step === 1) {
    body = (
      <>
        <View style={{ gap: 12 }} accessibilityRole="radiogroup" accessibilityLabel={copy.match.serviceLegend}>
          <Text style={[type.label, { fontSize: 17 }]}>{copy.match.serviceLegend}</Text>
          {match.errors.service ? <FieldError>{match.errors.service}</FieldError> : null}
          <View style={styles.choiceGrid}>
            {serviceKeys.map((key) => {
              const selected = match.service === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => update({ service: key })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${copy.services[key]}. ${copy.serviceBlurb[key]}`}
                  // Half the line has no room for "Commercial" in large text.
                  style={[styles.choice, width < 270 * fontScale && styles.choiceLarge, selected && styles.choiceSelected]}
                >
                  <Vignette service={key} style={selected ? { backgroundColor: colors.brandWash } : null} />
                  <Text style={styles.choiceTitle}>{copy.services[key]}</Text>
                  <Text style={styles.choiceBlurb}>{copy.serviceBlurb[key]}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          label={copy.match.postal}
          hint={copy.match.postalHint}
          error={match.errors.postal}
          value={match.postal}
          onChangeText={(postalCode) => update({ postal: postalCode })}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          textContentType="postalCode"
          autoComplete="postal-code"
        />
        <Options label={copy.match.timeline} options={copy.match.timelines} value={match.timeline} onChange={(timeline) => update({ timeline })} />
      </>
    );
  } else if (match.step === 2) {
    body = (
      <>
        <Field
          label={copy.match.description}
          hint={copy.match.descriptionHint}
          error={match.errors.description}
          value={match.description}
          onChangeText={(description) => update({ description })}
          multiline
          maxLength={3500}
        />
        <Options label={copy.match.budget} options={copy.match.budgets} value={match.budget} onChange={(budget) => update({ budget })} />
      </>
    );
  } else {
    body = (
      <>
        {postal.fsa && !postal.inArea ? <Notice>{copy.match.outsideArea(postal.value)}</Notice> : null}
        {/* Signed out, a request is sent with no account, and no account can
            follow it later. Log in or Create account comes back here, to this
            step, with what was typed (the form is kept at app level). */}
        {app.authReady && !user ? (
          <LinkText
            onPress={() => {
              setMatch((current) => ({ ...current, signingIn: true }));
              app.nav.push("login");
            }}
          >
            {trackPrompt}
          </LinkText>
        ) : null}
        <Field
          label={copy.match.name}
          error={match.errors.name}
          value={match.name}
          onChangeText={(name) => update({ name })}
          autoComplete="name"
          textContentType="name"
          maxLength={100}
        />
        <Field
          label={copy.match.email}
          error={match.errors.email}
          value={match.email}
          onChangeText={(email) => update({ email })}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={200}
        />
        <Field label={copy.match.phone} value={match.phone} onChangeText={(phone) => update({ phone })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={40} />
        <Small>
          {`${copy.match.consent} `}
          <LegalLinks />.
        </Small>
      </>
    );
  }

  return (
    <Screen scrollRef={scrollRef}>
      <PageHead title={copy.match.title} lead={copy.match.lead} />
      <Card>
        <Stepper current={match.step} />
        {body}
        {match.step < 3 ? (
          <Small>
            {`${copy.assistant.matchPrompt} `}
            <LinkText inline onPress={() => app.nav.push("assistant")}>{copy.assistant.launcher}</LinkText>
          </Small>
        ) : null}
        <View style={styles.formActions}>
          {match.step > 1 ? (
            <Button variant="secondary" onPress={() => { setMatch((current) => ({ ...current, step: current.step - 1, errors: {} })); toTop(); }}>{copy.match.back}</Button>
          ) : <View />}
          <Button onPress={next} busy={sending}>{sending ? copy.match.sending : match.step < 3 ? copy.match.next : copy.match.submit}</Button>
        </View>
      </Card>
      <SidePanel>
        <H2>{copy.match.asideTitle}</H2>
        {copy.match.aside.map((text, index) => (
          <View key={text} style={styles.miniStep}>
            <View style={styles.miniNumber}><Text style={styles.miniNumberText} maxFontSizeMultiplier={LARGE_TEXT_SCALE}>{index + 1}</Text></View>
            <P style={{ flex: 1 }}>{text}</P>
          </View>
        ))}
      </SidePanel>
    </Screen>
  );
}

// The request form's own words, signed out (the website has no accounts in
// its request form).
const trackPrompt = "Log in or create an account to track this request";
const doneSignedOut = "With a free account you can follow your next requests and review your contractor after the job.";

// The request sent. Signed out, it says what an account is for, with Create
// account; "See your requests" shows only to the account that sent it, as no
// other has it in its requests.
function MatchDone() {
  const app = useApp();
  const { nav, match, setMatch } = app;
  const { service, email, uid } = match.done;
  const name = copy.services[service].toLowerCase();
  return (
    <Screen>
      <Card style={styles.doneCard}>
        <View style={styles.doneMark}><Icon name="checkmark" size={30} color={colors.ink} /></View>
        <PageTitle>{copy.match.doneTitle}</PageTitle>
        <Text style={type.lead}>{copy.match.done(name, email)}</Text>
        {app.authReady && !app.user ? (
          <View style={styles.doneAccount}>
            <P>{doneSignedOut}</P>
            <Button variant="secondary" onPress={() => nav.push("register")}>{copy.auth.freeSignup}</Button>
          </View>
        ) : null}
        <H2>{copy.match.doneNext}</H2>
        <View style={{ gap: 12 }}>
          <Button block onPress={() => nav.openTab("checklists", { service })}>{copy.match.doneChecklist(name)}</Button>
          <Button block variant="secondary" onPress={() => nav.openTab("guides", { service })}>{copy.match.doneGuides(name)}</Button>
        </View>
        <Actions style={{ columnGap: 20, rowGap: 0 }}>
          {uid && uid === app.user?.uid ? <LinkText onPress={() => nav.openTab("account", { tab: "requests" })}>{copy.match.doneAccount}</LinkText> : null}
          <LinkText onPress={() => setMatch(newMatch())}>{copy.match.another}</LinkText>
        </Actions>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  stepperItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepperMark: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.line2, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  stepperCurrent: { borderColor: colors.ink, backgroundColor: colors.brand },
  stepperDone: { borderColor: colors.ink, backgroundColor: colors.ink },
  stepperNumber: { fontWeight: "700", fontSize: 14, color: colors.ink },
  stepperName: { fontWeight: "600", fontSize: 15, color: colors.ink },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  choice: { width: "45%", flexGrow: 1, borderWidth: 1.5, borderColor: colors.line2, borderRadius: radius.lg, padding: 8, gap: 4, backgroundColor: colors.paper },
  choiceLarge: { width: "100%" },
  choiceSelected: { borderColor: colors.ink, backgroundColor: colors.brandWash, borderWidth: 2 },
  choiceTitle: { fontWeight: "600", fontSize: 15, lineHeight: 20, color: colors.ink, marginTop: 6 },
  choiceBlurb: { fontSize: 13, lineHeight: 18, color: colors.ink3 },
  // At the accessibility text sizes the two buttons no longer fit side by side: the second goes below.
  formActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 4 },
  miniStep: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  miniNumber: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.sheet },
  miniNumberText: { fontWeight: "700", fontSize: 14, color: colors.ink },
  doneCard: { gap: 18, marginTop: 12 },
  doneAccount: { gap: 12, alignItems: "flex-start", padding: 16, borderRadius: radius.md, backgroundColor: colors.sheet },
  doneMark: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
