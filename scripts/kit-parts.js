#!/usr/bin/env node
/* The kit finishing script (KIT-2; docs/bot-arena-design-plan.md section 5.3, rules K1–K14 in docs/game-standard.md).
 * It turns the master robot's art into game parts that fit together, in the plan's order:
 *   1. removes the background (a flat key color, if the picture has one) and cleans the edges: faint pixels, stray specks
 *      and hairlines left by the generator;
 *   2. scales each part by its KU ruler, so every part has the same pixels per kit unit (K3);
 *   3. places the sockets (K4), in the manifest's units, beside the fields the engine already reads (box, pivot);
 *   4. checks the swatches (K6) and measures the line weights (K8) on the files as they'll ship;
 *   5. turns flat magenta paint panels into 2–3 exact gray levels in a lossless paint layer (K12);
 *   6. writes the WebP files, the pack's manifest.json and kit-report.json (what was measured, and each file's hash, so
 *      test/art.test.js can tell when a picture changed without the script).
 *
 *   node scripts/kit-parts.js [part keys]     cut the parts in kit.json's recipe (all of them, or the keys given)
 *     --dry                                   cut and check, but write nothing
 *     --freeze                                measure the master's swatches and line weights into kit.json (the master
 *                                             sets the kit's numbers once; new parts are checked against them)
 *     --sheet <png>                           also draw every part with its sockets, and the master put together
 *   node scripts/kit-parts.js --try <png> --ruler <px per KU> --out <dir> [--key #rrggbb]
 *                                           run the steps on one picture that isn't in the recipe yet (new art, a test)
 *
 * The numbers and the recipe are public/assets/arena/kit.json: `ku` (one kit unit in the manifest's units), `pxPerKU` (the
 * one kit scale), the swatches and line ranges, the socket names per family, and per part its source picture, `ruler`
 * (source pixels per KU), `origin` (source pixels: where the part's frame starts) and `sockets` (KU from the origin, y
 * down, angle in degrees). Sources are under ../bot-arena-v2/art-work/arena/ (KIT_SRC to change it), not in this repo.
 * Needs ffmpeg (FFMPEG=path, on PATH, or winget's Gyan.FFmpeg). Not used by the site; the pure steps are tested in
 * test/kit-parts.test.js. */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PACK = path.join(ROOT, "public/assets/arena");
const SRC = process.env.KIT_SRC || path.join(ROOT, "../bot-arena-v2/art-work/arena");
const MAGENTA = { from: -58, to: -10, chroma: 0.08, fringe: 0.03 }; // OKLab hue in degrees (pure magenta is about -32)

