// Measuring tools for Bot Arena's New rules (docs/bot-arena-battle-plan.md section 12), shared by the report
// (npm run balance2), the balance test (arena2-balance.test.js) and the tuner (tune2.js), so all three measure the same way.
const A = require("../public/js/arena2.js");

const PRESETS = A.PARTS.brain.map((p, i) => (p.custom ? -1 : i)).filter((i) => i >= 0);
const pname = (i) => A.PARTS.brain[i].n;
function partSets(maxw = A.MAXW) {
  const out = [];
  for (let body = 0; body < A.PARTS.body.length; body++) for (let sensor = 0; sensor < A.PARTS.sensor.length; sensor++)
    for (let tool = 0; tool < A.PARTS.tool.length; tool++) for (let armor = 0; armor < A.PARTS.armor.length; armor++)
      for (let battery = 0; battery < A.PARTS.battery.length; battery++) {
        const b = { body, sensor, brain: 0, tool, armor, battery };
        if (A.legal(b, maxw)) out.push(b);
      }
  return out;
}
function builds(maxw = A.MAXW) {
  const out = [];
  for (const s of partSets(maxw)) for (const brain of PRESETS) out.push({ ...s, brain });
  return out;
}
const label = (b) => ["body", "sensor", "tool", "armor", "battery"].map((s) => A.PARTS[s][b[s]].n).join("/") + "/" + (b.rules ? "rules" : pname(b.brain));
const sampler = (list, seed) => { const r = A.rng(seed); return () => list[Math.floor(r() * list.length)]; };
const rate = (o) => (o && o[1] ? o[0] / o[1] : NaN);
const add = (T, k, w) => { const o = T[k] || (T[k] = [0, 0]); o[0] += w; o[1]++; };
// a's win rate over n fights against b, swapping sides every fight
function vs(a, b, n, seed, opts) {
  let w = 0;
  for (let k = 0; k < n; k++) {
    const r = k % 2 ? A.simulate(b, a, seed + k, opts) : A.simulate(a, b, seed + k, opts);
    if (k % 2 ? r.winner === 1 : r.winner === 0) w++;
  }
  return w / n;
}
// a matchup table's row-vs-column win rate, counting both sides
function cell(T, a, b) {
  const x = T[a + "," + b], y = T[b + "," + a];
  const w = (x ? x[0] : 0) + (y ? y[1] - y[0] : 0), n = (x ? x[1] : 0) + (y ? y[1] : 0);
  return n ? w / n : NaN;
}

// Random fights between random builds: every part's and plan's win rate, how fights end, comebacks, playstyles,
// and the plan-vs-plan and tool-vs-tool tables.
function field({ n = 60000, seed = 1, opts = {}, list } = {}) {
  const pick = sampler(list || builds(), seed * 7 + 3);
  const part = {}, plan = {}, cells = {}, tools = {}, styles = {};
  const how = { ko: 0, pit: 0, judges: 0 };
  let turns = 0, hn = 0, hw = 0;
  for (let f = 0; f < n; f++) {
    const a = pick(), b = pick();
    const r = A.simulate(a, b, seed * 100003 + f, opts);
    how[r.how]++; turns += r.turns;
    if (r.half && r.half[0] !== r.half[1]) { hn++; if ((r.half[0] > r.half[1]) === (r.winner === 0)) hw++; }
    for (const [x, w] of [[a, r.winner === 0 ? 1 : 0], [b, r.winner === 1 ? 1 : 0]]) {
      for (const s of ["body", "sensor", "tool", "armor", "battery"]) add(part, s + x[s], w);
      add(plan, x.brain, w);
      const y = styles[x.brain] || (styles[x.brain] = { n: 0, turns: 0, wins: 0, ko: 0, pit: 0, judges: 0 });
      y.n++; y.turns += r.turns;
      if (w) { y.wins++; y[r.how]++; }
    }
    add(cells, a.brain + "," + b.brain, r.winner === 0 ? 1 : 0);
    add(tools, a.tool + "," + b.tool, r.winner === 0 ? 1 : 0);
  }
  return { n, part, plan, cells, tools, styles, how, turns: turns / n, comeback: hw / hn };
}

