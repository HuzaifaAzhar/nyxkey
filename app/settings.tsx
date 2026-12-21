import { BrandMark } from "@/components/brand-mark";
import { PasswordPrompt, PromptOptions } from "@/components/password-prompt";
import { useToast } from "@/components/toast";
import { IconButton, Segments, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/contexts/preferences-context";
import { useTheme } from "@/contexts/theme-context";
import { useVault } from "@/contexts/vault-context";
import { exportVault, ImportFile, pickImport } from "@/services/backup";
import { BiometricService } from "@/services/biometric";
import { turnOnBiometrics, useBiometrics } from "@/services/biometric-device";
import { StorageService } from "@/services/storage";
import type { EntryDraft } from "@/types/password";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Automatic" },
] as const;

const LOCK_TIMES = [
  { value: 0, label: "Now" },
  { value: 60, label: "1 min" },
  { value: 300, label: "5 min" },
  { value: 900, label: "15 min" },
  { value: null, label: "Never" },
];

export default function SettingsScreen() {
  const { logout, masterPassword } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const { reload, addAll } = useVault();
  const { autoLock, setPreferences } = usePreferences();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const biometrics = useBiometrics();
  const [enabled, setEnabled] = useState(false);
  const [prompt, setPrompt] = useState<PromptOptions | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    BiometricService.isEnabled().then(setEnabled, () => setEnabled(false));
  }, []);

  const confirmTurnOn = async (password: string) => {
    if (!(await StorageService.verifyMasterPassword(password))) {
      return "That's not the right master password.";
    }
    const problem = await turnOnBiometrics(password, biometrics);
    if (problem) return problem;
    setEnabled(true);
    toast(`${biometrics.name} is on`);
    return null;
  };

  const toggleBiometrics = async (on: boolean) => {
    if (on) {
      setPrompt({
        title: `Turn on ${biometrics.inlineName}`,
        message: "Enter your master password to confirm it's you.",
        action: "Turn on",
        onSubmit: confirmTurnOn,
      });
      return;
    }
    await BiometricService.disable();
    setEnabled(false);
    toast(`${biometrics.name} is off`);
  };

  const runExport = async (encrypted: boolean) => {
    if (!masterPassword) return;
    setBusy(true);
    try {
      await exportVault(masterPassword, encrypted);
    } catch (error) {
      console.error("Export error:", error);
      Alert.alert(
        "The backup wasn't created",
        "Check that your phone has free space, then try again.",
      );
    }
    setBusy(false);
  };

  const confirmPlainExport = () =>
    Alert.alert(
      "Export without encryption?",
      "Anyone who opens the file can read every password in it, and anything on your phone may be able to open it. Delete it as soon as you're done.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Export plain text",
          style: "destructive",
          onPress: () => runExport(false),
        },
      ],
    );

  const restore = async (backup: string, password: string, merge: boolean) => {
    if (!masterPassword) return false;
    try {
      await StorageService.importVault(backup, password, merge, masterPassword);
    } catch {
      return false;
    }
    await reload();
    toast("Backup imported");
    return true;
  };

  const importEncrypted = async (content: string, merge: boolean) => {
    if (!masterPassword) return;
    // Most backups use the current password, so only ask if it doesn't work
    setBusy(true);
    const done = await restore(content, masterPassword, merge);
    setBusy(false);
    if (done) return;
    setPrompt({
      title: "Unlock the backup",
      message: "Enter the master password you had when you made this backup.",
      action: "Import",
      onSubmit: async (password) =>
        (await restore(content, password, merge))
          ? null
          : "Wrong password, or the backup is damaged.",
    });
  };

  const importEntries = async (drafts: EntryDraft[]) => {
    setBusy(true);
    try {
      const added = await addAll(drafts);
      const skipped = drafts.length - added;
      Alert.alert(
        `${added} added`,
        `${skipped ? `${skipped} were already in your vault. ` : ""}Delete the file you imported now, because its passwords aren't encrypted.`,
      );
    } catch {
      Alert.alert("Nothing was imported", "Your vault couldn't be updated.");
    }
    setBusy(false);
  };

  const chooseImport = async () => {
    let file: ImportFile | null;
    try {
      file = await pickImport();
    } catch (error) {
      console.error("Import error:", error);
      Alert.alert("The file couldn't be read", "Choose a different file.");
      return;
    }
    if (!file) return;

    if (file.type === "encrypted") {
      const { content } = file;
      Alert.alert(
        "Import this backup?",
        "Add it to your vault, or replace everything in your vault with it.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Replace everything",
            style: "destructive",
            onPress: () => importEncrypted(content, false),
          },
          { text: "Add", onPress: () => importEncrypted(content, true) },
        ],
      );
    } else if (file.type === "entries" && file.entries.length) {
      const { entries } = file;
      Alert.alert(
        `Import ${entries.length} ${entries.length === 1 ? "item" : "items"}?`,
        "They're added to your vault. Ones you already have are skipped.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Import", onPress: () => importEntries(entries) },
        ],
      );
    } else {
      Alert.alert(
        "Nothing to import in that file",
        "Choose a Nyxkey backup, or a CSV file exported from a browser or another password manager.",
      );
    }
  };

  const deleteVault = async () => {
    try {
      await StorageService.clearAllData();
      logout();
    } catch {
      Alert.alert("Your vault wasn't deleted", "Try again.");
    }
  };

  const confirmDeleteVault = () =>
    Alert.alert(
      "Delete your vault?",
      "This permanently deletes every login on this phone. You can't undo it.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete vault", style: "destructive", onPress: deleteVault },
      ],
    );

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon="arrow-back"
          label="Back"
          onPress={() => router.back()}
        />
      </View>
      <ScrollView
        contentContainerStyle={{
          paddingTop: 12,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <Txt variant="title" accessibilityRole="header" style={styles.inset}>
          Settings
        </Txt>

        <Section title="Appearance">
          <Segments
            options={THEMES}
            value={themeMode}
            onChange={setThemeMode}
            style={styles.segments}
          />
        </Section>

        <Section title="Unlocking">
          <View style={styles.row}>
            <View style={styles.fill}>
              <Txt variant="item">{biometrics.name}</Txt>
              <Txt variant="small" tone="textMuted">
                {biometrics.available
                  ? "Open your vault without typing your master password"
                  : `Set it up in your phone's settings${Platform.OS === "ios" ? ", and allow it for Nyxkey" : ""}`}
              </Txt>
            </View>
            <Switch
              accessibilityLabel={biometrics.name}
              value={enabled}
              disabled={!biometrics.available && !enabled}
              onValueChange={toggleBiometrics}
              trackColor={{ false: colors.line, true: colors.moonLit }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={styles.lock}>
            <Txt variant="item">Lock after leaving the app</Txt>
            <Segments
              options={LOCK_TIMES}
              value={autoLock}
              onChange={(value) => setPreferences({ autoLock: value })}
            />
          </View>
          <Row
            title="Change master password"
            onPress={() => router.push("/change-password")}
          />
        </Section>

        <Section title="Backup and import">
          <Row
            title="Export encrypted backup"
            detail="Opens only with your current master password"
            disabled={busy}
            onPress={() => runExport(true)}
          />
          <Row
            title="Import"
            detail="A Nyxkey backup, or a CSV file from Chrome, Safari, Bitwarden, 1Password and others"
            disabled={busy}
            onPress={chooseImport}
          />
          <Row
            title="Export plain text"
            detail="Not encrypted, for moving to another app"
            disabled={busy}
            onPress={confirmPlainExport}
          />
        </Section>

        <Section title="Vault">
          <Row title="Lock now" onPress={logout} />
          <Row title="Delete vault" danger onPress={confirmDeleteVault} />
        </Section>

        <View style={styles.about}>
          <BrandMark size={40} />
          <View style={styles.fill}>
            <Txt variant="small">Nyxkey {Constants.expoConfig?.version}</Txt>
            <Txt variant="small" tone="textMuted">
              Your vault stays encrypted on this phone. Nyxkey has no server,
              and nobody can recover your master password.
            </Txt>
          </View>
        </View>
      </ScrollView>

      <PasswordPrompt options={prompt} onClose={() => setPrompt(null)} />
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Txt variant="heading" accessibilityRole="header" style={styles.inset}>
        {title}
      </Txt>
      {children}
    </View>
  );
}

function Row({
  title,
  detail,
  danger,
  disabled,
  onPress,
}: {
  title: string;
  detail?: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.sunken : "transparent",
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <View style={styles.fill}>
        <Txt variant="item" tone={danger ? "danger" : "text"}>
          {title}
        </Txt>
        {detail && (
          <Txt variant="small" tone="textMuted">
            {detail}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: "row", paddingHorizontal: 14 },
  inset: { paddingHorizontal: GUTTER },
  section: { marginTop: 32 },
  segments: { marginTop: 12, marginHorizontal: GUTTER },
  lock: { paddingHorizontal: GUTTER, paddingVertical: 12, gap: 10 },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 10,
    paddingHorizontal: GUTTER,
  },
  about: {
    flexDirection: "row",
    gap: 16,
    marginTop: 40,
    paddingHorizontal: GUTTER,
  },
});
