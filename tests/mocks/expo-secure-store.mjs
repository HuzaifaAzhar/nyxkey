export const items = new Map();
export const options = new Map();
export const failures = { set: null, get: null };
export const setItemAsync = async (key, value, opts = {}) => {
  if (failures.set === key) throw new Error("write failed");
  items.set(key, value);
  options.set(key, opts);
};
export const getItemAsync = async (key) => {
  if (failures.get === key) throw new Error("read failed");
  return items.get(key) ?? null;
};
export const deleteItemAsync = async (key) => void items.delete(key);
export const canUseBiometricAuthentication = () => true;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1;
