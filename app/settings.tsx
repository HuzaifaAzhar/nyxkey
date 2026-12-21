import { useAuth } from "@/contexts/auth-context";
import { useTheme } from "@/contexts/theme-context";
import { useThemeColors } from "@/hooks/use-theme-colors";
import { BiometricService } from "@/services/biometric";
import { StorageService } from "@/services/storage";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import React, { useEffect, useState } from "react";
import {
    Alert,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { logout, masterPassword } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const colors = useThemeColors();
  const router = useRouter();
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [showPasswordInput, setShowPasswordInput] = useState(false);

  useEffect(() => {
    checkBiometricAvailability();
    loadBiometricPreference();
  }, []);

  const checkBiometricAvailability = async () => {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    setBiometricAvailable(
      compatible && enrolled && SecureStore.canUseBiometricAuthentication(),
    );
  };

  const loadBiometricPreference = async () => {
    try {
      setBiometricEnabled(await BiometricService.isEnabled());
    } catch (error) {
      console.error("Error loading biometric preference:", error);
    }
  };

  const handleEnableBiometric = async () => {
    const password = passwordInput.trim();

    if (!password) {
      Alert.alert("Error", "Password is required");
      return;
    }

    try {
      console.log("[Biometric Setup] Starting biometric enable flow...");
      console.log("[Biometric Setup] Platform:", Platform.OS);

      // Verify the password against stored hash
      console.log("[Biometric Setup] Verifying master password...");
      const isValid = await StorageService.verifyMasterPassword(password);
      console.log("[Biometric Setup] Password valid:", isValid);

      if (!isValid) {
        console.log("[Biometric Setup] Invalid password entered");
        Alert.alert(
          "Invalid Password",
          "The password you entered is incorrect",
        );
        return;
      }

      // Check biometric availability
      console.log(
        "[Biometric Setup] Checking supported authentication types...",
      );
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      console.log("[Biometric Setup] Has hardware:", hasHardware);
      console.log("[Biometric Setup] Is enrolled:", isEnrolled);

      const supportedTypes =
        await LocalAuthentication.supportedAuthenticationTypesAsync();
      console.log("[Biometric Setup] Supported types:", supportedTypes);

      const hasFaceID = supportedTypes.includes(
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      );
      const hasTouchID = supportedTypes.includes(
        LocalAuthentication.AuthenticationType.FINGERPRINT,
      );

      if (!hasFaceID && !hasTouchID) {
        Alert.alert(
          "Biometric Not Available",
          "Please set up Face ID or Touch ID in your device Settings first.",
        );
        return;
      }

      const biometricType = hasFaceID
        ? "Face ID"
        : hasTouchID
          ? "Touch ID"
          : "Biometric";

      // Android asks for biometrics when the password is saved. iOS doesn't, so
      // ask here, which also triggers the Face ID permission.
      const authenticated =
        Platform.OS === "android" ||
        (
          await LocalAuthentication.authenticateAsync({
            promptMessage: `Authenticate with ${biometricType} to enable biometric login`,
            cancelLabel: "Cancel",
            disableDeviceFallback: true,
          })
        ).success;

      if (authenticated) {
        await BiometricService.enable(password);
        setBiometricEnabled(true);
        setShowPasswordModal(false);
        setPasswordInput("");

        // Show which biometric type was enabled
        const biometricType = supportedTypes.includes(
          LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
        )
          ? "Face ID"
          : supportedTypes.includes(
                LocalAuthentication.AuthenticationType.FINGERPRINT,
              )
            ? "Fingerprint"
            : "Biometric";

        console.log("[Biometric Setup] Setup complete, type:", biometricType);
        Alert.alert(
          "Success",
          `${biometricType} login enabled. You can now use ${biometricType} to unlock your passwords.`,
        );
      } else {
        console.log("[Biometric Setup] Authentication failed or cancelled");
        Alert.alert(
          "Authentication Failed",
          "Could not verify your biometric identity",
        );
      }
    } catch (error) {
      console.error("[Biometric Setup] Error enabling biometric:", error);
      Alert.alert(
        "Error",
        `Failed to enable biometric login: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  };

  const toggleBiometric = async (value: boolean) => {
    if (value) {
      // Show password input modal (works on both iOS and Android)
      console.log("[Biometric] Opening password input modal");
      setShowPasswordModal(true);
    } else {
      try {
        await BiometricService.disable();
        setBiometricEnabled(false);
        Alert.alert(
          "Disabled",
          "Biometric login disabled and password cache cleared",
        );
      } catch (error) {
        console.error("Error saving biometric preference:", error);
      }
    }
  };

  const handleExport = async () => {
    if (!masterPassword) return;

    Alert.alert("Export Passwords", "Choose export format:", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Encrypted (recommended)",
        onPress: () => showEncryptedInfo(),
      },
      {
        text: "Plain text",
        onPress: () => showDecryptedInfo(),
      },
    ]);
  };

  const showEncryptedInfo = () => {
    Alert.alert(
      "Encrypted export",
      "You need your current master password to import this file again, so don't lose it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Export",
          onPress: () => performExport(true),
        },
      ],
    );
  };

  const showDecryptedInfo = () => {
    Alert.alert(
      "Plain text export",
      "Anyone who opens this file can read every password in it, and Nyxkey can't import it back. Delete it as soon as you're done.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Export plain text",
          style: "destructive",
          onPress: () => performExport(false),
        },
      ],
    );
  };

  const performExport = async (encrypted: boolean) => {
    if (!masterPassword) return;

    setIsExporting(true);
    try {
      let vaultJson: string;
      let fileName: string;

      if (encrypted) {
        vaultJson = await StorageService.exportVault(masterPassword);
        fileName = `nyxkey_encrypted_${Date.now()}.json`;
      } else {
        // Export decrypted vault
        const vault = await StorageService.loadVault(masterPassword);
        vaultJson = JSON.stringify(vault, null, 2);
        fileName = `nyxkey_decrypted_${Date.now()}.json`;
      }

      if (Platform.OS === "web") {
        // Web download
        const blob = new Blob([vaultJson], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        Alert.alert("Success", "Backup file downloaded");
      } else {
        // Mobile share - use cache directory for temporary sharing
        const file = new File(Paths.cache, fileName);

        // Create the file first
        file.create({ overwrite: true });

        // Write the content
        file.write(vaultJson);

        // Check if sharing is available
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Sharing.shareAsync(file.uri, {
            mimeType: "application/json",
            dialogTitle: encrypted
              ? "Export Encrypted Backup"
              : "Export Decrypted Backup",
            UTI: "public.json",
          });
          Alert.alert("Success", "Backup file shared successfully");
        } else {
          Alert.alert("Error", "Sharing is not available on this device");
        }
      }
    } catch (error) {
      console.error("Export error:", error);
      Alert.alert("Error", "Failed to export passwords");
    } finally {
      setIsExporting(false);
    }
  };

  const handleImport = async () => {
    if (!masterPassword) return;

    Alert.alert(
      "Import Passwords",
      "Choose how to import:\n\n• Replace: Delete current passwords and import new ones\n• Merge: Add imported passwords to existing ones",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Replace",
          style: "destructive",
          onPress: () => askForImportPassword(false),
        },
        {
          text: "Merge",
          onPress: () => askForImportPassword(true),
        },
      ],
    );
  };

  const askForImportPassword = (merge: boolean) => {
    Alert.alert(
      "Backup Password",
      "The backup file is encrypted. Choose which password to use:",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Use Current Password",
          onPress: () => performImport(merge, masterPassword!),
        },
        {
          text: "Enter Different Password",
          onPress: () => {
            Alert.prompt(
              "Enter Backup Password",
              "Enter the master password used to create this backup:",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Import",
                  onPress: (password?: string) => {
                    if (password && password.trim()) {
                      performImport(merge, password.trim());
                    } else {
                      Alert.alert("Error", "Password cannot be empty");
                    }
                  },
                },
              ],
              "secure-text",
            );
          },
        },
      ],
    );
  };

  const performImport = async (merge: boolean, importPassword: string) => {
    if (!masterPassword) return;

    setIsImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsImporting(false);
        return;
      }

      const fileUri = result.assets[0].uri;
      const file = new File(fileUri);
      const fileContent = await file.text();

      // Use the import password to decrypt, then save with current master password
      await StorageService.importVault(
        fileContent,
        importPassword,
        merge,
        masterPassword,
      );

      Alert.alert(
        "Success",
        "Passwords imported successfully! Returning to password manager...",
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ],
      );
    } catch (error) {
      console.error("Import error:", error);
      const errorMessage =
        error instanceof Error &&
        error.message.includes("Wrong master password")
          ? "Wrong master password or invalid backup file"
          : "Failed to import passwords. Invalid file format.";
      Alert.alert("Error", errorMessage);
    } finally {
      setIsImporting(false);
    }
  };

  const handleClearData = () => {
    Alert.alert(
      "Clear All Data",
      "This permanently deletes your vault and every login in it. You can't undo this.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Everything",
          style: "destructive",
          onPress: async () => {
            try {
              await StorageService.clearAllData();
              logout();
              Alert.alert("Success", "All data has been cleared");
            } catch (error) {
              console.error("Clear data error:", error);
              Alert.alert("Error", "Failed to clear data");
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top", "left", "right", "bottom"]}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={28} color={colors.primary} />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              Settings
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Backup
          </Text>

          <TouchableOpacity
            style={[
              styles.option,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
            onPress={handleExport}
            disabled={isExporting}
          >
            <View style={styles.optionLeft}>
              <Ionicons
                name="cloud-upload"
                size={24}
                color={colors.iconColor}
              />
              <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>
                  Export vault
                </Text>
                <Text
                  style={[
                    styles.optionDescription,
                    { color: colors.textSecondary },
                  ]}
                >
                  Save a backup file
                </Text>
              </View>
            </View>
            {isExporting ? (
              <Text style={[styles.optionStatus, { color: colors.primary }]}>
                Exporting...
              </Text>
            ) : (
              <Ionicons
                name="chevron-forward"
                size={24}
                color={colors.textTertiary}
              />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.option,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
            onPress={handleImport}
            disabled={isImporting}
          >
            <View style={styles.optionLeft}>
              <Ionicons
                name="cloud-download"
                size={24}
                color={colors.iconColor}
              />
              <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>
                  Import vault
                </Text>
                <Text
                  style={[
                    styles.optionDescription,
                    { color: colors.textSecondary },
                  ]}
                >
                  Restore from a backup file
                </Text>
              </View>
            </View>
            {isImporting ? (
              <Text style={[styles.optionStatus, { color: colors.primary }]}>
                Importing...
              </Text>
            ) : (
              <Ionicons
                name="chevron-forward"
                size={24}
                color={colors.textTertiary}
              />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Appearance
          </Text>

          <View style={styles.themeSelector}>
            <TouchableOpacity
              style={[
                styles.themeOption,
                {
                  backgroundColor: colors.cardBackground,
                  borderColor:
                    themeMode === "light" ? colors.primary : "transparent",
                },
              ]}
              onPress={() => setThemeMode("light")}
            >
              <Ionicons
                name="sunny"
                size={24}
                color={
                  themeMode === "light" ? colors.primary : colors.textTertiary
                }
              />
              <Text
                style={[
                  styles.themeOptionText,
                  {
                    color:
                      themeMode === "light"
                        ? colors.primary
                        : colors.textSecondary,
                  },
                ]}
              >
                Light
              </Text>
              {themeMode === "light" && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.primary}
                />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.themeOption,
                {
                  backgroundColor: colors.cardBackground,
                  borderColor:
                    themeMode === "dark" ? colors.primary : "transparent",
                },
              ]}
              onPress={() => setThemeMode("dark")}
            >
              <Ionicons
                name="moon"
                size={24}
                color={
                  themeMode === "dark" ? colors.primary : colors.textTertiary
                }
              />
              <Text
                style={[
                  styles.themeOptionText,
                  {
                    color:
                      themeMode === "dark"
                        ? colors.primary
                        : colors.textSecondary,
                  },
                ]}
              >
                Dark
              </Text>
              {themeMode === "dark" && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.primary}
                />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.themeOption,
                {
                  backgroundColor: colors.cardBackground,
                  borderColor:
                    themeMode === "system" ? colors.primary : "transparent",
                },
              ]}
              onPress={() => setThemeMode("system")}
            >
              <Ionicons
                name="phone-portrait"
                size={24}
                color={
                  themeMode === "system" ? colors.primary : colors.textTertiary
                }
              />
              <Text
                style={[
                  styles.themeOptionText,
                  {
                    color:
                      themeMode === "system"
                        ? colors.primary
                        : colors.textSecondary,
                  },
                ]}
              >
                System
              </Text>
              {themeMode === "system" && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.primary}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Security
          </Text>

          {biometricAvailable && (
            <View
              style={[
                styles.option,
                {
                  backgroundColor: colors.cardBackground,
                },
              ]}
            >
              <View style={styles.optionLeft}>
                <Ionicons
                  name="finger-print"
                  size={24}
                  color={colors.iconColor}
                />
                <View style={styles.optionText}>
                  <Text style={[styles.optionTitle, { color: colors.text }]}>
                    Biometric unlock
                  </Text>
                  <Text
                    style={[
                      styles.optionDescription,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Use fingerprint or face recognition
                  </Text>
                </View>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={toggleBiometric}
                trackColor={{
                  false: colors.inputBorder,
                  true: colors.primary,
                }}
                thumbColor={
                  biometricEnabled ? colors.buttonText : colors.textTertiary
                }
              />
            </View>
          )}

          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
          >
            <Ionicons
              name="shield-checkmark"
              size={32}
              color={colors.success}
            />
            <View style={styles.infoText}>
              <Text style={[styles.infoTitle, { color: colors.text }]}>
                Your vault is encrypted
              </Text>
              <Text
                style={[
                  styles.infoDescription,
                  { color: colors.textSecondary },
                ]}
              >
                Everything is encrypted with your master password and stored
                only on this device. Nothing is sent to a server.
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
          >
            <Ionicons name="warning" size={32} color={colors.warning} />
            <View style={styles.infoText}>
              <Text style={[styles.infoTitle, { color: colors.text }]}>
                Remember your master password
              </Text>
              <Text
                style={[
                  styles.infoDescription,
                  { color: colors.textSecondary },
                ]}
              >
                Nobody can recover it. If you forget it, you lose access to
                every login in your vault.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Vault
          </Text>

          <TouchableOpacity
            style={[
              styles.option,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
            onPress={logout}
          >
            <View style={styles.optionLeft}>
              <Ionicons
                name="lock-closed"
                size={24}
                color={colors.iconColor}
              />
              <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>
                  Lock vault
                </Text>
                <Text
                  style={[
                    styles.optionDescription,
                    { color: colors.textSecondary },
                  ]}
                >
                  Ask for your master password again
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={24}
              color={colors.textTertiary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.option,
              {
                backgroundColor: colors.cardBackground,
              },
            ]}
            onPress={handleClearData}
          >
            <View style={styles.optionLeft}>
              <Ionicons name="trash" size={24} color={colors.dangerDark} />
              <View style={styles.optionText}>
                <Text
                  style={[styles.optionTitle, { color: colors.dangerDark }]}
                >
                  Delete vault
                </Text>
                <Text
                  style={[
                    styles.optionDescription,
                    { color: colors.textSecondary },
                  ]}
                >
                  Permanently delete everything
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={24}
              color={colors.textTertiary}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.textTertiary }]}>
            Nyxkey {Constants.expoConfig?.version}
          </Text>
          <Text style={[styles.footerText, { color: colors.textTertiary }]}>
            Your vault never leaves this device
          </Text>
        </View>
      </ScrollView>

      {/* Password Input Modal for Biometric Setup */}
      <Modal
        visible={showPasswordModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowPasswordModal(false);
          setPasswordInput("");
          setBiometricEnabled(false);
        }}
      >
        <View
          style={[
            styles.modalOverlay,
            { backgroundColor: colors.modalBackground },
          ]}
        >
          <View
            style={[
              styles.passwordModal,
              { backgroundColor: colors.cardBackground },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Enable Biometric Login
            </Text>
            <Text
              style={[styles.modalDescription, { color: colors.textSecondary }]}
            >
              Enter your master password to enable biometric authentication
            </Text>

            <View style={styles.passwordInputContainer}>
              <TextInput
                style={[
                  styles.passwordModalInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                    color: colors.text,
                  },
                ]}
                value={passwordInput}
                onChangeText={setPasswordInput}
                placeholder="Master Password"
                placeholderTextColor={colors.placeholderText}
                secureTextEntry={!showPasswordInput}
                autoFocus
                onSubmitEditing={handleEnableBiometric}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowPasswordInput(!showPasswordInput)}
              >
                <Ionicons
                  name={showPasswordInput ? "eye-off" : "eye"}
                  size={22}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.modalCancelButton,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.inputBorder,
                  },
                ]}
                onPress={() => {
                  setShowPasswordModal(false);
                  setPasswordInput("");
                  setBiometricEnabled(false);
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.modalConfirmButton,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleEnableBiometric}
              >
                <Text
                  style={[styles.modalButtonText, { color: colors.buttonText }]}
                >
                  Enable
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  header: {
    alignItems: "center",
    padding: 20,
    position: "relative",
  },
  backButton: {
    position: "absolute",
    left: 16,
    top: 32,
    padding: 8,
    zIndex: 1,
  },
  headerContent: {
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "bold",
    marginTop: 12,
  },
  section: {
    marginTop: 24,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
    marginLeft: 4,
  },
  option: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderRadius: 18,
    marginBottom: 12,
  },
  optionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  optionText: {
    marginLeft: 16,
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  optionDescription: {
    fontSize: 13,
    marginTop: 4,
  },
  optionStatus: {
    fontSize: 14,
  },
  infoCard: {
    flexDirection: "row",
    padding: 16,
    borderRadius: 18,
    marginBottom: 12,
  },
  infoText: {
    marginLeft: 16,
    flex: 1,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  infoDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    alignItems: "center",
    padding: 32,
    marginTop: 24,
  },
  footerText: {
    fontSize: 13,
    marginVertical: 4,
  },
  themeSelector: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  themeOption: {
    flex: 1,
    padding: 16,
    borderRadius: 18,
    alignItems: "center",
    borderWidth: 2,
  },
  themeOptionText: {
    fontSize: 14,
    marginTop: 8,
    fontWeight: "500",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  passwordModal: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 16,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 8,
    textAlign: "center",
  },
  modalDescription: {
    fontSize: 14,
    marginBottom: 20,
    textAlign: "center",
    lineHeight: 20,
  },
  passwordInputContainer: {
    position: "relative",
    marginBottom: 20,
  },
  passwordModalInput: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    paddingRight: 50,
    fontSize: 16,
  },
  eyeIcon: {
    position: "absolute",
    right: 14,
    top: 14,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  modalCancelButton: {
    borderWidth: 1,
  },
  modalConfirmButton: {
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