// ---- colors ----------------------------------------------------------------------------------------------------
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const LAB = new Map();
function oklab(r, g, b) {
  const key = (r << 16) | (g << 8) | b; let v = LAB.get(key);
  if (v) return v;
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  v = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  if (LAB.size < 1 << 20) LAB.set(key, v);
  return v;
}
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const unhex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const hueOf = (lab) => (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
const isMagenta = (lab, chroma = MAGENTA.chroma) => Math.hypot(lab[1], lab[2]) >= chroma && hueOf(lab) >= MAGENTA.from && hueOf(lab) <= MAGENTA.to;

// ---- pictures: { w, h, data: RGBA bytes } ----------------------------------------------------------------------
const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
function pngSize(buf) {
  if (buf.length < 24 || buf.toString("latin1", 1, 4) !== "PNG" || buf.toString("latin1", 12, 16) !== "IHDR") throw new Error("not a PNG");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function webpSize(buf) { // the canvas size from a WebP file's header (VP8X, VP8L or plain VP8)
  if (buf.length < 30 || buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") throw new Error("not a WebP");
  const kind = buf.toString("latin1", 12, 16);
  if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
  if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  throw new Error("unknown WebP chunk " + kind);
}

// binary masks: square erosion and dilation of radius r, done as row then column passes
function morph(mask, w, h, r, grow) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  const pass = (src, dst, along) => {
    const n = along ? w : h, lines = along ? h : w;
    for (let L = 0; L < lines; L++) for (let i = 0; i < n; i++) {
      let v = grow ? 0 : 1;
      for (let d = -r; d <= r; d++) {
        const j = i + d;
        const s = j < 0 || j >= n ? 0 : src[along ? L * w + j : j * w + L];
        if (grow ? s : !s) { v = grow ? 1 : 0; break; }
      }
      dst[along ? L * w + i : i * w + L] = v;
    }
  };
  pass(mask, tmp, true); pass(tmp, out, false);
  return out;
}
// 8-connected parts of a mask: the label of each pixel (0 = none) and each part's area and bounding box
function components(mask, w, h) {
  const label = new Int32Array(w * h), parts = [null], stack = [];
  for (let p = 0; p < w * h; p++) {
    if (!mask[p] || label[p]) continue;
    const c = { area: 0, x0: w, y0: h, x1: -1, y1: -1 }, id = parts.push(c) - 1;
    label[p] = id; stack.push(p);
    while (stack.length) {
      const q = stack.pop(), x = q % w, y = (q - x) / w;
      c.area++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (mask[n] && !label[n]) { label[n] = id; stack.push(n); }
      }
    }
  }
  return { label, parts };
}

/* Step 1. Background and edges. A flat key color (if given) becomes see-through, with the key's tint taken out of the
 * soft edge; faint pixels go; pieces far smaller than the part go (specks); and hairlines go: silhouette pieces thinner
 * than 2*thin+1 pixels and longer than `hair` pixels (the generator sometimes leaves a guide stroke). Short thin bits,
 * like a blade's tip, stay. */
function clean(img, o = {}) {
  const { w, h } = img, d = new Uint8ClampedArray(img.data), n = w * h, minAlpha = o.minAlpha ?? 8, thin = o.thin ?? 2, hair = o.hair ?? 20;
  let keyed = 0, specks = 0, hairline = 0;
  if (o.key) {
    const key = unhex(o.key), kl = oklab(...key), tol = o.keyTol ?? 0.1;
    for (let p = 0; p < n; p++) {
      const i = p * 4, e = dist(oklab(d[i], d[i + 1], d[i + 2]), kl);
      if (e >= tol * 2) continue;
      const a = e <= tol ? 0 : (e - tol) / tol;
      if (a > 0) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] - (1 - a) * key[c]) / a;
      d[i + 3] = Math.round(d[i + 3] * a); keyed++;
    }
  }
  for (let p = 0; p < n; p++) if (d[p * 4 + 3] < minAlpha) { d.fill(0, p * 4, p * 4 + 4); }
  const any = new Uint8Array(n), solid = new Uint8Array(n);
  for (let p = 0; p < n; p++) { any[p] = d[p * 4 + 3] > 0; solid[p] = d[p * 4 + 3] >= 128; }
  // hairlines: solid strokes an opening of the silhouette takes away, far from what it keeps, in long pieces, plus their
  // soft edge. Faint pixels (a glow, like Volt's bulb) are never a hairline.
  const keep = morph(morph(morph(solid, w, h, thin, false), w, h, thin, true), w, h, thin + 1, true);
  const loose = new Uint8Array(n);
  for (let p = 0; p < n; p++) loose[p] = solid[p] && !keep[p];
  const L = components(loose, w, h), gone = new Uint8Array(n);
  for (let p = 0; p < n; p++) { const c = L.parts[L.label[p]]; if (c && Math.max(c.x1 - c.x0, c.y1 - c.y0) + 1 >= hair) gone[p] = 1; }
  const edge = morph(gone, w, h, 2, true);
  for (let p = 0; p < n; p++) if (gone[p] || (edge[p] && any[p] && !solid[p])) { d.fill(0, p * 4, p * 4 + 4); any[p] = 0; hairline++; }
  // specks: pieces under 2% of the biggest piece
  const C = components(any, w, h), big = Math.max(0, ...C.parts.slice(1).map((c) => c.area));
  for (let p = 0; p < n; p++) { const c = C.parts[C.label[p]]; if (c && c.area < big * 0.02) { d.fill(0, p * 4, p * 4 + 4); specks++; } }
  return { img: { w, h, data: d }, keyed, specks, hairline };
}

