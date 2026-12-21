import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateSecurePassword,
  validatePasswordStrength,
} from "../utils/encryption.ts";

test("generated passwords have the requested length and every character type", () => {
  for (let i = 0; i < 500; i++) {
    const password = generateSecurePassword(16);
    assert.equal(password.length, 16);
    assert.ok(validatePasswordStrength(password).isValid, password);
  }
});

test("generated passwords do not use Math.random", (t) => {
  t.mock.method(Math, "random", () => {
    throw new Error("Math.random must not be used");
  });
  assert.notEqual(generateSecurePassword(), generateSecurePassword());
});

test("the guaranteed characters are not stuck in fixed positions", () => {
  const firsts = Array.from({ length: 300 }, () => generateSecurePassword()[0]);
  assert.ok(firsts.some((c) => /[a-z]/.test(c)));
  assert.ok(firsts.some((c) => /[0-9]/.test(c)));
  assert.ok(firsts.some((c) => /[A-Z]/.test(c)));
});
