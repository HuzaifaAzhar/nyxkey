import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const ENABLED_KEY = "biometric_enabled";
const PASSWORD_KEY = "biometric_master_password";
// Older versions kept the master password here, unencrypted
const LEGACY_PASSWORD_KEY = "cached_master_password";

/**
 * Keeps the master password for biometric login in the Keychain or Keystore.
 * The system only releases it after a biometric check, and drops it if the
 * enrolled faces or fingerprints change.
 */
export class BiometricService {
  private static options(
    authenticationPrompt: string,
  ): SecureStore.SecureStoreOptions {
    return {
      requireAuthentication: true,
      authenticationPrompt,
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    };
  }

  static async isEnabled(): Promise<boolean> {
    return (await AsyncStorage.getItem(ENABLED_KEY)) === "true";
  }

  static async enable(masterPassword: string): Promise<void> {
    await SecureStore.setItemAsync(
      PASSWORD_KEY,
      masterPassword,
      this.options("Authenticate to enable biometric login"),
    );
    await AsyncStorage.setItem(ENABLED_KEY, "true");
    await AsyncStorage.removeItem(LEGACY_PASSWORD_KEY);
  }

  static async disable(): Promise<void> {
    await AsyncStorage.removeItem(LEGACY_PASSWORD_KEY);
    await AsyncStorage.removeItem(ENABLED_KEY);
    await SecureStore.deleteItemAsync(PASSWORD_KEY);
  }

  /**
   * Asks for a biometric check and returns the master password, or null if the
   * system has dropped it. Throws if the check fails or is cancelled.
   */
  static async getPassword(): Promise<string | null> {
    return SecureStore.getItemAsync(
      PASSWORD_KEY,
      this.options("Authenticate to access your passwords"),
    );
  }

  /**
   * Returns the unencrypted password left by an older version, if any. The
   * caller must do its own biometric check before using it.
   */
  static async getLegacyPassword(): Promise<string | null> {
    return AsyncStorage.getItem(LEGACY_PASSWORD_KEY);
  }

  /**
   * Moves a password left by an older version into secure storage.
   * @param removeOnFailure - Also delete the old copy if it can't be moved,
   * which turns biometric login off. Only safe when the user has just typed
   * their password, so they can't be locked out.
   */
  static async migrateLegacyPassword(
    masterPassword: string,
    removeOnFailure: boolean,
  ): Promise<void> {
    if ((await this.getLegacyPassword()) === null) return;
    try {
      if (await this.isEnabled()) {
        await this.enable(masterPassword);
      } else {
        await this.disable();
      }
    } catch (error) {
      console.error("Error moving biometric password:", error);
      if (removeOnFailure) await this.disable();
    }
  }
}
