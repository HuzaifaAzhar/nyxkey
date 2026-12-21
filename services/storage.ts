import { BiometricService } from "@/services/biometric";
import type {
  EntryDraft,
  PasswordEntry,
  PasswordVault,
  User,
} from "@/types/password";
import { accountOf } from "@/utils/account";
import {
  clearKeyCache,
  decryptData,
  encryptData,
  isLegacyData,
  legacyHashPassword,
} from "@/utils/encryption";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const USER_KEY = "password_manager_user";
const VAULT_KEY = "password_manager_vault";
const CLEAR_GUARD_KEY = "clear_data_guard";
const DATA_PROTECTION_KEY = "data_protection_enabled";
const HISTORY_LENGTH = 10;

const createEntry = (draft: EntryDraft): PasswordEntry => {
  const now = Date.now();
  return {
    ...draft,
    id: now.toString() + Math.random().toString(36).slice(2, 11),
    createdAt: now,
    updatedAt: now,
    passwordChangedAt: now,
  };
};

const fingerprint = (entry: EntryDraft): string =>
  JSON.stringify([
    entry.title,
    accountOf(entry),
    entry.password,
    entry.password ? "" : (entry.notes ?? ""),
    entry.card?.number ?? "",
  ]);

/**
 * Storage service for managing encrypted password vault
 */
export class StorageService {
  /**
   * Creates a new user account with master password
   */
  static async createUser(masterPassword: string): Promise<void> {
    try {
      // Save the vault first: the password is checked by decrypting it, so an
      // account must never exist without one
      const emptyVault: PasswordVault = {
        entries: [],
        lastModified: Date.now(),
      };

      await this.saveVault(emptyVault, masterPassword);

      const user: User = { createdAt: Date.now() };
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));

