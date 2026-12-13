/*
 * The Power Lab's page (PWR-2, docs/power-lab-plan.md), at /power. Free play lists every bench and mission as prints;
 * ?mission=<id> opens one. A loop mission is a circuit on Torque's bench: the battery and numbered slots, filled from
 * the parts box by dragging or by tapping the part, then the slot (tapping a switch in the loop flips it; Torque fixed
 * the slots a mission doesn't let you change). Each try gets a fresh prediction, locked by Connect the battery. Then the
 * current flows (or doesn't), the lamps glow by how much power they get, and a short circuit is stopped by Torque before
 * anything gets hot. The sun and rooftop scenes come from sunsky.js, the batteries, devices and June's battery log from
 * batterylog.js. The model (power.js) decides everything; this file draws it. Progress goes to cr-missions on this
 * device; in a class game, Missions.send reports each try to the teacher's board.
 */
(function () {
  const LOOK = { guide: { pic: "/img/home/crew-june.webp", name: "June" }, color: "#f7b733" }; // the shared cards in this game's guide and chapter color (UI-1)
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const tier = () => (window.Tier ? Tier.current() : "recruit");
  const T = (v) => (window.Tier ? Tier.text(v, tier()) : v && typeof v === "object" ? v.recruit : v);
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
  const btn = (text, tip, onclick, cls) => { const b = el("button", cls || "btn", text); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = onclick; return b; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(location.search), MID = params.get("mission"), RUN = params.get("run");
  const P = window.Power, S = window.StorySound || { init() {}, loop() {}, play() {}, synth() {}, beep() {}, button() {} };
  let M = {}, ORDER = [], glossary = {}, LESSON = {};
  const link = (mid) => `/power?mission=${encodeURIComponent(mid)}${RUN ? "&run=" + encodeURIComponent(RUN) : ""}`;
  const isBench = (m) => /-bench-/.test(m.id);
  const onRoof = (m) => m.setting === "sun" || m.setting === "roof"; // the hidden rooftop (lesson E5); everything else is in the Workshop
  const kicker = (m, inList) => (isBench(m) ? (onRoof(m) ? T({ cadet: "TEST PANEL", recruit: "BUILD · ROOFTOP BENCH", operative: "BUILD · TEST BENCH" }) : inList ? T({ cadet: "TEST BENCH", recruit: "BUILD · TEST BENCH", operative: "BUILD · TEST BENCH" }) : T({ cadet: "TORQUE'S BENCH", recruit: "BUILD · TORQUE'S BENCH", operative: "BUILD · TEST BENCH" })) : onRoof(m) ? T({ cadet: "MISSION", recruit: "MISSION · THE HIDDEN ROOFTOP", operative: "MISSION · THE HIDDEN ROOFTOP" }) : T({ cadet: "MISSION", recruit: "MISSION · THE WORKSHOP", operative: "MISSION · THE WORKSHOP" }));
  const GO = {
    sun: [{ cadet: "Test it!", recruit: "Read the meter", operative: "Read the meter" }, "Read Torque's meter and see how many watts the panel makes. Make your prediction first."],
    roof: [{ cadet: "Start the morning!", recruit: "Run the morning", operative: "Run 6:00 to 9:00" }, "Watch the sun come up from 6:00 to 9:00 and see how much the battery charges. Make your prediction first."],
    battery: [{ cadet: "Hook it up!", recruit: "Hook it up", operative: "Start the timer" }, "Clip the battery on and start Torque's timer. Make your prediction first."],
    night: [{ cadet: "Start the night!", recruit: "Run the night", operative: "Run 18:00 to 6:00" }, "Run the night from 18:00 to sunrise and watch June's battery log. Make your prediction first."],
    day: [{ cadet: "Start the day!", recruit: "Run the day", operative: "Run 6:00 to 6:00" }, "Run a whole day, from sunrise to the next sunrise, and watch June's battery log. Make your prediction first."],
  };
  const sound = {
    place: () => S.play("sfx_rep_clunk", { synth: "thud", vol: 0.5 }),
    flip: () => S.synth("click"),
    clip: () => S.synth("tick"),
    hum: () => S.synth("sweep"),
    stop: () => S.synth("thud"),
    good: () => S.play("/assets/audio/sfx/enter.mp3", { vol: 0.55, max: 2 }),
    bad: () => S.play("/assets/audio/sfx/glitch.mp3", { vol: 0.4, max: 0.9 }),
  };

  // ---- the parts: a slot holds P.MISSION's SLOT values (0 wire, 1 gap, 2 open switch, 3 closed switch, 4 lamp) ----
  const WORD = [
    { cadet: "a wire", recruit: "a wire", operative: "a wire" },
    { cadet: "a gap", recruit: "a gap", operative: "a gap" },
    { cadet: "a switch, off", recruit: "an open switch (off)", operative: "an open switch" },
    { cadet: "a switch, on", recruit: "a closed switch (on)", operative: "a closed switch" },
    { cadet: "a lamp", recruit: "a lamp", operative: "a 12 V, 3 W lamp" },
  ];
  const TRAY = [
    { v: 0, name: "Wire", tip: "A piece of wire. Current goes straight through it." },
    { v: 2, name: "Switch", tip: "A switch. It goes in off (open); tap it in the loop to turn it on." },
    { v: 4, name: { cadet: "Lamp", recruit: "Lamp", operative: "12 V lamp" }, tip: "A 12 V lamp from the scrap box." },
    { v: 1, name: { cadet: "Take out", recruit: "Take it out", operative: "Remove" }, tip: "Take the part out of a slot and leave a gap." },
  ];
  // one part, drawn along a wire from x -48 to 48 at y 0 (the slot turns it to fit its side of the loop)
  function drawPart(g, v, cls) {
    const line = (x1, x2, c = "w") => sv("line", { x1, y1: 0, x2, y2: 0, class: c }, g);
    if (v === 0) line(-48, 48);
    else if (v === 1) { line(-48, -16); line(16, 48); sv("circle", { cx: -16, cy: 0, r: 5, class: "end" }, g); sv("circle", { cx: 16, cy: 0, r: 5, class: "end" }, g); }
    else if (v === 2 || v === 3) {
      line(-48, -22); line(22, 48);
      const lev = sv("line", { x1: -22, y1: 0, x2: 24, y2: 0, class: "lever" }, g); if (v === 2) lev.setAttribute("transform", "rotate(-34 -22 0)");
      sv("circle", { cx: -22, cy: 0, r: 6, class: "term" }, g); sv("circle", { cx: 22, cy: 0, r: 6, class: "term" }, g);
      const k = sv("circle", { cx: 24, cy: 0, r: 4.5, class: "knob" }, g); if (v === 2) k.setAttribute("transform", "rotate(-34 -22 0)");
    } else if (v === 4) {
      const lamp = sv("g", { class: "lamp" + (cls ? " " + cls : "") }, g);
      sv("circle", { cx: 0, cy: 0, r: 70, class: "glow", fill: "url(#pl-glow)" }, lamp);
      sv("line", { x1: -48, y1: 0, x2: -25, y2: 0, class: "w" }, lamp); sv("line", { x1: 25, y1: 0, x2: 48, y2: 0, class: "w" }, lamp);
      sv("circle", { cx: 0, cy: 0, r: 25, class: "bulb" }, lamp);
      sv("path", { d: "M-25 0 H-11 C-11 -17 11 -17 11 0 H25", class: "fil" }, lamp); // a filament, not a zigzag: that's the resistor's symbol (E3)
      return lamp;
    }
    return null;
  }
  function icon(v) {
    const s = sv("svg", { class: "pl", viewBox: "-52 -32 104 64", "aria-hidden": "true" }); const g = sv("g", {}, s); drawPart(g, v); return s;
  }
  // a print's picture: the mission's own rooftop, drawn small by the same code (Torque's bench at 7:00, the hidden rooftop at dawn)
  function sunIcon(m) {
    const SK = window.SunSky, bench = isBench(m), W = 320, H = 180, band = 78, pitch = bench ? 36 : 33;
    const win = bench ? { e0: -4.2, e1: 3.4, n0: SK.ROOF.n0, n1: -1 } : { e0: -6.6, e1: 6.6, n0: SK.ROOF.n0, n1: 0 };
    const V0 = SK.view({ x: 0, y: 0, w: W, ...win, pitch }), nearY = band + SK.WALL * Math.cos((pitch * Math.PI) / 180) * V0.s + V0.height;
    const s = sv("svg", { class: "pl sunicon", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMin slice", "aria-hidden": "true" });
    sv("rect", { x: 0, y: band, width: W, height: H, fill: "#16131a" }, s);
    const b = SK.band(s, { x: 0, y: 0, w: W, h: band, labels: "few", pad: 14, bare: true });
    const r = SK.roof(s, { x: 0, y: nearY, w: W, window: win, pitch, mast: !bench, hood: bench });
    s.appendChild(b.aimLayer);
    const st = m.start || {}, hour = bench ? st.hour || 7 : 6.6;
    const ps = bench ? [{ e: SK.BENCH.open[0], n: SK.BENCH.open[1], tilt: st.tilt || 0, face: st.face || 180, lit: 0.6, glint: true }]
      : [1, 2].map((k) => { const sp = (st["s" + k] ? SK.SPOTS.mast : SK.SPOTS.open)[k - 1]; return { e: sp[0], n: sp[1], tilt: st["t" + k] || 0, face: st["f" + k] || 180, cls: "p" + k, lit: 0.35 }; });
    b.set(hour, 0); r.set(hour, 0, ps);
    return s;
  }
  function glowDefs(svgEl) {
    const d = sv("defs", {}, svgEl);
    const g = sv("radialGradient", { id: "pl-glow" }, d);
    sv("stop", { offset: "0", "stop-color": "#fff1b0", "stop-opacity": ".95" }, g); sv("stop", { offset: ".35", "stop-color": "#ffc65a", "stop-opacity": ".45" }, g); sv("stop", { offset: "1", "stop-color": "#ff9a3a", "stop-opacity": "0" }, g);
    const r = sv("radialGradient", { id: "pl-room", cx: ".5", cy: ".45", r: ".7" }, d);
    sv("stop", { offset: "0", "stop-color": "#ffcf7a", "stop-opacity": ".32" }, r); sv("stop", { offset: "1", "stop-color": "#ffcf7a", "stop-opacity": "0" }, r);
    const b = sv("radialGradient", { id: "pl-blue" }, d); // an LED's blue light
    sv("stop", { offset: "0", "stop-color": "#e8f6ff", "stop-opacity": ".95" }, b); sv("stop", { offset: ".3", "stop-color": "#5aa8ff", "stop-opacity": ".5" }, b); sv("stop", { offset: "1", "stop-color": "#2a6cff", "stop-opacity": "0" }, b);
  }

  function intro(kick, title, say) {
    const box = $("intro"); box.innerHTML = ""; box.hidden = false;
    box.append(el("span", "kick", kick), el("h2", "", title));
    if (say) { const p = el("p", ""); p.append(el("b", "", "June: "), document.createTextNode(say)); box.appendChild(p); }
  }

  // ---- free play: every bench and mission as prints, grouped by lesson ----
  function list() {
    $("tolist").hidden = true;
    intro("THE WORKSHOP · POWER LAB", T({ cadet: "Turn the lights back on", recruit: "Get the Workshop's lights back on", operative: "Restore the Workshop's power" }), T({ cadet: "Our lights are off. Let's learn how lights work, then fix them!", recruit: "OMNI cut our power. We test circuits on Torque's bench first, then we fix the real lights.", operative: "We're off the grid. Test on the bench first, then wire the real thing." }));
    const main = $("main"); main.innerHTML = "";
    const prog = ls.get("cr-missions", {}), lessons = [...new Set(ORDER.map((mid) => M[mid].lesson))];
    lessons.forEach((lid) => {
      const head = el("h3", "group"); head.append(el("small", "", T({ cadet: "Lesson", recruit: "Lesson", operative: "Lesson" })), document.createTextNode(LESSON[lid] || lid)); main.appendChild(head);
      const grid = el("div", "prints");
      ORDER.filter((mid) => M[mid].lesson === lid).forEach((mid) => {
        const m = M[mid], done = !!(prog[mid] && prog[mid].goal);
        const card = el("a", "print"); card.href = link(mid); card.setAttribute("data-tip", `Open ${T(m.title)}.`);
        const pc = el("div", "pic"); pc.appendChild(onRoof(m) ? sunIcon(m) : m.setting === "battery" || m.setting === "night" ? nightIcon(m) : m.setting === "day" ? dayIcon(m) : icon(isBench(m) ? 0 : 4));
        card.append(pc, el("span", "kick", kicker(m, true)), el("h3", "", T(m.title)), el("p", "", Missions.text(m, "brief", tier())), el("span", "st", done ? "✓ Done" : prog[mid] ? `${prog[mid].tries} ${prog[mid].tries === 1 ? "try" : "tries"}` : "Not tried yet"), el("span", "btn go" + (done ? " ghost" : ""), done ? "Do it again" : "Start"));
        if (done) card.appendChild(el("span", "solved", "DONE"));
        grid.appendChild(card);
      });
      main.appendChild(grid);
    });
  }

  // the frame every mission shares: the bench, and the side with June, the prediction and the buttons
  function frame(m) {
    $("intro").hidden = true;
    const ln = $("lesson"); ln.href = "/learn#lesson-" + m.lesson; ln.setAttribute("data-tip", `The lesson: ${LESSON[m.lesson] || "the lesson"}`);
    const main = $("main"); main.innerHTML = "";
    const desk = el("div", "desk"), bench = el("div", "bench"), side = el("aside", "side"), result = el("div"); result.id = "result";
    const who = el("div", "who"), face = el("img"); face.src = "/assets/characters/june/smile.webp"; face.alt = "June";
    const tx = el("div"); tx.append(el("span", "kick", kicker(m)), el("h2", "", T(m.title)));
    const p = el("p"); p.append(el("b", "", "June: "), document.createTextNode(Missions.text(m, "brief", tier()))); tx.appendChild(p);
    who.append(face, tx);
    side.appendChild(who); desk.append(bench, side); main.append(desk, result);
    return { bench, side, result };
  }
  function save(m, right, goal) {
    const prog = ls.get("cr-missions", {}), p = prog[m.id] || { tries: 0, firstRight: null, goal: false }; // this device only
    p.tries++; if (p.firstRight === null) p.firstRight = right; p.goal = p.goal || goal; prog[m.id] = p; ls.set("cr-missions", prog);
  }
  function nextLinks(result, m, goal, again) {
    const acts = el("div", "acts"), next = ORDER[ORDER.indexOf(m.id) + 1];
    if (again) acts.appendChild(btn(T({ cadet: "Try again", recruit: "Next try", operative: "Next try" }), "Change one thing and test again.", again, goal ? "btn ghost" : "btn"));
    if (goal && next) { const a = el("a", "btn", `${T({ cadet: "Next:", recruit: "Next:", operative: "Next:" })} ${T(M[next].title)}`); a.href = link(next); a.setAttribute("data-tip", `Open ${T(M[next].title)}.`); acts.appendChild(a); }
    const back = el("a", "btn ghost", T({ cadet: "All benches", recruit: "All benches", operative: "All benches" })); back.href = "/power"; back.setAttribute("data-tip", "Back to every Power Lab bench and mission."); acts.appendChild(back);
    result.appendChild(acts);
  }

  // ---- every mission: June's side (the prediction, Connect, a hint, the one-change line), the run, the record and the
  // explain card. A view draws the bench: render(res) shows the circuit (lit by a run's result), play(r) animates a run
  // and returns its stamp, reset() clears what play left behind.
  function mission(m, makeView) {
    const { bench, side, result } = frame(m), t0 = tier();
    const st = { ch: Missions.choice(m, {}), tries: [], busy: false, ran: false, last: null, pc: null, pred: null };
    const pbox = el("div"), go = btn(T(GO[m.setting] ? GO[m.setting][0] : { cadet: "Turn it on!", recruit: "Connect the battery", operative: "Connect the battery" }), GO[m.setting] ? GO[m.setting][1] : "Clip the battery on and see what happens. Make your prediction first.", () => run(), "btn big");
    const hint = el("p", "hint"); hint.setAttribute("aria-live", "polite");
    const change = el("div", "changeline");
    side.append(pbox, go, hint, change);
    const ctx = { m, t0, st, bench, say: (t) => { hint.textContent = t; } };
    // a change to the setup: after a run it starts a fresh try first
    ctx.edit = (patch) => { if (st.busy) return false; if (st.ran) fresh(); Object.assign(st.ch, patch); ctx.say(""); return true; };
    const view = makeView(ctx);
    function newPrediction() {
      st.pred = null;
      st.pc = Cards.predict(pbox, { ...LOOK, question: Missions.text(m, "question", t0), options: Missions.options(m, t0), go: go.textContent, kicker: st.tries.length ? T({ cadet: "Guess again", recruit: "Predict this try", operative: "Predict this try" }) : "Your first call", onPick: (v) => (st.pred = v) });
    }
    // a new try after a run: the lights go out, the stamps come off, and there's a fresh prediction
    function fresh() {
      st.ran = false; st.last = null; result.innerHTML = ""; go.disabled = false; ctx.say("");
      bench.querySelectorAll(".bigstamp, .stop").forEach((x) => x.remove());
      view.reset(); newPrediction(); view.render();
    }
    async function run() {
      if (st.busy) return;
      if (st.pred == null) { const c = st.pc.card; c.classList.remove("nudge"); void c.offsetWidth; c.classList.add("nudge"); st.pc.say(T({ cadet: "Make your guess first!", recruit: "Make your prediction first.", operative: "Commit to a prediction first." })); return; }
      st.busy = true; st.pc.lock(); go.disabled = true; ctx.say(""); view.render();
      const choice = Missions.choice(m, st.ch), out = Missions.result(m, choice), ans = Missions.answer(m, choice), right = st.pred === ans;
      const r = out.result, e = P.report(m, choice, t0);
      const stamp = await view.play(r);
      const sd = el("div", "bigstamp " + stamp.tone + (stamp.low ? " low" : stamp.high ? " high" : ""), stamp.text);
      if (stamp.at) { sd.style.top = stamp.at.top + "px"; sd.style.left = stamp.at.left == null ? "auto" : stamp.at.left + "px"; sd.style.right = stamp.at.right == null ? "auto" : stamp.at.right + "px"; } // on the picture, not the controls above it
      bench.appendChild(sd);
      st.ran = true; st.last = stamp.keep === false ? null : r;
      // the record: this device, the teacher's board, the one-change line
      const prev = st.tries[st.tries.length - 1]; st.tries.push({ choice, pred: st.pred });
      save(m, right, out.goal); Missions.send(m, st.pred, choice);
      const ch = prev ? Missions.changes(m, prev.choice, choice) : null;
      change.textContent = ch ? (ch.n === 1 ? T({ cadet: "You changed one thing. Good!", recruit: "You changed one thing: a fair test.", operative: "One change: a controlled test." }) : ch.n === 0 ? T({ cadet: "Same as last time.", recruit: "Nothing changed since the last try.", operative: "No change since the last test." }) : `${T({ cadet: "You changed", recruit: "You changed", operative: "Changed" })} ${ch.n} ${T({ cadet: "things. Try one at a time!", recruit: "things. Change one at a time to know which one mattered.", operative: "variables: change one at a time to isolate the cause." })}`) : "";
      result.innerHTML = "";
      result.appendChild(el("div", "verdict " + (right ? "good" : "bad"), right ? T({ cadet: "Your guess was right!", recruit: "Your prediction was right.", operative: "Prediction confirmed." }) : T({ cadet: "Not what you guessed. Here's why.", recruit: "Not what you predicted. Here's why.", operative: "Prediction refuted. Here's why." })));
      const box = el("div");
      Cards.explain(box, { headline: e.headline, items: e.items, tip: e.tip }, { guide: LOOK.guide, glossary, onTry: (c) => { fresh(); Object.assign(st.ch, c); sound.place(); view.render(); ctx.say(T({ cadet: "Changed it! Now guess again.", recruit: "Done: one change. Now predict again.", operative: "Change applied. Predict again." })); } });
      result.appendChild(box);
      nextLinks(result, m, out.goal, () => fresh());
      st.busy = false; view.render();
      result.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
    }
    addEventListener("resize", () => { if (!st.busy && view.resize()) { if (st.ran) fresh(); else view.render(); } });
    newPrediction(); view.render();
    window.__power.st = st;
  }

  // ---- the parts every circuit shares: wide on a big screen, narrower on a phone so what you tap stays big enough ----
  const GEO = { wide: { W: 720, H: 392, l: 110, r: 610, t: 62, b: 330, top: 152, bot: 242 }, narrow: { W: 540, H: 392, l: 100, r: 440, t: 62, b: 330, top: 152, bot: 242 } };
  const geoFor = (bench) => (bench.clientWidth && bench.clientWidth < 620 ? GEO.narrow : GEO.wide);
  // the board: the room's glow, the battery on the left (+ at the top; the Workshop's 12 V unless told), and its clip
  function board(svgEl, G, volts = P.WORKSHOP_VOLTS) {
    svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${G.W} ${G.H}`); glowDefs(svgEl);
    const room = sv("rect", { x: 0, y: 0, width: G.W, height: G.H, fill: "url(#pl-room)", class: "room" }, svgEl);
    const wires = sv("g", {}, svgEl), flows = sv("g", {}, svgEl);
    const x = G.l, mid = (G.top + G.bot) / 2, bat = sv("g", {}, svgEl);
    sv("rect", { x: x - 30, y: G.top, width: 60, height: G.bot - G.top, rx: 9, class: "bat" }, bat);
    sv("rect", { x: x - 12, y: G.top - 9, width: 24, height: 10, rx: 3, class: "cap" }, bat);
    sv("text", { x, y: mid + 4, class: "battx" }, bat).textContent = `${volts} V`;
    sv("text", { x, y: G.top + 15, class: "pm" }, bat).textContent = "+"; sv("text", { x, y: G.bot - 14, class: "pm" }, bat).textContent = "−";
    const clip = sv("circle", { cx: x, cy: G.bot + 2, r: 9, class: "clip" }, bat);
    sv("text", { x: x - 56, y: mid + 4, class: "note", transform: `rotate(-90 ${x - 56} ${mid + 4})` }, bat).textContent = T({ cadet: "battery", recruit: "battery", operative: "battery" });
    const top = sv("g", {}, svgEl), badges = sv("g", {}, svgEl);
    return { room, wires, flows, clip, top, badges };
  }
  // moving dots along a wire: slower for less current (they stand still with reduced motion)
  const flowLine = (parent, d, amps) => { const f = sv("path", { d, class: "flow on" }, parent); f.style.setProperty("--flow", (0.6 * (0.25 / Math.max(0.02, amps))).toFixed(2) + "s"); return f; };

  // ---- a loop: the battery and its slots ----
  function spots(n, G) { // clockwise from the battery's + end: the top, the right side, then the bottom from right to left
    const top = n <= 3 ? 1 : 2, bottom = Math.max(0, n - top - 1), out = [];
    const xs = (k) => Array.from({ length: k }, (_, i) => G.l + ((G.r - G.l) * (i + 1)) / (k + 1));
    xs(top).forEach((x) => out.push({ x, y: G.t, rot: 0 }));
    if (n > top) out.push({ x: G.r, y: (G.t + G.b) / 2, rot: 90 });
    xs(bottom).reverse().forEach((x) => out.push({ x, y: G.b, rot: 0 }));
    return out;
  }
  function loopView(ctx) {
    const { m, st, bench, say } = ctx;
    const keys = Object.keys(st.ch).filter((k) => /^s\d+$/.test(k)).sort((a, b) => a.slice(1) - b.slice(1));
    const allowed = (k, v) => !!m.allow[k] && m.allow[k].includes(v);
    const fits = (k, v) => (v === 2 ? allowed(k, 2) || allowed(k, 3) : allowed(k, v));
    const label = (k) => `${T({ cadet: "Spot", recruit: "Slot", operative: "Slot" })} ${keys.indexOf(k) + 1}`;
    st.sel = null;
    const svgEl = sv("svg", { class: "circuit pl", role: "img" });
    svgEl.setAttribute("aria-label", T({ cadet: "A loop with a battery and spots for parts.", recruit: "A circuit: the battery on the left and numbered slots around the loop.", operative: "A series loop: the battery and numbered slots." }));
    let G = null, B, loop;
    function build() { // the still parts, drawn again only when the bench changes between wide and narrow
      const g = geoFor(bench);
      if (g === G) return false;
      G = g; B = board(svgEl, G);
      loop = sv("path", { d: `M${G.l} ${G.top} V${G.t} H${G.r} V${G.b} H${G.l} V${G.bot}`, class: "loop" }, B.wires);
      return true;
    }
    const trayHead = el("div", "trayhead"); trayHead.append(el("b", "", T({ cadet: "Parts box", recruit: "Torque's scrap box", operative: "Parts" })), el("span", "", T({ cadet: "tap, then tap a spot", recruit: "pick one, then tap a slot", operative: "select, then tap a slot" })));
    const tray = el("div", "tray");
    bench.append(svgEl, trayHead, tray);
    build();

    function place(k, v, flip) {
      if (st.busy) return;
      if (!m.allow[k]) { say(T({ cadet: "Torque fixed this part. Leave it!", recruit: "Torque wired this part in for good. Change the other slots.", operative: "That part is fixed for this test." })); return; }
      if (!fits(k, v)) { say(`${T({ cadet: "That part doesn't fit in", recruit: "That part can't go in", operative: "Not allowed in" })} ${label(k).toLowerCase()}.`); return; }
      const kb = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".circuit")); // a keyboard user stays on the slot
      ctx.edit({ [k]: flip ? (st.ch[k] === 2 ? 3 : 2) : v === 2 ? (allowed(k, 2) ? 2 : 3) : v }); st.sel = null;
      flip ? sound.flip() : sound.place(); render(); if (kb) { const g = B.top.querySelector(`[data-drop="${k}"]`); if (g) g.focus(); }
    }
    function tapSlot(k) {
      if (st.busy) return;
      if (st.sel != null) return place(k, st.sel);
      const v = st.ch[k];
      if ((v === 2 || v === 3) && allowed(k, 2) && allowed(k, 3)) return place(k, 2, true); // tapping a switch flips it
      if (!m.allow[k]) return place(k, v);
      say(T({ cadet: "Pick a part from the box first. Then tap here.", recruit: "Pick a part from the box first, then tap this slot. Tap a switch to flip it.", operative: "Select a part first. Tap a switch to toggle it." }));
    }

    // the loop as it stands; `res` lights it after a run
    function render(res = st.ran ? st.last : null) {
      B.top.innerHTML = ""; B.badges.innerHTML = ""; B.flows.innerHTML = "";
      B.clip.classList.toggle("on", !!res); B.room.style.opacity = res ? (res.bright ? 1 : res.lit ? 0.45 : 0) : 0;
      if (res && res.closed) flowLine(B.flows, loop.getAttribute("d"), res.solve.current);
      const at = spots(keys.length, G), state = {};
      if (res && res.solve) for (const q of res.solve.parts) if (q.k === "bulb") state[q.id] = q.state;
      keys.forEach((k, i) => {
        const p = at[i], v = st.ch[k], fixed = !m.allow[k];
        const g = sv("g", { class: "slot" + (fixed ? " fixed" : "") + (res && (v === 1 || v === 2) ? " open" : ""), transform: `translate(${p.x} ${p.y}) rotate(${p.rot})`, "data-drop": k, tabindex: "0", role: "button" }, B.top);
        const word = T(WORD[v]);
        g.setAttribute("aria-label", `${label(k)}: ${word}${fixed ? ". " + T({ cadet: "Torque fixed it.", recruit: "Fixed by Torque.", operative: "Fixed." }) : ""}`);
        g.setAttribute("data-tip", fixed ? `${label(k)}: ${word}. Torque fixed this part in place.` : (v === 2 || v === 3) && allowed(k, 2) && allowed(k, 3) ? `${label(k)}: ${word}. Tap it to flip the switch, or pick a part from the box to swap it.` : `${label(k)}: ${word}. Pick a part from the box, then tap here to swap it.`);
        sv("rect", { x: -50, y: -42, width: 100, height: 84, rx: 12, class: "sbox" }, g);
        const lamp = drawPart(g, v, state[k]);
        if (lamp && state[k]) lamp.querySelector(".glow").style.opacity = { bright: 1, dim: 0.5, veryDim: 0.22, tooDim: 0.06 }[state[k]] || 0;
        g.addEventListener("click", () => tapSlot(k));
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapSlot(k); } });
        const bx = p.rot ? p.x - 42 : p.x - 50, by = p.rot ? p.y - 50 : p.y - 42, b = sv("g", { class: "badge", "aria-hidden": "true" }, B.badges);
        sv("circle", { cx: bx, cy: by, r: 13 }, b); sv("text", { x: bx, y: by }, b).textContent = String(i + 1);
        if (fixed) { sv("circle", { cx: bx + 30, cy: by, r: 11 }, b); sv("text", { x: bx + 30, y: by, class: "lock" }, b).textContent = "🔒"; }
      });
      tray.innerHTML = "";
      TRAY.filter((t) => keys.some((k) => fits(k, t.v))).forEach((t) => tray.appendChild(partCard(t)));
    }
    // a part in the box: tap to pick it up, or drag it onto a slot
    function partCard(t) {
      const b = el("div", "part" + (st.sel === t.v ? " sel" : "") + (st.busy ? " off" : "")); b.tabIndex = 0; b.setAttribute("role", "button");
      b.setAttribute("aria-pressed", st.sel === t.v ? "true" : "false"); b.setAttribute("aria-label", T(t.name)); b.setAttribute("data-tip", t.tip + " Pick it up, then tap a slot, or drag it there.");
      b.append(icon(t.v), el("span", "", T(t.name)));
      const pick = () => { if (st.busy) return; st.sel = st.sel === t.v ? null : t.v; say(st.sel == null ? "" : T({ cadet: "Now tap a spot in the loop.", recruit: "Now tap a slot in the loop.", operative: "Now tap a slot." })); render(); };
      b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); const n = tray.querySelector(".part.sel"); if (n) n.focus(); } });
      b.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || st.busy) return;
        const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
        const move = (ev) => {
          if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { ghost = b.cloneNode(true); ghost.classList.add("ghost-part"); ghost.classList.remove("sel"); document.body.appendChild(ghost); b.classList.add("dragging"); }
          if (!ghost) return;
          ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px";
          const hit = document.elementFromPoint(ev.clientX, ev.clientY), tg = hit && hit.closest("[data-drop]");
          if (over && over !== tg) over.classList.remove("over"); over = tg; if (tg) tg.classList.add("over");
        };
        const up = (ev) => {
          document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
          if (over) over.classList.remove("over");
          if (ghost) { ghost.remove(); b.classList.remove("dragging"); if (over) { st.sel = null; place(over.getAttribute("data-drop"), t.v); } }
          else if (ev.type === "pointerup") pick();
        };
        document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
      });
      return b;
    }
    async function play(r) {
      st.sel = null;
      B.clip.classList.add("on"); sound.clip(); await wait(RM ? 80 : 600);
      if (r.short) { // Torque unclips it before the wire gets hot: nothing burns on screen
        loop.classList.add("hot"); sound.stop(); await wait(RM ? 60 : 350); B.clip.classList.remove("on");
        const box = el("div", "stop"), face = el("img"), p = el("p"); face.src = "/assets/characters/torque/surprised.webp"; face.alt = "Torque";
        p.append(el("b", "", "Torque: "), document.createTextNode(T({ cadet: "Stop! That's a short circuit. I took the clip off before the wire got hot.", recruit: "Whoa, stop! That's a short circuit: there's nothing to slow the current down. I pulled the clip off before the wire got hot.", operative: "Short! Nothing in that loop limits the current. I pulled the clip before the wire heated up." })));
        box.append(face, p); bench.insertBefore(box, trayHead);
        sound.bad();
        return { tone: "bad", text: T({ cadet: "STOP!", recruit: "STOP!", operative: "SHORT" }), keep: false };
      }
      render(r);
      if (r.bright) { sound.hum(); setTimeout(sound.good, 250); } else sound.bad();
      return { tone: r.bright ? "good" : r.lit ? "dim" : "bad", text: r.bright ? T({ cadet: "IT LIGHTS!", recruit: "IT LIGHTS!", operative: "LAMP ON" }) : r.lit ? "DIM" : T({ cadet: "DARK", recruit: "STILL DARK", operative: "NO CURRENT" }) };
    }
    return { render, play, reset: () => loop.classList.remove("hot"), resize: build };
  }

  // ---- a string of bulbs: in a row (series) or each on its own branch (parallel), with one cracked or none ----
  function stringView(ctx) {
    const { m, st, bench, say } = ctx, n = m.setting === "string10" ? 10 : 3;
    const cracks = (m.allow && m.allow.crack) || [st.ch.crack];
    const ctrls = el("div", "ctrls");
    const seg = el("div", "wiring"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Wiring");
    const wireBtn = (v, text, tip) => { const b = btn(text, tip, () => { if (st.ch.wiring !== v && ctx.edit({ wiring: v })) { sound.place(); render(); } }, "btn ghost"); seg.appendChild(b); return b; };
    const ser = wireBtn(0, T({ cadet: "In a row", recruit: "Series: one path", operative: "Series" }), "Put the bulbs one after another on a single path.");
    const par = wireBtn(1, T({ cadet: "Each its own path", recruit: "Parallel: a path each", operative: "Parallel" }), "Give each bulb its own branch from the battery and back.");
    const crackBox = el("div", "stepper"), crackTxt = el("b", "");
    const step = (d) => { const i = cracks.indexOf(st.ch.crack), v = cracks[Math.min(cracks.length - 1, Math.max(0, i + d))]; if (v !== st.ch.crack) setCrack(v); };
    const less = btn("◀", "Move the crack to the bulb before.", () => step(-1), "btn ghost"), more = btn("▶", "Move the crack to the next bulb.", () => step(1), "btn ghost");
    less.setAttribute("aria-label", "Crack the bulb before"); more.setAttribute("aria-label", "Crack the next bulb");
    crackBox.append(el("span", "", T({ cadet: "Cracked bulb", recruit: "Cracked bulb", operative: "Failed bulb" })), less, crackTxt, more);
    if (cracks.length > 1) ctrls.append(seg, crackBox); else ctrls.append(seg);
    const svgEl = sv("svg", { class: "circuit pl", role: "img" });
    bench.append(ctrls, svgEl);
    let G = null, B;
    const build = () => { const g = geoFor(bench); if (g === G) return false; G = g; B = board(svgEl, G); return true; };
    build();
    function setCrack(v) {
      if (!cracks.includes(v)) { say(T({ cadet: "That bulb has to stay good for this test.", recruit: "That choice isn't part of this test.", operative: "Not allowed in this test." })); return; }
      if (ctx.edit({ crack: v })) { sound.flip(); render(); }
    }
    function tapBulb(k) {
      if (st.busy) return;
      if (st.ch.crack === k) { if (cracks.includes(0)) setCrack(0); else say(T({ cadet: "Tap another bulb to crack that one instead.", recruit: "One bulb is always cracked here. Tap another bulb to move the crack.", operative: "One bulb stays failed; tap another to move it." })); }
      else setCrack(k);
    }
    // where the bulbs go: in a row around the loop, or on rungs of a ladder between two rails
    function layout(parallel) {
      if (parallel) {
        const x0 = G.l + (G.r - G.l) * 0.14, xs = Array.from({ length: n }, (_, i) => x0 + ((G.r - x0) * i) / (n - 1)), sp = xs[1] - xs[0], mid = (G.t + G.b) / 2; // clear of the battery
        return { R: Math.min(26, sp * 0.46), spots: xs.map((x) => ({ x, y: mid, rot: 90 })), rails: [`M${G.l} ${G.top} V${G.t} H${xs[n - 1]}`, `M${xs[n - 1]} ${G.b} H${G.l} V${G.bot}`], rungs: xs.map((x) => `M${x} ${G.t} V${G.b}`) };
      }
      const top = n <= 4 ? n : Math.ceil(n / 2), bottom = n - top, row = (k) => Array.from({ length: k }, (_, i) => G.l + ((G.r - G.l) * (i + 1)) / (k + 1));
      const sp = (G.r - G.l) / (Math.max(top, bottom) + 1);
      return { R: Math.min(26, sp * 0.36), spots: [...row(top).map((x) => ({ x, y: G.t, rot: 0, under: 1 })), ...row(bottom).reverse().map((x) => ({ x, y: G.b, rot: 0, under: -1 }))], loop: `M${G.l} ${G.top} V${G.t} H${G.r} V${G.b} H${G.l} V${G.bot}` };
    }
    function render(res = st.ran ? st.last : null) {
      const parallel = !!st.ch.wiring, L = layout(parallel);
      ser.setAttribute("aria-pressed", !parallel); par.setAttribute("aria-pressed", parallel);
      crackTxt.textContent = st.ch.crack ? `${T({ cadet: "Bulb", recruit: "Bulb", operative: "Bulb" })} ${st.ch.crack}` : T({ cadet: "None", recruit: "None", operative: "None" });
      less.disabled = st.busy || cracks.indexOf(st.ch.crack) <= 0; more.disabled = st.busy || cracks.indexOf(st.ch.crack) >= cracks.length - 1;
      ser.disabled = par.disabled = st.busy;
      svgEl.setAttribute("aria-label", parallel ? T({ cadet: `${n} bulbs, each with its own path.`, recruit: `${n} bulbs in parallel: each on its own branch.`, operative: `${n} bulbs in parallel.` }) : T({ cadet: `${n} bulbs in a row.`, recruit: `${n} bulbs in series: one path through all of them.`, operative: `${n} bulbs in series.` }));
      B.wires.innerHTML = ""; B.flows.innerHTML = ""; B.top.innerHTML = ""; B.badges.innerHTML = "";
      (parallel ? [...L.rails, ...L.rungs] : [L.loop]).forEach((d) => sv("path", { d, class: "loop" }, B.wires));
      const state = {}, amps = {};
      if (res) for (const q of res.solve.parts) { state[q.id] = q.state; amps[q.id] = q.i; }
      B.clip.classList.toggle("on", !!res);
      B.room.style.opacity = res ? Math.min(1, (res.bright + 0.4 * (res.lit - res.bright)) / n) : 0;
      if (res && res.solve.current > 0) {
        if (parallel) { L.rails.forEach((d) => flowLine(B.flows, d, res.solve.current)); L.rungs.forEach((d, i) => { if (amps["b" + (i + 1)] > 0) flowLine(B.flows, d, amps["b" + (i + 1)]); }); }
        else flowLine(B.flows, L.loop, res.solve.current);
      }
      L.spots.forEach((p, i) => {
        const k = i + 1, broken = st.ch.crack === k, s = res ? state["b" + k] : broken ? "broken" : null;
        const g = sv("g", { class: "bulbspot", transform: `translate(${p.x} ${p.y})`, tabindex: "0", role: "button" }, B.top);
        g.setAttribute("aria-label", `${T({ cadet: "Bulb", recruit: "Bulb", operative: "Bulb" })} ${k}${broken ? ": " + T({ cadet: "cracked", recruit: "cracked", operative: "failed" }) : ""}`);
        g.setAttribute("data-tip", broken ? `Bulb ${k} is cracked.${cracks.includes(0) ? " Tap it to swap in a good bulb." : " Tap another bulb to move the crack."}` : `Bulb ${k}. Tap it to crack it instead.`);
        sv("circle", { cx: 0, cy: 0, r: L.R + 6, class: "hit" }, g);
        const lamp = drawPart(sv("g", { transform: `rotate(${p.rot}) scale(${(L.R / 25).toFixed(3)})` }, g), 4, s === "broken" ? "broken" : s);
        if (s && s !== "broken") lamp.querySelector(".glow").style.opacity = { bright: 1, dim: 0.5, veryDim: 0.22, tooDim: 0.06 }[s] || 0;
        if (broken) sv("path", { d: `M${-L.R * 0.45} ${-L.R * 0.6} L${-L.R * 0.08} ${-L.R * 0.12} L${-L.R * 0.3} ${L.R * 0.15} L${L.R * 0.2} ${L.R * 0.6}`, class: "crack" }, g);
        sv("text", { x: p.x, y: p.y + (parallel ? -(L.R + 16) : p.under * (L.R + 16)), class: "bnum" }, B.badges).textContent = String(k); // over a rung's wire, so it's outlined
        g.addEventListener("click", () => tapBulb(k));
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapBulb(k); } });
      });
    }
    async function play(r) {
      B.clip.classList.add("on"); sound.clip(); await wait(RM ? 80 : 600);
      render(r);
      const all = r.good > 0 && r.bright === r.good;
      if (all) { sound.hum(); setTimeout(sound.good, 250); } else if (r.lit) sound.hum(); else sound.bad();
      return all ? { tone: "good", text: r.crack ? `${r.bright} ${T({ cadet: "OF", recruit: "OF", operative: "OF" })} ${r.n} ${T({ cadet: "LIT!", recruit: "LIT", operative: "LIT" })}` : T({ cadet: "ALL BRIGHT!", recruit: "ALL BRIGHT", operative: "ALL BRIGHT" }) }
        : r.lit ? { tone: "dim", text: `${r.lit} ${T({ cadet: "LIT, DIM", recruit: "LIT, DIM", operative: "DIM" })}` }
        : { tone: "bad", text: T({ cadet: "ALL DARK", recruit: "ALL DARK", operative: "NO CURRENT" }) };
    }
    return { render, play, reset() {}, resize: build };
  }

  // ---- Volt's eye: Volt's 6 V battery, one resistor from Torque's drawer, and a blue LED (a spare on the bench, Volt's
  // own eye on the mission). Torque's meter shows its zones from the start but no reading until the battery is on. ----
  const BAND = ["#1b1b1b", "#7a4a26", "#d0302a", "#f07a1a", "#f2d21b", "#2f9e4a", "#2f6fdc", "#8a4fd0", "#8a8a8a", "#f4f1ea"]; // the color code: 0 black … 9 white
  const ohms = (r) => `${r.toLocaleString("en-US")} Ω`;
  const mA = (i) => `${i >= 0.1 ? Math.round(i * 1000) : +(i * 1000).toFixed(1)} mA`; // as power.js's explain card writes it
  function drawResistor(g, r, leads) {
    if (leads) { sv("line", { x1: -48, y1: 0, x2: -30, y2: 0, class: "w" }, g); sv("line", { x1: 30, y1: 0, x2: 48, y2: 0, class: "w" }, g); }
    sv("rect", { x: -30, y: -12, width: 60, height: 24, rx: 10, class: "rbody" }, g);
    P.bands(r).forEach((d, k) => sv("rect", { x: -19 + k * 9, y: -12, width: 5, height: 24, fill: BAND[d] }, g));
    sv("rect", { x: 15, y: -12, width: 5, height: 24, class: "gold" }, g);
  }
  const METER = { lo: 0.0002, hi: 0.4, cuts: [0.001, 0.005, 0.02] }; // amps, on a log scale: too dim | dim | safe and bright | burns out
  function eyeView(ctx) {
    const { m, st, bench } = ctx, volt = !isBench(m), drawer = (m.allow && m.allow.r) || [st.ch.r];
    const ctrls = el("div", "ctrls"), box = el("div", "wiring drawer"); box.setAttribute("role", "group"); box.setAttribute("aria-label", "Torque's resistor drawer");
    const picks = drawer.map((v) => {
      const b = btn("", `Put the ${ohms(v)} resistor in front of ${volt ? "Volt's eye" : "the LED"}.`, () => { if (st.ch.r !== v && ctx.edit({ r: v })) { sound.place(); render(); } }, "btn ghost");
      const ic = sv("svg", { class: "pl", viewBox: "-34 -15 68 30", "aria-hidden": "true" }); drawResistor(sv("g", {}, ic), v, false);
      b.append(ic, document.createTextNode(ohms(v))); box.appendChild(b); return b;
    });
    ctrls.append(el("span", "lbl", T({ cadet: "Pick a resistor", recruit: "Torque's drawer", operative: "Resistor" })), box);
    const svgEl = sv("svg", { class: "circuit pl", role: "img" });
    bench.append(ctrls, svgEl);
    let G = null, B, fx;
    const build = () => { const g = geoFor(bench); if (g === G) return false; G = g; B = board(svgEl, G, P.VOLT_BATTERY); fx = sv("g", {}, svgEl); return true; };
    build();
    const loopD = () => `M${G.l} ${G.top} V${G.t} H${G.r} V${G.b} H${G.l} V${G.bot}`;
    function render(res = st.ran ? st.last : null, surge) {
      const r = st.ch.r, mid = (G.t + G.b) / 2, state = res ? res.state : null;
      picks.forEach((b, k) => { b.setAttribute("aria-pressed", drawer[k] === r); b.disabled = st.busy; });
      svgEl.setAttribute("aria-label", `${T({ cadet: "Volt's battery, a resistor and", recruit: `Volt's 6 V battery, a ${ohms(r)} resistor and`, operative: `6 V, ${ohms(r)} in series with` })} ${volt ? T({ cadet: "Volt's eye.", recruit: "Volt's eye, a blue LED.", operative: "Volt's eye (blue LED, 3 V, 20 mA max)." }) : T({ cadet: "a spare light.", recruit: "a spare blue LED.", operative: "a spare blue LED (3 V, 20 mA max)." })}`);
      B.wires.innerHTML = ""; B.flows.innerHTML = ""; B.top.innerHTML = ""; B.badges.innerHTML = "";
      sv("path", { d: loopD(), class: "loop" + (surge || state === "burnt" ? " hot" : "") }, B.wires);
      B.clip.classList.toggle("on", !!res);
      if (res && (surge || state !== "burnt") && res.i > 0) flowLine(B.flows, loopD(), res.i * 12); // milliamps, scaled to move like the lamps' amps
      // the resistor on the top wire, with its value
      const rx = (G.l + G.r) / 2, rg = sv("g", { transform: `translate(${rx} ${G.t})` }, B.top); rg.setAttribute("data-tip", `The resistor: ${ohms(r)}. Pick another from the drawer.`);
      drawResistor(rg, r, true);
      sv("text", { x: rx, y: G.t - 30, class: "bnum" }, B.badges).textContent = ohms(r);
      // the LED, or Volt with the LED as its eye
      const lg = sv("g", { class: "led " + (surge ? "bright" : state || ""), transform: `translate(${G.r} ${mid})` }, B.top);
      sv("circle", { cx: 0, cy: volt ? -4 : 0, r: 86, class: "glow", fill: "url(#pl-blue)" }, lg);
      if (volt) {
        sv("line", { x1: -30, y1: -46, x2: -38, y2: -66, class: "ant" }, lg); sv("circle", { cx: -38, cy: -68, r: 6, class: "antball" }, lg);
        sv("rect", { x: -50, y: -46, width: 100, height: 92, rx: 20, class: "vhead" }, lg);
        sv("circle", { cx: 0, cy: -4, r: 27, class: "socket" }, lg);
        [-14, 0, 14].forEach((x) => sv("line", { x1: x, y1: 30, x2: x, y2: 38, class: "grille" }, lg));
      }
      sv("circle", { cx: 0, cy: volt ? -4 : 0, r: 19, class: "lens" }, lg);
      sv("circle", { cx: -6, cy: (volt ? -4 : 0) - 7, r: 5, class: "shine" }, lg);
      if (state === "burnt" && !surge) sv("path", { d: `M-8 ${(volt ? -4 : 0) - 15} L-1 ${(volt ? -4 : 0) - 3} L-6 ${(volt ? -4 : 0) + 3} L5 ${(volt ? -4 : 0) + 15}`, class: "crack" }, lg);
      const glow = lg.querySelector(".glow"); glow.style.opacity = surge ? 1 : { bright: 1, dim: 0.42, tooDim: 0.1 }[state] || 0;
      sv("text", { x: G.r, y: mid + (volt ? 66 : 40), class: "bnum small" }, B.badges).textContent = volt ? T({ cadet: "Volt's eye", recruit: "Volt's eye", operative: "Volt's eye (LED)" }) : T({ cadet: "spare light", recruit: "spare LED", operative: "spare LED" });
      meter(res && !surge ? res : null, mid);
    }
    // Torque's meter: where the current lands among the eye's zones
    function meter(res, mid) {
      const x0 = G.l + 50, x1 = G.r - (volt ? 78 : 50), y = mid - 14, h = 22;
      const X = (a) => x0 + ((x1 - x0) * Math.log(Math.min(METER.hi, Math.max(METER.lo, a)) / METER.lo)) / Math.log(METER.hi / METER.lo);
      const g = sv("g", { class: "meter" }, B.badges), edges = [METER.lo, ...METER.cuts, METER.hi];
      const names = [{ cadet: "too dim", recruit: "too dim", operative: "too dim" }, { cadet: "dim", recruit: "dim", operative: "dim" }, { cadet: "just right", recruit: "bright", operative: "bright" }, { cadet: "pop!", recruit: "burns out", operative: "burns out" }];
      sv("text", { x: x0, y: y - 40, class: "mtitle" }, g).textContent = T({ cadet: "TORQUE'S METER", recruit: "TORQUE'S METER · CURRENT", operative: "TORQUE'S METER · I" });
      for (let k = 0; k < 4; k++) {
        sv("rect", { x: X(edges[k]), y, width: X(edges[k + 1]) - X(edges[k]), height: h, class: "mz z" + k }, g);
        sv("text", { x: (X(edges[k]) + X(edges[k + 1])) / 2, y: k % 2 ? y + h + 16 : y - 18, class: "mzl" }, g).textContent = T(names[k]);
      }
      if (tier() !== "cadet") METER.cuts.forEach((c) => sv("text", { x: X(c), y: y + h / 2, class: "mtick" }, g).textContent = String(c * 1000));
      sv("rect", { x: x0, y, width: x1 - x0, height: h, rx: 4, class: "mframe" }, g);
      const read = sv("text", { x: (x0 + x1) / 2, y: y + h + 46, class: "mread" }, g);
      if (!res) { read.textContent = T({ cadet: "?", recruit: "— mA", operative: "— mA" }); return; }
      const x = X(res.i);
      sv("path", { d: `M${x} ${y - 4} V${y + h + 4} M${x - 6} ${y - 10} L${x + 6} ${y - 10} L${x} ${y - 2} Z`, class: "needle" }, g);
      read.textContent = T({ cadet: { burnt: "Way too much!", bright: "Just right!", dim: "A little", tooDim: "Hardly any" }[res.state] || "", recruit: `${mA(res.i)}${res.state === "burnt" ? ": over 20 mA" : ""}`, operative: `(6 − 3) V ÷ ${ohms(res.r)} = ${mA(res.i)}` });
    }
    async function play(r) {
      fx.innerHTML = "";
      B.clip.classList.add("on"); sound.clip(); await wait(RM ? 80 : 600);
      if (r.state === "burnt") {
        render(r, true); sound.hum(); await wait(RM ? 120 : 450);
        render(r); sound.stop(); sound.bad();
        if (!RM) { const mid = (G.t + G.b) / 2, sm = sv("g", { class: "smoke", transform: `translate(${G.r} ${mid - (volt ? 24 : 18)})` }, fx); [0, 1, 2].forEach((k) => sv("circle", { cx: (k - 1) * 9, cy: 0, r: 9 + k * 2, style: `animation-delay:${k * 0.15}s` }, sm)); }
        return { tone: "bad", low: true, text: T({ cadet: "POP!", recruit: "BURNT OUT", operative: "BURNT OUT" }) };
      }
      render(r);
      if (r.state === "bright") { sound.hum(); setTimeout(sound.good, 250); return { tone: "good", low: true, text: T({ cadet: "JUST RIGHT!", recruit: "SAFE AND BRIGHT", operative: "SAFE AND BRIGHT" }) }; }
      sound.hum();
      return { tone: "dim", low: true, text: r.state === "dim" ? T({ cadet: "TOO DIM", recruit: "SAFE, BUT DIM", operative: "SAFE, BUT DIM" }) : T({ cadet: "TOO DIM", recruit: "TOO DIM TO SEE", operative: "TOO DIM TO SEE" }) };
    }
    return { render, play, reset() { fx.innerHTML = ""; }, resize: build };
  }

  // ---- the sun: the sky looking south and the hidden rooftop below it (sunsky.js draws them; power.js decides) ----
  const SKY = window.SunSky;
  const SCENE = { wide: { W: 720, band: 150 }, narrow: { W: 480, band: 136 } };
  const sceneFor = (bench) => (bench.clientWidth && bench.clientWidth < 620 ? "narrow" : "wide");
  // the stamp goes on the roof just below the parapet, on the sunrise side: the sky above has the sun and where the panels point
  // (sky: the sky's top right instead, for the rooftop on a phone, where the roof's corner holds panel 2's open spot)
  const stampAt = (bench, svgEl, sc, sky) => { const b = bench.getBoundingClientRect(), v = svgEl.getBoundingClientRect(), k = v.width / sc.W; return sky ? { top: Math.round(v.top - b.top + 8 * k), right: Math.round(b.right - v.right + 8 * k) } : { top: Math.round(v.top - b.top + (sc.nearY - sc.roof.V.height + 12) * k), left: Math.round(v.left - b.left + 16 * k) }; }; // (an <svg> has no offsetTop)
  const FACE = { 90: { cadet: "East", recruit: "East", operative: "East 90°" }, 180: { cadet: "South", recruit: "South", operative: "South 180°" }, 270: { cadet: "West", recruit: "West", operative: "West 270°" } };
  const TILT = (v) => (v === 0 ? { cadet: "Flat", recruit: "Flat 0°", operative: "0°" } : v === 90 ? { cadet: "Straight up", recruit: "Upright 90°", operative: "90°" } : { cadet: v < 45 ? "A little tilted" : v > 45 ? "Very tilted" : "Tilted", recruit: `${v}°`, operative: `${v}°` }); // the day bench has two in-between tilts
  const faceTip = (v, who) => `Turn ${who} to face ${{ 90: "east, toward the sunrise", 180: "south", 270: "west, toward the sunset" }[v] || v + "°"}.`;
  const tiltTip = (v, who) => (v === 0 ? `Lay ${who} flat, facing straight up.` : v === 90 ? `Stand ${who} straight up (90°).` : `Tilt ${who} up ${v}° from flat.`);
  // one row of choices: a label and its buttons; sync(current, busy) marks the picked one
  function choiceRow(label, values, word, tipOf, onPick) {
    const g = el("div", "grp"), box = el("div", "wiring"); box.setAttribute("role", "group"); box.setAttribute("aria-label", T(label));
    g.append(el("span", "lbl", T(label)), box);
    const bs = values.map((v) => { const b = btn(T(word(v)), tipOf(v), () => onPick(v), "btn ghost"); box.appendChild(b); return b; });
    return { el: g, sync(cur, busy) { bs.forEach((b, k) => { b.setAttribute("aria-pressed", values[k] === cur); b.disabled = busy; }); } };
  }
  const FLAT_NOTE = { cadet: "Flat panels face straight up, so turning them changes nothing.", recruit: "Lying flat, a panel faces straight up, so turning it changes nothing.", operative: "Flat: the normal is vertical, so azimuth doesn't matter." };
  // Torque's watt meter: a dial from 0 to 100 W, in three zones (the prediction's bands)
  function wattMeter(parent, x, y, r) {
    const g = sv("g", { class: "wmeter" }, parent), cadet = tier() === "cadet";
    sv("rect", { x: x - r - 22, y: y - r - 44, width: 2 * r + 44, height: r + 84, rx: 12, class: "wcase" }, g);
    sv("text", { x, y: y - r - 28, class: "mtitle mid" }, g).textContent = T({ cadet: "TORQUE'S METER", recruit: "TORQUE'S METER · W", operative: "METER · WATTS" });
    const at = (w, rr = r) => { const a = Math.PI * (1 - Math.min(100, Math.max(0, w)) / 100); return [x + rr * Math.cos(a), y - rr * Math.sin(a)]; };
    [[0, 10, "z0"], [10, 50, "z1"], [50, 100, "z2"]].forEach(([a, b, c], k) => {
      const [x0, y0] = at(a), [x1, y1] = at(b);
      sv("path", { d: `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`, class: "warc " + c }, g);
      if (cadet) { const [lx, ly] = at((a + b) / 2, r - 20); sv("text", { x: lx, y: ly, class: "wtick" }, g).textContent = ["none", "some", "lots"][k]; }
    });
    if (!cadet) [0, 10, 50, 100].forEach((w) => { const [lx, ly] = at(w, r + 14); sv("text", { x: lx, y: ly + 3, class: "wtick" }, g).textContent = String(w); });
    const needle = sv("g", { class: "wneedle" }, g);
    sv("path", { d: `M${x} ${y - 3} L${x - r + 10} ${y} L${x} ${y + 3} Z` }, needle); sv("circle", { cx: x, cy: y, r: 5 }, g);
    const read = sv("text", { x, y: y + 28, class: "mread" }, g);
    let shown = 0;
    function set(w, animate) {
      const to = w == null ? 0 : w, from = shown, t0 = performance.now(), dur = animate && !RM ? 1100 : 0;
      read.textContent = w == null ? T({ cadet: "?", recruit: "— W", operative: "— W" }) : T({ cadet: w >= 50 ? "Lots!" : w >= 10 ? "Some" : "Almost none", recruit: `${w >= 10 ? Math.round(w) : +w.toFixed(1)} W`, operative: `${w >= 10 ? Math.round(w) : +w.toFixed(1)} W` });
      const step = (now) => { const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e; needle.setAttribute("transform", `rotate(${((180 * v) / 100).toFixed(2)} ${x} ${y})`); shown = v; if (k < 1) requestAnimationFrame(step); };
      step(t0);
    }
    return { set };
  }
  // the scene every solar view shares: the rooftop first, the sky band over its far edge
  function solarScene(svgEl, mode, o) {
    const S = { W: SCENE[mode].W, band: (o.band || {})[mode] || SCENE[mode].band }, win = o.window[mode], V0 = SKY.view({ x: 0, y: 0, w: S.W, e0: win.e0, e1: win.e1, n0: SKY.ROOF.n0, n1: win.n1, pitch: o.pitch });
    const nearY = S.band + SKY.WALL * Math.cos((o.pitch * Math.PI) / 180) * V0.s + V0.height, H = Math.round(nearY + (o.below || 0) + 6); // the parapet's top on the horizon
    svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${S.W} ${H}`);
    const clip = sv("clipPath", { id: "scene-clip" }, sv("defs", {}, svgEl)); sv("rect", { x: 0, y: 0, width: S.W, height: H, rx: 10 }, clip);
    const root = sv("g", { "clip-path": "url(#scene-clip)" }, svgEl); // the roof runs past the view's edges; a wide page shouldn't show it
    const band = SKY.band(root, { x: 0, y: 0, w: S.W, h: S.band, words: T, labels: mode === "narrow" ? "few" : "full" }); // the sky first: the mast stands in front of it
    sv("rect", { x: 0, y: S.band, width: S.W, height: H - S.band, class: "scenebg" }, root);
    const roof = SKY.roof(root, { x: 0, y: nearY, w: S.W, window: { e0: win.e0, e1: win.e1, n0: SKY.ROOF.n0, n1: win.n1 }, pitch: o.pitch, mast: o.mast, hood: o.hood });
    root.appendChild(band.aimLayer);
    const fx = sv("g", { class: "fx" }, root);
    return { W: S.W, H, nearY, roof, band, fx };
  }

  function sunView(ctx) {
    const { m, st, bench } = ctx, A = m.allow || {};
    const pick = (k) => (v) => { if (st.ch[k] !== v && ctx.edit({ [k]: v })) { sound.place(); render(); } };
    const rows = [];
    if (A.tilt) rows.push(["tilt", choiceRow({ cadet: "Tilt", recruit: "Tilt", operative: "Tilt" }, A.tilt, TILT, (v) => tiltTip(v, "the panel"), pick("tilt"))]);
    if (A.face) rows.push(["face", choiceRow({ cadet: "Point it", recruit: "Faces", operative: "Azimuth" }, A.face, (v) => FACE[v], (v) => faceTip(v, "the panel"), pick("face"))]);
    if (A.shade) rows.push(["shade", choiceRow({ cadet: "Where", recruit: "Spot", operative: "Spot" }, A.shade, (v) => (v ? { cadet: "In the shadow", recruit: "Vent's shadow", operative: "Shaded" } : { cadet: "In the sun", recruit: "Open roof", operative: "Open" }), (v) => (v ? "Stand the panel in the vent hood's shadow." : "Stand the panel out on the open roof."), pick("shade"))]);
    if (A.sky) rows.push(["sky", choiceRow({ cadet: "Sky", recruit: "Sky", operative: "Sky" }, A.sky, (v) => P.SKIES[v].n, (v) => `Test it under ${["a clear sky", "thin clouds (half the light gets through)", "thick clouds (a fifth of the light gets through)"][v]}.`, pick("sky"))]);
    const ctrls = el("div", "ctrls sunctl"); rows.forEach(([, r]) => ctrls.appendChild(r.el));
    const note = el("p", "flatnote");
    const svgEl = sv("svg", { class: "scene", role: "img" });
    bench.append(ctrls, note, svgEl);
    let mode = null, sc, meter;
    const WIN = { wide: { e0: -4.2, e1: 3.4, n1: -1 }, narrow: { e0: -3.4, e1: 2.8, n1: -1 } };
    function build() {
      const md = sceneFor(bench); if (md === mode) return false; mode = md;
      sc = solarScene(svgEl, md, { window: WIN, pitch: 36, hood: true });
      meter = wattMeter(svgEl, sc.W - (md === "wide" ? 104 : 86), sc.H - 44, md === "wide" ? 62 : 52); // bottom right: the vent hood and its shadow are on the left
      return true;
    }
    build();
    const panelOf = (lit, glint) => { const sp = st.ch.shade ? SKY.BENCH.shade : SKY.BENCH.open; return { e: sp[0], n: sp[1], tilt: st.ch.tilt, face: st.ch.face, lit, glint }; };
    function render(res = st.ran ? st.last : null, keepMeter) {
      const ch = st.ch, sky = ch.sky || 0;
      rows.forEach(([k, r]) => r.sync(ch[k], st.busy));
      note.textContent = ch.tilt === 0 && A.face ? T(FLAT_NOTE) : "";
      svgEl.setAttribute("aria-label", `${T({ cadet: "A solar panel on the roof at", recruit: "Torque's test panel on the roof at", operative: "A 100 W panel at" })} ${SKY.clock(ch.hour)}: ${T(TILT(ch.tilt)).toLowerCase()}, ${ch.tilt ? T(FACE[ch.face]).toLowerCase() : ""}${ch.shade ? ", in a shadow" : ""}${sky ? ", " + T(P.SKIES[sky].n).toLowerCase() : ""}.`);
      sc.band.set(ch.hour, sky);
      sc.band.aims([{ tilt: ch.tilt, face: ch.face, label: T({ cadet: "panel", recruit: "the panel faces here", operative: "panel normal" }) }], !!res);
      sc.roof.set(ch.hour, sky, [res ? panelOf(res.watts / 100, res.facing >= 0.9 && !ch.shade && !sky) : panelOf(0.28, false)]);
      if (!keepMeter) meter.set(res ? res.watts : null, false);
    }
    async function play(r) {
      svgEl.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
      sound.clip(); await wait(RM ? 60 : 450);
      if (!RM && r.sun.up) { // sunlight reaching the panel
        const s = sc.band.sunAt(st.ch.hour), sp = st.ch.shade ? SKY.BENCH.shade : SKY.BENCH.open, [px, py] = sc.roof.V.pr(sp[0], sp[1], 0.6);
        const nx = -(py - s.y), ny = px - s.x, nl = Math.hypot(nx, ny) || 1, w0 = 5, w1 = 30;
        sv("polygon", { points: [[s.x + (nx / nl) * w0, s.y + (ny / nl) * w0], [px + (nx / nl) * w1, py + (ny / nl) * w1], [px - (nx / nl) * w1, py - (ny / nl) * w1], [s.x - (nx / nl) * w0, s.y - (ny / nl) * w0]].map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" "), class: "ss-beam" }, sc.fx);
        [-12, 0, 12].forEach((d, k) => sv("line", { x1: s.x, y1: s.y, x2: px + (nx / nl) * d, y2: py + (ny / nl) * d, class: "ss-ray", style: `animation-delay:${k * 0.08}s` }, sc.fx));
        await wait(700);
      }
      sc.fx.innerHTML = "";
      render(r, true); meter.set(r.watts, true);
      if (r.watts >= 50) { sound.hum(); setTimeout(sound.good, 250); } else if (r.watts >= 10) sound.hum(); else sound.bad();
      await wait(RM ? 0 : 900);
      const W = `${r.watts >= 10 ? Math.round(r.watts) : +r.watts.toFixed(1)} W`;
      return { tone: r.watts >= 50 ? "good" : r.watts >= 10 ? "dim" : "bad", high: true, at: stampAt(bench, svgEl, sc), text: T({ cadet: r.watts >= 50 ? "LOTS!" : r.watts >= 10 ? "SOME" : "ALMOST NONE", recruit: W, operative: W }) };
    }
    return { render, play, reset() { sc.fx.innerHTML = ""; }, resize: build };
  }

  // the battery's charge on the rooftop: each panel's watt-hours stacked, against the mission's target
  function chargeMeter(parent, x, y, w, goal, max) {
    const g = sv("g", { class: "cmeter" }, parent), X = (wh) => x + (w * Math.min(max, wh)) / max, cadet = tier() === "cadet";
    sv("text", { x, y: y - 10, class: "mtitle" }, g).textContent = T({ cadet: "THE BATTERY", recruit: `THE BATTERY · BY ${SKY.clock(goal.by)}`, operative: `ENERGY IN · ${SKY.clock(goal.from)}–${SKY.clock(goal.by)}` });
    sv("rect", { x, y, width: w, height: 20, rx: 5, class: "cbg" }, g);
    const f1 = sv("rect", { x, y, width: 0, height: 20, class: "cf p1" }, g), f2 = sv("rect", { x, y, width: 0, height: 20, class: "cf p2" }, g);
    if (!cadet) for (let v = 0; v <= max; v += 100) sv("text", { x: X(v), y: y + 34, class: "ctick" }, g).textContent = String(v);
    sv("line", { x1: X(goal.wh), y1: y - 6, x2: X(goal.wh), y2: y + 26, class: "cgoal" }, g);
    sv("text", { x: X(goal.wh), y: y - 10, class: "cgoalt" }, g).textContent = T({ cadet: "enough!", recruit: `target ${goal.wh} Wh`, operative: `target ${goal.wh} Wh` });
    sv("rect", { x, y, width: w, height: 20, rx: 5, class: "cframe" }, g);
    const read = sv("text", { x: x + w, y: y - 10, class: "cread" }, g);
    return {
      set(a, b) {
        f1.setAttribute("width", Math.max(0, X(a) - x).toFixed(1)); f2.setAttribute("x", X(a).toFixed(1)); f2.setAttribute("width", Math.max(0, X(a + b) - X(a)).toFixed(1));
        read.textContent = a == null ? T({ cadet: "", recruit: "— Wh", operative: "— Wh" }) : T({ cadet: a + b >= goal.wh ? "Charged!" : "", recruit: `${Math.round(a + b)} Wh`, operative: `${Math.round(a + b)} Wh` });
      },
    };
  }
  function roofView(ctx) {
    const { m, st, bench } = ctx, A = m.allow || {}, goal = m.goal;
    const pick = (k) => (v) => { if (st.ch[k] !== v && ctx.edit({ [k]: v })) { sound.place(); render(); } };
    const cards = el("div", "panelcards"), rows = [], notes = [];
    [1, 2].forEach((k) => {
      const card = el("div", "panelcard p" + k), head = el("div", "phead"), who = `panel ${k}`;
      head.append(el("i", "dot"), el("b", "", `${T({ cadet: "Panel", recruit: "Panel", operative: "Panel" })} ${k}`));
      card.appendChild(head);
      const r = [];
      if (A["s" + k]) r.push(["s" + k, choiceRow({ cadet: "Where", recruit: "Spot", operative: "Spot" }, A["s" + k], (v) => (v ? { cadet: "By the mast", recruit: "By the mast", operative: "Mast side" } : { cadet: "Open roof", recruit: "Open roof", operative: "Open" }), (v) => (v ? `Put ${who} next to the drone mast.` : `Put ${who} out on the open roof.`), pick("s" + k))]);
      if (A["t" + k]) r.push(["t" + k, choiceRow({ cadet: "Tilt", recruit: "Tilt", operative: "Tilt" }, A["t" + k], TILT, (v) => tiltTip(v, who), pick("t" + k))]);
      if (A["f" + k]) r.push(["f" + k, choiceRow({ cadet: "Point it", recruit: "Faces", operative: "Azimuth" }, A["f" + k], (v) => FACE[v], (v) => faceTip(v, who), pick("f" + k))]);
      r.forEach(([, row]) => card.appendChild(row.el));
      const note = el("span", "flatnote"); head.appendChild(note); notes.push(note); // short here: two cards side by side
      rows.push(...r); cards.appendChild(card);
    });
    const svgEl = sv("svg", { class: "scene", role: "img" });
    bench.append(cards, svgEl);
    let mode = null, sc, meter;
    const WIN = { wide: { e0: -6.6, e1: 6.6, n1: 0 }, narrow: { e0: -6.6, e1: 6.6, n1: 0 } };
    const spotOf = (k, s) => (s ? SKY.SPOTS.mast : SKY.SPOTS.open)[k - 1];
    function build() {
      const md = sceneFor(bench); if (md === mode) return false; mode = md;
      sc = solarScene(svgEl, md, { window: WIN, pitch: 33, mast: true, below: 58, band: { wide: 128, narrow: 124 } });
      meter = chargeMeter(svgEl, md === "wide" ? 150 : 20, sc.H - 44, sc.W - (md === "wide" ? 176 : 46), goal, 400);
      // a chalk spot moves its panel there; each spot is marked with the panel it's for
      sc.roof.spots.forEach((sp) => {
        const k = +sp.label.slice(-1) + 1, s = sp.label.startsWith("mast") ? 1 : 0, key = "s" + k;
        if (!A[key] || !A[key].includes(s)) return;
        const [cx, cy] = sc.roof.V.pr(sp.e, sp.n, 0);
        const num = sv("text", { x: cx, y: cy, class: "spotnum p" + k }); num.textContent = String(k); sp.el.after(num); // hidden under a panel (CSS: .used + .spotnum)
        sp.el.setAttribute("tabindex", "0"); sp.el.setAttribute("role", "button"); sp.el.classList.add("tap");
        sp.el.setAttribute("aria-label", `Put panel ${k} ${s ? "by the mast" : "on the open roof"}`); sp.el.setAttribute("data-tip", `Put panel ${k} here${s ? ", next to the drone mast" : ", on the open roof"}.`);
        const go = () => pick(key)(s);
        sp.el.addEventListener("click", go); sp.el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      });
      return true;
    }
    build();
    const sky = () => st.ch.sky || 0;
    const model = (k) => ({ tilt: st.ch["t" + k], face: st.ch["f" + k], shade: st.ch["s" + k] ? P.MAST : [] });
    const sofar = (p, h) => { const h0 = goal.from + Math.floor((h - goal.from) / P.STEP + 1e-9) * P.STEP; return P.energy([p], goal.from, h0, sky()) + (h - h0) * P.panelPower(p, h0 + P.STEP / 2, sky()); };
    function draw(h, lit) {
      const ps = [1, 2].map((k) => { const sp = spotOf(k, st.ch["s" + k]), p = model(k), w = P.panelPower(p, h, sky()); return { e: sp[0], n: sp[1], tilt: p.tilt, face: p.face, label: String(k), cls: "p" + k, lit: lit ? w / 100 : 0.28, glint: lit && P.facing(p, h) >= 0.9 && !(p.shade.length && h < 9) && !sky() }; });
      sc.band.set(h, sky());
      sc.band.aims([1, 2].map((k) => ({ tilt: st.ch["t" + k], face: st.ch["f" + k], label: String(k), cls: "p" + k, note: false })), lit && h > goal.from);
      sc.roof.set(h, sky(), ps);
      if (lit) meter.set(sofar(model(1), h), sofar(model(2), h)); else meter.set(null, null);
    }
    function render(res = st.ran ? st.last : null) {
      rows.forEach(([k, r]) => r.sync(st.ch[k], st.busy));
      notes.forEach((n, i) => (n.textContent = st.ch["t" + (i + 1)] === 0 && A["f" + (i + 1)] ? T({ cadet: "Flat: turning it changes nothing.", recruit: "Flat: turning it changes nothing.", operative: "Flat: azimuth doesn't matter." }) : ""));
      svgEl.setAttribute("aria-label", [1, 2].map((k) => `Panel ${k}: ${st.ch["s" + k] ? "by the drone mast" : "on the open roof"}, ${T(TILT(st.ch["t" + k])).toLowerCase()}${st.ch["t" + k] ? ", facing " + T(FACE[st.ch["f" + k]]).toLowerCase() : ""}.`).join(" "));
      draw(res ? goal.by : goal.from, !!res);
    }
    async function play(r) {
      svgEl.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
      sound.clip(); await wait(RM ? 60 : 400);
      const dur = RM ? 0 : 7500, t0 = performance.now(); let half = 0;
      await new Promise((done) => {
        const tick = (now) => {
          const k = dur ? Math.min(1, (now - t0) / dur) : 1, h = goal.from + (goal.by - goal.from) * k;
          draw(h, true);
          if (Math.floor((h - goal.from) * 2) > half) { half = Math.floor((h - goal.from) * 2); S.synth("tick"); }
          if (k < 1) requestAnimationFrame(tick); else done();
        };
        requestAnimationFrame(tick);
      });
      const met = r.wh >= goal.wh;
      if (met) { sound.hum(); setTimeout(sound.good, 250); } else sound.bad();
      return { tone: met ? "good" : "bad", high: true, at: stampAt(bench, svgEl, sc, mode === "narrow"), text: T({ cadet: met ? "CHARGED!" : "NOT ENOUGH", recruit: met ? `${Math.round(r.wh)} Wh ✓` : `${Math.round(r.wh)} Wh`, operative: met ? `${Math.round(r.wh)} Wh ✓` : `${Math.round(r.wh)} Wh` }) };
    }
    return { render, play, reset() { sc.fx.innerHTML = ""; }, resize: build };
  }

  // ---- batteries (lesson E4): Torque's bench, and the night in the Workshop (batterylog.js draws; power.js decides) ----
  const BL = window.BatteryLog;
  const hrs = (h) => (h >= 10 ? Math.round(h) : +h.toFixed(1)).toLocaleString("en-US");
  const DEV_TIP = { lamp: "An emergency lamp: 3 W.", string: "June's string lights: ten 1 W bulbs, 10 W.", charger: "Volt's charger: 20 W.", radio: "The battery radio: 2 W.", heater: "The heater: 100 W.", computer: "Glitch's computer: 60 W." };
  const theDev = (d) => (/^(Volt|Glitch)/.test(d.n.recruit) ? d.n.recruit : "the " + d.n.recruit.toLowerCase());
  function devIcon(id, on, n) { const s = sv("svg", { class: "pl devic", viewBox: "-58 -54 116 100", "aria-hidden": "true" }); BL.device(s, id, { n }).set(on); return s; }
  function batIcon(i) { const s = sv("svg", { class: "pl batic", viewBox: "-66 -96 132 102", "aria-hidden": "true" }); BL.battery(s, i, { x: 0, y: 0, s: i === 2 ? 0.52 : 1 }); return s; }
  // a print's picture: the bench's battery and lamp, or June's chalk log with a night traced on it
  function nightIcon(m) {
    const s = sv("svg", { class: "pl sunicon", viewBox: "0 0 320 180", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" });
    sv("rect", { x: 0, y: 0, width: 320, height: 180, fill: "#1a1512" }, s);
    if (isBench(m)) {
      sv("rect", { x: 0, y: 128, width: 320, height: 52, fill: "#4a3320" }, s); sv("line", { x1: 0, y1: 128, x2: 320, y2: 128, stroke: "#9a7148", "stroke-width": 3 }, s);
      const b = BL.battery(s, 1, { x: 96, y: 128, s: 0.8 });
      BL.device(s, "lamp", { x: 230, y: 92, s: 0.95 }).set(true);
      sv("path", { d: `M${b.plus[0]} ${b.plus[1]} C${b.plus[0]} ${b.plus[1] - 30} 180 70 196 88`, class: "bl-lead plus" }, s);
      sv("path", { d: `M${b.minus[0]} ${b.minus[1]} C${b.minus[0]} ${b.minus[1] - 16} 182 110 196 100`, class: "bl-lead minus" }, s);
      return s;
    }
    const st = m.start || {}, loads = Object.fromEntries(P.DEVICES.map((d) => [d.id, st[d.id] || 0]));
    const lg = BL.log(s, { x: 8, y: 28, w: 304, h: 146, cap: 600, words: T, title: " " }), n = BL.night({ wh: 600, loads });
    lg.draw(n, BL.HOURS, true);
    BL.strand(s, { x0: 6, x1: 314, y: 6, n: 9 }).set(true);
    return s;
  }

  const BENCHSC = { wide: { W: 720, H: 390, s: 1.9, bs: 1.5 }, narrow: { W: 480, H: 380, s: 1.3, bs: 1.15 } };
  function batteryView(ctx) {
    const { m, st, bench } = ctx, A = m.allow || {}, bats = A.battery || [st.ch.battery], loads = A.load || [st.ch.load], cadet = tier() === "cadet";
    const pick = (k) => (v) => { if (st.ch[k] !== v && ctx.edit({ [k]: v })) { sound.place(); render(); } };
    const ctrls = el("div", "batctl");
    const bRow = el("div", "grp"), bBox = el("div", "wiring choices"); bBox.setAttribute("role", "group"); bBox.setAttribute("aria-label", "Battery");
    bRow.append(el("span", "lbl", T({ cadet: "Battery", recruit: "Battery", operative: "Battery" })), bBox);
    const bBtns = bats.map((i) => {
      const b = P.BATTERIES[i], bt = btn("", `Put the ${b.n.recruit.toLowerCase()} on the bench: ${P.wh(b).toLocaleString("en-US")} Wh, ${b.kg} kg.`, () => pick("battery")(i), "btn ghost bpick");
      const tx = el("span", "ct"); tx.append(el("b", "", T(b.n).replace(/ \(.*\)$/, "")), el("small", "", cadet ? (i ? "holds more" : "holds less") : `${P.wh(b).toLocaleString("en-US")} Wh · ${b.kg} kg`));
      bt.append(batIcon(i), tx); bBox.appendChild(bt); return bt;
    });
    const dRow = el("div", "grp"), dBox = el("div", "wiring choices devs"); dBox.setAttribute("role", "group"); dBox.setAttribute("aria-label", "What to run on it");
    dRow.append(el("span", "lbl", T({ cadet: "Plug in", recruit: "Run", operative: "Load" })), dBox);
    const dBtns = loads.map((i) => {
      const d = P.DEVICES[i], bt = btn("", `Hook up ${theDev(d)}. ${DEV_TIP[d.id]}`, () => pick("load")(i), "btn ghost bpick");
      const tx = el("span", "ct"); tx.append(el("b", "", T(d.n)), el("small", "", cadet ? "" : `${d.w} W`));
      bt.append(devIcon(d.id, false), tx); dBox.appendChild(bt); return bt;
    });
    ctrls.append(bRow, dRow);
    const svgEl = sv("svg", { class: "scene batscene", role: "img" });
    bench.append(ctrls, svgEl);
    let mode = null, SC, stage, timer, fx;
    const TMAX = 14, NIGHT = 12; // the timer's scale: 12 hours of night, then "and more"
    function build() {
      const md = sceneFor(bench); if (md === mode) return false; mode = md;
      SC = { ...BENCHSC[md], top: md === "wide" ? 222 : 206 };
      svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${SC.W} ${SC.H}`); BL.glows(svgEl);
      sv("rect", { x: 0, y: 0, width: SC.W, height: SC.H, rx: 10, class: "benchroom" }, svgEl);
      sv("text", { x: 20, y: 30, class: "mtitle" }, svgEl).textContent = T({ cadet: "TORQUE'S BENCH", recruit: "TORQUE'S BENCH", operative: "TEST BENCH · 12 V" });
      sv("rect", { x: 0, y: SC.top, width: SC.W, height: 26, class: "benchtop" }, svgEl); sv("line", { x1: 0, y1: SC.top, x2: SC.W, y2: SC.top, class: "benchedge" }, svgEl);
      stage = sv("g", {}, svgEl);
      // Torque's timer: hours on a line, in the prediction's three zones
      const x0 = md === "wide" ? 56 : 36, x1 = SC.W - x0, y = SC.top + 90, X = (t) => x0 + ((x1 - x0) * Math.min(TMAX, Math.max(0, t))) / TMAX, g = sv("g", { class: "timer" }, svgEl);
      sv("text", { x: x0, y: y - 46, class: "mtitle" }, g).textContent = T({ cadet: "TORQUE'S TIMER", recruit: "TORQUE'S TIMER · HOURS", operative: "TIMER · HOURS" });
      const zones = [[0, 2, { cadet: "not long", recruit: "under 2 h", operative: "under 2 h" }], [2, NIGHT, { cadet: "a few hours", recruit: "2 to 12 h", operative: "2 to 12 h" }], [NIGHT, TMAX, { cadet: "all night", recruit: "12 h or more", operative: "12 h or more" }]];
      zones.forEach(([a, b, name], k) => { sv("rect", { x: X(a), y, width: X(b) - X(a), height: 20, class: "tz z" + k }, g); sv("text", { x: (X(a) + X(b)) / 2, y: y - 22, class: "tzl" }, g).textContent = T(name); });
      sv("rect", { x: x0, y, width: x1 - x0, height: 20, rx: 4, class: "mframe" }, g);
      if (!cadet) for (let t = 0; t <= NIGHT; t += 2) sv("text", { x: X(t), y: y + 34, class: "ctick" }, g).textContent = String(t);
      const mark = sv("g", { class: "tmark" }, g); sv("path", { d: "M0 -6 V26 M-7 -13 L7 -13 L0 -4 Z" }, mark);
      const read = sv("text", { x: SC.W / 2, y: y + 62, class: "mread" }, g);
      timer = { X, y, set(t, text) { mark.style.display = t == null ? "none" : ""; if (t != null) mark.setAttribute("transform", `translate(${X(t).toFixed(1)} ${y})`); read.textContent = text; } };
      fx = sv("g", {}, svgEl);
      return true;
    }
    build();
    let parts = null;
    // the battery, the device and the two leads between them; level is the battery's charge, on lights the device
    function stageDraw(level, on, clipped) {
      stage.innerHTML = "";
      const b = P.BATTERIES[st.ch.battery], d = P.DEVICES[st.ch.load], bx = SC.W * (mode === "wide" ? 0.27 : 0.25), dx = SC.W * (mode === "wide" ? 0.71 : 0.72), dy = SC.top - 48 * SC.s;
      const bat = BL.battery(stage, st.ch.battery, { x: bx, y: SC.top, s: (st.ch.battery === 2 ? 0.62 : 1) * SC.bs, level });
      const lx = dx - 44 * SC.s, lead = (p, ty, k) => sv("path", { d: `M${p[0].toFixed(1)} ${p[1].toFixed(1)} C${p[0].toFixed(1)} ${(p[1] - 40 - k * 14).toFixed(1)} ${(lx - 60).toFixed(1)} ${(ty - 24 + k * 30).toFixed(1)} ${lx.toFixed(1)} ${ty.toFixed(1)}`, class: "bl-lead " + (k ? "minus" : "plus") + (clipped ? "" : " loose") }, stage);
      lead(bat.plus, dy - 8, 0); lead(bat.minus, dy + 10, 1);
      const dev = BL.device(stage, d.id, { x: dx, y: dy, s: SC.s }); dev.set(on);
      const left = level * P.wh(b);
      const bl = sv("text", { x: bx, y: SC.top + 18, class: "devlbl" }, stage), bn = T(b.n).replace(/ \(.*\)$/, "");
      bl.textContent = cadet ? bn : clipped ? `${bn} · ${Math.round(left).toLocaleString("en-US")} Wh left` : `${bn} · ${P.wh(b).toLocaleString("en-US")} Wh`;
      parts && (parts.lbl = bl);
      sv("text", { x: dx, y: SC.top + 18, class: "devlbl" }, stage).textContent = cadet ? T(d.n) : `${T(d.n)} · ${d.w} W`;
      parts = { bat, dev, lbl: bl, bn };
    }
    function finalText(r) { return r.hours >= NIGHT ? T({ cadet: "All night, and more!", recruit: `${hrs(r.hours)} hours${r.hours >= 48 ? ` (${hrs(r.hours / 24)} days)` : ""}: all night`, operative: `t = ${hrs(r.hours)} h ≥ 12 h` }) : T({ cadet: r.hours < 2 ? "Not long!" : "A few hours", recruit: `${hrs(r.hours)} hours, then empty`, operative: `t = ${hrs(r.hours)} h` }); }
    function render(res = st.ran ? st.last : null) {
      bBtns.forEach((b, k) => { b.setAttribute("aria-pressed", bats[k] === st.ch.battery); b.disabled = st.busy; });
      dBtns.forEach((b, k) => { b.setAttribute("aria-pressed", loads[k] === st.ch.load); b.disabled = st.busy; b.querySelector(".bl-dev").classList.toggle("on", loads[k] === st.ch.load); });
      const b = P.BATTERIES[st.ch.battery], d = P.DEVICES[st.ch.load];
      svgEl.setAttribute("aria-label", `${T(b.n)} and ${T(d.n).toLowerCase()} on Torque's bench.`);
      if (!res) { stageDraw(1, false, false); timer.set(null, T({ cadet: "?", recruit: "— hours", operative: "— h" })); return; }
      const lasts = res.hours >= NIGHT;
      stageDraw(lasts ? 1 - (NIGHT * res.watts) / res.wh : 0, lasts, true);
      timer.set(lasts ? 13 : res.hours, finalText(res));
    }
    async function play(r) {
      svgEl.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
      stageDraw(1, false, true); sound.clip(); await wait(RM ? 60 : 450);
      parts.dev.set(true); sound.hum();
      const end = Math.min(r.hours, NIGHT), dur = RM ? 0 : (end / NIGHT) * 6000, t0 = performance.now(); let tick = 0;
      await new Promise((done) => {
        const step = (now) => {
          const k = dur ? Math.min(1, (now - t0) / dur) : 1, t = end * k;
          parts.bat.set(1 - (t * r.watts) / r.wh);
          if (!cadet) parts.lbl.textContent = `${parts.bn} · ${Math.round(Math.max(0, r.wh - t * r.watts)).toLocaleString("en-US")} Wh left`;
          timer.set(t, T({ cadet: "", recruit: `${hrs(t)} h`, operative: `${hrs(t)} h` }));
          if (Math.floor(t) > tick) { tick = Math.floor(t); S.synth("tick"); }
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      const lasts = r.hours >= NIGHT;
      if (!lasts) { // empty: the device flickers out
        for (const on of RM ? [] : [false, true, false, true]) { parts.dev.set(on); await wait(90); }
        parts.dev.set(false); sound.stop(); sound.bad();
      } else { await wait(RM ? 0 : 250); timer.set(13, ""); sound.good(); }
      render(r);
      return { tone: lasts ? "good" : r.hours >= 2 ? "dim" : "bad", high: true, text: T({ cadet: lasts ? "ALL NIGHT!" : r.hours < 2 ? "NOT LONG!" : "A FEW HOURS", recruit: `${hrs(r.hours)} HOURS${lasts ? " ✓" : ""}`, operative: `${hrs(r.hours)} H${lasts ? " ✓" : ""}` }) };
    }
    return { render, play, reset() { fx.innerHTML = ""; }, resize: build };
  }

  const NIGHTSC = { wide: { W: 720, H: 372 }, narrow: { W: 480, H: 380 } };
  function nightView(ctx) {
    const { m, st, bench } = ctx, A = m.allow || {}, cadet = tier() === "cadet", cap = P.wh(P.BATTERIES[1]);
    const set = (patch) => { if (ctx.edit(patch)) { sound.flip(); render(); } };
    // the switchboard: a tile per device; a tap switches it, the lamps go up and down; Volt's charger and a lamp are musts
    const board = el("div", "switchboard"), tiles = [];
    P.DEVICES.filter((d) => A[d.id]).forEach((d) => {
      const must = d.id === "charger" || d.id === "lamp", tile = el("div", "dtile" + (must ? " must" : ""));
      const name = el("span", "dn"); name.append(el("b", "", T(d.n)), el("small", "", cadet ? "" : d.id === "lamp" ? "3 W each" : `${d.w} W`));
      let main, cnt = null, minus = null, plus = null;
      if (d.id === "lamp") {
        main = el("div", "dmain col");
        const step = el("div", "lampstep");
        minus = btn("−", "One lamp fewer.", () => st.ch.lamp > 0 && set({ lamp: st.ch.lamp - 1 }), "btn ghost");
        plus = btn("+", "One more lamp (there are four).", () => st.ch.lamp < Math.max(...A.lamp) && set({ lamp: st.ch.lamp + 1 }), "btn ghost");
        cnt = el("b", "cnt"); cnt.setAttribute("aria-live", "polite");
        step.append(minus, cnt, plus); main.append(name, step);
      } else {
        main = btn("", `Switch ${theDev(d)} on or off. ${DEV_TIP[d.id]}`, () => set({ [d.id]: st.ch[d.id] ? 0 : 1 }), "dmain btn ghost");
        main.appendChild(name);
      }
      const ic = el("span", "dic"); tile.append(ic, main);
      if (must) tile.appendChild(el("span", "musttag", T({ cadet: "must stay on", recruit: "must stay on", operative: "required" })));
      board.appendChild(tile);
      tiles.push({ d, tile, ic, main, cnt, minus, plus });
    });
    const total = el("p", "nighttotal"); total.setAttribute("aria-live", "polite");
    const svgEl = sv("svg", { class: "scene nightscene", role: "img" });
    bench.append(board, total, svgEl);
    let mode = null, NS0, lg, strand, clockT;
    const past = []; // earlier nights, newest first
    function build() {
      const md = sceneFor(bench); if (md === mode) return false; mode = md;
      NS0 = NIGHTSC[md];
      svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${NS0.W} ${NS0.H}`); BL.glows(svgEl);
      sv("rect", { x: 0, y: 0, width: NS0.W, height: NS0.H, rx: 10, class: "benchroom" }, svgEl);
      lg = BL.log(svgEl, { x: 10, y: 40, w: NS0.W - 20, h: NS0.H - 50, cap, words: T, cadet, title: md === "narrow" ? T({ cadet: "JUNE'S LOG", recruit: "JUNE'S BATTERY LOG", operative: "BATTERY LOG" }) : null });
      clockT = sv("text", { x: NS0.W - 92, y: 78, class: "bl-chalk bl-clock end" }, svgEl);
      strand = BL.strand(svgEl, { x0: 8, x1: NS0.W - 8, y: 4, n: md === "wide" ? 15 : 10 });
      return true;
    }
    build();
    const loadsOf = () => Object.fromEntries(P.DEVICES.map((d) => [d.id, st.ch[d.id] || 0]));
    function lights(on) { // what's switched on glows while the battery has charge
      strand.set(on && st.ch.string);
      tiles.forEach((t) => t.tile.classList.toggle("live", on && !!st.ch[t.d.id]));
      bench.classList.toggle("lightsout", !on);
    }
    function render(res = st.ran ? st.last : null) {
      const ch = st.ch, w = P.loadWatts(loadsOf());
      tiles.forEach((t) => {
        const n = ch[t.d.id] || 0;
        t.ic.innerHTML = ""; t.ic.appendChild(devIcon(t.d.id, n > 0, t.d.id === "lamp" ? Math.max(1, n) : 1));
        t.tile.classList.toggle("on", n > 0);
        if (t.cnt) { t.cnt.textContent = T({ cadet: `${n}`, recruit: `${n} on`, operative: `${n} × 3 W` }); t.minus.disabled = st.busy || n <= 0; t.plus.disabled = st.busy || n >= Math.max(...A.lamp); }
        else { t.main.setAttribute("aria-pressed", n > 0); t.main.disabled = st.busy; t.main.querySelector("small").textContent = cadet ? (n ? "on" : "off") : `${t.d.w} W · ${n ? "on" : "off"}`; }
      });
      total.textContent = cadet ? "" : T({ cadet: "", recruit: `Switched on tonight: ${w} W`, operative: `P = ${w} W` });
      svgEl.setAttribute("aria-label", `${T({ cadet: "June's battery log", recruit: "June's battery log", operative: "The battery log" })}: ${cap} Wh at 18:00, ${w} W switched on.`);
      if (res) {
        const n = BL.night({ wh: cap, loads: res.counts });
        lg.ghosts(past.slice(1, 4)); lg.draw(n, BL.HOURS, true);
        clockT.textContent = n.lasts ? "6:00" : BL.clock(n.emptyAfter);
        lights(n.lasts);
      } else {
        lg.ghosts(past.slice(0, 3)); lg.clear();
        clockT.textContent = "18:00"; lights(true);
      }
    }
    async function play(r) {
      svgEl.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
      const n = BL.night({ wh: cap, loads: r.counts });
      past.unshift(n); past.length = Math.min(past.length, 4);
      lg.ghosts(past.slice(1, 4)); lg.clear(); lights(true);
      sound.clip(); await wait(RM ? 60 : 400); sound.hum();
      const run = (from, to, ms) => new Promise((done) => {
        const t0 = performance.now(); let hour = Math.floor(from);
        const step = (now) => {
          const k = ms ? Math.min(1, (now - t0) / ms) : 1, t = from + (to - from) * k;
          lg.draw(n, t, false); clockT.textContent = BL.clock(t);
          if (Math.floor(t) > hour) { hour = Math.floor(t); S.synth("tick"); }
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      const full = RM ? 0 : 8000;
      if (n.lasts) await run(0, BL.HOURS, full);
      else {
        await run(0, n.emptyAfter, (full * n.emptyAfter) / BL.HOURS);
        for (const on of RM ? [] : [false, true, false]) { lights(on); await wait(110); }
        lights(false); sound.stop(); sound.bad();
        await wait(RM ? 0 : 500);
        await run(n.emptyAfter, BL.HOURS, RM ? 0 : 1300);
      }
      lg.draw(n, BL.HOURS, true);
      const met = r.lasts && r.essentials;
      if (r.lasts) { if (met) { sound.hum(); setTimeout(sound.good, 250); } else sound.bad(); }
      const b = bench.getBoundingClientRect(), v = svgEl.getBoundingClientRect(), k = v.width / NS0.W;
      const at = { top: Math.round(v.top - b.top + (lg.py0 + 8) * k), right: Math.round(b.right - v.right + 40 * k) };
      const missing = !r.counts.charger ? T({ cadet: "NO CHARGER", recruit: "NO CHARGER", operative: "NO CHARGER" }) : T({ cadet: "NO LAMP", recruit: "NO LAMP", operative: "NO LAMP" });
      return { tone: met ? "good" : r.lasts ? "dim" : "bad", high: true, at, text: r.lasts ? (met ? T({ cadet: "WE MADE IT!", recruit: "SUNRISE ✓", operative: "SUNRISE ✓" }) : `${T({ cadet: "MORNING", recruit: "SUNRISE", operative: "SUNRISE" })} · ${missing}`) : T({ cadet: "LIGHTS OUT!", recruit: `DARK AT ${BL.clock(n.emptyAfter)}`, operative: `EMPTY AT ${BL.clock(n.emptyAfter)}` }) };
    }
    return { render, play, reset() { bench.classList.remove("lightsout"); }, resize: build };
  }

  // ---- a whole day (lesson E6): the sky over the rooftop, the Workshop's lamps on the battery, and June's log from
  // sunrise to the next sunrise, with the power in and out under it (sunsky.js and batterylog.js draw; power.js decides) ----
  const DAYSC = { wide: { W: 720, band: 120, side: 140, log: 360 }, narrow: { W: 480, band: 108, row: 112, log: 386 } };
  const DAY_TICK = 3, DAY_MS = 10000; // a tick every 3 hours; the whole day in 10 s
  function dayView(ctx) {
    const { m, st, bench } = ctx, A = m.allow || {}, cadet = tier() === "cadet", D = P.DAY;
    const pick = (k) => (v) => { if (st.ch[k] !== v && ctx.edit({ [k]: v })) { sound.place(); render(); } };
    const ctrls = el("div", "batctl");
    let bBtns = [];
    const bats = A.battery || [];
    if (bats.length) {
      const bRow = el("div", "grp"), bBox = el("div", "wiring choices"); bBox.setAttribute("role", "group"); bBox.setAttribute("aria-label", "Battery");
      bRow.append(el("span", "lbl", T({ cadet: "Battery", recruit: "Battery", operative: "Storage" })), bBox);
      bBtns = bats.map((i) => {
        const b = P.BATTERIES[i], bt = btn("", `Use the ${b.n.recruit.toLowerCase()}: it holds ${P.wh(b).toLocaleString("en-US")} Wh and weighs ${b.kg} kg. Either way the day starts with ${D.start} Wh in it.`, () => pick("battery")(i), "btn ghost bpick");
        const tx = el("span", "ct"); tx.append(el("b", "", T(b.n).replace(/ \(.*\)$/, "")), el("small", "", cadet ? (P.wh(b) > 600 ? "holds more" : "holds less") : `${P.wh(b).toLocaleString("en-US")} Wh · ${b.kg} kg`));
        bt.append(batIcon(i), tx); bBox.appendChild(bt); return bt;
      });
      ctrls.appendChild(bRow);
    }
    const rows = [];
    if (A.face) rows.push(["face", choiceRow({ cadet: "Point them", recruit: "Panels face", operative: "Azimuth" }, A.face, (v) => FACE[v], (v) => faceTip(v, "both panels"), pick("face"))]);
    if (A.tilt) rows.push(["tilt", choiceRow({ cadet: "Tilt", recruit: "Tilt", operative: "Tilt" }, A.tilt, TILT, (v) => tiltTip(v, "both panels"), pick("tilt"))]);
    if (A.sky) rows.push(["sky", choiceRow({ cadet: "Sky", recruit: "Sky", operative: "Sky" }, A.sky, (v) => P.SKIES[v].n, (v) => `Run the day under ${["a clear sky", "thin clouds (half the light gets through)", "thick clouds (a fifth of the light gets through)"][v]}.`, pick("sky"))]);
    const rowBox = el("div", "ctrls sunctl"); rows.forEach(([, r]) => rowBox.appendChild(r.el)); ctrls.appendChild(rowBox);
    const note = el("p", "flatnote");
    const svgEl = sv("svg", { class: "scene dayscene", role: "img" });
    bench.append(ctrls, note, svgEl);
    let mode = null, L, logY, band, lg = null, axisNow = 0, sideG, lamps, bat, batName, batWh, cable, lead;
    const past = []; // earlier days, newest first
    const choiceNow = () => Missions.choice(m, st.ch);
    const axisFor = (n) => Math.max(n.cap, ...past.slice(0, 4).map((p) => p.cap));
    function makeLog(axis) {
      if (lg) lg.el.remove();
      axisNow = axis;
      const wide = mode === "wide", x = wide ? L.side : 8;
      lg = BL.log(svgEl, { x, y: logY, w: L.W - x - 8, h: L.log, cap: axis, words: T, cadet, numbers: true, from: D.from, hours: D.hours, strip: 58, stripMax: 200, title: wide ? null : T({ cadet: "JUNE'S LOG", recruit: "JUNE'S LOG · A WHOLE DAY", operative: "LOG · 6:00–6:00" }) });
    }
    function build() {
      const md = sceneFor(bench); if (md === mode) return false; mode = md;
      L = DAYSC[md]; const wide = md === "wide";
      logY = L.band + (wide ? 10 : L.row + 10);
      const H = logY + L.log + 6;
      svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${L.W} ${H}`); BL.glows(svgEl); lg = null;
      const clip = sv("clipPath", { id: "day-clip" }, sv("defs", {}, svgEl)); sv("rect", { x: 0, y: 0, width: L.W, height: H, rx: 10 }, clip);
      const root = sv("g", { "clip-path": "url(#day-clip)" }, svgEl);
      sv("rect", { x: 0, y: 0, width: L.W, height: H, class: "benchroom" }, root);
      band = SKY.band(root, { x: 0, y: 0, w: L.W, h: L.band, words: T, labels: wide ? "full" : "few" });
      root.appendChild(band.aimLayer);
      // the Workshop below the roof: its four lamps, the battery that runs them, and the cable down from the panels
      sideG = sv("g", { class: "dayside" }, root);
      const lx = wide ? L.side / 2 : 74, ly = wide ? logY + 92 : L.band + 52, bx = wide ? L.side / 2 : 214, by = wide ? logY + 258 : L.band + L.row - 8;
      if (wide) sv("text", { x: 14, y: logY + 24, class: "mtitle" }, sideG).textContent = T({ cadet: "THE WORKSHOP", recruit: "THE WORKSHOP", operative: "LOAD · 44 W" });
      cable = sv("path", { class: "solarcable" }, sideG); lead = sv("path", { class: "bl-lead minus" }, sideG);
      sideG.__at = { lx, ly, bx, by, wide };
      lamps = BL.device(sideG, "lamp", { x: lx, y: ly, s: wide ? 0.95 : 0.78, n: 4 });
      batName = sv("text", { x: wide ? bx : bx + 74, y: wide ? by + 22 : by - 46, class: "devlbl" + (wide ? "" : " start") }, sideG);
      batWh = sv("text", { x: wide ? bx : bx + 74, y: wide ? by + 46 : by - 22, class: "mread small" + (wide ? "" : " start") }, sideG);
      return true;
    }
    build();
    function drawBattery(n, level) {
      const a = sideG.__at, i = st.ch.battery == null ? 1 : st.ch.battery, two = i === 2;
      if (bat) bat.el.remove();
      bat = BL.battery(sideG, i, { x: a.bx, y: a.by, s: (two ? 0.5 : 0.9) * (a.wide ? 1 : 0.72), level });
      sideG.insertBefore(bat.el, lead.nextSibling);
      const [px, py] = bat.plus, [mx, my] = bat.minus;
      lead.setAttribute("d", `M${mx.toFixed(1)} ${my.toFixed(1)} C${mx.toFixed(1)} ${(my - 50).toFixed(1)} ${a.lx.toFixed(1)} ${(a.ly + 70).toFixed(1)} ${a.lx.toFixed(1)} ${(a.ly + 22).toFixed(1)}`);
      cable.setAttribute("d", a.wide ? `M${L.side - 18} ${L.band} V${(py - 40).toFixed(1)} Q${L.side - 18} ${py - 14} ${px.toFixed(1)} ${py.toFixed(1)}` : `M${(a.bx + 40).toFixed(1)} ${L.band} V${(py - 30).toFixed(1)} Q${(a.bx + 40).toFixed(1)} ${py - 8} ${px.toFixed(1)} ${py.toFixed(1)}`);
      batName.textContent = T(P.BATTERIES[i].n).replace(/ \(.*\)$/, "");
    }
    const inDark = (n, t) => n.dark.some(([a, b]) => t > a + 1e-9 && t < b - 1e-9);
    const stepAt = (n, t) => n.flow[Math.min(n.flow.length - 1, Math.max(0, Math.floor(t / P.STEP - 1e-9)))];
    function frameAt(n, t, done) { // everything at t hours after sunrise
      const hour = (D.from + t) % 24, sky = st.ch.sky || 0, c = BL.at(n, t), s = stepAt(n, t), lit = !inDark(n, t);
      band.set(hour, sky);
      band.aims([{ tilt: st.ch.tilt, face: st.ch.face, label: T({ cadet: "panels", recruit: "panels", operative: "normal" }) }], t > 0 && P.sun(hour).up);
      lg.draw(n, t, done);
      bat.set(c / n.cap); batWh.textContent = cadet ? "" : `${Math.round(c).toLocaleString("en-US")} Wh`;
      lamps.set(lit); bench.classList.toggle("lightsout", !lit);
      cable.classList.toggle("on", t > 0 && s && s[1] > s[2] && s[3] < n.cap - 1e-9); // the sun is charging it
    }
    function render(res = st.ran ? st.last : null) {
      bBtns.forEach((b, k) => { b.setAttribute("aria-pressed", bats[k] === st.ch.battery); b.disabled = st.busy; });
      rows.forEach(([k, r]) => r.sync(st.ch[k], st.busy));
      note.textContent = st.ch.tilt === 0 && A.face ? T(FLAT_NOTE) : "";
      const n = BL.day(choiceNow());
      const axis = axisFor(n); if (!lg || axis !== axisNow) makeLog(axis);
      svgEl.setAttribute("aria-label", `${T({ cadet: "The sky, the Workshop's lamps on the battery, and June's battery log for a whole day.", recruit: "The sky over the rooftop, the Workshop's lamps on the battery, and June's battery log from sunrise to the next sunrise.", operative: "Sky, load and battery log, 6:00 to 6:00." })} ${T(P.BATTERIES[st.ch.battery].n)}, ${D.start} Wh at sunrise.`);
      drawBattery(n, D.start / n.cap);
      if (res) { lg.ghosts(past.slice(1, 4)); frameAt(n, D.hours, true); }
      else { lg.ghosts(past.slice(0, 3)); lg.clear(); frameAt(n, 0, false); }
    }
    async function play(r) {
      svgEl.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
      const n = BL.day(choiceNow());
      past.unshift(n); past.length = Math.min(past.length, 4);
      const axis = axisFor(n); if (axis !== axisNow) { makeLog(axis); drawBattery(n, D.start / n.cap); }
      lg.ghosts(past.slice(1, 4)); lg.clear();
      sound.clip(); await wait(RM ? 60 : 400); sound.hum();
      let tick = 0, wasDark = false;
      await new Promise((done) => {
        const t0 = performance.now(), dur = RM ? 0 : DAY_MS;
        const step = (now) => {
          const k = dur ? Math.min(1, (now - t0) / dur) : 1, t = D.hours * k, dark = inDark(n, t);
          frameAt(n, t, false);
          if (dark !== wasDark) { wasDark = dark; if (dark) { sound.stop(); sound.bad(); } else if (k < 1) sound.hum(); }
          if (Math.floor(t / DAY_TICK) > tick) { tick = Math.floor(t / DAY_TICK); S.synth("tick"); }
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      frameAt(n, D.hours, true);
      if (r.lasts) { sound.hum(); setTimeout(sound.good, 250); }
      const b = bench.getBoundingClientRect(), v = svgEl.getBoundingClientRect(), k = v.width / L.W;
      const at = { top: Math.round(v.top - b.top + (lg.py0 + 4) * k), right: Math.round(b.right - v.right + 44 * k) };
      const when = BL.clock(n.emptyAfter, D.from);
      return { tone: r.lasts ? "good" : "bad", high: true, at, text: r.lasts ? T({ cadet: "WE MADE IT!", recruit: "SUNRISE ✓", operative: "24 H ✓" }) : T({ cadet: "LIGHTS OUT!", recruit: `DARK AT ${when}`, operative: `EMPTY AT ${when}` }) };
    }
    return { render, play, reset() { bench.classList.remove("lightsout"); }, resize: build };
  }
  // a print's picture: the sky at noon over June's log of the mission's first day
  function dayIcon(m) {
    const s = sv("svg", { class: "pl sunicon", viewBox: "0 0 320 180", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" });
    sv("rect", { x: 0, y: 0, width: 320, height: 180, fill: "#1a1512" }, s);
    const st = m.start || {}, b = SKY.band(s, { x: 0, y: 0, w: 320, h: 50, labels: "few", pad: 14, bare: true });
    b.set(12, st.sky || 0); s.appendChild(b.aimLayer); b.aims([{ tilt: st.tilt || 0, face: st.face || 180 }], false);
    const n = BL.day(st), lg = BL.log(s, { x: 4, y: 52, w: 312, h: 126, top: 26, cap: n.cap, words: T, title: " ", from: P.DAY.from, hours: P.DAY.hours });
    lg.draw(n, P.DAY.hours, true);
    return s;
  }

  Promise.all([get("/data/missions/index.json"), get("/assets/story-assets.json"), get("/data/glossary.json")])
    .then(([mi, assets, gl]) => {
      S.init(assets.assets || {}); glossary = Object.fromEntries(gl.map((g) => [g.id, g]));
      return Promise.all(mi.map((id) => get(`/data/missions/${id}.json`))).then((ms) => {
        Missions.register("power", P.MISSION);
        for (const m of ms.filter((x) => x.game === "power")) { M[m.id] = m; ORDER.push(m.id); }
        return Promise.all([...new Set(ORDER.map((id) => M[id].lesson))].map((lid) => get(`/data/lessons/${lid}.json`).then((L) => (LESSON[lid] = T(L.title))).catch(() => {})));
      });
    })
    .then(() => {
      let simple = false; try { const v = localStorage.getItem("cr-simple"); simple = v === "1" || (v == null && !!(navigator.connection && navigator.connection.saveData)); } catch {}
      const m = M[MID], roof = !!(m && onRoof(m));
      if (roof) document.body.classList.add("roof");
      if (!simple) { const im = new Image(); im.onload = () => document.body.classList.add("painted"); im.src = roof ? "/assets/scenes/the_grid.webp" : "/assets/scenes/workshop.webp"; }
      S.button($("snd"));
      if (roof) { S.loop("music", "music_rooftop", { kind: "music" }); S.loop("ambience", "sfx_rooftop_wind", { kind: "ambience", vol: 0.8 }); } // the hidden rooftop's theme and its wind
      else { S.loop("music", "/assets/audio/music/workshop.mp3", { kind: "music" }); S.loop("ambience", "/assets/audio/ambient/workshop.mp3", { kind: "ambience" }); } // the Workshop's (S2: a story mission)
      window.__power = { M, ORDER };
      if (!MID) list();
      else if (!m) intro("POWER LAB", "That mission isn't here", "Check the link, or pick one from the Power Lab.");
      else if (m.setting === "loop") mission(m, loopView);
      else if (m.setting === "string3" || m.setting === "string10") mission(m, stringView);
      else if (m.setting === "eye") mission(m, eyeView);
      else if (m.setting === "sun") mission(m, sunView);
      else if (m.setting === "roof") mission(m, roofView);
      else if (m.setting === "battery") mission(m, batteryView);
      else if (m.setting === "night") mission(m, nightView);
      else if (m.setting === "day") mission(m, dayView);
      else intro("POWER LAB", T(m.title), "This bench is still being built. Pick another from the Power Lab.");
    })
    .catch(() => intro("POWER LAB", "The Power Lab didn't load", "Check your connection and refresh the page."));
})();
