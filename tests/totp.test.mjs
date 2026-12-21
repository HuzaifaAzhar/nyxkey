import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTotp, secondsLeft, totpCode } from "../utils/totp.ts";

const base32 = (text) => {
  const bits = [...Buffer.from(text)].map((b) => b.toString(2).padStart(8, "0")).join("");
  return bits.match(/.{1,5}/g).map((b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(b.padEnd(5, "0"), 2)]).join("");
};

test("codes match the RFC 6238 test vectors", () => {
  const seed = "1234567890".repeat(7);
  for (const [algorithm, length, expected] of [
    ["sha1", 20, ["94287082", "07081804", "14050471", "89005924", "69279037", "65353130"]],
    ["sha256", 32, ["46119246", "68084774", "67062674", "91819424", "90698825", "77737706"]],
    ["sha512", 64, ["90693936", "25091201", "99943326", "93441116", "38618901", "47863826"]],
  ]) {
    const config = { secret: base32(seed.slice(0, length)), digits: 8, period: 30, algorithm };
    const times = [59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000];
    assert.deepEqual(times.map((t) => totpCode(config, t * 1000)), expected, algorithm);
  }
});

test("setup keys and otpauth links are read", () => {
  const plain = { secret: "JBSWY3DPEHPK3PXP", digits: 6, period: 30, algorithm: "sha1" };
  assert.deepEqual(parseTotp(" jbsw y3dp-ehpk 3pxp "), plain);
  assert.deepEqual(parseTotp("otpauth://totp/GitHub:mia?secret=JBSWY3DPEHPK3PXP&issuer=GitHub"), plain);
  assert.deepEqual(
    parseTotp("otpauth://totp/X?secret=JBSWY3DPEHPK3PXP&algorithm=SHA256&digits=8&period=60"),
    { ...plain, digits: 8, period: 60, algorithm: "sha256" },
  );
});

test("anything else is refused", () => {
  for (const bad of ["", "123456", "not a key!", "otpauth://hotp/X?secret=JBSWY3DPEHPK3PXP", "otpauth://totp/X", "otpauth://totp/X?secret=JBSWY3DPEHPK3PXP&period=0", "otpauth://totp/X?secret=%E0%A4%A"]) {
    assert.equal(parseTotp(bad), null, bad);
  }
});

test("the countdown restarts with each code", () => {
  const config = parseTotp("JBSWY3DPEHPK3PXP");
  assert.equal(secondsLeft(config, 0), 30);
  assert.equal(secondsLeft(config, 29_999), 1);
  assert.equal(secondsLeft(config, 30_000), 30);
});