function trim(img) {
  const { w, h, data } = img; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error("the picture is empty after cleaning");
  const out = blank(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = 0; y < out.h; y++) out.data.set(data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * out.w * 4);
  return { img: out, x0, y0 };
}

/* Step 2. Scaling, down only (an enlarged part goes soft, so the source has to be big enough): an area average with
 * premultiplied alpha, so a see-through edge never darkens the colors beside it. */
function resize(img, W, H) {
  const { w, h, data } = img;
  if (W > w || H > h) throw new Error(`can't enlarge ${w}x${h} to ${W}x${H}: the source needs more pixels per KU`);
  if (W === w && H === h) return { w, h, data: new Uint8ClampedArray(data) };
  const pre = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) { const a = data[i + 3] / 255; pre[i] = data[i] * a; pre[i + 1] = data[i + 1] * a; pre[i + 2] = data[i + 2] * a; pre[i + 3] = data[i + 3]; }
  const spans = (n, N) => Array.from({ length: N }, (_, X) => {
    const a = (X * n) / N, b = ((X + 1) * n) / N, out = [];
    for (let x = Math.floor(a); x < Math.min(n, Math.ceil(b)); x++) out.push([x, (Math.min(b, x + 1) - Math.max(a, x)) / (b - a)]);
    return out;
  });
  const sx = spans(w, W), sy = spans(h, H), mid = new Float32Array(W * h * 4), out = new Float32Array(W * H * 4);
  for (let y = 0; y < h; y++) for (let X = 0; X < W; X++) for (const [x, k] of sx[X]) for (let c = 0; c < 4; c++) mid[(y * W + X) * 4 + c] += pre[(y * w + x) * 4 + c] * k;
  for (let Y = 0; Y < H; Y++) for (const [y, k] of sy[Y]) for (let X = 0; X < W; X++) for (let c = 0; c < 4; c++) out[(Y * W + X) * 4 + c] += mid[(y * W + X) * 4 + c] * k;
  const res = blank(W, H);
  for (let i = 0; i < W * H * 4; i += 4) {
    const a = out[i + 3];
    if (a < 0.5) continue;
    const u = 255 / a; res.data[i] = out[i] * u; res.data[i + 1] = out[i + 1] * u; res.data[i + 2] = out[i + 2] * u; res.data[i + 3] = a;
  }
  return res;
}

/* Where a cut part sits in its frame: its box in KU and in the manifest's units. A drive sits on the ground, so its
 * frame starts at the bottom of the picture whatever the recipe says (K2: one ground line). */
function place(part, trimmed, kit) {
  const f = kit.pxPerKU / part.ruler, W = Math.max(1, Math.round(trimmed.img.w * f)), H = Math.max(1, Math.round(trimmed.img.h * f));
  const oy = part.family === "drive" ? trimmed.y0 + trimmed.img.h : part.origin[1];
  const boxKU = [(trimmed.x0 - part.origin[0]) / part.ruler, (trimmed.y0 - oy) / part.ruler, W / kit.pxPerKU, H / kit.pxPerKU];
  return { W, H, boxKU, box: boxKU.map((v) => round(v * kit.ku)) };
}
const round = (v, k = 4) => Math.round(v * 10 ** k) / 10 ** k;
const unit = (p, kit) => [round(p[0] * kit.ku), round(p[1] * kit.ku), p[2] || 0];

/* Step 4. Swatches (K6): the share of solid pixels within `near` (OKLab) of a kit swatch. */
function swatchShare(img, swatches, near) {
  const labs = swatches.map((s) => oklab(...unhex(s.hex || s))); let n = 0, ok = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 200) continue;
    n++; const c = oklab(img.data[i], img.data[i + 1], img.data[i + 2]);
    if (labs.some((q) => dist(c, q) <= near)) ok++;
  }
  return n ? ok / n : 1;
}
/* Line weights (K8), measured, never redrawn. Ink is any solid pixel at or under `inkL` lightness. Outer: from each
 * edge pixel, the ink straight inward. Inner: ink runs with solid fill on both ends, each pixel's thinner way (across
 * or down), up to 2 KU (thicker is a dark area, not a line). Medians in KU. */