// How predictable matchups are: the favorite's chance over random matchups
function bands({ matchups = 400, per = 40, seed = 2, opts = {}, list } = {}) {
  const pick = sampler(list || builds(), seed * 13 + 5);
  const b = [0, 0, 0, 0, 0];
  let mid = 0;
  for (let m = 0; m < matchups; m++) {
    const x = pick(), y = pick();
    const w = vs(x, y, per, seed * 1000003 + m * per, opts), f = Math.max(w, 1 - w);
    if (f <= 0.65) mid++;
    b[f < 0.55 ? 0 : f < 0.65 ? 1 : f < 0.8 ? 2 : f < 0.95 ? 3 : 4]++;
  }
  return { matchups, mid: mid / matchups, lop: (b[3] + b[4]) / matchups, sure: b[4] / matchups, bands: b.map((x) => x / matchups) };
}

// "ALWAYS <one move>" against preset robots: no single rule may beat the presets (60% or less), on any drive or with any
// tool. Every legal part set plays each move, each against its own fresh opponents (per of them, both sides), and the
// same fights are counted by drive and by tool, because which builds a sample draws swings the answer a lot (Treads
// with a plow pushes far better than Treads with a hammer, and a spinner that aims every other turn hits very hard).
function oneRule({ per = 6, seed = 3, by = ["body", "tool"] } = {}) {
  const sets = partSets(), pick = sampler(builds(), seed * 31 + 7), cells = new Map();
  sets.forEach((ps, k) => {
    for (let a = 0; a < A.DO.length; a++) {
      const me = { ...ps, brain: 3, rules: [{ c: 0, v: 0, a }] };
      let w = 0;
      for (let j = 0; j < per; j++) w += vs(me, pick(), 2, seed * 7000001 + a * 100003 + k * 61 + j * 2) * 2;
      for (const slot of by) {
        const key = slot + ps[slot] + ":" + a, c = cells.get(key) || { slot, part: ps[slot], a, w: 0, g: 0 };
        c.w += w; c.g += per * 2; cells.set(key, c);
      }
    }
  });
  const rows = [...cells.values()].map((c) => ({ ...c, w: c.w / c.g, what: `${A.PARTS[c.slot][c.part].n} + ALWAYS ${A.DO[c.a]}` })).sort((x, y) => y.w - x.w);
  return { rows, worst: rows[0] };
}

// Each sensor's win rate in each arena of the day
function arenas({ n = 24000, seed = 4, list } = {}) {
  const out = {};
  for (const ar of A.ARENAS) {
    const f = field({ n, seed: seed * 11 + A.ARENAS.indexOf(ar), opts: { arena: ar.id }, list });
    out[ar.id] = A.PARTS.sensor.map((_, i) => rate(f.part["sensor" + i]));
  }
  return out;
}
const BLINDS = { dark: "Camera", foam: "Ultrasonic", black: "Infrared" };

// The style ring: the plan-vs-plan table's edges (a beats b by 55%+), and how far it is from a full ring
// (each style beating two and losing to two).
function ring(cells) {
  const P = PRESETS, beats = {};
  for (const a of P) beats[a] = P.filter((b) => b !== a && cell(cells, a, b) >= 0.55);
  const edges = P.reduce((t, a) => t + beats[a].length, 0);
  const full = P.every((a) => beats[a].length === 2 && P.filter((b) => beats[b].includes(a)).length === 2);
  return { beats, edges, full };
}

