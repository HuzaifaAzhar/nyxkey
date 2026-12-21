import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { failures, items } from "expo-secure-store";
import { StorageService } from "../services/storage.ts";
import { clearKeyCache, decryptData, encryptData } from "../utils/encryption.ts";

const USER = "password_manager_user";
const VAULT = "password_manager_vault";
const PASSWORD = "Correct#Horse1";
const entry = { title: "Mail", username: "me", password: "pä$$ 🔑" };

// Written by the original CryptoJS code
const legacy = JSON.parse(
  readFileSync(new URL("./legacy-fixture.json", import.meta.url), "utf8"),
);
const seedLegacy = () => {
  items.set(
    USER,
    JSON.stringify({ hashedMasterPassword: legacy.hash, createdAt: 5 }),
  );
  items.set(VAULT, legacy.encrypted);
};

beforeEach(() => {
  items.clear();
  failures.set = failures.get = null;
  clearKeyCache();
});

test("a new account stores no password hash and only opens with its password", async () => {
  await StorageService.createUser(PASSWORD);
  await StorageService.addEntry(entry, PASSWORD);
  assert.ok(!items.get(USER).includes("hashed"));
  assert.ok(!items.get(VAULT).includes("Mail"));

  clearKeyCache();
  assert.equal(await StorageService.verifyMasterPassword("Wrong#Pass1"), false);
  assert.equal(await StorageService.verifyMasterPassword(PASSWORD), true);
  const vault = await StorageService.loadVault(PASSWORD);
  assert.equal(vault.entries[0].password, entry.password);
});

test("the cached key does not let a wrong password in", async () => {
  await StorageService.createUser(PASSWORD);
  assert.equal(await StorageService.verifyMasterPassword("Wrong#Pass1"), false);
});

test("each save uses a new IV, and each account a new salt", async () => {
  const a = JSON.parse(await encryptData("x", PASSWORD));
  const b = JSON.parse(await encryptData("x", PASSWORD));
  clearKeyCache();
  const c = JSON.parse(await encryptData("x", PASSWORD));
  assert.notEqual(a.iv, b.iv);
  assert.equal(a.salt, b.salt);
  assert.notEqual(a.salt, c.salt);
});

test("changed data and weakened settings are rejected", async () => {
  const payload = JSON.parse(await encryptData("secret", PASSWORD));
  const data = Buffer.from(payload.data, "base64");
  data[0] ^= 1;
  await assert.rejects(
    decryptData(
      JSON.stringify({ ...payload, data: data.toString("base64") }),
      PASSWORD,
    ),
  );
  await assert.rejects(
    decryptData(JSON.stringify({ ...payload, iterations: 1 }), PASSWORD),
  );
});

test("a legacy account is upgraded at login without losing entries", async () => {
  seedLegacy();
  assert.equal(await StorageService.verifyMasterPassword("Wrong#Pass1"), false);
  assert.equal(items.get(VAULT), legacy.encrypted);

  assert.equal(await StorageService.verifyMasterPassword(legacy.password), true);
  assert.equal(JSON.parse(items.get(VAULT)).v, 2);
  assert.deepEqual(JSON.parse(items.get(USER)), { createdAt: 5 });

  clearKeyCache();
  assert.equal(await StorageService.verifyMasterPassword(legacy.password), true);
  assert.deepEqual(
    await StorageService.loadVault(legacy.password),
    legacy.vault,
  );
});

test("an interrupted upgrade keeps the vault usable and is retried", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const key of [VAULT, USER]) {
    items.clear();
    seedLegacy();
    failures.set = key;
    assert.equal(await StorageService.verifyMasterPassword(legacy.password), true);
    assert.deepEqual(
      await StorageService.loadVault(legacy.password),
      legacy.vault,
    );
    failures.set = null;
    clearKeyCache();
    assert.equal(await StorageService.verifyMasterPassword(legacy.password), true);
    assert.equal(JSON.parse(items.get(USER)).hashedMasterPassword, undefined);
    assert.deepEqual(
      await StorageService.loadVault(legacy.password),
      legacy.vault,
    );
  }
});

test("old and new backups import under a different master password", async () => {
  await StorageService.createUser("Other#Pass1");
  await StorageService.addEntry(entry, "Other#Pass1");
  const backup = await StorageService.exportVault("Other#Pass1");

  items.clear();
  clearKeyCache();
  await StorageService.createUser(PASSWORD);
  await StorageService.importVault(backup, "Other#Pass1", true, PASSWORD);
  await StorageService.importVault(
    legacy.encrypted,
    legacy.password,
    true,
    PASSWORD,
  );
  clearKeyCache();
  assert.equal(await StorageService.verifyMasterPassword(PASSWORD), true);
  assert.equal((await StorageService.loadVault(PASSWORD)).entries.length, 2);
});

test("importing with the wrong password fails and keeps the vault", async (t) => {
  t.mock.method(console, "error", () => {});
  await StorageService.createUser(PASSWORD);
  await StorageService.addEntry(entry, PASSWORD);
  await assert.rejects(
    StorageService.importVault(legacy.encrypted, "Nope#Pass1", false, PASSWORD),
    /Wrong master password/,
  );
  assert.equal((await StorageService.loadVault(PASSWORD)).entries.length, 1);
});
