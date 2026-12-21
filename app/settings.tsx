import { BrandMark } from "@/components/brand-mark";
import { PasswordPrompt, PromptOptions } from "@/components/password-prompt";
import { useToast } from "@/components/toast";
import { IconButton, Txt } from "@/components/ui";
import { Fonts, GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { useTheme } from "@/contexts/theme-context";
import { useVault } from "@/contexts/vault-context";
import { exportVault, pickBackup } from "@/services/backup";
import { BiometricService } from "@/services/biometric";
import { StorageService } from "@/services/storage";
import Constants from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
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
  { mode: "light", label: "Light" },
  { mode: "dark", label: "Dark" },
  { mode: "system", label: "Automatic" },
] as const;

export default function SettingsScreen() {
  const { logout, masterPassword } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const { reload } = useVault();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);
  const [biometrics, setBiometrics] = useState(false);
  const [prompt, setPrompt] = useState<PromptOptions | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = async () => {
      try {
        setBiometrics(await BiometricService.isEnabled());
        setCanUseBiometrics(
          (await LocalAuthentication.hasHardwareAsync()) &&
            (await LocalAuthentication.isEnrolledAsync()) &&
            SecureStore.canUseBiometricAuthentication(),
        );
      } catch (error) {
        console.error("Error checking biometrics:", error);
      }
    };
    void check();
  }, []);

  const turnOnBiometrics = async (password: string) => {
    if (!(await StorageService.verifyMasterPassword(password))) {
      return "That's not the right master password.";
    }
    try {
      // Android asks for biometrics when the password is saved. iOS doesn't,
      // so ask here, which also triggers the Face ID permission.
      if (Platform.OS !== "android") {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: "Turn on biometric unlock",
          cancelLabel: "Cancel",
          disableDeviceFallback: true,
        });
        if (!result.success) return "The biometric check didn't finish.";
      }
      await BiometricService.enable(password);
    } catch (error) {
      console.error("Error enabling biometrics:", error);
      return "Biometric unlock couldn't be turned on. Try again.";
    }
    setBiometrics(true);
    toast("Biometric unlock is on");
    return null;
  };

  const toggleBiometrics = async (on: boolean) => {
    if (on) {
      setPrompt({
        title: "Turn on biometric unlock",
        message: "Enter your master password to confirm it's you.",
        action: "Turn on",
        onSubmit: turnOnBiometrics,
      });
      return;
    }
    await BiometricService.disable();
    setBiometrics(false);
    toast("Biometric unlock is off");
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
      "Anyone who opens the file can read every password in it, and Nyxkey can't import it back. Delete it as soon as you're done.",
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

  const importBackup = async (merge: boolean) => {
    if (!masterPassword) return;
    let backup: string | null;
    try {
      backup = await pickBackup();
    } catch (error) {
      console.error("Import error:", error);
      Alert.alert("The file couldn't be read", "Choose a different file.");
      return;
    }
    if (backup === null) return;
    const content = backup;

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
          : "Wrong password, or this isn't an encrypted Nyxkey backup.",
    });
  };

  const chooseImport = () =>
    Alert.alert(
      "Import a backup",
      "Add the backup to your logins, or replace everything in your vault with it?",
      [
        { text: "Add to my logins", onPress: () => importBackup(true) },
        {
          text: "Replace everything",
          style: "destructive",
          onPress: () => importBackup(false),
        },
        { text: "Cancel", style: "cancel" },
      ],
    );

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
          <View style={[styles.segments, { backgroundColor: colors.sunken }]}>
            {THEMES.map(({ mode, label }) => {
              const on = themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setThemeMode(mode)}
                  style={[
                    styles.segment,
                    on && { backgroundColor: colors.text },
                  ]}
                >
                  <Txt
                    style={{
                      fontFamily: Fonts.semibold,
                      color: on ? colors.background : colors.text,
                    }}
                  >
                    {label}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="Unlocking">
          <View style={styles.row}>
            <View style={styles.fill}>
              <Txt variant="item">Biometric unlock</Txt>
              <Txt variant="small" tone="textMuted">
                {canUseBiometrics
                  ? "Use your face or fingerprint instead of typing"
                  : "Set up a face or fingerprint on your phone first"}
              </Txt>
            </View>
            <Switch
              accessibilityLabel="Biometric unlock"
              value={biometrics}
              disabled={!canUseBiometrics && !biometrics}
              onValueChange={toggleBiometrics}
              trackColor={{ false: colors.line, true: colors.moonLit }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Section>

        <Section title="Backup">
          <Row
            title="Export encrypted backup"
            detail="Opens only with your current master password"
            disabled={busy}
            onPress={() => runExport(true)}
          />
          <Row
            title="Import backup"
            detail="From this phone or another one"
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
  segments: {
    flexDirection: "row",
    marginTop: 12,
    marginHorizontal: GUTTER,
    borderRadius: 24,
    padding: 4,
  },
  segment: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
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
