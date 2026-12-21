// Polyfill for crypto in React Native - must be first
import "react-native-get-random-values";

import { AtkinsonHyperlegibleMono_500Medium } from "@expo-google-fonts/atkinson-hyperlegible-mono/500Medium";
import { AtkinsonHyperlegibleNext_400Regular } from "@expo-google-fonts/atkinson-hyperlegible-next/400Regular";
import { AtkinsonHyperlegibleNext_600SemiBold } from "@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold";
import { AtkinsonHyperlegibleNext_800ExtraBold } from "@expo-google-fonts/atkinson-hyperlegible-next/800ExtraBold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useEffectEvent } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthScreen } from "@/components/auth-screen";
import { PrivacyCover } from "@/components/privacy-cover";
import { SplashTransition } from "@/components/splash-transition";
import { ToastProvider } from "@/components/toast";
import { useColors } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import {
  PreferencesProvider,
  usePreferences,
} from "@/contexts/preferences-context";
import { ThemeProvider, useTheme } from "@/contexts/theme-context";
import { VaultProvider } from "@/contexts/vault-context";
import { deleteOldExports } from "@/services/backup";
import { watchAutoLock } from "@/utils/auto-lock";

// Keeps the vault underneath a screen that was opened by a link
export const unstable_settings = { anchor: "index" };

void SplashScreen.preventAutoHideAsync();
// SplashTransition shows the same picture, so the native one can just go
SplashScreen.setOptions({ fade: false, duration: 0 });

function Screens() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  const { autoLock } = usePreferences();
  const { actualTheme } = useTheme();
  const colors = useColors();
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    AtkinsonHyperlegibleMono_500Medium,
  });
  const ready = !isLoading && (fontsLoaded || fontError !== null);

  const lock = useEffectEvent(logout);
  useEffect(() => {
    if (!isAuthenticated) return;
    return watchAutoLock(autoLock, () => lock());
  }, [isAuthenticated, autoLock]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  useEffect(deleteOldExports, []);

  if (!ready) return null;

  return (
    <SplashTransition ready={ready}>
      {/* The lock screen isn't a route. Unlocking by navigating from one to the
          vault left a blank screen on phones. */}
      {isAuthenticated ? (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="login/[id]" />
          <Stack.Screen name="login/edit" options={{ presentation: "modal" }} />
          <Stack.Screen name="settings" />
          <Stack.Screen
            name="change-password"
            options={{ presentation: "modal" }}
          />
        </Stack>
      ) : (
        <AuthScreen />
      )}
      {isAuthenticated && <PrivacyCover />}
      <StatusBar style={actualTheme === "dark" ? "light" : "dark"} />
    </SplashTransition>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PreferencesProvider>
          <AuthProvider>
            <VaultProvider>
              <ToastProvider>
                <Screens />
              </ToastProvider>
            </VaultProvider>
          </AuthProvider>
        </PreferencesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
