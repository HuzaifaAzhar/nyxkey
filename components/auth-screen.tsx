import { BrandMark } from "@/components/brand-mark";
import { useSplash } from "@/components/splash-transition";
import { Button, Field, IconButton, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { BiometricService } from "@/services/biometric";
import { useBiometrics } from "@/services/biometric-device";
import { validatePasswordStrength } from "@/utils/encryption";
import { passwordStrength } from "@/utils/strength";
import * as LocalAuthentication from "expo-local-authentication";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function AuthScreen() {
  const { hasAccount } = useAuth();
  const [creating, setCreating] = useState(!hasAccount);
  return creating ? (
    <CreateVault onBack={hasAccount ? () => setCreating(false) : undefined} />
  ) : (
    <UnlockVault onStartOver={() => setCreating(true)} />
  );
}

const useKeyboardOpen = () => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const shown = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      () => setOpen(true),
    );
    const hidden = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => setOpen(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
};

/** A big moon off the right edge, with the form below it at thumb height */
function Frame({
  closed,
  children,
}: {
  closed: number;
  children: React.ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Shrinks while typing, to keep the whole form above the keyboard
  const typing = useKeyboardOpen();
  const { moving, land } = useSplash();
  const moonRef = useRef<React.ComponentRef<typeof View>>(null);
  const moon = typing ? 64 : Math.min(width * 0.8, height * 0.34);

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[
        styles.fill,
        // Outside the scroll view, so content never slides under the clock
        { backgroundColor: colors.background, paddingTop: insets.top },
      ]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.frame,
          {
            paddingTop: 20,
            paddingBottom: Math.max(insets.bottom, 12) + 12,
          },
        ]}
      >
        <Image
          source={require("@/assets/images/wordmark.png")}
          style={styles.wordmark}
          tintColor={colors.text}
          resizeMode="contain"
          accessibilityLabel="Nyxkey"
        />
        <View style={styles.fill} />
        <View
          ref={moonRef}
          onLayout={() =>
            moonRef.current?.measureInWindow((x, y) =>
              land({ x, y, size: moon }),
            )
          }
          style={[
            typing
              ? styles.smallMoon
              : [styles.moon, { marginRight: -moon * 0.2 }],
            // The splash screen's moon takes this place
            moving && styles.hidden,
          ]}
        >
          <BrandMark size={moon} closed={moving ? 1 : closed} />
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Problem({ children }: { children: string | null }) {
  return children ? (
    <Txt tone="danger" accessibilityLiveRegion="polite" style={styles.hint}>
      {children}
    </Txt>
  ) : null;
}

function UnlockVault({ onStartOver }: { onStartOver: () => void }) {
  const { login } = useAuth();
  const colors = useColors();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const biometrics = useBiometrics();

  useEffect(() => {
    BiometricService.isEnabled().then(setEnabled, () => setEnabled(false));
  }, []);

  const unlock = async () => {
    if (!password || busy) return;
    setBusy(true);
    if (await login(password)) {
      try {
        await BiometricService.migrateLegacyPassword(password, true);
      } catch (e) {
        console.error("Error moving saved password:", e);
      }
      return;
    }
    setBusy(false);
    setError("That's not the right master password.");
  };

  const unlockWithBiometrics = async () => {
    try {
      let saved = await BiometricService.getLegacyPassword();
      if (saved !== null) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: "Unlock your vault",
          cancelLabel: "Cancel",
          disableDeviceFallback: true,
        });
        if (!result.success) return;
      } else {
        // The system shows the biometric prompt before releasing the password
        try {
          saved = await BiometricService.getPassword();
        } catch {
          return;
        }
      }

      if (saved === null) {
        await BiometricService.disable();
        setEnabled(false);
        setError(
          `Your phone\'s biometrics changed, so ${biometrics.inlineName} is off. Use your master password, then turn it on again in Settings.`,
        );
        return;
      }

      setBusy(true);
      if (await login(saved)) {
        await BiometricService.migrateLegacyPassword(saved, false);
        return;
      }
      setBusy(false);
      setError(`${biometrics.name} didn't work. Use your master password.`);
    } catch (e) {
      console.error("Biometric unlock error:", e);
      setBusy(false);
      setError(`${biometrics.name} didn't work. Use your master password.`);
    }
  };

  const forgot = () =>
    Alert.alert(
      "Forgot your master password?",
      "Nobody can recover it, and this vault can't be opened without it. You can replace it with a new vault, then import a backup if you have one.",
      [
        { text: "Keep trying", style: "cancel" },
        { text: "Start a new vault", onPress: onStartOver },
      ],
    );

  return (
    <Frame closed={busy ? 0 : 1}>
      <Txt variant="title" accessibilityRole="header">
        Your vault is locked
      </Txt>
      <Field
        label="Master password"
        secret
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(null);
        }}
        onSubmitEditing={unlock}
        returnKeyType="go"
        autoComplete="off"
        style={styles.next}
      />
      <Problem>{error}</Problem>
      <View style={styles.actions}>
        <Button
          label={busy ? "Unlocking" : "Unlock"}
          disabled={busy || !password}
          onPress={unlock}
          style={styles.fill}
        />
        {enabled && biometrics.available && (
          <IconButton
            icon={biometrics.icon}
            label={biometrics.unlockLabel}
            disabled={busy}
            onPress={unlockWithBiometrics}
            style={[styles.biometric, { backgroundColor: colors.sunken }]}
          />
        )}
      </View>
      <Txt
        variant="small"
        tone="textMuted"
        accessibilityRole="button"
        onPress={forgot}
        style={styles.footer}
      >
        Forgot your master password?
      </Txt>
    </Frame>
  );
}

