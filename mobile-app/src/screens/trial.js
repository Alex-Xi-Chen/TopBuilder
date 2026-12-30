// Every new part in every state, for one run on the simulators. It goes again.
import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text as PlainText, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ChoiceRows, CheckRow, Field } from "../fields";
import { success, tick as vibrate } from "../haptics";
import { messages } from "../stores";
import { colors, type } from "../theme";
import { Actions, Bar, Button, Group, Heading, Icon, LinkText, Notice, PageTitle, Progress, Row, Screen, SmallPrint, Text, Tile, Tiles, Vignette } from "../ui";

const say = (text) => () => messages.say(text);
const types = [
  { value: "kitchen", title: "Kitchen remodel", detail: "New layout, cabinets, counters, and lighting." },
  { value: "commercial", title: "Commercial fit-out", detail: "Shops, offices, clinics, and restaurants." },
  { value: "other", title: "Something that is none of these and has a long name", detail: "" },
];

export function TrialScreen() {
  const [kind, setKind] = useState("");
  const [ticks, setTicks] = useState(["a"]);
  const [agreed, setAgreed] = useState(false);
  const [text, setText] = useState({ name: "", postal: "M5", message: "One line" });
  const toggle = (id) => () => setTicks((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]));
  const field = (name) => ({ value: text[name], onChangeText: (value) => setText((now) => ({ ...now, [name]: value })) });
  const tick = (id) => ({ checked: ticks.includes(id), onToggle: () => { vibrate(); toggle(id)(); } });
  return (
    <Screen wide>
      <Group title="To do" action={["See all 4", say("All four.")]}>
        <Row left={<Icon name="star-outline" size={22} color={colors.ink} />} title="Continue your request" detail="Kitchen remodel · step 2 of 3" onPress={say("To do.")} />
        <Row left={<Icon name="star-outline" size={22} color={colors.ink} />} title="A thing to do whose title takes more than one line" detail="It may not have reached us. Check it and send it again by Jan 10, 2027." onPress={say("To do.")} />
      </Group>
      <Group title="Your requests" action={["See all", say("Requests.")]}>
        <Row title="Kitchen remodel" value="Replied" detail="Sent Dec 23, 2026" onPress={say("A request.")} />
        <Row title="Home renovation in an old house" value="Quote received" detail="Sent Nov 2, 2026" onPress={say("A request.")} />
      </Group>
      <Group title="Your checklist" note="Your ticks are saved on this device.">
        <Row title="Kitchen checklist" value="5 of 18 done" detail="Next: Hold back the final payment until the list is complete" onPress={say("A checklist.")}>
          <Bar done={5} total={18} />
        </Row>
        <Row left={<Vignette service="bathroom" style={{ width: 64, borderRadius: 8 }} />} title="Bathroom" detail="Not started" onPress={say("A checklist.")}>
          <Bar done={0} total={18} />
        </Row>
      </Group>
      <Group title="Plan" action={["2 of 5"]}>
        <CheckRow {...tick("a")}>Measure the room and mark windows, doors, and the plumbing stack</CheckRow>
        <CheckRow {...tick("b")}>Set a budget</CheckRow>
      </Group>
      <Group>
        <Row title="Reviews" badge={2} label="Reviews, 2 reviews to write" onPress={say("Reviews.")} />
        <Row title="Profile" badge={100} label="Profile, 100" onPress={say("Profile.")} />
        <Row title="Contact us" opens={false} onPress={say("Contact.")} />
        <Row title="Log out" opens={false} danger onPress={say("Not logged out.")} />
      </Group>
      <Group title="By project">
        <Row title="Only words" value="Kitchen" />
      </Group>
      <Tiles>
        {["home", "kitchen", "bathroom", "basement", "addition"].map((service) => (
          <Tile key={service} service={service} detail="6 guides" onPress={say(service)} />
        ))}
      </Tiles>

      <PageTitle>Permit timelines homeowners should expect</PageTitle>
      <Heading>Accessibility in small commercial spaces</Heading>
      <Actions>
        <Button onPress={() => { success(); say("Main.")(); }}>Get matched</Button>
        <Button variant="secondary" icon="share-outline" onPress={say("Second.")}>Share</Button>
        <Button size="sm" variant="secondary" onPress={say("Small.")}>Small</Button>
        <Button variant="quiet" onPress={say("Quiet.")}>Quiet</Button>
        <Button disabled>Disabled</Button>
      </Actions>
      <Button block busy>Sending…</Button>
      <Button block onPress={say("If an account exists for that email, a reset link is on its way.")}>Say something that takes two lines</Button>
      <LinkText onPress={say("Link.")}>Not sure how to describe it? Ask the assistant</LinkText>
      <Progress done={5} total={18} label="Kitchen" />
      <Notice>Filled in from your conversation. Check it, then add how to reach you.</Notice>
      <Notice tone="ok" icon="checkmark-circle-outline">Saved.</Notice>
      <SmallPrint>General information, not advice about your particular building. Updated November 2026.</SmallPrint>

      <Heading>Fields</Heading>
      <Field label="Full name" {...field("name")} hint="As on your quotes." placeholder="A hint in the field" />
      <Field label="Postal code (optional)" {...field("postal")} error="Enter the first three characters or the whole code, for example M5V 2T6." />
      <Field label="Locked" value="Cannot be changed" editable={false} />
      <Field
        label="With a button"
        {...field("name")}
        button={<Pressable onPress={say("Shown.")} style={{ height: 44, alignItems: "center", justifyContent: "center" }} accessibilityRole="button" accessibilityLabel="Show"><Icon name="eye-outline" size={22} color={colors.ink} /></Pressable>}
      />
      <Field label="Describe the project" {...field("message")} multiline />
      <ChoiceRows
        label="What are you working on?"
        options={types.map((option) => ({ ...option, left: option.value === "other" ? null : <Vignette service={option.value} style={{ width: 72, borderRadius: 8 }} /> }))}
        value={kind}
        onChange={setKind}
        error={kind ? "" : "Choose a project type."}
      />
      <CheckRow
        checked={agreed}
        onToggle={() => setAgreed(!agreed)}
        error={agreed ? "" : "Please agree to the Terms first."}
        accessibilityLabel="I agree to the Terms, including the rules for reviews."
      >
        <Text style={type.row}>
          I agree to the <LinkText inline onPress={say("The Terms.")}>Terms</LinkText>, including the rules for reviews.
        </Text>
      </CheckRow>
      <View><SmallPrint>The end of the trial.</SmallPrint></View>
    </Screen>
  );
}

