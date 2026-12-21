import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import * as Clipboard from "expo-clipboard";
import { AppState } from "react-native";
import { copySecret } from "../utils/clipboard.ts";

const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => AppState.set("active"));

test("clears the secret after 30 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await copySecret("s3cret");
  t.mock.timers.tick(29_999);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "s3cret");
  t.mock.timers.tick(1);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "");
});

test("leaves the clipboard alone if something else was copied", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await copySecret("s3cret");
  await Clipboard.setStringAsync("other");
  t.mock.timers.tick(30_000);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "other");
});

test("copying again restarts the timer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await copySecret("same");
  t.mock.timers.tick(20_000);
  await copySecret("same");
  t.mock.timers.tick(20_000);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "same");
  t.mock.timers.tick(10_000);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "");
});

test("waits until the app is active again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await copySecret("s3cret");
  AppState.set("background");
  t.mock.timers.tick(30_000);
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "s3cret");
  AppState.set("active");
  await flush();
  assert.equal(await Clipboard.getStringAsync(), "");
});