/** What the master password still needs, as one sentence */
const nextRequirement = (password: string): string => {
  if (!password) {
    return "Use at least 8 characters, with capitals, numbers and symbols.";
  }
  const { isValid, message } = validatePasswordStrength(password);
  if (!isValid) return `${message.replace("Password must", "It must")}.`;
  return passwordStrength(password).label === "Strong"
    ? "That's a strong password."
    : "That works. A longer one is harder to guess.";
};

const confirmReplaceVault = () =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      "Replace your vault?",
      "This phone already has a vault. Creating a new one permanently deletes every login in it.",
      [
        {
          text: "Keep my vault",
          style: "cancel",
          onPress: () => resolve(false),
        },
        {
          text: "Delete and replace",
          style: "destructive",
          onPress: () => resolve(true),
        },
      ],
      { onDismiss: () => resolve(false) },
    );
  });

function CreateVault({ onBack }: { onBack?: () => void }) {
  const { signup, hasAccount } = useAuth();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const repeatRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { isValid } = validatePasswordStrength(password);

  const create = async () => {
    if (!isValid || busy) return;
    if (password !== repeat) {
      setError("The two passwords don't match.");
      return;
    }
    if (hasAccount && !(await confirmReplaceVault())) return;
    setBusy(true);
    try {
      // The old vault's saved biometric password would no longer work
      if (hasAccount) await BiometricService.disable();
      await signup(password);
    } catch {
      setBusy(false);
      setError("Your vault couldn't be saved. Try again.");
    }
  };

  return (
    // Once typing starts, the moon opens and closes with the password's strength
    <Frame closed={password ? passwordStrength(password).score : 1}>
      <Txt variant="title" accessibilityRole="header">
        Choose a master password
      </Txt>
      <Txt
        tone={isValid ? "link" : "textMuted"}
        accessibilityLiveRegion="polite"
        style={styles.hint}
      >
        {nextRequirement(password)}
      </Txt>
      <Field
        label="Master password"
        secret
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={() => repeatRef.current?.focus()}
        submitBehavior="submit"
        returnKeyType="next"
        autoComplete="off"
        style={styles.next}
      />
      <Field
        label="Repeat it"
        secret
        inputRef={repeatRef}
        value={repeat}
        onChangeText={(text) => {
          setRepeat(text);
          setError(null);
        }}
        onSubmitEditing={create}
        returnKeyType="go"
        autoComplete="off"
        style={styles.next}
      />
      <Problem>{error}</Problem>
      <View style={styles.actions}>
        {onBack && (
          <Button label="Back" quiet disabled={busy} onPress={onBack} />
        )}
        <Button
          label={busy ? "Creating" : "Create vault"}
          disabled={busy || !isValid || !repeat}
          onPress={create}
          style={styles.fill}
        />
      </View>
      <Txt variant="small" tone="textMuted" style={styles.footer}>
        Nobody can recover this password, so keep a copy somewhere safe.
      </Txt>
    </Frame>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  frame: { flexGrow: 1, paddingHorizontal: GUTTER, overflow: "hidden" },
  wordmark: { width: 118, height: 37, marginLeft: -4 },
  hidden: { opacity: 0 },
  smallMoon: { marginTop: 8, marginBottom: 12 },
  moon: { alignSelf: "flex-end", marginTop: 36, marginBottom: 28 },
  next: { marginTop: 18 },
  hint: { marginTop: 10 },
  actions: { flexDirection: "row", gap: 12, marginTop: 20 },
  biometric: { width: 56, height: 56, borderRadius: 28 },
  footer: { marginTop: 14, paddingVertical: 8 },
});
