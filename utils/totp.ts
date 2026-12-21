import { Buffer, createHmac } from "react-native-quick-crypto";

export interface TotpConfig {
  secret: string;
  digits: number;
  /** Seconds each code lasts */
  period: number;
  algorithm: "sha1" | "sha256" | "sha512";
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const cleanSecret = (secret: string): string | null => {
  const cleaned = secret.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  return /^[A-Z2-7]{8,}$/.test(cleaned) ? cleaned : null;
};

/**
 * Reads what a site shows when setting up two-factor codes: a setup key, or
 * the otpauth:// link inside its QR code. Returns null if it's neither.
 */
export const parseTotp = (input: string): TotpConfig | null => {
  const text = input.trim();
  if (!/^otpauth:/i.test(text)) {
    const secret = cleanSecret(text);
    return secret === null
      ? null
      : { secret, digits: 6, period: 30, algorithm: "sha1" };
  }
  if (!/^otpauth:\/\/totp\//i.test(text)) return null;

  const params = new Map<string, string>();
  for (const pair of (text.split("?")[1] ?? "").split("&")) {
    const [key, value = ""] = pair.split("=");
    try {
      params.set(key.toLowerCase(), decodeURIComponent(value));
    } catch {
      return null;
    }
  }
  const secret = cleanSecret(params.get("secret") ?? "");
  const digits = Number(params.get("digits") || 6);
  const period = Number(params.get("period") || 30);
  const algorithm = (params.get("algorithm") || "SHA1")
    .toLowerCase()
    .replace("-", "");
  if (
    !secret ||
    ![6, 7, 8].includes(digits) ||
    !Number.isInteger(period) ||
    period < 10 ||
    period > 300 ||
    (algorithm !== "sha1" && algorithm !== "sha256" && algorithm !== "sha512")
  ) {
    return null;
  }
  return { secret, digits, period, algorithm };
};

const decodeBase32 = (secret: string): number[] => {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of secret) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
      value &= (1 << bits) - 1;
    }
  }
  return bytes;
};

/** The code for a moment in time (RFC 6238) */
export const totpCode = (config: TotpConfig, now: number): string => {
  let counter = Math.floor(now / 1000 / config.period);
  const message = new Array<number>(8).fill(0);
  for (let i = 7; i >= 0; i--) {
    message[i] = counter % 256;
    counter = Math.floor(counter / 256);
  }
  const hash = createHmac(
    config.algorithm,
    Buffer.from(decodeBase32(config.secret)),
  )
    .update(Buffer.from(message))
    .digest();
  const offset = hash[hash.length - 1] & 15;
  const number =
    (hash[offset] & 127) * 2 ** 24 +
    hash[offset + 1] * 2 ** 16 +
    hash[offset + 2] * 2 ** 8 +
    hash[offset + 3];
  return String(number % 10 ** config.digits).padStart(config.digits, "0");
};

export const secondsLeft = (config: TotpConfig, now: number): number =>
  config.period - (Math.floor(now / 1000) % config.period);
