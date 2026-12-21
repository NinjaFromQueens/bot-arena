// The kit finishing script's steps (KIT-2, scripts/kit-parts.js) on pictures drawn here, so it runs without ffmpeg or
// the art sources: cleaning, trimming, scaling, placing, the swatch and line checks, and paint by mask (K12).
const assert = require("assert");
const K = require("../scripts/kit-parts.js");
const kit = require("../public/assets/arena/kit.json");

const pic = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
const put = (img, x, y, c) => img.data.set(c.length === 4 ? c : [...c, 255], (y * img.w + x) * 4);
const get = (img, x, y) => Array.from(img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4));
const rect = (img, x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(img, x, y, c); };
const count = (img, test) => { let n = 0; for (let i = 0; i < img.data.length; i += 4) if (test(img.data.subarray(i, i + 4))) n++; return n; };

// headers: sizes without decoding
{
  const png = Buffer.alloc(24); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "latin1"); png.writeUInt32BE(1024, 16); png.writeUInt32BE(688, 20);
  assert.deepStrictEqual(K.pngSize(png), { w: 1024, h: 688 });
  const x = Buffer.alloc(30); x.write("RIFF", 0, "latin1"); x.write("WEBP", 8, "latin1"); x.write("VP8X", 12, "latin1"); x.writeUIntLE(684 - 1, 24, 3); x.writeUIntLE(402 - 1, 27, 3);
  assert.deepStrictEqual(K.webpSize(x), { w: 684, h: 402 });
  const l = Buffer.alloc(30); l.write("RIFF", 0, "latin1"); l.write("WEBP", 8, "latin1"); l.write("VP8L", 12, "latin1"); l[20] = 0x2f; l.writeUInt32LE((309 - 1) | ((288 - 1) << 14), 21);
  assert.deepStrictEqual(K.webpSize(l), { w: 309, h: 288 });
  assert.throws(() => K.webpSize(png), /not a WebP/);
}

// Step 1: a body with a hairline, a speck, faint dust and a soft glow; then a blade's short sharp tip
{
  const img = pic(120, 80), body = [150, 150, 150];
  for (let y = 0; y < 80; y++) for (let x = 0; x < 120; x++) {
    const r = Math.hypot(x - 40, y - 40);
    if (r <= 25) put(img, x, y, body); else if (r <= 31 && x < 40) put(img, x, y, [120, 200, 255, 60]); // a glow on the left
  }
  for (let x = 66; x <= 115; x++) put(img, x, 40, [20, 20, 20]); // a guide stroke left by the generator
  rect(img, 100, 70, 101, 71, [20, 20, 20]); put(img, 5, 5, [255, 255, 255, 5]);
  const c = K.clean(img, { hair: 20 });
  assert.strictEqual(get(c.img, 100, 40)[3], 0, "the hairline goes");
  assert.strictEqual(get(c.img, 100, 70)[3], 0, "the speck goes");
  assert.strictEqual(get(c.img, 5, 5)[3], 0, "faint dust goes");
  assert.deepStrictEqual(get(c.img, 40, 40), [...body, 255], "the body stays");
  assert.strictEqual(get(c.img, 11, 40)[3], 60, "a soft glow is never a hairline");
  assert(c.hairline >= 40 && c.specks === 4, `counted what it removed (${c.hairline} hairline, ${c.specks} speck)`);

  const blade = pic(40, 40);
  rect(blade, 5, 20, 34, 35, body);
  for (let y = 5; y < 20; y++) { const half = Math.round(((y - 5) / 15) * 6); for (let x = 20 - half; x <= 20 + half; x++) put(blade, x, y, body); }
  const b = K.clean(blade, { hair: 20 });
  assert.strictEqual(b.hairline, 0, "a short sharp tip stays");
  assert.strictEqual(get(b.img, 20, 6)[3], 255);

  const keyed = pic(40, 30); rect(keyed, 0, 0, 39, 29, [0, 255, 0]); rect(keyed, 10, 8, 29, 21, [200, 30, 30]);
  const k = K.clean(keyed, { key: "#00ff00" });
  assert.strictEqual(get(k.img, 2, 2)[3], 0, "a flat key color becomes see-through");
  assert.deepStrictEqual(get(k.img, 20, 15), [200, 30, 30, 255], "the part keeps its color");
  const t = K.trim(k.img);
  assert.deepStrictEqual([t.x0, t.y0, t.img.w, t.img.h], [10, 8, 20, 14], "trimmed to the part");
}

