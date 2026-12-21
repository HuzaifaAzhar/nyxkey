export interface PasswordEntry {
  id: string;
  title: string;
  username: string;
  password: string;
  website?: string;
  notes?: string;
  category?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PasswordVault {
  entries: PasswordEntry[];
  lastModified: number;
}

export interface User {
  /** Only on accounts from before version 2, removed at their next login */
  hashedMasterPassword?: string;
  createdAt: number;
}
