// Rounds (BAT-4) without a server: the change counter, the bench, the call and the reason against thousands of real fights,
// then whole class periods on a pretend clock. One change a round, everyone fights every round, nobody meets twice while it
// can be helped, points only go up, the clock never waits for one student, and the class's secrets stay secret.
const assert = require("assert");
const Engine = require("../public/js/engine.js"), Arena2 = require("../public/js/arena2.js"), RB = require("../public/js/roundbot.js");
const Rounds = require("../lib/rounds.js"), { arena, pairUp, BENCH, LEAST } = require("../lib/roundsarena.js");
let s = 20261229; const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 4294967296) * n); };
const KITS = ["classic", "new"], P = { classic: Engine.PARTS, new: Arena2.PARTS }, SL = { classic: Engine.SLOTS, new: Arena2.SLOTS };
const rule = (kit) => { const IF = kit === "new" ? Arena2.IF : Engine.RULES.IF, DO = kit === "new" ? Arena2.DO : Engine.RULES.DO, c = rnd(IF.length); return { c, v: IF[c].v ? rnd(IF[c].v.length) : 0, a: rnd(DO.length) }; };
function robot(kit, o = {}) {
  for (;;) {
    const b = { name: "R" + rnd(9999), color: rnd(6), ...(kit === "new" ? { set: "new" } : {}) };
    for (const k of SL[kit]) b[k] = rnd(P[kit][k].length);
    Object.assign(b, o); b.rules = Array.from({ length: 1 + rnd(3) }, () => rule(kit));
    const c = (kit === "new" ? Arena2 : Engine).sanitizeBot(b, 75); if (c) return c;
  }
}
const OPT = { cap: 3, maxw: 75, field: "normal" };

// ---------------- one change ----------------
for (const kit of KITS) {
  const own = P[kit].brain.findIndex((x) => x.custom), animal = P[kit].brain.findIndex((x) => !x.custom);
  for (let i = 0; i < 400; i++) {
    const a = robot(kit), same = RB.settle(a, JSON.parse(JSON.stringify(a)), OPT);
    assert(!same.error && same.n === 0, "the same robot is no change");
    // one part
    const slot = SL[kit][rnd(SL[kit].length)], to = rnd(P[kit][slot].length); if (slot === "brain") continue;
    const b = { ...a, [slot]: to }, r = RB.settle(a, b, OPT), heavy = RB.weight(b) > 75;
    if (to === a[slot]) assert.equal(r.n, 0);
    else if (heavy) assert(/over 75 kg/.test(r.error), "too heavy is said plainly");
    else assert.equal(r.n, 1, "a part swap is one change");
    // two parts are refused, even with a new name and paint around them
    const two = SL[kit].filter((x) => x !== "brain").slice(0, 2), c = { ...a }; for (const x of two) c[x] = (a[x] + 1) % P[kit][x].length;
    const t = RB.settle(a, { ...c, name: "OTHER", color: (a.color + 1) % 6 }, { ...OPT, maxw: 1000 });
    assert(t.n === 2 && /one change/.test(t.error), "two parts are two changes");
  }
  const base = robot(kit, { brain: own }); base.rules = [0, 1, 2].map((k) => ({ c: k, v: 0, a: k }));
  const [x, y, z] = base.rules, w = { c: 3, v: 0, a: 1 }, n = (rules) => RB.changes(base, { ...base, rules }, 5).n;
  assert.deepEqual([n([x, y, z]), n([x, y]), n([y, z]), n([x, w, z]), n([z, x, y]), n([y, x, z])], [0, 1, 1, 1, 1, 1], "add, remove, edit or move a rule: one change");
  assert.deepEqual([n([]), n([w, y, w]), n([z, y, x])], [3, 2, 2], "and these are more");
  if (kit === "new") assert.equal(n([x, y, z, w]), 1, "a fourth rule is one change");
  // from a ready-made plan to your own: the first rule you edit is part of the same change, a second isn't
  const pre = robot(kit, { brain: animal }), rules = kit === "new" ? Arena2.presetRules(animal, 3) : Engine.RULES.defaults, mine = (r) => RB.changes(pre, { ...pre, brain: own, rules: r }, 3).n;
  assert.equal(mine(rules), 1); assert.equal(mine([...rules.slice(0, -1), w]), 1); if (rules.length > 1) assert.equal(mine([w, w, ...rules.slice(2)]), 2);
  // name, paint and look never change between rounds, and free means round 1
  const r = RB.settle(base, { ...base, name: "NEWNAME", color: (base.color + 1) % 6, look: "zz" }, OPT);
  assert(r.bot.name === base.name && r.bot.color === base.color && r.n === 0);
  assert(!RB.settle(base, robot(kit), OPT, true).error, "round 1 sets up freely");
  for (const bad of [null, 5, {}, { ...base, body: 99 }, { ...base, tool: "x" }, { ...base, rules: Array(40).fill(x) }]) assert(RB.settle(base, bad, OPT).error, "refused: " + JSON.stringify(bad).slice(0, 40));
  assert(RB.changeText(base, { ...base, tool: (base.tool + 1) % 3 }, 3).startsWith("Tool: "), "said in words");
}
for (let i = 0; i < 50; i++) { const r = RB.settle(robot("classic"), robot("new"), OPT, true); assert(r.error || (r.bot.set === undefined && !("armor" in r.bot)), "a robot of the other rule set can't slip in"); }
assert(RB.settle(robot("new"), robot("classic"), OPT, true).error, "nor a Classic one under New rules");

