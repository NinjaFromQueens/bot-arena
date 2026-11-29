/*
 * The Archive run's page (ARC-1, docs/archive-run-plan.md), at /archive. Free play shows the six missions by area;
 * ?mission=arc-bench-* is a test bench (one target, a side view like the sensor lessons' simulators: the sound cone or
 * the laser goes out, and the reading comes back or doesn't) and ?mission=arc-dark|soft|glass is a run (a top-down
 * floor plan: Volt drives past each checkpoint, goes around what it notices, bumps what it misses). Each try asks a
 * fresh prediction, locked by the run button; Volt's wrong idea shows only after that (L13). The model (archive.js on
 * sensors.js) decides everything; this file draws it. Progress goes to cr-missions; in a class game, Missions.send.
 */
(function () {
  const LOOK = { guide: { pic: "/img/home/crew-glitch.webp", name: "Glitch" }, color: "#35c2b0" }; // the shared cards in this game's guide and chapter color (UI-1)
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const tier = () => (window.Tier ? Tier.current() : "recruit");
  const T = (v) => (window.Tier ? Tier.text(v, tier()) : v && typeof v === "object" ? v.recruit : v);
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
  const btn = (text, tip, onclick, cls) => { const b = el("button", cls || "btn", text); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = onclick; return b; };
  const wait = (ms) => new Promise((r) => setTimeout(r, RM ? Math.min(ms, 80) : ms));
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(location.search), MID = params.get("mission"), RUN = params.get("run");
  const AR = window.Archive, S = window.StorySound || { init() {}, loop() {}, play() {}, synth() {}, beep() {}, button() {} };
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const ICON = { camera: "📷", ultrasonic: "🔊", touch: "👆", lidar: "📡" };
  const PLAN = { dark: "arc_plan_dark", soft: "arc_plan_soft", glass: "arc_plan_glass" }; // painted floor plans (labeled placeholders until made)
  const VOLT_TOP = "arc_volt_top", VOLT_SIDE = "/assets/characters/volt/stage1_power.webp", GLITCH = "/img/home/crew-glitch.webp";
  const AREA_OF = { "bench-dark": "dark", "bench-soft": "soft", "bench-glass": "glass", dark: "dark", soft: "soft", glass: "glass" };
  let A = {}, M = {}, ORDER = [], glossary = {};
  const resolve = (ref) => (A[ref] && A[ref].made && A[ref].file) || null;
  const link = (mid) => `/archive?mission=${encodeURIComponent(mid)}${RUN ? "&run=" + encodeURIComponent(RUN) : ""}`;
  const sound = {
    ping: () => S.synth("tick"), laser: () => S.synth("blink"), bump: () => S.synth("thud"), pick: () => S.synth("click"),
    good: () => S.play("/assets/audio/sfx/enter.mp3", { vol: 0.55, max: 2 }), bad: () => S.play("/assets/audio/sfx/glitch.mp3", { vol: 0.4, max: 0.9 }),
  };
  // k from 0 to 1 over ms (straight to the end with reduced motion)
  const tween = (ms, fn) => new Promise((res) => {
    if (RM) { fn(1); return res(); }
    const t0 = performance.now(), step = (now) => { const k = Math.min(1, (now - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  const kitPic = (k) => { const src = resolve(k.pic); if (src) { const im = el("img"); im.src = src; im.alt = ""; return im; } return document.createTextNode(ICON[k.key]); };
  const reach = { ultrasonic: 4, lidar: 12, camera: 0, touch: 0 }; // how far each beam is drawn before it gives up (m)

  // ---- a sensor's signal going out (both views): resolves when the reading is in ----
  // g: an svg group; (x0, y0) the sensor; dir: +1 right; px: pixels per meter; d: the target's distance (m); r: the reading
  async function beam(g, key, x0, y0, px, d, r, opt = {}) {
    const tw = (ms, fn) => tween(ms * (opt.speed || 1), fn);
    const end = x0 + d * px, beamG = sv("g", { class: "beam" }, g);
    if (key === "ultrasonic") {
      sound.ping();
      const cone = 15 * (Math.PI / 180), stopAt = r.reason === "far" ? x0 + reach.ultrasonic * px : end;
      const arcs = [0, 1, 2].map(() => sv("path", { fill: "none", stroke: "#8fd3ff", "stroke-width": 3, opacity: 0.9 }, beamG));
      const arcAt = (p, x) => { const rr = Math.max(4, x - x0); return `M ${x0 + rr * Math.cos(cone)} ${y0 - rr * Math.sin(cone)} A ${rr} ${rr} 0 0 1 ${x0 + rr * Math.cos(cone)} ${y0 + rr * Math.sin(cone)}`; };
      await tw(700, (k) => arcs.forEach((a, i) => { const kk = Math.max(0, Math.min(1, k * 1.25 - i * 0.12)); a.setAttribute("d", arcAt(0, x0 + (stopAt - x0) * kk)); a.setAttribute("opacity", r.reason === "far" ? String(0.9 * (1 - kk * 0.8)) : "0.9"); }));
      if (r.ok) { arcs.forEach((a) => a.setAttribute("stroke", "#4fd18b")); await tw(550, (k) => arcs.forEach((a, i) => { const kk = Math.max(0, Math.min(1, k * 1.25 - i * 0.12)); const x = end - (end - x0) * kk; const rr = Math.max(4, end - x); a.setAttribute("d", `M ${end - rr * Math.cos(cone)} ${y0 - rr * Math.sin(cone)} A ${rr} ${rr} 0 0 0 ${end - rr * Math.cos(cone)} ${y0 + rr * Math.sin(cone)}`); })); }
      else if (r.reason === "tilt") await tw(500, (k) => arcs.forEach((a, i) => a.setAttribute("transform", `translate(${k * 20} ${-k * (90 + i * 20)}) rotate(${-k * 50} ${end} ${y0})`)));
      else await tw(400, (k) => arcs.forEach((a) => a.setAttribute("opacity", String(0.9 * (1 - k)))));
    } else if (key === "lidar") {
      sound.laser();
      const to = r.reason === "pass" ? (opt.past || end + 200) : r.reason === "far" ? x0 + reach.lidar * px : end;
      const line = sv("line", { x1: x0, y1: y0, x2: x0, y2: y0, stroke: "#ff4d5e", "stroke-width": 2.5 }, beamG);
      await tw(450, (k) => line.setAttribute("x2", x0 + (to - x0) * k));
      if (r.ok) { sv("circle", { cx: end, cy: y0, r: 6, fill: "#ff4d5e" }, beamG); line.setAttribute("stroke", "#4fd18b"); }
      else await tw(300, (k) => line.setAttribute("opacity", String(1 - k)));
    } else if (key === "camera") {
      const wedge = sv("path", { d: `M ${x0} ${y0} L ${x0 + 3 * px} ${y0 - 1.2 * px} L ${x0 + 3 * px} ${y0 + 1.2 * px} Z`, fill: r.ok ? "rgba(255,226,140,.35)" : "rgba(255,226,140,.06)" }, beamG);
      await tw(450, (k) => wedge.setAttribute("opacity", String(k)));
      if (!r.ok) { const q = sv("text", { x: x0 + 34, y: y0 - 24, fill: "#ffd36b", "font-size": 30, "font-family": "Chakra Petch, sans-serif", "font-weight": 700 }, beamG); q.textContent = "?"; }
    } else { // touch: the whisker reaches only as far as itself
      const w = sv("line", { x1: x0, y1: y0, x2: x0, y2: y0, stroke: "#efe6d6", "stroke-width": 3, "stroke-linecap": "round" }, beamG);
      await tw(350, (k) => w.setAttribute("x2", x0 + 0.25 * px * k));
    }
    await wait(250);
    return beamG;
  }
  // the reading, as a little tag over the target
  function tag(g, x, y, r, key) {
    const t = tier(), ok = r.ok;
    const text = ok ? (t === "cadet" ? "✓" : r.time != null ? `${r.dist.toFixed(2)} m${t === "operative" ? " · " + AR_time(r.time) : ""}` : "✓") : "✗";
    const box = sv("g", {}, g), w = Math.max(34, text.length * 10 + 16);
    sv("rect", { x: x - w / 2, y: y - 22, width: w, height: 28, rx: 7, fill: ok ? "#123b27" : "#3d1414", stroke: ok ? "#4fd18b" : "#ff6b6b", "stroke-width": 2 }, box);
    const tx = sv("text", { x, y: y - 3, fill: ok ? "#4fd18b" : "#ff8a8a", "font-size": 15, "font-family": "JetBrains Mono, monospace", "text-anchor": "middle" }, box); tx.textContent = text;
    return box;
  }
  const AR_time = (s) => (s < 1e-6 ? (s * 1e9).toFixed(1) + " ns" : (s * 1000).toFixed(1) + " ms");

  // ---- the side view (benches): Volt on the left, the target at its real distance on a meter ruler ----
  const BW = 900, BH = 320, FLOOR = 260, BX0 = 178, BY0 = 196, BPX = 110;
  function sideThing(g, thing, x) {
    const grp = sv("g", {}, g);
    if (thing === "shelf" || thing === "leaning") {
      const inner = sv("g", thing === "leaning" ? { transform: `rotate(-35 ${x + 46} ${FLOOR})` } : {}, grp);
      sv("rect", { x, y: FLOOR - 170, width: 46, height: 170, rx: 3, fill: "#5a3d26", stroke: "#2b1c10", "stroke-width": 2 }, inner);
      const cols = ["#b5543a", "#3f7a8c", "#c9a24a", "#6a4c8c", "#4f7d45"];
      for (let i = 0; i < 5; i++) { sv("line", { x1: x, y1: FLOOR - 34 * i, x2: x + 46, y2: FLOOR - 34 * i, stroke: "#2b1c10", "stroke-width": 2 }, inner); for (let b = 0; b < 4; b++) sv("rect", { x: x + 4 + b * 10, y: FLOOR - 34 * (i + 1) + 6, width: 8, height: 26, fill: cols[(i + b) % 5] }, inner); }
    } else if (thing === "curtain") {
      let d = `M ${x} ${FLOOR - 190}`; for (let i = 0; i <= 8; i++) d += ` Q ${x + (i % 2 ? 22 : -6)} ${FLOOR - 190 + i * 23 + 11} ${x + 8} ${FLOOR - 190 + (i + 1) * 23}`;
      sv("path", { d: d + ` L ${x + 36} ${FLOOR} L ${x + 36} ${FLOOR - 190} Z`, fill: "#7a1f2b", stroke: "#3b0b12", "stroke-width": 2 }, grp);
      sv("rect", { x: x - 6, y: FLOOR - 196, width: 52, height: 8, rx: 4, fill: "#c9a24a" }, grp);
    } else if (thing === "farwall") {
      sv("rect", { x, y: FLOOR - 230, width: 40, height: 230, fill: "#4a4652", stroke: "#2b2733", "stroke-width": 2 }, grp);
      for (let i = 1; i < 7; i++) sv("line", { x1: x, y1: FLOOR - 33 * i, x2: x + 40, y2: FLOOR - 33 * i, stroke: "#36323d", "stroke-width": 2 }, grp);
    } else { // a glass case on a stand
      sv("rect", { x: x + 6, y: FLOOR - 50, width: 54, height: 50, fill: "#3a3036" }, grp);
      sv("rect", { x, y: FLOOR - 150, width: 66, height: 100, fill: "rgba(170,220,255,.14)", stroke: "rgba(200,238,255,.85)", "stroke-width": 2 }, grp);
      sv("line", { x1: x + 12, y1: FLOOR - 140, x2: x + 26, y2: FLOOR - 70, stroke: "rgba(255,255,255,.7)", "stroke-width": 3 }, grp);
    }
    return grp;
  }
  function benchScene(stage, m, ch) {
    stage.innerHTML = "";
    const B = AR.BENCHES[m.setting], t = B.targets[ch.target] || B.targets[0], light = B.lightChoice ? ch.light === 1 : false;
    const svg = sv("svg", { viewBox: `0 0 ${BW} ${BH}`, role: "img", "aria-label": `Volt and the ${AR.T(AR.THINGS[t.thing].name, tier())}, ${t.dist} m away` });
    const bg = sv("image", { href: "/assets/scenes/archive.webp", x: 0, y: 0, width: BW, height: BH, preserveAspectRatio: "xMidYMid slice", opacity: 0.55 }, svg);
    bg.onerror = () => bg.remove();
    sv("rect", { x: 0, y: FLOOR, width: BW, height: BH - FLOOR, fill: "#1d1a22" }, svg);
    // the ruler: a tick every meter from the sensor
    const ruler = sv("g", {}, svg);
    for (let mtr = 0; mtr <= 6; mtr++) { const x = BX0 + mtr * BPX; sv("line", { x1: x, y1: FLOOR + 14, x2: x, y2: FLOOR + 26, stroke: "#8a8596", "stroke-width": 2 }, ruler); const lb = sv("text", { x, y: FLOOR + 46, fill: "#b9b4c4", "font-size": 14, "font-family": "JetBrains Mono, monospace", "text-anchor": "middle" }, ruler); lb.textContent = mtr + " m"; }
    sv("line", { x1: BX0, y1: FLOOR + 20, x2: BX0 + 6 * BPX, y2: FLOOR + 20, stroke: "#8a8596", "stroke-width": 2 }, ruler);
    const tx = BX0 + t.dist * BPX;
    sideThing(svg, t.thing, tx);
    const volt = sv("image", { href: VOLT_SIDE, x: 10, y: FLOOR - 160, height: 160, width: 170 }, svg);
    volt.setAttribute("preserveAspectRatio", "xMidYMax meet");
    // the dark (the Archive's power is off); the flashlight lights a cone in front of Volt
    sv("rect", { x: 0, y: 0, width: BW, height: BH, fill: "#05040a", opacity: light ? 0.12 : 0.48, "pointer-events": "none" }, svg);
    if (light) sv("path", { d: `M ${BX0} ${BY0} L ${BW} ${BY0 - 170} L ${BW} ${BY0 + 120} Z`, fill: "rgba(255,226,140,.12)" }, svg);
    stage.appendChild(svg);
    return { svg, tx };
  }

  // ---- the top-down view (runs): the corridor, the checkpoints, Volt ----
  const RW = 1000, RH = 380, LANE = 185, AROUND = 300, RPX = 40;
  const XS = { dark: [270, 500, 760], soft: [240, 430, 610, 950], glass: [280, 520, 760] };
  function topThing(g, thing, x) {
    const grp = sv("g", {}, g);
    if (thing === "shelf") { sv("rect", { x: x - 18, y: 110, width: 36, height: 150, rx: 3, fill: "#5a3d26", stroke: "#2b1c10", "stroke-width": 2 }, grp); for (let i = 1; i < 6; i++) sv("line", { x1: x - 18, y1: 110 + i * 25, x2: x + 18, y2: 110 + i * 25, stroke: "#2b1c10", "stroke-width": 1.5 }, grp); }
    else if (thing === "leaning") sv("rect", { x: x - 18, y: 105, width: 36, height: 150, rx: 3, fill: "#5a3d26", stroke: "#2b1c10", "stroke-width": 2, transform: `rotate(35 ${x} 180)` }, grp);
    else if (thing === "curtain") { let d = `M ${x - 10} 100`; for (let i = 0; i < 7; i++) d += ` q 16 11 0 22`; sv("path", { d: d + ` L ${x + 14} 254 L ${x + 14} 100 Z`, fill: "#7a1f2b", stroke: "#3b0b12", "stroke-width": 2 }, grp); }
    else if (thing === "farwall") sv("rect", { x: x - 12, y: 60, width: 30, height: 270, fill: "#4a4652", stroke: "#2b2733", "stroke-width": 2 }, grp);
    else if (thing === "glass") { sv("rect", { x: x - 26, y: 115, width: 52, height: 130, fill: "rgba(170,220,255,.16)", stroke: "rgba(200,238,255,.9)", "stroke-width": 2 }, grp); sv("line", { x1: x - 16, y1: 125, x2: x - 4, y2: 175, stroke: "rgba(255,255,255,.7)", "stroke-width": 3 }, grp); }
    else { sv("rect", { x: x - 5, y: 64, width: 10, height: 262, fill: "rgba(170,220,255,.22)", stroke: "rgba(200,238,255,.95)", "stroke-width": 2 }, grp); } // a glass door across the corridor
    return grp;
  }
  function voltToken(g) {
    const src = resolve(VOLT_TOP), grp = sv("g", {}, g);
    if (src) sv("image", { href: src, x: -26, y: -26, width: 52, height: 52 }, grp);
    else { sv("circle", { r: 20, fill: "#e8e2d4", stroke: "#2b2733", "stroke-width": 3 }, grp); sv("circle", { cx: 9, r: 6, fill: "#6cc4ff" }, grp); sv("circle", { cx: -8, cy: -11, r: 3.5, fill: "#f46524" }, grp); }
    sv("circle", { r: 60, fill: "url(#glow)", "pointer-events": "none" }, grp);
    return grp;
  }
  function runScene(stage, m) {
    stage.innerHTML = "";
    const area = AR.AREAS[m.setting], xs = XS[m.setting];
    const svg = sv("svg", { viewBox: `0 0 ${RW} ${RH}`, role: "img", "aria-label": `A floor plan of ${AR.T(area.name, tier()).toLowerCase()}` });
    const defs = sv("defs", {}, svg), gr = sv("radialGradient", { id: "glow" }, defs);
    sv("stop", { offset: "0", "stop-color": "rgba(108,196,255,.28)" }, gr); sv("stop", { offset: "1", "stop-color": "rgba(108,196,255,0)" }, gr);
    const plan = resolve(PLAN[m.setting]);
    if (plan) sv("image", { href: plan, x: 0, y: 0, width: RW, height: RH, preserveAspectRatio: "xMidYMid slice" }, svg);
    else { // the floor plan isn't painted yet: a labeled placeholder (A8)
      sv("rect", { x: 0, y: 0, width: RW, height: RH, fill: "#1b1922" }, svg);
      const lb = sv("text", { x: RW - 12, y: RH - 12, fill: "#5d586a", "font-size": 13, "font-family": "JetBrains Mono, monospace", "text-anchor": "end" }, svg); lb.textContent = PLAN[m.setting] + " (art not made yet)";
    }
    if (!plan) { sv("rect", { x: 0, y: 40, width: RW, height: 26, fill: "#2a2631" }, svg); sv("rect", { x: 0, y: 324, width: RW, height: 26, fill: "#2a2631" }, svg); } // the corridor's walls (the paintings have their own)
    sv("line", { x1: 30, y1: LANE, x2: RW - 30, y2: LANE, stroke: "rgba(255,255,255,.12)", "stroke-width": 2, "stroke-dasharray": "8 10" }, svg);
    const things = area.checks.map((c, i) => topThing(svg, c.thing, xs[i]));
    sv("rect", { x: 0, y: 0, width: RW, height: RH, fill: "#05040a", opacity: 0.42, "pointer-events": "none" }, svg); // the dark
    const fx = sv("g", {}, svg), volt = voltToken(svg);
    volt.setAttribute("transform", `translate(40 ${LANE})`);
    stage.appendChild(svg);
    return { svg, fx, volt, things, xs };
  }
  const place = (v, x, y, ang = 0) => v.setAttribute("transform", `translate(${x} ${y}) rotate(${ang})`);

  // ---- the page ----
  function intro(kick, title, say) {
    const box = $("intro"); box.innerHTML = ""; box.hidden = false;
    box.append(el("span", "kick", kick), el("h2", "", title));
    if (say) { const p = el("p", ""); p.append(el("b", "", "Glitch: "), document.createTextNode(say)); box.appendChild(p); }
  }
  function list() {
    $("tolist").hidden = true; $("tolesson").href = "/learn#lesson-sensors";
    intro("THE ARCHIVE", T({ cadet: "Help Volt in the dark", recruit: "Guide Volt through the dark Archive", operative: "Guide Volt through the Archive" }), T({ cadet: "It's dark in there. Pick the right sensor so Volt doesn't bump anything!", recruit: "The power's out down here. Test Volt's sensors first, then pick the one that gets it through each room without a bump.", operative: "No power, fragile stacks, a sleeping Sentinel. Bench-test each sensor, then choose one per area." }));
    const main = $("main"); main.innerHTML = "";
    const prog = ls.get("cr-missions", {});
    for (const key of ["dark", "soft", "glass"]) {
      const sec = el("section", "area"); sec.appendChild(el("h3", "", T(AR.AREAS[key].name)));
      const grid = el("div", "prints");
      ORDER.filter((mid) => AREA_OF[M[mid].setting] === key).forEach((mid) => {
        const m = M[mid], done = !!(prog[mid] && prog[mid].goal), bench = !!AR.BENCHES[m.setting];
        const card = el("a", "print"); card.href = link(mid); card.setAttribute("data-tip", `Open ${T(m.title)}.`);
        const pc = el("div", "pic", bench ? "🔬" : "🤖"); pc.style.backgroundImage = 'url("/assets/scenes/archive.webp")';
        card.append(pc, el("span", "kick", bench ? T({ cadet: "TEST", recruit: "TEST BENCH", operative: "BENCH TEST" }) : T({ cadet: "GO!", recruit: "THE RUN", operative: "THE RUN" })), el("h4", "", T(m.title)), el("p", "", Missions.text(m, "brief", tier())), el("span", "st", done ? "✓ Done" : prog[mid] ? `${prog[mid].tries} ${prog[mid].tries === 1 ? "try" : "tries"}` : "Not tried yet"), el("span", "btn go" + (done ? " ghost" : ""), done ? "Do it again" : "Start"));
        if (done) card.appendChild(el("span", "solved", "DONE"));
        grid.appendChild(card);
      });
      sec.appendChild(grid); main.appendChild(sec);
    }
  }
  function save(m, right, goal) {
    const prog = ls.get("cr-missions", {}), p = prog[m.id] || { tries: 0, firstRight: null, goal: false }; // this device only
    p.tries++; if (p.firstRight === null) p.firstRight = right; p.goal = p.goal || goal; prog[m.id] = p; ls.set("cr-missions", prog);
  }

  function mission(m) {
    $("intro").hidden = true; $("tolesson").href = "/learn#lesson-" + m.lesson;
    const t0 = tier(), bench = !!AR.BENCHES[m.setting], B = AR.BENCHES[m.setting];
    const main = $("main"); main.innerHTML = "";
    const desk = el("div", "desk"), stage = el("div", "stage"), side = el("aside", "side"), result = el("div"); result.id = "result";
    const who = el("div", "who"), face = el("img"); face.src = GLITCH; face.alt = "Glitch";
    const tx = el("div"); tx.append(el("span", "kick", `${T(AR.AREAS[AREA_OF[m.setting]].name).toUpperCase()} · ${bench ? "TEST" : "RUN"}`), el("h2", "", T(m.title)));
    const p = el("p"); p.append(el("b", "", "Glitch: "), document.createTextNode(Missions.text(m, "brief", t0))); tx.appendChild(p); who.append(face, tx);
    const st = { choice: Object.assign({}, m.start), tries: [], busy: false, pc: null, pred: null, shown: false, voltSaid: false };
    const picks = el("div"), pbox = el("div"), go = btn(bench ? T({ cadet: "Test it!", recruit: "Test it", operative: "Run the test" }) : T({ cadet: "Go, Volt!", recruit: "Send Volt in", operative: "Start the run" }), bench ? "Fire the sensor at the target. Make your prediction first." : "Volt drives through with the sensor you picked. Make your prediction first.", () => run(), "btn big"), change = el("div", "changeline");
    side.append(who, picks, pbox, go, change);
    desk.append(stage, side); main.append(desk, result);

    function chipRow(label, values, key, render) {
      const box = el("div", "pick"), row = el("div", "chips"); box.append(el("span", "", label), row);
      values.forEach((v) => {
        const c = el("button", "chip" + (render.icon ? "" : " text")); c.type = "button"; c.setAttribute("aria-pressed", String(st.choice[key] === v)); c.setAttribute("data-tip", render.tip(v));
        if (render.icon) { const ic = el("span", "ic"); ic.appendChild(render.icon(v)); c.appendChild(ic); }
        c.appendChild(el("span", "", render.label(v)));
        c.onclick = () => { if (st.busy) return; st.choice[key] = v; sound.pick(); if (st.shown) fresh(); else draw(); drawPicks(); };
        row.appendChild(c);
      });
      return box;
    }
    function drawPicks() {
      picks.innerHTML = ""; picks.style.display = "grid"; picks.style.gap = "10px";
      picks.appendChild(chipRow(T({ cadet: "Volt's sensor", recruit: "Volt's sensor", operative: "Sensor" }), m.allow.sensor, "sensor", { icon: (v) => kitPic(AR.KIT[v]), label: (v) => T(AR.KIT[v].name), tip: (v) => `${T(AR.KIT[v].name)}: ${T(AR.KIT[v].does)}` }));
      if (m.allow.light) picks.appendChild(chipRow(T({ cadet: "Light", recruit: "Flashlight", operative: "Lighting" }), m.allow.light, "light", { label: (v) => (v ? T({ cadet: "Light on", recruit: "Flashlight on", operative: "Lit" }) : T({ cadet: "Dark", recruit: "Flashlight off", operative: "Dark" })), tip: (v) => (v ? "Light up the bench, to compare." : "The Archive's real conditions: no light at all.") }));
      if (m.allow.target) picks.appendChild(chipRow(T({ cadet: "What to test", recruit: "Target", operative: "Target" }), m.allow.target, "target", { label: (v) => { const t = B.targets[v], n = AR.T(AR.THINGS[t.thing].name, tier()); return `${n.charAt(0).toUpperCase() + n.slice(1)} · ${t.dist} m`; }, tip: (v) => `Put the ${AR.T(AR.THINGS[B.targets[v].thing].name, tier())} ${B.targets[v].dist} m in front of Volt.` }));
    }
    let view = null;
    const draw = () => { view = bench ? benchScene(stage, m, Missions.choice(m, st.choice)) : runScene(stage, m); if (!bench) { const h = el("div", "hud", `${AR.AREAS[m.setting].checks.length} ${T({ cadet: "things in the way", recruit: "checkpoints", operative: "checkpoints" })}`); stage.appendChild(h); } };
    function newPrediction() {
      st.pred = null;
      st.pc = Cards.predict(pbox, { ...LOOK, question: Missions.text(m, "question", t0), options: Missions.options(m, t0), go: go.textContent, kicker: st.tries.length ? T({ cadet: "Guess again", recruit: "Predict this try", operative: "Predict this try" }) : "Your first call", onPick: (v) => (st.pred = v) });
    }
    const fresh = () => { result.innerHTML = ""; st.shown = false; go.disabled = false; newPrediction(); draw(); };

    async function animateBench(ch) {
      const b = AR.bench(m.setting, ch), g = sv("g", {}, view.svg);
      await beam(g, b.sensor, BX0, BY0, BPX, b.dist, b.read, { past: BW - 20 });
      tag(g, view.tx + 28, FLOOR - 200, b.read, b.sensor);
      return b;
    }
    async function animateRun(ch) {
      const r = AR.run(m.setting, ch), area = AR.AREAS[m.setting], xs = view.xs, volt = view.volt, fx = view.fx, hud = stage.querySelector(".hud");
      let x = 40, y = LANE;
      const move = (x1, y1, ms) => { const xa = x, ya = y; return tween(ms, (k) => { const e = ease(k); place(volt, xa + (x1 - xa) * e, ya + (y1 - ya) * e, Math.atan2(y1 - ya, x1 - xa) * 57.3 * Math.sin(k * Math.PI)); }).then(() => { x = x1; y = y1; place(volt, x, y); }); };
      for (let i = 0; i < r.steps.length; i++) {
        const s = r.steps[i], c = area.checks[i], xt = xs[i];
        if (hud) hud.textContent = `${T({ cadet: "Thing", recruit: "Checkpoint", operative: "Checkpoint" })} ${i + 1} ${T({ cadet: "of", recruit: "of", operative: "/" })} ${area.checks.length}`;
        const notice = Math.max(x + 10, xt - c.dist * RPX - 22);
        await move(notice, LANE, 420);
        const g = sv("g", {}, fx), bg = await beam(g, r.sensor, x + 20, LANE, RPX, c.dist + 0.5 / RPX * 22, s.read, { past: RW - 20, speed: 0.65 });
        tag(g, xt, 92, s.read, r.sensor);
        if (s.ok && c.need === "measure") { sv("line", { x1: x + 20, y1: LANE + 40, x2: xt - 12, y2: LANE + 40, stroke: "#4fd18b", "stroke-width": 2, "marker-end": "" }, g); const lb = sv("text", { x: (x + xt) / 2, y: LANE + 62, fill: "#4fd18b", "font-size": 16, "font-family": "JetBrains Mono, monospace", "text-anchor": "middle" }, g); lb.textContent = `${c.dist} m ${T({ cadet: "mapped", recruit: "on the map", operative: "mapped" })}`; await wait(500); }
        else if (s.ok) { await wait(150); bg.remove(); if (c.thing === "glassdoor") { view.things[i].setAttribute("opacity", "0.25"); await move(xt + 50, LANE, 450); } else { await move(xt - 30, AROUND, 300); await move(xt + 50, AROUND, 320); await move(xt + 90, LANE, 280); } }
        else if (c.need === "measure") { const q = sv("text", { x: xt - 60, y: LANE + 8, fill: "#ff8a8a", "font-size": 40, "font-family": "Chakra Petch, sans-serif", "font-weight": 700 }, g); q.textContent = "?"; await wait(300); }
        else { await move(xt - 34, LANE, 320); sound.bump(); stage.classList.remove("shake"); void stage.offsetWidth; stage.classList.add("shake"); await wait(350); }
      }
      if (r.through && r.steps[r.steps.length - 1].need !== "measure") await move(RW - 50, LANE, 400);
      return r;
    }

    async function run() {
      if (st.busy) return;
      if (st.pred == null) { const c = st.pc.card; c.classList.remove("nudge"); void c.offsetWidth; c.classList.add("nudge"); st.pc.say(T({ cadet: "Make your guess first!", recruit: "Predict first.", operative: "Commit to a prediction first." })); return; }
      st.busy = true; st.pc.lock(); go.disabled = true; picks.querySelectorAll("button").forEach((b) => (b.disabled = true));
      const choice = Missions.choice(m, st.choice), out = Missions.result(m, choice), ans = Missions.answer(m, choice), right = st.pred === ans;
      draw();
      // Volt's wrong idea, only after the prediction is locked (L13), once per visit
      if (!bench && !st.voltSaid) { st.voltSaid = true; S.beep("curious"); const say = el("div", "say"); say.append(el("b", "", "Volt "), document.createTextNode(T(AR.AREAS[m.setting].volt))); stage.appendChild(say); await wait(2200); say.remove(); }
      const res = bench ? await animateBench(choice) : await animateRun(choice);
      const ok = bench ? res.found : res.through;
      const stamp = el("div", "bigstamp " + (ok ? "good" : "bad"), bench ? (res.found ? T({ cadet: "FOUND IT!", recruit: "FOUND", operative: "RETURN" }) : T({ cadet: "MISSED!", recruit: "MISSED", operative: "NO RETURN" })) : res.through ? T({ cadet: "MADE IT!", recruit: "THROUGH!", operative: "CLEAR" }) : res.steps[res.stopAt].result === "gap" ? T({ cadet: "MAP HOLE", recruit: "MAP GAP", operative: "MAP GAP" }) : T({ cadet: "BUMP!", recruit: "BUMP!", operative: "CONTACT" }));
      stage.appendChild(stamp);
      if (out.goal) { sound.good(); setTimeout(() => S.beep("excited"), 450); } else sound.bad();
      // the record: this device, the teacher's board, the one-change line
      const prev = st.tries[st.tries.length - 1]; st.tries.push({ choice, pred: st.pred });
      save(m, right, out.goal); Missions.send(m, st.pred, choice);
      const ch = prev ? Missions.changes(m, prev.choice, choice) : null;
      change.textContent = ch ? (ch.n === 1 ? T({ cadet: "You changed one thing. Good!", recruit: "You changed one thing: a fair test.", operative: "One change: a controlled test." }) : ch.n === 0 ? T({ cadet: "Same as last time.", recruit: "Nothing changed since the last try.", operative: "No change since the last test." }) : `${T({ cadet: "You changed", recruit: "You changed", operative: "Changed" })} ${ch.n} ${T({ cadet: "things. Try one at a time!", recruit: "things. Change one at a time to know which one mattered.", operative: "variables: change one at a time to isolate the cause." })}`) : "";
      result.innerHTML = "";
      result.appendChild(el("div", "verdict " + (right ? "good" : "bad"), right ? T({ cadet: "Your guess was right!", recruit: "Your prediction was right.", operative: "Prediction confirmed." }) : T({ cadet: "Your guess was wrong this time.", recruit: "Not what you predicted. Here's why.", operative: "Prediction refuted. Here's why." })));
      const e = AR.report(m, choice, t0), box = el("div");
      Cards.explain(box, e, { guide: LOOK.guide, glossary, onTry: (c) => { Object.assign(st.choice, c); fresh(); drawPicks(); stage.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" }); } });
      result.appendChild(box);
      const acts = el("div", "acts"), next = ORDER[ORDER.indexOf(m.id) + 1];
      acts.appendChild(btn(out.goal ? T({ cadet: "Try another", recruit: "Try another sensor", operative: "Test another setup" }) : T({ cadet: "Try again", recruit: "Next try", operative: "Next try" }), "Change one thing and test again.", () => { fresh(); drawPicks(); }, "btn ghost"));
      if (out.goal && next) { const a = el("a", "btn", `${T({ cadet: "Next", recruit: "Next", operative: "Next" })}: ${T(M[next].title)}`); a.href = link(next); a.setAttribute("data-tip", `Open ${T(M[next].title)}.`); acts.appendChild(a); }
      const back = el("a", "btn ghost", "The Archive"); back.href = "/archive"; back.setAttribute("data-tip", "Back to all six missions."); acts.appendChild(back);
      result.appendChild(acts);
      st.busy = false; st.shown = true; picks.querySelectorAll("button").forEach((b) => (b.disabled = false));
      result.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
    }
    drawPicks(); newPrediction(); draw();
  }

  Promise.all([get("/data/missions/index.json"), get("/assets/story-assets.json"), get("/data/glossary.json")])
    .then(([mi, assets, gl]) => {
      A = assets.assets || {}; glossary = Object.fromEntries(gl.map((g) => [g.id, g]));
      return Promise.all(mi.map((id) => get(`/data/missions/${id}.json`))).then((ms) => {
        Missions.register("archive", AR.MISSION);
        for (const m of ms.filter((x) => x.game === "archive")) { M[m.id] = m; ORDER.push(m.id); }
      });
    })
    .then(() => {
      let simple = false; try { const v = localStorage.getItem("cr-simple"); simple = v === "1" || (v == null && !!(navigator.connection && navigator.connection.saveData)); } catch {}
      if (!simple) { const im = new Image(); im.onload = () => document.body.classList.add("painted"); im.src = "/assets/scenes/archive.webp"; }
      S.init(A); S.button($("snd"));
      S.loop("music", "music_archive", { kind: "music", stand: "/assets/audio/music/archive.mp3" }); // the Archive's music and ambience (made for Echo Lab)
      S.loop("ambience", "amb_archive", { kind: "ambience", stand: "/assets/audio/ambient/archive.mp3" });
      const m = M[MID];
      if (!MID) list(); else if (!m) intro("THE ARCHIVE", "That mission isn't here", "Check the link, or pick one from the Archive."); else mission(m);
      window.__archive = { M, ORDER };
    })
    .catch(() => intro("THE ARCHIVE", "The Archive didn't load", "Check your connection and refresh the page."));
})();
