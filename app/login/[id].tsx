import { Moon } from "@/components/moon";
import { PasswordText } from "@/components/password-text";
import { useToast } from "@/components/toast";
import { TotpRow } from "@/components/totp-row";
import { Button, IconButton, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useVault } from "@/contexts/vault-context";
import type { PasswordEntry } from "@/types/password";
import { accountOf } from "@/utils/account";
import { CLIPBOARD_CLEAR_SECONDS, copySecret } from "@/utils/clipboard";
import { checkVault, isLogin } from "@/utils/health";
import { passwordStrength } from "@/utils/strength";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const STRENGTH_ADVICE = {
  Weak: "Weak and easy to guess. Edit this login to generate a new one.",
  Fair: "Fair. A longer password would be harder to guess.",
  Strong: "Strong password",
};

/** The most useful thing to say about a password */
const adviceFor = (entry: PasswordEntry, all: PasswordEntry[]): string => {
  const { weak, reused, old } = checkVault(all, Date.now());
  if (!weak.has(entry.id) && reused.has(entry.id)) {
    const others = all.filter(
      (e) => e.id !== entry.id && e.password === entry.password,
    );
    const more = others.length - 1;
    return `Also used for ${others[0].title}${more > 0 ? ` and ${more} more` : ""}. Use a different password for each login.`;
  }
  if (!weak.has(entry.id) && old.has(entry.id)) {
    return "You haven't changed this password for over a year.";
  }
  return STRENGTH_ADVICE[passwordStrength(entry.password).label];
};

const formatDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const webAddress = (website: string) =>
  /^https?:\/\//i.test(website)
    ? website
    : /^[a-z]+:/i.test(website)
      ? null
      : `https://${website}`;

