// The repair bench (REP-1): what the bench, the lesson and the mission text claim has to be what the model does.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const R = require("../public/js/repair.js");
const glossary = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, "../public/data/glossary.json"), "utf8")).map((g) => [g.id, g]));

assert.deepStrictEqual(R.check(), [], "the parts list is complete");
const kinds = (k) => R.PARTS.filter((p) => p.kind === k).map((p) => p.id);
assert.deepStrictEqual(kinds("sense"), ["camera", "ultrasonic", "touch", "lidar"], "four Sense parts");
assert.deepStrictEqual(kinds("think"), ["board", "controller"], "two Think parts");
assert.deepStrictEqual(kinds("act"), ["wheels", "treads", "gripper"], "three Act parts");
assert.deepStrictEqual(kinds("none"), ["battery"], "the battery is none of the three (rep-sort's first call)");
assert.deepStrictEqual(R.PARTS.filter((p) => !p.works).map((p) => p.id), ["camera", "board"], "two damaged parts: the cracked camera and the burnt board");
for (const p of R.PARTS.filter((x) => !x.works)) for (const t of ["cadet", "recruit", "operative"]) assert(/crack|burn|scorch|shatter|broken/i.test(R.T(p.look, t)), `${p.id}: a close look shows the damage (${t})`);
for (const p of R.PARTS.filter((x) => x.works)) for (const t of ["cadet", "recruit", "operative"]) assert(!/crack|burn|scorch|broken/i.test(R.T(p.look, t)), `${p.id}: a working part's close look doesn't sound broken (${t})`);

// sorting: every part in its own bin is all right; each wrong bin explains itself
const right = Object.fromEntries(R.PARTS.map((p, i) => ["b" + i, R.KINDS.indexOf(p.kind)]));
assert.strictEqual(R.sort(right).right, 10, "the right sort");
const wrongBattery = R.sort({ ...right, ["b" + R.BATTERY]: 0 });
assert.strictEqual(wrongBattery.right, 9);
assert(/doesn't sense, think or act/.test(wrongBattery.each[R.BATTERY].why), "the battery's line says why it's none of them");
const grip = R.PARTS.findIndex((p) => p.id === "gripper");
assert(/Act part/.test(R.sort({ ...right, ["b" + grip]: 0 }).each[grip].why), "a misplaced gripper is named as an Act part");

// powering Volt: every combination of the nine salvage parts in the three sockets (0 = empty)
const at = (id) => R.SALVAGE.findIndex((i) => R.PARTS[i].id === id) + 1;
let woke = 0, n = 0;
for (let s = 0; s <= 9; s++) for (let t = 0; t <= 9; t++) for (let a = 0; a <= 9; a++) {
  const r = R.power({ sense: s, think: t, act: a }), parts = [s, t, a].map(R.partOfSocket);
  const should = parts.every((p, k) => p && p.kind === R.SOCKETS[k] && p.works) && new Set([s, t, a]).size === 3;
  assert.strictEqual(r.awake, should, `sockets ${s}/${t}/${a}`);
  if (parts.some((p) => p && !p.works)) assert(!r.awake, "a damaged part never wakes Volt");
  if (r.awake) woke++; n++;
  const e = R.report({ sense: s, think: t, act: a });
  assert.strictEqual(e.headline.tone === "good", r.awake, "the headline matches the run");
  if (e.tip.change) { const next = R.power({ sense: s, think: t, act: a, ...e.tip.change }); const fails = (x) => x.steps.filter((y) => !y.ok).length; assert(fails(next) < fails(r), `sockets ${s}/${t}/${a}: the tip's change fixes the socket that failed`); assert.strictEqual(Object.keys(e.tip.change).length, 1, "a tip changes one thing"); }
  for (const it of e.items) for (const term of it.terms || []) assert(glossary[term], `the glossary has ${term}`);
}
assert.strictEqual(woke, 3 * 1 * 3, "Volt wakes with any working Sense part (3), the working brain (1) and any Act part (3): 9 ways");
const cam = R.power({ sense: at("camera"), think: at("controller"), act: at("treads") });
assert(!cam.awake && cam.stopAt === "sense" && /cracked/.test(cam.steps[0].why), "the cracked camera stops Volt at Sense, and says why");
const burnt = R.power({ sense: at("lidar"), think: at("board"), act: at("gripper") });
assert(!burnt.awake && burnt.stopAt === "think" && /burnt|scorch/.test(burnt.steps[1].why), "the burnt board stops it at Think");
const empty = R.power({ sense: at("touch"), think: at("controller"), act: 0 });
assert(!empty.awake && empty.stopAt === "act" && /empty/.test(empty.steps[2].why), "an empty Act socket");
const twice = R.power({ sense: at("touch"), think: at("controller"), act: at("touch") });
assert(!twice.awake, "one part can't sit in two sockets");
assert(R.power({ sense: at("ultrasonic"), think: at("controller"), act: at("wheels") }).awake, "ultrasonic, the blue controller and the wheel motor wake Volt");
console.log(`Repair bench tests passed (${n} socket combinations, ${woke} wake Volt)`);
