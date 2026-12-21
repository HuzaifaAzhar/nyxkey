import * as Clipboard from "expo-clipboard";
import { AppState } from "react-native";

export const CLIPBOARD_CLEAR_SECONDS = 30;

let cancelPending: (() => void) | null = null;

/**
 * Copies a secret and clears it from the clipboard after 30 seconds, unless
 * something else has been copied since.
 *
 * Android only lets the app in the foreground read the clipboard, and iOS
 * pauses timers in the background. If the time runs out while the app is in
 * the background, the clipboard is cleared when it becomes active again.
 */
export const copySecret = async (secret: string): Promise<void> => {
  cancelPending?.();
  await Clipboard.setStringAsync(secret);

  const clearIfUnchanged = async () => {
    try {
      if ((await Clipboard.getStringAsync()) === secret) {
        await Clipboard.setStringAsync("");
      }
    } catch (error) {
      console.error("Error clearing clipboard:", error);
    }
  };

  let subscription: { remove: () => void } | null = null;
  const timer = setTimeout(() => {
    if (AppState.currentState === "active") {
      cancelPending = null;
      void clearIfUnchanged();
      return;
    }
    subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        subscription?.remove();
        cancelPending = null;
        void clearIfUnchanged();
      }
    });
  }, CLIPBOARD_CLEAR_SECONDS * 1000);

  cancelPending = () => {
    clearTimeout(timer);
    subscription?.remove();
    cancelPending = null;
  };
};
