// New rules balance (docs/bot-arena-battle-plan.md section 12), on seeds the tuner never uses. For the full report
// while tuning: npm run balance2. After changing any number in Arena2.K, run this and balance2.
const assert = require("assert");
const M = require("./arena2-meta.js");
const { A } = M;
const P = (x) => (100 * x).toFixed(1) + "%";
const list = M.builds();

// 1. the parts' claims (and the tips that state them)
const broken = M.claims();
assert(!broken.length, "part claims broken: " + broken.map((c) => c[0]).join("; "));

// 2. parts and plans
const f = M.field({ n: 40000, seed: 424242, list });
for (const s of ["body", "sensor", "tool", "armor", "battery"]) A.PARTS[s].forEach((p, i) => {
  const x = M.rate(f.part[s + i]);
  assert(x >= 0.45 && x <= 0.55, `${p.n} wins ${P(x)}; every part should stay between 45% and 55% (npm run balance2)`);
});
for (const cap of [2, 3, 5]) {
  const g = cap === 5 ? f : M.field({ n: 24000, seed: 525252 + cap, opts: { cap }, list });
  for (const i of M.PRESETS) { const x = M.rate(g.plan[i]); assert(x >= 0.47 && x <= 0.53, `the ${M.pname(i)} wins ${P(x)} with a ${cap}-rule cap; plans should stay between 47% and 53%`); }
}
// 3. style matchups stay soft counters
for (const a of M.PRESETS) for (const b of M.PRESETS) if (a < b) {
  const x = M.cell(f.cells, a, b);
  assert(x >= 0.35 && x <= 0.65, `the ${M.pname(a)} beats the ${M.pname(b)} ${P(x)}; every style matchup should stay within 35-65%`);
}
// 4. how fights end
const how = (k) => f.how[k] / f.n;
assert(how("pit") >= 0.1 && how("pit") <= 0.25, `pit wins ${P(how("pit"))}; keep them 10-25%`);
assert(how("judges") >= 0.08 && how("judges") <= 0.3, `judges' wins ${P(how("judges"))}; keep them 8-30%`);
assert(f.comeback >= 0.65 && f.comeback <= 0.8, `the robot ahead at half time wins ${P(f.comeback)}; keep it 65-80% so comebacks happen`);
// 5. luck: how predictable a matchup is
const b = M.bands({ matchups: 200, per: 30, seed: 626262, list });
assert(b.sure <= 0.1, `${P(b.sure)} of matchups are near-certain (95%+); keep it near today's 8%`);
assert(b.lop <= 0.3, `${P(b.lop)} of matchups are lopsided (80%+); keep it near today's 28%`);
// 6. no single rule beats the presets, on any drive or with any tool. (Per tool was added Dec 20: "IF always → aim first"
// on a spinner beat them 74% until a full-speed spinner stopped counting as ready to strike and aimed shots were capped.)
const one = M.oneRule({ seed: 727272 });
assert(one.worst.w <= 0.6, `${one.worst.what} beats the presets ${P(one.worst.w)}; no one-rule plan should pass 60% on any drive or with any tool`);
// 7. each arena hurts its own sensor, and only that one
for (const [id, name] of Object.entries(M.BLINDS)) {
  const g = M.field({ n: 16000, seed: 828282 + id.length, opts: { arena: id }, list });
  A.PARTS.sensor.forEach((s, i) => {
    const x = M.rate(g.part["sensor" + i]);
    if (s.n === name) assert(x >= 0.22 && x <= 0.4, `in ${id}, the ${name} wins ${P(x)}; a blinded sensor should win about 30%`);
    else assert(x >= 0.45 && x <= 0.62, `in ${id}, the ${s.n} wins ${P(x)}; only the blinded sensor should suffer`);
  });
}
// 8. the pit stop: a strong build's worst counter can usually be answered with one change (a part swap or another plan).
// About 1 strong build in 20 meets a counter whose best answer stays just under 40% (a gripper on Treads against a
// flipper on Treads, which it can neither grab nor stop flipping it), so this checks the share, not every robot.
const rr = A.rng(929292), pick = () => list[Math.floor(rr() * list.length)];
const pool = Array.from({ length: 150 }, pick), opp = Array.from({ length: 30 }, pick);
const strong = Array.from({ length: 200 }, pick).map((x) => ({ x, w: opp.reduce((t, o, i) => t + M.vs(x, o, 4, 31000 + i * 7), 0) / opp.length })).sort((p, q) => q.w - p.w).slice(0, 20).map((y) => y.x);
const pit = strong.map((s) => {
  let ctr = null, cw = -1;
  for (const o of pool) { const w = M.vs(o, s, 20, 41000); if (w > cw) { cw = w; ctr = o; } }
  let best = null, bw = -1;
  for (const slot of A.SLOTS) for (let i = 0; i < A.PARTS[slot].length; i++) {
    if (i === s[slot] || (slot === "brain" && A.PARTS.brain[i].custom)) continue;
    const c = { ...s, [slot]: i };
    if (!A.legal(c)) continue;
    const w = M.vs(c, ctr, 40, 51000);
    if (w > bw) { bw = w; best = c; }
  }
  return { before: 1 - M.vs(ctr, s, 200, 71000), after: M.vs(best, ctr, 200, 61000) };
});
const answered = pit.filter((x) => x.after >= 0.4).length, after = pit.reduce((t, x) => t + x.after, 0) / pit.length;
assert(answered >= 18, `only ${answered} of 20 strong robots can answer their worst counter with one change (40%+); the pit stop needs an answer nearly always`);
assert(after >= 0.6, `one change brings strong robots back to ${P(after)} on average against their worst counter; keep it 60%+`);
// 9. the six-wheel's grip actually happens
let grips = 0;
for (let k = 0; k < 4000 && !grips; k++) { const x = A.simulate({ ...list[(k * 37) % list.length], brain: 5 }, { body: 4, sensor: 0, brain: 0, tool: 0, armor: 0, battery: 1 }, 90000 + k); grips += x.events.some((e) => e.grip); }
assert(grips, "the six-wheel's grip (never shoved two spots) should show up in fights");

console.log(`New rules balance passed (parts ${P(Math.min(...A.SLOTS.filter((s) => s !== "brain").flatMap((s) => A.PARTS[s].map((_, i) => M.rate(f.part[s + i])))))}+, pit ${P(how("pit"))}, judges ${P(how("judges"))}, one rule ${P(one.worst.w)}, near-certain ${P(b.sure)}, pit stop ${answered} of 20 to ${P(after)})`);
