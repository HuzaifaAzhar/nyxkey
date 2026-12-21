import { BiometricService } from "@/services/biometric";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { Alert, Platform } from "react-native";

const OFFERED_KEY = "biometric_offer_shown";

export interface Biometrics {
  /** The phone has a face or fingerprint set up that the app can use */
  available: boolean;
  /** The name at the start of a sentence, and inside one */
  name: string;
  inlineName: string;
  unlockLabel: string;
  icon: "face-recognition" | "finger-print";
}

const ANY: Biometrics = {
  available: false,
  name: "Biometric unlock",
  inlineName: "biometric unlock",
  unlockLabel: "Unlock with biometrics",
  icon: "finger-print",
};

const checkBiometrics = async (): Promise<Biometrics> => {
  const available =
    (await LocalAuthentication.hasHardwareAsync()) &&
    (await LocalAuthentication.isEnrolledAsync()) &&
    SecureStore.canUseBiometricAuthentication();
  if (Platform.OS !== "ios") return { ...ANY, available };

  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const face = types.includes(
    LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
  );
  const name = face ? "Face ID" : "Touch ID";
  return {
    available,
    name,
    inlineName: name,
    unlockLabel: `Unlock with ${name}`,
    icon: face ? "face-recognition" : "finger-print",
  };
};

/** What the phone supports. Not available until the check finishes. */
export const useBiometrics = (): Biometrics => {
  const [biometrics, setBiometrics] = useState(ANY);
  useEffect(() => {
    let current = true;
    checkBiometrics().then(
      (result) => current && setBiometrics(result),
      (error) => console.error("Error checking biometrics:", error),
    );
    return () => {
      current = false;
    };
  }, []);
  return biometrics;
};

/**
 * Turns biometric unlock on. The password must already be verified.
 * Returns an error to show, or null.
 */
export const turnOnBiometrics = async (
  masterPassword: string,
  { inlineName }: Biometrics,
): Promise<string | null> => {
  try {
    // Android asks for biometrics when the password is saved. iOS doesn't,
    // so ask here, which also triggers the Face ID permission.
    if (Platform.OS !== "android") {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Turn on ${inlineName}`,
        cancelLabel: "Cancel",
        disableDeviceFallback: true,
      });
      if (!result.success) return `The ${inlineName} check didn't finish.`;
    }
    await BiometricService.enable(masterPassword);
    return null;
  } catch (error) {
    console.error("Error enabling biometrics:", error);
    return "It couldn't be turned on. Try again from Settings.";
  }
};

/** Offers biometric unlock once, the first time the vault opens */
export const useBiometricOffer = (
  masterPassword: string | null,
  onTurnedOn: (message: string) => void,
) => {
  const biometrics = useBiometrics();
  useEffect(() => {
    if (!biometrics.available || !masterPassword) return;
    let current = true;

    const turnOn = async () => {
      const problem = await turnOnBiometrics(masterPassword, biometrics);
      if (problem) Alert.alert(`${biometrics.name} is still off`, problem);
      else onTurnedOn(`${biometrics.name} is on`);
    };

    const offer = async () => {
      if (await BiometricService.isEnabled()) return;
      if ((await AsyncStorage.getItem(OFFERED_KEY)) || !current) return;
      await AsyncStorage.setItem(OFFERED_KEY, "true");
      Alert.alert(
        `Turn on ${biometrics.inlineName}?`,
        "Open your vault without typing your master password. You can change this in Settings.",
        [
          { text: "Not now", style: "cancel" },
          { text: "Turn on", onPress: turnOn },
        ],
      );
    };
    offer().catch((error) => console.error("Biometric offer error:", error));

    return () => {
      current = false;
    };
  }, [biometrics, masterPassword, onTurnedOn]);
};
