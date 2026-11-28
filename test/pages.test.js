// lib/pages.js: every page's local scripts and stylesheets carry the deploy's version, so a deploy never pairs a new
// page with a browser's older copy of its script (browsers keep .js and .css for 4 hours behind Cloudflare).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const pages = require("../lib/pages.js");

const pub = path.join(__dirname, "../public");
let mw = null;
const app = { use: (f) => (mw = f) };
const P = pages({ app, pub, version: "3fe5f67fd77250c6537", keep: false });
assert.strictEqual(P.version, "3fe5f67fd772", "the stamp is the commit's first 12 characters");

// every HTML page in public/: nothing local left unstamped, nothing outside /js and /css touched
const all = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith(".html")) all.push(f); } })(pub);
assert(all.length > 20, "found the site's pages");
for (const f of all) {
  const out = P.stamp(fs.readFileSync(f, "utf8")), rel = path.relative(pub, f);
  const left = out.match(/<(?:script|link)\b[^>]*?\s(?:src|href)="\/(?:js|css)\/[^"?#]+\.(?:js|css)"/g);
  assert(!left, `${rel}: unstamped ${left}`);
  assert(!/socket\.io\.js\?v=|fonts\.googleapis[^"]*\?v=/.test(out), `${rel}: only our own /js and /css are stamped`);
}

// the middleware: clean addresses, folders, the .html name; no-cache; anything else falls through to express.static
const call = (p, method = "GET") => { let sent = null, headers = {}, nextCalled = false; const res = { set: (k, v) => (headers[k.toLowerCase()] = v), type: () => res, send: (b) => (sent = b) }; mw({ method, path: p }, res, () => (nextCalled = true)); return { sent, headers, next: nextCalled }; };
let r = call("/echo");
assert(r.sent && r.sent.includes('src="/js/echo.js?v=3fe5f67fd772"') && r.sent.includes('href="/css/style.css?v=3fe5f67fd772"'), "/echo is served stamped");
assert.strictEqual(r.headers["cache-control"], "no-cache", "pages are always checked again");
assert(call("/").sent.includes("/css/home.css?v="), "the home page");
assert(call("/echo.html").sent, "the .html name works too");
assert(call("/blog/").sent && call("/blog/").sent.includes("?v="), "a folder's index page");
for (const p of ["/nope", "/js/echo.js", "/assets/story-assets.json", "/../server", "/blog", "/api/status"]) assert(call(p).next, `${p} falls through`);
assert(call("/echo", "POST").next, "only GET and HEAD");
console.log(`Page stamp tests passed (${all.length} pages)`);
