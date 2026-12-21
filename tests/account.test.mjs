import assert from "node:assert/strict";
import { test } from "node:test";
import { accountOf } from "../utils/account.ts";

test("an email in the username field counts as the email", () => {
  assert.deepEqual(accountOf({ username: "mia@larsen.example" }), { username: "", email: "mia@larsen.example" });
  assert.deepEqual(accountOf({ username: "mia" }), { username: "mia", email: "" });
  assert.deepEqual(accountOf({ username: "@mia" }), { username: "@mia", email: "" });
});

test("a login can have both", () => {
  const both = { username: "mia@old.example", email: "mia@new.example" };
  assert.deepEqual(accountOf(both), both);
});
