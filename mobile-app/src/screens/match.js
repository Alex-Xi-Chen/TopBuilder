import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy } from "../web/content";
import { MATCH_ID, parsePostal, serviceKeys } from "../web/data";
import { useApp } from "../app-context";
import { sendDocument, displayName } from "../services";
import { colors, fonts, radius, type } from "../theme";
import { Actions, Button, Card, Field, FieldError, H2, LinkText, Notice, Options, P, PageHead, Screen, SidePanel, Small, Vignette } from "../ui";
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
});

function Stepper({ current }) {
  return (
    <View style={styles.stepper} accessibilityLabel={copy.match.stepOf(current, 3)}>
      {copy.match.stepNames.map((name, index) => {
        const number = index + 1;
        const status = number < current ? "done" : number === current ? "current" : "todo";
        return (
          <View key={name} style={styles.stepperItem}>
            <View style={[styles.stepperMark, status === "current" && styles.stepperCurrent, status === "done" && styles.stepperDone]}>
              {status === "done" ? <Ionicons name="checkmark" size={16} color={colors.paper} /> : <Text style={[styles.stepperNumber, status === "todo" && { color: colors.ink3 }]}>{number}</Text>}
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
      <LinkText onPress={() => nav.push("terms")}>{copy.auth.terms}</LinkText>
      {` ${copy.auth.and} `}
      <LinkText onPress={() => nav.push("privacy")}>{copy.auth.privacy}</LinkText>
    </>
  );
}

export function MatchScreen() {
  const app = useApp();
  const { match, setMatch } = app;
  const scrollRef = useRef(null);
  const [sending, setSending] = useState(false);
  const user = app.user;

  if (match.done) return <MatchDone />;

  const update = (patch) => setMatch((current) => ({ ...current, ...patch, errors: { ...current.errors, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) } }));
  const toTop = () => scrollRef.current?.scrollTo({ y: 0, animated: true });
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
      // Fill in what the account already knows; the person can change it.
      if (!match.name && user) patch.name = displayName(user, app.profile);
      if (!match.email && user?.email) patch.email = user.email;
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
    const label = (list, value) => list.find(([key]) => key === value)?.[1] || "";
    const details = [`Timeline: ${label(copy.match.timelines, final.timeline || "asap")}`];
    if (final.budget) details.push(`Budget: ${label(copy.match.budgets, final.budget)}`);
    setSending(true);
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
    setSending(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    setMatch({ ...newMatch(), done: { service: final.service, email: final.email } });
    app.requestsChanged();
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
                  style={[styles.choice, selected && styles.choiceSelected]}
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
            <LinkText onPress={() => app.nav.push("assistant")}>{copy.assistant.launcher}</LinkText>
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
        <H2 style={{ fontSize: 20, lineHeight: 25 }}>{copy.match.asideTitle}</H2>
        {copy.match.aside.map((text, index) => (
          <View key={text} style={styles.miniStep}>
            <Text style={styles.miniNumber}>{index + 1}</Text>
            <P style={{ flex: 1 }}>{text}</P>
          </View>
        ))}
      </SidePanel>
    </Screen>
  );
}

function MatchDone() {
  const app = useApp();
  const { nav, match, setMatch } = app;
  const { service, email } = match.done;
  const name = copy.services[service].toLowerCase();
  return (
    <Screen>
      <Card style={styles.doneCard}>
        <View style={styles.doneMark}><Ionicons name="checkmark" size={30} color={colors.ink} /></View>
        <Text style={type.h1} accessibilityRole="header">{copy.match.doneTitle}</Text>
        <Text style={type.lead}>{copy.match.done(name, email)}</Text>
        <H2 style={{ fontSize: 20, lineHeight: 25 }}>{copy.match.doneNext}</H2>
        <View style={{ gap: 12 }}>
          <Button block onPress={() => nav.openTab("checklists", { service })}>{copy.match.doneChecklist(name)}</Button>
          <Button block variant="secondary" onPress={() => nav.openTab("guides", { service })}>{copy.match.doneGuides(name)}</Button>
        </View>
        <Actions style={{ gap: 20 }}>
          {app.user ? <LinkText onPress={() => nav.openTab("account", { tab: "messages" })}>{copy.match.doneAccount}</LinkText> : null}
          <LinkText onPress={() => setMatch(newMatch())}>{copy.match.another}</LinkText>
        </Actions>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", justifyContent: "space-between", gap: 8, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  stepperItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepperMark: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.line2, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  stepperCurrent: { borderColor: colors.ink, backgroundColor: colors.brand },
  stepperDone: { borderColor: colors.ink, backgroundColor: colors.ink },
  stepperNumber: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  stepperName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  choice: { width: "48.3%", borderWidth: 1.5, borderColor: colors.line2, borderRadius: radius.lg, padding: 8, gap: 4, backgroundColor: colors.paper },
  choiceSelected: { borderColor: colors.ink, backgroundColor: colors.brandWash, borderWidth: 2 },
  choiceTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.ink, marginTop: 6 },
  choiceBlurb: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.ink3 },
  formActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 4 },
  miniStep: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  miniNumber: { width: 26, height: 26, borderRadius: 13, overflow: "hidden", textAlign: "center", lineHeight: 26, backgroundColor: colors.sheet, fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  doneCard: { gap: 18, marginTop: 12 },
  doneMark: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
