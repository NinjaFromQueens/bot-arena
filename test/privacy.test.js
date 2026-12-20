// The privacy policy (PRIV-1): every claim it makes, checked against the code. A new synced progress key, a new account
// column, a new outside service or a tracker in a page makes this fail until /privacy says so.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const express = require("express");
const Privacy = require("../lib/privacy.js");

const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ");

// 1. it builds
assert.deepStrictEqual(Privacy.check(), [], "the page's own checks");
const out = Privacy.render();
assert(out.html, "the page builds");
const html = out.html, words = text(html);

// 2. what a class account saves: the page names every key accounts.js stores, and only those
const acc = read("lib/accounts.js");
const keysBlock = /const KEYS = \{([\s\S]*?)\n  \};/.exec(acc);
assert(keysBlock, "found KEYS in accounts.js");
const KEYS = [...keysBlock[1].matchAll(/^\s+"([a-z-]+)": \(v\)/gm)].map((m) => m[1]).sort();
const SAID = Privacy.SAVED.flatMap((s) => s.keys).sort();
assert.deepStrictEqual(SAID, KEYS, "the privacy page's SAVED list matches accounts.js's KEYS (say what a new key saves on /privacy)");
for (const s of Privacy.SAVED) assert(words.includes(text(s.what)), `the page says: ${s.what}`);

