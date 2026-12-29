// The game pages (SEO-6, lib/gamepages.js, content/games.json): every page builds, the claims the words make hold in the
// games' own models, each game lists exactly its missions and the lessons that end in it, the visible questions match the
// FAQ markup, the pages are linked from the footers, the home page, the sitemap and llms.txt, and each has one address.
// Spoilers are checked against docs/blog-spoilers.txt when it's there (it's private).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const express = require("express");
const Games = require("../lib/gamepages.js");
const Lessons = require("../lib/lessonpages.js");
const Race = require("../public/js/race.js");
const Engine = require("../public/js/engine.js");
const Flight = require("../public/js/flight.js");
const Power = require("../public/js/power.js");
const Repair = require("../public/js/repair.js");
const Archive = require("../public/js/archive.js");
const Tier = require("../public/js/tiers.js");
const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public");
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&quot;/g, (m) => (m === "&quot;" ? '"' : "'")).replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/\s+/g, " ");
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((m) => JSON.parse(m[1]));
const R = (v) => Tier.text(v, "recruit");

// 1. everything builds
const data = Games.load(), out = Games.render(data);
assert.deepStrictEqual(out.problems, [], "no problems:\n  " + out.problems.join("\n  "));
assert.deepStrictEqual(Object.keys(out.pages).sort(), ["", ...data.games.map((g) => g.slug)].sort(), "the hub and a page per game");
const game = (id) => data.games.find((g) => g.id === id);
const all = (g) => [g.title, g.summary, g.answer, ...g.how, ...g.teaches, g.inClass, ...g.faq.flatMap((x) => [x.q, x.a])].join(" ");

// 2. the claims, against the games' models
const racer = game("racer"), rw = all(racer);
for (const n of Race.GEARS) assert(racer.how[0].includes(`${n}:1`), `Robot Racer's garage step names the ${n}:1 gear`);
for (const t of Race.TIRES) assert(racer.how[0].toLowerCase().includes(t.n.toLowerCase()), `Robot Racer's garage step names the ${t.n} tire`);
for (const t of Race.TRACKS) assert(racer.how[1].includes(t.n), `Robot Racer's lap step names ${t.n}`);
// the best gear per track is race.test.js's claim (Garage Circuit 6:1, Desert Speedway 4:1, Neon Peaks 8:1, 4:1 stalls there)
assert(rw.includes("4:1 is fastest on Desert Speedway") && rw.includes("6:1 on Garage Circuit") && rw.includes("8:1 on Neon Peaks"), "the best gears match race.test.js's claims");
for (const t of Race.TRACKS) {
  const m = Race.medals(t);
  assert(Math.abs(m.silver - m.gold * 1.1) < 0.01 && Math.abs(m.bronze - m.gold * 1.25) < 0.01, `${t.n}: silver is within 10% of gold, bronze within 25%`);
}
const arena = game("practice");
for (const slot of Object.keys(Engine.PARTS)) for (const p of Engine.PARTS[slot]) assert(arena.how[0].toLowerCase().includes((p.n || p.name).toLowerCase()), `Bot Arena's build step names the ${p.n || p.name} (${slot}): a new part needs its name there`);
assert(all(arena).includes("up to three if-then rules") && Engine.RULES.max === 3, "Brain Challenges allow up to three rules");
for (const k of ["IF", "DO"]) assert(Engine.RULES[k].length, `the rule menu has ${k} choices`);
assert(Engine.RULES.IF.some((c) => (c.t || c.text || c.label || c.n || c) === "the enemy's health is below") && Engine.RULES.DO.some((d) => (d.t || d.text || d.label || d.n || d) === "power attack"), "the example rule is from the menu");
const lab = game("lab");
for (const m of Flight.MATERIALS) assert(lab.how[0].toLowerCase().includes((m.n || m.name).toLowerCase()), `Flying Car Lab's design step names ${m.n || m.name}`);
const power = game("power"), pw = all(power);
for (const r of [10, 47]) assert.strictEqual(Power.eye(r).state, "burnt", `${r} Ω burns Volt's eye out`);
for (const r of [180, 330]) assert.strictEqual(Power.eye(r).state, "bright", `${r} Ω keeps Volt's eye safe and bright`);
assert(pw.includes("10 or 47 Ω") && pw.includes("180 or 330 Ω"), "the Power Lab page names those resistors");
const repair = game("repair");
for (const k of Repair.KINDS) assert(repair.how[0].includes(R(Repair.KIND_NAME[k])), `Repair Bench's sort step names the ${R(Repair.KIND_NAME[k])} bin`);
const archive = game("archive");
for (const k of Archive.KIT) { const n = R(k.name).toLowerCase().replace(/ sensor| puck/, ""); assert(archive.how[0].toLowerCase().includes(n), `the Archive run's bench step names ${R(k.name)}`); }

