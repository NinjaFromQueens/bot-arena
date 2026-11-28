// The site's HTML pages, with every local script and stylesheet stamped with the deployed version (?v=<commit>).
// Cloudflare tells browsers to keep .js and .css for 4 hours, so without the stamp a deploy could pair a fresh page
// with the browser's older copy of its script (Nov 27: Echo Lab's new page drew the old script's cards unstyled).
// Pages are sent no-cache, so they always pick up the new stamp; the stamped files can still be kept between deploys.
const fs = require("fs");
const path = require("path");

const LOCAL = /(<(?:script|link)\b[^>]*?\s(?:src|href)=")(\/(?:js|css)\/[^"?#]+\.(?:js|css))(")/g;

module.exports = function pages({ app, pub, version, keep = true }) {
  const v = String(version || "dev").replace(/[^\w.-]/g, "").slice(0, 12) || "dev";
  const stamp = (html) => html.replace(LOCAL, `$1$2?v=${v}$3`);
  const cache = new Map(); // file -> stamped page (pages only change with a deploy; `keep: false` rereads them, for local work)
  function fileFor(p) {
    let rel = decodeURIComponent(p);
    if (rel.includes("\0")) return null;
    if (rel.endsWith("/")) rel += "index.html"; // like express.static: a folder's index page
    else if (!path.extname(rel)) rel += ".html"; // and its `extensions: ["html"]`: /echo is echo.html
    if (!rel.endsWith(".html")) return null;
    const f = path.normalize(path.join(pub, rel));
    return f.startsWith(pub + path.sep) ? f : null;
  }
  if (app) app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let f; try { f = fileFor(req.path); } catch { return next(); }
    if (!f) return next();
    let html = keep ? cache.get(f) : null;
    if (html == null) {
      try { html = stamp(fs.readFileSync(f, "utf8")); } catch { return next(); } // no such page: express.static (redirects, 404s) takes over
      if (keep) cache.set(f, html);
    }
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
  return { version: v, stamp, fileFor };
};
module.exports.LOCAL = LOCAL;
