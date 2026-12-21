import { Moon } from "@/components/moon";
import { PasswordText } from "@/components/password-text";
import { useToast } from "@/components/toast";
import { Button, Field, IconButton, Segments, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useVault } from "@/contexts/vault-context";
import type { EntryKind } from "@/types/password";
import { accountOf } from "@/utils/account";
import { generateSecurePassword } from "@/utils/encryption";
import { passwordStrength } from "@/utils/strength";
import { parseTotp } from "@/utils/totp";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const MIN_LENGTH = 8;
const MAX_LENGTH = 40;

const KINDS = [
  { value: "login", label: "Login" },
  { value: "card", label: "Card" },
  { value: "note", label: "Note" },
] as const satisfies readonly { value: EntryKind; label: string }[];

/** Types the slash in an expiry date */
const formatExpiry = (text: string, previous: string) => {
  const digits = text.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ||
    (digits.length === 2 && text.length > previous.length)
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
};

export default function EditLoginScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { entries, save } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const existing = entries?.find((e) => e.id === id);

  const [kind, setKind] = useState<EntryKind>(existing?.kind ?? "login");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [account] = useState(() =>
    accountOf(existing ?? { username: "" }),
  );
  const [username, setUsername] = useState(account.username);
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState(existing?.password ?? "");
  const [website, setWebsite] = useState(existing?.website ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [totp, setTotp] = useState(existing?.totp ?? "");
  const [holder, setHolder] = useState(existing?.card?.holder ?? "");
  const [number, setNumber] = useState(existing?.card?.number ?? "");
  const [expiry, setExpiry] = useState(existing?.card?.expiry ?? "");
  const [code, setCode] = useState(existing?.card?.code ?? "");
  const [generating, setGenerating] = useState(false);
  const [length, setLength] = useState(20);
  const [symbols, setSymbols] = useState(true);
  const [busy, setBusy] = useState(false);

  const generate = (nextLength: number, nextSymbols: boolean) => {
    setLength(nextLength);
    setSymbols(nextSymbols);
    setPassword(generateSecurePassword(nextLength, nextSymbols));
  };

  const badTotp = kind === "login" && !!totp.trim() && !parseTotp(totp);
  const complete =
    !!title.trim() &&
    !badTotp &&
    (kind === "login"
      ? !!password
      : kind === "card"
        ? number.length >= 8
        : !!notes.trim());

  const submit = async () => {
    setBusy(true);
    const name = title.trim();
    try {
      await save(
        {
          kind,
          title: name,
          username: kind === "login" ? username.trim() : "",
          email: kind === "login" ? email.trim() : "",
          password: kind === "login" ? password : "",
          website: kind === "login" ? website.trim() : "",
          category: category.trim(),
          notes: notes.trim(),
          favourite: existing?.favourite,
          totp: kind === "login" && totp.trim() ? totp.trim() : undefined,
          card:
            kind === "card"
              ? { holder: holder.trim(), number, expiry, code }
              : undefined,
        },
        existing?.id,
      );
    } catch {
      setBusy(false);
      Alert.alert(
        "That wasn't saved",
        "Your vault couldn't be updated. Try again.",
      );
      return;
    }
    router.back();
    toast(existing ? "Changes saved" : `${name} added`);
  };

  const strength = (
    <>
      <Moon password={password} size={22} />
      <Txt variant="small" tone="textMuted">
        {passwordStrength(password).label}
      </Txt>
    </>
  );

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <View
        style={[
          styles.bar,
          // iOS shows this as a card below the status bar
          { paddingTop: Platform.OS === "ios" ? 14 : insets.top + 8 },
        ]}
      >
        <Txt variant="heading" accessibilityRole="header" style={styles.fill}>
          {existing ? `Edit ${kind}` : `New ${kind}`}
        </Txt>
        <IconButton
          icon="close"
          label="Close without saving"
          onPress={() => router.back()}
        />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {!existing && (
          <Segments options={KINDS} value={kind} onChange={setKind} />
        )}
        <Field
          label="Name"
          value={title}
          onChangeText={setTitle}
          placeholder={
            kind === "login"
              ? "GitHub"
              : kind === "card"
                ? "Visa"
                : "Wi-Fi at home"
          }
        />
        {kind === "card" && (
          <>
            <Field
              label="Card number"
              value={number.replace(/(.{4})(?=.)/g, "$1 ")}
              onChangeText={(text) =>
                setNumber(text.replace(/\D/g, "").slice(0, 19))
              }
              keyboardType="number-pad"
              autoComplete="off"
            />
            <View style={styles.pair}>
              <Field
                label="Expires"
                value={expiry}
                onChangeText={(text) => setExpiry(formatExpiry(text, expiry))}
                placeholder="MM/YY"
                keyboardType="number-pad"
                autoComplete="off"
                style={styles.fill}
              />
              <Field
                label="Security code"
                secret
                value={code}
                onChangeText={(text) =>
                  setCode(text.replace(/\D/g, "").slice(0, 4))
                }
                keyboardType="number-pad"
                autoComplete="off"
                style={styles.fill}
              />
            </View>
            <Field
              label="Name on card"
              value={holder}
              onChangeText={setHolder}
              autoCapitalize="words"
              autoComplete="off"
            />
          </>
        )}
        {kind === "login" && (
          <>
            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
            />
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              keyboardType="email-address"
            />

            {generating ? (
              <View
                style={[styles.generator, { backgroundColor: colors.sunken }]}
              >
                <PasswordText value={password} style={styles.generated} />
                <View style={styles.row}>{strength}</View>
                <View style={styles.row}>
                  <Txt style={styles.fill}>{length} characters</Txt>
                  <IconButton
                    icon="remove"
                    label="Shorter"
                    disabled={length <= MIN_LENGTH}
                    onPress={() => generate(length - 1, symbols)}
                    style={[
                      styles.step,
                      { backgroundColor: colors.background },
                    ]}
                  />
                  <IconButton
                    icon="add"
                    label="Longer"
                    disabled={length >= MAX_LENGTH}
                    onPress={() => generate(length + 1, symbols)}
                    style={[
                      styles.step,
                      { backgroundColor: colors.background },
                    ]}
                  />
                </View>
                <View style={styles.row}>
                  <Txt style={styles.fill}>Symbols</Txt>
                  <Switch
                    accessibilityLabel="Include symbols"
                    value={symbols}
                    onValueChange={(on) => generate(length, on)}
                    trackColor={{ false: colors.line, true: colors.moonLit }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <Button
                  label="Generate another"
                  icon="refresh"
                  onPress={() => generate(length, symbols)}
                />
                <Txt
                  variant="small"
                  tone="link"
                  accessibilityRole="button"
                  onPress={() => setGenerating(false)}
                  style={styles.link}
                >
                  Type my own instead
                </Txt>
              </View>
            ) : (
              <View style={styles.group}>
                <Field
                  label="Password"
                  secret
                  value={password}
                  onChangeText={setPassword}
                  autoComplete="off"
                />
                <View style={styles.row}>
                  {!!password && strength}
                  <View style={styles.fill} />
                  <Txt
                    variant="small"
                    tone="link"
                    accessibilityRole="button"
                    onPress={() => {
                      setGenerating(true);
                      generate(length, symbols);
                    }}
                    style={styles.link}
                  >
                    Generate a strong one
                  </Txt>
                </View>
              </View>
            )}

            <Field
              label="Website"
              value={website}
              onChangeText={setWebsite}
              placeholder="github.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <View style={styles.group}>
              <Field
                label="Two-factor setup key"
                value={totp}
                onChangeText={setTotp}
                placeholder="From the site's security settings"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
              />
              {badTotp && (
                <Txt variant="small" tone="danger" style={styles.fieldNote}>
                  That isn&apos;t a setup key. Copy the letters and numbers shown
                  under the QR code, or its otpauth link.
                </Txt>
              )}
            </View>
          </>
        )}
        <Field
          label="Category"
          value={category}
          onChangeText={setCategory}
          placeholder="Work"
        />
        <Field
          label={kind === "note" ? "Note" : "Notes"}
          value={notes}
          onChangeText={setNotes}
          multiline
        />
      </ScrollView>

      <View
        style={[
          styles.dock,
          { paddingBottom: Math.max(insets.bottom, 12) + 4 },
        ]}
      >
        <Button
          label={existing ? "Save changes" : `Add ${kind}`}
          disabled={busy || !complete}
          onPress={submit}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 14,
    paddingBottom: 8,
  },
  content: { padding: GUTTER, paddingTop: 8, gap: 20 },
  group: { gap: 4 },
  pair: { flexDirection: "row", gap: 12 },
  fieldNote: { marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  link: { paddingVertical: 8, textAlign: "center" },
  generator: { borderRadius: 24, padding: 20, gap: 14 },
  generated: { fontSize: 26, lineHeight: 36, minHeight: 72 },
  step: { borderRadius: 22 },
  dock: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
