/*
 * Robots drawn from the kit (KIT-1, docs/bot-arena-design-plan.md sections 2, 4 and Appendix B; rules K1–K14, Y1–Y11).
 * Engine.drawBot calls it where it draws an art pack's hull and pilot: each part goes where its sockets say, the hull
 * takes the robot's paint (its paint layer's levels filled with the paint's shades, or, on a hull that has none yet,
 * its gray picture mapped onto them), then the finish, the decal and number at the plate, and the sensor module at the
 * sensor mount (drawn in code from the kit's swatches until ART-3 draws them, K14). Looks never change a fight (Y1):
 * nothing here is read by Engine.simulate or Arena2.simulate.
 * UMD: the layout is pure and tested in Node (test/robotkit.test.js); the drawing runs only in a browser.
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
  function painted(entry, look) {
    if (!ready(entry.img) || (entry.paintImg && !ready(entry.paintImg))) return null;
    const levels = entry.levels === 2 ? 2 : 3, pat = entry.paintImg ? look.pattern || 0 : 0;
    const spot = pat && look.decal > 0 && entry.sockets && entry.sockets.plate ? (look.num != null ? 2 : 1) : 0;
    return remember([idOf(entry), look.main, look.finish, pat, pat ? look.trim : "", spot].join("|"), () => {
      const img = entry.img, [w, h] = sizeOf(img), c = canvas(w, h), g = c.getContext("2d", { willReadFrequently: true }), sh = levelShades(look.main, levels);
      let mask = img;
      if (entry.paintImg) {
        const p = canvas(w, h), pg = p.getContext("2d", { willReadFrequently: true });
        pg.drawImage(entry.paintImg, 0, 0, w, h);
        const d = pg.getImageData(0, 0, w, h), px = d.data;
        let pm = null;
        if (pat) {
          const b = paintBox(entry, px, w, h), m = canvas(w, h), mg = m.getContext("2d", { willReadFrequently: true });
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
        g.putImageData(d, 0, 0); mg.putImageData(md, 0, 0); mask = m;
      } else { g.drawImage(img, 0, 0); mask = null; }
      if (mask) finishPass(c, mask, look.finish);
      return c;
    });
  }
  // Draw a part at its box in the current frame (s = the robot's size). Without a look, today's multiply tint stays
  // (the game passes no look until STY-1 and BA-1). Returns false while the picture is loading.
  function drawPart(ctx, entry, s, look, artPart) {
    if (!look) return artPart();
    const c = painted(entry, look);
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
  // brain lights)
  const DECAL_AT = [0.72, 0.24];
  function codeMarks(ctx, look, x, y, w, h, s, dir) {
    if (look.decal > 0) decal(ctx, look.decal, x + w * DECAL_AT[0], y + h * DECAL_AT[1], 0.11 * s, hex(look.trim));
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

  return { layout, lookIn, levelShades, levelOf, rampColor, DECALS, PATTERNS: 8, hex, isBrowser, pattern, painted, drawPart, decal, number, plate, codeTorso, codeMarks, sensor, clear };
});