function lineWeights(img, pxPerKU, inkL = 0.3) {
  const { w, h, data } = img, solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] >= 128;
  const ink = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) { const i = p * 4; ink[p] = data[i + 3] >= 128 && oklab(data[i], data[i + 1], data[i + 2])[0] <= inkL; }
  const outer = [], cap = Math.ceil(pxPerKU * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (solid(x - dx, y - dy)) continue;
      let k = 0; while (k < cap && solid(x + dx * k, y + dy * k) && ink[(y + dy * k) * w + x + dx * k]) k++;
      if (k) outer.push(k);
    }
  }
  const runs = (along) => {
    const r = new Float32Array(w * h).fill(Infinity), n = along ? w : h, lines = along ? h : w;
    for (let L = 0; L < lines; L++) for (let i = 0; i < n; ) {
      const at = (j) => (along ? L * w + j : j * w + L);
      if (!ink[at(i)]) { i++; continue; }
      let j = i; while (j < n && ink[at(j)]) j++;
      const xy = (k) => (along ? [k, L] : [L, k]);
      if (i > 0 && j < n && solid(...xy(i - 1)) && solid(...xy(j))) for (let k = i; k < j; k++) r[at(k)] = j - i;
      i = j;
    }
    return r;
  };
  const across = runs(true), down = runs(false), inner = [];
  for (let p = 0; p < w * h; p++) { const t = Math.min(across[p], down[p]); if (t <= pxPerKU * 2) inner.push(t); }
  const med = (a) => { if (!a.length) return null; a.sort((p, q) => p - q); return round(a[a.length >> 1] / pxPerKU, 2); };
  return { outer: med(outer), inner: med(inner) };
}

/* Step 5. Paint by mask (K12): flat magenta panels become 2–3 exact gray levels in their own layer (shadow, base, light:
 * 85, 170, 255 for three), see-through in the main picture, so the game fills each level with a paint's own shade
 * under the ink. The magenta tint on the panels' soft edges is taken out. Null when there's no magenta. */
function paintLevels(img, levels = 3) {
  const { w, h, data } = img, n = w * h, panel = new Uint8Array(n), Ls = [];
  for (let p = 0; p < n; p++) {
    const i = p * 4; if (data[i + 3] < 128) continue;
    const c = oklab(data[i], data[i + 1], data[i + 2]);
    if (isMagenta(c)) { panel[p] = 1; Ls.push(c[0]); }
  }
  let solid = 0; for (let p = 0; p < n; p++) if (data[p * 4 + 3] >= 128) solid++;
  if (Ls.length < solid * 0.005) return null;
  const centers = kmeans(Ls.map((v) => [v, 0, 0]), levels).map((c) => c[0]).sort((a, b) => a - b);
  const main = { w, h, data: new Uint8ClampedArray(data) }, paint = blank(w, h);
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (panel[p]) {
      const L = oklab(data[i], data[i + 1], data[i + 2])[0];
      let k = 0; centers.forEach((c, j) => { if (Math.abs(L - c) < Math.abs(L - centers[k])) k = j; });
      const g = Math.round((255 * (k + 1)) / levels);
      paint.data[i] = paint.data[i + 1] = paint.data[i + 2] = g; paint.data[i + 3] = 255;
      main.data.fill(0, i, i + 4);
    } else if (data[i + 3] && isMagenta(oklab(data[i], data[i + 1], data[i + 2]), MAGENTA.fringe)) {
      const v = Math.round(255 * Math.min(1, Math.max(0, oklab(data[i], data[i + 1], data[i + 2])[0])) ** 2.2); // the same lightness, no tint
      main.data[i] = main.data[i + 1] = main.data[i + 2] = v;
    }
  }
  return { main, paint, share: round(Ls.length / solid, 3), centers: centers.map((c) => round(c, 3)) };
}

