let value = "";
export const setStringAsync = async (text) => {
  value = text;
  return true;
};
export const getStringAsync = async () => value;
