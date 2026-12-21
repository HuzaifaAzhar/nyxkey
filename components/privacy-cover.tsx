import { BrandMark } from "@/components/brand-mark";
import { useColors } from "@/constants/theme";
import React, { useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

/** Hides the vault in the app switcher */
export function PrivacyCover() {
  const colors = useColors();
  const [away, setAway] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setAway(state !== "active"),
    );
    return () => subscription.remove();
  }, []);

  if (!away) return null;
  const cover = (
    <View style={[styles.cover, { backgroundColor: colors.background }]}>
      <BrandMark size={120} />
    </View>
  );
  // On iOS, modal screens are drawn above everything else in the app
  return Platform.OS === "ios" ? (
    <FullWindowOverlay>{cover}</FullWindowOverlay>
  ) : (
    cover
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