// ---------------- the call and the reason, on real fights ----------------
for (const kit of KITS) {
  const N = 4000, calls = [0, 0, 0], right = [0, 0, 0, 0]; let both = 0, none = 0;
  for (let i = 0; i < N; i++) {
    const a = robot(kit), b = robot(kit), sim = RB.fight(a, b, i, OPT), again = RB.fight(a, b, i, OPT), ca = RB.outcome(sim, 0), cb = RB.outcome(sim, 1);
    assert(sim.winner === again.winner, "same seed, same fight");
    assert((ca === 1) === (cb === 1) && (ca === 1 || ca + cb === 2), "one side's clear win is the other's clear loss");
    if (ca !== 1) assert((ca === 0) === (sim.winner === 0)); calls[ca]++;
    const e = RB.edge(sim), w = e.stats[sim.winner], l = e.stats[1 - sim.winner], key = RB.EDGES.map((x) => x[0]);
    assert(e.options.length === (kit === "new" ? 4 : 3) && e.right.length <= 3);
    for (const k of e.right) { right[k]++; if (k < 3) assert(w[key[k]] > l[key[k]], `the winner really had ${e.options[k]}`); else assert.equal(sim.how, "pit"); }
    // no option marked wrong was as big an edge as the right one
    if (e.right.length && e.right[0] < 3) { const q = (k) => (l[key[k]] ? w[key[k]] / l[key[k]] : w[key[k]] ? 99 : 1); const best = Math.max(...e.right.map(q)); for (const k of [0, 1, 2]) if (!e.right.includes(k) && w.hits && l.hits) assert(q(k) < best, "the biggest edge is the answer"); }
    if (e.right.length > 1) both++; if (!e.right.length) none++;
  }
  for (const c of calls) assert(c / N > 0.26 && c / N < 0.42, `${kit}: each call comes true about a third of the time (${calls.map((x) => Math.round((100 * x) / N))})`);
  assert(both / N < 0.15 && none / N < 0.01, `${kit}: one clear answer nearly always (${both} ties, ${none} none)`);
  for (const k of [0, 1, 2]) assert(right[k] / N > 0.08 && right[k] / N < 0.6, `${kit}: no reason is always the answer (${right.map((x) => Math.round((100 * x) / N))})`);
}
// the bench: 100 fights each way, well under a second even on a computer ten times slower than this one
for (const kit of KITS) { const a = robot(kit), b = robot(kit), t = process.hrtime.bigint(); RB.wins(a, b, OPT, 1, 100); RB.wins(b, a, OPT, 1, 100); const ms = Number(process.hrtime.bigint() - t) / 1e6; assert(ms < 100, `${kit}: the bench took ${ms} ms`); }
// the class's fact is true and never about one robot
{
  const mk = (tool) => robot("classic", { tool }), f = Array.from({ length: 8 }, () => ({ bots: [mk(1), mk(2)], winner: 0 })), x = RB.fact(f);
  assert(x.of >= 4 && x.won / x.of >= 0.7 || x.won / x.of <= 0.3); const all = f.flatMap((g) => g.bots.map((b, k) => ({ b, won: g.winner === k, other: g.bots[1 - k] })));
  const P1 = Engine.PARTS[x.slot], has = all.filter((r) => P1[r.b[x.slot]].n === x.part && r.other[x.slot] !== r.b[x.slot]);
  assert.deepEqual([x.won, x.of], [has.filter((r) => r.won).length, has.length], "the fact counts right"); assert.equal(RB.fact(f.slice(0, 3)), null, "three fights prove nothing");
}
for (const kit of KITS) for (const kg of [50, 75, 100]) for (let i = 0; i < 50; i++) { const h = RB.house(kit, kg, rnd); assert(RB.weight(h) <= kg && RB.isNew(h) === (kit === "new")); }

