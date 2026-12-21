import { Moon } from "@/components/moon";
import { PasswordText } from "@/components/password-text";
import { useToast } from "@/components/toast";
import { Button, Field, IconButton, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useVault } from "@/contexts/vault-context";
import { generateSecurePassword } from "@/utils/encryption";
import { passwordStrength } from "@/utils/strength";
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

export default function EditLoginScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { entries, save } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const existing = entries?.find((e) => e.id === id);

  const [title, setTitle] = useState(existing?.title ?? "");
  const [username, setUsername] = useState(existing?.username ?? "");
  const [password, setPassword] = useState(existing?.password ?? "");
  const [website, setWebsite] = useState(existing?.website ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [generating, setGenerating] = useState(false);
  const [length, setLength] = useState(20);
  const [symbols, setSymbols] = useState(true);
  const [busy, setBusy] = useState(false);

  const generate = (nextLength: number, nextSymbols: boolean) => {
    setLength(nextLength);
    setSymbols(nextSymbols);
    setPassword(generateSecurePassword(nextLength, nextSymbols));
  };

  const submit = async () => {
    setBusy(true);
    const name = title.trim();
    try {
      await save(
        {
          title: name,
          username: username.trim(),
          password,
          website: website.trim(),
          category: category.trim(),
          notes: notes.trim(),
        },
        existing?.id,
      );
    } catch {
      setBusy(false);
      Alert.alert(
        "The login wasn't saved",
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
          {existing ? "Edit login" : "New login"}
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
        <Field
          label="Name"
          value={title}
          onChangeText={setTitle}
          placeholder="GitHub"
          autoFocus={!existing}
        />
        <Field
          label="Username or email"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />

        {generating ? (
          <View style={[styles.generator, { backgroundColor: colors.sunken }]}>
            <PasswordText value={password} style={styles.generated} />
            <View style={styles.row}>{strength}</View>
            <View style={styles.row}>
              <Txt style={styles.fill}>{length} characters</Txt>
              <IconButton
                icon="remove"
                label="Shorter"
                disabled={length <= MIN_LENGTH}
                onPress={() => generate(length - 1, symbols)}
                style={[styles.step, { backgroundColor: colors.background }]}
              />
              <IconButton
                icon="add"
                label="Longer"
                disabled={length >= MAX_LENGTH}
                onPress={() => generate(length + 1, symbols)}
                style={[styles.step, { backgroundColor: colors.background }]}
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
        <Field
          label="Category"
          value={category}
          onChangeText={setCategory}
          placeholder="Work"
        />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      </ScrollView>

      <View
        style={[
          styles.dock,
          { paddingBottom: Math.max(insets.bottom, 12) + 4 },
        ]}
      >
        <Button
          label={existing ? "Save changes" : "Add login"}
          disabled={busy || !title.trim() || !password}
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
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  link: { paddingVertical: 8, textAlign: "center" },
  generator: { borderRadius: 24, padding: 20, gap: 14 },
  generated: { fontSize: 26, lineHeight: 36, minHeight: 72 },
  step: { borderRadius: 22 },
  dock: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
