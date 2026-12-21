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

console.log(`Robot kit tests passed (layout on ${["body.0", "body.1"].length} drives, ${Paintshop.PAINTS.length} paints, ${decals.length - 1} decals, ${patterns.length - 1} patterns)`);
