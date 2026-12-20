// The New rules' balance report (docs/bot-arena-battle-plan.md section 12). Run: npm run balance2 [fights] [--pitstop] [--kg 50|100] [--k tuned.json]
// Targets: parts 45-55%, plans 47-53% at every rule cap, style matchups 35-65%, KO/pit/judges in range,
// comebacks 65-80%, near-certain matchups 8% or less, lopsided 25% or less, no one rule over 60%, a blinded sensor about 30%.
const M = require("./arena2-meta.js");
const { A } = M;
const argv = process.argv.slice(2);
const N = +argv.find((a) => /^\d+$/.test(a)) || 60000;
if (argv.includes("--k")) A.setK(JSON.parse(require("fs").readFileSync(argv[argv.indexOf("--k") + 1], "utf8")));
const kg = argv.includes("--kg") ? +argv[argv.indexOf("--kg") + 1] : A.MAXW;
const list = M.builds(kg);
const P = (x) => (100 * x).toFixed(1) + "%";
const flag = (x, lo, hi) => (x < lo || x > hi ? " ✗" : "");
console.log(`${list.length} legal builds at ${kg} kg (${list.length / M.PRESETS.length} part sets × ${M.PRESETS.length} plans)`);

const broken = M.claims();
console.log(broken.length ? `CLAIMS BROKEN:\n${broken.map((c) => "  ✗ " + c[0]).join("\n")}` : "Every part claim holds.");

const f = M.field({ n: N, seed: 1, list });
console.log(`\nParts (target 45-55%) over ${N} random fights:`);
for (const s of ["body", "sensor", "tool", "armor", "battery"]) console.log("  " + s.padEnd(8) + A.PARTS[s].map((p, i) => { const r = M.rate(f.part[s + i]); return `${p.n} ${P(r)}${flag(r, 0.45, 0.55)}`; }).join(" | "));
for (const cap of [2, 3, 5]) {
  const g = cap === 5 ? f : M.field({ n: Math.round(N / 2), seed: 10 + cap, opts: { cap }, list });
  console.log(`  plans at a ${cap}-rule cap (target 47-53%): ` + M.PRESETS.map((i) => { const r = M.rate(g.plan[i]); return `${M.pname(i)} ${P(r)}${flag(r, 0.47, 0.53)}`; }).join(" | "));
}
const how = (k) => f.how[k] / f.n;
console.log(`\nEndings: KO ${P(how("ko"))}, pit ${P(how("pit"))}${flag(how("pit"), 0.12, 0.25)}, judges ${P(how("judges"))}${flag(how("judges"), 0.1, 0.3)}. ${f.turns.toFixed(1)} turns a fight. The robot ahead at half time wins ${P(f.comeback)}${flag(f.comeback, 0.65, 0.8)}.`);
console.log("Playstyles:");
for (const i of M.PRESETS) { const y = f.styles[i]; console.log(`  ${M.pname(i).padEnd(8)} ${(y.turns / y.n).toFixed(1)} turns | wins by KO ${P(y.ko / y.wins)}, pit ${P(y.pit / y.wins)}, judges ${P(y.judges / y.wins)}`); }
console.log("\nPlan vs plan (row's win %, target 35-65; a ring edge is 55+):");
console.log("          " + M.PRESETS.map((i) => M.pname(i).padStart(9)).join(""));
for (const a of M.PRESETS) console.log("  " + M.pname(a).padEnd(8) + M.PRESETS.map((b) => (a === b ? "—" : (100 * M.cell(f.cells, a, b)).toFixed(0)).padStart(9)).join(""));
const ring = M.ring(f.cells);
console.log(`  Ring: ${ring.edges} of 10 edges at 55%+${ring.full ? ", a full ring" : ""}. ` + M.PRESETS.map((a) => `${M.pname(a)} beats ${ring.beats[a].map(M.pname).join(", ") || "none"}`).join("; "));
console.log("\nTool vs tool (row's win %):");
console.log("          " + A.PARTS.tool.map((t) => t.n.slice(0, 7).padStart(8)).join(""));
A.PARTS.tool.forEach((t, i) => console.log("  " + t.n.padEnd(8) + A.PARTS.tool.map((_, j) => (100 * M.cell(f.tools, i, j)).toFixed(0).padStart(8)).join("")));