// ---------------- who fights whom ----------------
for (const n of [2, 3, 7, 24, 27, 30, 48]) {
  const rows = new Map(Array.from({ length: n }, (_, i) => ["p" + i, { wins: 0, met: [], house: 0 }])), rounds = Math.min(6, n - 1);
  let gap = 0, t = Date.now();
  for (let r = 0; r < rounds; r++) {
    const pairs = pairUp(rows, rnd), seen = pairs.flatMap((p) => [p.a, p.b]).filter((id) => id !== "house");
    assert(seen.length === n && new Set(seen).size === n, "everyone fights, once a round");
    for (const p of pairs) {
      const a = rows.get(p.a); if (p.b === "house") { assert(n % 2, "the ready-made robot only fills an odd class"); a.house++; continue; }
      const b = rows.get(p.b); if (n >= 7) assert(!a.met.includes(p.b), `${n} students, round ${r + 1}: no rematch`);
      gap = Math.max(gap, Math.abs(a.wins - b.wins)); a.met.push(p.b); b.met.push(p.a); (rnd(2) ? a : b).wins++;
    }
  }
  if (n % 2 && n >= 7) assert(Math.max(...[...rows.values()].map((r) => r.house)) === 1, "nobody gets the ready-made robot twice");
  if (n >= 24) assert(gap <= 2, `similar records meet (gap ${gap})`);
  assert(Date.now() - t < 500, "pairing is quick");
}

// ---------------- a class period on a pretend clock ----------------
function period(kit, n, { rounds = 4, manual = false, play = () => true } = {}) {
  let now = 1000, seed = 1;
  const field = kit === "new" ? ["normal", "dark"].find((f) => Arena2.ARENAS.some((a) => a.id === f)) : null;
  const rd = Rounds.create(arena({ kit, cap: 3, maxw: 75, field: () => field, pick: rnd, seed: () => (seed += 7919) }), { n: rounds, manual, id: "test" });
  const kids = Array.from({ length: n }, (_, i) => ({ id: "s" + i, setup: robot(kit) }));
  return { rd, kids, field, at: () => now, go: (ms) => (now += ms), next: () => Rounds.next(rd, kids, now), all: new Set(kids.map((k) => k.id)), play };
}
const swap = (kit, b) => { for (let i = 0; i < 60; i++) { const k = SL[kit][rnd(SL[kit].length)]; if (k === "brain") continue; const c = { ...b, [k]: rnd(P[kit][k].length) }; if (c[k] !== b[k] && RB.weight(c) <= 75) return c; } return null; };

