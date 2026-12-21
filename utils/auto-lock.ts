import { AppState } from "react-native";

// Choosing or sharing a file can count as leaving the app
const FILE_GRACE_SECONDS = 300;
let filesOpen = 0;

/** Allows extra time away while a file picker or share sheet is open */
export const withFileGrace = async <T>(task: () => Promise<T>): Promise<T> => {
  filesOpen++;
  try {
    return await task();
  } finally {
    filesOpen--;
  }
};

/**
 * Calls `lock` when the app has been in the background for long enough.
 * Timers pause in the background, so the time is checked on return.
 * @param seconds - 0 locks as soon as the app is left, null never locks
 * @returns a function that stops watching
 */
export const watchAutoLock = (
  seconds: number | null,
  lock: () => void,
): (() => void) => {
  if (seconds === null) return () => {};
  let away: { since: number; limit: number } | null = null;

  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "background") {
      const limit = filesOpen ? Math.max(seconds, FILE_GRACE_SECONDS) : seconds;
      if (limit === 0) lock();
      else away ??= { since: Date.now(), limit };
    } else if (state === "active" && away) {
      const { since, limit } = away;
      away = null;
      if (Date.now() - since >= limit * 1000) lock();
    }
  });
  return () => subscription.remove();
};
