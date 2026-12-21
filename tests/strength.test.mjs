import assert from "node:assert/strict";
import { test } from "node:test";
import { generateSecurePassword } from "../utils/encryption.ts";
import { passwordStrength } from "../utils/strength.ts";

test("patterns and common words are weak, whatever their length", () => {
  for (const p of ["", "abc", "aaaaaaaaaaaaaaaa", "Password123!", "12345678901"]) {
    assert.equal(passwordStrength(p).label, "Weak", p);
  }
});

test("generated passwords are strong", () => {
  for (let i = 0; i < 200; i++) {
    const p = generateSecurePassword(20);
    assert.equal(passwordStrength(p).label, "Strong", p);
  }
});

test("the score stays between 0 and 1", () => {
  assert.equal(passwordStrength("").score, 0);
  assert.equal(passwordStrength(generateSecurePassword(64)).score, 1);
});

test("symbols can be left out of generated passwords", () => {
  for (let i = 0; i < 200; i++) {
    assert.match(generateSecurePassword(12, false), /^[A-Za-z0-9]{12}$/);
  }
});
