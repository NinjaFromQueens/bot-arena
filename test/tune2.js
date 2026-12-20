// Tunes the New rules' numbers (Arena2.K) toward the balance targets. It never edits files: it prints the best K as
// JSON on stdout (progress on stderr). Run: node test/tune2.js [passes] [--from k.json] [--knobs a,b,c]
// One number at a time: each pass draws FRESH fights, matchups and one-rule tests, then tries a few values of each knob,
// all scored on the same fights, so a comparison measures the change and not the luck of the draw. (Comparing two
// noisy samples, as a first version did, kept do-nothing changes half the time and drifted.) A value that breaks
// a part claim is never kept. Check the result on fresh fights with: node test/balance2.js --k <file>
// Each knob's values (and a few knobs at a time) are scored in parallel on worker threads; when more than one knob in a
// group improves, the changes together are scored again and kept only if they beat the best single change.
const fs = require("fs");
const os = require("os");
const { Worker, isMainThread, parentPort } = require("worker_threads");
const M = require("./arena2-meta.js");
const { A } = M;
const argv = process.argv.slice(2);
const PASSES = +argv.find((a) => /^\d+$/.test(a)) || 4;
if (argv.includes("--from")) A.setK(JSON.parse(fs.readFileSync(argv[argv.indexOf("--from") + 1], "utf8")));
const DEFAULT = ["aimFirst", "spin1", "spin2", "hitMax", "spinAcc", "drumAcc", "scale", "steel", "titanium", "plastic", "shield", "counter", "power", "powerAcc", "blind", "pushNeed", "edgeSave",
  "sideBase", "again", "pushAgain", "legsDef", "legsDodge", "wheelsDef", "sixDef", "invDef", "gripDmg", "plowDmg", "flipDmg", "drillDmg",
  "drumDmg", "hamDmg", "spinDmg", "pierce", "batS", "batM", "base", "dodgeK", "dmgVar", "crit", "pushTwo", "powerWh", "pushWh"];
const knobs = argv.includes("--knobs") ? argv[argv.indexOf("--knobs") + 1].split(",") : DEFAULT;
const WHOLE = new Set(["batS", "batM", "batL"]); // watt-hours students read: whole numbers
const HALF = new Set(["powerWh", "pushWh"]); // move costs: half watt-hours
const list = M.builds();
const T = (x, lo, hi, w) => (x < lo ? (lo - x) ** 2 * w : x > hi ? (x - hi) ** 2 * w : 0);

function evaluate(seed, big) {
  if (M.claims().length) return { f: Infinity };
  const s = big ? 2 : 1;
  let f = 0;
  const parts = [], plans = [];
  const g5 = M.field({ n: 16000 * s, seed, list });
  for (const sl of ["body", "sensor", "tool", "armor", "battery"]) A.PARTS[sl].forEach((_, i) => { const x = M.rate(g5.part[sl + i]); parts.push(x); f += T(x, 0.47, 0.53, 150); });
  for (const [cap, n] of [[5, 0], [3, 10000 * s], [2, 8000 * s]]) {
    const g = n ? M.field({ n, seed: seed + cap, opts: { cap }, list }) : g5;
    for (const i of M.PRESETS) { const x = M.rate(g.plan[i]); plans.push(x); f += T(x, 0.485, 0.515, 250); }
  }
  let worstCell = 0;
  for (const a of M.PRESETS) for (const b of M.PRESETS) if (a < b) { const off = Math.abs(M.cell(g5.cells, a, b) - 0.5); worstCell = Math.max(worstCell, off); f += Math.max(0, off - 0.14) ** 2 * 150; }
  const how = (k) => g5.how[k] / g5.n;
  f += T(how("judges"), 0.11, 0.28, 300) + T(how("pit"), 0.13, 0.25, 500) + T(g5.comeback, 0.66, 0.79, 100);
  const b = M.bands({ matchups: 160 * s, per: 24, seed: seed + 7, list });
  f += T(b.lop, 0, 0.25, 150) + T(b.sure, 0, 0.07, 150);
  const one = M.oneRule({ per: s, seed: seed + 9 }); // on every drive and with every tool
  for (const row of one.rows) f += Math.max(0, row.w - 0.55) ** 2 * 120; // every one-rule plan over the line counts, not just the worst
  let blind = 0;
  for (const id of Object.keys(M.BLINDS)) {
    const g = M.field({ n: 5000 * s, seed: seed + 20 + id.length, opts: { arena: id }, list });
    const si = A.PARTS.sensor.findIndex((x) => x.n === M.BLINDS[id]);
    A.PARTS.sensor.forEach((_, i) => { const x = M.rate(g.part["sensor" + i]); if (i === si) { blind += x / 3; f += T(x, 0.27, 0.35, 300); } else f += T(x, 0, 0.6, 50); });
  }
  return { f, parts: [Math.min(...parts), Math.max(...parts)], plans: [Math.min(...plans), Math.max(...plans)], cell: 0.5 + worstCell, pit: how("pit"), judges: how("judges"), half: g5.comeback, lop: b.lop, sure: b.sure, one: one.worst, blind };
}
const pc = (x) => (100 * x).toFixed(0);
const line = (e) => (e.f === Infinity ? "claims broken" : `f=${e.f.toFixed(3)} parts ${pc(e.parts[0])}-${pc(e.parts[1])} plans ${pc(e.plans[0])}-${pc(e.plans[1])} cell ${pc(e.cell)} pit ${pc(e.pit)} judges ${pc(e.judges)} half ${pc(e.half)} lop ${pc(e.lop)} sure ${pc(e.sure)} one ${pc(e.one.w)} (${e.one.what}) blind ${pc(e.blind)}`);
function tries(k, v) {
  if (HALF.has(k)) return [v - 0.5, v + 0.5].filter((x) => x >= 1 && x <= 3);
  if (WHOLE.has(k)) return [v - 2, v - 1, v + 1, v + 2].filter((x) => x >= 1);
  const steps = [0.8, 0.9, 1.1, 1.25];
  if (Math.abs(v) < 1) return steps.map((m) => Math.round(Math.max(0, Math.min(0.95, v * m + (v === 0 ? (m - 1) * 0.1 : 0))) * 1000) / 1000);
  return steps.map((m) => Math.round(v * m * 10) / 10);
}

