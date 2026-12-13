// The free calculators (SEO-5, lib/tools.js, public/js/calcs.js, power.js's ledResistor and batteryLife): the math gives
// the textbook answers and agrees with the Power Lab's model, every claim the pages make holds, the first answer on each
// page is the calculator's own, the visible questions match the FAQ markup, the pages are linked from the footers, the
// sitemap and llms.txt, and each has one address.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const express = require("express");
const Power = require("../public/js/power.js");
const Calcs = require("../public/js/calcs.js");
const Tools = require("../lib/tools.js");
const { esc } = require("../lib/siteshell.js");
const PUB = path.join(__dirname, "../public");
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&quot;/g, (m) => (m === "&quot;" ? '"' : "'")).replace(/\s+/g, " ");
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((m) => JSON.parse(m[1]));

// 1. standard sizes: the E12 series from 1 Ω, every Volt's bench resistor in it, in order
assert.strictEqual(Power.STANDARD.length, 84);
assert.deepStrictEqual(Power.STANDARD.slice(0, 12), [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]);
assert(Power.STANDARD.every((s, i) => i === 0 || s > Power.STANDARD[i - 1]), "sizes go up");
for (const r of Power.RESISTORS) assert(Power.STANDARD.includes(r), `Volt's bench resistor ${r} Ω is a standard size`);

// 2. the LED resistor: the formula, rounded up, checked by the model
const L = (v, vf, ma, n = 1) => Power.ledResistor({ v, vf, ma, n });
let r = L(9, 2, 20);
assert(r.ok && close(r.exact, 350) && r.r === 390 && close(r.i, 7 / 390) && r.state === "bright", "9 V, 2 V, 20 mA: 350 Ω exact, 390 Ω standard");
r = L(5, 1.6, 20);
assert(close(r.exact, 170) && r.r === 180 && r.rating === 0.25, "the page's example: 170 Ω, so 180 Ω, a 1/4 W resistor");
r = L(12, 2.1, 20, 3);
assert(close(r.exact, 285) && r.r === 330, "three yellow LEDs on 12 V: 285 Ω, so 330 Ω");
assert(!L(3, 3, 20).ok && !L(5, 2, 20, 3).ok, "a supply at or under the drops lights nothing");
// whatever the inputs, the pick is the smallest standard size at or above the exact value that keeps the LEDs safe
for (const v of [3, 3.3, 5, 6, 9, 12, 24]) for (const vf of [1.6, 1.9, 2.1, 2.5, 3, 3.4]) for (const ma of [2, 10, 15, 20, 30]) for (const n of [1, 2, 3]) {
  const x = L(v, vf, ma, n);
  if (!(v > n * vf)) { assert(!x.ok); continue; }
  assert(x.ok && x.r >= x.exact * (1 - 1e-9) && x.state !== "burnt", `${v} V ${vf} V ${ma} mA ×${n}: safe`);
  assert(x.i <= ma / 1000 * (1 + 1e-9), "never over the current asked for");
  const below = Power.STANDARD.filter((s) => s < x.r).pop();
  assert(below === undefined || below < x.exact * (1 - 1e-9) || (v - n * vf) / below > ma / 1000, "the smallest size that fits");
  assert(close(x.resW, x.i * x.i * x.r, 1e-6), "the resistor's heat is current × current × resistance");
  assert(x.rating === null || (x.rating >= 2 * x.resW && Power.RATINGS.filter((w) => w < x.rating).every((w) => w < 2 * x.resW)), "the rating has room for twice the heat");
}
// the model agrees: no resistor burns an LED out (the FAQ's first answer)
const bare = Power.solve({ v: 9, net: Power.series(Power.part.led(2, 0.02, "l")) });
assert.strictEqual(Power.find(bare, "l").state, "burnt", "without a resistor the LED burns out");
// Volt's eye: the formula gives 150 Ω, and the bench's words on the page match the model
const eye = L(Power.VOLT_BATTERY, Power.PARTS.voltEye.vf, Power.PARTS.voltEye.imax * 1000);
assert(eye.ok && eye.r === 150 && eye.state === "bright", "Volt's eye: 150 Ω");
const bench = Object.fromEntries(Power.RESISTORS.map((x) => [x, Power.eye(x).state]));
assert.deepStrictEqual(bench, { 10: "burnt", 47: "burnt", 180: "bright", 330: "bright", 1000: "dim", 10000: "tooDim" });
// the FAQ: one LED at 20 mA on 5 V, every color: a 1/4 W resistor has room to spare
for (const c of Calcs.COLORS) assert(L(5, c.vf, 20).rating <= 0.25, `${c.n} on 5 V fits a 1/4 W resistor`);
// the colors are the source's ranges (Electronics Notes, at 20 mA), and the calculator uses the low end
const RANGES = { red: [1.6, 2.0], orange: [2.0, 2.1], yellow: [2.1, 2.2], green: [1.9, 4.0], blue: [2.5, 3.7], white: [2.5, 3.7] };
for (const c of Calcs.COLORS) assert.deepStrictEqual([c.vf, c.hi], RANGES[c.id], `${c.n}'s range`);

