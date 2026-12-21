import { Fonts, useColors } from "@/constants/theme";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewStyle,
} from "react-native";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const variants = StyleSheet.create({
  title: {
    fontFamily: Fonts.bold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  heading: { fontFamily: Fonts.bold, fontSize: 20, lineHeight: 26 },
  item: { fontFamily: Fonts.semibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: Fonts.regular, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: Fonts.regular, fontSize: 15, lineHeight: 20 },
});

export function Txt({
  variant = "body",
  tone = "text",
  style,
  ...props
}: TextProps & {
  variant?: keyof typeof variants;
  tone?: "text" | "textMuted" | "danger" | "link";
}) {
  const colors = useColors();
  return (
    <Text
      style={[variants[variant], { color: colors[tone] }, style]}
      {...props}
    />
  );
}

type ButtonBase = Omit<PressableProps, "style" | "children"> & {
  label: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  icon,
  quiet = false,
  style,
  disabled,
  ...props
}: ButtonBase & { icon?: IconName; quiet?: boolean }) {
  const colors = useColors();
  const ink = quiet ? colors.text : colors.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: quiet ? colors.sunken : colors.accent,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}
      {...props}
    >
      {icon && <Ionicons name={icon} size={20} color={ink} />}
      <Text style={[styles.buttonLabel, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  color,
  style,
  disabled,
  ...props
}: ButtonBase & { icon: IconName | "face-recognition"; color?: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        { opacity: disabled ? 0.35 : pressed ? 0.5 : 1 },
        style,
      ]}
      {...props}
    >
      {icon === "face-recognition" ? (
        <MaterialCommunityIcons
          name={icon}
          size={24}
          color={color ?? colors.text}
        />
      ) : (
        <Ionicons name={icon} size={24} color={color ?? colors.text} />
      )}
    </Pressable>
  );
}

/** A row of choices where one is always selected */
export function Segments<T>({
  options,
  value,
  onChange,
  style,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <View
      style={[styles.segments, { backgroundColor: colors.sunken }, style]}
      accessibilityRole="radiogroup"
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, on && { backgroundColor: colors.text }]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.segmentLabel,
                { color: on ? colors.background : colors.text },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A labelled text field. Secret fields get a show and hide button. */
export function Field({
  label,
  secret = false,
  style,
  inputRef,
  ...props
}: Omit<TextInputProps, "style" | "onFocus" | "onBlur"> & {
  label: string;
  secret?: boolean;
  style?: StyleProp<ViewStyle>;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={style}>
      <Txt variant="small" tone="textMuted" style={styles.fieldLabel}>
        {label}
      </Txt>
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.raised,
            borderColor: focused ? colors.link : colors.line,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.link}
          secureTextEntry={secret && !shown}
          {...(secret && {
            autoCapitalize: "none" as const,
            autoCorrect: false,
            spellCheck: false,
          })}
          {...props}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: secret && shown ? Fonts.mono : Fonts.regular,
            },
            props.multiline && styles.multiline,
          ]}
        />
        {secret && (
          <IconButton
            icon={shown ? "eye-off-outline" : "eye-outline"}
            label={shown ? "Hide password" : "Show password"}
            color={colors.textMuted}
            onPress={() => setShown(!shown)}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    borderRadius: 28,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  buttonLabel: { fontFamily: Fonts.semibold, fontSize: 18 },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  segments: { flexDirection: "row", borderRadius: 24, padding: 4 },
  segment: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: { fontFamily: Fonts.semibold, fontSize: 16 },
  fieldLabel: { marginBottom: 6 },
  field: {
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 4,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
  },
  multiline: { minHeight: 104, textAlignVertical: "top" },
});