for (const kit of KITS) for (const n of [6, 29]) {
  const c = period(kit, n), { rd, kids } = c, before = new Map();
  assert.equal(Rounds.state(rd, c.at()).beat, "ready"); assert.equal(c.next(), "fix");
  const total = [0, 0];
  for (let r = 0; r < 4; r++) {
    const st = Rounds.state(rd, c.at());
    assert(st.beat === "fix" && st.i === r && st.of === n && st.endAt - c.at() === 60000);
    assert(JSON.stringify(st).length < 400, "the class message stays tiny");
    for (const k of kids) {
      const m = Rounds.me(rd, k.id); assert(m.in && m.rival && m.rival.setup && m.locked === null, "the next rival is on screen before the change");
      if (rnd(10) === 0) continue; // this one doesn't get to it in time
      const nb = r === 0 ? robot(kit) : swap(kit, m.setup), res = Rounds.fix(rd, k.id, nb && rnd(5) ? nb : null); assert(res.ok, JSON.stringify(res));
      const mate = Rounds.me(rd, m.rival.id); if (mate.in) assert.deepEqual(mate.rival.setup, m.setup, "a change stays hidden until everyone has locked in");
      if (r > 0) { const q = { ...m.setup }; for (const x of SL[kit].filter((x) => x !== "brain").slice(0, 2)) q[x] = (q[x] + 1) % P[kit][x].length; const no = Rounds.fix(rd, k.id, q); assert(!no.ok, "a second change is refused"); }
      before.set(k.id, m.setup);
    }
    const lit = new Set(Rounds.who(rd)), bd0 = Rounds.board(rd); // the board lights up who's in, and still shows every robot as it was
    for (const k of kids) { const m = Rounds.me(rd, k.id); assert.equal(lit.has(k.id), !!(m.locked && !m.locked.open)); const p = bd0.pairs.find((x) => x.a === k.id || x.b === k.id); assert.deepEqual(p.a === k.id ? p.aBot : p.bBot, m.setup); }
    assert.equal(lit.size, Rounds.state(rd, c.at()).in); assert(bd0.pairs.every((p) => p.aBot && p.bBot));
    assert(!Rounds.call(rd, "s0", 1).ok, "no calls before Call"); assert(!JSON.stringify(Rounds.board(rd)).includes('"won"'), "no results before Run");
    assert.equal(Rounds.due(rd, c.at()), 60000); c.go(60000); assert.equal(Rounds.due(rd, c.at()), 0); assert.equal(c.next(), "call");
    assert(!Rounds.fix(rd, "s0", null).ok, "the changes are locked in");
    for (const k of kids) {
      const m = Rounds.me(rd, k.id); assert(!("seed" in m) && !("result" in m), "the fight's seed stays on the server until Run, or a device could look ahead");
      if (m.rival.id !== "house") assert.deepEqual(Rounds.me(rd, m.rival.id).rival.setup, m.setup, "both real robots show now");
      if (rnd(12)) assert(Rounds.call(rd, k.id, rnd(3)).ok);
    }
    for (const bad of [3, -1, "1", null, 1.5]) assert(!Rounds.call(rd, "s0", bad).ok);
    assert(!("seed" in Rounds.board(rd).fight) && !("calls" in Rounds.board(rd)), "nor on the board, and no split");
    while (Rounds.work(rd, 50)); c.go(15000); assert.equal(c.next(), "run");
    const pts = new Map([...rd.rows].map(([id, x]) => [id, x.pts]));
    for (const k of kids) { const m = Rounds.me(rd, k.id); assert(Number.isInteger(m.seed) && !("result" in m)); }
    c.go(55000); assert.equal(c.next(), "why"); assert.equal(Rounds.due(rd, c.at()), null, "Why waits for the teacher");
    for (const k of kids) {
      const m = Rounds.me(rd, k.id), x = m.result, a = m.side ? m.rival.setup : m.setup, b = m.side ? m.setup : m.rival.setup, sim = RB.fight(a, b, m.seed, { ...OPT, field: c.field });
      assert.equal(x.won, sim.winner === m.side, "a device that replays the seed sees the result the server scored");
      assert.equal(x.right, RB.outcome(sim, m.side)); assert(!("right" in m.why) && !("stats" in m.why), "the reason isn't given away");
      assert.equal(x.got.call, m.call === x.right ? 3 : 0); assert.equal(x.got.win, x.won ? 2 : 0);
      if (r === 0) assert(x.got.fix === 0 && x.before === null, "nothing to compare in round 1");
      else if (x.changed) assert.equal(x.got.fix, x.after - x.before >= Rounds.HELPED ? 2 : 0); else assert(x.before === x.after && x.got.fix === (x.after > 50 ? 2 : 0));
      const p = rnd(m.why.options.length), w = Rounds.why(rd, k.id, p), e = RB.edge(sim);
      assert(w.ok); Rounds.why(rd, k.id, (p + 1) % 3); const now2 = Rounds.me(rd, k.id);
      assert(now2.why.k === p && now2.why.yes === (e.right.includes(p) || !e.right.length), "one answer each, and the right one shown after it"); assert.deepEqual(now2.why.right, e.right); assert.equal(now2.result.got.why, e.right.includes(p) || !e.right.length ? 3 : 0);
      const gain = Object.values(now2.result.got).reduce((y, z) => y + z, 0); assert.equal(now2.pts - pts.get(k.id), gain); assert(gain >= 0 && gain <= 10); total[0] += gain; total[1] += now2.result.got.win;
    }
    // watch it again: the points stay
    const all = [...rd.rows].map(([, x]) => x.pts).join(); assert(Rounds.back(rd, c.at())); assert.equal(rd.beat, "run"); c.go(55000); assert.equal(c.next(), "why"); assert.equal([...rd.rows].map(([, x]) => x.pts).join(), all, "Back never scores twice");
    const bd = Rounds.board(rd); assert(bd.top.length <= 5 && bd.pairs.length === Math.ceil(n / 2)); assert(bd.changes.helped <= bd.changes.of);
    c.go(40000); assert.equal(c.next(), r < 3 ? "fix" : "done");
  }
  for (const [, row] of rd.rows) assert(row.fights === 4 && row.log.length === 4, "four fights each");
  assert(c.at() - 1000 <= 17 * 60000, `4 rounds fit in 17 minutes (${((c.at() - 1000) / 60000).toFixed(1)}, with every round watched twice)`);
  assert(total[1] / total[0] < 0.45, "winning is a small part of the points even for guessers");
  const aw = Rounds.board(rd).awards; assert(aw.length && aw.every((a) => rd.rows.has(a.playerId) && a.title && a.detail)); assert.equal(rd.history.length, 4);
  const top = Math.max(...[...rd.rows.values()].map((x) => x.pts)); assert(aw.filter((a) => a.key === "points").every((a) => rd.rows.get(a.playerId).pts === top));
}

