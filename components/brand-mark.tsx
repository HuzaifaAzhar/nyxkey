import { useThemeColors } from "@/hooks/use-theme-colors";
import React, { useEffect, useRef } from "react";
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
 * The Nyxkey mark: a crescent and the disc that completes it. The disc slides
 * into place when the mark appears, like a lock closing.
 * Proportions match assets/brand/mark.svg.
 */
export function BrandMark({ size }: { size: number }) {
  const colors = useThemeColors();
  const slide = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!mounted) return;
      Animated.timing(slide, {
        toValue: 0,
        duration: reduceMotion ? 0 : 700,
        delay: reduceMotion ? 0 : 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      mounted = false;
      slide.stopAnimation();
    };
  }, [slide]);

  const r = size / 2;
  const x = r + r * 0.41;
  const y = r - r * 0.41;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[circle(r, r, r), { backgroundColor: colors.markMoon }]} />
      <View
        style={[circle(r * 0.6, x, y), { backgroundColor: colors.background }]}
      />
      <Animated.View
        style={[
          circle(r * 0.42, x, y),
          {
            backgroundColor: colors.markDisc,
            transform: [
              { translateX: Animated.multiply(slide, r * 0.55) },
              { translateY: Animated.multiply(slide, -r * 0.55) },
            ],
          },
        ]}
      />
    </View>
  );
}
