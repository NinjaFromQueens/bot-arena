// The Archive run (ARC-1) and the Sentinel (SEN-2): what the benches, runs, the eye and the explain cards say has to be
// what sensors.js does.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const A = require("../public/js/archive.js");
const Missions = require("../public/js/missions.js");
Missions.register("archive", A.MISSION);
const pub = path.join(__dirname, "../public/data");
const glossary = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(pub, "glossary.json"), "utf8")).map((g) => [g.id, g]));
const TIERS = ["cadet", "recruit", "operative"];
const S = (key) => A.KIT.findIndex((k) => k.key === key);

assert.deepStrictEqual(A.check(), [], "the benches and areas are complete");
assert.deepStrictEqual(A.KIT.map((k) => k.key), ["camera", "ultrasonic", "touch", "lidar"], "Volt's kit is the repair bench's four Sense parts, in order");
const Repair = require("../public/js/repair.js");
for (const k of A.KIT) assert(Repair.PARTS.some((p) => p.id === k.key && p.kind === "sense" && p.pic === k.pic), `${k.key} is a Sense part on the repair bench, with the same picture`);

// the runs: which sensor gets through each area, and where the others stop
const run = (area, key) => A.run(area, { sensor: S(key) });
const stop = (area, key) => { const r = run(area, key); return r.through ? "through" : `${r.stopAt}:${r.steps[r.stopAt].read.reason}`; };
assert.strictEqual(stop("dark", "camera"), "0:dark", "the dark stacks: the camera sees nothing in the dark");
assert.strictEqual(stop("dark", "touch"), "0:touch", "the dark stacks: the whisker only finds a shelf by bumping it");
assert.strictEqual(stop("dark", "ultrasonic"), "through", "the dark stacks: ultrasonic gets through (sound needs no light)");
assert.strictEqual(stop("dark", "lidar"), "through", "the dark stacks: lidar would get through too");
assert.strictEqual(stop("soft", "ultrasonic"), "1:absorb", "the reading room: ultrasonic is stopped by the velvet curtain");
assert.strictEqual(stop("soft", "lidar"), "through", "the reading room: lidar gets through and measures the atrium");
assert.strictEqual(stop("soft", "camera"), "0:dark");
assert.strictEqual(stop("soft", "touch"), "0:touch");
assert.strictEqual(stop("glass", "ultrasonic"), "through", "the security wing: ultrasonic gets through (sound bounces off glass)");
assert.strictEqual(stop("glass", "lidar"), "1:pass", "the security wing: lidar misses the first glass case");
assert.strictEqual(stop("glass", "camera"), "0:dark");
assert.strictEqual(stop("glass", "touch"), "0:touch");
// the reading room fools ultrasonic three ways, exactly lesson 3's list; lidar reads all three
const room = Object.fromEntries(A.AREAS.soft.checks.map((c) => [c.thing, c]));
for (const [thing, reason] of [["curtain", "absorb"], ["leaning", "tilt"], ["farwall", "far"]]) {
  assert.strictEqual(A.reading("ultrasonic", thing, room[thing].dist, false).reason, reason, `ultrasonic and the ${thing}: ${reason}`);
  assert(A.reading("lidar", thing, room[thing].dist, false).ok, `lidar reads the ${thing}`);
}
assert.strictEqual(room.farwall.need, "measure", "the atrium's far wall is measured for Glitch's map");
assert(room.farwall.dist > 4 && room.farwall.dist <= 12, "the atrium is past ultrasonic's 4 m and inside lidar's 12 m");

// the benches
const bench = (set, key, extra = {}) => A.bench(set, { sensor: S(key), target: 0, light: 0, ...extra }).found;
assert(!bench("bench-dark", "camera") && bench("bench-dark", "camera", { light: 1 }), "the dark bench: the camera works with the flashlight on, not off");
assert(bench("bench-dark", "ultrasonic") && bench("bench-dark", "ultrasonic", { light: 1 }), "the dark bench: ultrasonic works either way");
assert(!bench("bench-dark", "touch") && !bench("bench-dark", "touch", { light: 1 }), "the dark bench: the whisker can't feel a shelf 1.5 m away");
assert.deepStrictEqual(A.BENCHES["bench-soft"].targets.map((t, i) => bench("bench-soft", "ultrasonic", { target: i })), [true, false, false, false], "the ultrasonic bench: it hears the shelf and misses the curtain, the leaning shelf and the far wall");
assert.deepStrictEqual(A.BENCHES["bench-soft"].targets.map((t, i) => bench("bench-soft", "lidar", { target: i })), [true, true, true, true], "the ultrasonic bench: lidar reads all four");
assert.deepStrictEqual(A.BENCHES["bench-glass"].targets.map((t, i) => bench("bench-glass", "lidar", { target: i })), [true, false, true], "the lidar bench: it misses only the glass, and reaches the far wall");
assert.deepStrictEqual(A.BENCHES["bench-glass"].targets.map((t, i) => bench("bench-glass", "ultrasonic", { target: i })), [true, true, false], "the lidar bench: ultrasonic hears the glass but not the far wall");