// ---------------- comings and goings ----------------
{
  const c = period("classic", 6), { rd, kids } = c; c.next();
  const late = { id: "late", setup: robot("classic") }; kids.push(late);
  assert.deepEqual(Rounds.me(rd, "late"), { in: false, beat: "fix" }); assert(/next round/.test(Rounds.fix(rd, "late", null).error), "late: in from the next Fix");
  // everyone who's connected is in: the beat may end, whoever has gone
  const on = new Set(["s0", "s1", "s2", "s3", "s4"]); for (const id of on) { assert(!Rounds.everyone(rd, on)); Rounds.fix(rd, id, null); }
  assert(Rounds.everyone(rd, on) && !Rounds.everyone(rd, new Set([...on, "s5"])) && !Rounds.everyone(rd, new Set()), "it never waits for a closed laptop, and never runs through an empty class");
  // pause: the clock keeps what was left, however long the fire drill
  c.go(20000); assert(Rounds.pause(rd, c.at())); assert(!Rounds.pause(rd, c.at())); assert(!Rounds.fix(rd, "s5", null).ok && !Rounds.everyone(rd, on));
  c.go(20 * 60000); assert.equal(Rounds.due(rd, c.at()), null); assert(Rounds.resume(rd, c.at())); assert.equal(Rounds.due(rd, c.at()), 40000);
  assert(Rounds.more(rd, c.at())); assert.equal(Rounds.due(rd, c.at()), 70000, "+30 seconds");
  c.next(); Rounds.drop(rd, "s1"); // removed in the middle of a round: the rival still gets a fight
  c.next(); c.next(); assert.equal(Rounds.state(rd, 0).of, 5); kids.splice(kids.findIndex((k) => k.id === "s1"), 1);
  for (const k of kids) if (k.id !== "late") assert(Rounds.me(rd, k.id).result, "everyone else has a result");
  c.next(); assert(!rd.rows.has("s1") && rd.rows.has("late") && Rounds.me(rd, "late").first, "the removed student is out, the late one is in and sets up freely");
  assert(Rounds.fix(rd, "late", robot("classic")).ok);
  // the bell rings in the middle: nobody loses a point, and the awards come from what was finished
  const pts = [...rd.rows].map(([, x]) => x.pts).join(); c.next(); Rounds.finish(rd, c.at());
  assert(rd.beat === "done" && [...rd.rows].map(([, x]) => x.pts).join() === pts && rd.history.length === 1); assert.equal(c.next(), null, "done is done");
  assert.equal(Rounds.me(rd, "s0").place >= 1, true);
}
{ // the teacher moves it: no clock at all
  const c = period("new", 4, { manual: true }), { rd } = c; c.next(); assert(Rounds.due(rd, c.at()) === null && rd.endAt === 0); assert(!Rounds.more(rd, c.at()), "no clock to add to");
  // pressed straight through: the measuring still gets its minimum, and nothing waits long
  for (const b of ["call", "run", "why", "fix"]) assert.equal(c.next(), b); for (const k of c.kids) { const m = Rounds.me(rd, k.id); Rounds.fix(rd, k.id, swap("new", m.setup)); } c.next(); c.next(); const t = Date.now(); assert.equal(c.next(), "why"); assert(Date.now() - t < 1500); for (const j of rd.cur.jobs.values()) assert(j.n >= LEAST);
}
{ // one student can't start rounds, and a class that empties ends them
  const c = period("classic", 1); assert.equal(c.next(), null); assert.equal(c.rd.beat, "ready");
  const d = period("classic", 3); d.next(); for (let i = 0; i < 3; i++) d.next(); d.kids.length = 1; assert.equal(d.next(), "done");
}