// 3. the account tables: every column is one the page accounts for
const db = read("lib/db.js");
const tables = Object.fromEntries([...db.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([^`]*)\)`/g)].map((m) => [m[1],
  m[2].split(/,(?![^(]*\))/).map((c) => c.trim().split(/\s+/)[0]).filter((c) => c !== "PRIMARY")]));
assert.deepStrictEqual(tables, {
  teachers: ["id", "google_sub", "email", "name", "created_at"],
  classes: ["id", "teacher_id", "name", "code", "created_at"],
  students: ["id", "class_id", "name", "pics", "created_at", "last_seen"],
  progress: ["student_id", "key", "value", "updated_at"],
  sessions: ["token_hash", "kind", "user_id", "expires"],
  migrations: ["n"],
}, "the account tables are the ones /privacy describes (a new table or column: say it on the page)");
assert(!/ADD COLUMN|ALTER TABLE/i.test(db), "no column added by a migration that /privacy doesn't know about");
for (const s of ["teacher's name, email address and Google account ID", "the class name the teacher types and its class code",
  "first name and last initial", "picture password", "the day the student last signed in"]) assert(words.includes(s), `the page says: ${s}`);
assert(/SELECT id, name, pics, last_seen FROM students/.test(acc) && /export\.csv/.test(acc), "the teacher sees names, pictures and progress, and can download a spreadsheet");
assert(/student\/lookup[\s\S]{0,400}name/.test(acc) && !/student\/lookup[\s\S]{0,400}pics/.test(acc), "the sign-in class list shows names, never pictures");
assert(!/picture/.test(/INSERT INTO teachers[^;]*/.exec(acc)[0]), "a teacher's Google profile picture isn't stored");

// 4. the cookie and how long sign-ins last
assert(/const COOKIE = "ba_sid"/.test(acc) && words.includes("ba_sid"), "the cookie's name");
assert(/HttpOnly/.test(acc) && words.includes("Page scripts can't read it"), "the cookie is HttpOnly");
assert(/token_hash/.test(db) && /sha256/.test(acc) && words.includes("scrambled copy (a hash)"), "only a hash of the token is stored");
assert(/TEACHER_SECS = 14 \* 86400/.test(acc) && words.includes("14 days for teachers"), "teachers stay signed in 14 days");
assert(/STUDENT_SECS = 12 \* 3600/.test(acc) && words.includes("12 hours for students"), "students stay signed in 12 hours");
const cookies = [...acc.matchAll(/Set-Cookie", `([^=]*)=/g)].map((m) => m[1]);
assert(cookies.length >= 3 && cookies.every((c) => c === "${COOKIE}"), "accounts.js sets one cookie (sign in, sign out, account deleted): " + cookies.join(", "));
assert(/api\.delete\("\/me", need\("teacher"\)/.test(acc) && /DELETE FROM teachers WHERE id/.test(acc) && /id="delme"/.test(read("public/teacher.html")) && /"\/me", "DELETE"/.test(read("public/js/teacher.js")),
  "teachers can delete their own account from the teacher page");
assert(words.includes("press Delete my account under your classes") && !/email us\.? to delete|To delete your teacher account and everything in it, email us/.test(words), "the page says how, not \"email us\"");

// 5. class games: in memory only, cleared after 6 idle hours
const srv = read("server.js");
assert(/const ROOM_TTL_MS = 6 \* 60 \* 60 \* 1000/.test(srv) && words.includes("after 6 hours with nothing happening"), "games are cleared after 6 idle hours");
assert(!/require\("\.\/lib\/db"\)|DB\.open/.test(srv), "the game server never touches the database");
const eng = read("public/js/engine.js");
assert(/QUICK/.test(eng) && /player:chat/.test(srv) && words.includes("ready-made messages only"), "chat is ready-made messages");

// 6. outside services: every host a page or the server's pages use is a link only or named on the page; no trackers
const LINK_ONLY = new Set(["circuitrebels.org", "bot-arena-g5ew.onrender.com", "schema.org", "www.youtube.com", "www.linkedin.com", "www.instagram.com", "www.facebook.com", "www.electronics-notes.com"]);
const named = new Set(Privacy.SERVICES.flatMap((s) => s.hosts));
const files = [...fs.readdirSync(PUB).filter((f) => f.endsWith(".html")).map((f) => path.join(PUB, f)),
  ...fs.readdirSync(path.join(PUB, "js")).filter((f) => f.endsWith(".js")).map((f) => path.join(PUB, "js", f)),
  ...fs.readdirSync(path.join(ROOT, "lib")).filter((f) => f.endsWith(".js") || f.endsWith(".html")).map((f) => path.join(ROOT, "lib", f))];
const TRACKERS = /googletagmanager|google-analytics|\bgtag\(|cloudflareinsights|connect\.facebook|hotjar|plausible\.io|segment\.(com|io)|mixpanel|clarity\.ms|doubleclick/; // case matters: host.js has its own gTag()
const seen = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, "utf8");
  assert(!TRACKERS.test(s), `${path.relative(ROOT, f)} has no tracker or analytics`);
  for (const m of s.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) {
    const h = m[1].toLowerCase(); seen.add(h);
    assert(LINK_ONLY.has(h) || named.has(h), `${path.relative(ROOT, f)} uses ${h}: name it in /privacy's SERVICES (or add it to LINK_ONLY here if it's only a link)`);
  }
}
for (const h of named) assert(seen.has(h), `/privacy names ${h}, which no page uses any more`);
for (const s of Privacy.SERVICES) assert(words.includes(s.name), `the page names ${s.name}`);
// "the pages students use load nothing from Google or YouTube": each page and every script it loads
const OUTSIDE = /fonts\.googleapis|fonts\.gstatic|accounts\.google|docs\.google|youtube-nocookie|youtube\.com\/embed|apis\.google/;
for (const p of Privacy.STUDENT_PAGES) {
  const h = fs.readFileSync(path.join(PUB, p + ".html"), "utf8");
  assert(!OUTSIDE.test(h), `${p}.html loads nothing from Google or YouTube`);
  for (const [, js] of h.matchAll(/<script src="\/js\/([\w-]+\.js)"/g)) assert(!OUTSIDE.test(fs.readFileSync(path.join(PUB, "js", js), "utf8")), `${js} (on ${p}) loads nothing from Google or YouTube`);
  assert(h.includes('<link rel="stylesheet" href="/css/fonts.css">'), `${p}.html uses our own fonts`);
}
assert(words.includes("load nothing from Google or YouTube"), "the page says so");
const fontCss = fs.readFileSync(path.join(PUB, "css/fonts.css"), "utf8");
for (const [, f] of fontCss.matchAll(/url\(\/fonts\/([\w.-]+)\)/g)) assert(fs.existsSync(path.join(PUB, "fonts", f)), `fonts.css's ${f} is there`);
for (const n of ["ChakraPetch", "BarlowSemiCondensed", "JetBrainsMono"]) assert(/SIL OPEN FONT LICENSE/i.test(fs.readFileSync(path.join(PUB, "fonts", `OFL-${n}.txt`), "utf8")), `${n}'s license travels with it`);
const home = read("public/index.html");
assert(/youtube-nocookie\.com\/embed/.test(home), "Episode 0 plays in the privacy-enhanced player");
assert(/accounts\.google\.com\/gsi\/client/.test(read("public/js/teacher.js")) && !/accounts\.google\.com/.test(read("public/login.html") + read("public/js/login.js")), "Google sign-in is on the teacher page only");
assert(/docs\.google\.com\/forms/.test(read("public/v2.html")) && /docs\.google\.com\/forms/.test(read("public/tour.html")), "the interest form is on /v2 and /tour");

// 7. the markup, and links from the places people look
assert(html.includes(`<link rel="canonical" href="https://circuitrebels.org/privacy">`), "canonical");
const ld = JSON.parse(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/.exec(html)[1]);
const wp = ld["@graph"].find((x) => x["@type"] === "WebPage");
assert(wp && wp.dateModified === Privacy.UPDATED, "WebPage markup with the effective date");
assert(/^\d{4}-\d{2}-\d{2}$/.test(Privacy.UPDATED), "UPDATED is a date");
for (const m of html.matchAll(/href="#([a-z]+-h)"/g)) assert(html.includes(`id="${m[1]}"`), `the contents link #${m[1]} goes somewhere`);
assert(/<a href="\/privacy">Privacy policy<\/a>/.test(read("lib/siteshell.js")), "the shared footer links /privacy");
assert(/<a href="\/privacy">Privacy policy<\/a>/.test(home), "the home page's footer links /privacy");
assert(/Student privacy\.[^\n]*href="\/privacy"/.test(home), "the home page's privacy note links /privacy");
assert(/href="\/privacy"/.test(read("public/teacher.html")) && /href="\/privacy"/.test(read("public/login.html")), "both sign-in pages link /privacy");
assert(/href="\/privacy"/.test(read("lib/curriculum.js")), "the curriculum page's privacy section links /privacy");
assert(read("public/sitemap.xml").includes("<loc>https://circuitrebels.org/privacy</loc>"), "the sitemap lists /privacy");
assert(read("public/llms.txt").includes("](https://circuitrebels.org/privacy)"), "llms.txt lists /privacy (run npm run blog)");

// 8. the route: one address
(async () => {
  const app = express();
  Privacy.mount({ app, stamp: (h) => h.replace(/(\/css\/lessons\.css)/, "$1?v=test"), keep: true });
  app.use((_req, res) => res.status(404).send("no"));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const get = (p) => fetch(base + p, { redirect: "manual" });
    let res = await get("/privacy");
    assert.strictEqual(res.status, 200, "the page");
    assert(/text\/html/.test(res.headers.get("content-type")) && res.headers.get("cache-control") === "no-cache", "sent as a page, no-cache");
    assert((await res.text()).includes("/css/lessons.css?v=test"), "its stylesheet is stamped with the version");
    res = await get("/privacy/");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/privacy", "one address");
  } finally { server.close(); }
  console.log(`Privacy page tests passed (${KEYS.length} saved keys, ${Object.keys(tables).length} tables, ${seen.size} outside hosts checked)`);
})().catch((e) => { console.error(e); process.exit(1); });
