import { useAuth } from "@/contexts/auth-context";
import { StorageService } from "@/services/storage";
import type { PasswordEntry } from "@/types/password";
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type LoginDraft = Omit<PasswordEntry, "id" | "createdAt" | "updatedAt">;

interface VaultContextType {
  /** Null until the vault has loaded */
  entries: PasswordEntry[] | null;
  failed: boolean;
  reload: () => Promise<void>;
  save: (draft: LoginDraft, id?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const VaultContext = createContext<VaultContextType | undefined>(undefined);

const byTitle = (a: PasswordEntry, b: PasswordEntry) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: "base" });

/** Holds the decrypted logins while the vault is unlocked */
export const VaultProvider = ({ children }: { children: ReactNode }) => {
  const { masterPassword } = useAuth();
  const [entries, setEntries] = useState<PasswordEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!masterPassword) return;
    try {
      const vault = await StorageService.loadVault(masterPassword);
      setEntries([...vault.entries].sort(byTitle));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [masterPassword]);

  useEffect(() => {
    if (!masterPassword) return;
    let current = true;
    StorageService.loadVault(masterPassword).then(
      (vault) => {
        if (!current) return;
        setEntries([...vault.entries].sort(byTitle));
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
      setEntries(null);
    };
  }, [masterPassword]);

  const save = async (draft: LoginDraft, id?: string) => {
    if (!masterPassword) return;
    if (id) await StorageService.updateEntry(id, draft, masterPassword);
    else await StorageService.addEntry(draft, masterPassword);
    await reload();
  };

  const remove = async (id: string) => {
    if (!masterPassword) return;
    await StorageService.deleteEntry(id, masterPassword);
    await reload();
  };

  return (
    <VaultContext.Provider value={{ entries, failed, reload, save, remove }}>
      {children}
    </VaultContext.Provider>
  );
};

export const useVault = () => {
  const context = useContext(VaultContext);
  if (!context) throw new Error("useVault must be used within VaultProvider");
  return context;
};