// ---------------- any button, any time ----------------
// A mistake here would stop the server for every class, so the board's and the students' messages go in at random, thousands of
// them, sensible or not, through the real message handling (roundslive.js) with the timers fired by hand.
{
  const sent = [], real = [setTimeout, clearTimeout, setImmediate]; let jobs = [];
  global.setTimeout = (f) => { const j = { f }; jobs.push(j); return j; }; global.clearTimeout = (j) => { jobs = jobs.filter((x) => x !== j); }; global.setImmediate = (f) => jobs.push({ f });
  const chain = { to: () => chain, emit: (ev, d) => { sent.push(ev); JSON.stringify(d); } }, seen = new Set(); let most = 0;
  for (let game = 0; game < 40; game++) {
    const kit = KITS[game % 2], room = { code: "TEST", phase: "lobby", hosts: new Set(), players: new Map(), settings: { arena: kit, ruleCap: 3, maxw: 75 } }; let ids = 0;
    const live = require("../lib/roundslive.js")({ io: chain, toHosts: (_r, ev, d) => chain.emit(ev, d), broadcast: (r) => live.state(r), fieldOf: () => "normal", ready: (r) => (r.players.size < 2 ? "too few" : null) });
    const come = () => { const id = "k" + ids++; room.players.set(id, { id, bot: robot(kit), connected: true, socketId: id, out: false, late: room.phase !== "lobby" }); };
    for (let i = 0; i < 2 + rnd(7); i++) come();
    for (let i = 0; i < 160; i++) {
      const p = [...room.players.values()][rnd(room.players.size)], x = rnd(20), was = room.rounds && new Map([...room.rounds.rows].map(([id, r]) => [id, r.pts]));
      if (x < 6) { const what = ["start", "next", "next", "next", "next", "next", "back", "pause", "resume", "more", "end", "close", "oops", undefined][rnd(14)]; live.host(room, { do: what, n: 3, manual: !rnd(3) }); }
      else if (x < 8 && jobs.length) jobs.splice(rnd(jobs.length), 1)[0].f();
      else if (x === 8) come(); else if (x === 9 && p) { p.connected = !p.connected; live.check(room); }
      else if (x === 10 && p && !rnd(3)) { if (room.phase === "lobby") room.players.delete(p.id); else p.out = true; live.kick(room, p.id); }
      else if (x === 11 && !rnd(6)) { live.clear(room); room.phase = "lobby"; }
      else if (p && !p.out) live.player(room, p, [{ fix: null }, { fix: swap(kit, p.bot) }, { fix: robot(kit) }, { fix: "x" }, { call: rnd(4) }, { call: "1" }, { why: rnd(5) }, { why: {} }, {}, null, { open: true }, { open: 1 }][rnd(12)]);
      const rd = room.rounds; if (rd) { seen.add(rd.beat); live.board(room); live.state(room); for (const q of room.players.values()) live.me(room, q.id); if (was) for (const [id, r] of rd.rows) assert(r.pts >= (was.get(id) || 0) || rd.i <= 0, "points never go down"); assert(room.phase === "rounds"); } else assert.equal(room.phase, "lobby");
      most = Math.max(most, jobs.length);
    }
    live.clear(room); jobs = [];
  }
  [global.setTimeout, global.clearTimeout, global.setImmediate] = real;
  assert(["fix", "call", "run", "why", "done"].every((b) => seen.has(b)), "every beat was reached: " + [...seen]); assert(most <= 6, "timers never pile up: " + most); assert(sent.length > 1000);
}

