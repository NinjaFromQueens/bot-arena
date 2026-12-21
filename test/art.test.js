// Art packs: the sample pack (and public/art/, if a school installed one) must name real parts, with boxes and files that exist.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const E = require("../public/js/engine.js");

function checkPack(dir) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  assert(m.parts && typeof m.parts === "object", `${dir}: manifest needs "parts"`);
  for (const [key, p] of Object.entries(m.parts)) {
    assert(Array.isArray(p.box) && p.box.length === 4 && p.box.every(Number.isFinite) && p.box[2] > 0 && p.box[3] > 0, `${dir}: "${key}" needs a box [x, y, width, height]`);
    assert(fs.existsSync(path.join(dir, p.src)), `${dir}: "${key}" points to ${p.src}, which isn't there`);
    if (key === "hull" || key === "pilot") { // Volt piloting a battle chassis: both pictures or neither
      assert(m.parts.hull && m.parts.pilot, `${dir}: "hull" and "pilot" go together`);
      if (key === "hull") assert(Array.isArray(p.pivot) && p.pivot.length === 3 && p.pivot.every(Number.isFinite) && p.pivot[2] > p.box[1] && p.pivot[2] < p.box[1] + p.box[3], `${dir}: the hull's pivot is [shoulder x, shoulder y, seat line y], with the seat line inside the hull`);
      continue;
    }
    const [slot, n] = key.split(".");
    assert(["body", "sensor", "tool"].includes(slot) && /^\d$/.test(n) && E.PARTS[slot][+n], `${dir}: "${key}" isn't a part (body.0-${E.PARTS.body.length - 1}, sensor.0-${E.PARTS.sensor.length - 1}, tool.0-${E.PARTS.tool.length - 1}, hull, pilot)`);
    if (slot === "body") assert(Math.abs(p.box[1] + p.box[3]) < 0.05, `${dir}: "${key}" should sit on the ground (y + height = 0)`);
    if (slot === "body" && p.pivot) assert(p.pivot[1] < 0 && p.pivot[1] >= p.box[1], `${dir}: "${key}"'s pivot is where the torso sits, on top of the body`);
  }
  return Object.keys(m.parts).length;
}
/* The kit (KIT-2): the parts scripts/kit-parts.js cut follow kit.json (K3 one kit scale, K4 named sockets, K6 swatches
 * and K8 lines as measured on the files), and kit-report.json is for these exact files, so a picture changed by hand
 * fails here until the script runs again. The sockets also match the fields today's engine draws from. */
function checkKit(dir) {
  const K = require("../scripts/kit-parts.js"), crypto = require("crypto");
  const json = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const kit = json("kit.json"), man = json("manifest.json"), rep = json("kit-report.json");
  const near = (a, b, msg) => assert(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.0002), `${msg}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  const hash = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex").slice(0, 16);
  assert(kit.ku > 0 && kit.pxPerKU > 0 && kit.share > 0 && kit.near > 0, "kit.json has its numbers");
  assert.strictEqual(kit.swatches.length, kit.swatchCount, "the master's swatches are frozen");
  for (const r of [kit.lines.outer, kit.lines.inner]) assert(r.length === 2 && r[0] > 0 && r[0] < r[1], "line ranges in KU");
  assert.deepStrictEqual(rep.kit, { ku: kit.ku, pxPerKU: kit.pxPerKU }, "kit-report.json was made with today's ku and pxPerKU: run node scripts/kit-parts.js");
  assert(kit.parts[kit.master.drive] && kit.parts.hull && kit.parts.pilot && kit.parts[kit.master.tool], "the whole master is in the recipe");
  const scale = kit.pxPerKU / kit.ku, s = (key, n) => man.parts[key].sockets[n];
  for (const [key, part] of Object.entries(kit.parts)) {
    const e = man.parts[key], r = rep.parts[key], fam = K.familyOf(key, kit);
    assert(e && r && fam, `${key}: in the manifest, the report and a family`);
    assert(e.src === part.out && r.file === part.out, `${key}: the manifest and report name ${part.out}`);
    const { w, h } = K.webpSize(fs.readFileSync(path.join(dir, e.src)));
    assert.deepStrictEqual([w, h], [r.w, r.h], `${key}: ${e.src} isn't the picture the script made: run node scripts/kit-parts.js ${key}`);
    assert.strictEqual(hash(e.src), r.sha, `${key}: ${e.src} changed since the script made it: run node scripts/kit-parts.js ${key}`);
    if (e.paint) assert(r.paint && hash(e.paint) === r.paint.sha, `${key}: ${e.paint} changed since the script made it`);
    assert(Math.abs(e.box[2] * scale - w) < 0.6 && Math.abs(e.box[3] * scale - h) < 0.6, `${key}: ${w}x${h} for a box of ${e.box[2]}x${e.box[3]} isn't the kit's ${kit.pxPerKU} px per KU (K3)`);
    for (const n of kit.families[fam].sockets) {
      assert(Array.isArray(part.sockets[n]) && Array.isArray(e.sockets[n]) && e.sockets[n].length === 3 && e.sockets[n].every(Number.isFinite), `${key}: needs a "${n}" socket (K4)`);
      near(e.sockets[n].slice(0, 2), part.sockets[n].slice(0, 2).map((v) => v * kit.ku), `${key}.${n} is the recipe's, in the manifest's units`);
    }
    assert.deepStrictEqual(r.problems, [], `${key}: ${r.problems.join("; ")}`);
    if (!kit.families[fam].exempt) assert(r.share >= kit.share, `${key}: ${r.share} of pixels near a kit swatch (K6)`);
    for (const k of ["outer", "inner"]) assert(r[k] >= kit.lines[k][0] && r[k] <= kit.lines[k][1], `${key}: ${k} lines ${r[k]} KU (K8)`);
    if (fam === "drive") { near(e.pivot, s(key, "mount").slice(0, 2), `${key}: the drive's pivot is its mount`); assert(Math.abs(e.box[1] + e.box[3]) < 0.002, `${key}: sits on the ground`); }
    if (fam === "tool") near(s(key, "grip").slice(0, 2), [0, 0], `${key}: a tool's frame starts at its grip`);
  }
  near(s("hull", "drive_mount").slice(0, 2), [0, 0], "the hull's frame starts at its drive mount");
  near(man.parts.hull.pivot, [...s("hull", "shoulder").slice(0, 2), s("hull", "seat")[1]], "the hull's pivot is its shoulder and seat line");
  near(s("pilot", "seat"), s("hull", "seat"), "Volt sits on the hull's seat");
  near(man.parts.pilot.pivot, s("pilot", "eye").slice(0, 2), "the pilot's pivot is its eye");
  return Object.keys(kit.parts).length;
}
const n = checkPack(path.join(__dirname, "../public/art-sample"));
const v2 = checkPack(path.join(__dirname, "../public/v2-art")); // the Version 2 preview page's pack
const arena = checkPack(path.join(__dirname, "../public/assets/arena")); // the Bot Arena look test (LT-1a), cut as the kit (KIT-2)
const kitParts = checkKit(path.join(__dirname, "../public/assets/arena"));
const live = path.join(__dirname, "../public/art");
const m = fs.existsSync(path.join(live, "manifest.json")) ? checkPack(live) : 0;
assert(typeof E.setArt === "function" && typeof E.loadArt === "function", "engine exposes setArt/loadArt");
console.log(`Art tests passed (sample pack: ${n} parts, Version 2 pack: ${v2} parts, look test: ${arena} parts, kit: ${kitParts} parts at one scale${m ? `, installed pack: ${m} parts` : ""})`);
