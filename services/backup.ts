import { StorageService } from "@/services/storage";
import type { EntryDraft } from "@/types/password";
import { withFileGrace } from "@/utils/auto-lock";
import { entriesFromCsv } from "@/utils/csv";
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

  // The phone's date, not UTC
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
  const file = new File(
    Paths.cache,
    `${PREFIX}${day}${encrypted ? "" : "-plain-text"}.json`,
  );
  file.create({ overwrite: true });
  await file.write(content);
  await withFileGrace(() =>
    Sharing.shareAsync(file.uri, {
      mimeType: "application/json",
      dialogTitle: "Save your backup",
      UTI: "public.json",
    }),
  );
  if (Platform.OS === "ios") deleteOldExports();
};

export type ImportFile =
  /** A backup that needs its master password */
  | { type: "encrypted"; content: string }
  /** Logins from another app's CSV, or from a plain text backup */
  | { type: "entries"; entries: EntryDraft[] }
  | { type: "unknown" };

const isEntry = (value: unknown): value is EntryDraft => {
  const entry = value as Partial<EntryDraft> | null;
  return (
    typeof entry?.title === "string" &&
    typeof entry.username === "string" &&
    typeof entry.password === "string"
  );
};

const readImport = (content: string): ImportFile => {
  let json: { entries?: unknown } | null = null;
  try {
    json = JSON.parse(content);
  } catch {
    const entries = entriesFromCsv(content);
    if (entries) return { type: "entries", entries };
    // Encrypted backups from the first versions aren't JSON
    if (/^U2FsdGVk/.test(content)) return { type: "encrypted", content };
    return { type: "unknown" };
  }
  if (Array.isArray(json?.entries)) {
    return { type: "entries", entries: json.entries.filter(isEntry) };
  }
  return json && "kdf" in json
    ? { type: "encrypted", content }
    : { type: "unknown" };
};

/** Lets the user choose a file to import. Returns null if cancelled. */
export const pickImport = async (): Promise<ImportFile | null> => {
  const result = await withFileGrace(() =>
    DocumentPicker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
    }),
  );
  if (result.canceled || !result.assets?.length) return null;
  const copy = new File(result.assets[0].uri);
  try {
    return readImport(await copy.text());
  } finally {
    copy.delete();
  }
};
