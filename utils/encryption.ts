import CryptoJS from "crypto-js";
import "react-native-get-random-values";
import {
  Buffer,
  createCipheriv,
  createDecipheriv,
  pbkdf2,
  randomBytes,
} from "react-native-quick-crypto";

const VERSION = 2;
const ITERATIONS = 600_000;
// Refuse files that would make key derivation trivially weak or never finish
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 5_000_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const IV_BYTES = 12;

interface EncryptedPayload {
  v: number;
  kdf: "pbkdf2-sha256";
  iterations: number;
  salt: string;
  iv: string;
  data: string;
  tag: string;
}

interface DerivedKey {
  password: string;
  salt: string;
  iterations: number;
  key: Buffer;
}

// Deriving a key is deliberately slow, so the current vault's key is kept in
// memory until logout.
let cachedKey: DerivedKey | null = null;

const deriveKey = (
  password: string,
  salt: string,
  iterations: number,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    pbkdf2(
      password,
      Buffer.from(salt, "base64"),
      iterations,
      KEY_BYTES,
      "sha256",
      (error, key) => {
        if (error || !key) reject(error ?? new Error("Key derivation failed"));
        else resolve(key as Buffer);
      },
    );
  });

/**
 * Forgets the derived key. Call this on logout.
 */
export const clearKeyCache = (): void => {
  cachedKey = null;
};

/**
 * Encrypts data with AES-256-GCM, using a key derived from the master password
 * with PBKDF2-SHA256 and a random salt
 * @param data - The data to encrypt
 * @param masterPassword - The master password
 * @returns Encrypted payload as a JSON string
 */
export const encryptData = async (
  data: string,
  masterPassword: string,
): Promise<string> => {
  try {
    let derived = cachedKey;
    if (
      !derived ||
      derived.password !== masterPassword ||
      derived.iterations !== ITERATIONS
    ) {
      const salt = Buffer.from(randomBytes(SALT_BYTES)).toString("base64");
      derived = {
        password: masterPassword,
        salt,
        iterations: ITERATIONS,
        key: await deriveKey(masterPassword, salt, ITERATIONS),
      };
      cachedKey = derived;
    }

    const iv = Buffer.from(randomBytes(IV_BYTES));
    const cipher = createCipheriv("aes-256-gcm", derived.key, iv);
    const encrypted = Buffer.concat([
      Buffer.from(cipher.update(Buffer.from(data, "utf8"))),
      Buffer.from(cipher.final()),
    ]);

    const payload: EncryptedPayload = {
      v: VERSION,
      kdf: "pbkdf2-sha256",
      iterations: derived.iterations,
      salt: derived.salt,
      iv: iv.toString("base64"),
      data: encrypted.toString("base64"),
      tag: Buffer.from(cipher.getAuthTag()).toString("base64"),
    };
    return JSON.stringify(payload);
  } catch (error) {
    console.error("Encryption error:", error);
    throw new Error("Failed to encrypt data");
  }
};

/**
 * Checks for the format used before version 2 (CryptoJS AES with its default
 * key derivation)
 */
export const isLegacyData = (encryptedData: string): boolean =>
  !encryptedData.trimStart().startsWith("{");

const decryptLegacyData = (
  encryptedData: string,
  masterPassword: string,
): string => {
  const decrypted = CryptoJS.AES.decrypt(
    encryptedData.trim(),
    masterPassword,
  ).toString(CryptoJS.enc.Utf8);
  if (!decrypted) {
    throw new Error("Invalid password or corrupted data");
  }
  return decrypted;
};

/**
 * Decrypts data from encryptData, or from the older CryptoJS format
 * @param encryptedData - The encrypted data
 * @param masterPassword - The master password
 * @returns Decrypted string
 */
export const decryptData = async (
  encryptedData: string,
  masterPassword: string,
): Promise<string> => {
  try {
    if (isLegacyData(encryptedData)) {
      return decryptLegacyData(encryptedData, masterPassword);
    }

    const payload: EncryptedPayload = JSON.parse(encryptedData);
    const { salt, iterations } = payload;
    const tag = Buffer.from(payload.tag, "base64");
    if (
      payload.v !== VERSION ||
      payload.kdf !== "pbkdf2-sha256" ||
      !Number.isInteger(iterations) ||
      iterations < MIN_ITERATIONS ||
      iterations > MAX_ITERATIONS ||
      tag.length !== 16
    ) {
      throw new Error("Unsupported encrypted data");
    }

    const isCached =
      cachedKey?.password === masterPassword &&
      cachedKey.salt === salt &&
      cachedKey.iterations === iterations;
    const key = isCached
      ? cachedKey!.key
      : await deriveKey(masterPassword, salt, iterations);

    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(payload.iv, "base64"),
    );
    decipher.setAuthTag(tag);
    // final() throws if the password is wrong or the data was changed
    const decrypted = Buffer.concat([
      Buffer.from(decipher.update(Buffer.from(payload.data, "base64"))),
      Buffer.from(decipher.final()),
    ]).toString("utf8");

    // Keep the first key that works (the vault's), not one from an import
    cachedKey ??= { password: masterPassword, salt, iterations, key };
    return decrypted;
  } catch {
    throw new Error(
      "Failed to decrypt data. Invalid password or corrupted data.",
    );
  }
};

/**
 * Hashes a password the way accounts created before version 2 stored it. Only
 * used to check the password once, before upgrading those accounts.
 */
export const legacyHashPassword = (password: string): string => {
  return CryptoJS.SHA256(password).toString();
};

/**
 * Validates password strength
 * @param password - The password to validate
 * @returns Object with isValid flag and error message
 */
export const validatePasswordStrength = (
  password: string,
): { isValid: boolean; message: string } => {
  if (password.length < 8) {
    return {
      isValid: false,
      message: "Password must be at least 8 characters long",
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      isValid: false,
      message: "Password must contain at least one uppercase letter",
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      isValid: false,
      message: "Password must contain at least one lowercase letter",
    };
  }

  if (!/[0-9]/.test(password)) {
    return {
      isValid: false,
      message: "Password must contain at least one number",
    };
  }

  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    return {
      isValid: false,
      message: "Password must contain at least one special character",
    };
  }

  return { isValid: true, message: "Password is strong" };
};

/**
 * Returns an unbiased random integer from 0 to max - 1, using the system's
 * secure random source
 */
const secureRandomInt = (max: number): number => {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
};

/**
 * Generates a random secure password
 * @param length - Length of the password (at least 4)
 * @param symbols - Whether to include symbols
 * @returns Generated password
 */
export const generateSecurePassword = (
  length: number = 16,
  symbols: boolean = true,
): string => {
  const groups = [
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "abcdefghijklmnopqrstuvwxyz",
    "0123456789",
    ...(symbols ? ["!@#$%^&*()_+-=[]{}|;:,.<>?"] : []),
  ];
  const allChars = groups.join("");
  const pick = (chars: string) => chars[secureRandomInt(chars.length)];

  // At least one character from each group, then fill the rest randomly
  const password = groups.map(pick);
  while (password.length < length) {
    password.push(pick(allChars));
  }

  // Fisher-Yates shuffle
  for (let i = password.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [password[i], password[j]] = [password[j], password[i]];
  }

  return password.join("");
};
