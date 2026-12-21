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
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/toast";
import { useColors } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { ThemeProvider, useTheme } from "@/contexts/theme-context";
import { VaultProvider } from "@/contexts/vault-context";
import { deleteOldExports } from "@/services/backup";

void SplashScreen.preventAutoHideAsync();

function Screens() {
  const { isAuthenticated, isLoading } = useAuth();
  const { actualTheme } = useTheme();
  const colors = useColors();
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    AtkinsonHyperlegibleMono_500Medium,
  });
  const ready = !isLoading && (fontsLoaded || fontError !== null);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  useEffect(deleteOldExports, []);

  if (!ready) return null;

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ animation: "none" }} />
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="auth" options={{ animation: "fade" }} />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen name="vault" options={{ animation: "fade" }} />
          <Stack.Screen name="login/[id]" />
          <Stack.Screen name="login/edit" options={{ presentation: "modal" }} />
          <Stack.Screen name="settings" />
        </Stack.Protected>
      </Stack>
      <StatusBar style={actualTheme === "dark" ? "light" : "dark"} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <VaultProvider>
            <ToastProvider>
              <Screens />
            </ToastProvider>
          </VaultProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