// the Sentinel (docs/sentinel-plan.md): exactly one way through each phase, from lessons 2–5's rules
const pairRun = (area, a, b) => A.run(area, { sensor: S(a), sensor2: b ? S(b) : A.NONE });
assert.deepStrictEqual(A.KIT.map((k) => stop("atrium", k.key)), ["0:dark", "1:far", "0:touch", "through"], "phase 1: in the dark only lidar finds the door 9 m away (the camera needs light, ultrasonic reaches 4 m, the whisker bumps)");
assert.strictEqual(A.AREAS.atrium.checks[1].dist, 9, "phase 1: the door is 9 m across the atrium");
for (const k of A.KIT) assert(!pairRun("hall", k.key).through, `phase 2: ${k.key} alone doesn't get through the hall`);
const throughPairs = [];
for (const a of A.KIT) for (const b of A.KIT) if (a !== b && pairRun("hall", a.key, b.key).through) throughPairs.push([a.key, b.key].sort().join("+"));
assert.deepStrictEqual([...new Set(throughPairs)], ["lidar+ultrasonic"], "phase 2: only ultrasonic and lidar together get through (sensor fusion: Volt's ears and puck)");
assert.strictEqual(stop("hall", "lidar"), "0:pass", "phase 2: lidar alone misses the first glass case");
assert.strictEqual(stop("hall", "ultrasonic"), "1:absorb", "phase 2: ultrasonic alone misses the first curtain");
assert.deepStrictEqual(A.COVERS.map((c, i) => { const e = A.eye("lever", { cover: i }); return e.pulls ? "pulls" : e.seen ? "seen" : "unreached"; }), ["seen", "seen", "pulls", "unreached"], "phase 3: in the open and behind glass the eye sees Volt, under the black tarp it doesn't, from the far wall Volt can't reach the lever");
assert(A.eye("lever", { cover: 0 }).dist < 0.8 && A.eye("lever", { cover: 3 }).dist > 0.8, "phase 3: the lever is inside the eye's 0.8 m range; the far wall is outside it");
// the benches: the pair finds both only as ultrasonic and lidar; the eye is fooled only by black, and only inside its range does that matter
assert.deepStrictEqual(A.pairBench("bench-pair", { sensor: S("ultrasonic"), sensor2: S("lidar") }).tests.map((t) => t.by), ["ultrasonic", "lidar"], "the pair bench: the ultrasonic hears the glass, the lidar sees the curtain");
const eb = (cover, dist) => A.eyeBench("bench-eye", { cover: A.COVERS.findIndex((c) => c.key === cover), dist: A.BENCHES["bench-eye"].dists.indexOf(dist) });
assert(eb("open", 0.3).seen && eb("glass", 0.6).seen && !eb("tarp", 0.3).seen, "the eye bench: seen in the open and through glass, not under black");
assert(!eb("open", 1).seen && !eb("open", 1).hidden, "the eye bench: past 0.8 m the eye can't see, but that isn't hiding close");
assert(eb("tarp", 0.6).hidden, "the eye bench: under the tarp, Volt hides right next to the eye");
// the Sentinel's explain cards use lesson 5's words, and phase 3's far wall says both halves
const sm = (id) => JSON.parse(fs.readFileSync(path.join(pub, `missions/${id}.json`), "utf8"));
const lever = sm("sen-lever");
assert(/straight through clear glass/.test(A.report(lever, { cover: 1 }, "recruit").items[0].text), "phase 3: infrared goes straight through clear glass");
assert(/Black soaks up infrared/.test(A.report(lever, { cover: 2 }, "recruit").items[0].text), "phase 3: black soaks up infrared");
const far = A.report(lever, { cover: 3 }, "recruit");
assert(/0.8 m/.test(far.items[0].text) && /can't reach it/.test(far.items[1].text), "phase 3's far wall: not seen (past 0.8 m) and the lever out of reach, both said plainly");
assert(/sensor fusion/i.test(A.report(sm("sen-hall"), { sensor: S("ultrasonic"), sensor2: S("lidar") }, "recruit").tip.text), "phase 2's win names sensor fusion");
const hallTip = A.report(sm("sen-hall"), { sensor: S("lidar"), sensor2: A.NONE }, "recruit").tip;
assert.deepStrictEqual(hallTip.change, { sensor2: S("ultrasonic") }, "phase 2 with lidar alone: the tip adds the ultrasonic as the second sensor");
assert(/bounces off glass/.test(hallTip.text), "and says why: sound bounces off glass");
for (const [k, g] of Object.entries(A.GUARDS)) for (const t of TIERS) assert(A.T(g.volt, t).trim(), `${k}: Volt's idea for ${t}`);

// every Archive mission with every allowed choice and every reading level: the explain card agrees with the run, every
// term is in the glossary, and a tip's change is one change that reaches the goal
const index = JSON.parse(fs.readFileSync(path.join(pub, "missions/index.json"), "utf8"));
const ids = index.filter((id) => id.startsWith("arc-") || id.startsWith("sen-"));
assert.deepStrictEqual(ids, ["arc-bench-dark", "arc-dark", "arc-bench-soft", "arc-soft", "arc-bench-glass", "arc-glass", "sen-pair", "sen-eye", "sen-dark", "sen-hall", "sen-lever"], "the six Archive missions and the Sentinel's five, in order");
const won = (r) => (r.kind === "eye" ? r.pulls : r.kind === "eyeBench" ? r.hidden : r.kind === "pairBench" ? r.both : r.kind === "run" ? r.through : r.found);
let cards = 0;
for (const id of ids) {
  const m = JSON.parse(fs.readFileSync(path.join(pub, `missions/${id}.json`), "utf8"));
  assert.strictEqual(m.game, "archive");
  const L = JSON.parse(fs.readFileSync(path.join(pub, `lessons/${m.lesson}.json`), "utf8"));
  assert(L.missions.includes(id), `${id}: lesson ${m.lesson} lists it`);
  for (const c of Missions.allChoices(m)) for (const t of TIERS) {
    const at = `${id} ${JSON.stringify(c)} (${t})`, ch = Missions.choice(m, c), res = Missions.result(m, c), e = A.report(m, ch, t);
    assert(e.headline.text && e.items.length && e.tip.text, `${at}: a headline, findings and a tip`);
    const ok = won(res.result);
    assert.strictEqual(e.headline.tone === "good", ok, `${at}: the headline matches the result`);
    for (const it of e.items) {
      assert(it.title && it.text && !/undefined|NaN/.test(it.title + it.text), `${at}: a finding has words (${it.title}: ${it.text})`);
      for (const term of it.terms || []) assert(glossary[term], `${at}: the glossary has ${term}`);
    }
    if (e.tip.change) {
      const next = Missions.result(m, { ...ch, ...e.tip.change });
      assert.strictEqual(Missions.changes(m, ch, { ...ch, ...e.tip.change }).n, 1, `${at}: a tip changes one thing`);
      assert(next.goal && !res.goal, `${at}: the tip "${e.tip.text}" reaches the goal`);
    }
    if (res.goal) assert(!e.tip.change, `${at}: no change offered once the goal is met`);
    cards++;
  }
}
// the explain cards use the lessons' own reasons
const soft = JSON.parse(fs.readFileSync(path.join(pub, "missions/arc-soft.json"), "utf8"));
assert(/soaked up the sound/.test(A.report(soft, { sensor: S("ultrasonic") }, "recruit").items[1].text), "the curtain soaked up the sound (lesson 3's words)");
assert(/lidar/i.test(A.report(soft, { sensor: S("ultrasonic") }, "recruit").tip.text), "the reading room's tip points to the lidar");
const glass = JSON.parse(fs.readFileSync(path.join(pub, "missions/arc-glass.json"), "utf8"));
assert(/through the clear glass/.test(A.report(glass, { sensor: S("lidar") }, "recruit").items[1].text), "the laser went through the clear glass (lesson 4's words)");
assert(/bounces off glass/.test(A.report(glass, { sensor: S("lidar") }, "recruit").tip.text), "the security wing's tip: sound bounces off glass");
const dark = JSON.parse(fs.readFileSync(path.join(pub, "missions/arc-dark.json"), "utf8"));
assert(/needs light/.test(A.report(dark, { sensor: S("camera") }, "recruit").items[0].text), "the camera needs light (lesson 2's words)");
// Volt's wrong idea (shown after the prediction, L13) exists for every area and level
for (const [k, a] of Object.entries(A.AREAS)) for (const t of TIERS) assert(A.T(a.volt, t).trim(), `${k}: Volt's idea for ${t}`);
console.log(`Archive run and Sentinel tests passed (${ids.length} missions, ${cards} explain cards checked)`);