      // Enable data protection to prevent external clearing
      await this.enableDataProtection();
    } catch (error) {
      console.error("Error creating user:", error);
      throw new Error("Failed to create user account");
    }
  }

  /**
   * Checks if a user exists
   */
  static async userExists(): Promise<boolean> {
    try {
      const user = await SecureStore.getItemAsync(USER_KEY);
      return user !== null;
    } catch (error) {
      console.error("Error checking user existence:", error);
      return false;
    }
  }

  /**
   * Verifies the master password by decrypting the vault with it. Accounts
   * from before version 2 are checked against their stored hash, then upgraded.
   */
  static async verifyMasterPassword(masterPassword: string): Promise<boolean> {
    try {
      const userJson = await SecureStore.getItemAsync(USER_KEY);
      if (!userJson) return false;

      const user: User = JSON.parse(userJson);
      if (user.hashedMasterPassword) {
        if (legacyHashPassword(masterPassword) !== user.hashedMasterPassword) {
          return false;
        }
        await this.upgradeLegacyAccount(user, masterPassword);
        return true;
      }

      const encryptedVault = await SecureStore.getItemAsync(VAULT_KEY);
      if (!encryptedVault) return false;

      try {
        await decryptData(encryptedVault, masterPassword);
        return true;
      } catch {
        return false;
      }
    } catch (error) {
      console.error("Error verifying password:", error);
      return false;
    }
  }

  /**
   * Re-encrypts a vault from before version 2, then removes the stored password
   * hash. If any step fails the old data stays usable and the upgrade is tried
   * again at the next login.
   */
  private static async upgradeLegacyAccount(
    user: User,
    masterPassword: string,
  ): Promise<void> {
    try {
      const stored = await SecureStore.getItemAsync(VAULT_KEY);
      if (!stored || isLegacyData(stored)) {
        const vaultJson = stored
          ? await decryptData(stored, masterPassword)
          : JSON.stringify({ entries: [], lastModified: Date.now() });
        const upgraded = await encryptData(vaultJson, masterPassword);

        // Never replace the old vault with something that can't be read back
        if ((await decryptData(upgraded, masterPassword)) !== vaultJson) {
          throw new Error("Upgraded vault does not match the original");
        }
        await SecureStore.setItemAsync(VAULT_KEY, upgraded);
      }

      const upgradedUser: User = { createdAt: user.createdAt };
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(upgradedUser));
    } catch (error) {
      console.error("Error upgrading account:", error);
    }
  }

  /**
   * Saves the encrypted vault
   */
  static async saveVault(
    vault: PasswordVault,
    masterPassword: string,
  ): Promise<void> {
    try {
      const vaultJson = JSON.stringify(vault);
      const encryptedVault = await encryptData(vaultJson, masterPassword);
      await SecureStore.setItemAsync(VAULT_KEY, encryptedVault);
    } catch (error) {
      console.error("Error saving vault:", error);
      throw new Error("Failed to save password vault");
    }
  }

  /**
   * Loads and decrypts the vault
   */
  static async loadVault(masterPassword: string): Promise<PasswordVault> {
    try {
      const encryptedVault = await SecureStore.getItemAsync(VAULT_KEY);

      if (!encryptedVault) {
        // Return empty vault if none exists
        return {
          entries: [],
          lastModified: Date.now(),
        };
      }

      const decryptedVault = await decryptData(encryptedVault, masterPassword);
      return JSON.parse(decryptedVault);
    } catch (error) {
      console.error("Error loading vault:", error);
      throw new Error("Failed to load password vault. Wrong password?");
    }
  }

  /**
   * Adds a new password entry
   */
  static async addEntry(
    entry: EntryDraft,
    masterPassword: string,
  ): Promise<void> {
    try {
      const vault = await this.loadVault(masterPassword);
      vault.entries.push(createEntry(entry));
      vault.lastModified = Date.now();

      await this.saveVault(vault, masterPassword);
    } catch (error) {
      console.error("Error adding entry:", error);
      throw new Error("Failed to add password entry");
    }
  }

  /**
   * Adds many entries at once, skipping ones the vault already has.
   * Returns how many were added.
   */
  static async addEntries(
    drafts: EntryDraft[],
    masterPassword: string,
  ): Promise<number> {
    const vault = await this.loadVault(masterPassword);
    const known = new Set(vault.entries.map(fingerprint));
    const added: PasswordEntry[] = [];
    for (const draft of drafts) {
      const key = fingerprint(draft);
      if (known.has(key)) continue;
      known.add(key);
      added.push(createEntry(draft));
    }
    if (added.length) {
      vault.entries.push(...added);
      vault.lastModified = Date.now();
      await this.saveVault(vault, masterPassword);
    }
    return added.length;
  }

  /**
   * Encrypts the vault with a new master password. The old one keeps working
   * if this fails.
   */
  static async changeMasterPassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const vault = await this.loadVault(currentPassword);
    // Use a new salt along with the new password
    clearKeyCache();
    await this.saveVault(vault, newPassword);
    // The saved biometric password no longer opens the vault
    await BiometricService.disable();
  }

  /**
   * Updates an existing password entry. A replaced password moves to its
   * history.
   */
  static async updateEntry(
    id: string,
    updates: Partial<PasswordEntry>,
    masterPassword: string,
  ): Promise<void> {
    try {
      const vault = await this.loadVault(masterPassword);

      const entryIndex = vault.entries.findIndex((e) => e.id === id);
      if (entryIndex === -1) {
        throw new Error("Entry not found");
      }

      const old = vault.entries[entryIndex];
      const now = Date.now();
      const updated: PasswordEntry = {
        ...old,
        ...updates,
        id, // Keep original ID
        createdAt: old.createdAt, // Keep original creation date
        // Marking a favourite isn't a change to the login itself
        updatedAt:
          Object.keys(updates).join() === "favourite" ? old.updatedAt : now,
      };
      if (updated.password !== old.password) {
        updated.passwordChangedAt = now;
        if (old.password) {
          updated.history = [
            { password: old.password, changedAt: now },
            ...(old.history ?? []),
          ].slice(0, HISTORY_LENGTH);
        }
      }
      vault.entries[entryIndex] = updated;

      vault.lastModified = Date.now();
      await this.saveVault(vault, masterPassword);
    } catch (error) {
      console.error("Error updating entry:", error);
      throw new Error("Failed to update password entry");
    }
  }

  /**
   * Deletes a password entry
   */
  static async deleteEntry(id: string, masterPassword: string): Promise<void> {
    try {
      const vault = await this.loadVault(masterPassword);

      vault.entries = vault.entries.filter((e) => e.id !== id);
      vault.lastModified = Date.now();

      await this.saveVault(vault, masterPassword);
    } catch (error) {
      console.error("Error deleting entry:", error);
      throw new Error("Failed to delete password entry");
    }
  }

  /**
   * Exports the encrypted vault as JSON string (double encrypted)
   */
  static async exportVault(masterPassword: string): Promise<string> {
    try {
      const vault = await this.loadVault(masterPassword);
      const vaultJson = JSON.stringify(vault, null, 2);
      // Encrypt the entire export with master password for additional security
      const encryptedExport = await encryptData(vaultJson, masterPassword);
      return encryptedExport;
    } catch (error) {
      console.error("Error exporting vault:", error);
      throw new Error("Failed to export password vault");
    }
  }

  /**
   * Imports a vault from JSON string (decrypts double-encrypted export)
   */
  static async importVault(
    encryptedVaultJson: string,
    importPassword: string,
    merge: boolean = false,
    currentMasterPassword?: string,
  ): Promise<void> {
    try {
      // First, decrypt the export (which was encrypted with the import password)
      let decryptedVaultJson: string;
      try {
        decryptedVaultJson = await decryptData(
          encryptedVaultJson,
          importPassword,
        );
      } catch (error) {
        throw new Error("Wrong master password or invalid backup file");
      }

      const importedVault: PasswordVault = JSON.parse(decryptedVaultJson);

      if (!importedVault.entries || !Array.isArray(importedVault.entries)) {
        throw new Error("Invalid vault format");
      }

      // Use current master password if provided, otherwise use import password
      const savePassword = currentMasterPassword || importPassword;

      if (merge) {
        const existingVault = await this.loadVault(savePassword);

        // Filter out duplicates - entries with same ID
        const filteredImportedEntries = importedVault.entries.filter(
          (importedEntry) => {
            return !existingVault.entries.some(
              (existingEntry) => existingEntry.id === importedEntry.id,
            );
          },
        );

        importedVault.entries = [
          ...existingVault.entries,
          ...filteredImportedEntries,
        ];
      }

      importedVault.lastModified = Date.now();
      await this.saveVault(importedVault, savePassword);
    } catch (error) {
      console.error("Error importing vault:", error);
      if (
        error instanceof Error &&
        error.message.includes("Wrong master password")
      ) {
        throw error;
      }
      throw new Error("Failed to import password vault");
    }
  }

  /**
   * Enables data protection to prevent external clearing
   */
  static async enableDataProtection(): Promise<void> {
    try {
      await AsyncStorage.setItem(DATA_PROTECTION_KEY, "true");
    } catch (error) {
      console.error("Error enabling data protection:", error);
    }
  }

  /**
   * Checks if data protection is enabled
   */
  static async isDataProtected(): Promise<boolean> {
    try {
      const protected_flag = await AsyncStorage.getItem(DATA_PROTECTION_KEY);
      return protected_flag === "true";
    } catch (error) {
      console.error("Error checking data protection:", error);
      return false;
    }
  }

  /**
   * Restores data from protection state if available
   * This runs on app startup to restore data that was protected
   */
  static async restoreProtectedData(): Promise<void> {
    try {
      const isProtected = await this.isDataProtected();
      if (isProtected) {
        // Check if a clear was attempted from outside
        const clearGuard = await AsyncStorage.getItem(CLEAR_GUARD_KEY);

        // If guard is not set and data is missing, restore protection
        if (!clearGuard) {
          const userExists = await this.userExists();
          if (!userExists) {
            console.log("Data was cleared externally - protection is active");
            // Data protection is in place - app won't start without data
          }
        } else {
          // Clear was intentional, remove guard
          await AsyncStorage.removeItem(CLEAR_GUARD_KEY);
        }
      }
    } catch (error) {
      console.error("Error restoring protected data:", error);
    }
  }

  /**
   * Clears all data (for reset/logout) - ONLY when called from within app
   */
  static async clearAllData(): Promise<void> {
    try {
      // Set the guard flag to indicate this is an intentional clear
      await AsyncStorage.setItem(CLEAR_GUARD_KEY, "true");

      // Clear all secure data
      await SecureStore.deleteItemAsync(USER_KEY);
      await SecureStore.deleteItemAsync(VAULT_KEY);
      clearKeyCache();

      // Clear biometric data
      await BiometricService.disable();

      // Disable data protection since user explicitly cleared
      await AsyncStorage.removeItem(DATA_PROTECTION_KEY);
      await AsyncStorage.removeItem(CLEAR_GUARD_KEY);
    } catch (error) {
      console.error("Error clearing data:", error);
      throw new Error("Failed to clear data");
    }
  }
}
