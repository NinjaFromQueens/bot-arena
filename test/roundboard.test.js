// The teacher's board for Rounds (BAT-4, public/js/roundboard.js): what it asks the class and the answer it gives (claims,
// like part tips), what the big button says in every beat, the numbers, the lobby's minutes, and how the page is put together.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const RBD = require("../public/js/roundboard.js"), RB = require("../public/js/roundbot.js"), RP = require("../public/js/roundplay.js"), Engine = require("../public/js/engine.js"), Arena2 = require("../public/js/arena2.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let s0 = 20270102; const rnd = (n) => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return Math.floor((s0 / 4294967296) * n); };

// ---------------- the question, for every part of both rule sets ----------------
for (const [kit, P] of [["classic", Engine.PARTS], ["new", Arena2.PARTS]]) {
  const bot = RB.house(kit, 75, rnd);
  for (const slot of RB.slotsOf(bot)) for (const p of P[slot]) for (const [won, of] of [[1, 6], [9, 12]]) for (const field of kit === "new" ? Arena2.ARENAS.map((a) => a.id) : [null]) {
    const x = RBD.ask({ fact: { slot, part: p.n, won, of }, fight: { a: bot, b: bot, seed: 1 } }, { cap: 3, maxw: 75, field });
    assert(x.q.includes(p.n) || /own rules|no armor/.test(x.q), "it names the part: " + x.q); assert(x.q.endsWith(`won ${won} of ${of} fights. Why?`), x.q);
    assert(!/undefined|\ba [AEIOU][a-z]|\ban [^AEIOU]|[a-z] armor armor/.test(x.q), x.q);
    assert(!/(\b[A-Z][a-z]+ [a-z]+): \1/.test(x.a), "says an arena's name once: " + x.a);
    const blind = slot === "sensor" && RBD.BLINDS[field] === p.n && won * 2 < of;
    assert(blind ? x.a.startsWith(Arena2.ARENAS.find((a) => a.id === field).n) : x.a.startsWith("One clue: " + p.tip), "a part's tip is a clue, not the reason: " + x.a);
    assert.equal(/luck/.test(x.a), of < 10, "a few fights prove little");
  }
}
// the sensor each arena is hard on, by the fight's own rules
const Sensors = { dark: "dark", foam: "foam", black: "black" };
for (const [id, part] of Object.entries(RBD.BLINDS)) { const ar = Arena2.ARENAS.find((a) => a.id === id); assert(ar && ar[Sensors[id]], id); assert(Arena2.PARTS.sensor.some((p) => p.n === part)); assert(ar.d.toLowerCase().includes(part.toLowerCase()), ar.d); }
assert.equal(Object.keys(RBD.BLINDS).length, Arena2.ARENAS.length - 1, "every arena but Normal");

// no part stood out: what the robot that lost on the board could change, never with a part too heavy for the class
for (const kit of ["classic", "new"]) for (const maxw of [50, 75]) for (let i = 0; i < 150; i++) {
  const a = { ...RB.house(kit, maxw, rnd), name: "LEFTY" }, b = { ...RB.house(kit, maxw, rnd), name: "RIGHTY" }, seed = 1 + rnd(1e9), o = { cap: 3, maxw, field: kit === "new" ? "normal" : null };
  const x = RBD.ask({ fact: null, fight: { a, b, seed } }, o), won = RB.fight(a, b, seed, o).winner, [W, L] = won ? ["RIGHTY", "LEFTY"] : ["LEFTY", "RIGHTY"];
  assert.equal(x.q, `${W} beat ${L}. What could ${L} change?`); assert(x.a && x.a.length > 10 && !/undefined/.test(x.a), x.a);
}
assert.equal(RBD.ask({ fact: null, fight: { a: {}, b: {} } }, {}), null, "nothing to ask before the fight");

// ---------------- the big button ----------------
const st = (beat, o) => ({ beat, i: 0, n: 2, ...o });
assert.deepEqual(["fix", "call", "run"].map((b) => RBD.nextText(st(b), 0, null)), ["On to the call", "Start the fights", "On to why"]);
assert.deepEqual([0, 1, 2].map((k) => RBD.nextText(st("why"), k, { q: "?" })), ["Show the results", "Show an answer", "Next round"]);
assert.equal(RBD.nextText(st("why"), 1, null), "Next round", "no question, no answer to show"); assert.equal(RBD.nextText(st("why", { i: 1 }), 2, {}), "Finish");
assert.equal(RBD.nextText(st("done"), 0, null), "Back to the lobby"); for (const b of ["fix", "call", "run", "why"]) assert.equal(RBD.nextText(st(b, { paused: true }), 0, null), "Go on");

