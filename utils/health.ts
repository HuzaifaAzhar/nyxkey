import type { PasswordEntry } from "@/types/password";
import { passwordStrength } from "@/utils/strength";

const DAY = 24 * 60 * 60 * 1000;
export const OLD_AFTER_DAYS = 365;

export interface VaultHealth {
  /** Entry IDs */
  weak: Set<string>;
  reused: Set<string>;
  old: Set<string>;
}

export const isLogin = (entry: PasswordEntry): boolean =>
  (entry.kind ?? "login") === "login";

/** Finds logins whose passwords should be changed */
export const checkVault = (
  entries: PasswordEntry[],
  now: number,
): VaultHealth => {
  const health: VaultHealth = {
    weak: new Set(),
    reused: new Set(),
    old: new Set(),
  };
  const firstUse = new Map<string, string>();

  for (const entry of entries) {
    if (!isLogin(entry) || !entry.password) continue;
    if (passwordStrength(entry.password).label === "Weak") {
      health.weak.add(entry.id);
    }
    const other = firstUse.get(entry.password);
    if (other === undefined) firstUse.set(entry.password, entry.id);
    else health.reused.add(other).add(entry.id);

    const changed = entry.passwordChangedAt ?? entry.updatedAt;
    if (now - changed > OLD_AFTER_DAYS * DAY) health.old.add(entry.id);
  }
  return health;
};