const b = M.bands({ seed: 2, list });
console.log(`\nFavorite's chance over ${b.matchups} matchups: ` + ["50-55", "55-65", "65-80", "80-95", "95+"].map((k, i) => `${k}% ${P(b.bands[i])}`).join(" | ") + ` (lopsided 80+: ${P(b.lop)}${flag(b.lop, 0, 0.25)}, near-certain 95+: ${P(b.sure)}${flag(b.sure, 0, 0.08)})`);

const o = M.oneRule({ seed: 3 });
console.log(`\nOne rule against the presets, on any drive or with any tool (target 60% or less): worst ${o.worst.what} ${P(o.worst.w)}${flag(o.worst.w, 0, 0.6)}; then ${o.rows.slice(1, 5).map((r) => `${r.what} ${P(r.w)}`).join(", ")}`);

const ar = M.arenas({ seed: 4, list });
console.log("\nSensors in each arena (the blinded one should win about 30%):");
for (const x of A.ARENAS) console.log(`  ${x.n.padEnd(13)} ` + A.PARTS.sensor.map((s, i) => `${s.n} ${P(ar[x.id][i])}${M.BLINDS[x.id] === s.n ? flag(ar[x.id][i], 0.25, 0.38) : ""}`).join(" | "));

// Charge up against aim first, per tool: is charging ever worth it for tools without a spin or a wind-up?
console.log("\nCharge up vs aim first, per tool (ALWAYS charge up vs ALWAYS aim first, each against the preset field):");
const sets = M.partSets(kg), opp = Array.from({ length: 40 }, M.sampler(list, 99));
A.PARTS.tool.forEach((t, ti) => {
  const mine = sets.filter((s) => s.tool === ti).slice(0, 400).filter((_, k) => k % 20 === 0);
  const score = (a) => { let w = 0, g = 0; mine.forEach((s, k) => opp.forEach((op, j) => { w += M.vs({ ...s, brain: 3, rules: [{ c: 0, v: 0, a }] }, op, 2, 880000 + ti * 50000 + k * 200 + j * 2); g++; })); return w / g; };
  console.log(`  ${t.n.padEnd(8)} charge up ${P(score(6))} | aim first ${P(score(2))}`);
});

if (argv.includes("--pitstop")) {
  // The pit stop: a strong build meets its worst counter; can ONE change (a part swap or another plan) bring it to 40%+?
  // Changes are picked on one set of seeds and measured on another. Rule edits would only add options.
  const rr = A.rng(8080), pick = () => list[Math.floor(rr() * list.length)];
  const pool = Array.from({ length: 200 }, pick), fieldB = Array.from({ length: 40 }, pick);
  const strong = Array.from({ length: 160 }, pick).map((x) => ({ x, w: fieldB.reduce((t, op, i) => t + M.vs(x, op, 4, 10 + i * 7), 0) / fieldB.length })).sort((p, q) => q.w - p.w).slice(0, 10).map((y) => y.x);
  const res = [];
  console.log("\nPit stop (one part swap or a different plan):");
  for (const s of strong) {
    let ctr = null, cw = -1;
    for (const op of pool) { const w = M.vs(op, s, 24, 100); if (w > cw) { cw = w; ctr = op; } }
    const before = 1 - M.vs(ctr, s, 300, 500000);
    const opts = [];
    for (const slot of A.SLOTS) for (let i = 0; i < A.PARTS[slot].length; i++) if (i !== s[slot] && !(slot === "brain" && A.PARTS.brain[i].custom)) { const c = { ...s, [slot]: i }; if (A.legal(c, kg)) opts.push({ c, what: `${A.PARTS[slot][s[slot]].n} → ${A.PARTS[slot][i].n}` }); }
    let best = null, bw = -1;
    for (const op of opts) { const w = M.vs(op.c, ctr, 40, 20000); if (w > bw) { bw = w; best = op; } }
    const after = M.vs(best.c, ctr, 300, 800000);
    res.push({ before, after });
    console.log(`  ${M.label(s)} vs ${M.label(ctr)}: ${P(before)} → ${P(after)} (${best.what})`);
  }
  const avg = (k) => res.reduce((t, x) => t + x[k], 0) / res.length;
  console.log(`  On average ${P(avg("before"))} → ${P(avg("after"))}; ${res.filter((x) => x.after >= 0.4).length} of ${res.length} reach 40%+.`);
}