if (!isMainThread) {
  parentPort.on("message", ({ id, K, seed, big }) => { A.setK(K); parentPort.postMessage({ id, e: evaluate(seed, big) }); });
} else main();

async function main() {
  const pool = Array.from({ length: Math.max(1, Math.min(12, os.cpus().length - 1)) }, () => new Worker(__filename, { argv: [] }));
  const free = [...pool], waiting = [], done = new Map();
  let next = 0;
  pool.forEach((w) => w.on("message", ({ id, e }) => { done.get(id)(e); done.delete(id); free.push(w); if (waiting.length) waiting.shift()(); }));
  const score = async (K, seed, big = false) => {
    if (!free.length) await new Promise((r) => waiting.push(r));
    const w = free.pop(), id = next++;
    return new Promise((r) => { done.set(id, r); w.postMessage({ id, K, seed, big }); });
  };
  const GROUP = Math.max(1, Math.floor(pool.length / 4));
  let bestK = { ...A.K };
  const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + "s";
  console.error(`${pool.length} workers. start (fresh fights) ${line(await score(bestK, 999331, true))}`);
  for (let pass = 0; pass < PASSES; pass++) {
    const seed = 20000 + pass * 7919;
    let cur = await score(bestK, seed);
    console.error(`pass ${pass + 1}: ${line(cur)}`);
    for (let g = 0; g < knobs.length; g += GROUP) {
      const group = knobs.slice(g, g + GROUP);
      const jobs = group.flatMap((k) => tries(k, bestK[k]).filter((v) => v !== bestK[k]).map((v) => ({ k, v })));
      const got = await Promise.all(jobs.map((j) => score({ ...bestK, [j.k]: j.v }, seed)));
      const wins = group.map((k) => { let b = null; jobs.forEach((j, i) => { if (j.k === k && got[i].f < cur.f * 0.98 - 0.01 && (!b || got[i].f < b.e.f)) b = { k, v: j.v, e: got[i] }; }); return b; }).filter(Boolean);
      if (!wins.length) continue;
      wins.sort((x, y) => x.e.f - y.e.f);
      let keep = [wins[0]], e = wins[0].e;
      if (wins.length > 1) {
        const all = { ...bestK }; wins.forEach((w) => (all[w.k] = w.v));
        const both = await score(all, seed);
        if (both.f < e.f) { keep = wins; e = both; }
      }
      keep.forEach((w) => { console.error(`  ${w.k}: ${bestK[w.k]} -> ${w.v}`); bestK[w.k] = w.v; });
      cur = e;
      console.error(`    ${line(cur)} (${secs()})`);
    }
  }
  console.error(`done in ${secs()}. On fresh fights: ${line(await score(bestK, 999331, true))}`);
  console.log(JSON.stringify(bestK));
  pool.forEach((w) => w.terminate());
}
