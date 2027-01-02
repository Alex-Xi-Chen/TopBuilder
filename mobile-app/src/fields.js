// What a person fills in: a text field, rows to choose one from, and a tick. Each
// has its label where it stays, and an error that takes the place of the hint and is
// read out with it. (The stars are in review-parts.js.)
import React, { useContext } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useTextSize } from "./text-size";
import { colors, markSize, radius, type } from "./theme";
import { Beside, Icon, InGroup, lined, Pictured, rowLook, Text, WholeWords } from "./ui";

// A labelled text field. `inputRef` is its TextInput's ref (to focus it), and
// `onLayout` is its whole block's (to scroll to it). `button` stands in the field, at
// its right end, 44 points wide, such as the eye that shows a password.
// A large field (`multiline`) grows with its text and does not scroll by itself:
// only then does iOS scroll the page, when the keyboard would cover the line one
// types in.
export function Field({ label, hint, error, multiline, button, style, inputRef, onLayout, ...input }) {
  return (
    <View style={[styles.field, style]} onLayout={onLayout}>
      <Text style={type.label}>{label}</Text>
      <View>
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.ink3}
          style={[styles.input, multiline && styles.textarea, button && styles.withButton, error && styles.wrong, input.editable === false && styles.locked]}
          multiline={multiline}
          scrollEnabled={!multiline}
          textAlignVertical={multiline ? "top" : "center"}
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          {...input}
        />
        {button ? <View style={styles.button}>{button}</View> : null}
      </View>
      {error ? <FieldError>{error}</FieldError> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FieldError({ children }) {
  return (
    <View style={styles.error}>
      <Beside look={type.second}><Icon name="alert-circle" size={18} color={colors.danger} /></Beside>
      <Text style={styles.errorText}>{children}</Text>
    </View>
  );
}

// One of a few, as rows: `options` are { value, title, detail, left }, the picture
// `left` being for the eye only, and the one that is `value` has a check mark. For
// VoiceOver it is a group of radio buttons. Its focus can be moved to the group
// (through `ref`), and lands on the label, which then says the error as well.
export function ChoiceRows({ label, options, value, onChange, error, ...rest }) {
  return (
    <View {...rest} style={[styles.field, rest.style]}>
      <Text style={type.label} accessibilityLabel={error ? `${label}, ${error}` : undefined}>{label}</Text>
      <View style={[styles.choices, error && styles.wrong]} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {lined(options.map(({ value: own, title, detail, left }) => (
          <Pressable
            key={own}
            onPress={() => onChange(own)}
            accessibilityRole="radio"
            aria-checked={own === value}
            accessibilityLabel={[title, detail].filter(Boolean).join(", ")}
            style={rowLook}
          >
            <Pictured picture={left}>
              <WholeWords less={2 * 16 + 12 + 22} style={type.row}>{title}</WholeWords>
              {detail ? <Text style={type.second}>{detail}</Text> : null}
            </Pictured>
            <View style={styles.mark}>{own === value ? <Icon name="checkmark" size={22} color={colors.ink} /> : null}</View>
          </Pressable>
        )))}
      </View>
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}

// A tick with its words: a box in a form, or a row of a Group with a round mark, a
// thing to do, whose words turn grey once it is done. A press anywhere on it ticks,
// but for one on a link in the words. VoiceOver reads it all as one, with the error,
// and cannot reach such a link: so the whole gets a label then, and the links as
// actions (`rest`; see WriteReviewScreen). Whether it is ticked is given as
// aria-checked, which React Native passes on as accessibilityState and the web build
// as the attribute. The mark grows with the words, as a row's others do.
export function CheckRow({ checked, onToggle, error, children, style, ...rest }) {
  const row = useContext(InGroup);
  const fontScale = useTextSize();
  const size = markSize(24, fontScale);
  const mark = row ? [styles.circle, { borderRadius: size / 2 }, checked && styles.circleOn] : checked && styles.boxOn;
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      aria-checked={!!checked}
      accessibilityHint={rest.accessibilityLabel ? error : undefined}
      {...rest}
      style={({ pressed }) => [styles.tick, row && styles.tickRow, row && pressed && styles.pressed, style]}
    >
      <View style={styles.tickLine}>
        <Beside look={type.row}>
          <View style={[styles.box, { width: size, height: size }, mark, error && styles.wrong]}>
            {checked ? <Icon name={row ? "checkmark-sharp" : "checkmark"} size={markSize(18, fontScale)} color={colors.ink} /> : null}
          </View>
        </Beside>
        <View style={styles.words}>{typeof children === "string" ? <Text style={[type.row, row && checked && styles.done]}>{children}</Text> : children}</View>
      </View>
      {error ? <FieldError>{error}</FieldError> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  // Without a line height: with one, iOS puts the text of a single line too high.
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.paper,
    fontSize: type.row.fontSize,
    color: colors.ink,
  },
  textarea: { minHeight: 150 },
  withButton: { paddingRight: 52 },
  button: { position: "absolute", top: 0, bottom: 0, right: 4, width: 44, justifyContent: "center" },
  wrong: { borderColor: colors.danger },
  locked: { borderColor: colors.line, backgroundColor: colors.sheet, color: colors.ink3 },
  hint: type.second,
  error: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  errorText: { ...type.second, flex: 1, fontWeight: "600", color: colors.danger },
  choices: { borderWidth: 1, borderColor: colors.field, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.paper },
  pressed: { backgroundColor: colors.sheet },
  words: { flex: 1 },
  mark: { width: 22 },
  tick: { minHeight: 44, justifyContent: "center", gap: 6, paddingVertical: 8 },
  tickRow: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 12 },
  tickLine: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  box: { borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  boxOn: { backgroundColor: colors.brand },
  circle: { borderColor: colors.field },
  circleOn: { borderColor: colors.brand, backgroundColor: colors.brand },
  done: { color: colors.ink3 },
});
