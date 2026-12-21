import { Moon } from "@/components/moon";
import { PasswordText } from "@/components/password-text";
import { useToast } from "@/components/toast";
import { Button, IconButton, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useVault } from "@/contexts/vault-context";
import { CLIPBOARD_CLEAR_SECONDS, copySecret } from "@/utils/clipboard";
import { passwordStrength } from "@/utils/strength";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ADVICE = {
  Weak: "Weak and easy to guess. Edit this login to generate a new one.",
  Fair: "Fair. A longer password would be harder to guess.",
  Strong: "Strong password",
};

export default function LoginScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, remove } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [shown, setShown] = useState(false);

  const entry = entries?.find((e) => e.id === id);
  // Empty for a moment while a deleted login's screen closes
  if (!entry) return null;

  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    toast(`${label} copied`);
  };

  const copyPassword = async () => {
    await copySecret(entry.password);
    toast(`Password copied for ${CLIPBOARD_CLEAR_SECONDS} seconds`);
  };

  const deleteLogin = async () => {
    try {
      await remove(entry.id);
      router.back();
      toast(`${entry.title} deleted`);
    } catch {
      Alert.alert(
        "The login wasn't deleted",
        "Your vault couldn't be saved. Try again.",
      );
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      `Delete ${entry.title}?`,
      "This permanently removes the login from your vault.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: deleteLogin },
      ],
    );

  const details = [
    { label: "Username", value: entry.username },
    { label: "Website", value: entry.website },
    { label: "Category", value: entry.category },
    { label: "Notes", value: entry.notes },
  ];

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon="arrow-back"
          label="Back"
          onPress={() => router.back()}
        />
        <View style={styles.fill} />
        <IconButton
          icon="trash-outline"
          label="Delete login"
          color={colors.danger}
          onPress={confirmDelete}
        />
        <IconButton
          icon="create-outline"
          label="Edit login"
          onPress={() =>
            router.push({ pathname: "/login/edit", params: { id: entry.id } })
          }
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="title" accessibilityRole="header">
          {entry.title}
        </Txt>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? "Hide password" : "Show password"}
          onPress={() => setShown(!shown)}
          style={styles.password}
        >
          {shown ? (
            <PasswordText value={entry.password} style={styles.passwordText} />
          ) : (
            <Txt style={styles.mask}>••••••••••</Txt>
          )}
          <View style={styles.reveal}>
            <Ionicons
              name={shown ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.link}
            />
            <Txt variant="small" tone="link">
              {shown ? "Hide password" : "Show password"}
            </Txt>
          </View>
        </Pressable>

        <View style={styles.strength}>
          <Moon password={entry.password} size={26} />
          <Txt variant="small" tone="textMuted" style={styles.fill}>
            {ADVICE[passwordStrength(entry.password).label]}
          </Txt>
        </View>

        {details.map(
          ({ label, value }) =>
            !!value && (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityHint="Copies it"
                onPress={() => copy(label, value)}
                style={({ pressed }) => [
                  styles.detail,
                  {
                    borderTopColor: colors.line,
                    backgroundColor: pressed ? colors.sunken : "transparent",
                  },
                ]}
              >
                <View style={styles.fill}>
                  <Txt variant="small" tone="textMuted">
                    {label}
                  </Txt>
                  <Txt>{value}</Txt>
                </View>
                <Ionicons
                  name="copy-outline"
                  size={20}
                  color={colors.textMuted}
                />
              </Pressable>
            ),
        )}
      </ScrollView>

      <View
        style={[
          styles.dock,
          { paddingBottom: Math.max(insets.bottom, 12) + 4 },
        ]}
      >
        <Button label="Copy password" icon="copy" onPress={copyPassword} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: "row", paddingHorizontal: 14 },
  content: { paddingTop: 12, paddingBottom: 24, paddingHorizontal: GUTTER },
  password: { marginTop: 28, gap: 10 },
  passwordText: { fontSize: 32, lineHeight: 42 },
  mask: { fontSize: 32, lineHeight: 42, letterSpacing: 3 },
  reveal: { flexDirection: "row", alignItems: "center", gap: 8 },
  strength: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 24,
    marginBottom: 28,
  },
  detail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 14,
    paddingHorizontal: GUTTER,
    marginHorizontal: -GUTTER,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dock: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
