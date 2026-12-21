// robotkit.js (KIT-1): the parts go where their sockets say, paint levels map to the paint's shades, and every decal
// in the paint shop has a shape. The drawing itself runs only in a browser (checked on /kitsheet).
const assert = require("assert");
const path = require("path");
const RK = require("../public/js/robotkit.js");
const Paintshop = require("../public/js/paintshop.js");
const man = require(path.join(__dirname, "../public/assets/arena/manifest.json"));
const kit = require(path.join(__dirname, "../public/assets/arena/kit.json"));

const near = (a, b, msg) => assert(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const P = man.parts;

// layout: hull on the drive's mount, Volt in the hull's seat, the rest at the hull's sockets
for (const body of [0, 1]) {
  const L = RK.layout(P, { body });
  assert(L, `the kit builds a robot on body.${body}`);
  const d = P["body." + body].sockets, h = P.hull.sockets, v = P.pilot.sockets;
  near(L.hull[0], d.mount[0] - h.drive_mount[0], "hull x on the mount"); near(L.hull[1], d.mount[1] - h.drive_mount[1], "hull y on the mount");
  near(L.pilot[0] + v.seat[0], L.hull[0] + h.seat[0], "Volt's seat on the hull's seat (x)"); near(L.pilot[1] + v.seat[1], L.hull[1] + h.seat[1], "Volt's seat on the hull's seat (y)");
  near(L.seatY, L.hull[1] + h.seat[1], "the seat line");
  for (const [k, s] of [["shoulder", "shoulder"], ["sensor", "sensor_mount"], ["plate", "plate"], ["flair", "flair"]]) {
    near(L[k][0], L.hull[0] + h[s][0], k + " x"); near(L[k][1], L.hull[1] + h[s][1], k + " y");
  }
  near(L.eye[0], L.pilot[0] + v.eye[0], "Volt's eye");
  assert(L.sensor[1] < L.seatY && L.plate[1] > L.seatY, "the sensor mount is above the seat line and the plate below it");
}
// today's pack: one frame for hull and pilot, so both sit where drawBot already draws them
{ const L1 = RK.layout(P, { body: 1 }); assert.deepStrictEqual(L1.pilot, L1.hull, "pilot and hull share one frame in today's pack"); }
// a robot the kit can't build: no drive art, or a part without sockets
assert.strictEqual(RK.layout(P, { body: 3 }), null, "no picture for this drive");
assert.strictEqual(RK.layout({ ...P, hull: { ...P.hull, sockets: null } }, { body: 1 }), null, "a hull without sockets");
assert.strictEqual(RK.layout(null, { body: 1 }), null, "no pack");

// paint levels (scripts/kit-parts.js writes 85, 170, 255 for three levels): shadow, base, light
assert.deepStrictEqual([85, 170, 255].map((g) => RK.levelOf(g, 3)), [0, 1, 2], "three levels");
assert.deepStrictEqual([128, 255].map((g) => RK.levelOf(g, 2)), [0, 1], "two levels");
assert.deepStrictEqual([0, 300].map((g) => RK.levelOf(g, 3)), [0, 2], "out-of-range grays clamp");
for (let p = 0; p < Paintshop.PAINTS.length; p++) {
  const s = Paintshop.shades(p), sh = RK.levelShades(p, 3);
  assert.deepStrictEqual(sh, [s.shadow, s.base, s.light], `paint ${p}'s three shades in level order`);
  assert.deepStrictEqual(RK.levelShades(p, 2), [s.shadow, s.base], "two levels: shadow and base");
  // a gray template mapped onto the shades: ink stays, mid-gray is the base, the brightest is the light
  assert.strictEqual(RK.rampColor(0.1, sh), null, "ink stays ink");
  assert.deepStrictEqual(RK.rampColor(0.22 + 0.35, sh), s.base, "the middle of the ramp is the base");
  assert.deepStrictEqual(RK.rampColor(1, sh), s.light, "the brightest is the light");
}
// the shades keep their order of lightness, so a paint never looks inside out
const L = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
for (let p = 0; p < Paintshop.PAINTS.length; p++) { const s = Paintshop.shades(p); assert(L(s.shadow) < L(s.base) && L(s.base) < L(s.light), `${Paintshop.PAINTS[p].n}: shadow < base < light`); }

// looks: a code or an object, anything else is no look (drawBot then keeps today's tint)
const code = Paintshop.fromName("VOLT-7", 0), obj = Paintshop.parse(code);
assert.deepStrictEqual(RK.lookIn(code), obj, "a look code");
assert.strictEqual(RK.lookIn(obj), obj, "a look object");
for (const bad of [null, undefined, "", "nope", 7, {}, { main: "1" }, { ...obj, main: 12 }, { ...obj, trim: -1 }, { ...obj, decal: 14 }, { ...obj, finish: 1.5 }]) assert.strictEqual(RK.lookIn(bad), null, `no look from ${JSON.stringify(bad)}`);

// every decal the paint shop offers has a shape (None has none), in the same order
const decals = Paintshop.SLOTS.find((s) => s.k === "decal").list;
assert.strictEqual(RK.DECALS.length, decals.length, "a shape per decal");
assert.strictEqual(RK.DECALS[0], null, "None draws nothing");
RK.DECALS.slice(1).forEach((d, i) => assert(Array.isArray(d) && d.length && d.every(([k, f]) => ["fill", "line", "ink"].includes(k) && typeof f === "function"), `${decals[i + 1].n} has shapes`));
// the patterns: one per paint shop option, Plain draws nothing, the rest stay in their box (a stand-in canvas records
// every point; a checker cell or a dot may reach one cell past the edge, which the torso or the panel mask clips)
const patterns = Paintshop.SLOTS.find((x) => x.k === "pattern").list;
assert.strictEqual(RK.PATTERNS, patterns.length, "a shape per pattern");
for (let k = 0; k < patterns.length; k++) {
  const pts = [], rec = (x, y) => pts.push([x, y]);
  const ctx = { beginPath() {}, closePath() {}, fill() { ctx.filled = (ctx.filled || 0) + 1; }, moveTo: rec, lineTo: rec, rect: (x, y, w, h) => { rec(x, y); rec(x + w, y + h); }, arc: (x, y) => rec(x, y), quadraticCurveTo: (cx, cy, x, y) => rec(x, y) };
  const box = [100, 50, 200, 120], drew = RK.pattern(ctx, k, ...box);
  if (k === 0) { assert(!drew && !ctx.filled, "Plain draws nothing"); continue; }
  assert(drew && ctx.filled === 1 && pts.length, `${patterns[k].n} draws a shape`);
  const slack = box[3] * 0.16;
  for (const [x, y] of pts) assert(x >= box[0] - 1e-9 && x <= box[0] + box[2] + slack && y >= box[1] - box[3] * 0.06 && y <= box[1] + box[3] + 1e-9, `${patterns[k].n} stays in its box (${x}, ${y})`);
}

// the sensor modules use the kit's own swatches (K14)
const src = require("fs").readFileSync(path.join(__dirname, "../public/js/robotkit.js"), "utf8");
const used = (src.match(/const INK = [^;]+;/) || [""])[0].match(/#[0-9a-f]{6}/g);
for (const c of used.filter((c) => !["#1d8fd6"].includes(c))) assert(kit.swatches.includes(c), `${c} is one of the kit's swatches`);

// ---- joints and poses (session 3) ----
// the strikes connect at battle.js's own moments, so the poses and the fight's impacts stay in step
const battleSrc = require("fs").readFileSync(path.join(__dirname, "../public/js/battle.js"), "utf8");
assert.deepStrictEqual(RK.HIT, JSON.parse(battleSrc.match(/const HIT = (\[[^\]]+\])/)[1]), "the same hit moments as battle.js");
const slot = (k) => Paintshop.SLOTS.find((x) => x.k === k).list;
assert.strictEqual(RK.POSES.victory, slot("pose").length, "a track per victory pose");
assert.strictEqual(RK.POSES.entrance, slot("entrance").length, "a track per entrance");
const atRest = (j) => Object.keys(RK.REST).every((k) => (k === "turn" ? Math.abs(Math.cos(j.turn) - 1) < 1e-9 && Math.abs(Math.sin(j.turn)) < 1e-6 : Math.abs(j[k] - RK.REST[k]) < 1e-9));
const kinds = [["idle"], ["recoil"], ["ko"]];
for (let tool = 0; tool < RK.HIT.length; tool++) kinds.push(["strike", { tool }], ["lunge", { tool }]);
for (let which = 0; which < RK.POSES.victory; which++) kinds.push(["victory", { which }]);
for (let which = 0; which < RK.POSES.entrance; which++) kinds.push(["entrance", { which }]);
const legs = (j) => j.step * Math.sin(j.phase), DT = 1 / 60;
const signature = {};
for (const [kind, o = {}] of kinds) {
  const name = kind + (o.tool != null ? " " + o.tool : o.which != null ? " " + o.which : ""), len = RK.poseLength(kind, o);
  let prev = null, far = 0, stepped = false;
  for (let t = 0; t <= len + 1e-9; t += DT) {
    const j = RK.poseAt(kind, t, o);
    for (const k of Object.keys(RK.REST)) assert(Number.isFinite(j[k]), `${name}: ${k} is a number at ${t.toFixed(2)} s`);
    assert(j.mood === null || RK.MOODS.includes(j.mood), `${name}: a known mood`);
    if (prev) for (const k of Object.keys(RK.REST).filter((k) => k !== "phase")) assert(Math.abs(j[k] - prev[k]) <= 0.6, `${name}: ${k} never jumps (${prev[k].toFixed(2)} to ${j[k].toFixed(2)} at ${t.toFixed(2)} s)`);
    if (prev) assert(Math.abs(legs(j) - legs(prev)) <= 0.6, `${name}: the legs never jump`);
    if (j.step > 0) stepped = true;
    far = Math.max(far, ...["arm", "lean", "head", "dy", "dx", "tilt", "reach", "hammer", "flip", "clamp"].map((k) => Math.abs(j[k] - RK.REST[k])), Math.abs(Math.sin(j.turn / 2)));
    prev = j;
  }
  // legs step only in idle, walk-outs and lunges, and plant during strikes and poses (Appendix B)
  if (["strike", "recoil", "ko", "victory"].includes(kind)) assert(!stepped, `${name}: the legs stay planted`);
  if (kind === "idle" || kind === "lunge" || (kind === "entrance" && o.which !== 3)) assert(stepped, `${name}: the legs step`);
  if (kind !== "idle") assert(far >= 0.2, `${name}: it really moves (${far.toFixed(2)})`);
  const end = RK.poseAt(kind, len, o);
  if (kind === "entrance") assert(RK.poseAt(kind, 0, o).dx <= -2 && atRest(end), `${name}: from the tunnel to rest`);
  if (["strike", "lunge", "recoil", "victory"].includes(kind)) assert(atRest(RK.poseAt(kind, 0, o)) && atRest(end), `${name}: starts and ends at rest, so it blends with idle`);
  if (kind === "victory") signature[name] = [0.6, 1.2, 1.8].map((t) => ["arm", "lean", "dy", "reach", "tilt"].map((k) => RK.poseAt(kind, t, o)[k].toFixed(2)).join() + Math.cos(RK.poseAt(kind, t, o).turn).toFixed(1)).join("|");
}
assert.strictEqual(new Set(Object.values(signature)).size, RK.POSES.victory, "six different victory poses");
// idle loops with no seam
const idleLen = RK.poseLength("idle");
for (const k of Object.keys(RK.REST).filter((k) => k !== "phase")) assert(Math.abs(RK.poseAt("idle", idleLen - 1e-6)[k] - RK.poseAt("idle", 0)[k]) < 1e-3, `idle loops smoothly (${k})`);
assert(Math.abs(legs(RK.poseAt("idle", idleLen - 1e-6)) - legs(RK.poseAt("idle", 0))) < 1e-3, "idle's legs loop smoothly");
// every strike lands at its moment: the arm all the way out, the hammer down (battle.js's hammerAt: -2.1 wound up, 0.7 down)
RK.HIT.forEach((h, tool) => { const j = RK.poseAt("strike", h, { tool }); assert(j.reach === 1 && j.lean > 0 && j.mood === "determined", `tool ${tool} strikes at ${h} s`); });
assert.strictEqual(RK.poseAt("strike", 0.16, { tool: 1 }).hammer, -2.1, "the hammer is wound up over its head");
assert.strictEqual(RK.poseAt("strike", 0.34, { tool: 1 }).hammer, 0.7, "the hammer comes down at the hit");
assert.strictEqual(RK.poseAt("strike", RK.HIT[0], { tool: 0 }).clamp, 1, "the gripper squeezes at the hit");
// the knockout ends slumped and dizzy, and stays there; a hit makes Volt wince
const ko = RK.poseAt("ko", RK.poseLength("ko"));
assert(ko.lean > 0.15 && ko.head > 0.4 && ko.arm > 1 && ko.mood === "dizzy", "slumped forward, arm hanging, dizzy");
assert.deepStrictEqual(RK.poseAt("ko", 99), ko, "the knockout holds");
assert.strictEqual(RK.poseAt("recoil", 0.1).mood, "wince", "a hit makes Volt wince");
// rolling in turns the wheels forward all the way, never backward
for (let t = DT, last = -Infinity; t <= RK.poseLength("entrance", { which: 0 }); t += DT) { const r = RK.poseAt("entrance", t, { which: 0 }).roll; assert(r >= last - 1e-9, "the wheels roll forward"); last = r; }

// ---- damage stages: at the brain's own rule lines, placed from the match's seed ----
const E = require("../public/js/engine.js"), A2 = require("../public/js/arena2.js");
const hpRule = (IF) => IF.find((c) => c.n === "my health is below").v;
assert.deepStrictEqual(RK.WEAR_AT, hpRule(E.RULES.IF), "Classic's health lines");
assert.deepStrictEqual(RK.WEAR_AT, hpRule(A2.IF), "the New rules' health lines");
RK.WEAR_AT.forEach((v, i) => { assert.strictEqual(RK.wearStage(v / 100), i, `at ${v}% still stage ${i}`); assert.strictEqual(RK.wearStage(v / 100 - 1e-6), i + 1, `below ${v}% stage ${i + 1}`); });
assert.strictEqual(RK.wearStage(1), 0); assert.strictEqual(RK.wearStage(0.01), 3); assert.strictEqual(RK.wearStage(0), 4, "the knockout is the last stage");
const firsts = new Set();
for (let seed = 1; seed <= 200; seed++) {
  const stages = [1, 0.7, 0.45, 0.2, 0].map((hp) => RK.wearAt(seed, hp));
  assert.deepStrictEqual(stages.map((w) => w.stage), [0, 1, 2, 3, 4], "one stage per line");
  assert.deepStrictEqual(RK.wearAt(seed, 0.45), stages[2], "the same seed places the same marks (the board and every device)");
  stages.forEach((w, i) => {
    if (i) assert.deepStrictEqual(w.marks.slice(0, stages[i - 1].marks.length), stages[i - 1].marks, "each stage keeps the marks before it");
    assert.deepStrictEqual([w.spark, w.smoke, w.wince, w.plateOff], [i >= 2, i >= 3, i >= 3, i >= 4], "scorch and dents, a sparking joint, smoke and a wince, the plate");
    for (const m of w.marks) assert(m.x >= 0.1 && m.x <= 0.9 && m.y >= 0.1 && m.y <= 0.9 && ["scorch", "dent"].includes(m.kind), "marks stay on the hull");
  });
  assert(stages[1].marks.length > 0 && stages[4].marks.length > stages[1].marks.length, "more marks as health drops");
  firsts.add(stages[1].marks[0].x.toFixed(3) + "," + stages[1].marks[0].y.toFixed(3));
}
assert(firsts.size > 190, "different matches place them differently");
// the popped plate flies up and back, then lies on the ground
const fl = [0, 0.2, 0.4, 0.6, 0.8, 2].map(RK.plateFlight);
assert(fl[0].x === 0 && fl[0].lift === 0 && fl[5].landed && fl[4].landed && !fl[3].landed, "0.8 s in the air");
fl.slice(1).forEach((p, i) => assert(p.x <= fl[i].x, "it only moves back"));

console.log(`Robot kit tests passed (layout on ${["body.0", "body.1"].length} drives, ${Paintshop.PAINTS.length} paints, ${decals.length - 1} decals, ${patterns.length - 1} patterns, ${kinds.length} poses, ${RK.WEAR_AT.length + 1} damage stages)`);
