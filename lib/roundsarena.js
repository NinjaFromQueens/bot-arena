// Bot Arena's adapter for the class rounds (rounds.js): who fights whom, one change a round, the fight, and how much a change
// helped. The robot rules themselves are in public/js/roundbot.js, which students' devices use too.
const crypto = require("crypto");
const RB = require("../public/js/roundbot.js");
const { HOUSE, HELPED } = require("./rounds.js");

// Fights per setup when the server measures a change (the device's own test bench runs 100). It stops early, after LEAST,
// once luck can't turn the answer around any more: most changes are clear long before BENCH, and the server is small.
const BENCH = 400, LEAST = 100, STEP = 20, SURE = 2.6; // SURE: standard errors

// Pairs for the next round: robots with the same number of wins, nobody they've met if it can be helped, everybody plays.
// ids are shuffled first, so round 1 and ties are random. The odd one out fights the ready-made robot: whoever has done it least.
function pairUp(rows, pick) {
  let ids = [...rows.keys()];
  for (let i = ids.length - 1; i > 0; i--) { const j = pick(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  ids.sort((x, y) => rows.get(y).wins - rows.get(x).wins);
  const pairs = [];
  if (ids.length % 2) { let odd = ids[ids.length - 1]; for (const id of [...ids].reverse()) if (rows.get(id).house < rows.get(odd).house) odd = id; ids = ids.filter((id) => id !== odd); pairs.push({ a: odd, b: HOUSE }); }
  const met = (a, b) => rows.get(a).met.includes(b);
  let tries = 0;
  const solve = (left) => { // nearest in the order first; steps back when the rest can't avoid a rematch
    if (!left.length) return [];
    const [a, ...rest] = left;
    for (const b of rest) { if (met(a, b)) continue; if (++tries > 4000) return null; const more = solve(rest.filter((x) => x !== b)); if (more) return [{ a, b }, ...more]; }
    return null;
  };
  let found = solve(ids);
  if (!found) { found = []; while (ids.length) { const a = ids.shift(), k = Math.max(0, ids.findIndex((b) => !met(a, b))); found.push({ a, b: ids.splice(k, 1)[0] }); } } // a small class runs out of new rivals
  return [...found, ...pairs];
}

// opts: { kit: "classic" | "new", cap, maxw, field() -> the round's arena (New rules), pick(n), seed() }: the last two for tests
function arena(opts) {
  const pick = opts.pick || ((n) => crypto.randomInt(n)), seed = opts.seed || (() => crypto.randomInt(2 ** 31));
  const o = (rd) => ({ cap: opts.cap, maxw: opts.maxw, field: rd.cur ? rd.cur.field : null });
  const botOf = (rd, id) => (id === HOUSE ? rd.cur.house : rd.rows.get(id).setup);
  return {
    calls: RB.CALLS.length,
    challenge: (rd) => ({ field: opts.kit === "new" ? opts.field(rd) : null, pairs: pairUp(rd.rows, pick) }),
    house: () => RB.house(opts.kit, opts.maxw, pick),
    settle: (prev, raw, rd, free) => RB.settle(prev, raw, o(rd), free),
    run(rd, p) {
      const a = botOf(rd, p.a), b = botOf(rd, p.b), s = seed(), sim = RB.fight(a, b, s, o(rd)), why = RB.edge(sim);
      return { seed: s, aBot: a, bBot: b, a: { call: RB.outcome(sim, 0), won: sim.winner === 0, why }, b: { call: RB.outcome(sim, 1), won: sim.winner === 1, why } };
    },
    // both setups against this round's rival, in this round's arena, on the same dice: { before, after } wins in 100
    measure(rd, id, before, after) {
      const s = rd.cur.sides.get(id), opt = o(rd), rival = botOf(rd, s.rival), base = seed(), kept = before === after, j = { done: false, n: 0, least: LEAST, before: 0, after: 0 };
      let x = 0, y = 0;
      j.step = () => {
        y += RB.wins(after, rival, opt, base + j.n, STEP); if (!kept) x += RB.wins(before, rival, opt, base + j.n, STEP);
        j.n += STEP;
        const p = x / j.n, q = y / j.n, v = (r) => r * (1 - r), far = kept ? Math.abs(q - 0.5) / Math.sqrt(v(q) / j.n + 1e-6) : Math.abs(q - p - HELPED / 100) / Math.sqrt((v(p) + v(q)) / j.n + 1e-6);
        j.after = Math.round(100 * q); j.before = kept ? j.after : Math.round(100 * p);
        j.done = j.n >= BENCH || (j.n >= LEAST && far > SURE);
      };
      return j;
    },
    fact: (rd) => RB.fact(rd.cur.runs.map((r) => ({ bots: [r.aBot, r.bBot], winner: r.a.won ? 0 : 1 }))),
  };
}
module.exports = { arena, pairUp, BENCH, LEAST };
