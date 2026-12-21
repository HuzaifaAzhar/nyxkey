import { Moon } from "@/components/moon";
import { useToast } from "@/components/toast";
import { Button, Field, IconButton, Txt } from "@/components/ui";
import { GUTTER, useColors } from "@/constants/theme";
import { useAuth } from "@/contexts/auth-context";
import { StorageService } from "@/services/storage";
import { validatePasswordStrength } from "@/utils/encryption";
import { passwordStrength } from "@/utils/strength";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ChangePasswordScreen() {
  const { changePassword } = useAuth();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { isValid, message } = validatePasswordStrength(next);

  const submit = async () => {
    if (next !== repeat) {
      setError("The two new passwords don't match.");
      return;
    }
    if (next === current) {
      setError("Choose a password that's different from the current one.");
      return;
    }
    setBusy(true);
    if (!(await StorageService.verifyMasterPassword(current))) {
      setBusy(false);
      setError("That's not your current master password.");
      return;
    }
    try {
      await changePassword(next);
    } catch {
      setBusy(false);
      setError("It couldn't be changed. Your current password still works.");
      return;
    }
    router.back();
    toast("Master password changed");
  };

  const edit = (set: (text: string) => void) => (text: string) => {
    set(text);
    setError(null);
  };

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
          Change master password
        </Txt>
        <IconButton
          icon="close"
          label="Close without changing"
          onPress={() => router.back()}
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Field
          label="Current master password"
          secret
          value={current}
          onChangeText={edit(setCurrent)}
          autoComplete="off"
        />
        <View>
          <Field
            label="New master password"
            secret
            value={next}
            onChangeText={edit(setNext)}
            autoComplete="off"
          />
          {!!next && (
            <View style={styles.strength}>
              <Moon password={next} size={22} />
              <Txt variant="small" tone="textMuted" style={styles.fill}>
                {isValid
                  ? passwordStrength(next).label
                  : `${message.replace("Password must", "It must")}.`}
              </Txt>
            </View>
          )}
        </View>
        <Field
          label="Repeat the new one"
          secret
          value={repeat}
          onChangeText={edit(setRepeat)}
          autoComplete="off"
        />
        {error && (
          <Txt tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Txt>
        )}
        <Txt variant="small" tone="textMuted">
          Backups you already made still open with the password you had then.
          Face or fingerprint unlock turns off, and you can turn it on again in
          Settings.
        </Txt>
      </ScrollView>
      <View
        style={[
          styles.dock,
          { paddingBottom: Math.max(insets.bottom, 12) + 4 },
        ]}
      >
        <Button
          label={busy ? "Changing" : "Change password"}
          disabled={busy || !current || !isValid || !repeat}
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
  strength: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
  },
  dock: { paddingHorizontal: GUTTER, paddingTop: 12 },
});