// k-means in OKLab-like points, started from lightness quantiles so it gives the same answer every time
function kmeans(pts, k, iters = 25) {
  const sorted = pts.slice().sort((a, b) => a[0] - b[0]);
  let c = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) * sorted.length) / k)].slice());
  for (let it = 0; it < iters; it++) {
    const sum = c.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < k; i++) { const e = (p[0] - c[i][0]) ** 2 + (p[1] - c[i][1]) ** 2 + (p[2] - c[i][2]) ** 2; if (e < bd) { bd = e; bi = i; } }
      const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    c = sum.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : c[i]));
  }
  return c;
}
// the master's swatches: k-means over its solid pixels, the same number from each master part, as sRGB colors
function measureSwatches(imgs, k = 16, each = 9000) {
  const pts = [], rgb = [];
  for (const img of imgs) {
    const idx = [];
    for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] >= 200) idx.push(i);
    for (let j = 0; j < each && idx.length; j++) { const i = idx[Math.floor((j * idx.length) / each)]; const c = [img.data[i], img.data[i + 1], img.data[i + 2]]; rgb.push(c); pts.push(oklab(...c)); }
  }
  const centers = kmeans(pts, k), sums = centers.map(() => [0, 0, 0, 0]);
  pts.forEach((p, j) => { let bi = 0; centers.forEach((q, i) => { if (dist(p, q) < dist(p, centers[bi])) bi = i; }); const s = sums[bi]; s[0] += rgb[j][0]; s[1] += rgb[j][1]; s[2] += rgb[j][2]; s[3]++; });
  return sums.filter((s) => s[3]).map((s) => hex([s[0] / s[3], s[1] / s[3], s[2] / s[3]])).sort((a, b) => oklab(...unhex(a))[0] - oklab(...unhex(b))[0]);
}

// JSON as people read it: objects broken into lines down to `levels` deep, everything deeper on one line
function pretty(v, levels, pad = "") {
  const inline = (x) => (Array.isArray(x) ? "[" + x.map(inline).join(", ") + "]" : x && typeof x === "object" ? "{ " + Object.entries(x).map(([k, y]) => JSON.stringify(k) + ": " + inline(y)).join(", ") + " }" : JSON.stringify(x));
  if (!v || typeof v !== "object" || Array.isArray(v) || levels <= 0) return inline(v);
  return "{\n" + Object.entries(v).map(([k, y]) => pad + " " + JSON.stringify(k) + ": " + pretty(y, levels - 1, pad + " ")).join(",\n") + "\n" + pad + "}";
}

