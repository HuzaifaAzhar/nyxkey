import type { EntryDraft } from "@/types/password";
import { parseTotp } from "@/utils/totp";

/** Splits CSV text into rows, allowing quotes, commas and line breaks in cells */
export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((cells) => cells.some((c) => c.trim()));
};

// Column names used by Chrome, Edge, Firefox, Safari, Bitwarden, 1Password,
// LastPass and KeePass
const COLUMNS = {
  title: ["name", "title", "account"],
  website: ["url", "login_uri", "website", "web site"],
  username: ["username", "login_username", "user name", "login name"],
  password: ["password", "login_password"],
  notes: ["notes", "note", "extra", "comments"],
  category: ["folder", "grouping", "group", "tags", "category"],
  totp: ["login_totp", "totp", "otpauth", "otp"],
  favourite: ["favorite", "fav", "favourite"],
  type: ["type"],
};

const hostOf = (url: string): string =>
  url
    .replace(/^[a-z]+:\/\//i, "")
    .split(/[/?#]/)[0]
    .replace(/^www\./, "");

/**
 * Reads logins from another app's CSV export. Returns null if the file has no
 * password column.
 */
export const entriesFromCsv = (text: string): EntryDraft[] | null => {
  const [header, ...rows] = parseCsv(text);
  if (!header) return null;
  const names = header.map((name) => name.trim().toLowerCase());
  const indexOf = (key: keyof typeof COLUMNS) =>
    names.findIndex((name) => COLUMNS[key].includes(name));
  if (indexOf("password") === -1) return null;

  const entries: EntryDraft[] = [];
  for (const row of rows) {
    const get = (key: keyof typeof COLUMNS) => row[indexOf(key)] ?? "";
    const password = get("password");
    const notes = get("notes").trim();
    const username = get("username").trim();
    // LastPass marks secure notes with this address
    const lastPassNote = get("website").trim() === "http://sn";
    const website = lastPassNote ? "" : get("website").trim();
    const note =
      lastPassNote || get("type").toLowerCase() === "note" || !password;
    if (note && !notes) continue;

    const key = get("totp").trim();
    entries.push({
      kind: note ? "note" : "login",
      title:
        get("title").trim() || hostOf(website) || username || "Imported login",
      username: note ? "" : username,
      password: note ? "" : password,
      website: note ? "" : website,
      notes,
      category: get("category").trim(),
      favourite: /^(1|true|yes)$/i.test(get("favourite").trim()),
      totp: !note && parseTotp(key) ? key : undefined,
    });
  }
  return entries;
};
