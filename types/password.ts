export type EntryKind = "login" | "card" | "note";

export interface PaymentCard {
  holder: string;
  number: string;
  expiry: string;
  code: string;
}

export interface PastPassword {
  password: string;
  /** When it was replaced */
  changedAt: number;
}

export interface PasswordEntry {
  id: string;
  /** Missing on entries from before version 1.2, which are all logins */
  kind?: EntryKind;
  title: string;
  username: string;
  email?: string;
  password: string;
  website?: string;
  notes?: string;
  category?: string;
  favourite?: boolean;
  /** A two-factor setup key or otpauth:// link */
  totp?: string;
  card?: PaymentCard;
  /** Most recent first */
  history?: PastPassword[];
  passwordChangedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type EntryDraft = Omit<
  PasswordEntry,
  "id" | "createdAt" | "updatedAt" | "history" | "passwordChangedAt"
>;

export interface PasswordVault {
  entries: PasswordEntry[];
  lastModified: number;
}

export interface User {
  /** Only on accounts from before version 2, removed at their next login */
  hashedMasterPassword?: string;
  createdAt: number;
}
