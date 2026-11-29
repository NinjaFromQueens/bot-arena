/*
 * The repair bench's page (REP-1, docs/repair-bench-plan.md), at /repair. Free play shows both missions as prints;
 * ?mission=rep-sort sorts the salvage into Sense, Think, Act and None of these (the first call is about Glitch's
 * battery and locks on the first part placed), and ?mission=rep-volt fits Volt's three sockets and powers it on (a
 * fresh prediction each try, locked by Power on). Every part can be looked at closely (two are damaged). Parts move by
 * dragging or by tapping the part, then the bin or socket. The model (repair.js) decides everything; this file draws it.
 * Progress goes to cr-missions on this device; in a class game, Missions.send reports each try to the teacher's board.
 */
(function () {
  const LOOK = { guide: { pic: "/img/home/crew-torque.webp", name: "Torque" }, color: "#35c2b0" }; // the shared cards in this game's guide and chapter color (UI-1)
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const tier = () => (window.Tier ? Tier.current() : "recruit");
  const T = (v) => (window.Tier ? Tier.text(v, tier()) : v && typeof v === "object" ? v.recruit : v);
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
  const btn = (text, tip, onclick, cls) => { const b = el("button", cls || "btn", text); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = onclick; return b; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(location.search), MID = params.get("mission"), RUN = params.get("run");
  const R = window.Repair, S = window.StorySound || { init() {}, loop() {}, play() {}, synth() {}, beep() {}, button() {} };
  const ICON = { camera: "📷", ultrasonic: "🔊", touch: "👆", lidar: "📡", board: "🟩", controller: "🟦", wheels: "⚙️", treads: "⛓", gripper: "🦾", battery: "🔋" };
  const BIN_IC = { sense: "👁", think: "💡", act: "💪", none: "○" };
  const VOLT = { off: "/assets/characters/volt/stage0_broken.webp", on: "/assets/characters/volt/stage1_power.webp" };
  let A = {}, M = {}, ORDER = [], glossary = {};
  const resolve = (ref) => (A[ref] && A[ref].made && A[ref].file) || null;
  const link = (mid) => `/repair?mission=${encodeURIComponent(mid)}${RUN ? "&run=" + encodeURIComponent(RUN) : ""}`;
  const sound = {
    place: () => S.play("sfx_rep_clunk", { synth: "thud", vol: 0.5 }),
    look: () => S.synth("click"),
    stamp: () => S.synth("thud"),
    hum: () => S.synth("sweep"),
    good: () => S.play("/assets/audio/sfx/enter.mp3", { vol: 0.55, max: 2 }),
    bad: () => S.play("/assets/audio/sfx/glitch.mp3", { vol: 0.4, max: 0.9 }),
  };

  // a part's picture once it's made (the asset list), else a labeled placeholder with its icon and asset ID (A8)
  function pic(p, big) {
    const src = resolve(p.pic);
    if (src) { const im = el("img"); im.src = src; im.alt = ""; im.draggable = false; return im; }
    if (big) return document.createTextNode(ICON[p.id] || "?");
    const ph = el("div", "ph"); ph.append(document.createTextNode(ICON[p.id] || "?"), el("small", "", p.pic)); return ph;
  }
  function closeup(p) {
    sound.look();
    const o = el("div", "closeup"), box = el("div", "box"), lens = el("div", "lensv");
    lens.appendChild(pic(p, true));
    const im = lens.querySelector("img"); if (im && p.focus) { im.style.transformOrigin = `${p.focus[0]}% ${p.focus[1]}%`; im.style.transform = `scale(${p.focus[2]})`; } // the damage, up close
    const close = btn(T({ cadet: "Done", recruit: "Done looking", operative: "Close" }), "Put the part back on the bench.", () => o.remove(), "btn");
    box.append(lens, el("h3", "", T(p.name)), el("p", "", T(p.does)), el("p", "verd " + (p.works ? "good" : "bad"), T(p.look)), close);
    o.appendChild(box); o.onclick = (e) => { if (e.target === o) o.remove(); };
    o.setAttribute("role", "dialog"); o.setAttribute("aria-label", T(p.name));
    document.body.appendChild(o); close.focus();
    const esc = (e) => { if (e.key === "Escape") { o.remove(); document.removeEventListener("keydown", esc); } }; document.addEventListener("keydown", esc);
  }

  // a part card: tap to pick it up, drag it, or look closer
  function partCard(p, { onPick, onDrop, selected, used }) {
    const b = el("div", "part" + (selected ? " sel" : "") + (used ? " used" : "")); b.tabIndex = used ? -1 : 0; b.setAttribute("role", "button");
    b.setAttribute("aria-label", T(p.name)); b.setAttribute("data-tip", used ? "Already fitted." : "Pick this part up, then tap where it goes. Or drag it there.");
    const pp = el("div", "pic"); pp.appendChild(pic(p)); b.append(pp, el("span", "", T(p.name)));
    const lk = btn("🔍", "Look closer at this part.", (e) => { e.stopPropagation(); closeup(p); }, "look"); lk.setAttribute("aria-label", "Look closer at " + T(p.name)); b.appendChild(lk);
    if (used) return b;
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(); } });
    // dragging: past 6 px the card follows the pointer; dropped on a target, it goes there; otherwise a tap picks it up
    b.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".look") || e.button > 0) return;
      const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
      const move = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { ghost = b.cloneNode(true); ghost.classList.add("ghost-part"); ghost.classList.remove("sel"); document.body.appendChild(ghost); b.classList.add("dragging"); }
        if (!ghost) return;
        ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px";
        const t = document.elementFromPoint(ev.clientX, ev.clientY), tg = t && t.closest("[data-drop]");
        if (over && over !== tg) over.classList.remove("over"); over = tg; if (tg) tg.classList.add("over");
      };
      const up = (ev) => {
        document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
        if (over) over.classList.remove("over");
        if (ghost) { ghost.remove(); b.classList.remove("dragging"); if (over) onDrop(over.dataset.drop); }
        else if (ev.type === "pointerup") onPick();
      };
      document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
    });
    return b;
  }

  function intro(kick, title, say) {
    const box = $("intro"); box.innerHTML = ""; box.hidden = false;
    box.append(el("span", "kick", kick), el("h2", "", title));
    if (say) { const p = el("p", ""); p.append(el("b", "", "Torque: "), document.createTextNode(say)); box.appendChild(p); }
  }

  // ---- free play: both missions as prints on the bench ----
  function list() {
    $("tolist").hidden = true;
    intro("THE WORKSHOP · REPAIR BENCH", T({ cadet: "Fix the little robot", recruit: "Fix the robot in the scrap pile", operative: "Repair the robot from the scrap pile" }), T({ cadet: "Let's find good parts and fix him!", recruit: "Sort the salvage first. Then give the little guy a Sense, a Think and an Act, and see if he wakes up.", operative: "Classify the salvage, then rebuild it: one working part per subsystem." }));
    const main = $("main"); main.innerHTML = "";
    const prog = ls.get("cr-missions", {}), grid = el("div", "prints");
    ORDER.forEach((mid, i) => {
      const m = M[mid], done = !!(prog[mid] && prog[mid].goal);
      const card = el("a", "print"); card.href = link(mid); card.setAttribute("data-tip", `Open ${T(m.title)}.`);
      const pc = el("div", "pic"); pc.style.backgroundImage = `url("/assets/scenes/${i === 0 ? "scrap_pile" : "workshop"}.webp")`;
      if (i === 1) { const im = el("img"); im.src = VOLT.off; im.alt = ""; pc.appendChild(im); }
      card.append(pc, el("span", "kick", `STEP ${i + 1}`), el("h3", "", T(m.title)), el("p", "", Missions.text(m, "brief", tier())), el("span", "st", done ? "✓ Done" : prog[mid] ? `${prog[mid].tries} ${prog[mid].tries === 1 ? "try" : "tries"}` : "Not tried yet"), el("span", "btn go" + (done ? " ghost" : ""), done ? "Do it again" : "Start"));
      if (done) card.appendChild(el("span", "solved", "DONE"));
      grid.appendChild(card);
    });
    main.appendChild(grid);
  }

  // the frame both missions share: the bench, and the side with Torque, the first call and the buttons
  function frame(m) {
    $("intro").hidden = true;
    const main = $("main"); main.innerHTML = "";
    const desk = el("div", "desk"), bench = el("div", "bench"), side = el("aside", "side"), result = el("div"); result.id = "result";
    bench.appendChild(el("div", "lights"));
    const who = el("div", "who"), face = el("img"); face.src = "/assets/characters/torque/pose.webp"; face.alt = "Torque";
    const tx = el("div"); tx.append(el("span", "kick", m.id === "rep-sort" ? "STEP 1 · SORT" : "STEP 2 · REPAIR"), el("h2", "", T(m.title)));
    const p = el("p"); p.append(el("b", "", "Torque: "), document.createTextNode(Missions.text(m, "brief", tier()))); tx.appendChild(p);
    who.append(face, tx);
    side.appendChild(who); desk.append(bench, side); main.append(desk, result);
    return { bench, side, result };
  }
  function save(m, right, goal) {
    const prog = ls.get("cr-missions", {}), p = prog[m.id] || { tries: 0, firstRight: null, goal: false }; // this device only
    p.tries++; if (p.firstRight === null) p.firstRight = right; p.goal = p.goal || goal; prog[m.id] = p; ls.set("cr-missions", prog);
  }
  function nextLinks(result, m, goal, again) {
    const acts = el("div", "acts"), i = ORDER.indexOf(m.id), next = ORDER[i + 1];
    if (again) acts.appendChild(btn(T({ cadet: "Try again", recruit: "Next try", operative: "Next try" }), "Change one thing and test again.", again, "btn ghost"));
    if (goal && next) { const a = el("a", "btn", T({ cadet: "Fix the robot!", recruit: "Next: repair Volt", operative: "Next: the repair" })); a.href = link(next); a.setAttribute("data-tip", `Open ${T(M[next].title)}.`); acts.appendChild(a); }
    const back = el("a", "btn ghost", "The bench"); back.href = "/repair"; back.setAttribute("data-tip", "Back to both missions."); acts.appendChild(back);
    result.appendChild(acts);
  }

  // ---- Step 1: sort the salvage ----
  function sortMission(m) {
    const { bench, side, result } = frame(m), t0 = tier();
    const st = { bins: R.PARTS.map(() => null), sel: null, pred: null, locked: false, checked: null, tries: 0 };
    const pbox = el("div"), strip = el("div", "strip"); strip.hidden = true;
    const pc = Cards.predict(pbox, { ...LOOK, question: Missions.text(m, "question", t0), options: Missions.options(m, t0), go: "your first part", kicker: "Your first call", onPick: (v) => (st.pred = v) });
    const count = el("div", "count"), check = btn(T({ cadet: "Check my boxes", recruit: "Check the bins", operative: "Check the sort" }), "Torque checks every bin and says what's wrong.", () => doCheck(), "btn big");
    side.append(pbox, strip, count, check);
    const tray = el("div", "tray"), bins = el("div", "bins"); bench.append(tray, bins);
    const lock = () => {
      if (st.locked) return true;
      if (st.pred == null) { pc.card.classList.remove("nudge"); void pc.card.offsetWidth; pc.card.classList.add("nudge"); pc.say(T({ cadet: "Make your guess first!", recruit: "Make your first call about the battery first.", operative: "Commit to a classification for the battery first." })); return false; }
      st.locked = true; pc.lock(); pbox.hidden = true; strip.hidden = false;
      const opt = Missions.options(m, t0).find((o) => o.value === st.pred);
      strip.innerHTML = ""; strip.append(el("span", "", T({ cadet: "Your guess", recruit: "The battery, your call", operative: "Your call" })), el("b", "", opt ? opt.label : "–"), document.createTextNode(" 🔒"));
      return true;
    };
    const place = (i, b) => { if (!lock()) return; st.bins[i] = b; st.sel = null; st.checked = null; sound.place(); render(); };
    function render() {
      tray.innerHTML = ""; bins.innerHTML = "";
      R.PARTS.forEach((p, i) => { if (st.bins[i] == null) tray.appendChild(partCard(p, { selected: st.sel === i, onPick: () => { st.sel = st.sel === i ? null : i; render(); }, onDrop: (d) => place(i, +d) })); });
      if (!tray.children.length) tray.appendChild(el("p", "count all", T({ cadet: "All sorted! Press Check.", recruit: "Every part is in a bin. Press Check the bins.", operative: "All parts classified." })));
      R.KINDS.forEach((k, b) => {
        const bx = el("div", "bin"); bx.dataset.drop = String(b); bx.tabIndex = 0; bx.setAttribute("role", "button");
        bx.setAttribute("data-tip", `Put the part you picked up in ${T(R.KIND_NAME[k])}.`);
        const h = el("h3"); h.append(el("span", "ic", BIN_IC[k]), document.createTextNode(T(R.KIND_NAME[k]))); const inn = el("div", "in");
        R.PARTS.forEach((p, i) => {
          if (st.bins[i] !== b) return;
          const card = partCard(p, { selected: st.sel === i, onPick: () => { st.sel = st.sel === i ? null : i; render(); }, onDrop: (d) => place(i, +d) });
          if (st.checked) { const e = st.checked.each[i]; card.appendChild(el("span", "mark " + (e.right ? "good" : "bad"), e.right ? "✓" : "✗")); }
          inn.appendChild(card);
        });
        if (st.checked) { const wrong = st.checked.each.some((e, i) => st.bins[i] === b && !e.right); bx.classList.add(wrong ? "stamped-bad" : "stamped-good"); }
        bx.append(h, inn);
        const drop = () => { if (st.sel != null) place(st.sel, b); };
        bx.onclick = (e) => { if (!e.target.closest(".part")) drop(); };
        bx.onkeydown = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === bx) { e.preventDefault(); drop(); } };
        bins.appendChild(bx);
      });
      const n = st.bins.filter((x) => x != null).length;
      count.textContent = `${n} of ${R.PARTS.length} ${T({ cadet: "parts in boxes", recruit: "parts sorted", operative: "classified" })}`;
      check.disabled = n < R.PARTS.length;
    }
    function doCheck() {
      if (!lock()) return;
      const choice = Object.fromEntries(st.bins.map((b, i) => ["b" + i, b]));
      const out = Missions.result(m, choice), ans = Missions.answer(m, choice), r = R.sort(choice, t0), right = st.pred === ans;
      st.checked = r; st.tries++; render(); sound.stamp();
      if (out.goal) setTimeout(sound.good, 250); else setTimeout(sound.bad, 250);
      save(m, right, out.goal); Missions.send(m, st.pred, choice);
      result.innerHTML = "";
      const ansOpt = Missions.options(m, t0).find((o) => o.value === ans);
      if (st.tries === 1) result.appendChild(el("div", "verdict " + (right ? "good" : "bad"), right ? T({ cadet: "You were right about the battery!", recruit: "Your call on the battery was right.", operative: "Your classification held up." }) : `${T({ cadet: "The battery is really", recruit: "The battery is actually", operative: "The battery is" })}: ${ansOpt.label}.`));
      const items = r.each.map((e, i) => ({ e, p: R.PARTS[i] })).filter(({ e }) => !e.right).map(({ e, p }) => ({ tone: "bad", title: `${T(p.name)}: ${T(R.KIND_NAME[p.kind])}`, text: e.why, terms: ["sense", "robot"] }));
      const bat = R.PARTS[R.BATTERY];
      if (r.each[R.BATTERY].right) items.push({ tone: "good", title: `${T(bat.name)}: ${T(R.KIND_NAME.none)}`, text: T({ cadet: "Right! The battery gives power, but it doesn't sense, think or act.", recruit: "Right: the battery powers all three, but it doesn't sense, think or act by itself.", operative: "Correct: energy enables all three subsystems but isn't one of them." }) });
      const box = el("div");
      Cards.explain(box, { headline: { tone: out.goal ? "good" : "bad", text: out.goal ? T({ cadet: "All sorted! Now let's fix him.", recruit: "Every part in the right bin. Now we can fix him.", operative: "Classification complete." }) : `${r.right} of ${r.all} ${T({ cadet: "in the right box. Move the red ones!", recruit: "in the right bin. Move the ones marked ✗ and check again.", operative: "correct. Reclassify the flagged parts." })}` }, items: items.length ? items : [{ tone: "good", title: "✓", text: "" }], tip: { text: out.goal ? T({ cadet: "Next, give the robot one of each!", recruit: "A robot needs all three: something to sense with, something to think with, and something to act with.", operative: "Next: one working part per subsystem." }) : T({ cadet: "Ask: does it notice, decide, or move?", recruit: "For each part ask: does it notice things (Sense), decide (Think), or move (Act)? If none, it's None of these.", operative: "Classify by function: input, processing or output. Power is none of those." }) } }, { guide: LOOK.guide, glossary });
      result.appendChild(box);
      nextLinks(result, m, out.goal, null);
      result.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
    }
    render();
  }

  // ---- Step 2: repair Volt ----
  function voltMission(m) {
    const { bench, side, result } = frame(m), t0 = tier();
    const st = { sockets: { sense: 0, think: 0, act: 0 }, sel: null, tries: [], busy: false, pc: null, pred: null };
    const pbox = el("div"), power = btn(T({ cadet: "Turn him on!", recruit: "Power on", operative: "Power on" }), "Connect Glitch's battery and see what Volt does. Make your prediction first.", () => run(), "btn big"), change = el("div", "changeline");
    side.append(pbox, power, change);
    const bay = el("div", "voltbay"), vp = el("div", "voltpic"), vimg = el("img"); vimg.src = VOLT.off; vimg.alt = "Volt"; vp.appendChild(vimg);
    const batt = el("span", "battery", "🔋 " + T({ cadet: "Glitch's battery", recruit: "Glitch's battery: clipped on", operative: "Battery: connected" })); vp.appendChild(batt);
    const sockets = el("div", "sockets"); bay.append(vp, sockets);
    const tray = el("div", "tray"); bench.append(bay, tray);
    function newPrediction() {
      st.pred = null;
      st.pc = Cards.predict(pbox, { ...LOOK, question: Missions.text(m, "question", t0), options: Missions.options(m, t0), go: T({ cadet: "Turn him on", recruit: "Power on", operative: "Power on" }), kicker: st.tries.length ? T({ cadet: "Guess again", recruit: "Predict this try", operative: "Predict this try" }) : "Your first call", onPick: (v) => (st.pred = v) });
    }
    const fresh = () => { result.innerHTML = ""; vimg.src = VOLT.off; vp.classList.remove("awake"); vp.querySelectorAll(".bigstamp").forEach((x) => x.remove()); power.disabled = false; newPrediction(); render(); };
    const place = (part, sock) => { if (st.busy) return; if (power.disabled) fresh(); for (const k of R.SOCKETS) if (st.sockets[k] === part) st.sockets[k] = 0; st.sockets[sock] = part; st.sel = null; sound.place(); render(); };
    function render(res) {
      sockets.innerHTML = ""; tray.innerHTML = "";
      const inUse = new Set(Object.values(st.sockets).filter(Boolean));
      R.SOCKETS.forEach((s) => {
        const v = st.sockets[s], p = R.partOfSocket(v), b = el("div", "socket" + (p ? " filled" : "")); b.dataset.drop = s; b.tabIndex = 0; b.setAttribute("role", "button");
        b.setAttribute("data-tip", p ? `Take ${T(p.name)} out of the ${T(R.KIND_NAME[s])} socket.` : `Put the part you picked up in the ${T(R.KIND_NAME[s])} socket.`);
        const slot = el("div", "slot"); slot.appendChild(p ? pic(p, true) : document.createTextNode(BIN_IC[s])); // just the icon in a socket until the part's picture exists
        const tx = el("div"); tx.append(el("b", "", `${T(R.KIND_NAME[s])} ${T({ cadet: "socket", recruit: "socket", operative: "socket" })}`), el("span", "", p ? T(p.name) : T({ cadet: "Empty", recruit: "Empty: pick a part, then tap here", operative: "Empty" })));
        b.append(slot, tx);
        if (res) { const step = res.steps.find((x) => x.socket === s), idx = R.SOCKETS.indexOf(s), stop = res.stopAt ? R.SOCKETS.indexOf(res.stopAt) : 3; if (idx <= stop) { b.classList.add(step.ok ? "ok" : "fail"); b.appendChild(el("span", "res " + (step.ok ? "good" : "bad"), step.ok ? "✓" : "✗")); } }
        const act = () => { if (st.sel != null) place(st.sel, s); else if (v && !st.busy) { if (power.disabled) fresh(); st.sockets[s] = 0; sound.place(); render(); } };
        b.onclick = act; b.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } };
        sockets.appendChild(b);
      });
      R.SALVAGE.forEach((pi, k) => { const v = k + 1, p = R.PARTS[pi]; tray.appendChild(partCard(p, { used: inUse.has(v), selected: st.sel === v, onPick: () => { st.sel = st.sel === v ? null : v; render(); }, onDrop: (d) => place(v, d) })); });
    }
    async function run() {
      if (st.busy) return;
      if (st.pred == null) { const c = st.pc.card; c.classList.remove("nudge"); void c.offsetWidth; c.classList.add("nudge"); st.pc.say(T({ cadet: "Make your guess first!", recruit: "Predict first: will Volt wake up?", operative: "Commit to a prediction first." })); return; }
      st.busy = true; st.pc.lock(); power.disabled = true; st.sel = null;
      const choice = Missions.choice(m, st.sockets), out = Missions.result(m, choice), ans = Missions.answer(m, choice), right = st.pred === ans;
      const r = R.power(choice, t0), e = R.report(choice, t0);
      batt.classList.add("hum"); sound.hum(); await wait(RM ? 100 : 900); batt.classList.remove("hum");
      // the three steps in order, stopping at the first that fails
      const last = r.stopAt ? R.SOCKETS.indexOf(r.stopAt) : 2;
      for (let k = 0; k <= last; k++) { render({ steps: r.steps, stopAt: R.SOCKETS[k] }); sound.stamp(); await wait(RM ? 80 : 650); } // render marks the sockets up to stopAt
      const stamp = el("div", "bigstamp " + (r.awake ? "good" : "bad"), r.awake ? T({ cadet: "HE'S AWAKE!", recruit: "AWAKE!", operative: "ONLINE" }) : T({ cadet: "NOT YET", recruit: "NOT YET", operative: "NO START" }));
      if (r.awake) { vimg.src = VOLT.on; vp.classList.add("awake"); sound.good(); setTimeout(() => S.beep("excited"), 500); } else sound.bad();
      vp.appendChild(stamp);
      // the record: this device, the teacher's board, the one-change line
      const prev = st.tries[st.tries.length - 1]; st.tries.push({ choice, pred: st.pred });
      save(m, right, out.goal); Missions.send(m, st.pred, choice);
      const ch = prev ? Missions.changes(m, prev.choice, choice) : null;
      change.textContent = ch ? (ch.n === 1 ? T({ cadet: "You changed one part. Good!", recruit: "You changed one part: a fair test.", operative: "One change: a controlled test." }) : ch.n === 0 ? T({ cadet: "Same parts as last time.", recruit: "Nothing changed since the last try.", operative: "No change since the last test." }) : `${T({ cadet: "You changed", recruit: "You changed", operative: "Changed" })} ${ch.n} ${T({ cadet: "parts. Try one at a time!", recruit: "parts. Change one at a time to know which one mattered.", operative: "parts: change one at a time to isolate the cause." })}`) : "";
      result.innerHTML = "";
      result.appendChild(el("div", "verdict " + (right ? "good" : "bad"), right ? T({ cadet: "Your guess was right!", recruit: "Your prediction was right.", operative: "Prediction confirmed." }) : T({ cadet: "Your guess was wrong this time.", recruit: "Not what you predicted. Here's why.", operative: "Prediction refuted. Here's why." })));
      const stopIdx = r.stopAt ? R.SOCKETS.indexOf(r.stopAt) : 2;
      const items = e.items.slice(0, stopIdx + 1);
      if (!r.awake && stopIdx < 2) items.push({ tone: "info", title: T({ cadet: "Not tested yet", recruit: "Not tested yet", operative: "Not tested" }), text: T({ cadet: "Volt stopped here, so we don't know about the other sockets yet.", recruit: "Volt stopped at this socket, so the sockets after it weren't tested yet.", operative: "The run halted here; later sockets are untested." }) });
      const box = el("div"); Cards.explain(box, { headline: e.headline, items, tip: { text: e.tip.text } }, { guide: LOOK.guide, glossary }); result.appendChild(box);
      nextLinks(result, m, out.goal, out.goal ? null : () => fresh());
      if (out.goal) { const a = result.querySelector(".acts"); a.prepend(btn(T({ cadet: "Fix him again", recruit: "Try other parts", operative: "Test another build" }), "Take parts out and try a different build.", () => fresh(), "btn ghost")); }
      st.busy = false;
      result.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" });
    }
    newPrediction(); render();
  }

  Promise.all([get("/data/missions/index.json"), get("/assets/story-assets.json"), get("/data/glossary.json")])
    .then(([mi, assets, gl]) => {
      A = assets.assets || {}; glossary = Object.fromEntries(gl.map((g) => [g.id, g]));
      return Promise.all(mi.map((id) => get(`/data/missions/${id}.json`))).then((ms) => {
        Missions.register("repair", R.MISSION);
        for (const m of ms.filter((x) => x.game === "repair")) { M[m.id] = m; ORDER.push(m.id); }
      });
    })
    .then(() => {
      let simple = false; try { const v = localStorage.getItem("cr-simple"); simple = v === "1" || (v == null && !!(navigator.connection && navigator.connection.saveData)); } catch {}
      if (!simple) { const im = new Image(); im.onload = () => document.body.classList.add("painted"); im.src = "/assets/scenes/workshop.webp"; }
      S.init(A); S.button($("snd"));
      S.loop("music", "/assets/audio/music/workshop.mp3", { kind: "music" }); // the Workshop's music (S2: a story mission)
      S.loop("ambience", "/assets/audio/ambient/workshop.mp3", { kind: "ambience" });
      const m = M[MID];
      if (!MID) list(); else if (!m) intro("REPAIR BENCH", "That mission isn't here", "Check the link, or pick one from the bench."); else (m.setting === "salvage" ? sortMission : voltMission)(m);
      window.__bench = { M, ORDER };
    })
    .catch(() => intro("REPAIR BENCH", "The bench didn't load", "Check your connection and refresh the page."));
})();