// ---------------- the numbers ----------------
assert.deepEqual(RBD.scores({ calls: { right: 5, of: 19 }, reasons: { right: 6, of: 25 }, changes: { helped: 0, of: 0 } }), [["Right calls", 5, 19], ["Right reasons", 6, 25]], "round 1 has no changes to count");
assert.equal(RBD.scores({ calls: { right: 1, of: 2 }, reasons: { right: 1, of: 2 }, changes: { helped: 1, of: 2 } }).length, 3); assert.deepEqual(RBD.scores({}), []);
for (let n = 1; n <= 24; n++) { const c = RBD.cols(n); assert(c >= 1 && c <= 5 && Math.ceil(n / c) <= 5, "every pair of a full class fits: " + n); }
const { SECS } = require("../lib/rounds.js");
for (const n of RBD.SIZES) { assert.equal(RBD.minutes(n, 60), Math.round((n * (60 + SECS.call + SECS.run + 30)) / 60)); assert(RBD.minutes(n, 90) > RBD.minutes(n, 60)); }
assert.deepEqual([500, 5000, 15000, 40000].map(RP.pace), [0, 3, 2, 1], "a short clock speeds the fight up, on the board and on devices alike");

// ---------------- the page ----------------
const page = read("public/host.html"), at = (f) => page.indexOf(`src="/js/${f}"`);
for (const f of ["rounds.css", "roundboard.css"]) assert(page.includes(`href="/css/${f}"`)); assert(page.includes('id="v-rounds"'));
for (const [x, y] of [["engine.js", "roundbot.js"], ["arena2.js", "roundbot.js"], ["roundbot.js", "roundplay.js"], ["battle.js", "roundboard.js"], ["roundplay.js", "roundboard.js"], ["roundboard.js", "host.js"]]) assert(at(x) > 0 && at(x) < at(y), `${x} before ${y}`);
assert(/name="way" value="bracket" checked/.test(page), "the bracket stays the default");
const live = read("lib/roundslive.js"), list = (k) => JSON.parse(live.match(new RegExp(`${k} = (\\[[\\d, ]+\\])`))[1]);
assert.deepEqual(RBD.SIZES, list("SIZES")); assert.deepEqual([...page.match(/id="rfix"[\s\S]*?<\/select>/)[0].matchAll(/value="(\d+)"/g)].map((m) => +m[1]), list("FIX"), "the lobby offers what the server takes");
const src = read("public/js/roundboard.js"); assert(!/innerHTML/.test(src), "names from the class are only ever text");
for (const m of src.matchAll(/Sound\.play\("([a-z]+)"\)/g)) assert(Engine.Sound.names.includes(m[1]), "a sound the game has: " + m[1]);
for (const m of src.matchAll(/do: "([a-z]+)"/g)) assert(live.includes(`what === "${m[1]}"`), "the server knows: " + m[1]);
for (const m of src.matchAll(/\bbtn\("[^"]*", "[^"]*", ([^,]{1,12})/g)) assert(/^"[A-Z]/.test(m[1]), "every button has a tip: " + m[0]);
// the smallest size the class has to read is 34 px on a 1080p board: 1.8 x --u (the teacher's bar and the small tiles may be smaller)
const css = read("public/css/roundboard.css"); assert(css.includes("--u: min(1vw, 1.778vh)"));
for (const sel of [".rb-head", ".rb-sub", ".rb-q", ".rb-a", ".rb-num span", ".rb-top5 li span", ".rb-parts span", ".rb-ask .rb-kick"]) { const m = css.match(new RegExp("(?:^|\\n|})\\s*" + sel.replace(/[.]/g, "\\.") + " \\{[^}]*?font-size: calc\\(var\\(--u\\) \\* ([\\d.]+)\\)")); assert(m && +m[1] >= 1.8, sel + " is big enough: " + (m && m[1])); }
console.log("roundboard.test.js: the board's questions, buttons, numbers and page check out");
