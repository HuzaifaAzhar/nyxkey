import { useColors } from "@/constants/theme";
import { passwordStrength } from "@/utils/strength";
import React from "react";
import { View } from "react-native";

/**
 * Shows password strength as a phase of the moon: a sliver is weak, a full
 * moon is strong.
 */
export function Moon({ password, size }: { password: string; size: number }) {
  const colors = useColors();
  const { score, label } = passwordStrength(password);
  // Keep a sliver visible, so a very weak password doesn't look like no data
  const phase = Math.max(0.12, score);

  return (
    <View
      accessible
      accessibilityLabel={`${label} password`}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        backgroundColor: colors.moonDark,
      }}
    >
      {/* The lit half, then an ellipse that extends or covers it */}
      <View
        style={{
          position: "absolute",
          right: 0,
          width: size / 2,
          height: size,
          backgroundColor: colors.moonLit,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: phase > 0.5 ? colors.moonLit : colors.moonDark,
          transform: [{ scaleX: Math.max(0.001, Math.abs(phase * 2 - 1)) }],
        }}
      />
    </View>
  );
}