// 3. battery life
const B = (o) => Power.batteryLife(o);
assert.deepStrictEqual(B({ cap: 7, capUnit: "Ah", v: 12, load: 3, loadUnit: "W" }), { wh: 84, watts: 3, usableWh: 84, hours: 28 }, "12 V 7 Ah, 3 W: 84 Wh, 28 hours");
assert.strictEqual(B({ cap: 2000, capUnit: "mAh", v: 1.5, load: 100, loadUnit: "mA" }).hours, 20, "2,000 mAh ÷ 100 mA = 20 hours, exactly");
assert.strictEqual(B({ cap: 2, capUnit: "Ah", v: 3.7, load: 500, loadUnit: "mA" }).hours, 4, "units mixed within amps");
assert(close(B({ cap: 10000, capUnit: "mAh", v: 3.7, load: 1, loadUnit: "W" }).wh, 37), "a 10,000 mAh power bank at 3.7 V holds 37 Wh");
assert(84 / 37 > 2, "the 12 V battery holds more than twice the power bank's energy");
assert.strictEqual(B({ cap: 37, capUnit: "Wh", v: 3.7, load: 500, loadUnit: "mA", usable: 50 }).hours, 10, "the usable share");
for (const b of Power.BATTERIES) for (const d of Power.DEVICES)
  assert(close(B({ cap: b.ah, capUnit: "Ah", v: b.v, load: d.w, loadUnit: "W" }).hours, Power.runtime(Power.wh(b), d.w)), "the same as the Power Lab's runtime");
assert.strictEqual(Calcs.duration(28), "28 hours"); assert.strictEqual(Calcs.duration(0.84), "50 minutes");
assert.strictEqual(Calcs.duration(26.0869), "26 hours 5 minutes"); assert.strictEqual(Calcs.duration(600), "25 days"); assert.strictEqual(Calcs.duration(1), "1 hour");

// 4. the answer cards: cleaned inputs, plain errors, nothing broken
assert(/Use a<\/span> <b>180 Ω<\/b>/.test(Calcs.ledHtml({})), "the LED default");
assert(/About<\/span> <b>28 hours<\/b>/.test(Calcs.batteryHtml({})), "the battery default");
for (const bad of [{ v: "abc" }, { v: "-1" }, { vf: "9" }, { ma: "0" }, { n: "2.5" }, { n: "50" }]) assert(/tc-err/.test(Calcs.ledHtml(bad)) && !/NaN|undefined/.test(Calcs.ledHtml(bad)), `LED input ${JSON.stringify(bad)} gives a plain error`);
for (const bad of [{ cap: "" }, { v: "0" }, { load: "0" }, { usable: "0" }, { usable: "150" }]) assert(/tc-err/.test(Calcs.batteryHtml(bad)), `battery input ${JSON.stringify(bad)} gives a plain error`);
assert(!/<script|onerror/.test(Calcs.ledHtml({ color: "<script>" }) + Calcs.batteryHtml({ capUnit: "<img onerror=1>" })), "choices outside the lists are ignored");
assert(Calcs.ledHtml({ v: "1,000", vf: "2", ma: "20" }).includes("tc-err"), "over 100 V is refused");
assert(Calcs.batteryHtml({ cap: "10,000", capUnit: "mAh", v: "3.7", load: "1", loadUnit: "W" }).includes("37 Wh"), "commas in numbers are fine");

