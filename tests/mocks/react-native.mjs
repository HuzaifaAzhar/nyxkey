const listeners = new Set();
export const AppState = {
  currentState: "active",
  addEventListener(_event, listener) {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  },
  set(state) {
    this.currentState = state;
    [...listeners].forEach((listener) => listener(state));
  },
};