// The parts' claims (from the prototype's constraints.js and the tips students read). A tuner may never trade
// one away. Each is [what, how far off]; an empty list means every claim holds.
function claims(K = A.K, P = A.PARTS) {
  const v = [];
  const need = (ok, what, by) => { if (!ok) v.push([what, Math.abs(by) + 0.05]); };
  const D = { wheels: "Wheels", treads: "Treads", legs: "Legs", wedge: "Wedge", six: "Six-wheel", inv: "Invertible" };
  const bodies = Object.keys(D);
  need(K.batM - K.batS >= 4, "Standard battery holds 4+ Wh more than Small", (K.batM - K.batS - 4) / 4);
  need(K.batL - K.batM >= 4, "Big battery holds 4+ Wh more than Standard", (K.batL - K.batM - 4) / 4);
  need(K.spin1 + 0.1 <= K.spin2 && K.spin2 + 0.1 <= 1, "A spinner hits harder the faster it spins", Math.min(K.spin2 - K.spin1 - 0.1, 0.9 - K.spin2) * 10);
  need(K.steel - K.titanium >= 0.05, "Steel stops more than titanium", (K.steel - K.titanium - 0.05) * 10);
  need(K.titanium - K.plastic >= 0.05, "Titanium stops more than plastic", (K.titanium - K.plastic - 0.05) * 10);
  need(K.soak > 0, "Plastic soaks up big hits", 1);
  need(K.ramp <= 0.7, "Spinners glance off a wedge (30%+ less damage)", (K.ramp - 0.7) * 10);
  need(K.drumLow >= 1.1, "Drums hit low fronts harder", (1.1 - K.drumLow) * 10);
  need(K.crit <= 0.1 && K.critX <= 2, "Crits stay rare and at most double", Math.max(K.crit - 0.1, 0) * 10 + Math.max(K.critX - 2, 0));
  need(K.sideBase <= 70, "A sidestep is never a sure thing", (K.sideBase - 70) / 10);
  need(K.counter <= 25, "A counterattack is a bonus, not a finisher", (K.counter - 25) / 10);
  need(K.shield >= 0.3 && K.shield <= 0.6, "A shield blocks 40-70% of a hit", Math.max(0.3 - K.shield, K.shield - 0.6, 0) * 10);
  need(K.edgeSave <= 0.3, "An edge save is rare", (K.edgeSave - 0.3) * 10);
  need(K.dmgVar <= 0.4, "Hits vary by at most ±20%", (K.dmgVar - 0.4) * 10);
  need(K.pierce >= 0.4 && K.pierce <= 0.65, "The drill goes through part of any armor (40-65%), and almost all of titanium", Math.max(0.4 - K.pierce, K.pierce - 0.65, 0) * 10);
  need(K.lidarTrack >= 0.3, "Lidar tracks dodgers", (0.3 - K.lidarTrack) * 10);
  need(K.again <= 0.7, "Guard break: the same stance twice in a row works 70% as well at most", (K.again - 0.7) * 10);
  for (const b of bodies) if (b !== "treads") need(K.treadsPush > K[b + "Push"], `Treads push harder than ${D[b]}`, (K[b + "Push"] - K.treadsPush) / 2);
  for (const b of bodies) if (b !== "wheels") need(K.wheelsSpd > K[b + "Spd"], `Wheels are faster than ${D[b]}`, (K[b + "Spd"] - K.wheelsSpd) / 2 + 0.05);
  for (const b of bodies) if (b !== "wheels") need(K.wheelsPush < K[b + "Push"], `Wheels push the weakest (weaker than ${D[b]})`, (K.wheelsPush - K[b + "Push"]) / 2 + 0.05);
  need(K.wheelsSpd >= 5, "Wheels close in two spots at once (speed 5+)", (5 - K.wheelsSpd) / 2);
  for (const b of bodies) if (b !== "legs") need(K.legsDodge > K[b + "Dodge"], `Legs dodge better than ${D[b]}`, (K[b + "Dodge"] - K.legsDodge) / 2);
  for (const b of bodies) if (b !== "treads") need(K.treadsDef >= K[b + "Def"] + 0.01, `Treads are tougher than ${D[b]}`, (K[b + "Def"] + 0.01 - K.treadsDef) * 10);
  for (const b of bodies) if (b !== "treads") need(K.treadsSpd + 1 <= K[b + "Spd"], `Treads are the slowest (slower than ${D[b]})`, (K.treadsSpd + 1 - K[b + "Spd"]) / 2);
  need(K.invSpd < K.wheelsSpd && K.invSpd < K.legsSpd && K.invSpd < K.sixSpd, "The Invertible is slow (slower than Wheels, Legs and Six-wheel)", Math.max(K.invSpd - Math.min(K.wheelsSpd, K.legsSpd, K.sixSpd), 0) / 2 + 0.05);
  need(K.invPush < K.treadsPush && K.invPush < K.wedgePush && K.invPush < K.sixPush, "The Invertible is a weak pusher", Math.max(K.invPush - Math.min(K.treadsPush, K.wedgePush, K.sixPush), 0) / 2 + 0.05);
  need(K.brace >= 1.1 && K.brace <= 1.6, "Bracing a tool adds 10-60% to the next hit", Math.max(1.1 - K.brace, K.brace - 1.6, 0) * 5);
  need(K.windup > 2, "A raised hammer hits more than twice as hard", (2 - K.windup) * 2);
  need(K.windup >= K.brace + 0.5, "A raised hammer hits much harder than a braced tool", (K.brace + 0.5 - K.windup) * 2);
  need(K.pushAgain >= 1, "A second push in a row is harder", (1 - K.pushAgain) / 2);
  need(K.camAim >= Math.max(K.usAim, K.touchAim, K.irAim, K.lidarAim), "The camera aims best (when it can see)", (Math.max(K.usAim, K.touchAim, K.irAim, K.lidarAim) - K.camAim) / 2);
  need(K.touchDef > 0 && K.touchDef <= 0.12, "The touch bumper adds a little armor", Math.max(-K.touchDef, K.touchDef - 0.12, 0) * 10);
  need(K.usDodge > 0, "Ultrasonic dodges better", 1);
  const acc = { grip: K.gripAcc, ham: K.hamAcc, spin: K.spinAcc, flip: K.flipAcc, drill: K.drillAcc, drum: K.drumAcc, plow: K.plowAcc };
  for (const t in acc) if (t !== "grip") need(K.gripAcc > acc[t], `The gripper rarely misses (more accurate than the ${t})`, (acc[t] - K.gripAcc) / 5 + 0.05);
  for (const t in acc) if (t !== "ham") need(K.hamAcc < acc[t], `The hammer misses the most (less accurate than the ${t})`, (K.hamAcc - acc[t]) / 5 + 0.05);
  for (const t in acc) if (t !== "grip" && t !== "plow") need(K.plowAcc > acc[t], `The plow is accurate (more than the ${t})`, (acc[t] - K.plowAcc) / 5 + 0.05);
  need(K.plowPush >= 2, "The plow pushes much harder", (2 - K.plowPush) / 2);
  need(K.braceWh <= 2 && K.braceWh >= 0.5, "Bracing costs at most a charge-up's 2 Wh", Math.max(K.braceWh - 2, 0.5 - K.braceWh, 0) * 2);
  need(K.powerWh > 1 && K.powerWh <= 3, "A power attack costs more than an attack, and at most 3 Wh", Math.max(1.01 - K.powerWh, K.powerWh - 3, 0) * 2);
  need(K.pushWh >= 1 && K.pushWh <= 3, "A push costs 1-3 Wh", Math.max(1 - K.pushWh, K.pushWh - 3, 0) * 2);
  // data the tips state
  const by = (s, n) => P[s].find((p) => p.n === n);
  need(by("body", "Treads").heavy, "Grippers can't grab treads", 1);
  need(P.body.every((b) => b.wt >= by("body", "Wheels").wt), "Wheels are the lightest drive", 1);
  need(P.body.every((b) => b.front <= by("body", "Legs").front), "Legs have the tallest front", 1);
  need(P.body.every((b) => b.front >= by("body", "Wedge").front) && P.body.filter((b) => b.front === 0).length === 1, "The wedge has the lowest front", 1);
  need(P.sensor.every((s) => s.wt <= by("sensor", "Lidar").wt), "Lidar is the heaviest sensor", 1);
  need(P.armor.every((a) => a.wt <= by("armor", "Steel").wt), "Steel is the heaviest armor", 1);
  need(P.battery.every((b) => b.wt <= by("battery", "Big").wt), "The Big battery is the heaviest", 1);
  need(by("tool", "Flipper").gas === 3, "The flipper has three shots of air", 1);
  need(by("body", "Invertible").invert, "The Invertible drives upside down", 1);
  need(by("body", "Six-wheel").grip, "Six wheels grip the floor: never shoved two spots at once", 1);
  return v;
}

module.exports = { A, PRESETS, pname, partSets, builds, label, sampler, rate, add, vs, cell, field, bands, oneRule, arenas, BLINDS, ring, claims };