// 3. each game's missions and lessons, and every link they make
const lessonList = Lessons.render().list, lessonSlugs = new Set(lessonList.map((L) => L.slug));
const page = (href) => fs.existsSync(path.join(PUB, `${href.split(/[?#]/)[0].slice(1)}.html`));
for (const g of out.list) {
  const html = out.pages[g.slug], spec = game(g.id);
  const expected = data.missions.filter((m) => m.game === spec.mission).map((m) => m.id);
  assert.deepStrictEqual(g.missions.map((h) => h.match(/mission=([^&#]+)/)[1]), expected, `${g.name} lists every ${spec.mission} mission in index.json order`);
  for (const h of g.missions) { assert(page(h), `${h} opens a page in public/`); assert(html.includes(`href="${h.replace(/&/g, "&amp;")}"`), `${g.name}'s page links ${h}`); }
  assert(g.lessons.length, `${g.name} has a lesson that ends in it`);
  for (const id of g.lessons) {
    const L = data.lessons.find((x) => x.id === id), next = L.next.mission ? data.missions.find((m) => m.id === L.next.mission).game : null;
    assert(next === spec.mission || L.next.href.split(/[?#]/)[0] === spec.href, `lesson ${id} really ends in ${g.name}`);
    assert(lessonSlugs.has(L.page.slug) && html.includes(`href="/lessons/${L.page.slug}"`), `${g.name}'s page links the lesson page for ${id}`);
  }
  assert(html.includes(`href="${spec.href}"`) && page(spec.href), `${g.name}'s Play button opens ${spec.href}`);
  assert(/<meta name="description" content="[^"]{40,}">/.test(fs.readFileSync(path.join(PUB, `${spec.href.slice(1)}.html`), "utf8")), `${spec.href} has a search description`);
  assert(text(html).includes(`${g.lessons.length} free lesson`), `${g.name}'s facts count its lessons`);
}
// every lesson that ends in one of these games is on that game's page
for (const L of data.lessons) {
  const target = L.next.mission ? data.missions.find((m) => m.id === L.next.mission).game : null;
  const g = data.games.find((x) => x.mission === target || (!target && L.next.href.split(/[?#]/)[0] === x.href));
  if (g) assert(out.list.find((x) => x.id === g.id).lessons.includes(L.id), `lesson ${L.id} is listed on ${g.name}'s page`);
}

// 4. the markup: the visible questions are the FAQ markup's, word for word; the game's entity; one breadcrumb
for (const g of out.list) {
  const html = out.pages[g.slug], graph = lds(html)[0]["@graph"], t = text(html);
  const faq = graph.find((n) => n["@type"] === "FAQPage"), vg = graph.find((n) => [].concat(n["@type"]).includes("VideoGame"));
  assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), g.faq.map((x) => [x.q, x.a]), `${g.name}: the FAQ markup is the page's questions`);
  for (const x of g.faq) assert(t.includes(x.q) && t.includes(x.a), `${g.name}: "${x.q}" is on the page`);
  assert(vg && vg.url === g.url && vg.potentialAction.target === `https://circuitrebels.org${g.href}` && vg.isAccessibleForFree === true, `${g.name}: the game's markup`);
  assert(!vg.aggregateRating && !vg.review, `${g.name}: no ratings we don't have`);
  assert(t.includes(g.answer), `${g.name}: the quick answer is on the page`);
  assert(html.includes(`<link rel="canonical" href="${g.url}">`), `${g.name}: its canonical address`);
  assert(/data-tip="[^"]+">Play /.test(html), `${g.name}: the Play button has a tip`);
}
const hub = out.pages[""];
for (const g of out.list) assert(hub.includes(`href="/games/${g.slug}"`), `the hub links ${g.name}`);
assert(lds(hub)[0]["@graph"][0].mainEntity.itemListElement.length === data.games.length, "the hub's list has every game");

// 5. pictures and spoilers
{ // the home page's four cards: the same picture and words for it as the game's page, one Play link that covers the card
  const front = fs.readFileSync(path.join(PUB, "index.html"), "utf8"), cards = front.split('<article class="hp-game">').slice(1).map((c) => c.split("</article>")[0]);
  assert.strictEqual(cards.length, 4, "four games on the home page");
  for (const c of cards) {
    const g = data.games.find((x) => c.includes(`<h3>${x.name}</h3>`)); assert(g, "a home page card names a game");
    assert(c.includes(`src="${g.pic.src}" width="${g.pic.w}" height="${g.pic.h}"`) && c.includes(`alt="${g.pic.alt}"`), `${g.name}'s card shows the same picture as its page`);
    assert.deepStrictEqual(c.match(/<a [^>]*href="[^"]*"/g).map((a) => a.match(/href="([^"]*)"/)[1]), [g.href], `${g.name}'s card has one link, to the game`);
    assert(c.includes(`aria-label="Play ${g.name}"`), `${g.name}'s Play button says which game`);
  }
}
for (const g of out.list) { const html = out.pages[g.slug]; assert(html.indexOf('class="ls-play"') < html.indexOf('class="gm-pic"'), `${g.name}: Play comes before the picture, so nobody has to scroll for it`); }
for (const html of Object.values(out.pages)) assert(!/every game asks/i.test(html), "only missions ask for a prediction first");
for (const g of data.games) assert(fs.statSync(path.join(PUB, g.pic.src)).size < 150 * 1024, `${g.name}'s picture is under 150 KB`);
const spoilerFile = path.join(ROOT, "docs/blog-spoilers.txt");
if (fs.existsSync(spoilerFile)) {
  const phrases = fs.readFileSync(spoilerFile, "utf8").split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#"));
  for (const [slug, html] of Object.entries(out.pages)) {
    const t = text(html).toLowerCase();
    for (const p of phrases) assert(!new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t), `/games/${slug} says "${p}" (a story spoiler)`);
  }
}

// 6. linked from the footers, the home page, the sitemap and llms.txt
const shell = fs.readFileSync(path.join(ROOT, "lib/siteshell.js"), "utf8"), home = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
assert(shell.includes('<a href="/games/">All games</a>') && home.includes('<a href="/games/">All games</a>'), "both footers link the games");
assert(/class="hp-allgames[^"]*"><a class="hp-more" href="\/games\/"/.test(home), "the home page's games section links the hub");
const sm = fs.readFileSync(path.join(PUB, "sitemap.xml"), "utf8"), llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
for (const p of ["/games/", ...out.list.map((g) => `/games/${g.slug}`)]) assert(sm.includes(`<loc>https://circuitrebels.org${p}</loc>`), `the sitemap lists ${p}`);
assert(llms.includes("](https://circuitrebels.org/games/)"), "llms.txt lists the games (run npm run blog)");

// 7. the routes: one address each
(async () => {
  const app = express();
  Games.mount({ app, stamp: (h) => h.replace(/(\/css\/games\.css)/, "$1?v=test"), keep: true });
  app.use((_req, res) => res.status(404).send("no"));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const get = (p) => fetch(base + p, { redirect: "manual" });
    let res = await get("/games/robot-racer");
    assert.strictEqual(res.status, 200, "a game");
    assert(/text\/html/.test(res.headers.get("content-type")) && res.headers.get("cache-control") === "no-cache", "sent as a page, no-cache");
    assert((await res.text()).includes("/css/games.css?v=test"), "its stylesheet is stamped with the version");
    assert.strictEqual((await get("/games/")).status, 200, "the hub");
    res = await get("/games");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/games/", "the hub has one address");
    res = await get("/games/power-lab/");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/games/power-lab", "a last slash goes to the one address");
    assert.strictEqual((await get("/games/nope")).status, 404, "nothing else");
  } finally { server.close(); }
  console.log(`Game page tests passed (${out.list.length} games, ${out.list.reduce((n, g) => n + g.missions.length, 0)} missions, ${out.list.reduce((n, g) => n + g.lessons.length, 0)} lessons linked)`);
})().catch((e) => { console.error(e); process.exit(1); });
