import { Moon } from "@/components/moon";
import { useColors } from "@/constants/theme";
import type { PasswordEntry } from "@/types/password";
import { isLogin } from "@/utils/health";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { View } from "react-native";

/** The password's moon for logins, and a symbol for cards and notes */
export function EntryIcon({
  entry,
  size,
}: {
  entry: PasswordEntry;
  size: number;
}) {
  const colors = useColors();
  if (isLogin(entry)) return <Moon password={entry.password} size={size} />;
  const card = entry.kind === "card";
  return (
    <View
      accessible
      accessibilityLabel={card ? "Card" : "Note"}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.sunken,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons
        name={card ? "card" : "document-text"}
        size={size * 0.52}
        color={colors.text}
      />
    </View>
  );
}