// ---- files ------------------------------------------------------------------------------------------------------
let FF = null;
const ffmpeg = () => FF || (FF = require("./media.js").FF);
function run(args, input) {
  const r = spawnSync(ffmpeg(), ["-hide_banner", "-nostdin", "-v", "error", ...args], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error("ffmpeg failed: " + String(r.stderr).trim().split("\n").slice(-2).join(" | "));
  return r.stdout;
}
function readPicture(file) {
  const buf = fs.readFileSync(file), { w, h } = /\.webp$/i.test(file) ? webpSize(buf) : pngSize(buf);
  const data = run(["-i", file, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"]);
  if (data.length !== w * h * 4) throw new Error(`${file}: expected ${w}x${h}`);
  return { w, h, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
}
function writeWebp(img, file, lossless) {
  const codec = lossless ? ["-lossless", "1", "-compression_level", "6"] : ["-quality", "90", "-compression_level", "6"];
  run(["-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${img.w}x${img.h}`, "-i", "pipe:0", "-c:v", "libwebp", ...codec, "-frames:v", "1", file], Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length));
}
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 16);
const familyOf = (key, kit) => Object.keys(kit.families).find((f) => new RegExp(kit.families[f].keys).test(key));

/* One part through every step. Writes to `dir` (a temp folder on --dry). Returns what the manifest and report need. */
function cutPart(key, part, kit, dir) {
  const family = familyOf(key, kit), src = readPicture(path.resolve(SRC, part.src));
  const cleaned = clean(src, { key: part.key, hair: Math.round(part.ruler * 2) });
  const trimmed = trim(cleaned.img), at = place({ ...part, family }, trimmed, kit);
  let img = resize(trimmed.img, at.W, at.H), levels = null;
  if (part.paint) { levels = paintLevels(img, part.paint === true ? 3 : part.paint); if (levels) img = levels.main; }
  const file = path.join(dir, part.out);
  writeWebp(img, file, false);
  let paintFile = null;
  if (levels) { paintFile = path.join(dir, part.out.replace(/\.webp$/, "_paint.webp")); writeWebp(levels.paint, paintFile, true); }
  const shipped = readPicture(file), lines = lineWeights(shipped, kit.pxPerKU, kit.lines?.inkL ?? 0.3);
  return { key, family, part, at, file, paintFile, levels, shipped, lines, specks: cleaned.specks, hairline: cleaned.hairline, keyed: cleaned.keyed };
}

function manifestEntry(c, kit, old = {}) {
  const s = Object.fromEntries(Object.entries(c.part.sockets || {}).map(([n, p]) => [n, unit(p, kit)]));
  const e = { src: c.part.out, box: c.at.box };
  if (c.part.tint) e.tint = true;
  const fam = c.family, P = (n) => s[n] && s[n].slice(0, 2); // a missing socket is reported by checks(), not thrown here
  const pivot = fam === "drive" ? P("mount") : fam === "hull" ? P("shoulder") && s.seat && [...P("shoulder"), s.seat[1]] : fam === "pilot" ? P("eye") : c.part.pivot && unit(c.part.pivot, kit).slice(0, 2);
  if (pivot) e.pivot = pivot;
  e.sockets = s;
  if (c.paintFile) { e.paint = path.basename(c.paintFile); e.levels = c.levels.centers.length; }
  return { ...Object.fromEntries(Object.entries(old).filter(([k]) => !["src", "box", "pivot", "tint", "sockets", "paint", "levels"].includes(k))), ...e };
}

function checks(c, kit) {
  const fam = kit.families[c.family], share = kit.swatches?.length ? round(swatchShare(c.shipped, kit.swatches, kit.near), 4) : null;
  const inRange = (v, r) => v == null || !r || (v >= r[0] && v <= r[1]);
  const problems = [];
  if (!fam) problems.push("no family matches this key");
  for (const n of fam?.sockets || []) if (!c.part.sockets?.[n]) problems.push(`no "${n}" socket`);
  if (share != null && !fam?.exempt && share < kit.share) problems.push(`only ${(share * 100).toFixed(1)}% of pixels near a kit swatch (K6 wants ${kit.share * 100}%)`);
  if (!inRange(c.lines.outer, kit.lines?.outer)) problems.push(`outer lines ${c.lines.outer} KU, outside ${kit.lines.outer.join("–")} (K8)`);
  if (!inRange(c.lines.inner, kit.lines?.inner)) problems.push(`inner lines ${c.lines.inner} KU, outside ${kit.lines.inner.join("–")} (K8)`);
  return { share, problems };
}

function sheet(cuts, kit, man, out) { // every part with its sockets, then the master put together (a picture to look at)
  const pad = 24, row = cuts.map((c) => c.shipped), W = row.reduce((s, i) => s + i.w + pad, pad), H = Math.max(...row.map((i) => i.h)) + pad * 2;
  const master = kit.master, mw = Math.round(kit.pxPerKU * 170), mh = Math.round(kit.pxPerKU * 125);
  const img = blank(W + mw + pad, Math.max(H, mh + pad * 2));
  for (let i = 0; i < img.data.length; i += 4) img.data.set([238, 236, 230, 255], i);
  const paste = (p, ox, oy) => { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const X = Math.round(ox + x), Y = Math.round(oy + y); if (X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue;
    const i = (y * p.w + x) * 4, j = (Y * img.w + X) * 4, a = p.data[i + 3] / 255;
    for (let k = 0; k < 3; k++) img.data[j + k] = img.data[j + k] * (1 - a) + p.data[i + k] * a;
  } };
  const mark = (x, y, col) => { for (let d = -9; d <= 9; d++) for (const [X, Y] of [[x + d, y], [x, y + d], [x + d, y + 1], [x + 1, y + d]]) { const j = (Math.round(Y) * img.w + Math.round(X)) * 4; if (X >= 0 && Y >= 0 && X < img.w && Y < img.h) img.data.set(col, j); } };
  const k = kit.pxPerKU / kit.ku; let x = pad;
  const cols = { mount: [220, 40, 40], drive_mount: [220, 40, 40], seat: [40, 150, 60], shoulder: [30, 90, 220], sensor_mount: [0, 170, 190], plate: [200, 120, 0], flair: [150, 60, 200], eye: [0, 0, 0], grip: [30, 90, 220], tip: [220, 40, 40], base: [0, 170, 190] };
  for (const c of cuts) {
    const e = man.parts[c.key], ox = x - e.box[0] * k, oy = pad - e.box[1] * k;
    paste(c.shipped, x, pad);
    for (const [n, p] of Object.entries(e.sockets)) mark(ox + p[0] * k, oy + p[1] * k, cols[n] || [0, 0, 0]);
    x += c.shipped.w + pad;
  }
  // the master: drive on the ground, hull and pilot at the drive's mount, the tool at the shoulder (the arm left to code)
  const by = (key) => cuts.find((c) => c.key === key), gx = x + mw * 0.4, gy = pad + mh;
  const drive = man.parts[master.drive], hull = man.parts.hull, pilot = man.parts.pilot, tool = man.parts[master.tool];
  if (by(master.drive) && by("hull") && by("pilot") && by(master.tool)) {
    const at = (e, ox, oy) => [ox + e.box[0] * k, oy + e.box[1] * k];
    const mx = gx + drive.sockets.mount[0] * k, my = gy + drive.sockets.mount[1] * k;
    const tx = mx + hull.sockets.shoulder[0] * k + 0.3 * k, ty = my + hull.sockets.shoulder[1] * k;
    paste(by(master.drive).shipped, ...at(drive, gx, gy));
    paste(by("hull").shipped, ...at(hull, mx, my)); paste(by("pilot").shipped, ...at(pilot, mx, my));
    paste(by(master.tool).shipped, ...at(tool, tx, ty));
    for (let X = x; X < x + mw; X++) img.data.set([60, 60, 60], (gy * img.w + X) * 4);
  }
  writeWebpOrPng(img, out);
}
function writeWebpOrPng(img, out) { run(["-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${img.w}x${img.h}`, "-i", "pipe:0", "-frames:v", "1", out], Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length)); }

function main(argv) {
  const o = { keys: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry") o.dry = true; else if (a === "--freeze") o.freeze = true; else if (a === "--sheet") o.sheet = argv[++i];
    else if (a === "--try") o.try = argv[++i]; else if (a === "--ruler") o.ruler = parseFloat(argv[++i]); else if (a === "--out") o.out = argv[++i]; else if (a === "--key") o.key = argv[++i];
    else if (a.startsWith("--")) { console.log("Unknown option " + a); return 2; } else o.keys.push(a);
  }
  if (!ffmpeg()) { console.log("ffmpeg not found. Install it (winget install Gyan.FFmpeg) or set FFMPEG to its path."); return 1; }
  const kitFile = path.join(PACK, "kit.json"), kit = JSON.parse(fs.readFileSync(kitFile, "utf8"));
  if (o.try) return tryOne(o, kit);
  if (!fs.existsSync(SRC)) { console.log(`The sources aren't here: ${SRC} (set KIT_SRC).`); return 1; }
  const keys = o.keys.length ? o.keys : Object.keys(kit.parts);
  for (const k of keys) if (!kit.parts[k]) { console.log(`${k} isn't in kit.json's parts.`); return 2; }
  const dir = o.dry ? fs.mkdtempSync(path.join(require("os").tmpdir(), "kit-")) : PACK;
  const cuts = keys.map((k) => { process.stdout.write(`${k}… `); const c = cutPart(k, kit.parts[k], kit, dir); console.log(`${c.at.W}x${c.at.H}`); return c; });

  if (o.freeze) {
    const masters = [kit.master.drive, "hull", "pilot", kit.master.tool];
    const missing = masters.filter((k) => !cuts.find((c) => c.key === k));
    if (missing.length) { console.log(`--freeze needs the whole master: also cut ${missing.join(", ")}.`); return 2; }
    const ms = masters.map((k) => cuts.find((c) => c.key === k));
    kit.swatches = measureSwatches(ms.map((c) => c.shipped), kit.swatchCount || 16);
    const span = (vals) => [Math.floor(Math.min(...vals) * 0.75 * 20) / 20, Math.ceil(Math.max(...vals) * 1.25 * 20) / 20];
    kit.lines = { ...kit.lines, outer: span(ms.map((c) => c.lines.outer)), inner: span(ms.map((c) => c.lines.inner)) };
    if (!o.dry) fs.writeFileSync(kitFile, pretty(kit, 3) + "\n");
    console.log(`Froze ${kit.swatches.length} swatches, outer lines ${kit.lines.outer.join("–")} KU, inner ${kit.lines.inner.join("–")} KU.`);
  }

  const manFile = path.join(PACK, "manifest.json"), man = JSON.parse(fs.readFileSync(manFile, "utf8"));
  const repFile = path.join(PACK, "kit-report.json"), rep = fs.existsSync(repFile) ? JSON.parse(fs.readFileSync(repFile, "utf8")) : { parts: {} };
  let bad = 0;
  for (const c of cuts) {
    man.parts[c.key] = manifestEntry(c, kit, man.parts[c.key]);
    const { share, problems } = checks(c, kit);
    rep.parts[c.key] = {
      file: c.part.out, sha: sha(c.file), w: c.at.W, h: c.at.H, share, outer: c.lines.outer, inner: c.lines.inner,
      cleaned: { specks: c.specks, hairline: c.hairline, keyed: c.keyed },
      ...(c.paintFile ? { paint: { file: path.basename(c.paintFile), sha: sha(c.paintFile), share: c.levels.share, levels: c.levels.centers } } : {}),
      problems,
    };
    const f = kit.families[c.family]?.exempt && share != null ? ` (not counted: ${kit.families[c.family].exempt})` : "";
    console.log(`${c.key.padEnd(7)} ${c.part.out.padEnd(18)} swatches ${share == null ? "–" : (share * 100).toFixed(1) + "%"}${f}, lines ${c.lines.outer}/${c.lines.inner} KU, cleaned ${c.specks + c.hairline} px${c.levels ? `, paint ${c.levels.centers.length} levels on ${(c.levels.share * 100).toFixed(0)}%` : ""}${problems.length ? "\n   ✗ " + problems.join("\n   ✗ ") : " ✓"}`);
    bad += problems.length;
  }
  if (o.sheet) sheet(cuts, kit, man, o.sheet);
  if (!o.dry) {
    rep.kit = { ku: kit.ku, pxPerKU: kit.pxPerKU };
    fs.writeFileSync(manFile, pretty(man, 2) + "\n");
    fs.writeFileSync(repFile, pretty(rep, 3) + "\n");
  }
  console.log(bad ? `${bad} problem${bad > 1 ? "s" : ""}: fix the art (or the recipe), never the numbers.` : `Every part passes${o.dry ? " (nothing written: --dry)" : ""}.`);
  return bad ? 1 : 0;
}

function tryOne(o, kit) {
  if (!o.ruler || !o.out) { console.log("--try needs --ruler <source px per KU> and --out <dir>."); return 2; }
  fs.mkdirSync(o.out, { recursive: true });
  const part = { src: path.resolve(o.try), out: path.basename(o.try).replace(/\.\w+$/, ".webp"), ruler: o.ruler, origin: [0, 0], key: o.key, paint: true };
  const c = cutPart("try", part, kit, o.out), share = kit.swatches?.length ? swatchShare(c.shipped, kit.swatches, kit.near) : null;
  console.log(`${c.file}: ${c.at.W}x${c.at.H}, cleaned ${c.specks + c.hairline} px${c.keyed ? `, keyed ${c.keyed}` : ""}, lines ${c.lines.outer}/${c.lines.inner} KU, swatches ${share == null ? "–" : (share * 100).toFixed(1) + "%"}${c.levels ? `, paint ${c.levels.centers.length} levels on ${(c.levels.share * 100).toFixed(0)}% (${c.levels.centers.join(", ")})` : ", no magenta panels"}`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { pretty, oklab, hex, unhex, isMagenta, pngSize, webpSize, morph, components, clean, trim, resize, place, swatchShare, lineWeights, paintLevels, kmeans, measureSwatches, familyOf, manifestEntry, MAGENTA };
