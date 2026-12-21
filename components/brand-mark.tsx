import { useColors } from "@/constants/theme";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";

const circle = (radius: number, x: number, y: number) => ({
  position: "absolute" as const,
  width: radius * 2,
  height: radius * 2,
  borderRadius: radius,
  left: x - radius,
  top: y - radius,
});

export interface MarkColors {
  moon: string;
  hollow: string;
  disc: string;
}

/**
 * The Nyxkey mark: a crescent and the disc that completes it.
 * Proportions match assets/brand/mark.svg.
 * @param closed - 0 leaves the disc outside, 1 slides it into place
 * @param mark - Colours to use instead of the theme's
 */
export function BrandMark({
  size,
  closed = 1,
  mark,
}: {
  size: number;
  closed?: number;
  mark?: MarkColors;
}) {
  const colors = useColors();
  const { moon, hollow, disc } = mark ?? {
    moon: colors.moonLit,
    hollow: colors.background,
    disc: colors.disc,
  };
  // Starts closed, like the splash screen
  const [gap] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!current) return;
      Animated.timing(gap, {
        toValue: 1 - closed,
        duration: reduceMotion ? 0 : 600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      current = false;
    };
  }, [gap, closed]);

  const r = size / 2;
  const x = r + r * 0.41;
  const y = r - r * 0.41;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[circle(r, r, r), { backgroundColor: moon }]} />
      <View style={[circle(r * 0.6, x, y), { backgroundColor: hollow }]} />
      <Animated.View
        style={[
          circle(r * 0.42, x, y),
          {
            backgroundColor: disc,
            transform: [
              { translateX: Animated.multiply(gap, -r * 0.5) },
              { translateY: Animated.multiply(gap, -r * 0.62) },
            ],
          },
        ]}
      />
    </View>
  );
}
