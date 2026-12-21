/*
 * Robots drawn from the kit (KIT-1, docs/bot-arena-design-plan.md sections 2, 4 and Appendix B; rules K1–K14, Y1–Y11).
 * Engine.drawBot calls it where it draws an art pack's hull and pilot: each part goes where its sockets say, the hull
 * takes the robot's paint (its paint layer's levels filled with the paint's shades, or, on a hull that has none yet,
 * its gray picture mapped onto them), then the finish, the decal and number at the plate, and the sensor module at the
 * sensor mount (drawn in code from the kit's swatches until ART-3 draws them, K14). Looks never change a fight (Y1):
 * nothing here is read by Engine.simulate or Arena2.simulate.
 * Session 3 adds the joints and poses (keyframe tracks: idle, strikes, recoil, the KO, victory poses, entrances), Volt's
 * eye moods and the damage stages placed from the match's seed.
 * UMD: the layout, poses and damage stages are pure and tested in Node (test/robotkit.test.js); the drawing runs only
 * in a browser.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./paintshop.js"));
  else root.RobotKit = factory(root.Paintshop);
})(typeof self !== "undefined" ? self : this, function (Paintshop) {
  "use strict";

  // The kit's own swatches for pieces drawn in code (measured from the master in kit.json; K14)
  const INK = "#191310", STEEL_D = "#3f3835", STEEL = "#746863", STEEL_L = "#b3afac", BRASS = "#bb7b44", GLASS = ["#a7f1f4", "#1d8fd6", "#2a6876"];

  const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  /* Where each piece's frame starts and where the sockets are, in robot units from the ground under the robot (y up is
   * negative, facing right). parts: the art pack's parts with their sockets. Null when the kit can't build this robot. */
  function layout(parts, bot) {
    const drive = parts && parts["body." + bot.body], hull = parts && parts.hull, pilot = parts && parts.pilot;
    const ds = drive && drive.sockets, hs = hull && hull.sockets, ps = pilot && pilot.sockets;
    if (!ds || !ds.mount || !hs || !hs.drive_mount || !hs.seat || !ps || !ps.seat) return null;
    const hullAt = sub(ds.mount, hs.drive_mount), pilotAt = sub(add(hullAt, hs.seat), ps.seat), at = (n) => (hs[n] ? add(hullAt, hs[n]) : null);
    return { hull: hullAt, pilot: pilotAt, seatY: hullAt[1] + hs.seat[1], shoulder: at("shoulder"), sensor: at("sensor_mount"), plate: at("plate"), flair: at("flair"), eye: ps.eye ? add(pilotAt, ps.eye) : null };
  }
  // A look from drawBot's option: a look code, or a look object whose drawn slots are in range (the sheet leaves out the
  // number to show a decal alone); anything else is no look
  const inRange = (v, k) => { const slot = Paintshop.SLOTS.find((x) => x.k === k); return Number.isInteger(v[k]) && v[k] >= 0 && v[k] < slot.list.length; };
  const lookIn = (v) => (typeof v === "string" ? Paintshop.parse(v) : v && typeof v === "object" && ["main", "trim", "finish", "decal"].every((k) => inRange(v, k)) ? v : null);
  // The paint's three shades in level order (dark to light) for a part with `levels` paint levels
  const levelShades = (paint, levels) => { const s = Paintshop.shades(paint); return levels === 2 ? [s.shadow, s.base] : [s.shadow, s.base, s.light]; };
  // A paint layer's gray value (85, 170, 255 for three levels; 128, 255 for two) as a level index
  const levelOf = (gray, levels) => Math.min(levels - 1, Math.max(0, Math.round((gray * levels) / 255) - 1));
  // A gray template's lightness (0-1) mapped onto the shades: ink stays ink, the rest runs shadow → base → light
  function rampColor(v, sh) {
    if (v < 0.22) return null;
    const t = Math.min(1, (v - 0.22) / 0.7), seg = t < 0.5 ? [sh[0], sh[1], t / 0.5] : [sh[1], sh[2] || sh[1], (t - 0.5) / 0.5];
    return [0, 1, 2].map((i) => Math.round(seg[0][i] + (seg[1][i] - seg[0][i]) * seg[2]));
  }

  // ---- browser only ------------------------------------------------------------------------------------------------
  const isBrowser = typeof document !== "undefined";
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const ready = (img) => !!img && (img.getContext ? img.width > 0 : img.complete && img.naturalWidth > 0);
  const sizeOf = (img) => [img.naturalWidth || img.width, img.naturalHeight || img.height];
  // Baked parts, by part and look: a capped cache, so a long tournament doesn't keep every robot's pictures
  const CAP = 48, baked = new Map(), ids = new WeakMap();
  let nextId = 1;
  const idOf = (o) => { let v = ids.get(o); if (!v) { v = nextId++; ids.set(o, v); } return v; };
  function remember(key, make) {
    let v = baked.get(key);
    if (v) { baked.delete(key); baked.set(key, v); return v; }
    v = make(); baked.set(key, v);
    while (baked.size > CAP) baked.delete(baked.keys().next().value);
    return v;
  }
  const clear = () => baked.clear();

  /* The 8 patterns (Paintshop's order: the Racer's liveries, then chevron) as shapes in a box, facing right (the front
   * is x0 + w). Filled in the current fillStyle. They sit mostly in the top half, where the code look's panel doesn't
   * cover them; on kit art the box is the paint panels' own. */
  function pattern(ctx, kind, x0, y0, w, h) {
    const x1 = x0 + w, y1 = y0 + h, X = (u) => x0 + u * w, Y = (v) => y0 + v * h;
    ctx.beginPath();
    if (kind === 1) ctx.rect(x0, Y(0.18), w, h * 0.17); // stripe
    else if (kind === 2) { ctx.rect(x0, Y(0.12), w, h * 0.09); ctx.rect(x0, Y(0.29), w, h * 0.09); } // twin stripes
    else if (kind === 3) { // flames from the front, licking back
      const L = [0.78, 0.56, 0.9, 0.6];
      ctx.moveTo(x1, y0);
      L.forEach((l, k) => { const ya = Y(k / 4), yb = Y((k + 1) / 4), ym = (ya + yb) / 2; ctx.quadraticCurveTo(x1 - w * l * 0.45, ya - h * 0.02, x1 - w * l, ym - h * 0.05); ctx.quadraticCurveTo(x1 - w * l * 0.4, ym + h * 0.03, x1 - w * 0.16, yb); });
      ctx.lineTo(x1, y1); ctx.closePath();
    } else if (kind === 4) { const c = h * 0.15; for (let i = 0; x0 + i * c < x1; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) ctx.rect(x0 + i * c, Y(0.07) + j * c, c, c); } // checkers
    else if (kind === 5) { const m = 0.3; [[0, m - 0.12], [0.42, m - 0.22], [0.52, m + 0.04], [1, m - 0.06], [1, m + 0.12], [0.56, m + 0.26], [0.46, m], [0, m + 0.08]].forEach(([u, v], i) => (i ? ctx.lineTo(X(u), Y(v)) : ctx.moveTo(X(u), Y(v)))); ctx.closePath(); } // lightning
    else if (kind === 6) { const r = h * 0.06, n = Math.max(3, Math.round(w / (h * 0.22))); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const cx = X((i + 0.25 + (j % 2) * 0.5) / n), cy = Y((j + 0.5) / 4); ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2); } } // dots
    else if (kind === 7) { const t = w * 0.07, d = w * 0.09, hh = h * 0.2, yc = Y(0.3); [0.3, 0.55, 0.8].forEach((u) => { const cx = X(u); ctx.moveTo(cx - d, yc - hh); ctx.lineTo(cx - d + t, yc - hh); ctx.lineTo(cx + t, yc); ctx.lineTo(cx - d + t, yc + hh); ctx.lineTo(cx - d, yc + hh); ctx.lineTo(cx, yc); ctx.closePath(); }); } // chevron
    else return false;
    ctx.fill();
    return true;
  }
  // The box a part's paint panels fill, from its paint layer (once per part)
  const boxes = new WeakMap();
  function paintBox(entry, data, w, h) {
    let b = boxes.get(entry);
    if (b) return b;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    b = x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    boxes.set(entry, b);
    return b;
  }

  // The finish, as a light pass over the painted pixels only (mask), drawn the way the style draws shine: gloss is
  // light along the top with two hard-edged streaks, metallic is light and dark bands on a slant. Flat has none.
  function finishPass(c, mask, kind) {
    if (!kind) return;
    const w = c.width, h = c.height, f = canvas(w, h), g = f.getContext("2d");
    if (kind === 1) {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(255,255,255,.42)"); gr.addColorStop(0.4, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.save(); g.translate(w * 0.3, 0); g.transform(1, 0, -0.45, 1, 0, 0); g.fillStyle = "rgba(255,255,255,.5)";
      g.fillRect(0, 0, w * 0.075, h); g.fillRect(w * 0.105, 0, w * 0.025, h); g.restore();
    } else {
      const gr = g.createLinearGradient(0, 0, w, h * 0.5);
      [[0, "rgba(255,255,255,.08)"], [0.12, "rgba(255,255,255,.5)"], [0.2, "rgba(255,255,255,0)"], [0.36, "rgba(0,0,0,.3)"], [0.48, "rgba(0,0,0,0)"], [0.6, "rgba(255,255,255,.42)"], [0.68, "rgba(255,255,255,0)"], [0.84, "rgba(0,0,0,.26)"], [1, "rgba(255,255,255,.12)"]].forEach(([o, col]) => gr.addColorStop(o, col));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0, w, h);
    const x = c.getContext("2d"); x.globalCompositeOperation = "source-atop"; x.drawImage(f, 0, 0); x.globalCompositeOperation = "source-over";
  }

  /* A part painted for a look. With a paint layer (a hull with magenta panels, cut by scripts/kit-parts.js): each level
   * filled with the paint's shade under the picture, and the pattern in the trim's shade at the same level, so it keeps
   * the panel's shading. Without one (a gray template with `tint`, like B's hull today): the picture's lightness mapped
   * onto the shades, so white, black and silver read as paints too, and no pattern until the hull has panels (ART-3).
   * Null until loaded. */
  function painted(entry, look, wear) {
    if (!ready(entry.img) || (entry.paintImg && !ready(entry.paintImg))) return null;
    const levels = entry.levels === 2 ? 2 : 3, pat = entry.paintImg ? look.pattern || 0 : 0;
    const spot = pat && look.decal > 0 && entry.sockets && entry.sockets.plate ? (look.num != null ? 2 : 1) : 0;
    const worn = wear && wear.marks.length ? wear.seed + "." + wear.marks.length : "";
    return remember([idOf(entry), look.main, look.finish, pat, pat ? look.trim : "", spot, worn].join("|"), () => {
      const img = entry.img, [w, h] = sizeOf(img), c = canvas(w, h), g = c.getContext("2d", { willReadFrequently: true }), sh = levelShades(look.main, levels);
      let mask = img, box = { x: 0, y: 0, w, h };
      if (entry.paintImg) {
        const p = canvas(w, h), pg = p.getContext("2d", { willReadFrequently: true });
        pg.drawImage(entry.paintImg, 0, 0, w, h);
        const d = pg.getImageData(0, 0, w, h), px = d.data;
        let pm = null;
        box = paintBox(entry, px, w, h);
        if (pat) {
          const b = box, m = canvas(w, h), mg = m.getContext("2d", { willReadFrequently: true });
          mg.fillStyle = "#fff"; pattern(mg, pat, b.x, b.y, b.w, b.h);
          if (spot) { // a plain patch under the decal, which is in the trim paint too (plate() puts it 0.1 to the left of a number)
            const bx = entry.box, k = w / bx[2], pl = entry.sockets.plate, cx = (pl[0] - (spot === 2 ? 0.1 : 0) - bx[0]) * k, cy = (pl[1] - bx[1]) * (h / bx[3]);
            mg.globalCompositeOperation = "destination-out"; mg.beginPath(); mg.arc(cx, cy, 0.085 * 1.45 * k, 0, Math.PI * 2); mg.fill();
          }
          pm = mg.getImageData(0, 0, w, h).data;
        }
        const tsh = pat ? levelShades(look.trim, levels) : null;
        for (let i = 0; i < px.length; i += 4) { if (!px[i + 3]) continue; const q = (pm && pm[i + 3] > 127 ? tsh : sh)[levelOf(px[i], levels)]; px[i] = q[0]; px[i + 1] = q[1]; px[i + 2] = q[2]; }
        pg.putImageData(d, 0, 0);
        g.drawImage(p, 0, 0); finishPass(c, p, look.finish); g.drawImage(img, 0, 0); mask = null;
      } else if (entry.tint) {
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h), px = d.data, m = canvas(w, h), mg = m.getContext("2d"), md = mg.createImageData(w, h);
        for (let i = 0; i < px.length; i += 4) {
          if (!px[i + 3]) continue;
          const q = rampColor((0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255, sh);
          if (q) { px[i] = q[0]; px[i + 1] = q[1]; px[i + 2] = q[2]; md.data[i + 3] = px[i + 3]; } // the finish shines on paint, never on ink
        }
        g.putImageData(d, 0, 0); mg.putImageData(md, 0, 0); mask = m; box = paintBox(entry, md.data, w, h);
      } else { g.drawImage(img, 0, 0); mask = null; }
      if (mask) finishPass(c, mask, look.finish);
      if (worn) { // on the hull's side below the seat line (Volt covers the cockpit), sized by the whole hull, only where it's drawn
        const seat = entry.sockets && entry.sockets.seat, top = seat ? Math.max(box.y, ((seat[1] - entry.box[1]) / entry.box[3]) * h) : box.y;
        g.globalCompositeOperation = "source-atop"; scars(g, wear.marks, box.x, top, box.w, box.y + box.h - top, box.h); g.globalCompositeOperation = "source-over";
      }
      return c;
    });
  }
  // Draw a part at its box in the current frame (s = the robot's size). Without a look, today's multiply tint stays
  // (the game passes no look until STY-1 and BA-1). wear (wearAt) adds its marks. Returns false while the picture loads.
  function drawPart(ctx, entry, s, look, artPart, wear) {
    if (!look) return artPart();
    const c = painted(entry, look, wear);
    if (!c) return false;
    const b = entry.box; ctx.drawImage(c, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
    return true;
  }

  // ---- decals and numbers (Y4: color, then outline, then detail; K9: readable details at least 8 KU) ---------------
  function star(ctx, n, r1, r2, a0 = -Math.PI / 2) { ctx.beginPath(); for (let k = 0; k < n * 2; k++) { const r = k % 2 ? r2 : r1, a = a0 + (k * Math.PI) / n; k ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); }
  const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  // a wrench's head: a round head with its jaw open away from the handle (dir), at c with radius r
  function wrenchHead(ctx, c, r, dir, jaw) {
    const al = Math.asin(jaw / r), a0 = dir + al, a1 = dir - al + Math.PI * 2, D = r * Math.cos(al) + 0.04, dx = Math.cos(dir) * D, dy = Math.sin(dir) * D;
    ctx.beginPath(); ctx.arc(c[0], c[1], r, a0, a1);
    const p1 = [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r], p0 = [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r];
    ctx.lineTo(p1[0] - dx, p1[1] - dy); ctx.lineTo(p0[0] - dx, p0[1] - dy); ctx.closePath();
  }
  /* Each decal as shapes in a box from -1 to 1, drawn in order: "fill" is filled with the decal's color and outlined in
   * ink, "line" is a stroke in its color with an ink edge, "ink" a thin ink detail line. Every gap between pieces is
   * wider than two outlines, so a decal in a dark trim keeps its shape. */
  const DECALS = [
    null, // None
    [["fill", (c) => poly(c, [[0.22, -1], [-0.62, 0.12], [-0.06, 0.12], [-0.3, 1], [0.62, -0.18], [0.06, -0.18]])]], // Bolt
    [["fill", (c) => { c.beginPath(); for (let k = 0; k < 16; k++) { const r = k % 2 ? 0.74 : 1, a0 = (k * Math.PI) / 8 - Math.PI / 16, a1 = a0 + Math.PI / 8; c.arc(0, 0, r, a0, a1); } c.closePath(); c.moveTo(0.36, 0); c.arc(0, 0, 0.36, 0, Math.PI * 2, true); }]], // Gear
    [["fill", (c) => star(c, 5, 1, 0.45)]], // Star
    [["fill", (c) => { const u = Math.SQRT1_2, w = 0.17; c.beginPath(); c.moveTo(-0.35 + u * w, -0.35 - u * w); c.lineTo(0.72 + u * w, 0.72 - u * w); c.arc(0.72, 0.72, w, -Math.PI / 4, (3 * Math.PI) / 4); c.lineTo(-0.35 - u * w, -0.35 + u * w); c.closePath(); }],
     ["fill", (c) => wrenchHead(c, [-0.42, -0.42], 0.5, (5 * Math.PI) / 4, 0.19)]], // Wrench
    [["line", (c) => { c.beginPath(); for (const k of [-0.25, 0.25]) { c.moveTo(-0.5, k); c.lineTo(-0.92, k); c.moveTo(0.5, k); c.lineTo(0.92, k); c.moveTo(k, -0.5); c.lineTo(k, -0.92); c.moveTo(k, 0.5); c.lineTo(k, 0.92); } }], ["fill", (c) => { c.beginPath(); c.rect(-0.55, -0.55, 1.1, 1.1); }], ["ink", (c) => { c.beginPath(); c.arc(-0.25, -0.25, 0.1, 0, Math.PI * 2); }]], // Circuit
    [["fill", (c) => { c.beginPath(); c.moveTo(-0.95, 0.15); c.quadraticCurveTo(-0.6, -0.95, 0.95, -0.75); c.quadraticCurveTo(0.7, -0.4, 0.3, -0.35); c.quadraticCurveTo(0.75, -0.15, 0.6, 0.15); c.quadraticCurveTo(0.2, 0.15, 0.05, 0.1); c.quadraticCurveTo(0.35, 0.45, 0.1, 0.7); c.quadraticCurveTo(-0.5, 0.6, -0.95, 0.15); c.closePath(); }]], // Wing
    [["fill", (c) => { c.beginPath(); c.ellipse(0, 0.42, 0.48, 0.4, 0, 0, Math.PI * 2); for (const [x, y] of [[-0.76, -0.22], [-0.29, -0.7], [0.29, -0.7], [0.76, -0.22]]) { c.moveTo(x + 0.2, y); c.ellipse(x, y, 0.2, 0.26, 0, 0, Math.PI * 2); } }]], // Paw
    [["fill", (c) => { c.beginPath(); c.moveTo(0, 0.95); c.bezierCurveTo(-1.3, 0.05, -0.6, -1.05, 0, -0.35); c.bezierCurveTo(0.6, -1.05, 1.3, 0.05, 0, 0.95); c.closePath(); }]], // Heart
    [["fill", (c) => poly(c, [[-0.9, 0.7], [-0.9, -0.55], [-0.45, -0.05], [0, -0.8], [0.45, -0.05], [0.9, -0.55], [0.9, 0.7]])]], // Crown
    [["fill", (c) => { c.beginPath(); c.moveTo(-0.85, 0.85); c.quadraticCurveTo(-0.95, -0.75, 0.9, -0.9); c.quadraticCurveTo(0.75, 0.9, -0.85, 0.85); c.closePath(); }], ["ink", (c) => { c.beginPath(); c.moveTo(-0.7, 0.7); c.quadraticCurveTo(-0.1, 0.1, 0.55, -0.55); }]], // Leaf
    [["fill", (c) => { c.beginPath(); c.moveTo(-1, 0.85); c.bezierCurveTo(-0.95, -0.3, -0.4, -0.92, 0.25, -0.92); c.bezierCurveTo(0.85, -0.92, 1.05, -0.4, 0.8, -0.05); c.bezierCurveTo(0.62, 0.18, 0.28, 0.05, 0.32, -0.28); c.bezierCurveTo(-0.05, -0.1, 0.0, 0.5, 1, 0.5); c.lineTo(1, 0.85); c.closePath(); }]], // Wave
    [["line", (c) => { c.beginPath(); for (const a of [0, Math.PI / 3, -Math.PI / 3]) { c.moveTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95); c.ellipse(0, 0, 0.95, 0.32, a, 0, Math.PI * 2); } }], ["fill", (c) => { c.beginPath(); c.arc(0, 0, 0.2, 0, Math.PI * 2); }]], // Atom
    [["fill", (c) => { c.beginPath(); c.moveTo(-1, 0); c.quadraticCurveTo(0, -1, 1, 0); c.quadraticCurveTo(0, 1, -1, 0); c.closePath(); c.moveTo(0.44, 0); c.arc(0, 0, 0.44, 0, Math.PI * 2, true); }], ["fill", (c) => { c.beginPath(); c.arc(0, 0, 0.2, 0, Math.PI * 2); }]], // Sentinel's eye (earned)
  ];
  function decal(ctx, i, x, y, r, fill) {
    const d = DECALS[i]; if (!d) return false;
    ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
    const lw = Math.max(0.09, 1.4 / r); ctx.lineJoin = "round"; ctx.lineCap = "round"; // an outline of at least 1.4 px
    for (const [kind, path] of d) {
      path(ctx);
      if (kind === "fill") { ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = fill; ctx.fill("evenodd"); }
      else if (kind === "line") { ctx.lineWidth = 0.2 + lw * 2; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 0.2; ctx.strokeStyle = fill; ctx.stroke(); }
      else { ctx.lineWidth = lw * 1.4; ctx.strokeStyle = INK; ctx.stroke(); }
    }
    ctx.restore();
    return true;
  }
  // The robot's number in the code font, light with an ink edge so it reads on every paint (size = its height in px).
  // dir undoes the robot's mirror, so it never reads backwards.
  function number(ctx, n, x, y, size, dir) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.font = `700 ${Math.round(size)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round"; ctx.lineWidth = Math.max(1.5, size * 0.24); ctx.strokeStyle = INK; ctx.strokeText(String(n), 0, size * 0.05);
    ctx.fillStyle = "#f4f1ea"; ctx.fillText(String(n), 0, size * 0.05);
    ctx.restore();
  }
  // The decal and number on the hull's plate (x, y in the current frame)
  function plate(ctx, look, x, y, s, dir) {
    const has = look.decal > 0;
    if (has) decal(ctx, look.decal, x - (look.num != null ? 0.1 * s : 0), y, 0.085 * s, hex(look.trim));
    if (look.num != null) number(ctx, look.num, x + (has ? 0.09 * s : 0), y, 0.19 * s, dir);
  }

  /* The code look (Y11: Simple graphics, the offline copy, a robot without kit art) wears the style too: the torso in
   * the paint's shades with the pattern and finish inside it and a trim band along the bottom, so the trim always shows.
   * (x, y, w, h, r) is the torso's rounded box; the caller strokes the outline after. */
  function codeTorso(ctx, look, x, y, w, h, r, s) {
    const sh = Paintshop.shades(look.main), tr = Paintshop.shades(look.trim), css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
    const grad = (p) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, css(p.light)); g.addColorStop(0.55, css(p.base)); g.addColorStop(1, css(p.shadow)); return g; };
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.fillStyle = grad(sh); ctx.fill(); ctx.clip();
    ctx.fillStyle = grad(tr);
    if (look.pattern) {
      ctx.save();
      if (look.decal > 0) { const [cx, cy] = DECAL_AT; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.moveTo(x + w * cx + 0.16 * s, y + h * cy); ctx.arc(x + w * cx, y + h * cy, 0.16 * s, 0, Math.PI * 2); ctx.clip("evenodd"); } // a plain patch under the decal
      pattern(ctx, look.pattern, x, y, w, h);
      ctx.restore();
    }
    ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    if (look.finish === 1) { // gloss: light along the top and two hard streaks
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "rgba(255,255,255,.38)"); g.addColorStop(0.4, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.translate(x + w * 0.3, y); ctx.transform(1, 0, -0.45, 1, 0, 0); ctx.fillStyle = "rgba(255,255,255,.42)"; ctx.fillRect(0, 0, w * 0.075, h); ctx.fillRect(w * 0.105, 0, w * 0.025, h);
    } else if (look.finish === 2) { // metallic: light and dark bands on a slant
      const g = ctx.createLinearGradient(x, y, x + w, y + h * 0.5);
      [[0, "rgba(255,255,255,.08)"], [0.12, "rgba(255,255,255,.45)"], [0.2, "rgba(255,255,255,0)"], [0.36, "rgba(0,0,0,.26)"], [0.48, "rgba(0,0,0,0)"], [0.6, "rgba(255,255,255,.38)"], [0.68, "rgba(255,255,255,0)"], [0.84, "rgba(0,0,0,.22)"], [1, "rgba(255,255,255,.1)"]].forEach(([o, col]) => g.addColorStop(o, col));
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }
  // The code look's decal (upper front, DECAL_AT in the torso's box) and number (on its dark panel, in front of the
  // brain lights). off: the plate around the decal has popped off (the knockout), leaving bare steel.
  const DECAL_AT = [0.72, 0.24];
  function codeMarks(ctx, look, x, y, w, h, s, dir, off) {
    if (off) bare(ctx, x + w * DECAL_AT[0], y + h * DECAL_AT[1], s);
    else if (look.decal > 0) decal(ctx, look.decal, x + w * DECAL_AT[0], y + h * DECAL_AT[1], 0.11 * s, hex(look.trim));
    if (look.num != null) number(ctx, look.num, x + w * 0.76, y + h * 0.62, 0.24 * s, dir);
  }

  const hex = (p) => Paintshop.PAINTS[p].hex;

  // ---- sensor modules on the sensor mount, in code until ART-3 (glass is the kit's one accent, K6) -----------------
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function glass(ctx, x, y, r, blink) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, GLASS[0]); g.addColorStop(0.55, GLASS[1]); g.addColorStop(1, GLASS[2]);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, blink); ctx.translate(-x, -y);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  /* The robot's sensor as a module standing on (x, y), the mount. Returns where its lens or emitter is, for the fight's
   * sense effects. o.blink squashes the lens (0-1). sensor: Classic's 0-3, then New rules' 4 (Infrared). */
  function sensor(ctx, kind, x, y, s, t, o = {}) {
    const u = 0.13 * s, blink = o.blink == null ? 1 : o.blink; // big enough to tell apart at 5 m (K9)
    ctx.save(); ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, s * 0.03);
    ctx.fillStyle = STEEL; rr(ctx, x - 0.45 * u, y - 0.5 * u, 0.9 * u, 0.55 * u, 0.15 * u); ctx.fill(); ctx.stroke(); // the collar (K5)
    let lens;
    if (kind === 1) { // ultrasonic: two round transducers
      ctx.fillStyle = STEEL_D; rr(ctx, x - 1.2 * u, y - 2.1 * u, 2.2 * u, 1.65 * u, 0.35 * u); ctx.fill(); ctx.stroke();
      for (const dy of [-1.65, -0.95]) { ctx.fillStyle = STEEL_L; ctx.beginPath(); ctx.arc(x + 0.55 * u, y + dy * u, 0.42 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + 0.55 * u, y + dy * u, 0.22 * u, 0, Math.PI * 2); ctx.fill(); }
      lens = [x + 0.8 * u, y - 1.3 * u];
    } else if (kind === 2) { // touch: whiskers that feel ahead
      ctx.fillStyle = STEEL_D; rr(ctx, x - 0.8 * u, y - 1.3 * u, 1.5 * u, 0.85 * u, 0.3 * u); ctx.fill(); ctx.stroke();
      ctx.lineWidth = Math.max(1, s * 0.018);
      [-0.3, 0, 0.3].forEach((a, k) => {
        const wig = Math.sin(t * 6 + k) * 0.25 * u, ex = x + 2.6 * u, ey = y - 0.9 * u + a * 3 * u + wig;
        ctx.beginPath(); ctx.moveTo(x + 0.6 * u, y - 0.9 * u); ctx.quadraticCurveTo(x + 1.6 * u, y - 0.9 * u + a * 1.2 * u, ex, ey); ctx.stroke();
        ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(ex, ey, 0.16 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      lens = [x + 1.6 * u, y - 0.9 * u];
    } else if (kind === 3) { // lidar: a turret that spins, with its laser sliding across
      ctx.fillStyle = STEEL; rr(ctx, x - 0.18 * u, y - 1.2 * u, 0.36 * u, 0.8 * u, 0.1 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = STEEL_D; rr(ctx, x - 1 * u, y - 2.2 * u, 2 * u, 1.05 * u, 0.4 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; rr(ctx, x - 0.8 * u, y - 1.95 * u, 1.6 * u, 0.5 * u, 0.2 * u); ctx.fill();
      const lx = x + Math.sin(t * 3) * 0.6 * u;
      ctx.fillStyle = blink < 1 ? "#7a2b2b" : "#ff5d5d"; ctx.beginPath(); ctx.arc(lx, y - 1.7 * u, 0.17 * u, 0, Math.PI * 2); ctx.fill();
      lens = [x + 0.7 * u, y - 1.7 * u];
    } else if (kind === 4) { // infrared: a dark red window and an emitter
      ctx.fillStyle = STEEL_D; rr(ctx, x - 1 * u, y - 1.9 * u, 1.9 * u, 1.45 * u, 0.3 * u); ctx.fill(); ctx.stroke();
      const g = ctx.createLinearGradient(0, y - 1.7 * u, 0, y - 0.7 * u); g.addColorStop(0, "#6a1f2a"); g.addColorStop(1, "#2a0b10");
      ctx.fillStyle = g; rr(ctx, x - 0.1 * u, y - 1.65 * u, 0.85 * u, 0.95 * u, 0.2 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = blink < 1 ? "#5a1d1d" : "#ff6b5a"; ctx.beginPath(); ctx.arc(x + 0.32 * u, y - 1.18 * u, 0.15 * u, 0, Math.PI * 2); ctx.fill();
      lens = [x + 0.6 * u, y - 1.18 * u];
    } else { // camera: a box with one round lens
      ctx.fillStyle = STEEL_D; rr(ctx, x - 1.1 * u, y - 1.95 * u, 2 * u, 1.5 * u, 0.3 * u); ctx.fill(); ctx.stroke();
      glass(ctx, x + 0.5 * u, y - 1.2 * u, 0.55 * u, blink);
      lens = [x + 0.5 * u, y - 1.2 * u];
    }
    ctx.restore();
    return lens;
  }

  // ---- joints and poses (Appendix B): short keyframe tracks with easing, pure, so Node tests them ------------------
  /* A pose is a set of joint values; drawBot applies them when o.joints is passed (the game passes none until MOM-1).
   * dx, dy: the whole robot moved (robot units; dx along its facing, dy negative is up); tilt: the whole robot rocked on
   * the ground (radians, forward is positive); squash: its height (1 = none); turn: a turntable spin; bob: the hull on
   * its drive; lean: the upper body around the hull's base; head: Volt in its seat (the code look's head on its neck);
   * arm; reach (0 rest, 1 a full lunge, below 0 a bent arm); hammer, clamp, flip: the tools' own joints; roll: how far
   * the wheels have turned; step and phase: the legs' stride and where they are in it; mood: Volt's eye. */
  const HIT = [0.2, 0.34, 0.22, 0.24, 0.3, 0.22, 0.26]; // battle.js's moment each tool connects (the test keeps them equal)
  const REST = { dx: 0, dy: 0, tilt: 0, squash: 1, turn: 0, bob: 0, lean: 0, head: 0, arm: 0.11, reach: 0, hammer: -0.5, clamp: 0, flip: 0.3, step: 0, phase: 0 };
  const MOODS = ["determined", "wince", "happy", "dizzy"];
  const EASE = { lin: (u) => u, in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), io: (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)) };
  const TAU = Math.PI * 2;
  /* A track: len (seconds), loop or not; keys [time, joints, ease of the move into them] ("rest" = every joint the track
   * moves back to rest, except turn, which keeps its whole turns); waves [joint, size, cycles, phase, from, to] added on
   * top (fading over 0.15 s at the ends of a window shorter than the track); mood [[time, mood]]. Each joint eases
   * between its own keys and starts at rest; a joint's phase is also moved by dx, so legs step as far as they go. */
  const T = {
    idle: { len: 2.4, loop: true, keys: [[0, { step: 0.3, phase: 0 }], [2.4, { step: 0.3, phase: 2 * TAU }, "lin"]], waves: [["bob", 0.025, 1, 0], ["arm", 0.05, 1, 1.2], ["head", 0.04, 1, 2.2]] },
    recoil: { len: 0.55, keys: [[0.09, { dx: -0.14, tilt: -0.1, lean: -0.16, head: -0.22, arm: 0.35 }, "out"], [0.55, "rest", "io"]], mood: [[0, "wince"], [0.42, null]] },
    // knocked back, slumps forward with a thud, then the count-out: a twitch and a try at getting up
    ko: { len: 2.4, keys: [[0.3, { dx: -0.2, tilt: -0.14, lean: -0.16, head: -0.3, arm: 0.5 }, "out"], [0.6, { squash: 1 }], [0.75, { dx: -0.25, tilt: 0, lean: 0.2, head: 0.5, arm: 1.15, bob: 0.03, squash: 0.93 }, "in"], [0.9, { squash: 1 }, "out"],
      [1.25, { head: 0.5, arm: 1.15 }], [1.35, { head: 0.3, arm: 0.85 }, "out"], [1.5, { head: 0.5, arm: 1.15 }, "in"], [1.8, { lean: 0.2, head: 0.5 }], [2.05, { lean: 0.08, head: 0.2, arm: 0.9 }], [2.35, { lean: 0.22, head: 0.52, arm: 1.2 }, "in"]], mood: [[0, "wince"], [0.3, "dizzy"]] },
    // Paintshop's victory poses, in its order: Arms up, Spin, Bow, Flex, Dance, Salute (2.5 s, MOM-1's winner pose)
    victory: [
      { len: 2.5, keys: [[0.3, { arm: -1.15, lean: -0.08, head: -0.1, dy: -0.12 }, "out"], [0.5, { dy: 0 }, "in"], [2.1, { arm: -1.15, lean: -0.08, head: -0.1 }], [2.5, "rest"]], waves: [["arm", 0.22, 4, 0, 0.4, 2.1], ["bob", 0.03, 8, 0, 0.4, 2.1]], mood: [[0, "happy"]] },
      { len: 2.5, keys: [[0.15, { squash: 0.9 }, "out"], [0.3, { squash: 1.04, dy: 0, turn: 0 }], [0.65, { dy: -0.3 }, "out"], [1, { dy: 0 }, "in"], [1, { turn: TAU }], [1.08, { squash: 0.88 }, "out"], [1.1, { arm: 0.11 }], [1.25, { squash: 1 }], [1.45, { arm: -1 }, "out"], [2.1, { arm: -1 }], [2.5, "rest"]], mood: [[0, "happy"]] },
      { len: 2.5, keys: [[0.5, { lean: 0.2, head: 0.5, arm: 0.95, dx: 0.04 }], [1.5, { lean: 0.2, head: 0.5, arm: 0.95 }], [1.9, { lean: -0.06, head: -0.08, arm: -0.7 }, "out"], [2.5, "rest"]], mood: [[0, "happy"]] },
      { len: 2.5, keys: [[0.35, { arm: -1.45, reach: -0.35, lean: -0.1, squash: 1.04 }, "out"], [2.1, { arm: -1.45, reach: -0.35, lean: -0.1, squash: 1.04 }], [2.5, "rest"]], waves: [["reach", 0.18, 3, 0, 0.45, 2], ["tilt", 0.03, 3, 1.5, 0.45, 2]], mood: [[0, "determined"], [1.2, "happy"]] },
      { len: 2.5, keys: [[0.25, { arm: -0.55 }, "out"], [2.2, { arm: -0.55 }], [2.5, "rest"]], waves: [["tilt", 0.09, 4, 0, 0.1, 2.3], ["bob", 0.045, 8, 0, 0.1, 2.3], ["arm", 0.5, 4, 1.57, 0.25, 2.2], ["head", 0.12, 4, 3.14, 0.1, 2.3], ["lean", 0.08, 4, 3.14, 0.1, 2.3]], mood: [[0, "happy"]] },
      { len: 2.5, keys: [[0.4, { arm: -1.9, reach: -0.45, lean: -0.05, head: -0.06 }, "out"], [1.9, { arm: -1.9, reach: -0.45, lean: -0.05, head: -0.06 }], [2.5, "rest"]], mood: [[0, "determined"]] },
    ],
    // Paintshop's entrances, in its order: Roll in, Wave, Spin, Hop (the walk-out, from the tunnel behind the robot)
    entrance: [
      { len: 2.2, keys: [[0, { dx: -2.6, step: 1 }], [0.35, { tilt: 0.07 }, "out"], [1.25, { tilt: 0.02 }], [1.45, { step: 1 }], [1.5, { dx: 0 }, "out"], [1.7, { step: 0, tilt: -0.06 }, "out"], [2.05, { tilt: 0 }]], mood: [[0, "determined"]] },
      { len: 2.6, keys: [[0, { dx: -2.2, step: 1 }], [1.1, { step: 1 }], [1.2, { dx: 0, arm: 0.11, lean: 0 }, "out"], [1.35, { step: 0 }], [1.45, { arm: -1.3, lean: -0.05 }, "out"], [2.3, { arm: -1.3, lean: -0.05 }], [2.6, { arm: 0.11, lean: 0 }]], waves: [["arm", 0.35, 3, 0, 1.5, 2.3], ["head", 0.08, 3, 1.57, 1.5, 2.3]], mood: [[0, "determined"], [1.3, "happy"]] },
      { len: 2.2, keys: [[0, { dx: -2.4, step: 1 }], [1.45, { dx: 0, turn: 2 * TAU, step: 1, squash: 1 }, "out"], [1.55, { squash: 0.92, step: 0 }, "out"], [1.75, { squash: 1 }]], mood: [[0, "happy"]] },
      { len: 2, keys: [[0, { dx: -2.4 }], [0.22, { dy: -0.3 }, "out"], [0.45, { dy: 0, squash: 1 }, "in"], [0.52, { squash: 0.88 }, "out"], [0.6, { squash: 1 }], [0.82, { dy: -0.3 }, "out"], [1.05, { dy: 0, squash: 1 }, "in"], [1.12, { squash: 0.88 }, "out"], [1.2, { squash: 1 }], [1.45, { dy: -0.36 }, "out"], [1.7, { dy: 0, squash: 1 }, "in"], [1.7, { dx: 0 }, "lin"], [1.78, { squash: 0.85 }, "out"], [1.92, { squash: 1 }]], mood: [[0, "happy"]] },
    ],
  };
  /* The strike for a tool: a wind-up (the hammer goes up over its head, the gripper opens), the hit at battle.js's
   * moment, a short hold, then back to rest; legs stay planted. A lunge is the same strike while rushing in and back
   * (legs step, then plant for the hit). */
  function strike(tool, lunge) {
    const h = HIT[tool] ?? 0.24, w = tool === 1 ? 0.16 : h * 0.45, end = h + 0.5;
    const back = { reach: tool === 1 ? -0.25 : -0.1, lean: -0.1, head: -0.1, tilt: -0.02 }, hit = { reach: 1, lean: 0.14, head: 0.12, tilt: 0.04 };
    if (tool === 1) { back.hammer = -2.1; hit.hammer = 0.7; }
    if (tool === 0) { back.clamp = -0.4; hit.clamp = 1; }
    if (tool === 3) hit.flip = -1.1;
    const keys = [[w, back, "out"], [h, hit, tool === 1 ? "in" : "out"], [h + 0.08, hit, "lin"], [end, "rest"]];
    if (lunge) keys.push([0.06, { step: 1 }], [h * 0.8, { step: 1 }], [h, { dx: 0.45, step: 0 }, "out"], [h + 0.08, { dx: 0.45 }], [h + 0.2, { step: 1 }]);
    return { len: end, keys, mood: [[0, "determined"]] };
  }
  const compiled = new Map();
  function compile(track) {
    let c = compiled.get(track);
    if (c) return c;
    const used = new Set(), keys = track.keys.slice().sort((a, b) => a[0] - b[0]);
    keys.forEach(([, v]) => v !== "rest" && Object.keys(v).forEach((k) => used.add(k)));
    c = {};
    for (const k of used) {
      const list = [];
      for (const [t, v, e] of keys) { const val = v === "rest" ? (k === "turn" ? null : REST[k]) : v[k]; if (val != null) list.push([t, val, EASE[e || "io"]]); }
      if (list[0][0] > 0) list.unshift([0, REST[k], EASE.lin]);
      c[k] = list;
    }
    compiled.set(track, c);
    return c;
  }
  function value(list, t) {
    if (t <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++) { const [t1, v1, e] = list[i], [t0, v0] = list[i - 1]; if (t < t1) return v0 + (v1 - v0) * e((t - t0) / (t1 - t0)); }
    return list[list.length - 1][1];
  }
  const tools = new Map();
  function trackOf(kind, o = {}) {
    if (kind === "strike" || kind === "lunge") { const key = kind + (o.tool | 0); if (!tools.has(key)) tools.set(key, strike(o.tool | 0, kind === "lunge")); return tools.get(key); }
    if (kind === "victory" || kind === "entrance") return T[kind][o.which | 0] || T[kind][0];
    return T[kind] || T.idle;
  }
  const poseLength = (kind, o) => trackOf(kind, o).len;
  // The joints at t seconds into a pose (o.tool for a strike or lunge, o.which for a victory pose or entrance)
  function poseAt(kind, t, o = {}) {
    const tr = trackOf(kind, o), c = compile(tr), j = { ...REST, mood: null };
    t = tr.loop ? ((t % tr.len) + tr.len) % tr.len : Math.min(tr.len, Math.max(0, t));
    for (const k in c) j[k] = value(c[k], t);
    for (const [k, a, n, ph, t0 = 0, t1 = tr.len] of tr.waves || []) {
      if (t < t0 || t > t1) continue;
      const env = t0 === 0 && t1 === tr.len ? 1 : Math.min(1, (t - t0) / 0.15, (t1 - t) / 0.15);
      j[k] += a * env * Math.sin((TAU * n * (t - t0)) / (t1 - t0) + ph);
    }
    for (const [mt, m] of tr.mood || []) if (t >= mt) j.mood = m;
    j.roll = j.dx; j.phase += j.dx * 6; // wheels turn and legs stride as far as the robot goes
    return j;
  }

  // ---- damage stages (MOM-1): at the brain's own rule lines, health below 75, 50 and 25 ---------------------------
  /* Stage 1 scorch and dents, 2 a sparking joint, 3 smoke and a wince, 4 (the knockout) a paint plate pops off. The
   * marks are placed from the match's seed, so the board and every device show the same ones, and each stage keeps the
   * marks before it. hp is the share of health left (0-1). */
  const WEAR_AT = [75, 50, 25];
  const wearStage = (hp) => (hp <= 0 ? 4 : WEAR_AT.filter((v) => hp < v / 100).length);
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } // mulberry32
  function wearAt(seed, hp) {
    const stage = wearStage(hp), r = rng(seed), marks = [];
    for (let k = 0; k < 7; k++) marks.push({ kind: k % 3 === 1 ? "dent" : "scorch", x: 0.12 + r() * 0.76, y: 0.18 + r() * 0.64, r: 0.07 + r() * 0.06, a: r() * Math.PI });
    return { stage, seed: seed >>> 0, marks: marks.slice(0, [0, 3, 5, 7, 7][stage]), spark: stage >= 2, smoke: stage >= 3, wince: stage >= 3, plateOff: stage >= 4 };
  }
  // Where the popped plate is, s seconds after the knockout: up and back for 0.8 s, spinning, then lying on the ground
  // (u: 0-1 of the flight; x back from the plate, in robot units; lift: the arc above the straight line to the ground)
  const FLIGHT = 0.8;
  function plateFlight(since) { const u = Math.min(1, Math.max(0, since / FLIGHT)); return { u, x: -1.3 * u, lift: 0.55 * 4 * u * (1 - u), a: 7 * u, landed: u >= 1 }; }

  // ---- moods and damage, drawn (browser) ----------------------------------------------------------------------------
  /* Volt's eye moods on the porthole's glass (section 2: drawn in code, since there's no expression sheet): dark glass
   * with a bright sign, readable from the back row. The glass's middle and size from the eye socket, in robot units,
   * measured on pilot_volt.webp. */
  const EYE = [0.024, -0.019, 0.09, 0.125];
  function mood(ctx, kind, ex, ey, s, t) {
    if (!MOODS.includes(kind)) return;
    const cx = ex + EYE[0] * s, cy = ey + EYE[1] * s, rx = EYE[2] * s, ry = EYE[3] * s, lw = Math.max(1.5, rx * 0.3);
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.clip();
    const g = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 0, cx, cy, ry); g.addColorStop(0, "#1d5f86"); g.addColorStop(1, "#0b2532");
    ctx.fillStyle = g; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const sign = () => {
      ctx.beginPath();
      if (kind === "happy") ctx.arc(cx, cy + ry * 0.3, rx * 0.55, Math.PI * 1.12, Math.PI * 1.88); // a smiling eye
      else if (kind === "wince") { ctx.moveTo(cx - rx * 0.45, cy - ry * 0.32); ctx.lineTo(cx + rx * 0.35, cy); ctx.lineTo(cx - rx * 0.45, cy + ry * 0.32); } // squeezed shut
      else if (kind === "dizzy") for (let a = 0; a < 4 * Math.PI; a += 0.3) { const r = rx * (0.06 + a * 0.05), b = a + t * 6; ctx[a ? "lineTo" : "moveTo"](cx + Math.cos(b) * r, cy + Math.sin(b) * r * 1.2); }
      else { ctx.moveTo(cx - rx * 0.6, cy - ry * 0.42); ctx.lineTo(cx + rx * 0.6, cy - ry * 0.12); } // determined: a low, slanted brow over the pupil
    };
    ctx.strokeStyle = "rgba(167,241,244,.3)"; ctx.lineWidth = lw * 2.2; sign(); ctx.stroke(); // the glow, drawn wider and faint (no blur)
    ctx.strokeStyle = GLASS[0]; ctx.lineWidth = lw; sign(); ctx.stroke();
    if (kind === "determined") { ctx.fillStyle = GLASS[0]; ctx.beginPath(); ctx.arc(cx + rx * 0.12, cy + ry * 0.18, rx * 0.36, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // Scorch marks and dents placed in a box (x, y, w, h) and sized by size: soot fading out, and a dent's dark upper wall
  // and lit lower rim (the style's light comes from the upper left)
  function scars(ctx, marks, x, y, w, h, size = h) {
    for (const m of marks) {
      const cx = x + m.x * w, cy = y + m.y * h, r = m.r * size;
      if (m.kind === "scorch") {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.5);
        g.addColorStop(0, "rgba(25,19,16,.85)"); g.addColorStop(0.45, "rgba(25,19,16,.5)"); g.addColorStop(1, "rgba(25,19,16,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.5, r * 1.1, m.a, 0, TAU); ctx.fill();
      } else {
        ctx.lineCap = "round"; ctx.lineWidth = Math.max(1, r * 0.3);
        ctx.strokeStyle = "rgba(25,19,16,.75)"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, Math.PI * 0.95, Math.PI * 1.75); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, -Math.PI * 0.05, Math.PI * 0.75); ctx.stroke();
      }
    }
  }
  // A sparking joint: a few sparks that change 12 times a second and skip some, the same on every screen at the same
  // moment (no Math.random), added with lighter and a gradient glow (Appendix B: never shadowBlur)
  function spark(ctx, x, y, s, t, seed) {
    const r = rng((seed ^ Math.imul(Math.floor(t * 12) + 1, 2654435761)) >>> 0);
    if (r() < 0.35) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    const g = ctx.createRadialGradient(x, y, 0, x, y, 0.16 * s); g.addColorStop(0, "rgba(255,210,63,.55)"); g.addColorStop(1, "rgba(255,210,63,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 0.16 * s, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.022);
    for (let k = 0; k < 4; k++) { const a = r() * TAU, l = (0.08 + r() * 0.14) * s; ctx.strokeStyle = k % 2 ? "#fff6c8" : "#ffd23f"; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    ctx.restore();
  }
  // Smoke from the hull: four puffs rising, growing, drifting back and fading, round every 1.6 s
  function smoke(ctx, x, y, s, t, seed) {
    ctx.save(); ctx.fillStyle = "#9a9396"; // light enough to read against the dark arena
    for (let k = 0; k < 4; k++) {
      const u = (t / 1.6 + k / 4 + (seed % 97) / 97) % 1;
      ctx.globalAlpha = 0.55 * (1 - u) * Math.min(1, u * 6);
      ctx.beginPath(); ctx.arc(x - u * 0.2 * s + Math.sin(u * 5 + k) * 0.06 * s, y - u * 0.9 * s, (0.06 + u * 0.16) * s, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // The plate: the robot's decal and number on a panel in its main paint. bare() is the steel left behind, with bolts.
  const PLATE = [0.21, 0.12];
  function plateShape(ctx, look, x, y, s, dir, code) {
    const w = PLATE[0] * s, h = PLATE[1] * s, p = Paintshop.shades(look.main);
    ctx.fillStyle = `rgb(${p.base})`; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, s * 0.03);
    rr(ctx, x - w, y - h, w * 2, h * 2, 0.04 * s); ctx.fill(); ctx.stroke();
    if (code) { if (look.decal > 0) decal(ctx, look.decal, x, y, 0.085 * s, hex(look.trim)); } else plate(ctx, look, x, y, s, dir);
  }
  function bare(ctx, x, y, s) {
    const w = PLATE[0] * s, h = PLATE[1] * s;
    ctx.save(); ctx.fillStyle = STEEL_D; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, s * 0.03);
    rr(ctx, x - w, y - h, w * 2, h * 2, 0.04 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = STEEL_L; for (const [u, v] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) { ctx.beginPath(); ctx.arc(x + u * w, y + v * h, 0.022 * s, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // The plate in flight from (x0, y0) to the ground at gy, then lying there; in the caller's frame (dir = facing)
  function flyingPlate(ctx, look, x0, y0, gy, s, dir, since, code) {
    const f = plateFlight(since), x = x0 + dir * f.x * s, y = y0 + (gy - 0.03 * s - y0) * f.u * f.u - f.lift * s;
    ctx.save(); ctx.translate(x, y);
    if (f.landed) ctx.scale(1, 0.4); else ctx.rotate(-dir * f.a);
    ctx.scale(dir, 1); plateShape(ctx, look, 0, 0, s, dir, code);
    ctx.restore();
  }

  return {
    layout, lookIn, levelShades, levelOf, rampColor, DECALS, PATTERNS: 8, hex, isBrowser, pattern, painted, drawPart, decal, number, plate, codeTorso, codeMarks, sensor, clear,
    HIT, REST, MOODS, POSES: { victory: T.victory.length, entrance: T.entrance.length }, poseAt, poseLength, WEAR_AT, wearStage, wearAt, plateFlight, EYE, mood, scars, spark, smoke, bare, flyingPlate,
  };
});