export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, remove, setFavourite } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [shown, setShown] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const entry = entries?.find((e) => e.id === id);
  // Empty for a moment while a deleted entry's screen closes
  if (!entry || !entries) return null;

  const { card, history } = entry;
  const login = isLogin(entry);
  const { username, email } = accountOf(entry);
  const secretName = login ? "password" : "card number";
  const secret = login ? entry.password : (card?.number ?? "");

  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    toast(`${label} copied`);
  };

  const copyPrivate = async (label: string, value: string) => {
    await copySecret(value);
    toast(`${label} copied for ${CLIPBOARD_CLEAR_SECONDS} seconds`);
  };

  const toggleFavourite = async () => {
    try {
      await setFavourite(entry.id, !entry.favourite);
    } catch {
      Alert.alert("That wasn't saved", "Your vault couldn't be updated.");
    }
  };

  const deleteEntry = async () => {
    try {
      await remove(entry.id);
      router.back();
      toast(`${entry.title} deleted`);
    } catch {
      Alert.alert("Nothing was deleted", "Your vault couldn't be updated.");
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      `Delete ${entry.title}?`,
      "This permanently removes it from your vault.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: deleteEntry },
      ],
    );

  const link = entry.website ? webAddress(entry.website) : null;
  const details = [
    { label: "Username", value: username },
    { label: "Email", value: email },
    { label: "Name on card", value: card?.holder },
    { label: "Expires", value: card?.expiry },
    { label: "Security code", value: card?.code, secret: true },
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
          icon={entry.favourite ? "star" : "star-outline"}
          label={
            entry.favourite ? "Remove from favourites" : "Add to favourites"
          }
          color={entry.favourite ? colors.link : colors.text}
          onPress={toggleFavourite}
        />
        <IconButton
          icon="trash-outline"
          label="Delete"
          color={colors.danger}
          onPress={confirmDelete}
        />
        <IconButton
          icon="create-outline"
          label="Edit"
          onPress={() =>
            router.push({ pathname: "/login/edit", params: { id: entry.id } })
          }
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="title" accessibilityRole="header" style={styles.title}>
          {entry.title}
        </Txt>

        {!!secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? "Hide" : "Show"} ${secretName}`}
            onPress={() => setShown(!shown)}
            style={styles.secret}
          >
            {shown ? (
              <PasswordText
                value={login ? secret : secret.replace(/(.{4})(?=.)/g, "$1 ")}
                style={styles.secretText}
              />
            ) : (
              <Txt style={styles.mask}>
                {login ? "••••••••••" : `•••• ${secret.slice(-4)}`}
              </Txt>
            )}
            <View style={styles.reveal}>
              <Ionicons
                name={shown ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={colors.link}
              />
              <Txt variant="small" tone="link">
                {shown ? "Hide" : "Show"} {secretName}
              </Txt>
            </View>
          </Pressable>
        )}

        {login && (
          <View style={styles.strength}>
            <Moon password={entry.password} size={26} />
            <Txt variant="small" tone="textMuted" style={styles.fill}>
              {adviceFor(entry, entries)}
            </Txt>
          </View>
        )}

        {login && !!entry.totp && (
          <TotpRow
            setup={entry.totp}
            onCopy={(code) => copyPrivate("Two-factor code", code)}
          />
        )}

        {details.map(
          ({ label, value, secret: hidden }) =>
            !!value && (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityHint="Copies it"
                onPress={() =>
                  hidden ? copyPrivate(label, value) : copy(label, value)
                }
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
                  <Txt>
                    {hidden && !shown ? "•".repeat(value.length) : value}
                  </Txt>
                </View>
                {label === "Website" && link && (
                  <IconButton
                    icon="open-outline"
                    label="Open website"
                    color={colors.link}
                    onPress={() =>
                      Linking.openURL(link).catch(() =>
                        toast("That address couldn't be opened"),
                      )
                    }
                  />
                )}
                <Ionicons
                  name="copy-outline"
                  size={20}
                  color={colors.textMuted}
                />
              </Pressable>
            ),
        )}

        {login && !!history?.length && (
          <View style={[styles.history, { borderTopColor: colors.line }]}>
            <Txt
              tone="link"
              accessibilityRole="button"
              accessibilityState={{ expanded: showHistory }}
              onPress={() => setShowHistory(!showHistory)}
              style={styles.historyToggle}
            >
              {showHistory ? "Hide" : "Show"} previous passwords (
              {history.length})
            </Txt>
            {showHistory &&
              history.map((past, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityHint="Copies it"
                  onPress={() => copyPrivate("Old password", past.password)}
                  style={styles.past}
                >
                  <PasswordText value={past.password} style={styles.pastText} />
                  <Txt variant="small" tone="textMuted">
                    Replaced {formatDate(past.changedAt)}
                  </Txt>
                </Pressable>
              ))}
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.dock,
          { paddingBottom: Math.max(insets.bottom, 12) + 4 },
        ]}
      >
        {secret ? (
          <Button
            label={`Copy ${secretName}`}
            icon="copy"
            onPress={() =>
              copyPrivate(login ? "Password" : "Card number", secret)
            }
          />
        ) : (
          <Button
            label="Copy note"
            icon="copy"
            onPress={() => copyPrivate("Note", entry.notes ?? "")}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: "row", paddingHorizontal: 14 },
  content: { paddingTop: 12, paddingBottom: 24, paddingHorizontal: GUTTER },
  title: { marginBottom: 24 },
  secret: { gap: 10, marginBottom: 24 },
  secretText: { fontSize: 32, lineHeight: 42 },
  mask: { fontSize: 32, lineHeight: 42, letterSpacing: 3 },
  reveal: { flexDirection: "row", alignItems: "center", gap: 8 },
  strength: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 28,
  },
  detail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: GUTTER,
    marginHorizontal: -GUTTER,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  history: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: -GUTTER,
    paddingHorizontal: GUTTER,
  },
  historyToggle: { paddingVertical: 18 },
  past: { paddingBottom: 16 },
  pastText: { fontSize: 18, lineHeight: 26 },
  dock: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
