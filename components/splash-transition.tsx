import { BrandMark, MarkColors } from "@/components/brand-mark";
import * as SplashScreen from "expo-splash-screen";
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

// What the native splash screen shows: assets/images/splash-icon.png is drawn
// 200 wide (see app.json), and the mark fills 800 of its 1024 pixels
const SPLASH_SIZE = (200 * 800) / 1024;
const SPLASH: MarkColors = {
  moon: "#6FF0C6",
  hollow: "#0B1437",
  disc: "#EFFFF9",
};
const DURATION = 750;

export interface MoonPosition {
  x: number;
  y: number;
  size: number;
}

interface SplashContextType {
  /** The moon is still on its way to the lock screen */
  moving: boolean;
  land: (position: MoonPosition) => void;
}

const SplashContext = createContext<SplashContextType>({
  moving: false,
  land: () => {},
});

export const useSplash = () => useContext(SplashContext);

/**
 * Takes over from the native splash screen with an identical picture, then
 * moves its moon to where the lock screen draws its own.
 */
export function SplashTransition({
  ready,
  children,
}: {
  ready: boolean;
  children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const [target, setTarget] = useState<MoonPosition | null>(null);
  const [moving, setMoving] = useState(true);
  const [progress] = useState(() => new Animated.Value(0));

  // Only the first position counts: the moon can't change course midway
  const land = useCallback(
    (position: MoonPosition) => setTarget((first) => first ?? position),
    [],
  );

  useEffect(() => {
    if (!target) return;
    let current = true;
    const start = async () => {
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      if (!current) return;
      SplashScreen.hide();
      Animated.timing(progress, {
        toValue: 1,
        duration: reduceMotion ? 0 : DURATION,
        delay: reduceMotion ? 0 : 80,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setMoving(false));
    };
    void start();
    return () => {
      current = false;
    };
  }, [target, progress]);

  // Never leave the splash screen up if the lock screen doesn't report back
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      SplashScreen.hide();
      setMoving(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [ready]);

  const size = target?.size ?? SPLASH_SIZE;
  const x = target?.x ?? (width - size) / 2;
  const y = target?.y ?? (height - size) / 2;
  const fadeOut = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  return (
    <SplashContext.Provider value={{ moving, land }}>
      {children}
      {moving && (
        <View style={styles.cover}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: SPLASH.hollow, opacity: fadeOut },
            ]}
          />
          <Animated.View
            style={{
              position: "absolute",
              left: x,
              top: y,
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [width / 2 - (x + size / 2), 0],
                  }),
                },
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [height / 2 - (y + size / 2), 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [SPLASH_SIZE / size, 1],
                  }),
                },
              ],
            }}
          >
            <BrandMark size={size} />
            {/* Fades from the splash screen's colours to the theme's */}
            <Animated.View
              style={[StyleSheet.absoluteFill, { opacity: fadeOut }]}
            >
              <BrandMark size={size} mark={SPLASH} />
            </Animated.View>
          </Animated.View>
        </View>
      )}
    </SplashContext.Provider>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, overflow: "hidden" },
});