// Step 2: scaling down with premultiplied alpha, never up
{
  const img = pic(4, 1); [0, 1, 2].forEach((x) => put(img, x, 0, [255, 0, 0]));
  const r = K.resize(img, 2, 1);
  assert.deepStrictEqual(get(r, 0, 0), [255, 0, 0, 255]);
  const edge = get(r, 1, 0);
  assert(edge[0] === 255 && edge[1] === 0 && Math.abs(edge[3] - 128) <= 1, `a see-through neighbor halves alpha without darkening the red (${edge})`);
  assert.throws(() => K.resize(img, 8, 2), /can't enlarge/);
  const g = pic(2, 2); put(g, 0, 0, [0, 0, 0]); put(g, 1, 0, [255, 255, 255]); put(g, 0, 1, [0, 0, 0]); put(g, 1, 1, [255, 255, 255]);
  assert.deepStrictEqual(get(K.resize(g, 1, 1), 0, 0).map(Math.round), [128, 128, 128, 255]);
}

// placing: one kit scale (K3), and a drive sits on the ground whatever its recipe says (K2)
{
  const k = { pxPerKU: 10, ku: 0.02 }, trimmed = { img: { w: 200, h: 100 }, x0: 90, y0: 150 };
  const tool = K.place({ ruler: 20, origin: [100, 200], family: "tool" }, trimmed, k);
  assert.deepStrictEqual([tool.W, tool.H], [100, 50]);
  assert.deepStrictEqual(tool.boxKU, [-0.5, -2.5, 10, 5]);
  assert.deepStrictEqual(tool.box, [-0.01, -0.05, 0.2, 0.1]);
  assert.strictEqual(tool.W / tool.box[2], k.pxPerKU / k.ku, "pixels per unit is the kit's");
  const drive = K.place({ ruler: 20, origin: [100, 999], family: "drive" }, trimmed, k);
  assert.strictEqual(drive.boxKU[1] + drive.boxKU[3], 0, "the drive's bottom is the ground");
}

// Step 4: swatches and line weights
{
  const img = pic(10, 11); rect(img, 0, 0, 9, 8, [128, 128, 128]); rect(img, 0, 9, 9, 9, [255, 0, 0]); rect(img, 0, 10, 9, 10, [255, 0, 0, 100]);
  assert.strictEqual(K.swatchShare(img, ["#808080"], 0.08), 0.9, "share of solid pixels near a swatch; faint ones don't count");
  assert.strictEqual(K.swatchShare(img, [{ hex: "#808080" }, { hex: "#ff0000" }], 0.08), 1);

  const p = pic(100, 80), ink = [20, 20, 20];
  rect(p, 10, 10, 89, 69, [200, 200, 200]);
  rect(p, 10, 10, 89, 13, ink); rect(p, 10, 66, 89, 69, ink); rect(p, 10, 10, 13, 69, ink); rect(p, 86, 10, 89, 69, ink);
  rect(p, 50, 14, 52, 65, ink);
  assert.deepStrictEqual(K.lineWeights(p, 4), { outer: 1, inner: 0.75 }, "a 4 px outline and a 3 px inner line at 4 px per KU");
}

// Step 5: paint by mask (K12)
{
  assert(K.isMagenta(K.oklab(255, 0, 255)) && K.isMagenta(K.oklab(128, 0, 128)) && K.isMagenta(K.oklab(255, 128, 255)), "magenta in every shade");
  for (const c of [[255, 0, 0], [0, 0, 255], [245, 120, 39], [77, 144, 140], [4, 144, 210], [255, 105, 180], [128, 0, 255], [150, 150, 150]])
    assert(!K.isMagenta(K.oklab(...c)), `not a paint panel: ${c}`);
  const img = pic(60, 40), steel = [150, 150, 150], ink = [20, 20, 20];
  rect(img, 0, 0, 59, 39, steel); rect(img, 8, 8, 51, 31, ink);
  rect(img, 10, 10, 49, 15, [255, 120, 255]); rect(img, 10, 16, 49, 23, [220, 0, 220]); rect(img, 10, 24, 49, 29, [130, 0, 130]);
  put(img, 55, 35, [60, 45, 60]); // a faint magenta tint on an edge
  const r = K.paintLevels(img);
  assert(r && r.centers.length === 3 && r.centers[0] < r.centers[1] && r.centers[1] < r.centers[2], "three levels, dark to light");
  assert.deepStrictEqual([get(r.paint, 20, 12), get(r.paint, 20, 20), get(r.paint, 20, 27)], [[255, 255, 255, 255], [170, 170, 170, 255], [85, 85, 85, 255]], "light, base and shadow levels, exact");
  assert.strictEqual(get(r.main, 20, 20)[3], 0, "the panel is see-through in the main picture");
  assert.deepStrictEqual(get(r.main, 2, 2), [...steel, 255], "metal is never tinted");
  assert.deepStrictEqual(get(r.main, 9, 20), [...ink, 255], "ink is never tinted");
  assert.strictEqual(get(r.paint, 2, 2)[3], 0);
  const f = get(r.main, 55, 35); assert(f[0] === f[1] && f[1] === f[2], "the magenta tint on an edge is taken out");
  assert.strictEqual(r.share, +(40 * 20 / (60 * 40)).toFixed(3));
  assert.strictEqual(count(r.paint, (c) => c[3] && ![85, 170, 255].includes(c[0])), 0, "no gray but the levels");
  const plain = pic(10, 10); rect(plain, 0, 0, 9, 9, steel);
  assert.strictEqual(K.paintLevels(plain), null, "no magenta, no paint layer");
}

// the master's swatches: the same answer every time
{
  const a = pic(20, 10); rect(a, 0, 0, 9, 9, [200, 40, 40]); rect(a, 10, 0, 19, 9, [40, 40, 200]);
  const s1 = K.measureSwatches([a], 2, 100), s2 = K.measureSwatches([a], 2, 100);
  assert.deepStrictEqual(s1, s2);
  assert.deepStrictEqual(s1.slice().sort(), ["#2828c8", "#c82828"]);
}

// the manifest entry: sockets in the manifest's units, and the fields the engine already reads made from them
{
  const k = { ku: 0.02 }, cut = (family, part) => ({ family, part, at: { box: [0, 0, 1, 1] } });
  const hull = K.manifestEntry(cut("hull", { out: "hull.webp", tint: true, sockets: { drive_mount: [0, 0], seat: [-3, -22], shoulder: [37, -25], sensor_mount: [24, -36], plate: [-10, -11], flair: [-41, -30] } }), k, { extra: 1 });
  assert.deepStrictEqual(hull.pivot, [0.74, -0.5, -0.44], "hull pivot = shoulder and seat line");
  assert.deepStrictEqual(hull.sockets.seat, [-0.06, -0.44, 0]);
  assert(hull.tint && hull.extra === 1, "other fields stay");
  assert.deepStrictEqual(K.manifestEntry(cut("drive", { out: "d.webp", sockets: { mount: [0, -45] } }), k).pivot, [0, -0.9]);
  assert.deepStrictEqual(K.manifestEntry(cut("pilot", { out: "p.webp", sockets: { seat: [0, 0], eye: [8, -40] } }), k).pivot, [0.16, -0.8]);
  assert.deepStrictEqual(K.manifestEntry(cut("tool", { out: "t.webp", pivot: [15, 0], sockets: { grip: [0, 0], tip: [30, 0] } }), k).pivot, [0.3, 0]);
  assert.strictEqual(K.manifestEntry(cut("tool", { out: "t.webp", sockets: { grip: [0, 0], tip: [30, 0] } }), k).pivot, undefined);
}

// families from the real kit.json, and JSON written for people
{
  assert.strictEqual(K.familyOf("body.3", kit), "drive");
  assert.strictEqual(K.familyOf("hull", kit), "hull");
  assert.strictEqual(K.familyOf("tool.4", kit), "tool");
  assert.strictEqual(K.familyOf("sensor.2", kit), "sensor");
  assert.strictEqual(K.familyOf("brain.0", kit), undefined);
  const o = { a: 1, b: { c: [1, 2], d: { e: "x" } }, f: [{ g: true }] };
  assert.deepStrictEqual(JSON.parse(K.pretty(o, 2)), o);
  assert(K.pretty(o, 2).includes('"d": { "e": "x" }'), "deeper than its levels stays on one line");
}

console.log("Kit parts tests passed (clean, trim, scale, place, swatches, lines, paint by mask, manifest)");
