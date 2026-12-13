/*
 * The Power Lab's page (PWR-2, docs/power-lab-plan.md), at /power. Free play lists every bench and mission as prints;
 * ?mission=<id> opens one. A loop mission is a circuit on Torque's bench: the battery and numbered slots, filled from
 * the parts box by dragging or by tapping the part, then the slot (tapping a switch in the loop flips it; Torque fixed
 * the slots a mission doesn't let you change). Each try gets a fresh prediction, locked by Connect the battery. Then the
 * current flows (or doesn't), the lamps glow by how much power they get, and a short circuit is stopped by Torque before
 * anything gets hot. The model (power.js) decides everything; this file draws it. Progress goes to cr-missions on this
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
  function glowDefs(svgEl) {
    const d = sv("defs", {}, svgEl);
    const g = sv("radialGradient", { id: "pl-glow" }, d);
    sv("stop", { offset: "0", "stop-color": "#fff1b0", "stop-opacity": ".95" }, g); sv("stop", { offset: ".35", "stop-color": "#ffc65a", "stop-opacity": ".45" }, g); sv("stop", { offset: "1", "stop-color": "#ff9a3a", "stop-opacity": "0" }, g);
    const r = sv("radialGradient", { id: "pl-room", cx: ".5", cy: ".45", r: ".7" }, d);
    sv("stop", { offset: "0", "stop-color": "#ffcf7a", "stop-opacity": ".32" }, r); sv("stop", { offset: "1", "stop-color": "#ffcf7a", "stop-opacity": "0" }, r);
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
        const pc = el("div", "pic"); pc.appendChild(icon(isBench(m) ? 0 : 4));
        card.append(pc, el("span", "kick", isBench(m) ? T({ cadet: "TEST BENCH", recruit: "BUILD · TEST BENCH", operative: "BUILD · TEST BENCH" }) : T({ cadet: "MISSION", recruit: "MISSION · THE WORKSHOP", operative: "MISSION · THE WORKSHOP" })), el("h3", "", T(m.title)), el("p", "", Missions.text(m, "brief", tier())), el("span", "st", done ? "✓ Done" : prog[mid] ? `${prog[mid].tries} ${prog[mid].tries === 1 ? "try" : "tries"}` : "Not tried yet"), el("span", "btn go" + (done ? " ghost" : ""), done ? "Do it again" : "Start"));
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
    const tx = el("div"); tx.append(el("span", "kick", isBench(m) ? T({ cadet: "TORQUE'S BENCH", recruit: "BUILD · TORQUE'S BENCH", operative: "BUILD · TEST BENCH" }) : T({ cadet: "MISSION", recruit: "MISSION · THE WORKSHOP", operative: "MISSION · THE WORKSHOP" })), el("h2", "", T(m.title)));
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

  // ---- a loop: the battery and its slots ----
  const GEO = { wide: { W: 720, H: 392, l: 110, r: 610, t: 62, b: 330, top: 152, bot: 242 }, narrow: { W: 540, H: 392, l: 100, r: 440, t: 62, b: 330, top: 152, bot: 242 } };
  function spots(n, G) { // clockwise from the battery's + end: the top, the right side, then the bottom from right to left
    const top = n <= 3 ? 1 : 2, bottom = Math.max(0, n - top - 1), out = [];
    const xs = (k) => Array.from({ length: k }, (_, i) => G.l + ((G.r - G.l) * (i + 1)) / (k + 1));
    xs(top).forEach((x) => out.push({ x, y: G.t, rot: 0 }));
    if (n > top) out.push({ x: G.r, y: (G.t + G.b) / 2, rot: 90 });
    xs(bottom).reverse().forEach((x) => out.push({ x, y: G.b, rot: 0 }));
    return out;
  }
  function loopMission(m) {
    const { bench, side, result } = frame(m), t0 = tier();
    const keys = Object.keys(Missions.choice(m, {})).filter((k) => /^s\d+$/.test(k)).sort((a, b) => a.slice(1) - b.slice(1));
    const st = { ch: Missions.choice(m, {}), sel: null, tries: [], busy: false, ran: false, pc: null, pred: null };
    const allowed = (k, v) => !!m.allow[k] && m.allow[k].includes(v);
    const fits = (k, v) => (v === 2 ? allowed(k, 2) || allowed(k, 3) : allowed(k, v));
    const label = (k) => `${T({ cadet: "Spot", recruit: "Slot", operative: "Slot" })} ${keys.indexOf(k) + 1}`;

    // the side: June's brief (from frame), the prediction, Connect, a hint line and the one-change line
    const pbox = el("div"), go = btn(T({ cadet: "Turn it on!", recruit: "Connect the battery", operative: "Connect the battery" }), "Clip the battery on and see what happens. Make your prediction first.", () => run(), "btn big");
    const hint = el("p", "hint"); hint.setAttribute("aria-live", "polite");
    const change = el("div", "changeline");
    side.append(pbox, go, hint, change);
    const say = (t) => { hint.textContent = t; };

    // the bench: the circuit, then the parts box
    const svgEl = sv("svg", { class: "circuit pl", role: "img" });
    svgEl.setAttribute("aria-label", T({ cadet: "A loop with a battery and spots for parts.", recruit: "A circuit: the battery on the left and numbered slots around the loop.", operative: "A series loop: the battery and numbered slots." }));
    let G = null, loop, flow, clip, slotsG, badges;
    function build() { // the still parts, drawn again only when the bench changes between wide and narrow
      const g = bench.clientWidth && bench.clientWidth < 620 ? GEO.narrow : GEO.wide;
      if (g === G) return false;
      G = g; svgEl.innerHTML = ""; svgEl.setAttribute("viewBox", `0 0 ${G.W} ${G.H}`); glowDefs(svgEl);
      sv("rect", { x: 0, y: 0, width: G.W, height: G.H, fill: "url(#pl-room)", class: "room" }, svgEl);
      const x = G.l, mid = (G.top + G.bot) / 2, path = `M${x} ${G.top} V${G.t} H${G.r} V${G.b} H${x} V${G.bot}`;
      loop = sv("path", { d: path, class: "loop" }, svgEl); flow = sv("path", { d: path, class: "flow" }, svgEl);
      const bat = sv("g", {}, svgEl);
      sv("rect", { x: x - 30, y: G.top, width: 60, height: G.bot - G.top, rx: 9, class: "bat" }, bat);
      sv("rect", { x: x - 12, y: G.top - 9, width: 24, height: 10, rx: 3, class: "cap" }, bat);
      sv("text", { x, y: mid + 4, class: "battx" }, bat).textContent = "12 V";
      sv("text", { x, y: G.top + 15, class: "pm" }, bat).textContent = "+"; sv("text", { x, y: G.bot - 14, class: "pm" }, bat).textContent = "−";
      clip = sv("circle", { cx: x, cy: G.bot + 2, r: 9, class: "clip" }, bat);
      sv("text", { x: x - 56, y: mid + 4, class: "note", transform: `rotate(-90 ${x - 56} ${mid + 4})` }, bat).textContent = T({ cadet: "battery", recruit: "battery", operative: "battery" });
      slotsG = sv("g", {}, svgEl); badges = sv("g", {}, svgEl);
      return true;
    }
    const trayHead = el("div", "trayhead"); trayHead.append(el("b", "", T({ cadet: "Parts box", recruit: "Torque's scrap box", operative: "Parts" })), el("span", "", T({ cadet: "tap, then tap a spot", recruit: "pick one, then tap a slot", operative: "select, then tap a slot" })));
    const tray = el("div", "tray");
    bench.append(svgEl, trayHead, tray);
    build();
    addEventListener("resize", () => { if (!st.busy && build()) { if (st.ran) fresh(); else render(); } });

    function newPrediction() {
      st.pred = null;
      st.pc = Cards.predict(pbox, { ...LOOK, question: Missions.text(m, "question", t0), options: Missions.options(m, t0), go: go.textContent, kicker: st.tries.length ? T({ cadet: "Guess again", recruit: "Predict this try", operative: "Predict this try" }) : "Your first call", onPick: (v) => (st.pred = v) });
    }
    // a new try after a run: the lights go out, the stamps come off, and there's a fresh prediction
    function fresh() {
      st.ran = false; result.innerHTML = ""; go.disabled = false; say("");
      flow.classList.remove("on"); loop.classList.remove("hot"); clip.classList.remove("on"); svgEl.querySelector(".room").style.opacity = 0;
      bench.querySelectorAll(".bigstamp, .stop").forEach((x) => x.remove());
      newPrediction(); render();
    }
    function place(k, v, flip) {
      if (st.busy) return;
      if (!m.allow[k]) { say(T({ cadet: "Torque fixed this part. Leave it!", recruit: "Torque wired this part in for good. Change the other slots.", operative: "That part is fixed for this test." })); return; }
      if (!fits(k, v)) { say(`${T({ cadet: "That part doesn't fit in", recruit: "That part can't go in", operative: "Not allowed in" })} ${label(k).toLowerCase()}.`); return; }
      if (st.ran) fresh();
      st.ch[k] = flip ? (st.ch[k] === 2 ? 3 : 2) : v === 2 ? (allowed(k, 2) ? 2 : 3) : v; st.sel = null; say("");
      const kb = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".circuit")); // a keyboard user stays on the slot
      flip ? sound.flip() : sound.place(); render(); if (kb) { const g = slotsG.querySelector(`[data-drop="${k}"]`); if (g) g.focus(); }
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
      slotsG.innerHTML = ""; badges.innerHTML = "";
      const at = spots(keys.length, G), state = {};
      if (res && res.solve) for (const q of res.solve.parts) if (q.k === "bulb") state[q.id] = q.state;
      keys.forEach((k, i) => {
        const p = at[i], v = st.ch[k], fixed = !m.allow[k];
        const g = sv("g", { class: "slot" + (fixed ? " fixed" : "") + (res && !res.short && (v === 1 || v === 2) ? " open" : ""), transform: `translate(${p.x} ${p.y}) rotate(${p.rot})`, "data-drop": k, tabindex: "0", role: "button" }, slotsG);
        const word = T(WORD[v]);
        g.setAttribute("aria-label", `${label(k)}: ${word}${fixed ? ". " + T({ cadet: "Torque fixed it.", recruit: "Fixed by Torque.", operative: "Fixed." }) : ""}`);
        g.setAttribute("data-tip", fixed ? `${label(k)}: ${word}. Torque fixed this part in place.` : (v === 2 || v === 3) && allowed(k, 2) && allowed(k, 3) ? `${label(k)}: ${word}. Tap it to flip the switch, or pick a part from the box to swap it.` : `${label(k)}: ${word}. Pick a part from the box, then tap here to swap it.`);
        sv("rect", { x: -50, y: -42, width: 100, height: 84, rx: 12, class: "sbox" }, g);
        const lamp = drawPart(g, v, state[k]);
        if (lamp && state[k]) { const o = { bright: 1, dim: 0.5, veryDim: 0.22, tooDim: 0.06 }[state[k]] || 0; lamp.querySelector(".glow").style.opacity = o; }
        g.addEventListener("click", () => tapSlot(k));
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapSlot(k); } });
        const bx = p.rot ? p.x - 42 : p.x - 50, by = p.rot ? p.y - 50 : p.y - 42, b = sv("g", { class: "badge", "aria-hidden": "true" }, badges);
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

    async function run() {
      if (st.busy) return;
      if (st.pred == null) { const c = st.pc.card; c.classList.remove("nudge"); void c.offsetWidth; c.classList.add("nudge"); st.pc.say(T({ cadet: "Make your guess first!", recruit: "Predict first: will the lamp light?", operative: "Commit to a prediction first." })); return; }
      st.busy = true; st.pc.lock(); go.disabled = true; st.sel = null; say(""); render();
      const choice = Missions.choice(m, st.ch), out = Missions.result(m, choice), ans = Missions.answer(m, choice), right = st.pred === ans;
      const r = out.result, e = P.report(m, choice, t0);
      clip.classList.add("on"); sound.clip(); await wait(RM ? 80 : 600);
      let stamp;
      if (r.short) { // Torque unclips it before the wire gets hot: nothing burns on screen
        loop.classList.add("hot"); sound.stop(); await wait(RM ? 60 : 350); clip.classList.remove("on");
        const box = el("div", "stop"), face = el("img"), p = el("p"); face.src = "/assets/characters/torque/surprised.webp"; face.alt = "Torque";
        p.append(el("b", "", "Torque: "), document.createTextNode(T({ cadet: "Stop! That's a short circuit. I took the clip off before the wire got hot.", recruit: "Whoa, stop! That's a short circuit: there's nothing to slow the current down. I pulled the clip off before the wire got hot.", operative: "Short! Nothing in that loop limits the current. I pulled the clip before the wire heated up." })));
        box.append(face, p); bench.insertBefore(box, trayHead);
        stamp = el("div", "bigstamp bad", T({ cadet: "STOP!", recruit: "STOP!", operative: "SHORT" }));
        sound.bad();
      } else {
        render(r);
        if (r.closed) { flow.style.setProperty("--flow", (0.6 * (0.25 / Math.max(0.02, r.solve.current))).toFixed(2) + "s"); flow.classList.add("on"); } // slower dots for less current
        const best = r.bright ? 1 : r.lit ? 0.45 : 0; svgEl.querySelector(".room").style.opacity = best;
        stamp = el("div", "bigstamp " + (r.bright ? "good" : r.lit ? "dim" : "bad"), r.bright ? T({ cadet: "IT LIGHTS!", recruit: "IT LIGHTS!", operative: "LAMP ON" }) : r.lit ? "DIM" : T({ cadet: "DARK", recruit: "STILL DARK", operative: "NO CURRENT" }));
        if (r.bright) { sound.hum(); setTimeout(sound.good, 250); } else sound.bad();
      }
      bench.appendChild(stamp);
      st.ran = true; st.last = r.short ? null : r;
      // the record: this device, the teacher's board, the one-change line
      const prev = st.tries[st.tries.length - 1]; st.tries.push({ choice, pred: st.pred });
      save(m, right, out.goal); Missions.send(m, st.pred, choice);
      const ch = prev ? Missions.changes(m, prev.choice, choice) : null;
      change.textContent = ch ? (ch.n === 1 ? T({ cadet: "You changed one thing. Good!", recruit: "You changed one thing: a fair test.", operative: "One change: a controlled test." }) : ch.n === 0 ? T({ cadet: "Same loop as last time.", recruit: "Nothing changed since the last try.", operative: "No change since the last test." }) : `${T({ cadet: "You changed", recruit: "You changed", operative: "Changed" })} ${ch.n} ${T({ cadet: "things. Try one at a time!", recruit: "things. Change one at a time to know which one mattered.", operative: "variables: change one at a time to isolate the cause." })}`) : "";
      result.innerHTML = "";
      result.appendChild(el("div", "verdict " + (right ? "good" : "bad"), right ? T({ cadet: "Your guess was right!", recruit: "Your prediction was right.", operative: "Prediction confirmed." }) : T({ cadet: "Not what you guessed. Here's why.", recruit: "Not what you predicted. Here's why.", operative: "Prediction refuted. Here's why." })));
      const box = el("div");
      Cards.explain(box, { headline: e.headline, items: e.items, tip: e.tip }, { guide: LOOK.guide, glossary, onTry: (c) => { fresh(); Object.assign(st.ch, c); sound.place(); render(); say(T({ cadet: "Changed it! Now guess again.", recruit: "Done: one change. Now predict again.", operative: "Change applied. Predict again." })); } });
      result.appendChild(box);
      nextLinks(result, m, out.goal, () => fresh());
      st.busy = false; render();
      result.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
    }
    newPrediction(); render();
    window.__power.st = st;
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
      if (!simple) { const im = new Image(); im.onload = () => document.body.classList.add("painted"); im.src = "/assets/scenes/workshop.webp"; }
      S.button($("snd"));
      S.loop("music", "/assets/audio/music/workshop.mp3", { kind: "music" }); // the Workshop's music (S2: a story mission)
      S.loop("ambience", "/assets/audio/ambient/workshop.mp3", { kind: "ambience" });
      window.__power = { M, ORDER };
      const m = M[MID];
      if (!MID) list();
      else if (!m) intro("POWER LAB", "That mission isn't here", "Check the link, or pick one from the Power Lab.");
      else if (m.setting === "loop") loopMission(m);
      else intro("POWER LAB", T(m.title), "This bench is still being built. Pick another from the Power Lab.");
    })
    .catch(() => intro("POWER LAB", "The Power Lab didn't load", "Check your connection and refresh the page."));
})();