// 5. the pages
const out = Tools.render(), pages = out.pages;
assert.deepStrictEqual(out.problems, [], "the tool pages have problems:\n  " + out.problems.join("\n  "));
assert.deepStrictEqual(Object.keys(pages).sort(), ["", "battery-life-calculator", "led-resistor-calculator"]);
for (const t of out.list) {
  const html = pages[t.slug], plain = text(html);
  assert(!/undefined|\[object Object\]|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), `${t.slug}: nothing undefined`);
  assert(html.includes(`<h1>${esc(t.title)}</h1>`) && html.includes(`<title>${esc(t.title)} | Circuit Rebels</title>`), `${t.slug}: the title`);
  assert(html.includes(`<link rel="canonical" href="https://circuitrebels.org/tools/${t.slug}">`), `${t.slug}: its canonical address`);
  assert(html.includes(`<meta name="description" content="${esc(t.summary)}">`), `${t.slug}: the summary is the description`);
  assert(html.indexOf("bl-answer") < html.indexOf("tc-calc"), `${t.slug}: the quick answer comes first`);
  assert(html.includes('<script src="/js/power.js"></script>\n<script src="/js/calcs.js"></script>'), `${t.slug}: loads the model, then the calculator`);
  const g = lds(html)[0]["@graph"], faq = g.find((x) => x["@type"] === "FAQPage");
  assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), t.faq.map((x) => [x.q, x.a]), `${t.slug}: FAQ markup`);
  for (const x of t.faq) assert(html.includes(`<h3>${esc(x.q)}</h3>\n    <p>${esc(x.a)}</p>`), `${t.slug}: the visible question "${x.q}" matches`);
  assert(g.find((x) => x["@type"] === "WebApplication").isAccessibleForFree === true, `${t.slug}: marked free`);
  assert(/<form class="tc-form" data-calc="(led|battery)"/.test(html) && /id="calc-out"/.test(html), `${t.slug}: the form and its answer`);
  for (const ctl of html.match(/<(input|select|button)\b[^>]*>/g)) assert(/data-tip="/.test(ctl), `${t.slug}: every control has a tip: ${ctl}`);
  assert(plain.length > 2000, `${t.slug}: enough to read`);
}
const led = pages["led-resistor-calculator"], bat = pages["battery-life-calculator"];
assert(led.includes(Calcs.ledHtml(Calcs.LED_DEFAULTS)), "the LED page's first answer is the calculator's");
assert(bat.includes(Calcs.batteryHtml(Calcs.BAT_DEFAULTS)), "the battery page's first answer is the calculator's");
for (const c of Calcs.COLORS) for (const v of [3.3, 5, 9, 12]) assert(led.includes(Calcs.ohms(L(v, c.vf, 20).r)), "the chart's values come from the model");
assert(text(led).includes("10 Ω and 47 Ω let too much current through and burn the eye out. 180 Ω and 330 Ω keep it safe and bright. 1 kΩ makes it dim, and 10 kΩ makes it too dim to see."), "Volt's bench, as the model says");
assert(led.includes("https://www.electronics-notes.com/"), "the forward voltages name their source");
for (const b of Power.BATTERIES) for (const d of Power.DEVICES) assert(bat.includes(`<td>${Calcs.duration(Power.runtime(Power.wh(b), d.w))}</td>`), "the Workshop chart comes from the model");
assert(pages[""].includes('href="/tools/led-resistor-calculator"') && pages[""].includes('href="/tools/battery-life-calculator"'), "the list links both");

// 6. linked from the footers (keep the home page and the shared footer in step), the sitemap and llms.txt
assert(fs.readFileSync(path.join(PUB, "index.html"), "utf8").includes('<a href="/tools/">Free calculators</a>'), "the home page's footer links the list");
assert(led.includes('<a href="/tools/">Free calculators</a>'), "the shared footer links the list");
const sm = fs.readFileSync(path.join(PUB, "sitemap.xml"), "utf8"), llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
for (const p of ["/tools/", ...out.list.map((t) => `/tools/${t.slug}`)]) assert(sm.includes(`<loc>https://circuitrebels.org${p}</loc>`), `the sitemap lists ${p}`);
for (const t of out.list) assert(llms.includes(`](https://circuitrebels.org/tools/${t.slug})`), `llms.txt lists ${t.slug} (run npm run blog)`);

// 7. the routes: one address each
(async () => {
  const app = express();
  Tools.mount({ app, stamp: (h) => h.replace(/(\/js\/calcs\.js)/, "$1?v=test"), keep: true });
  app.use((_req, res) => res.status(404).send("no"));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const get = (p) => fetch(base + p, { redirect: "manual" });
    let res = await get("/tools/led-resistor-calculator");
    assert.strictEqual(res.status, 200, "a tool");
    assert(/text\/html/.test(res.headers.get("content-type")) && res.headers.get("cache-control") === "no-cache", "sent as a page, no-cache");
    assert((await res.text()).includes("/js/calcs.js?v=test"), "its script is stamped with the version");
    assert.strictEqual((await get("/tools/")).status, 200, "the list");
    res = await get("/tools");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/tools/", "the list has one address");
    res = await get("/tools/battery-life-calculator/");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/tools/battery-life-calculator", "a last slash goes to the one address");
    assert.strictEqual((await get("/tools/nope")).status, 404, "nothing else");
  } finally { server.close(); }
  console.log(`Free calculator tests passed (${out.list.length} tools, ${Calcs.COLORS.length} LED colors)`);
})().catch((e) => { console.error(e); process.exit(1); });
