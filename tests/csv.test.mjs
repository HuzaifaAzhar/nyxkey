import assert from "node:assert/strict";
import { test } from "node:test";
import { entriesFromCsv, parseCsv } from "../utils/csv.ts";

test("quotes, commas, line breaks and a byte order mark are handled", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\n\nlast,'), [
    ["a", "b"],
    ['x, "y"', "1\n2"],
    ["last", ""],
  ]);
});

test("exports from other apps are recognised", () => {
  const cases = {
    Chrome: 'name,url,username,password,note\nGitHub,https://github.com/login,mia,"p,w""1",hi',
    Firefox: '"url","username","password","httpRealm","guid"\n"https://www.github.com","mia","p,w""1","","x"',
    Bitwarden: 'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\nWork,1,login,GitHub,,,0,https://github.com,mia,"p,w""1",JBSWY3DPEHPK3PXP',
    LastPass: 'url,username,password,totp,extra,name,grouping,fav\nhttps://github.com,mia,"p,w""1",,,GitHub,Work,0',
    Safari: 'Title,URL,Username,Password,Notes,OTPAuth\nGitHub,https://github.com/,mia,"p,w""1",,otpauth://totp/x?secret=JBSWY3DPEHPK3PXP',
  };
  for (const [app, csv] of Object.entries(cases)) {
    const [entry, ...rest] = entriesFromCsv(csv);
    assert.equal(rest.length, 0, app);
    assert.equal(entry.title.toLowerCase().replace(".com", ""), "github", app);
    assert.equal(entry.username, "mia", app);
    assert.equal(entry.password, 'p,w"1', app);
    assert.equal(entry.kind, "login", app);
    assert.equal(!!entry.totp, app === "Bitwarden" || app === "Safari", app);
    assert.equal(entry.favourite, app === "Bitwarden", app);
  }
});

test("secure notes are kept as notes and empty rows are skipped", () => {
  const entries = entriesFromCsv(
    "url,username,password,extra,name\nhttp://sn,,,door code 12,Office\nhttps://a.example,mia,,,Empty",
  );
  assert.deepEqual(entries.map((e) => [e.kind, e.title, e.notes, e.website]), [
    ["note", "Office", "door code 12", ""],
  ]);
});

test("files without a password column are refused", () => {
  assert.equal(entriesFromCsv("a,b\n1,2"), null);
  assert.equal(entriesFromCsv(""), null);
});
