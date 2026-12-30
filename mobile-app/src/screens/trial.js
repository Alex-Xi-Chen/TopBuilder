// Every new part in every state, for one run on the simulators. It goes again.
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ChoiceRows, CheckRow, Field } from "../fields";
import { success, tick as vibrate } from "../haptics";
import { messages } from "../stores";
import { colors, type } from "../theme";
import { Actions, Bar, Button, Group, Heading, Icon, LinkText, Notice, PageTitle, Progress, Row, Screen, SmallPrint, Tile, Tiles, Vignette } from "../ui";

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
