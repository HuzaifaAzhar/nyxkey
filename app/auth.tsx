import { BrandMark } from "@/components/brand-mark";
import { useAuth } from "@/contexts/auth-context";
import { useThemeColors } from "@/hooks/use-theme-colors";
import { BiometricService } from "@/services/biometric";
import { validatePasswordStrength } from "@/utils/encryption";
import { Ionicons } from "@expo/vector-icons";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const REQUIREMENTS = [
  { label: "8 or more characters", met: (p: string) => p.length >= 8 },
  { label: "An uppercase letter", met: (p: string) => /[A-Z]/.test(p) },
  { label: "A lowercase letter", met: (p: string) => /[a-z]/.test(p) },
  { label: "A number", met: (p: string) => /[0-9]/.test(p) },
  {
    label: "A symbol",
    met: (p: string) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(p),
  },
];

const confirmReplaceVault = () =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      "Replace your vault?",
      "This phone already has a vault. Creating a new one permanently deletes every login in it.",
      [
        { text: "Keep my vault", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Delete and replace",
          style: "destructive",
          onPress: () => resolve(true),
        },
      ],
      { onDismiss: () => resolve(false) },
    );
  });

export default function AuthScreen() {
  const { hasAccount, login, signup } = useAuth();
  const colors = useThemeColors();
  const router = useRouter();
  const [isSignupMode, setIsSignupMode] = useState(!hasAccount);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    if (!isSignupMode && hasAccount) {
      checkBiometric();
    }
  }, [isSignupMode, hasAccount]);

  const checkBiometric = async () => {
    try {
      const available =
        (await LocalAuthentication.hasHardwareAsync()) &&
        (await LocalAuthentication.isEnrolledAsync()) &&
        (await BiometricService.isEnabled());
      setBiometricAvailable(available);
    } catch (error) {
      console.error("[Biometric] Error checking biometric:", error);
      setBiometricAvailable(false);
    }
  };

  const handleBiometricAuth = async () => {
    try {
      const legacyPassword = await BiometricService.getLegacyPassword();
      let savedPassword: string | null;

      if (legacyPassword !== null) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: "Authenticate to access your passwords",
          cancelLabel: "Cancel",
          disableDeviceFallback: true,
        });
        if (!result.success) return;
        savedPassword = legacyPassword;
      } else {
        // The system shows the biometric prompt before releasing the password
        try {
          savedPassword = await BiometricService.getPassword();
        } catch (error) {
          console.log("[Biometric] Not authenticated:", error);
          return;
        }
      }

      if (savedPassword === null) {
        await BiometricService.disable();
        setBiometricAvailable(false);
        Alert.alert(
          "Biometric Login Turned Off",
          "Your device's biometrics have changed. Log in with your master password, then turn biometric login on again in Settings.",
        );
        return;
      }

      setIsLoading(true);
      if (await login(savedPassword)) {
        await BiometricService.migrateLegacyPassword(savedPassword, false);
        router.replace("/password-manager");
      } else {
        Alert.alert(
          "Error",
          "Authentication failed. Please use your master password.",
        );
      }
    } catch (error) {
      console.error("[Biometric] Biometric auth error:", error);
      Alert.alert(
        "Error",
        `Biometric authentication failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuth = async () => {
    if (!password) {
      Alert.alert("Error", "Please enter a password");
      return;
    }

    if (isSignupMode) {
      // Signup flow
      const validation = validatePasswordStrength(password);
      if (!validation.isValid) {
        Alert.alert("Weak Password", validation.message);
        return;
      }

      if (password !== confirmPassword) {
        Alert.alert("Error", "Passwords do not match");
        return;
      }

      if (hasAccount && !(await confirmReplaceVault())) return;
    }

    setIsLoading(true);

    try {
      console.log(
        "Attempting authentication...",
        isSignupMode ? "Signup" : "Login",
      );
      const success = isSignupMode
        ? await signup(password)
        : await login(password);

      console.log("Authentication result:", success);

      if (!success) {
        Alert.alert(
          "Error",
          isSignupMode
            ? "Failed to create account. Please try again."
            : "Invalid master password",
        );
      } else {
        console.log("Authentication successful!");
        if (!isSignupMode) {
          try {
            await BiometricService.migrateLegacyPassword(password, true);
          } catch (error) {
            console.error("[Biometric] Error moving saved password:", error);
          }
        }
        // Navigate to password manager on success
        router.replace("/password-manager");
      }
    } catch (error) {
      console.error("Authentication error:", error);
      Alert.alert(
        "Error",
        `An error occurred: ${error instanceof Error ? error.message : "Please try again."}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top", "left", "right", "bottom"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <BrandMark size={96} />
            <Image
              source={require("@/assets/images/wordmark.png")}
              style={styles.wordmark}
              tintColor={colors.text}
              resizeMode="contain"
              accessibilityLabel="Nyxkey"
            />
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {isSignupMode ? "Create your vault" : "Your vault is locked"}
            </Text>
          </View>

          <View>
            <Text style={[styles.label, { color: colors.text }]}>
              Master password
            </Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.inputBorder,
                    backgroundColor: colors.inputBackground,
                    color: colors.text,
                  },
                ]}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your master password"
                placeholderTextColor={colors.placeholderText}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowPassword(!showPassword)}
              >
                <Ionicons
                  name={showPassword ? "eye-off" : "eye"}
                  size={24}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {isSignupMode && (
              <>
                <Text style={[styles.label, { color: colors.text }]}>
                  Confirm master password
                </Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        borderColor: colors.inputBorder,
                        backgroundColor: colors.inputBackground,
                        color: colors.text,
                      },
                    ]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Enter it again"
                    placeholderTextColor={colors.placeholderText}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>

                <View style={styles.requirements}>
                  {REQUIREMENTS.map(({ label, met }) => {
                    const done = met(password);
                    return (
                      <View key={label} style={styles.requirement}>
                        <Ionicons
                          name={done ? "checkmark-circle" : "ellipse-outline"}
                          size={18}
                          color={done ? colors.success : colors.textTertiary}
                        />
                        <Text
                          style={[
                            styles.requirementText,
                            { color: done ? colors.text : colors.textSecondary },
                          ]}
                        >
                          {label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            <TouchableOpacity
              style={[
                styles.button,
                { backgroundColor: colors.primary },
                isLoading && styles.buttonDisabled,
              ]}
              onPress={handleAuth}
              disabled={isLoading}
            >
              <Text style={[styles.buttonText, { color: colors.buttonText }]}>
                {isLoading
                  ? "Please wait..."
                  : isSignupMode
                    ? "Create vault"
                    : "Unlock"}
              </Text>
            </TouchableOpacity>

            {!isSignupMode && biometricAvailable && (
              <TouchableOpacity
                style={[
                  styles.biometricButton,
                  { borderColor: colors.primary },
                ]}
                onPress={handleBiometricAuth}
                disabled={isLoading}
              >
                <Ionicons
                  name="finger-print"
                  size={24}
                  color={colors.primary}
                />
                <Text style={[styles.biometricText, { color: colors.primary }]}>
                  Unlock with biometrics
                </Text>
              </TouchableOpacity>
            )}

            {hasAccount && (
              <TouchableOpacity
                style={styles.toggleButton}
                onPress={() => {
                  setIsSignupMode(!isSignupMode);
                  setPassword("");
                  setConfirmPassword("");
                }}
              >
                <Text style={[styles.toggleText, { color: colors.primary }]}>
                  {isSignupMode
                    ? "Back to unlock"
                    : "Start over with a new vault"}
                </Text>
              </TouchableOpacity>
            )}

            <Text style={[styles.warningText, { color: colors.textSecondary }]}>
              Nobody can recover your master password, so keep it somewhere
              safe.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  wordmark: {
    width: 168,
    height: 53,
    marginTop: 20,
  },
  subtitle: {
    fontSize: 16,
    marginTop: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 12,
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    paddingRight: 52,
    fontSize: 16,
  },
  eyeIcon: {
    position: "absolute",
    right: 12,
    padding: 4,
  },
  requirements: {
    marginTop: 16,
    gap: 8,
  },
  requirement: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  requirementText: {
    fontSize: 15,
  },
  button: {
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: "600",
  },
  biometricButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    gap: 8,
  },
  biometricText: {
    fontSize: 16,
    fontWeight: "600",
  },
  warningText: {
    marginTop: 16,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  toggleButton: {
    marginTop: 16,
    padding: 12,
    alignItems: "center",
  },
  toggleText: {
    fontSize: 15,
    fontWeight: "500",
  },
});
