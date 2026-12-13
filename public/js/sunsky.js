/*
 * The sky and the hidden rooftop, drawn for lesson E5's simulator and the Power Lab's solar bench and rooftop mission
 * (PWR-2). UMD: the geometry (where the sunlight comes from, the shadows on the roof) is pure and tested in
 * power.test.js; the drawing only runs in the browser. power.js decides every number; this only draws them.
 *
 * The sky band looks south from the roof, so east is on the left and west on the right: compass direction runs left to
 * right, height above the horizon bottom to top. The roof below is seen from above and behind (from the north), looking
 * south, so the two agree: the sunrise side is on the left.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./power.js"));
  else root.SunSky = factory(root.Power);
})(typeof self !== "undefined" ? self : this, function (P) {
  const rad = Math.PI / 180;

  // ---------------- geometry (meters: east, north, up; the roof's near edge is north 0, the far edge south) ----------------
  // toward the sun; below 2° the sun is held at 2° so a sunrise shadow stays finite (it runs off the roof anyway)
  function toSun(hour, minEl = 2) {
    const s = P.sun(hour), el = Math.max(minEl, s.el) * rad, az = s.az * rad;
    return [Math.cos(el) * Math.sin(az), Math.cos(el) * Math.cos(az), Math.sin(el)];
  }
  // a point's shadow on the roof: along the sunlight until it reaches z = 0
  const cast = (p, L) => [p[0] - (p[2] / L[2]) * L[0], p[1] - (p[2] / L[2]) * L[1]];
  function hull(pts) { // convex hull (monotone chain), counterclockwise
    const q = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of q.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  // a box's shadow on the roof: its footprint plus its top corners cast along the sunlight
  function boxShadow(b, hour) {
    const L = toSun(hour), foot = [[b.e0, b.n0], [b.e1, b.n0], [b.e1, b.n1], [b.e0, b.n1]];
    return hull([...foot, ...foot.map(([e, n]) => cast([e, n, b.h], L))]);
  }
  // is a point (e, n, z) in a box's shadow? The ray from it toward the sun passes through the box (a slab test)
  function shaded(p, b, hour) {
    const L = toSun(hour, 0.5); let t0 = 0, t1 = Infinity;
    for (const [k, lo, hi] of [[0, b.e0, b.e1], [1, b.n0, b.n1]]) {
      if (Math.abs(L[k]) < 1e-12) { if (p[k] < lo || p[k] > hi) return false; continue; }
      let a = (lo - p[k]) / L[k], c = (hi - p[k]) / L[k]; if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    }
    return t1 >= t0 && p[2] + t0 * L[2] <= b.h;
  }
  function inside(pt, poly) { // a point in a convex counterclockwise polygon
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]) < 0) return false; }
    return true;
  }
  // the hidden rooftop: the drone mast stands on an equipment shed in the middle, and its morning shadow falls west,
  // across the mast-side spots, until 9:00 (power.js's MAST); the open spots, on the sunrise side, stay clear all morning
  // (power.test.js checks every panel corner against the model)
  const ROOF = { e0: -6.5, e1: 6.5, n0: -7.4, n1: 0 };
  const SHED = { e0: -1.5, e1: 0.5, n0: -7.3, n1: -2.9, h: 2.4 };
  const POLE = { e: -1.2, n: -5.1, h: 4.2 }; // off to the side of the shed, so its dock stays clear of the zenith
  const SPOTS = { open: [[2.4, -1.7], [2.6, -4.9]], mast: [[-2.4, -3.8], [-2.3, -5.4]] }; // panel 1, panel 2
  const WALL = 0.25; // the parapet round the roof's far edge, low enough to see the city over
  // Torque's test bench, on the same roof: the vent hood's shadow at 7:00, or the open roof
  const HOOD = { e0: 0.9, e1: 2.1, n0: -4.0, n1: -1.6, h: 1.6 };
  const BENCH = { open: [-2.2, -5.2], shade: [-0.3, -2.8] };
  const PANEL = { w: 1.2, h: 0.7, z: 0.3 }; // a 100 W panel, about 1.2 m by 0.7 m, on legs 0.3 m off the roof

  // a panel's corners: low-left, low-right, high-right, high-left; its face points `face` (compass degrees), tilted up `tilt`
  function panelCorners(E, N, tilt, face, size = PANEL) {
    const A = face * rad, t = tilt * rad, d = [Math.sin(A), Math.cos(A), 0], a = [Math.cos(A), -Math.sin(A), 0];
    const b = [-Math.cos(t) * d[0], -Math.cos(t) * d[1], Math.sin(t)], zc = size.z + (size.h / 2) * Math.sin(t);
    const at = (u, v) => [0, 1, 2].map((k) => [E, N, zc][k] + (u * size.w) / 2 * a[k] + (v * size.h) / 2 * b[k]);
    return { c: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], n: [Math.sin(t) * d[0], Math.sin(t) * d[1], Math.cos(t)], at };
  }

  const geometry = { toSun, cast, hull, boxShadow, shaded, inside, ROOF, SHED, POLE, SPOTS, HOOD, BENCH, PANEL, WALL, panelCorners };
  if (typeof document === "undefined") return geometry;

  // ---------------- drawing (browser) ----------------
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const pts = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" ");
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, "0")).join(""); };
  function ramp(stops, x) {
    if (x <= stops[0][0]) return stops[0].slice(1);
    for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) { const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]); return stops[i].slice(1).map((c, k) => mix(stops[i - 1][k + 1], c, t)); }
    return stops[stops.length - 1].slice(1);
  }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let uid = 0;
  // by the sun's height: the sky's top, the horizon, the city's towers, the roof's light
  const SKY = [[-6, "#0a0e26", "#191b38", "#0f0e1f", "#1c1a20"], [0, "#232c58", "#ee8a52", "#2a2340", "#2c2626"], [5, "#33508e", "#f5b47a", "#383250", "#3b3330"], [14, "#3c74bd", "#e2ebee", "#4b5872", "#4a4440"], [35, "#3a84d2", "#cde5f6", "#5b6b86", "#57514c"]];
  const CLOUD = [0, 0.4, 0.75];
  function colors(el, sky) {
    const [top, hor, city, roof] = ramp(SKY, el), k = CLOUD[sky || 0];
    return { top: mix(top, "#7c8796", k), hor: mix(hor, "#aeb6c0", k), city: mix(city, "#4e5562", k * 0.6), roof: mix(roof, "#45474b", k * 0.7) };
  }
  const clock = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

  // ---- the sky band, looking south. o: { x, y, w, h, words(v), labels: "full" | "few", bare (no words: a thumbnail) }.
  // set(hour, sky) moves the sun and recolors everything; aims(list) shows where panels point.
  function band(parent, o) {
    const g = sv("g", { class: "ss-band" + (o.bare ? " ss-bare" : "") }, parent), id = "ss" + ++uid, W = o.words || ((v) => (v && typeof v === "object" ? v.recruit : v));
    const pad = o.pad == null ? 26 : o.pad, top = o.y + 14, hor = o.y + o.h;
    const X = (az) => o.x + o.w / 2 + ((az - 180) / 90) * (o.w / 2 - pad);
    const Y = (el) => hor - Math.pow(Math.max(0, el) / 90, 0.75) * (hor - top); // low sun gets more room: that's where mornings happen
    const defs = sv("defs", {}, g);
    const grad = sv("linearGradient", { id: id + "g", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), g0 = sv("stop", { offset: 0 }, grad), g1 = sv("stop", { offset: 1 }, grad);
    const sg = sv("radialGradient", { id: id + "s" }, defs);
    sv("stop", { offset: 0, "stop-color": "#fff6d8", "stop-opacity": 0.95 }, sg); sv("stop", { offset: 0.25, "stop-color": "#ffd77a", "stop-opacity": 0.55 }, sg); sv("stop", { offset: 1, "stop-color": "#ffb04a", "stop-opacity": 0 }, sg);
    const cp = sv("clipPath", { id: id + "c" }, defs); sv("rect", { x: o.x, y: o.y, width: o.w, height: o.h }, cp);
    const inner = sv("g", { "clip-path": `url(#${id}c)` }, g);
    sv("rect", { x: o.x, y: o.y, width: o.w, height: o.h, fill: `url(#${id}g)` }, inner);
    const r = rng(11), stars = sv("g", { class: "ss-stars" }, inner);
    for (let k = 0; k < 26; k++) sv("circle", { cx: o.x + r() * o.w, cy: o.y + r() * o.h * 0.7, r: 0.6 + r() * 1.1, fill: "#fff" }, stars);
    // the sun's path today, with a few hours marked
    const path = [];
    for (let h = 6; h <= 18.001; h += 0.25) { const s = P.sun(h); path.push([X(s.az), Y(s.el)]); }
    sv("polyline", { points: pts(path), class: "ss-path" }, inner);
    const marks = sv("g", { class: "ss-marks" }, inner), every = o.labels === "few" ? [6, 9, 12, 15, 18] : [6, 7, 8, 9, 12, 15, 18], hourText = [];
    for (const h of every) {
      const s = P.sun(h + (h === 6 ? 0.001 : h === 18 ? -0.001 : 0)), x = X(s.az), y = Y(s.el);
      sv("circle", { cx: x, cy: y, r: 2.4 }, marks);
      if (h > 6 && h < 18) { const t = sv("text", { x, y: y - 8, class: "ss-hour" }, marks); t.textContent = h === 12 ? W({ cadet: "noon", recruit: "noon", operative: "12:00" }) : `${h}:00`; hourText.push({ t, x, y }); }
    }
    const sun = sv("g", { class: "ss-sun" }, inner);
    sv("circle", { r: 40, fill: `url(#${id}s)` }, sun); const disk = sv("circle", { r: 10.5, class: "ss-disk" }, sun);
    // clouds: thin ones let half the light through, thick ones a fifth (power.js's SKIES)
    const clouds = sv("g", { class: "ss-clouds" }, inner), cr = rng(5), puffs = [];
    for (let k = 0; k < 6; k++) {
      const cx = o.x + ((k + 0.5) / 6) * o.w + (cr() - 0.5) * 30, cy = o.y + o.h * (0.22 + cr() * 0.4), c = sv("g", {}, clouds);
      for (let j = 0; j < 4; j++) sv("ellipse", { cx: cx + (j - 1.5) * 16 + cr() * 6, cy: cy - (j % 2) * 7, rx: 20 + cr() * 10, ry: 10 + cr() * 5 }, c);
      puffs.push(c);
    }
    // Neo Harbor's towers on the horizon (the Grid's, with their blue lights), and lit windows before the sun is up
    const city = sv("g", { class: "ss-city" }, inner), wins = sv("g", { class: "ss-wins" }, inner), lights = sv("g", { class: "ss-lights" }, inner), br = rng(23);
    // a building's top stays clear of the sun's path above it, so the sun never sets behind a tower in the morning
    const roomAt = (x0, x1) => { let m = Infinity; for (const [px, py] of path) if (px >= x0 - 12 && px <= x1 + 12) m = Math.min(m, hor - py); return m; };
    for (let x = o.x - 4; x < o.x + o.w; ) {
      const tower = br() < 0.16, w = tower ? 10 + br() * 8 : 16 + br() * 28, want = tower ? o.h * (0.14 + br() * 0.08) : o.h * (0.05 + br() * 0.08);
      const h = Math.max(o.h * 0.025, Math.min(want, roomAt(x, x + w) - (tower ? 30 : 16)));
      sv("rect", { x, y: hor - h, width: w + 1, height: h + 2 }, city);
      if (tower && h > o.h * 0.1) { sv("line", { x1: x + w / 2, y1: hor - h, x2: x + w / 2, y2: hor - h - 12 }, city); sv("circle", { cx: x + w / 2, cy: hor - h - 13, r: 1.8 }, lights); }
      for (let wy = hor - h + 5; wy < hor - 3; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 6) if (br() < 0.22) sv("rect", { x: wx, y: wy, width: 2.2, height: 3 }, wins);
      x += w + (br() < 0.3 ? 4 + br() * 10 : 0);
    }
    city.setAttribute("stroke-width", 1.5);
    // which way is which
    const comp = sv("g", { class: "ss-comp" }, g), dirs = o.labels === "few" ? [[90, { cadet: "east", recruit: "E", operative: "E" }], [180, { cadet: "south", recruit: "S", operative: "S" }], [270, { cadet: "west", recruit: "W", operative: "W" }]] : [[90, { cadet: "east", recruit: "EAST", operative: "E" }], [135, { cadet: "", recruit: "SE", operative: "SE" }], [180, { cadet: "south", recruit: "SOUTH", operative: "S" }], [225, { cadet: "", recruit: "SW", operative: "SW" }], [270, { cadet: "west", recruit: "WEST", operative: "W" }]];
    for (const [az, t] of dirs) { const s = W(t); if (s) sv("text", { x: X(az), y: hor - 5, class: "ss-dir" }, comp).textContent = s; }
    const clk = sv("text", { x: o.x + 10, y: o.y + 22, class: "ss-clock" }, g), part = sv("text", { x: o.x + 10, y: o.y + 38, class: "ss-part" }, g);
    const aimG = sv("g", { class: "ss-aims" }, g);
    sv("rect", { x: o.x, y: o.y, width: o.w, height: o.h, class: "ss-frame" }, g);
    let now = { hour: 6, sky: 0 };
    const sunAt = (h) => { const s = P.sun(h); return { x: X(s.az), y: Y(Math.max(-3, s.el)), up: s.up || (h >= 6 && h <= 18), el: s.el }; };
    function set(hour, sky = 0) {
      now = { hour, sky };
      const s = P.sun(hour), c = colors(s.up ? s.el : hour < 12 ? -6 + (hour - 5) * 6 : -6 + (19 - hour) * 6, sky); // dusk mirrors dawn
      g0.setAttribute("stop-color", c.top); g1.setAttribute("stop-color", c.hor);
      city.setAttribute("fill", c.city); city.setAttribute("stroke", c.city);
      stars.setAttribute("opacity", Math.max(0, 1 - s.el / 3) * (sky === 2 ? 0.2 : 1));
      wins.setAttribute("opacity", Math.max(0, Math.min(1, (9 - s.el) / 9)));
      const at = sunAt(hour);
      sun.setAttribute("transform", `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`); sun.style.display = hour >= 5.9 && hour <= 18.1 ? "" : "none";
      sun.setAttribute("opacity", [1, 0.7, 0.35][sky || 0]);
      hourText.forEach((m) => (m.t.style.opacity = Math.hypot(m.x - at.x, m.y - at.y) < 24 ? 0 : "")); // the clock says it; the sun covers it
      puffs.forEach((p, k) => { p.style.display = sky && (sky === 2 || k % 2 === 0) ? "" : "none"; p.setAttribute("opacity", sky === 2 ? 0.92 : 0.6); });
      clouds.setAttribute("fill", sky === 2 ? mix("#8e97a4", "#c9ced6", Math.min(1, s.el / 20)) : "#e9eef4");
      clk.textContent = clock(hour);
      part.textContent = W(hour < 5.9 || hour > 18.1 ? { cadet: "night", recruit: "NIGHT", operative: "NIGHT" } : hour < 6.01 ? { cadet: "sunrise", recruit: "SUNRISE", operative: "SUNRISE" } : hour < 12 ? { cadet: "morning", recruit: "MORNING", operative: "MORNING" } : hour < 12.01 ? { cadet: "noon", recruit: "NOON", operative: "NOON" } : hour < 17.99 ? { cadet: "afternoon", recruit: "AFTERNOON", operative: "AFTERNOON" } : { cadet: "sunset", recruit: "SUNSET", operative: "SUNSET" });
    }
    // where each panel points: { tilt, face, label, cls }; angle: true draws a line to the sun with how far off it is
    function aims(list, angle) {
      aimG.innerHTML = "";
      const at = sunAt(now.hour), sp = P.sun(now.hour);
      list.forEach((a, k) => {
        const el = 90 - a.tilt, x = a.tilt === 0 ? o.x + o.w / 2 + (k - (list.length - 1) / 2) * 26 : X(a.face), y = Y(el) + (a.tilt === 0 ? 4 : 0);
        const gg = sv("g", { class: "ss-aim " + (a.cls || "") }, aimG);
        if (angle && sp.up) {
          const f = Math.max(-1, Math.min(1, P.facing({ tilt: a.tilt, face: a.face }, now.hour))), deg = Math.round(Math.acos(f) / rad);
          sv("line", { x1: x, y1: y, x2: at.x, y2: at.y, class: "ss-off" }, gg);
          if (a.note !== false && deg > 12) {
            const nx = (x + at.x) / 2, ny = (y + at.y) / 2 - 7, t = W({ cadet: deg <= 25 ? "close!" : deg >= 90 ? "the sun is behind it" : "off to the side", recruit: deg >= 90 ? "the sun is behind it" : `${deg}° from the sun`, operative: `θ = ${deg}°, cos θ = ${f.toFixed(2)}` });
            sv("text", { x: nx, y: ny, class: "ss-offt" }, gg).textContent = t;
            const half = t.length * 3.7; // 12px mono, centered
            hourText.forEach((m) => { if (Math.abs(m.y - 8 - ny) < 16 && Math.abs(m.x - nx) < half + 18) m.t.style.opacity = 0; }); // an hour mark under the note
          }
        }
        sv("circle", { cx: x, cy: y, r: 9 }, gg);
        sv("path", { d: `M${x - 14} ${y} H${x - 5} M${x + 5} ${y} H${x + 14} M${x} ${y - 14} V${y - 5} M${x} ${y + 5} V${y + 14}` }, gg);
        if (a.label) {
          const end = x > o.x + o.w - 70, lx = x + (end ? -16 : 16), wide = a.label.length * 7.5;
          sv("text", { x: lx, y: y + 4, class: "ss-aimt" + (end ? " end" : "") }, gg).textContent = a.label;
          hourText.forEach((m) => { if (Math.abs(m.y - 8 - y) < 14 && m.x > (end ? lx - wide : lx) - 18 && m.x < (end ? lx : lx + wide) + 18) m.t.style.opacity = 0; }); // an hour mark under the label
        }
      });
    }
    return { g, set, aims, X, Y, sunAt, aimLayer: aimG };
  }

  // ---- the roof, from above and behind. o: { x, y (screen y of the near edge), w (px), e0, e1, n0, n1 (meters shown),
  // pitch (degrees looking down), shear }. Returns pr(e, n, z) -> [x, y] and toCam, the direction toward the viewer.
  function view(o) {
    const sh = o.shear == null ? 0.22 : o.shear, depth = o.n1 - o.n0, s = o.w / (o.e1 - o.e0 + depth * sh);
    const sp = Math.sin((o.pitch || 48) * rad), cpz = Math.cos((o.pitch || 48) * rad);
    const pr = (e, n, z = 0) => [o.x + (o.e1 - e) * s + (o.n1 - n) * sh * s, o.y + (n - o.n1) * sp * s - z * cpz * s];
    const len = Math.hypot(sh, 1, sp / cpz), toCam = [-sh / len, 1 / len, sp / cpz / len];
    return { pr, s, toCam, height: depth * sp * s };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // a box (the shed, the vent hood): its visible faces only, lit from the sun's side
  const BOX = { "ss-shed": ["#2f343c", "#8b939e"], "ss-hood": ["#3a3532", "#93877b"], "ss-hatch": ["#34312e", "#80786f"] }; // dark side, sunlit side
  function box(parent, V, b, cls, L) {
    const g = sv("g", { class: cls }, parent), P3 = (e, n, z) => V.pr(e, n, z);
    const faces = [
      { n: [0, 0, 1], q: [[b.e0, b.n0, b.h], [b.e1, b.n0, b.h], [b.e1, b.n1, b.h], [b.e0, b.n1, b.h]], k: "top" },
      { n: [0, 1, 0], q: [[b.e0, b.n1, 0], [b.e1, b.n1, 0], [b.e1, b.n1, b.h], [b.e0, b.n1, b.h]], k: "front" },
      { n: [-1, 0, 0], q: [[b.e0, b.n0, 0], [b.e0, b.n1, 0], [b.e0, b.n1, b.h], [b.e0, b.n0, b.h]], k: "side" },
      { n: [1, 0, 0], q: [[b.e1, b.n0, 0], [b.e1, b.n1, 0], [b.e1, b.n1, b.h], [b.e1, b.n0, b.h]], k: "side" },
    ];
    const quad = (q, c) => sv("polygon", { points: pts(q.map((p) => P3(...p))), class: c }, g);
    const line = (a, b, c) => { const [x1, y1] = P3(...a), [x2, y2] = P3(...b); sv("line", { x1, y1, x2, y2, class: c }, g); };
    for (const f of faces) if (dot(f.n, V.toCam) > 0) {
      const lit = L ? Math.max(0, dot(f.n, L)) : 0;
      const pal = BOX[cls] || BOX["ss-hood"];
      sv("polygon", { points: pts(f.q.map((p) => P3(...p))), class: "ss-" + f.k, fill: mix(pal[0], pal[1], (f.k === "top" ? 0.3 : f.k === "front" ? 0.12 : 0.05) + 0.6 * lit) }, g);
      if (cls === "ss-shed" && f.k === "front") { // a steel door, and a sign nobody reads
        const c = (b.e0 + b.e1) / 2 + 0.25;
        quad([[c - 0.42, b.n1, 0], [c + 0.42, b.n1, 0], [c + 0.42, b.n1, 1.95], [c - 0.42, b.n1, 1.95]], "ss-door");
        line([c - 0.3, b.n1, 1.0], [c - 0.18, b.n1, 1.0], "ss-knob");
        quad([[b.e1 - 0.55, b.n1, 1.55], [b.e1 - 0.15, b.n1, 1.55], [b.e1 - 0.15, b.n1, 1.85], [b.e1 - 0.55, b.n1, 1.85]], "ss-sign");
      }
      if (cls === "ss-shed" && f.k === "side") for (let z = 1.45; z <= 2.0; z += 0.13) line([f.n[0] < 0 ? b.e0 : b.e1, b.n1 - 0.6, z], [f.n[0] < 0 ? b.e0 : b.e1, b.n1 - 2.0, z], "ss-louver");
      if (cls === "ss-hood" && f.k === "front") for (let z = 0.35; z <= b.h - 0.3; z += 0.16) line([b.e0 + 0.15, b.n1, z], [b.e1 - 0.15, b.n1, z], "ss-louver");
      if (cls === "ss-hood" && f.k === "top") quad([[b.e0 + 0.12, b.n0 + 0.12, b.h], [b.e1 - 0.12, b.n0 + 0.12, b.h], [b.e1 - 0.12, b.n1 - 0.12, b.h], [b.e0 + 0.12, b.n1 - 0.12, b.h]], "ss-cap");
    }
    return g;
  }
  // one panel on its legs. o: { e, n, tilt, face, lit (0..1 of 100 W), glint, label, cls }
  function panel(parent, V, o) {
    const g = sv("g", { class: "ss-panel " + (o.cls || "") }, parent), pc = panelCorners(o.e, o.n, o.tilt, o.face), c = pc.c;
    const front = dot(pc.n, V.toCam) > 0, sc = c.map((p) => V.pr(...p));
    // legs, then the panel: its face of cells, or its back
    for (const p of c) sv("line", { x1: V.pr(...p)[0], y1: V.pr(...p)[1], x2: V.pr(p[0], p[1], 0)[0], y2: V.pr(p[0], p[1], 0)[1], class: "ss-leg" }, g);
    sv("polygon", { points: pts(sc), class: "ss-pframe", style: o.lit > 0.3 ? `stroke:${mix("#7f858e", "#ffe08a", (o.lit - 0.3) * 1.4)}` : "" }, g); // the frame warms in strong light, which shows even from behind
    if (front) {
      const cells = sv("g", { class: "ss-cells", fill: mix("#13264a", "#4a8be0", Math.min(1, (o.lit || 0) * 1.15)) }, g);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const u0 = -1 + (i * 2) / 4 + 0.06, u1 = -1 + ((i + 1) * 2) / 4 - 0.06, v0 = -1 + j + 0.1, v1 = j - 0.1;
        sv("polygon", { points: pts([pc.at(u0, v0), pc.at(u1, v0), pc.at(u1, v1), pc.at(u0, v1)].map((p) => V.pr(...p))) }, cells);
      }
      if (o.glint) sv("polygon", { points: pts([pc.at(-0.55, -0.95), pc.at(-0.25, -0.95), pc.at(0.35, 0.95), pc.at(0.05, 0.95)].map((p) => V.pr(...p))), class: "ss-glint" }, g);
    } else {
      sv("polygon", { points: pts(sc), class: "ss-back" }, g);
      const seg = (a, b) => { const [x1, y1] = V.pr(...pc.at(...a)), [x2, y2] = V.pr(...pc.at(...b)); return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`; };
      sv("path", { d: seg([-1, 0], [1, 0]) + seg([0, -1], [0, 1]) + seg([-1, -1], [1, 1]), class: "ss-strut" }, g);
    }
    if (o.label) { const [lx, ly] = V.pr(o.e, o.n, PANEL.z + PANEL.h * Math.sin(o.tilt * rad) + 0.55); const b = sv("g", { class: "ss-badge" }, g); sv("circle", { cx: lx, cy: ly, r: 11 }, b); sv("text", { x: lx, y: ly }, b).textContent = o.label; }
    return g;
  }
  // a panel's shadow on the roof
  function panelShadow(parent, V, o, L) { const c = panelCorners(o.e, o.n, o.tilt, o.face).c; sv("polygon", { points: pts(hull(c.map((p) => cast(p, L))).map(([e, n]) => V.pr(e, n, 0))) }, parent); }

  // ---- the hidden rooftop: tar paper, a low wall, the vent shaft they climbed, and (on the mission) the drone mast.
  // o: { x, y, w, window: {e0, e1, n0, n1}, mast, hood }. Returns { V, set(hour, sky, panels), spots }
  function roof(parent, o) {
    const win = o.window || ROOF, V = view({ x: o.x, y: o.y, w: o.w, e0: win.e0, e1: win.e1, n0: win.n0, n1: win.n1, pitch: o.pitch || 48, shear: o.shear });
    const g = sv("g", { class: "ss-roof" }, parent), id = "ssr" + ++uid;
    const slab = [[ROOF.e1, ROOF.n1], [ROOF.e0, ROOF.n1], [ROOF.e0, ROOF.n0], [ROOF.e1, ROOF.n0]].map(([e, n]) => V.pr(e, n, 0));
    const defs = sv("defs", {}, g), cp = sv("clipPath", { id: id + "c" }, defs); sv("polygon", { points: pts(slab) }, cp);
    // the far wall and the side walls, the slab, its edge
    const wall = (a, b) => { sv("polygon", { points: pts([V.pr(a[0], a[1], 0), V.pr(b[0], b[1], 0), V.pr(b[0], b[1], WALL), V.pr(a[0], a[1], WALL)]), class: "ss-wall" }, g); const [x1, y1] = V.pr(a[0], a[1], WALL), [x2, y2] = V.pr(b[0], b[1], WALL); sv("line", { x1, y1, x2, y2, class: "ss-coping" }, g); };
    const base = sv("polygon", { points: pts(slab), class: "ss-slab" }, g);
    wall([ROOF.e1, ROOF.n0], [ROOF.e0, ROOF.n0]); wall([ROOF.e1, ROOF.n1], [ROOF.e1, ROOF.n0]); wall([ROOF.e0, ROOF.n0], [ROOF.e0, ROOF.n1]); // the roof's edges, all round but the near side
    sv("polygon", { points: pts([V.pr(ROOF.e1, ROOF.n1, 0), V.pr(ROOF.e0, ROOF.n1, 0), V.pr(ROOF.e0, ROOF.n1, -0.5), V.pr(ROOF.e1, ROOF.n1, -0.5)]), class: "ss-edge" }, g);
    const seams = sv("g", { class: "ss-seams", "clip-path": `url(#${id}c)` }, g);
    for (let n = ROOF.n1 - 1.1; n > ROOF.n0; n -= 1.1) sv("line", { x1: V.pr(ROOF.e1, n)[0], y1: V.pr(ROOF.e1, n)[1], x2: V.pr(ROOF.e0, n)[0], y2: V.pr(ROOF.e0, n)[1] }, seams);
    const light = sv("polygon", { points: pts(slab), class: "ss-light" }, g); // the sun warming the roof
    const shade = sv("g", { class: "ss-shade", "clip-path": `url(#${id}c)` }, g);
    const marks = sv("g", { class: "ss-marks2" }, g), things = sv("g", {}, g);
    // chalk marks for each spot a panel can go
    const spotList = [];
    const chalk = (e, n, label) => { const q = [[e - 0.8, n - 0.62], [e + 0.8, n - 0.62], [e + 0.8, n + 0.62], [e - 0.8, n + 0.62]].map(([a, b]) => V.pr(a, b, 0)); const r = sv("polygon", { points: pts(q), class: "ss-spot" }, marks); spotList.push({ e, n, el: r, label }); return r; };
    if (o.mast) { SPOTS.open.forEach(([e, n], k) => chalk(e, n, "open" + k)); SPOTS.mast.forEach(([e, n], k) => chalk(e, n, "mast" + k)); }
    if (o.hood) { chalk(...BENCH.open, "open"); chalk(...BENCH.shade, "shade"); }
    // the vent shaft's hatch, near the front: the way up
    const hatch = { e0: -5.9, e1: -4.9, n0: -1.3, n1: -0.4, h: 0.45 }, showHatch = hatch.e0 >= win.e0 && hatch.n1 <= win.n1;
    function set(hour, sky, panels = []) {
      const s = P.sun(hour), c = colors(s.up ? s.el : -4, sky), L = toSun(hour), up = hour >= 6 && hour <= 18, dawn = Math.min(1, 0.35 + Math.max(0, s.el) / 8);
      base.setAttribute("fill", c.roof);
      light.setAttribute("opacity", up ? (Math.min(1, s.el / 30) * [0.32, 0.18, 0.08][sky || 0]).toFixed(3) : 0);
      shade.innerHTML = ""; things.innerHTML = "";
      if (up) {
        const sg = sv("g", { opacity: ([0.42, 0.24, 0.1][sky || 0] * dawn).toFixed(3) }, shade);
        const poly = (list) => sv("polygon", { points: pts(list.map(([e, n]) => V.pr(e, n, 0))) }, sg);
        if (o.mast) { poly(boxShadow(SHED, hour)); const t = cast([POLE.e, POLE.n, POLE.h], L); sv("line", { x1: V.pr(POLE.e, POLE.n)[0], y1: V.pr(POLE.e, POLE.n)[1], x2: V.pr(...t)[0], y2: V.pr(...t)[1], class: "ss-poleshadow" }, sg); }
        if (o.hood) poly(boxShadow(HOOD, hour));
        if (showHatch) poly(boxShadow(hatch, hour));
        panels.forEach((p) => panelShadow(sg, V, p, L));
      }
      // everything standing on the roof, far to near
      const items = showHatch ? [{ n: hatch.n1, draw: () => box(things, V, hatch, "ss-hatch", L) }] : [];
      if (o.mast) items.push({ n: SHED.n1, draw: () => { box(things, V, SHED, "ss-shed", L); mast(things, V); } });
      if (o.hood) items.push({ n: HOOD.n1, draw: () => box(things, V, HOOD, "ss-hood", L) });
      panels.forEach((p) => items.push({ n: p.n + 0.4, draw: () => panel(things, V, p) }));
      items.sort((a, b) => a.n - b.n).forEach((it) => it.draw());
      spotList.forEach((sp) => sp.el.classList.toggle("used", panels.some((p) => Math.abs(p.e - sp.e) < 0.01 && Math.abs(p.n - sp.n) < 0.01)));
    }
    return { V, set, spots: spotList, g };
  }
  // the drone mast on its shed: a pole, a dock and OMNI's light
  function mast(parent, V) {
    const g = sv("g", { class: "ss-mast" }, parent), [bx, by] = V.pr(POLE.e, POLE.n, SHED.h), [tx, ty] = V.pr(POLE.e, POLE.n, POLE.h);
    sv("line", { x1: bx, y1: by, x2: tx, y2: ty, class: "ss-pole" }, g);
    for (let z = SHED.h + 0.9; z < POLE.h - 0.3; z += 0.9) { const [ax, ay] = V.pr(POLE.e - 0.35, POLE.n, z), [cx2, cy2] = V.pr(POLE.e + 0.35, POLE.n, z + 0.45); sv("line", { x1: ax, y1: ay, x2: cx2, y2: cy2, class: "ss-truss" }, g); }
    const k = Math.max(0.45, V.s / 48); // sized for the rooftop mission; a thumbnail scales it down
    sv("rect", { x: tx - 22 * k, y: ty - 4 * k, width: 44 * k, height: 6 * k, rx: 2, class: "ss-dock" }, g);
    sv("ellipse", { cx: tx, cy: ty - 9 * k, rx: 13 * k, ry: 5 * k, class: "ss-drone" }, g);
    sv("circle", { cx: tx, cy: ty - 10 * k, r: 2.6 * k, class: "ss-omni" }, g);
    return g;
  }

  return Object.assign(geometry, { band, view, roof, panel, colors, clock, mix });
});
