// lib/missionpack.js: the one file a game's page loads before its first question has every mission of that game, in the
// list's order and unchanged, with its lessons' names; and the pages that use it don't fetch the whole site's missions.
const assert = require("assert"), fs = require("fs"), path = require("path"), express = require("express");
const { pack, mount } = require("../lib/missionpack.js");
const pub = path.join(__dirname, "../public"), read = (rel) => JSON.parse(fs.readFileSync(path.join(pub, "data", rel), "utf8"));

const all = read("missions/index.json").map((id) => read(`missions/${id}.json`)), games = [...new Set(all.map((m) => m.game))];
let n = 0;
for (const g of games) {
  const p = pack(g); n += p.missions.length;
  assert.deepStrictEqual(p.missions, all.filter((m) => m.game === g), `${g}: its missions, as in their files and in the list's order`);
  for (const m of p.missions) assert.deepStrictEqual(p.lessons[m.lesson], read(`lessons/${m.lesson}.json`).title, `${m.id}: its lesson's name`);
}
assert.strictEqual(n, all.length, "every mission is in exactly one pack");
const e = pack("echo");
assert.deepStrictEqual(e.cases.map((c) => c.id), read("echoes/index.json"), "Echo Lab's pack has every case"); assert.deepStrictEqual(e.sets, read("echoes/sets.json"));
for (const g of ["", "nope", "__proto__", "constructor", "../lessons"]) assert.strictEqual(pack(g), null, `no pack for "${g}"`);

for (const [file, game, page] of [["powerlab", "power", "power"], ["bench", "repair", "repair"], ["archiverun", "archive", "archive"], ["echo", "echo", "echo"]]) {
  const html = fs.readFileSync(path.join(pub, page + ".html"), "utf8");
  for (const u of [`/data/missions/game/${game}.json`, "/assets/story-assets.json", "/data/glossary.json"]) assert(html.includes(`<link rel="preload" href="${u}" as="fetch" crossorigin>`), `${page}.html starts loading ${u} right away`);
  const js = fs.readFileSync(path.join(pub, "js", file + ".js"), "utf8");
  assert(js.includes(`/data/missions/game/${game}.json`), `${file}.js loads its game's pack`);
  assert(!/data\/missions\/index\.json|\/data\/missions\/\$\{|\/data\/lessons\/\$\{/.test(js), `${file}.js doesn't fetch mission or lesson files one by one`);
}

(async () => {
  const app = express(); mount({ app, keep: true });
  const srv = app.listen(0), base = `http://localhost:${srv.address().port}/data/missions/game/`;
  const r = await fetch(base + "power.json"), again = await new Promise((ok, no) => require("http").get(base + "power.json", { headers: { "If-None-Match": r.headers.get("etag") } }, (x) => { x.resume(); ok(x.statusCode); }).on("error", no)); // fetch would add no-cache
  assert.strictEqual(r.status, 200); assert.deepStrictEqual(await r.json(), JSON.parse(JSON.stringify(pack("power")))); assert.strictEqual(again, 304, "a second visit costs almost nothing");
  assert.strictEqual((await fetch(base + "nope.json")).status, 404);
  srv.close();
  console.log(`Mission pack tests passed (${games.length} games, ${n} missions)`);
})().catch((err) => { console.error(err); process.exit(1); });
