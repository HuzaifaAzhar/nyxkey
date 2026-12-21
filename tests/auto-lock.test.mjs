import assert from "node:assert/strict";
import { test } from "node:test";
import { AppState } from "react-native";
import { watchAutoLock, withFileGrace } from "../utils/auto-lock.ts";

const away = (t, seconds) => {
  AppState.set("background");
  t.mock.timers.tick(seconds * 1000);
  AppState.set("active");
};
const watch = (t, seconds) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const state = { locks: 0 };
  state.stop = watchAutoLock(seconds, () => state.locks++);
  return state;
};

test("locks only after enough time away", (t) => {
  const app = watch(t, 60);
  away(t, 59);
  assert.equal(app.locks, 0);
  away(t, 60);
  assert.equal(app.locks, 1);
  app.stop();
  away(t, 600);
  assert.equal(app.locks, 1);
});

test("a system prompt over the app doesn't count as leaving", (t) => {
  const app = watch(t, 0);
  AppState.set("inactive");
  AppState.set("active");
  assert.equal(app.locks, 0);
  AppState.set("background");
  assert.equal(app.locks, 1);
  app.stop();
});

test("choosing a file allows extra time, but not forever", async (t) => {
  const app = watch(t, 0);
  await withFileGrace(async () => away(t, 100));
  assert.equal(app.locks, 0);
  await withFileGrace(async () => away(t, 301));
  assert.equal(app.locks, 1);
  app.stop();
});

test("never means never", (t) => {
  const app = watch(t, null);
  away(t, 1_000_000);
  assert.equal(app.locks, 0);
});