// ---------------- how good is the server's "it helped"? ----------------
{ // against 1,000 fights each way: a change it calls helpful really is no worse than before, and big gains aren't missed
  let said = 0, wrong = 0, big = 0, missed = 0, fights = 0, jobs = 0;
  for (const kit of KITS) for (let i = 0; i < 80; i++) {
    const a = robot(kit), b = swap(kit, a), rival = robot(kit); if (!b) continue;
    const rd = { cur: { field: "normal", sides: new Map([["x", { rival: "y" }]]) }, rows: new Map([["y", { setup: rival }]]) };
    const j = arena({ kit, cap: 3, maxw: 75, field: () => "normal", pick: rnd, seed: () => rnd(2 ** 31) }).measure(rd, "x", a, b); while (!j.done) j.step(); fights += j.n; jobs++;
    const F = 1000, real = (100 * (RB.wins(b, rival, OPT, 5e8, F) - RB.wins(a, rival, OPT, 5e8, F))) / F, helped = j.after - j.before >= Rounds.HELPED;
    if (helped) { said++; if (real < -1) wrong++; } if (real >= 12) { big++; if (!helped) missed++; }
  }
  assert(wrong / said < 0.08, `"it helped" is true (${wrong} of ${said} wrong)`); assert(missed / big < 0.03, `gains of 12 in 100 are found (${missed} of ${big} missed)`); assert(fights / jobs < BENCH, "and it stops early when it's clear");
  console.log(`  helped: ${said} said, ${wrong} wrong; ${big} big gains, ${missed} missed; ${Math.round(fights / jobs)} fights a setup on average`);
}
console.log("rounds: one change, honest calls and reasons, fair pairs, a whole class period, pauses, late and lost students all OK");
