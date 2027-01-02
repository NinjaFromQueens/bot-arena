/* Bot Arena's side of Rounds (BAT-4): one change between rounds, the test bench, the call, what gave the winner its edge,
 * and one fact from the class's own fights. Used by the server (which decides) and the students' devices (the bench).
 * Works with both rule sets: Classic (engine.js) and New (arena2.js). No randomness of its own: seeds come from outside.
 * opts everywhere: { cap, field, maxw } (the room's rule limit, the round's arena and the weight limit). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"), require("./arena2.js"));
  else root.RoundBot = factory(root.Engine, root.Arena2);
})(typeof self !== "undefined" ? self : this, function (Engine, Arena2) {
  "use strict";
  const isNew = (b) => !!b && !!Arena2 && b.set === Arena2.SET;
  const kitOf = (b) => (isNew(b) ? Arena2 : Engine);
  const partsOf = (b) => kitOf(b).PARTS;
  const slotsOf = (b) => (isNew(b) ? Arena2.SLOTS : Engine.SLOTS);
  const weight = (b) => (isNew(b) ? Arena2.weight(b) : Engine.statsOf(b).wt);
  const custom = (b) => !!partsOf(b).brain[b.brain].custom;
  const SLOT_NAME = { body: "Body", sensor: "Sensor", brain: "Brain", tool: "Tool", armor: "Armor", battery: "Battery" };
  const slotName = (b, s) => (s === "brain" && isNew(b) ? "Plan" : SLOT_NAME[s]);

  // ---------------- one change ----------------
  const same = (x, y) => x.c === y.c && x.v === y.v && x.a === y.a;
  // how many rules were added, removed, edited or moved to get from x to y (the fewest it could be)
  function ruleEdits(x, y) {
    const D = Array.from({ length: x.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= y.length; j++) D[0][j] = j;
    for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (same(x[i - 1], y[j - 1]) ? 0 : 1));
    const n = D[x.length][y.length];
    if (n > 1 && x.length === y.length) { // one rule moved to a new place is one change, not a removal and an addition
      for (let i = 0; i < x.length; i++) {
        const rest = x.filter((_, k) => k !== i);
        for (let j = 0; j < x.length; j++) { const moved = [...rest.slice(0, j), x[i], ...rest.slice(j)]; if (moved.every((r, k) => same(r, y[k]))) return 1; }
      }
    }
    return n;
  }
  // the rules an own plan starts from: the robot's own, or the ones its ready-made brain gives it
  const baseRules = (b, cap) => (custom(b) ? b.rules || [] : isNew(b) ? Arena2.presetRules(b.brain, cap) : Engine.RULES.defaults);
  // What changed between two robots of the same rule set: { n, list: [{ slot, from, to } or { slot: "rules", n }] }. Taking over
  // a plan to write your own rules is the same one change as the first rule you edit in it.
  function changes(a, b, cap = 5) {
    const P = partsOf(a), list = [];
    for (const s of slotsOf(a)) if (a[s] !== b[s]) list.push({ slot: s, from: P[s][a[s]].n, to: P[s][b[s]].n });
    let n = list.length;
    if (custom(b)) {
      const edits = ruleEdits(baseRules(a, cap), b.rules || []);
      if (custom(a)) { if (edits) { list.push({ slot: "rules", n: edits }); n += edits; } }
      else n += Math.max(0, edits - 1);
    }
    return { n, list };
  }
  // the change in a few words, for the student: "Tool: Hammer → Spinner", "your rules", "nothing"
  function changeText(a, b, cap) {
    const c = changes(a, b, cap);
    return c.n ? c.list.map((x) => (x.slot === "rules" ? "your rules" : `${slotName(a, x.slot)}: ${x.from} → ${x.to}`)).join(", ") : "nothing";
  }
  // A student's robot for the next round: { bot, n } or { error }. The name, paint and look stay as they were (the class
  // knows the robot by them), and only one thing may differ (free: round 1's set-up).
  function settle(prev, raw, opts = {}, free = false) {
    const o = raw && typeof raw === "object" ? raw : {}, clean = (isNew(prev) ? Arena2.sanitizeBot : Engine.sanitizeBot)({ ...o, name: prev.name, color: prev.color, look: prev.look, ...(isNew(prev) ? { set: Arena2.SET } : {}) }, 1000);
    if (!clean) return { error: "That robot isn't valid." };
    if (opts.maxw && weight(clean) > opts.maxw) return { error: `That's over ${opts.maxw} kg. Try a lighter part.` };
    const c = changes(prev, clean, opts.cap);
    if (!free && c.n > 1) return { error: `That's ${c.n} changes. You get one change a round.`, n: c.n };
    return { bot: clean, n: c.n };
  }

  // ---------------- a fight ----------------
  const fight = (a, b, seed, opts = {}) => (isNew(a) ? Arena2.simulate(a, b, seed, { cap: opts.cap, arena: opts.field || "normal" }) : Engine.simulate(a, b, seed));
  const hpOf = (sim) => (sim.hp || sim.events[sim.events.length - 1].hp).map((h) => Math.max(0, h));
  const CLOSE = 20; // robots start at 100 health; about a third of fights end closer than this, in both rule sets
  // the call, for robot k: 0 it wins clearly, 1 it's close, 2 it loses clearly
  function outcome(sim, k) { const hp = hpOf(sim); return Math.abs(hp[0] - hp[1]) < CLOSE ? 1 : sim.winner === k ? 0 : 2; }
  const CALLS = ["I win clearly", "It's close", "I lose clearly"];
  const CALL_TIP = `Close means the robots finish less than ${CLOSE} health apart, whoever wins.`;
  // the bench: how many of n quick fights robot a wins against b
  function wins(a, b, opts, seed, n) { let w = 0; for (let i = 0; i < n; i++) if (fight(a, b, (seed + i * 7919) >>> 0, opts).winner === 0) w++; return w; }

  // ---------------- what gave the winner its biggest edge ----------------
  // Damage = attacks x hit rate x damage per hit, so whichever of the three is furthest ahead of the loser's is the answer
  // (or the pit, under New rules). Two almost as big as each other are both right.
  const EDGES = [["tries", "More attacks"], ["rate", "Hit more often"], ["power", "Hit harder"], ["pit", "The pit"]];
  const TIE = 0.93;
  function tally(sim) {
    const t = [0, 1].map(() => ({ tries: 0, hits: 0, dmg: 0 }));
    for (const e of sim.events) {
      if (e.kind === "act") { const s = t[e.me]; s.tries += e.swings || 1; s.hits += e.hits; s.dmg += e.dmg; }
      else if (e.k === "act") { const s = t[e.i]; if (e.chance != null) s.tries++; if (e.hit) s.hits++; s.dmg += (e.hit ? e.dmg : 0) + (e.ram || 0); }
    }
    return t.map((s) => ({ tries: s.tries, rate: s.tries ? s.hits / s.tries : 0, power: s.hits ? s.dmg / s.hits : 0, dmg: s.dmg, hits: s.hits }));
  }
  const ratio = (a, b) => (b > 0 ? a / b : a > 0 ? 99 : 1);
  // { options: [names], right: [positions], stats: [robot a's, robot b's] }; right is empty when the judges chose a robot
  // that was behind on all three
  function edge(sim) {
    const stats = tally(sim), w = stats[sim.winner], l = stats[1 - sim.winner], nw = !!sim.how, options = EDGES.slice(0, nw ? 4 : 3).map((x) => x[1]);
    if (sim.how === "pit") return { options, right: [3], stats };
    const r = [ratio(w.tries, l.tries), ratio(w.rate, l.rate), w.hits && l.hits ? ratio(w.power, l.power) : 1], top = Math.max(...r);
    return { options, right: top <= 1.02 ? [] : r.map((x, i) => (x >= top * TIE && x > 1.02 ? i : -1)).filter((i) => i >= 0), stats };
  }

  // ---------------- one fact from the class's fights ----------------
  // fights: [{ bots: [a, b], winner }]. The part whose robots won or lost most lopsidedly this round (4 fights or more, and
  // only fights where the other robot didn't have it), as { slot, part, won, of }; null when nothing stands out.
  function fact(fights) {
    let best = null; const seen = new Map();
    for (const f of fights) for (const s of slotsOf(f.bots[0])) {
      const [x, y] = f.bots; if (x[s] === y[s]) continue;
      [x, y].forEach((b, k) => { const key = s + ":" + b[s], c = seen.get(key) || { slot: s, part: partsOf(b)[s][b[s]].n, won: 0, of: 0 }; c.of++; if (f.winner === k) c.won++; seen.set(key, c); });
    }
    for (const c of seen.values()) { if (c.of < 4) continue; c.lean = Math.abs(c.won / c.of - 0.5); if (c.lean >= 0.2 && (!best || c.lean > best.lean || (c.lean === best.lean && c.of > best.of))) best = c; }
    return best && { slot: best.slot, part: best.part, won: best.won, of: best.of };
  }

  // a legal ready-made robot for the odd one out to fight (pick(n): a whole number below n)
  function house(kit, maxw, pick) {
    const nw = kit === "new", P = (nw ? Arena2 : Engine).PARTS, slots = nw ? Arena2.SLOTS : Engine.SLOTS;
    for (let t = 0; t < 400; t++) {
      const b = { name: "SPAREPARTS", color: pick(6) };
      for (const s of slots) b[s] = pick(P[s].length);
      if (P.brain[b.brain].custom) continue;
      const c = nw ? Arena2.sanitizeBot({ ...b, set: Arena2.SET }, maxw) : Engine.sanitizeBot(b, maxw);
      if (c) return c;
    }
    throw new Error("no ready-made robot fits the weight limit");
  }

  return { isNew, weight, slotsOf, partsOf, slotName, custom, baseRules, changes, changeText, settle, fight, outcome, CLOSE, CALLS, CALL_TIP, wins, EDGES, tally, edge, fact, house };
});
