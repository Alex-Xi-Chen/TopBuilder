import React, { useEffect, useMemo, useRef, useState } from "react";
import { Linking, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";
import { useApp } from "../app-context";
import { TourCard } from "./tour";
import { sendDocument, displayName } from "../services";
import { colors, fonts, radius, type } from "../theme";
import { Actions, Button, Card, Faq, Field, H2, H3, LinkText, MessageArt, Options, P, PageHead, Screen, SidePanel, Small, Steps } from "../ui";
import { LegalLinks } from "./match";
import { isEmail } from "./shared";

// Answers that differ in the app: the website's answer about the assistant
// describes where its button is on the website, and its answer about deleting
// an account does not know the app's Delete account.
const appAnswers = {
  assistant: "Yes. Choose Ask at the top of any screen. It answers questions from our guides, asks about your project the way a contractor would, and fills in your request for you to check and send. An AI model writes its answers, so check anything important with a professional.",
  delete: "In the app, go to Account → Profile → Delete account. Your sign-in and profile are deleted at once, and within 30 days we remove the reviews you wrote, the reviews about you, the records of your projects, any contractor profile, and your requests. You can also ask through the Contact page.",
};
const answer = (key) => (appAnswers[key] ? [copy.help.items[key][0], appAnswers[key]] : copy.help.items[key]);

export function HelpScreen() {
  const { nav } = useApp();
  const [queryText, setQuery] = useState("");
  // A search looks through the answers as the app shows them.
  const groups = useMemo(() => {
    const words = queryText.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (key) => words.every((word) => answer(key).join(" ").toLowerCase().includes(word));
    return copy.help.groups.map(([title, keys]) => [title, keys.filter(matches)]).filter(([, keys]) => keys.length);
  }, [queryText]);

  return (
    <Screen>
      <PageHead title={copy.help.title} lead={copy.help.lead} />
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.ink3} />
        <TextInput value={queryText} onChangeText={setQuery} placeholder={copy.help.search} placeholderTextColor={colors.ink3} style={styles.searchInput} accessibilityLabel={copy.help.search} autoCorrect={false} clearButtonMode="while-editing" />
      </View>
      {groups.length ? (
        groups.map(([title, keys]) => (
          <View key={title} style={{ gap: 6 }}>
            <H2 style={{ fontSize: 21 }}>{title}</H2>
            <Faq items={keys.map(answer)} />
          </View>
        ))
      ) : (
        <P>{copy.help.empty}</P>
      )}
      <SidePanel>
        <H3>{copy.help.contactTitle}</H3>
        <P>{copy.help.contactLead}</P>
        <Button onPress={() => nav.push("contact")}>{copy.help.contactButton}</Button>
      </SidePanel>
    </Screen>
  );
}

const statusTone = { open: colors.ok, try: colors.ok, demo: colors.line2, preview: colors.line2 };
const statusText = copy.how.statusText;

