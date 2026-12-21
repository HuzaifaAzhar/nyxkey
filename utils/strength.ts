export interface Strength {
  /** 0 to 1. Drawn as the phase of the moon. */
  score: number;
  label: "Weak" | "Fair" | "Strong";
}

const COMMON = /pass(word)?|qwert|asdf|letmein|welcome|admin|iloveyou/i;
const FULL_MOON_BITS = 90;

/** Share of characters that don't just repeat or continue the one before */
const variety = (password: string): number => {
  let fresh = 1;
  for (let i = 1; i < password.length; i++) {
    const step = password.charCodeAt(i) - password.charCodeAt(i - 1);
    if (Math.abs(step) > 1) fresh++;
  }
  return fresh / password.length;
};

/**
 * Rough estimate of how hard a password is to guess, from its length, the
 * kinds of characters in it, and obvious patterns.
 */
export const passwordStrength = (password: string): Strength => {
  if (!password) return { score: 0, label: "Weak" };

  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 30;

  let bits = password.length * Math.log2(pool) * variety(password);
  if (COMMON.test(password)) bits *= 0.4;

  return {
    score: Math.min(1, bits / FULL_MOON_BITS),
    label: bits < 45 ? "Weak" : bits < 70 ? "Fair" : "Strong",
  };
};
