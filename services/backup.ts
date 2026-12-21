import { StorageService } from "@/services/storage";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

const PREFIX = "nyxkey-backup-";

/**
 * Deletes exports left in the cache. Runs at launch, because on Android the
 * receiving app may still be reading the file when the share sheet closes.
 */
export const deleteOldExports = (): void => {
  if (Platform.OS === "web") return;
  try {
    for (const item of Paths.cache.list()) {
      if (item instanceof File && item.name.startsWith(PREFIX)) item.delete();
    }
  } catch (error) {
    console.error("Error deleting old exports:", error);
  }
};

export const exportVault = async (
  masterPassword: string,
  encrypted: boolean,
): Promise<void> => {
  const content = encrypted
    ? await StorageService.exportVault(masterPassword)
    : JSON.stringify(await StorageService.loadVault(masterPassword), null, 2);

  const day = new Date().toISOString().slice(0, 10);
  const file = new File(
    Paths.cache,
    `${PREFIX}${day}${encrypted ? "" : "-plain-text"}.json`,
  );
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Save your backup",
    UTI: "public.json",
  });
  if (Platform.OS === "ios") deleteOldExports();
};

/** Lets the user choose a backup. Returns its contents, or null if cancelled. */
export const pickBackup = async (): Promise<string | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const copy = new File(result.assets[0].uri);
  try {
    return await copy.text();
  } finally {
    copy.delete();
  }
};
