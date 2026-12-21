import { Txt } from "@/components/ui";
import { Fonts, useColors } from "@/constants/theme";
import { parseTotp, secondsLeft, totpCode } from "@/utils/totp";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

/** The current two-factor code, with the time it has left */
export function TotpRow({
  setup,
  onCopy,
}: {
  setup: string;
  onCopy: (code: string) => void;
}) {
  const colors = useColors();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const config = parseTotp(setup);
  if (!config) return null;
  const code = totpCode(config, now);
  const left = secondsLeft(config, now);
  const half = Math.ceil(code.length / 2);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Two-factor code ${code.split("").join(" ")}`}
      accessibilityHint="Copies it"
      onPress={() => onCopy(code)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.sunken, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={styles.top}>
        <View style={styles.fill}>
          <Txt variant="small" tone="textMuted">
            Two-factor code
          </Txt>
          <Text style={[styles.code, { color: colors.text }]}>
            {code.slice(0, half)} {code.slice(half)}
          </Text>
        </View>
        <Txt variant="small" tone={left <= 5 ? "danger" : "textMuted"}>
          {left} s
        </Txt>
        <Ionicons name="copy-outline" size={20} color={colors.textMuted} />
      </View>
      <View style={[styles.track, { backgroundColor: colors.line }]}>
        <View
          style={{
            height: 4,
            width: `${(left / config.period) * 100}%`,
            backgroundColor: left <= 5 ? colors.danger : colors.moonLit,
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: 20, padding: 18, gap: 12, marginBottom: 24 },
  top: { flexDirection: "row", alignItems: "center", gap: 14 },
  fill: { flex: 1 },
  code: { fontFamily: Fonts.mono, fontSize: 30, lineHeight: 38 },
  track: { height: 4, borderRadius: 2, overflow: "hidden" },
});
