/*
 * Batteries and the night (lesson E4, and the Power Lab's battery bench and night mission): the Workshop's batteries
 * and devices as code-drawn pictures, and June's battery log, a chalk graph of the battery's charge from 18:00 to
 * sunrise on the side of a train car. power.js decides every number; this file draws them. `night` and `at` are pure
 * (tested in Node); everything else needs a browser (window.BatteryLog). Styles: public/css/batterylog.css.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./power.js"));
  else root.BatteryLog = factory(root.Power);
})(typeof self !== "undefined" ? self : this, function (P) {
  const FROM = 18, HOURS = 12; // the night: dusk at 18:00 to sunrise at 6:00

  // the battery's charge through the night, as the model works it out: [hours since 18:00, Wh] points, with the exact
  // moment it runs out added, so a straight line between points is the truth
  function night(o) {
    const cap = o.wh, d = P.day({ cap, from: FROM, hours: HOURS, loads: o.loads });
    const pts = [[0, cap]];
    d.timeline.forEach((s, k) => {
      const t = (k + 1) * P.STEP;
      if (d.emptyAfter != null && d.emptyAfter > t - P.STEP + 1e-9 && d.emptyAfter < t - 1e-9) pts.push([d.emptyAfter, 0]);
      pts.push([t, s.charge]);
    });
    return { cap, pts, watts: P.loadWatts(o.loads), lasts: d.lasts, emptyAfter: d.emptyAfter, emptyAt: d.emptyAt, left: d.end };
  }
  // the charge at t hours after 18:00
  function at(n, t) {
    const p = n.pts;
    if (t <= 0) return p[0][1];
    for (let k = 1; k < p.length; k++) if (t <= p[k][0] + 1e-9) { const [t0, c0] = p[k - 1], [t1, c1] = p[k]; return t1 === t0 ? c1 : c0 + ((c1 - c0) * (t - t0)) / (t1 - t0); }
    return p[p.length - 1][1];
  }
  const clock = (t) => { const m = Math.round(((FROM + t) % 24) * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

  if (typeof document === "undefined") return { FROM, HOURS, night, at, clock };

  // ---------------- drawing (browser only) ----------------
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  let uid = 0;
  // glow gradients, made once per <svg> with ids of its own (a page can hold several, and rebuild them)
  function glows(svgEl) {
    if (svgEl.__bl) return svgEl.__bl;
    const id = "bl" + ++uid, d = sv("defs", {}, svgEl), out = {};
    const grad = (name, stops) => { const g = sv("radialGradient", { id: id + name }, d); stops.forEach(([o, c, a]) => sv("stop", { offset: o, "stop-color": c, "stop-opacity": a }, g)); out[name] = `url(#${id}${name})`; };
    grad("warm", [["0", "#fff1b0", ".95"], [".35", "#ffc65a", ".45"], ["1", "#ff9a3a", "0"]]);
    grad("heat", [["0", "#ffb36b", ".85"], [".4", "#ff5a2a", ".38"], ["1", "#ff3a1a", "0"]]);
    grad("screen", [["0", "#b6fff1", ".75"], [".4", "#3fd6c0", ".3"], ["1", "#1aa892", "0"]]);
    grad("green", [["0", "#c8ffd9", ".9"], [".4", "#3fbf7f", ".35"], ["1", "#3fbf7f", "0"]]);
    svgEl.__bl = out;
    return out;
  }
  const svgOf = (el) => (el.ownerSVGElement || el);
  const STRING_COLORS = ["#ffcf5a", "#ff7a6b", "#7ee0a0", "#79b8ff"];

  // one of the Workshop's devices (power.js DEVICES ids), drawn in a box about 100 × 80 around (0, 0).
  // o: { x, y, s, n (lamps to draw, 1–4) }; set(on) lights it.
  function device(parent, id, o = {}) {
    const G = glows(svgOf(parent)), g = sv("g", { class: "bl-dev bl-" + id, transform: `translate(${o.x || 0} ${o.y || 0}) scale(${o.s || 1})` }, parent);
    const glow = (cx, cy, r, fill) => sv("circle", { cx, cy, r, fill, class: "bl-glow" }, g);
    if (id === "lamp") {
      const n = Math.max(1, Math.min(4, o.n || 1)), xs = n === 1 ? [0] : Array.from({ length: n }, (_, k) => -36 + (72 * k) / (n - 1)), r = n === 1 ? 22 : 13;
      xs.forEach((x) => glow(x, 0, r * 2.4, G.warm));
      xs.forEach((x) => {
        sv("rect", { x: x - r * 0.62, y: r * 0.85, width: r * 1.24, height: r * 0.6, rx: 2, class: "bl-metal" }, g);
        sv("circle", { cx: x, cy: 0, r, class: "bl-bulb" }, g);
        [-0.5, 0, 0.5].forEach((k) => sv("path", { d: `M${x + k * r * 1.1} ${-r * 0.92} Q${x + k * r * 1.5} 0 ${x + k * r * 1.1} ${r * 0.9}`, class: "bl-cage" }, g));
        sv("path", { d: `M${x - r * 0.35} ${r * 0.3} C${x - r * 0.35} ${-r * 0.4} ${x + r * 0.35} ${-r * 0.4} ${x + r * 0.35} ${r * 0.3}`, class: "bl-fil" }, g);
      });
    } else if (id === "string") {
      sv("path", { d: "M-50 -16 Q-25 6 0 -16 Q25 6 50 -16", class: "bl-wire" }, g);
      const at = [[-38, -6], [-25, -3], [-12, -7], [12, -7], [25, -3], [38, -6]];
      at.forEach(([x, y], k) => sv("circle", { cx: x, cy: y + 13, r: 13, fill: STRING_COLORS[k % 4], class: "bl-glow" }, g));
      at.forEach(([x, y], k) => { sv("rect", { x: x - 3, y: y - 1, width: 6, height: 6, rx: 1.5, class: "bl-metal" }, g); sv("ellipse", { cx: x, cy: y + 11, rx: 5.5, ry: 8, class: "bl-sbulb", style: `--c:${STRING_COLORS[k % 4]}` }, g); });
    } else if (id === "charger") {
      glow(-6, 0, 40, G.green);
      sv("path", { d: "M26 4 C40 4 40 26 50 26", class: "bl-cable" }, g);
      sv("rect", { x: -34, y: -18, width: 60, height: 40, rx: 8, class: "bl-case" }, g);
      sv("path", { d: "M-2 -12 L-12 3 L-4 3 L-8 16 L6 -1 L-2 -1 Z", class: "bl-bolt" }, g);
      sv("circle", { cx: 18, cy: -10, r: 3.5, class: "bl-led" }, g);
      sv("rect", { x: -42, y: -6, width: 8, height: 12, rx: 2, class: "bl-metal" }, g);
    } else if (id === "radio") {
      [0, 1, 2].forEach((k) => sv("path", { d: `M${46 + k * 9} ${-12 - k * 4} Q${54 + k * 11} 2 ${46 + k * 9} ${16 + k * 4}`, class: "bl-wave", style: `animation-delay:${k * 0.25}s` }, g));
      sv("line", { x1: 24, y1: -22, x2: 40, y2: -46, class: "bl-ant" }, g); sv("circle", { cx: 40, cy: -46, r: 3, class: "bl-metal" }, g);
      sv("rect", { x: -40, y: -22, width: 80, height: 46, rx: 9, class: "bl-case" }, g);
      sv("circle", { cx: -16, cy: 2, r: 15, class: "bl-grille" }, g);
      [5, 10].forEach((r) => sv("circle", { cx: -16, cy: 2, r, class: "bl-ring" }, g));
      sv("rect", { x: 6, y: -12, width: 26, height: 12, rx: 2, class: "bl-dial" }, g);
      sv("line", { x1: 16, y1: -12, x2: 16, y2: 0, class: "bl-needle" }, g);
      sv("circle", { cx: 19, cy: 12, r: 5, class: "bl-knob" }, g);
    } else if (id === "heater") {
      glow(0, 0, 56, G.heat);
      [-16, 0, 16].forEach((x, k) => sv("path", { d: `M${x} -36 q-5 -6 0 -12 q5 -6 0 -12`, class: "bl-heatwave", style: `animation-delay:${k * 0.3}s` }, g));
      sv("rect", { x: -38, y: -30, width: 76, height: 62, rx: 8, class: "bl-case" }, g);
      sv("rect", { x: -30, y: -22, width: 60, height: 44, rx: 4, class: "bl-grille" }, g);
      [-14, -4, 6, 16].forEach((y) => sv("line", { x1: -26, y1: y, x2: 26, y2: y, class: "bl-coil" }, g));
      sv("rect", { x: -30, y: 32, width: 12, height: 5, rx: 2, class: "bl-metal" }, g); sv("rect", { x: 18, y: 32, width: 12, height: 5, rx: 2, class: "bl-metal" }, g);
    } else if (id === "computer") {
      glow(0, -8, 54, G.screen);
      sv("rect", { x: -8, y: 18, width: 16, height: 12, class: "bl-metal" }, g); sv("rect", { x: -24, y: 29, width: 48, height: 6, rx: 3, class: "bl-metal" }, g);
      sv("rect", { x: -42, y: -34, width: 84, height: 54, rx: 6, class: "bl-case" }, g);
      sv("rect", { x: -35, y: -28, width: 70, height: 42, rx: 3, class: "bl-screen" }, g);
      [[-28, -20, 30], [-28, -11, 44], [-22, -2, 22], [-28, 7, 36]].forEach(([x, y, w]) => sv("line", { x1: x, y1: y, x2: x + w, y2: y, class: "bl-code" }, g));
    }
    return { el: g, set(on) { g.classList.toggle("on", !!on); } };
  }

  // a battery standing on a surface: o: { x (its middle), y (the surface), level 0–1, s }. 0 the small one, 1 the bank,
  // 2 two car batteries. set(level) shows its charge; plus and minus are where the wires clip on.
  const SIZES = [{ w: 62, h: 50 }, { w: 112, h: 80 }, { w: 112, h: 80, two: true }];
  function battery(parent, idx, o = {}) {
    const z = SIZES[idx] || SIZES[0], s = o.s || 1, g = sv("g", { class: "bl-bat", transform: `translate(${o.x || 0} ${o.y || 0}) scale(${s})` }, parent);
    const bodies = z.two ? [-z.w / 2 - 6, z.w / 2 + 6] : [0], fills = [];
    bodies.forEach((cx) => {
      const x = cx - z.w / 2, y = -z.h;
      sv("rect", { x, y, width: z.w, height: z.h, rx: 7, class: "bl-batcase" }, g);
      sv("rect", { x: x + 4, y: y + 4, width: z.w - 8, height: 9, rx: 3, class: "bl-batlid" }, g);
      sv("rect", { x: x + z.w * 0.16 - 6, y: y - 7, width: 12, height: 8, rx: 2, class: "bl-term plus" }, g);
      sv("rect", { x: x + z.w * 0.84 - 6, y: y - 7, width: 12, height: 8, rx: 2, class: "bl-term minus" }, g);
      sv("text", { x: x + z.w * 0.16, y: y + 24, class: "bl-pm" }, g).textContent = "+";
      sv("text", { x: x + z.w * 0.84, y: y + 24, class: "bl-pm" }, g).textContent = "−";
      // the charge window: a bar that empties from the top
      const wx = x + z.w / 2 - 9, wy = y + 18, wh = z.h - 26;
      sv("rect", { x: wx, y: wy, width: 18, height: wh, rx: 3, class: "bl-win" }, g);
      fills.push({ el: sv("rect", { x: wx + 2, y: wy + 2, width: 14, height: wh - 4, rx: 2, class: "bl-charge" }, g), y: wy + 2, h: wh - 4 });
      if (z.w > 80) sv("text", { x: cx - z.w * 0.28, y: y + z.h - 12, class: "bl-volts" }, g).textContent = "12 V"; // the small one's label is on its button
    });
    const x0 = bodies[0] - z.w / 2, plus = [(o.x || 0) + (x0 + z.w * 0.16) * s, (o.y || 0) + (-z.h - 7) * s], last = bodies[bodies.length - 1] - z.w / 2, minus = [(o.x || 0) + (last + z.w * 0.84) * s, (o.y || 0) + (-z.h - 7) * s];
    function set(level) {
      const l = Math.max(0, Math.min(1, level));
      fills.forEach((f) => { const h = f.h * l; f.el.setAttribute("y", (f.y + f.h - h).toFixed(1)); f.el.setAttribute("height", Math.max(0, h).toFixed(1)); f.el.setAttribute("class", "bl-charge " + (l > 0.5 ? "hi" : l > 0.2 ? "mid" : "lo")); });
    }
    set(o.level == null ? 1 : o.level);
    return { el: g, set, plus, minus, top: (o.y || 0) - z.h * s, width: (z.two ? 2 * z.w + 12 : z.w) * s };
  }

  // a string of lights hung across a scene: o: { x0, x1, y, n }; set(on)
  function strand(parent, o) {
    const g = sv("g", { class: "bl-strand" }, parent), n = o.n || 10, span = (o.x1 - o.x0) / (n + 1), sag = Math.min(9, span * 0.25);
    let d = `M${o.x0} ${o.y}`;
    for (let k = 0; k <= n; k++) { const xa = o.x0 + span * k, xb = xa + span; d += ` Q${(xa + xb) / 2} ${o.y + sag * 2} ${xb} ${o.y}`; }
    sv("path", { d, class: "bl-wire" }, g);
    for (let k = 1; k <= n; k++) { const x = o.x0 + span * k - span / 2, y = o.y + sag; const c = STRING_COLORS[k % 4]; sv("circle", { cx: x, cy: y + 9, r: 12, fill: c, class: "bl-glow" }, g); sv("rect", { x: x - 2.5, y: y - 2, width: 5, height: 5, rx: 1.5, class: "bl-metal" }, g); sv("ellipse", { cx: x, cy: y + 8, rx: 4, ry: 6, class: "bl-sbulb", style: `--c:${c}` }, g); }
    return { el: g, set(on) { g.classList.toggle("on", !!on); } };
  }

  // June's battery log: a chalk graph of the charge from 18:00 (full) to 6:00 (sunrise), on a train car's side.
  // o: { x, y, w, h, cap (the axis's top), words (a tier's T), cadet, numbers (Wh on the axis even for Cadets: a lesson
  // comparing batteries draws them all on the biggest one's axis, so "full" would be wrong), title }. draw(n, upTo)
  // traces a night up to a time; ghosts(list) keeps earlier nights faint.
  function log(parent, o) {
    const T = o.words || ((v) => (v && typeof v === "object" ? v.recruit : v)), g = sv("g", { class: "bl-log" }, parent);
    const { x, y, w, h, cap } = o, px0 = x + (o.cadet ? 64 : 60), px1 = x + w - 28, py0 = y + 58, py1 = y + h - 40;
    const X = (t) => px0 + ((px1 - px0) * Math.max(0, Math.min(HOURS, t))) / HOURS, Y = (wh) => py1 - ((py1 - py0) * Math.max(0, wh)) / cap;
    sv("rect", { x, y, width: w, height: h, rx: 10, class: "bl-board" }, g);
    for (let k = 0; k < 3; k++) sv("path", { d: `M${x + 30 + k * w * 0.3} ${y + h * (0.3 + 0.2 * k)} q${w * 0.12} -${h * 0.1} ${w * 0.24} ${h * 0.02}`, class: "bl-smudge" }, g);
    for (let rx = x + 14; rx < x + w - 6; rx += 34) { sv("circle", { cx: rx, cy: y + 8, r: 2.4, class: "bl-rivet" }, g); sv("circle", { cx: rx, cy: y + h - 8, r: 2.4, class: "bl-rivet" }, g); }
    sv("text", { x: x + 20, y: y + 32, class: "bl-chalk bl-title" }, g).textContent = o.title || T({ cadet: "JUNE'S BATTERY LOG", recruit: "JUNE'S BATTERY LOG · TONIGHT", operative: "BATTERY LOG · 18:00–6:00" });
    // the moon over the night, the sun at sunrise
    const mx = x + w - 52, my = y + 30;
    sv("path", { d: `M${mx + 6} ${my - 13} a14 14 0 1 0 0 26 a11 11 0 1 1 0 -26 Z`, class: "bl-chalkfill" }, g);
    const sun = sv("g", { class: "bl-sunrise" }, g), sx = X(HOURS), sy = py1;
    sv("path", { d: `M${sx - 15} ${sy} a15 15 0 0 1 30 0`, class: "bl-chalkline" }, sun);
    [-60, -30, 0, 30, 60].forEach((a) => { const r = (a * Math.PI) / 180; sv("line", { x1: sx + 20 * Math.sin(r), y1: sy - 20 * Math.cos(r), x2: sx + 27 * Math.sin(r), y2: sy - 27 * Math.cos(r), class: "bl-chalkline" }, sun); });
    // axes and grid
    [cap, cap / 2, 0].forEach((v) => {
      sv("line", { x1: px0, y1: Y(v), x2: px1, y2: Y(v), class: v ? "bl-grid" : "bl-axis" }, g);
      const lab = o.cadet && !o.numbers ? (v === cap ? "full" : v === 0 ? "empty" : "") : `${Math.round(v).toLocaleString("en-US")}${v === cap ? " Wh" : ""}`;
      if (lab) sv("text", { x: px0 - 8, y: Y(v) + 4, class: "bl-chalk bl-ylab" }, g).textContent = lab;
    });
    sv("line", { x1: px0, y1: py0 - 8, x2: px0, y2: py1, class: "bl-axis" }, g);
    const every = w < 520 ? 4 : 2;
    for (let t = 0; t <= HOURS; t += every) {
      sv("line", { x1: X(t), y1: py1, x2: X(t), y2: py1 + 5, class: "bl-axis" }, g);
      sv("text", { x: X(t), y: py1 + 20, class: "bl-chalk bl-xlab" }, g).textContent = o.cadet && t === HOURS ? "sunrise" : o.cadet && t === 0 ? "evening" : clock(t);
    }
    const ghostL = sv("g", {}, g), area = sv("path", { class: "bl-area" }, g), line = sv("path", { class: "bl-line" }, g), darkL = sv("path", { class: "bl-darkline" }, g);
    const marks = sv("g", {}, g), head = sv("circle", { r: 6, class: "bl-head" }, g);
    head.style.display = "none";
    const path = (n, upTo) => { const pts = n.pts.filter((p) => p[0] <= upTo + 1e-9); if (pts[pts.length - 1][0] < upTo) pts.push([upTo, at(n, upTo)]); return pts; };
    const d = (pts) => pts.map((p, k) => (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(" ");
    return {
      X, Y, px0, px1, py0, py1, el: g,
      clear() { area.setAttribute("d", ""); line.setAttribute("d", ""); darkL.setAttribute("d", ""); marks.innerHTML = ""; head.style.display = "none"; sun.classList.remove("on"); },
      // trace a night up to upTo hours after 18:00 (the line stops where the battery is empty; a dashed line runs on in the dark)
      draw(n, upTo, done) {
        const t = Math.max(0, Math.min(HOURS, upTo)), pts = path(n, n.emptyAfter != null ? Math.min(t, n.emptyAfter) : t);
        line.setAttribute("d", d(pts));
        area.setAttribute("d", d(pts) + ` L${X(pts[pts.length - 1][0]).toFixed(1)} ${Y(0)} L${X(0)} ${Y(0)} Z`);
        darkL.setAttribute("d", n.emptyAfter != null && t > n.emptyAfter ? `M${X(n.emptyAfter).toFixed(1)} ${Y(0)} L${X(t).toFixed(1)} ${Y(0)}` : "");
        const last = pts[pts.length - 1];
        head.style.display = done ? "none" : ""; head.setAttribute("cx", X(last[0]).toFixed(1)); head.setAttribute("cy", Y(last[1]).toFixed(1));
        marks.innerHTML = "";
        if (n.emptyAfter != null && t >= n.emptyAfter) {
          const ex = X(n.emptyAfter), ey = Y(0);
          sv("path", { d: `M${ex - 7} ${ey - 7} L${ex + 7} ${ey + 7} M${ex + 7} ${ey - 7} L${ex - 7} ${ey + 7}`, class: "bl-x" }, marks);
          sv("text", { x: Math.min(ex, px1 - 60), y: ey - 14, class: "bl-chalk bl-mark bad" }, marks).textContent = T({ cadet: "dark!", recruit: `dark at ${clock(n.emptyAfter)}`, operative: `empty ${clock(n.emptyAfter)}` });
        }
        if (done && n.lasts) {
          sun.classList.add("on");
          sv("text", { x: X(HOURS) - 32, y: Math.min(Y(at(n, HOURS - 1.4)) + 24, py1 - 8), class: "bl-chalk bl-mark good end" }, marks).textContent = T({ cadet: "made it!", recruit: `${Math.round(n.left).toLocaleString("en-US")} Wh left`, operative: `${Math.round(n.left).toLocaleString("en-US")} Wh left` });
        } else sun.classList.remove("on");
      },
      // earlier nights, faint and dashed (up to three)
      ghosts(list) {
        ghostL.innerHTML = "";
        list.forEach((n, i) => { const pts = n.pts.slice(); sv("path", { d: d(pts), class: "bl-ghost g" + i }, ghostL); });
      },
    };
  }

  return { FROM, HOURS, night, at, clock, glows, device, battery, strand, log };
});
