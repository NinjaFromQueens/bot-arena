// The Archive run (ARC-1): what the benches, runs and explain cards say has to be what sensors.js does.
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

// every Archive mission with every allowed choice and every reading level: the explain card agrees with the run, every
// term is in the glossary, and a tip's change is one change that reaches the goal
const index = JSON.parse(fs.readFileSync(path.join(pub, "missions/index.json"), "utf8"));
const ids = index.filter((id) => id.startsWith("arc-"));
assert.deepStrictEqual(ids, ["arc-bench-dark", "arc-dark", "arc-bench-soft", "arc-soft", "arc-bench-glass", "arc-glass"], "the six Archive missions, in order");
let cards = 0;
for (const id of ids) {
  const m = JSON.parse(fs.readFileSync(path.join(pub, `missions/${id}.json`), "utf8"));
  assert.strictEqual(m.game, "archive");
  const L = JSON.parse(fs.readFileSync(path.join(pub, `lessons/${m.lesson}.json`), "utf8"));
  assert(L.missions.includes(id), `${id}: lesson ${m.lesson} lists it`);
  for (const c of Missions.allChoices(m)) for (const t of TIERS) {
    const at = `${id} ${JSON.stringify(c)} (${t})`, ch = Missions.choice(m, c), res = Missions.result(m, c), e = A.report(m, ch, t);
    assert(e.headline.text && e.items.length && e.tip.text, `${at}: a headline, findings and a tip`);
    const ok = A.BENCHES[m.setting] ? res.result.found : res.result.through;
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
console.log(`Archive run tests passed (${ids.length} missions, ${cards} explain cards checked)`);
