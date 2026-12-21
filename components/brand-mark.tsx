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

/**
 * The Nyxkey mark: a crescent and the disc that completes it.
 * Proportions match assets/brand/mark.svg.
 * @param closed - 0 leaves the disc outside, 1 slides it into place
 */
export function BrandMark({
  size,
  closed = 1,
}: {
  size: number;
  closed?: number;
}) {
  const colors = useColors();
  const [gap] = useState(() => new Animated.Value(1));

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
      <View style={[circle(r, r, r), { backgroundColor: colors.moonLit }]} />
      <View
        style={[circle(r * 0.6, x, y), { backgroundColor: colors.background }]}
      />
      <Animated.View
        style={[
          circle(r * 0.42, x, y),
          {
            backgroundColor: colors.disc,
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