// How many texts and icons lose a line on this phone, with React Native's own Text and
// with the app's, at places where the first must on a 3x screen: two lines across point
// 2048, long texts from a third of a point, and icons in boxes in boxes. iOS says how many
// lines it has laid out in the text's final frame.
const THIRD = 1 / 3;
const long = [{ lines: 11, height: 25 }, { lines: 14, height: 22 }];
const CASES = [
  ...Array.from({ length: 30 }, (_, i) => ({ kind: 0, at: [1960 + 3 * i + THIRD], lines: 2, height: 25 })),
  ...Array.from({ length: 48 }, (_, i) => ({ kind: 1, at: [530 + 19 * (i >> 1) + THIRD], ...long[i % 2] })),
  ...Array.from({ length: 30 }, (_, i) => ({ kind: 2, at: [520 + 9 * i + THIRD, 260 + 7 * i + 2 * THIRD, 66 + 2 * i + 2 * THIRD], lines: 1, icon: 14 + 2 * (i % 7) })),
];
const KINDS = ["two lines", "long texts", "icons"];

function Place({ at: [top, ...deeper], left = 0, children }) {
  return <View style={{ position: "absolute", top, left }}>{deeper.length ? <Place at={deeper}>{children}</Place> : children}</View>;
}

export function LinesScreen() {
  const seen = useRef([{}, {}]).current;
  const [said, setSaid] = useState(["Counting…", ""]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSaid(
        seen.map((counts, who) => {
          const lost = KINDS.map((_, kind) => CASES.filter((one, index) => one.kind === kind && counts[index] < one.lines).length);
          const all = lost.reduce((sum, count) => sum + count, 0);
          const parts = KINDS.map((name, kind) => `${lost[kind]} of ${CASES.filter((one) => one.kind === kind).length} ${name}`).join(", ");
          return `${who ? "The app's own" : "React Native's"}: ${Object.keys(counts).length} counted, ${all} lost a line (${parts})`;
        }),
      );
    }, 6000);
    return () => clearTimeout(timer);
  }, [seen]);
  return (
    <ScrollView testID="screen-Lines" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ height: 2300 }}>
      {[0, 1].map((who) =>
        CASES.map(({ kind, at, lines, height, icon }, index) => {
          const [Words, Sign] = who ? [Text, Icon] : [PlainText, Ionicons];
          const count = ({ nativeEvent }) => {
            seen[who][index] = nativeEvent.lines.length;
          };
          return (
            <Place key={`${who}-${index}`} at={at} left={20 + who * 180 + kind * 50}>
              {icon ? (
                <Sign name="chevron-forward" size={icon} color={colors.ink} onTextLayout={count} />
              ) : (
                <Words style={{ fontSize: 10, lineHeight: height, color: who ? colors.ink : colors.danger }} onTextLayout={count}>
                  {Array.from({ length: lines }, (_, line) => line + 1).join("\n")}
                </Words>
              )}
            </Place>
          );
        }),
      )}
      <View style={{ position: "absolute", top: 20, left: 20, right: 20, gap: 12 }}>
        {said.map((line, who) => (
          <PlainText key={who} style={{ fontSize: 17 }} maxFontSizeMultiplier={1.2}>{line}</PlainText>
        ))}
      </View>
    </ScrollView>
  );
}
