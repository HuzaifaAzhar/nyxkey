import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { items as plain } from "@react-native-async-storage/async-storage";
import { failures, items as secure, options } from "expo-secure-store";
import { BiometricService } from "../services/biometric.ts";

const KEY = "biometric_master_password";
const LEGACY = "cached_master_password";
const PASSWORD = "Correct#Horse1";
const seedLegacy = () => {
  plain.set("biometric_enabled", "true");
  plain.set(LEGACY, PASSWORD);
};

beforeEach(() => {
  plain.clear();
  secure.clear();
  failures.set = failures.get = null;
});

test("the password is only stored behind a biometric check", async () => {
  await BiometricService.enable(PASSWORD);
  assert.equal(options.get(KEY).requireAuthentication, true);
  assert.ok(![...plain.values()].includes(PASSWORD));
  assert.equal(await BiometricService.getPassword(), PASSWORD);
});

test("disabling removes every copy", async () => {
  seedLegacy();
  secure.set(KEY, PASSWORD);
  await BiometricService.disable();
  assert.equal(plain.size + secure.size, 0);
});

test("an unencrypted password is moved to secure storage", async () => {
  seedLegacy();
  await BiometricService.migrateLegacyPassword(PASSWORD, false);
  assert.equal(plain.has(LEGACY), false);
  assert.equal(secure.get(KEY), PASSWORD);
  assert.equal(await BiometricService.isEnabled(), true);
});

test("a failed move only deletes the old copy when it is safe to", async (t) => {
  t.mock.method(console, "error", () => {});
  seedLegacy();
  failures.set = KEY;
  await BiometricService.migrateLegacyPassword(PASSWORD, false);
  assert.equal(plain.get(LEGACY), PASSWORD);
  await BiometricService.migrateLegacyPassword(PASSWORD, true);
  assert.equal(plain.has(LEGACY), false);
  assert.equal(await BiometricService.isEnabled(), false);
});
