import { Fonts, useColors } from "@/constants/theme";
import * as Haptics from "expo-haptics";
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ToastContext = createContext<(message: string) => void>(() => {});

/** Shows a short confirmation that goes away by itself */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    AccessibilityInfo.announceForAccessibility(text);
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
    }
    timer.current = setTimeout(() => setMessage(null), 2600);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <View style={[styles.wrap, { top: insets.top + 12 }]}>
          <View style={[styles.toast, { backgroundColor: colors.text }]}>
            <Text style={[styles.text, { color: colors.background }]}>
              {message}
            </Text>
          </View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 24,
    right: 24,
    alignItems: "center",
    pointerEvents: "none",
  },
  toast: { borderRadius: 22, paddingVertical: 11, paddingHorizontal: 20 },
  text: { fontFamily: Fonts.semibold, fontSize: 16, textAlign: "center" },
});
