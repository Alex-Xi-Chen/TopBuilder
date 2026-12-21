import React, { useEffect, useMemo, useRef, useState } from "react";
import { Linking, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { copy } from "../web/content";
import { serviceKeys } from "../web/data";
import { useApp, WEBSITE } from "../app-context";
import { TourCard } from "./tour";
import { sendDocument, displayName } from "../services";
import { colors, fonts, radius, type } from "../theme";
import { Actions, Button, Card, Chip, Faq, Field, H2, H3, LinkText, MessageArt, moveFocusTo, Options, P, PageHead, Screen, SidePanel, Small, Steps } from "../ui";
import { LegalLinks } from "./match";
import { isEmail, showFieldErrors } from "./shared";

// Opens a web page or an email outside the app. Linking.openURL fails when
// nothing on the phone can (a work profile with no browser, or a phone with no
// email app): then the person is told, as the tap would otherwise do nothing.
function openOutside(url, toast) {
  Linking.openURL(url).catch(() => toast("This phone could not open that link."));
}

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

// How it works, as on the website (HowPage in src/main.js): the steps, with a
// chip for each at the top, "1. Plan" to "5. Review", that goes to it, and
// the public site's points where they differ from the demo's
// (copy.how.livePoints). `params.section`, a step's id, opens the screen at
// that step, as a link to "how/<step>" does on the website: Home's and a
// contractor profile's "How reviews work" and the assistant's links open it
// so. A step gone to is scrolled to the top, once the layout says where it
// is, and VoiceOver and TalkBack move to its heading, as the website moves
// the focus to it.
// The section is gone to once: then the params forget it. Only the top screen
// of a stack is drawn, so after a step's page, the tour, Ask or another tab
// this screen is drawn again, and it comes back where the person had scrolled
// to (`params.scrollY`, kept a moment after the screen stops moving and as a
// page or tab opens from here, see go), with the focus left alone, as Account
// and a contractor's profile do.
export function HowScreen({ params }) {
  const { nav } = useApp();
  const steps = copy.how.steps;
  const scrollRef = useRef(null);
  // Where each step is in the scroll view, and its heading, by the step's id;
  // the scroll view's height and its content's; the step to open at, until
  // it has been scrolled to; how far the screen is scrolled; and, drawn
  // again, the offset to go back to, until it has been.
  const places = useRef({});
  const heads = useRef({});
  const sizes = useRef({ view: 0, content: 0 });
  const opening = useRef(null);
  if (opening.current === null) opening.current = steps.some((step) => step.id === params?.section) ? params.section : "";
  const offset = useRef(params?.scrollY || 0);
  const restoring = useRef(!opening.current && offset.current > 0 ? offset.current : null);
  const keeping = useRef(null);
  useEffect(() => () => clearTimeout(keeping.current), []);
  function scrolled(event) {
    offset.current = event.nativeEvent.contentOffset.y;
    clearTimeout(keeping.current);
    keeping.current = setTimeout(() => nav.setParams({ scrollY: offset.current }), 300);
  }
  // Opens a step's page, a guide, the tour, Ask, or another tab, with the
  // place kept.
  const go = (target) => {
    clearTimeout(keeping.current);
    nav.setParams({ scrollY: offset.current });
    const [route, id] = target.split("/");
    if (route === "guide") nav.push("guide", { id });
    else if (["guides", "checklists", "match"].includes(route)) nav.openTab(route);
    else nav.push(route);
  };
  // The furthest the screen scrolls: the last steps cannot reach the top.
  const reachable = (y) => Math.min(y, Math.max(0, sizes.current.content - sizes.current.view));
  // Scrolls to a step, if the layout says where it is yet.
  function show(id, animated) {
    const y = places.current[id];
    const { view, content } = sizes.current;
    if (y === undefined || !view || !content) return false;
    offset.current = reachable(y);
    scrollRef.current?.scrollTo({ y: offset.current, animated });
    moveFocusTo(heads.current[id]);
    return true;
  }
  // Once the layout is known: the step to open at, after which the params
  // forget it; or, drawn again, back to where the screen was.
  function reach() {
    const { view, content } = sizes.current;
    if (opening.current) {
      if (!show(opening.current, false)) return;
      opening.current = "";
      nav.setParams({ section: undefined, scrollY: offset.current });
    } else if (restoring.current !== null && view && content) {
      scrollRef.current?.scrollTo({ y: reachable(restoring.current), animated: false });
      restoring.current = null;
    }
  }
  return (
    <Screen
      scrollRef={scrollRef}
      onScroll={scrolled}
      onScrollEndDrag={scrolled}
      onMomentumScrollEnd={scrolled}
      scrollEventThrottle={100}
      onLayout={(event) => {
        sizes.current.view = event.nativeEvent.layout.height;
        reach();
      }}
      onContentSizeChange={(width, height) => {
        sizes.current.content = height;
        reach();
      }}
    >
      <PageHead title={copy.how.title} lead={copy.how.lead} />
      {/* Named "Steps", as the website's row (a nav element there). The
          chips are 44 points tall, a whole touch target, as stand-alone links
          are. */}
      <View style={styles.howNav} role="navigation" accessibilityLabel={copy.how.contents}>
        {steps.map((step, index) => (
          <Chip key={step.id} style={styles.howChip} onPress={() => show(step.id, true)}>{`${index + 1}. ${step.short}`}</Chip>
        ))}
      </View>
      {steps.map((step, index) => {
        const points = copy.how.livePoints?.[step.id] || step.points;
        return (
          <View
            key={step.id}
            style={styles.howStep}
            onLayout={(event) => {
              places.current[step.id] = event.nativeEvent.layout.y;
              reach();
            }}
          >
            {/* Read as one heading: "5. Review each other". */}
            <View ref={(element) => { heads.current[step.id] = element; }} style={styles.howHead} accessible accessibilityRole="header" accessibilityLabel={`${index + 1}. ${step.title}`}>
              <View style={styles.howNumber}><Text style={styles.howNumberText}>{index + 1}</Text></View>
              <H2 style={{ flex: 1, fontSize: 22 }}>{step.title}</H2>
            </View>
            {step.body.map((text) => <P key={text} style={{ color: colors.ink2 }}>{text}</P>)}
            {points ? (
              <View style={{ gap: 10 }}>
                {points.map((text) => (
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
              <LinkText onPress={() => go("assistant")}>{copy.assistant.launcher}</LinkText>
            ) : null}
            {step.id === "compare" ? <TourCard onStart={() => go("tour")} /> : null}
            {step.actions.length ? (
              <Actions>
                {step.actions.map(([label, target], actionIndex) => (
                  // As on the website, only "2. Get matched"'s own button is
                  // primary; the steps' other buttons are secondary, so that
                  // Get matched, there and at the end, is the action that leads.
                  <Button key={label} size="sm" variant={step.id === "match" && actionIndex === 0 ? "primary" : "secondary"} onPress={() => go(target)}>{label}</Button>
                ))}
              </Actions>
            ) : null}
          </View>
        );
      })}
      <Card style={{ backgroundColor: colors.sheet }}>
        <H2>{copy.how.closingTitle}</H2>
        <P>{copy.how.closingLead}</P>
        <Button onPress={() => go("match")}>{copy.nav.match}</Button>
        <LinkText onPress={() => go("pros")}>{copy.how.closingPros}</LinkText>
      </Card>
    </Screen>
  );
}

const emptyApplication = { company: "", contactName: "", email: "", phone: "", city: "", service: "home", intro: "" };
// The fields checked before an application is sent, in the order shown.
const applicationChecked = ["company", "contactName", "email", "phone", "city"];

// The contractor application. What is typed is kept at app level
// (`prosDraft`, see App.js), as the Contact form's is, so that Ask, Back or
// another tab does not lose it. Sent with a field to fix, the form scrolls to
// the first and puts the cursor in it, and VoiceOver and TalkBack say how
// many fields need attention.
export function ProsScreen() {
  const app = useApp();
  const { prosDraft, setProsDraft } = app;
  const scrollRef = useRef(null);
  const values = { ...emptyApplication, ...prosDraft };
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // Where the form is in the screen and each field is in the form, and the
  // fields' inputs, by key.
  const formAt = useRef(0);
  const places = useRef({});
  const inputs = useRef({});
  const set = (key) => (value) => {
    setProsDraft((draft) => ({ ...draft, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const field = (key) => ({
    value: values[key],
    onChangeText: set(key),
    error: errors[key],
    inputRef: (element) => {
      inputs.current[key] = element;
    },
    onLayout: (event) => (places.current[key] = event.nativeEvent.layout.y),
  });

  async function submit() {
    const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
    const next = {};
    ["company", "contactName", "phone", "city"].forEach((key) => {
      if (!clean[key]) next[key] = "Fill in this field.";
    });
    if (!isEmail(clean.email)) next.email = copy.authErrors["auth/invalid-email"];
    if (Object.keys(next).length) {
      setErrors(next);
      showFieldErrors(next, applicationChecked, {
        scrollRef,
        placeOf: (key) => (places.current[key] === undefined ? undefined : formAt.current + places.current[key]),
        focus: (key) => inputs.current[key]?.focus(),
      });
      return;
    }
    setBusy(true);
    const result = await sendDocument("contractorApplications", { ...clean, status: "new" });
    setBusy(false);
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    // The application sent is cleared, unless it was changed while it was
    // being sent.
    setProsDraft((draft) => {
      const now = { ...emptyApplication, ...draft };
      return Object.keys(clean).every((key) => now[key].trim() === clean[key]) ? {} : draft;
    });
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
      <Card onLayout={(event) => (formAt.current = event.nativeEvent.layout.y)}>
        <H2 style={{ fontSize: 22 }}>{copy.pros.formTitle}</H2>
        {sent ? (
          <View style={{ gap: 12 }}>
            <MessageArt />
            <P>{copy.pros.submitted}</P>
            <LinkText onPress={() => setSent(false)}>Send another application</LinkText>
          </View>
        ) : (
          <>
            <Field label={copy.pros.company} {...field("company")} maxLength={120} textContentType="organizationName" />
            <Field label={copy.pros.contactName} {...field("contactName")} maxLength={100} autoComplete="name" textContentType="name" />
            <Field label={copy.pros.email} {...field("email")} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
            <Field label={copy.pros.phone} {...field("phone")} maxLength={40} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
            <Field label={copy.pros.city} {...field("city")} maxLength={80} textContentType="addressCity" />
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
  const mail = () => openOutside(`mailto:${copy.contact.address}`, app.toast);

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
            <LinkText inline onPress={mail}>{copy.contact.address}</LinkText>.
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
        <LinkText onPress={mail}>{copy.contact.address}</LinkText>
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
// except for what it keeps on the phone, so a short note says how the app
// differs. Both pages end with a link to their latest version on the website
// (`#privacy` and `#terms` there).
const appNote = {
  privacy: "This policy also covers the TopBuilder app. The app sends the same requests, applications, and messages as the website, to the same place, and its assistant works as the website's does. It keeps your checklist ticks and your sign-in on your phone, and uses no analytics or advertising. In the app, review drafts and the people you block are kept only on this phone. If you block someone while signed in, the app also lets us know, so that we can look into it.",
  terms: "These terms also apply when you use the TopBuilder app.",
};

export function LegalScreen({ route }) {
  const { nav, toast } = useApp();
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
      <View>
        <LinkText onPress={() => nav.push("contact")}>{copy.contact.title}</LinkText>
        <LinkText onPress={() => openOutside(`${WEBSITE}#${route}`, toast)}>The latest version is always at topbuilderhome.com.</LinkText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderWidth: 1.5, borderColor: colors.field, borderRadius: radius.md, paddingHorizontal: 14 },
  searchInput: { flex: 1, minHeight: 48, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  howStep: { gap: 12, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  howNav: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  howChip: { minHeight: 44 },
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