export function HowScreen() {
  const { nav } = useApp();
  const go = (target) => {
    const [route, id] = target.split("/");
    if (route === "guide") nav.push("guide", { id });
    else if (["guides", "checklists", "match"].includes(route)) nav.openTab(route);
    else nav.push(route);
  };
  return (
    <Screen>
      <PageHead title={copy.how.title} lead={copy.how.lead} />
      {copy.how.steps.map((step, index) => (
        <View key={step.id} style={styles.howStep}>
          <View style={styles.howHead}>
            <View style={styles.howNumber}><Text style={styles.howNumberText}>{index + 1}</Text></View>
            <H2 style={{ flex: 1, fontSize: 22 }}>{step.title}</H2>
          </View>
          {step.body.map((text) => <P key={text} style={{ color: colors.ink2 }}>{text}</P>)}
          {step.points ? (
            <View style={{ gap: 10 }}>
              {step.points.map((text) => (
                <View key={text} style={styles.point}>
                  <Ionicons name="checkmark" size={20} color={colors.ink} />
                  <P style={{ flex: 1 }}>{text}</P>
                </View>
              ))}
            </View>
          ) : null}
          {step.status.length ? (
            <View style={{ gap: 6 }}>
              {step.status.map(([name, standing]) => (
                <View key={name} style={styles.statusRow}>
                  <View style={[styles.dot, { backgroundColor: statusTone[standing] }]} />
                  <Text style={styles.statusText}>{`${name}: ${statusText[standing]}`}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {step.id === "plan" ? (
            <LinkText onPress={() => nav.push("assistant")}>{copy.assistant.launcher}</LinkText>
          ) : null}
          {step.id === "compare" ? <TourCard /> : null}
          {step.actions.length ? (
            <Actions>
              {step.actions.map(([label, target], actionIndex) => (
                <Button key={label} size="sm" variant={actionIndex === 0 ? "primary" : "secondary"} onPress={() => go(target)}>{label}</Button>
              ))}
            </Actions>
          ) : null}
        </View>
      ))}
      <Card style={{ backgroundColor: colors.sheet }}>
        <H2>{copy.how.closingTitle}</H2>
        <P>{copy.how.closingLead}</P>
        <Button onPress={() => nav.openTab("match")}>{copy.nav.match}</Button>
        <LinkText onPress={() => nav.push("pros")}>{copy.how.closingPros}</LinkText>
      </Card>
    </Screen>
  );
}

const emptyApplication = { company: "", contactName: "", email: "", phone: "", city: "", service: "home", intro: "" };

export function ProsScreen() {
  const app = useApp();
  const scrollRef = useRef(null);
  const [values, setValues] = useState(emptyApplication);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (key) => (value) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submit() {
    const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
    const next = {};
    ["company", "contactName", "phone", "city"].forEach((key) => {
      if (!clean[key]) next[key] = "Fill in this field.";
    });
    if (!isEmail(clean.email)) next.email = copy.authErrors["auth/invalid-email"];
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setBusy(true);
    const result = await sendDocument("contractorApplications", { ...clean, status: "new" });
    setBusy(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    setValues(emptyApplication);
    setSent(true);
    app.toast(copy.pros.submitted);
  }

  return (
    <Screen scrollRef={scrollRef}>
      <PageHead title={copy.pros.title} lead={copy.pros.lead} />
      <View style={{ gap: 18 }}>
        {copy.pros.benefits.map(([title, body]) => (
          <View key={title} style={styles.benefit}>
            <H3>{title}</H3>
            <P style={{ color: colors.ink2 }}>{body}</P>
          </View>
        ))}
      </View>
      <View style={styles.sheetBlock}>
        <H2>{copy.pros.stepsTitle}</H2>
        <Steps items={copy.pros.steps} />
      </View>
      <Card>
        <H2 style={{ fontSize: 22 }}>{copy.pros.formTitle}</H2>
        {sent ? (
          <View style={{ gap: 12 }}>
            <MessageArt />
            <P>{copy.pros.submitted}</P>
            <LinkText onPress={() => setSent(false)}>Send another application</LinkText>
          </View>
        ) : (
          <>
            <Field label={copy.pros.company} value={values.company} onChangeText={set("company")} error={errors.company} maxLength={120} textContentType="organizationName" />
            <Field label={copy.pros.contactName} value={values.contactName} onChangeText={set("contactName")} error={errors.contactName} maxLength={100} autoComplete="name" textContentType="name" />
            <Field label={copy.pros.email} value={values.email} onChangeText={set("email")} error={errors.email} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
            <Field label={copy.pros.phone} value={values.phone} onChangeText={set("phone")} error={errors.phone} maxLength={40} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
            <Field label={copy.pros.city} value={values.city} onChangeText={set("city")} error={errors.city} maxLength={80} textContentType="addressCity" />
            <Options label={copy.pros.service} options={serviceKeys.map((key) => [key, copy.services[key]])} value={values.service} onChange={set("service")} />
            <Field label={copy.pros.intro} hint={copy.pros.introHint} value={values.intro} onChangeText={set("intro")} multiline maxLength={2000} />
            <Small>
              {`${copy.pros.consent} `}
              <LegalLinks />.
            </Small>
            <Button onPress={submit} busy={busy}>{busy ? copy.pros.sending : copy.pros.submit}</Button>
          </>
        )}
      </Card>
      <View style={{ gap: 6 }}>
        <H2 style={{ fontSize: 21 }}>{copy.pros.faqTitle}</H2>
        <Faq items={copy.pros.faqKeys.map((key) => copy.help.items[key])} />
      </View>
    </Screen>
  );
}

export function AboutScreen() {
  const { nav } = useApp();
  return (
    <Screen>
      <PageHead title={copy.about.title} lead={copy.about.lead} />
      {copy.about.sections.map(([title, body]) => (
        <View key={title} style={{ gap: 8 }}>
          <H2 style={{ fontSize: 21 }}>{title}</H2>
          <P>{body}</P>
        </View>
      ))}
      <Card style={{ backgroundColor: colors.sheet }}>
        <P>{copy.about.contact}</P>
        <Button onPress={() => nav.push("contact")}>{copy.about.contactButton}</Button>
      </Card>
    </Screen>
  );
}

export function ReviewScreen() {
  const { nav } = useApp();
  return (
    <Screen>
      <PageHead title={copy.review.title} lead={copy.review.lead} />
      <Steps items={copy.review.steps} />
      <Card style={{ backgroundColor: colors.sheet }}>
        <P>{copy.review.after}</P>
        <LinkText onPress={() => nav.push("guide", { id: "contractor-estimates" })}>{copy.review.guideLink}</LinkText>
      </Card>
    </Screen>
  );
}

// The Contact form. What is typed is kept at app level (`contactDraft`, see
// App.js), so Ask, Back or another tab does not lose it: each field as typed,
// or, until it is, the name and email of the account signed in. Report on a
// review opens it with `params.message` (see useReportOrBlock), which takes
// the place of the message in the draft, once: the screen's params then
// forget it, so the screen drawn again (after Ask, say) keeps what was typed.
export function ContactScreen({ params }) {
  const app = useApp();
  const { nav, user, contactDraft, setContactDraft } = app;
  const scrollRef = useRef(null);
  const opening = typeof params?.message === "string" ? params.message : null;
  useEffect(() => {
    if (opening === null) return;
    setContactDraft((draft) => ({ ...draft, message: opening }));
    nav.setParams({ message: undefined });
  }, []);
  const values = {
    name: contactDraft.name ?? (user ? displayName(user, app.profile) : ""),
    email: contactDraft.email ?? (user?.email || ""),
    message: opening ?? contactDraft.message ?? "",
  };
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [doneEmail, setDoneEmail] = useState("");
  const set = (key) => (value) => {
    setContactDraft((draft) => ({ ...draft, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const mail = () => Linking.openURL(`mailto:${copy.contact.address}`);

  async function submit() {
    const clean = { name: values.name.trim(), email: values.email.trim(), message: values.message.trim() };
    const next = {};
    if (!clean.name) next.name = "Enter your name.";
    if (!isEmail(clean.email)) next.email = copy.authErrors["auth/invalid-email"];
    if (!clean.message) next.message = "Write your message.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setBusy(true);
    const result = await sendDocument("contactMessages", clean);
    setBusy(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    setDoneEmail(clean.email);
    // The message sent is cleared, and only it: a send can end after the
    // person has left this screen and the draft holds another message by
    // then (a report opened from a review, say), or one changed meanwhile.
    setContactDraft((draft) => ((draft.message ?? "").trim() === clean.message ? { ...draft, message: "" } : draft));
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  if (doneEmail) {
    return (
      <Screen>
        <Card style={{ gap: 18, marginTop: 12 }}>
          <MessageArt />
          <Text style={type.h1} accessibilityRole="header">{copy.contact.doneTitle}</Text>
          <Text style={type.lead}>{copy.contact.done(doneEmail)}</Text>
          <P>
            {`${copy.contact.doneNote} `}
            <LinkText onPress={mail}>{copy.contact.address}</LinkText>.
          </P>
          <H2 style={{ fontSize: 20 }}>{copy.contact.doneNext}</H2>
          <View style={{ gap: 12 }}>
            <Button block onPress={() => nav.openTab("guides")}>{copy.contact.doneGuides}</Button>
            <Button block variant="secondary" onPress={() => nav.openTab("checklists")}>{copy.contact.doneChecklists}</Button>
          </View>
          <LinkText onPress={() => setDoneEmail("")}>{copy.contact.another}</LinkText>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scrollRef={scrollRef}>
      <PageHead title={copy.contact.title} lead={copy.contact.lead}>
        <LinkText onPress={mail} style={{ alignSelf: "flex-start" }}>{copy.contact.address}</LinkText>
      </PageHead>
      <Card>
        <Field label={copy.contact.name} value={values.name} onChangeText={set("name")} error={errors.name} maxLength={100} autoComplete="name" textContentType="name" />
        <Field label={copy.contact.email} value={values.email} onChangeText={set("email")} error={errors.email} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <Field label={copy.contact.message} value={values.message} onChangeText={set("message")} error={errors.message} multiline maxLength={4000} />
        <Small>
          {`${copy.contact.consent} `}
          <LegalLinks />.
        </Small>
        <Button onPress={submit} busy={busy}>{busy ? copy.contact.sending : copy.contact.submit}</Button>
      </Card>
    </Screen>
  );
}

// The Privacy Policy describes the website. The app collects the same things,
// except that its ticks are kept on the phone, so a short note says how the
// app differs.
const appNote = {
  privacy: "This policy also covers the TopBuilder app. The app sends the same requests, applications, and messages as the website, to the same place, and its assistant works as the website's does. It keeps your checklist ticks and your sign-in on your phone, and uses no analytics or advertising.",
  terms: "These terms also apply when you use the TopBuilder app.",
};

export function LegalScreen({ route }) {
  const { nav } = useApp();
  const page = copy.legal[route];
  return (
    <Screen>
      <PageHead title={page.title} lead={page.lead}>
        <Small>{page.updated}</Small>
      </PageHead>
      <View style={styles.appNote}>
        <P>{appNote[route]}</P>
      </View>
      {page.sections.map(([heading, items]) => (
        <View key={heading} style={{ gap: 10 }}>
          <H2 style={{ fontSize: 21 }}>{heading}</H2>
          {items.length > 1 ? (
            items.map((item) => (
              <View key={item} style={styles.bullet}>
                <Text style={styles.bulletMark}>•</Text>
                <P style={{ flex: 1 }}>{item}</P>
              </View>
            ))
          ) : (
            <P>{items[0]}</P>
          )}
        </View>
      ))}
      <LinkText onPress={() => nav.push("contact")}>{copy.contact.title}</LinkText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderWidth: 1.5, borderColor: colors.field, borderRadius: radius.md, paddingHorizontal: 14 },
  searchInput: { flex: 1, minHeight: 48, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  howStep: { gap: 12, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  howHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  howNumber: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  howNumberText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink2 },
  benefit: { gap: 6, borderLeftWidth: 3, borderLeftColor: colors.brand, paddingLeft: 14 },
  sheetBlock: { gap: 16, marginHorizontal: -20, paddingHorizontal: 20, paddingVertical: 28, backgroundColor: colors.sheet },
  appNote: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.sheet, padding: 14 },
  bullet: { flexDirection: "row", gap: 10 },
  bulletMark: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 25, color: colors.ink },
});
