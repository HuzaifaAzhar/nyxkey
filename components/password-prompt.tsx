import { Button, Field, Txt } from "@/components/ui";
import { useColors } from "@/constants/theme";
import React, { useState } from "react";
import { KeyboardAvoidingView, Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface PromptOptions {
  title: string;
  message: string;
  action: string;
  /** Returns an error to show, or null when the prompt can close */
  onSubmit: (password: string) => Promise<string | null>;
}

interface Props {
  options: PromptOptions | null;
  onClose: () => void;
}

/** Asks for a password in a sheet at the bottom of the screen */
export function PasswordPrompt({ options, onClose }: Props) {
  return (
    <Modal
      visible={options !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {options && <Sheet options={options} onClose={onClose} />}
    </Modal>
  );
}

function Sheet({
  options,
  onClose,
}: Props & { options: NonNullable<Props["options"]> }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!password || busy) return;
    setBusy(true);
    const problem = await options.onSubmit(password);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.scrim, { backgroundColor: colors.scrim }]}
    >
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.background,
            paddingBottom: Math.max(24, insets.bottom + 8),
          },
        ]}
      >
        <Txt variant="heading">{options.title}</Txt>
        <Txt tone="textMuted">{options.message}</Txt>
        <Field
          label="Master password"
          secret
          autoFocus
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setError(null);
          }}
          onSubmitEditing={submit}
        />
        {error && (
          <Txt tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Txt>
        )}
        <View style={styles.row}>
          <Button label="Cancel" quiet onPress={onClose} style={styles.grow} />
          <Button
            label={busy ? "Checking" : options.action}
            disabled={!password || busy}
            onPress={submit}
            style={styles.grow}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    padding: 24,
    gap: 16,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  row: { flexDirection: "row", gap: 12, marginTop: 4 },
  grow: { flex: 1 },
});
