import assert from "node:assert/strict";
import { test } from "node:test";
import { checkVault } from "../utils/health.ts";

const DAY = 86_400_000;
const NOW = 1000 * DAY;
const entry = (id, password, more) => ({ id, title: id, username: "", password, createdAt: 0, updatedAt: NOW, ...more });

test("weak, reused and old passwords are found", () => {
  const health = checkVault(
    [
      entry("a", "kV7#mQ2x!Lr9Tz@wB4pe"),
      entry("b", "kV7#mQ2x!Lr9Tz@wB4pe"),
      entry("c", "sunshine1", { passwordChangedAt: NOW - 366 * DAY }),
      entry("d", "h8&Nq0Zs^c5YdR2uPw3!", { updatedAt: NOW - 400 * DAY }),
      entry("note", "", { kind: "note", updatedAt: 0 }),
      entry("card", "", { kind: "card", updatedAt: 0 }),
    ],
    NOW,
  );
  assert.deepEqual([...health.weak], ["c"]);
  assert.deepEqual([...health.reused].sort(), ["a", "b"]);
  assert.deepEqual([...health.old], ["c", "d"]);
});
