import { Fonts, useColors } from "@/constants/theme";
import React from "react";
import { StyleProp, Text, TextStyle } from "react-native";

const kindOf = (char: string) =>
  /[0-9]/.test(char) ? "digit" : /[\p{L}\s]/u.test(char) ? "letter" : "symbol";

/** A password with its digits and symbols picked out in colour */
export function PasswordText({
  value,
  style,
}: {
  value: string;
  style?: StyleProp<TextStyle>;
}) {
  const colors = useColors();
  const ink = {
    letter: colors.text,
    digit: colors.digit,
    symbol: colors.symbol,
  };
  const runs: { kind: keyof typeof ink; text: string }[] = [];
  for (const char of value) {
    const kind = kindOf(char);
    const last = runs[runs.length - 1];
    if (last?.kind === kind) last.text += char;
    else runs.push({ kind, text: char });
  }

  return (
    <Text style={[{ fontFamily: Fonts.mono }, style]}>
      {runs.map((run, i) => (
        <Text key={i} style={{ color: ink[run.kind] }}>
          {run.text}
        </Text>
      ))}
    </Text>
  );
}
