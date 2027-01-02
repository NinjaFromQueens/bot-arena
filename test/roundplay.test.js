// A student's screen for Rounds (BAT-4, public/js/roundplay.js) without a browser: the one-change rule on the screen agrees
// with the server's, and everything it says about a fight or a change is true of real fights.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const Engine = require("../public/js/engine.js"), Arena2 = require("../public/js/arena2.js"), RB = require("../public/js/roundbot.js"), RP = require("../public/js/roundplay.js");
const Rounds = require("../lib/rounds.js");
let s = 20270102; const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 4294967296) * n); };
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

// ---------------- the lamps, the points and the numbers are the server's ----------------
assert.deepEqual(RP.BEATS.map((b) => b[0]), ["fix", "call", "run", "why"]);
assert.equal(RP.HELPED, Rounds.HELPED, "how many wins a change needs");
assert.deepEqual(Object.fromEntries(RP.POINTS.map(([k, , n]) => [k, n])), { ...Rounds.POINTS }, "the points the screen explains");
assert.equal(RP.POINTS.reduce((t, p) => t + p[2], 0), 10);
assert.equal(RP.EDGE_SAY.length, RB.EDGES.length); assert.equal(RP.EDGE_IS.length, RB.EDGES.length);

// ---------------- one change ----------------
let picks = 0, refused = 0;
for (const kit of ["classic", "new"]) for (let i = 0; i < 600; i++) {
  const o = { cap: 3, maxw: 75, field: "normal" }, base = RB.house(kit, 75, rnd), P = RB.partsOf(base), slots = RB.slotsOf(base), was = JSON.stringify(base);
  let d = base;
  for (let k = 0; k < 4; k++) { // four picks in a row: each one swaps with the last, so it's never more than one change
    const slot = slots[rnd(slots.length)], to = rnd(P[slot].length);
    d = RP.pick(base, d, slot, to, false, o.cap); picks++;
    assert.equal(d[slot], to); assert(RB.changes(base, d, o.cap).n <= 1, "one change at most");
    const no = RP.problem(base, d, false, o), server = RB.settle(base, JSON.parse(JSON.stringify(d)), o);
    assert.equal(!!no, !!server.error, `${kit}: the screen and the server agree (${no} / ${server.error})`); refused += !!no;
    if (!no) assert.equal(server.n, RB.changes(base, d, o.cap).n);
  }
  assert.equal(JSON.stringify(base), was, "the robot they had is never touched");
  // round 1 sets up freely: picks add up
  const f1 = RP.pick(base, base, "tool", (base.tool + 1) % P.tool.length, true, 3), f2 = RP.pick(base, f1, "sensor", (base.sensor + 1) % P.sensor.length, true, 3);
  assert(f2.tool !== base.tool && f2.sensor !== base.sensor); assert.equal(!!RP.problem(base, f2, true, o), !!RB.settle(base, JSON.parse(JSON.stringify(f2)), o, true).error);
  // taking over a plan starts from the rules it already follows, and one rule edited with it is still one change
  const own = P.brain.findIndex((x) => x.custom);
  if (base.brain !== own) {
    const t = RP.pick(base, base, "brain", own, false, 3); assert.deepEqual(t.rules, RB.baseRules(base, 3)); assert(RB.changes(base, t, 3).n <= 1);
    if (t.rules.length) { t.rules[0] = { ...t.rules[0], a: (t.rules[0].a + 1) % 4 }; assert.equal(RP.problem(base, t, false, o), null, "one rule edited"); assert.equal(RB.changes(base, t, 3).n, 1); }
    assert(!("rules" in RP.pick(base, t, "brain", base.brain, false, 3)) || base.rules, "back to the plan they had");
  }
}
assert(picks > 4000 && refused > 50, "heavy robots came up too");

// ---------------- what it says about a fight ----------------
let tied = 0, none = 0;
for (const kit of ["classic", "new"]) for (let i = 0; i < 500; i++) {
  const a = RB.house(kit, 75, rnd), b = RB.house(kit, 75, rnd), sim = RB.fight(a, b, 1 + rnd(1e9), { cap: 3, field: "normal" }), e = RB.edge(sim), w = { options: e.options, right: e.right, stats: e.stats, k: 0, yes: !e.right.length || e.right.includes(0) };
  const t = RP.whyText(w);
  assert(t && !/undefined|NaN/.test(t)); tied += /both|all/.test(t) && e.right.length > 1; none += !e.right.length;
  if (e.right.length === 1) assert(t.endsWith(`Its biggest edge: ${RP.EDGE_IS[e.right[0]]}.`));
  else for (const r of e.right) assert(t.includes(e.options[r].toLowerCase()), t);
  if (e.right.length) assert.equal(/^Right!/.test(t), w.yes);
  for (const [n, v] of RP.edgeRows(e.stats)) { assert.equal(v.length, 2); assert(v.every((x) => /^[\d.]+%?$/.test(x)), n + ": " + v); }
}
assert(tied > 20, "near ties are said: " + tied);
assert.equal(RP.whyText({ options: RB.EDGES, right: [0] }), "", "nothing before they answer");

// ---------------- did my change help? ----------------
const ch = (changed, before, after, fix) => RP.changeText({ changed, before, after, got: { fix } });
assert(/helped/.test(ch(true, 20, 40, 2).text) && ch(true, 20, 40, 2).good === true);
assert(/Too close/.test(ch(true, 20, 23, 0).text) && /worse/.test(ch(true, 40, 20, 0).text) && ch(true, 40, 20, 0).good === false);
assert(/smart/.test(ch(false, null, 70, 2).text) && /Try a change/.test(ch(false, null, 30, 0).text) && /starting robot/.test(ch(false, null, null, 0).text));

// ---------------- the clock ----------------
assert.equal(RP.left({ endAt: 10000 }, 4200), 6); assert.equal(RP.left({ endAt: 10000 }, 12000), 0); assert.equal(RP.left({ endAt: 0 }, 5), null);
assert.equal(RP.left({ paused: true, left: 4200, endAt: 0 }, 99999), 5, "a stopped clock stays where it was");

// ---------------- the page ----------------
const page = read("public/play.html"), at = (f) => page.indexOf(`src="/js/${f}"`);
assert(page.includes('id="s-round"') && page.includes('href="/css/rounds.css"'));
for (const [x, y] of [["engine.js", "roundbot.js"], ["arena2.js", "roundbot.js"], ["roundbot.js", "roundplay.js"], ["builder.js", "roundplay.js"], ["battle.js", "roundplay.js"], ["roundplay.js", "play.js"]]) assert(at(x) > 0 && at(x) < at(y), `${x} loads before ${y}`);
const src = read("public/js/roundplay.js");
assert(!/innerHTML/.test(src), "names from the class are only ever text");
for (const m of src.matchAll(/Sound\.play\(([^)]*)\)/g)) for (const q of m[1].matchAll(/[?:(]?\s*"([a-z]+)"(?!\s*\?)/g)) if (!["run", "fix"].includes(q[1])) assert(Engine.Sound.names.includes(q[1]), "a sound the game has: " + q[1]);
for (const m of src.matchAll(/\bbtn\(("[^"]*"|[^,]+), ("[^"]*"|[^,]+), (null|"")/g)) assert.fail("a button with no tip: " + m[0]);
console.log(`ok: the students' round screen (${picks} picks, ${tied} near ties)`);
