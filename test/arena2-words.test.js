// Bot Arena's New rules in words (BAT-3, battle plan section 10): the board's log lines and callouts, each robot's own
// timeline ("Why did my robot do that?"), why a rule didn't run, and why the winner won with a tip. Every line must
// come from the fight, and every claim a tip makes about the rules is checked here, the way part tips are.
const assert = require("assert");
const A = require("../public/js/arena2.js");

const r = A.rng(77);
const pick = (n) => Math.floor(r() * n);
function robot(maxw = 75) {
  for (;;) {
    const b = { name: "R" + pick(1000), body: pick(6), sensor: pick(5), brain: pick(6), tool: pick(7), armor: pick(4), battery: pick(3), color: pick(6) };
    if (!A.legal(b, maxw)) continue;
    if (A.PARTS.brain[b.brain].custom) b.rules = Array.from({ length: pick(9) }, () => { const c = pick(A.IF.length); return { c, v: A.IF[c].v ? pick(A.IF[c].v.length) : 0, a: pick(A.DO.length) }; });
    return b;
  }
}
const BAD = /undefined|NaN|null|\[object/;
const fights = [];
for (let f = 0; f < 2500; f++) {
  const maxw = [75, 75, 50, 100][f % 4], a = robot(maxw), b = robot(maxw), arena = A.ARENAS[(f >> 2) % 4].id, cap = A.CAPS[f % 4], seed = 9000 + f;
  fights.push({ a, b, arena, cap, maxw, sim: A.simulate(a, b, seed, { arena, cap }) });
}

// ---- the engine's extra facts: which rules were true, the judges' tally, the card ----
for (const { a, b, cap, sim } of fights) {
  const rules = [A.rulesOf(a, cap), A.rulesOf(b, cap)];
  for (const e of sim.events) {
    if (e.k === "think" && e.rule !== "counter") {
      assert(Array.isArray(e.ok), "a think event lists the rules that were true");
      assert(e.ok.every((k) => k >= 0 && k < rules[e.i].length), "only real rules");
      assert.strictEqual(e.rule, e.ok.length ? e.ok[0] : -1, "the first true rule is the one that fires");
    }
    if (e.k === "turn") assert(e.score.length === 2 && e.score.every((s) => s.length === 3 && s.every(Number.isFinite)), "the judges' tally on every turn");
  }
  const end = sim.events[sim.events.length - 1];
  if (sim.how === "judges") assert.deepStrictEqual([end.pts, end.card], [sim.pts, sim.card], "the end event carries the judges' card");
}

// ---- every event reads as a line, and nothing reads as undefined ----
let lines = 0;
for (const { a, b, arena, cap, maxw, sim } of fights) {
  const bots = [a, b], rules = [A.rulesOf(a, cap), A.rulesOf(b, cap)];
  for (const e of sim.events) {
    if (e.k === "turn") continue;
    const l = A.say(e, bots, rules);
    assert(l && typeof l.txt === "string" && l.txt.length > 3 && !BAD.test(l.txt), `a log line for ${JSON.stringify(e)}: ${l && l.txt}`);
    lines++;
    if (e.k === "think") {
      const c = A.callout(rules[e.i], e), cc = A.callout(rules[e.i], e, true);
      assert(c && cc && !BAD.test(c + cc), "a callout for every choice");
      if (e.rule >= 0) assert(c.startsWith(`${e.rule + 1}. `), `the callout names the rule that fired: ${c}`);
    }
  }
  const x = A.explain(a, b, sim, { cap, arena, maxw });
  assert.strictEqual(x.winner, sim.winner);
  for (const k of [0, 1]) {
    const s = x.sides[k];
    assert(s.headline && s.tip && s.reasons.length >= 1 && s.reasons.length <= 3, "a headline, 1-3 reasons and a tip");
    for (const t of [s.headline, s.tip, ...s.reasons, ...s.timeline.map((q) => q.text), ...s.unused.map((q) => q.text)]) assert(!BAD.test(t) && t.trim().length > 3, `reads well: ${t}`);
    // one timeline line per move this robot made, in turn order, plus the floor closing in, edge saves and the ending
    const acts = sim.events.filter((e) => e.k === "act" && e.i === k).length, extra = sim.events.filter((e) => e.k === "shrink" || (e.k === "save" && e.i === k) || e.k === "end").length;
    assert.strictEqual(s.timeline.length, acts + extra, "a line for every move");
    assert(s.timeline.every((q, n) => !n || q.t >= s.timeline[n - 1].t), "in turn order");
    // a line that names a rule names the one that fired
    for (const q of s.timeline) if (typeof q.rule === "number" && q.rule >= 0 && rules[k][q.rule].c !== 0) assert(q.text.includes(`(rule ${q.rule + 1})`), `names its rule: ${q.text}`);
    // every rule that never ran is explained, and no rule that ran is
    const ran = new Set(sim.events.filter((e) => e.k === "think" && e.i === k).map((e) => e.rule));
    const own = A.PARTS.brain[bots[k].brain].custom ? bots[k].rules || [] : rules[k];
    for (let i = 0; i < own.length; i++) assert.strictEqual(s.unused.some((u) => u.rule === i), !ran.has(i) || i >= cap, `rule ${i + 1}: explained only if it didn't run`);
    for (const u of s.unused) if (/was true first/.test(u.text)) assert(sim.events.some((e) => e.k === "think" && e.i === k && e.ok && e.ok.includes(u.rule)), "a rule said to be true was true");
  }
}
assert(lines > 40000, `log lines checked: ${lines}`);

// ---- the tips' claims about the rules ----
const acts = (f) => f.sim.events.filter((e) => e.k === "act");
let lungeFalls = 0, lungeLands = 0, smashes = 0, powerDodged = 0, flipShoves = 0;
for (const f of fights) {
  const ev = f.sim.events, bots = [f.a, f.b];
  ev.forEach((e, n) => {
    if (e.k !== "act") return;
    // "a sidestep makes a pusher lunge past you, and at the edge it falls in"
    if (e.lunge) { const nx = ev[n + 1]; if (nx && (nx.k === "pit" || nx.k === "save") && nx.i === e.i) lungeFalls++; else lungeLands++; }
    // "a power attack smashes a shield": never blocked, and a raised shield is smashed
    if (e.move === "power" && e.hit) assert(!e.blocked, "a power attack is never blocked");
    if (e.smash) { smashes++; assert.strictEqual(e.move, "power"); }
    if (e.move === "power" && e.dodged) powerDodged++; // "a sidestep can dodge them"
    // "Six wheels grip the floor, so a push never moves them two spots at once"
    if (e.move === "push" && !e.fail && !e.lunge && bots[1 - e.i].body === 4) assert.strictEqual(e.pushed, 1, "a Six-wheel is never shoved two spots");
    // "Grippers can't grab Treads"
    if (e.grab) assert.notStrictEqual(bots[1 - e.i].body, 1, "Treads are never grabbed");
    // "Only another Wedge can flip a Wedge" and "The Invertible ... a flip never costs it a move"
    if (e.flip && bots[1 - e.i].body === 3) assert.strictEqual(bots[e.i].body, 3, "only a Wedge flips a Wedge");
    if (e.move === "right") assert.notStrictEqual(bots[e.i].body, 5, "the Invertible never loses a move to a flip");
    // "On an end spot, closing in moves you away from the edge"
    if (e.move === "close") {
      const floor = [...ev.slice(0, n)].reverse().find((x) => x.k === "turn").floor;
      if (e.from === floor[0]) assert(e.to >= e.from, "closing in from the left end moves right");
      if (e.from === floor[1]) assert(e.to <= e.from, "closing in from the right end moves left");
    }
  });
  // "A flip also shoves you back a spot": a flipped robot ends one spot farther away, or goes into the pit (or saves itself)
  let pos = [3, 5];
  ev.forEach((e, n) => {
    if (e.k === "act" && e.flip) {
      const o = 1 - e.i, d = Math.sign(pos[o] - pos[e.i]), nx = ev[n + 1];
      if (!(nx && (nx.k === "pit" || nx.k === "save") && nx.i === o)) assert.strictEqual(e.pos[o], pos[o] + d, "a flip shoves the enemy back one spot");
      flipShoves++;
    }
    if (e.pos) pos = e.pos.slice();
  });
  // "A shield lasts for one move" and "A sidestep lasts for your next move only": once the enemy's move is an aim or a
  // charge-up, a stance raised before it can't block or dodge the hit after it
  for (const i of [0, 1]) {
    let stance = null, used = false;
    for (const e of ev) {
      if (e.k !== "act") continue;
      if (e.i === i) { if (e.move === "shield" || e.move === "side") { stance = e.move; used = false; } else stance = null; continue; }
      if (stance && used) { assert(!(stance === "shield" && e.blocked) && !(stance === "side" && e.dodged), "a stance lasts one enemy move"); stance = null; }
      else if (stance && (e.move === "aim" || e.move === "charge")) used = true;
      else stance = null;
    }
  }
  // the judges score what the tip says: hits (damage, 5), pressure (attacks and pushes tried, 3), control (grabs, sidesteps, flips and pushes that worked, 3)
  if (f.sim.how === "judges") {
    const t = [0, 1].map(() => ({ dmg: 0, tries: 0, control: 0 }));
    for (const e of acts(f)) {
      if (e.move === "held" || e.move === "right") continue;
      const s = t[e.i], o = t[1 - e.i];
      if (["attack", "power", "counter", "push"].includes(e.move)) s.tries++;
      if (e.hit) s.dmg += e.dmg + (e.ram || 0);
      if (e.grab) s.control++;
      if (e.flip) s.control += 2;
      if (e.move === "push" && !e.fail && !e.lunge) s.control++;
      if (e.dodged) o.control += e.lunge ? 2 : 1;
    }
    const share = (k, key, pts) => { const tot = t[0][key] + t[1][key] || 1; return Math.round(((pts * t[k][key]) / tot) * 10) / 10; };
    for (const k of [0, 1]) assert.deepStrictEqual(f.sim.card[k], [share(k, "dmg", 5), share(k, "tries", 3), share(k, "control", 3)], "the judges count what the tip says they count");
  }
}
assert(lungeFalls > 5 && lungeLands > 5, `a lunge at the edge falls in (${lungeFalls}), and away from it lands past the enemy (${lungeLands})`);
assert(flipShoves > 50, `flips checked: ${flipShoves}`);
assert(smashes > 10 && powerDodged > 20, `power attacks smash shields (${smashes}) and can be sidestepped (${powerDodged})`);
// "Treads are the hardest drive to push": the most push, weight and grip held against a shove
const hold = (b) => b.push * A.K.defPush + b.wt / 20 + (b.heavy ? A.K.pushHeavy : 0);
A.PARTS.body.forEach((b, i) => i !== 1 && assert(hold(A.PARTS.body[1]) > hold(b), `Treads hold better than ${b.n}`));
assert(1 - A.K.shield > 0.5, "a raised shield blocks most of the next hit");
assert(A.K.pushShield > 0, "a raised shield braces against a push");
assert(A.K.again >= 0.6 && A.K.again <= 0.72, "the same stance twice works about two-thirds as well");
assert.strictEqual(Math.round(1 / A.K.edgeSave), 22, "an edge save happens about once in 22 falls");
assert.strictEqual(A.K.shrinkAt + 1, 9, "the end spots drop away from turn 9");
assert(A.PARTS.body[0].spd >= 5, "Wheels can close in two spots at once (speed 5 or more)");
assert.strictEqual(Math.max(...A.PARTS.armor.map((p) => p.def)), A.PARTS.armor[1].def, "Steel stops the most");
assert.strictEqual(Math.max(...A.PARTS.battery.map((p) => p.wh)), A.PARTS.battery[2].wh, "the Big battery holds the most");
for (const t of A.PARTS.tool) for (const m of A.MOVES) assert(A.costOf("power", t) >= A.costOf(m, t), `power attacks use the most watt-hours (${t.n}, ${m})`);
assert(A.PLANS[4][2].some((q) => q.a === 8), "the Fox sidesteps");
// every way a sensor can't see has its own reason
for (const ar of A.ARENAS) for (const s of A.PARTS.sensor) for (const body of A.PARTS.body) for (let d = 1; d <= 6; d++)
  if (!A.canSee(s, body, d, ar)) assert.notStrictEqual(A.blindWhy(s, body, d, ar), "it couldn't see the enemy", `${s.n} vs ${body.n} at ${d} in ${ar.n}`);
// a tip suggests a part only if it fits this game's weight class
const NAMED = [["Treads", "body", 1], ["Wheels", "body", 0], ["Invertible", "body", 5], ["Steel", "armor", 1], ["Big battery", "battery", 2], ...A.PARTS.sensor.map((s, i) => [`${/^[AEIOU]/.test(s.n) ? "An" : "A"} ${s.n} would`, "sensor", i])];
let named = 0;
for (const f of fights) {
  const x = A.explain(f.a, f.b, f.sim, { cap: f.cap, arena: f.arena, maxw: f.maxw }), L = [f.a, f.b][1 - x.winner], tip = x.sides[1 - x.winner].tip;
  for (const [n, slot, i] of NAMED) if (tip.includes(n) && L[slot] !== i) { named++; assert(A.weight({ ...L, [slot]: i }) <= f.maxw, `"${tip}" names ${n}, which doesn't fit ${f.maxw} kg`); }
}
assert(named > 100, `tips that name a part: ${named}`);
console.log(`New rules in words passed (${fights.length} fights, ${lines} log lines, every tip's claim)`);
