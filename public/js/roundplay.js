/* A student's screen for Rounds (BAT-4): Fix one thing -> Call it -> Run -> Why, in step with the class. The game page
 * (play.js) shows it while rounds are on. The server decides everything (lib/rounds.js); this draws round:state (the beat
 * and the clock) and round:me (this student's own round) and sends player:round. The words and the one-change rule at the
 * top are plain functions, tested in test/roundplay.test.js. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./roundbot.js"), null);
  else root.RoundPlay = factory(root.RoundBot, root);
})(typeof self !== "undefined" ? self : this, function (RB, win) {
  "use strict";
  const BEATS = [["fix", "Fix one thing"], ["call", "Call it"], ["run", "Run"], ["why", "Why"]];
  const HELPED = 5; // lib/rounds.js: wins in 100 a change has to add before it counts as helping
  const copy = (b) => ({ ...b, ...(b.rules ? { rules: b.rules.map((r) => ({ ...r })) } : {}) });

  // Pick a part. After round 1 a student gets one change, so a new pick starts again from the robot they had: it swaps with
  // the change before it. Picking your own plan starts from the rules the robot already follows.
  function pick(base, draft, slot, i, free, cap) {
    const from = free ? draft : base, b = copy(from), P = RB.partsOf(base);
    b[slot] = i;
    if (slot === "brain") {
      if (!P.brain[i].custom) delete b.rules;
      else if (!RB.custom(from)) b.rules = RB.baseRules(from, cap).map((r) => ({ ...r }));
    }
    return b;
  }
  // may this robot be locked in? null when it's fine, otherwise what's wrong
  function problem(base, draft, free, o) {
    const kg = RB.weight(draft);
    if (o.maxw && kg > o.maxw) return `Too heavy: ${kg} kg. The limit is ${o.maxw} kg.`;
    const n = RB.changes(base, draft, o.cap).n;
    return !free && n > 1 ? `That's ${n} changes. You get one.` : null;
  }
  const left = (s, now) => (!s || s.paused ? (s && s.left ? Math.ceil(s.left / 1000) : null) : s.endAt ? Math.max(0, Math.ceil((s.endAt - now) / 1000)) : null);

  // how fast a fight plays when the clock is short, so it ends with the class (0: straight to the end)
  const pace = (ms) => (ms < 2500 ? 0 : ms < 9000 ? 3 : ms < 22000 ? 2 : 1);

  // what each answer means, and what the two robots really did
  const EDGE_SAY = ["It got more tries.", "More of its tries landed.", "Each hit did more damage.", "The other robot fell in."];
  const EDGE_IS = ["it attacked more", "it hit more often", "it hit harder", "the other robot fell in the pit"], EDGE_PIC = ["🔁", "🎯", "💥", "🕳️"];
  const pct = (x) => Math.round(100 * x) + "%";
  function edgeRows(stats) { return [["Tries", stats.map((s) => String(s.tries))], ["Tries that landed", stats.map((s) => pct(s.rate))], ["Damage per hit", stats.map((s) => s.power.toFixed(1))]]; }
  function whyText(w) {
    if (w.k == null) return "";
    if (!w.right.length) return "It wasn't ahead on any of these, so every answer counts.";
    const names = w.right.map((i) => w.options[i].toLowerCase()), last = names.pop();
    const said = names.length ? `Almost tied: "${names.join('", "')}" and "${last}" ${names.length > 1 ? "all" : "both"} count.` : `Its biggest edge: ${EDGE_IS[w.right[0]]}.`;
    return (w.yes ? "Right! " : "Not this time. ") + said;
  }
  // "Did my change help?" from the server's own count against this round's rival
  function changeText(r) {
    if (r.after == null) return { text: "From the next round you get one change. This is your starting robot.", good: null };
    if (!r.changed) return r.got.fix ? { text: `You kept your robot. It wins ${r.after} of 100 against this rival, so keeping it was smart.`, good: true }
      : { text: `You kept your robot. It wins ${r.after} of 100 against this rival. Try a change next round.`, good: false };
    const d = r.after - r.before;
    if (r.got.fix) return { text: "Your change helped!", good: true };
    return { text: d >= 0 ? `Too close to say it helped. A change needs ${HELPED} more wins in 100.` : "This change made it worse against this rival. Now you know.", good: false };
  }
  const POINTS = [["call", "Right call", 3], ["why", "Right reason", 3], ["fix", "Change helped", 2], ["win", "Won the fight", 2]];

  const pure = { BEATS, HELPED, POINTS, EDGE_SAY, EDGE_IS, pick, problem, left, pace, edgeRows, whyText, changeText };
  if (!win) return pure;

  // ---------------- the screen ----------------
  // o: { root, socket, me() -> this student's id or null, level() -> reading level, most(level) -> the most rules there,
  //      robot(bot) -> keep this robot on the device, changed() -> rounds started or ended }
  function mount(o) {
    const E = win.Engine, A2 = win.Arena2, doc = win.document;
    let S = null, M = null, off = 0, set = {}, key = "", beatKey = "", asked = 0;
    let base = null, draft = null, free = false, slot = "tool", locked = false, sent = "", seed = 1, tests = new Map(), testing = 0;
    let seen = null, over = null; // seen: the rival as it looked in Fix; over: my fight has finished on this screen
    const el = (tag, cls, text, ...kids) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; n.append(...kids.filter(Boolean)); return n; };
    const btn = (cls, text, tip, fn) => { const b = el("button", cls, text); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = fn; return b; };
    const buzz = (ms) => { if (win.navigator.vibrate) try { win.navigator.vibrate(ms); } catch {} };
    const opt = () => ({ cap: set.ruleCap || 3, field: S && S.field, maxw: set.maxw });
    const cadet = () => o.level() === "cadet";

    // ---- the frame: four lamps, the round, the clock; then the two robots; then what this beat asks ----
    const lamps = el("ol", "r-lamps"); BEATS.forEach(([id, n]) => { const li = el("li", "", n); li.dataset.b = id; lamps.append(li); });
    const roundNo = el("span", "r-no"), pts = el("span", "r-pts"), clock = el("span", "r-clock"), top = el("div", "r-top", null, lamps, el("div", "r-info", null, roundNo, pts, clock));
    pts.tabIndex = 0; pts.setAttribute("data-tip", "Each round has 10 points: 3 for the right call, 3 for the right reason, 2 when your change helps and 2 for winning. You never lose points.");
    const bar = el("i"), timebar = el("div", "r-bar", null, bar);
    const ann = el("div", "r-ann"), pausedBox = el("p", "r-paused", "Paused. Eyes on your teacher."); pausedBox.setAttribute("role", "status");
    const side = (cls, who) => { const c = el("canvas"); c.width = 320; c.height = 250; c.setAttribute("aria-hidden", "true"); return { c, name: el("b"), rec: el("span", "r-rec"), parts: el("ul", "r-parts"), box: null, who: el("span", "r-who", who), cls }; };
    const you = side("you", "You"), foe = side("foe", "Next rival");
    for (const x of [you, foe]) x.box = el("div", "r-side " + x.cls, null, x.who, x.c, x.name, x.rec, x.parts);
    const note = el("p", "r-note"), pairBox = el("div", "r-pair", null, you.box, el("span", "r-v", "VS"), foe.box), vs = el("div", "panel r-vs", null, pairBox, note);
    const main = el("div", "panel r-main"), grid = el("div", "r-grid", null, vs, main);
    // my fight (one player for the whole game: it belongs to its canvas)
    const arena = el("canvas"); arena.id = "r-arena"; arena.setAttribute("aria-label", "Your fight");
    const hpN = [el("b"), el("b")], hpV = [el("span", "", "100"), el("span", "", "100")], hpB = [el("i"), el("i")], rlog = el("p", "wlog"), rmsg = el("p", "r-msg"); rmsg.setAttribute("role", "status");
    const hp = el("div", "whp", null, el("div", "side a", null, el("span", "", null, hpN[0], " ", hpV[0]), el("div", "bar", null, hpB[0])), el("span", "small", "VS"), el("div", "side b", null, el("span", "", null, hpV[1], " ", hpN[1]), el("div", "bar", null, hpB[1])));
    const runBox = el("div", "panel r-run", null, arena, hp, rlog, rmsg);
    o.root.append(top, timebar, ann, pausedBox, grid, runBox);
    const stage = new win.BattleStage(arena, {
      onHP(h) { h.forEach((v, k) => { hpB[k].style.width = v + "%"; hpV[k].textContent = Math.round(v); }); },
      onLog(e, bot) { rlog.textContent = bot.name + e.txt; },
      onDone() { if (over && !over.done) { over.done = true; sayFight(); } },
    });

    // ---- messages ----
    const fresh = () => !!M && !!S && M.beat === S.beat && (!M.in || (M.id === S.id && M.i === S.i));
    function state(s, settings) {
      if (settings) set = settings;
      const was = !!S; S = s || null; if (S) off = S.now - Date.now(); else { M = null; key = beatKey = ""; quiet(); }
      if (S) { const k = [S.id, S.i, S.beat, S.again].join(":"); if (k !== beatKey) { const first = !beatKey; beatKey = k; asked = Date.now(); if (!first || S.beat === "fix") { E.Sound.play(S.beat === "run" ? "go" : "beep"); buzz(120); } } }
      if (was !== !!S) o.changed(); else render();
    }
    function got(m) {
      if (!m) return; M = m;
      if (M.in && M.setup) o.robot(M.beat === "fix" && M.locked ? M.locked.setup : M.setup); // the robot a refresh or the next game starts with
      render();
    }
    const send = (d, then) => o.socket.emit("player:round", d, (r) => { if (r && r.me) M = r.me; then && then(r || { ok: false }); render(); });
    o.socket.on("round:state", (s) => state(s));
    o.socket.on("round:me", got);
    const quiet = () => { over = null; stage.setBots(null, null); };

    // ---- drawing ----
    const plays = () => !!(S && o.me());
    function render() {
      if (!plays()) return;
      BEATS.forEach(([id], i) => { const li = lamps.children[i], on = id === S.beat; li.classList.toggle("on", on); if (on) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      roundNo.textContent = S.beat === "done" ? "All rounds done" : `Round ${S.i + 1} of ${S.n}`;
      pts.textContent = M && M.in ? `${M.pts} ${M.pts === 1 ? "point" : "points"}` : "";
      pausedBox.hidden = !S.paused; o.root.classList.toggle("paused", S.paused);
      tick();
      const ok = fresh(), run = ok && M.in && !M.sitting && S.beat === "run";
      runBox.hidden = !run; grid.hidden = !!run;
      const k = beatKey + ":" + (ok ? (M.in ? (M.sitting ? "sit" : "in") : "out") : "wait");
      const enter = k !== key; key = k;
      if (enter) { main.replaceChildren(); main.dataset.b = S.beat; if (S.beat !== "run" || !run) quiet(); win.scrollTo(0, 0); }
      vs.hidden = !ok || !M.in || !!M.sitting || S.beat === "done"; grid.classList.toggle("one", vs.hidden);
      if (!ok) { if (enter) main.append(el("p", "r-big", "Getting your round...")); return; }
      if (!M.in || M.sitting) { if (enter && S.beat !== "done") main.append(el("h2", "", S.i + 1 < S.n ? "You're in from the next round!" : "This is the last round"), el("p", "r-say", S.i + 1 < S.n ? "Watch the board and see how this round goes." : "Watch the board. You're in when the class plays again.")); else if (enter) main.append(el("h2", "", "The rounds are over"), el("p", "r-say", "Watch the board.")); return; }
      ({ fix: drawFix, call: drawCall, run: drawRun, why: drawWhy, done: drawDone })[S.beat](enter);
    }
    function tick() {
      if (!plays()) return;
      const now = Date.now() + off, s = left(S, now), all = S.endAt ? S.endAt - S.startAt : 0;
      clock.textContent = s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      clock.classList.toggle("hurry", s != null && s <= 10 && !S.paused && (S.beat === "fix" || S.beat === "call"));
      timebar.hidden = s == null; if (all) bar.style.width = Math.max(0, Math.min(100, (100 * (S.endAt - now)) / all)) + "%";
      if (!fresh() && o.me() && Date.now() - asked > 1500) { asked = Date.now(); send({}); } // a message got lost on the Wi-Fi: ask
      if (S.beat === "fix" && S.endAt && !S.paused && now >= S.endAt - 200 && fresh() && M.in && !M.sitting) timeUp();
      if (S.beat === "run" && over && !over.done && S.endAt && !S.paused) { // a long fight speeds up, so it ends with the class
        const x = pace(S.endAt - now); if (x) stage.speed = x; else stage.skip();
      }
    }
    win.setInterval(tick, 250);

    function drawSide(x, bot, dir, rec) {
      const sig = JSON.stringify(bot) + rec + dir; if (x.sig === sig) return; x.sig = sig;
      const P = RB.partsOf(bot);
      E.portrait(x.c, bot, "rgba(0,0,0,0)", dir, 1.05); x.name.textContent = bot.name; x.rec.textContent = rec;
      x.parts.replaceChildren(...RB.slotsOf(bot).map((s) => { const li = el("li", "", P[s][bot[s]].n); li.style.setProperty("--sc", win.Builder.SLOT_COLOR[s]); li.tabIndex = 0; li.setAttribute("data-tip", `${RB.slotName(bot, s)}: ${P[s][bot[s]].n}. ${P[s][bot[s]].tip}`); return li; }));
    }
    const record = (r) => (r.fights ? `Won ${r.wins} of ${r.fights}` : r.fights === 0 ? "First fight" : "Ready-made robot");
    function drawVs(mine, say) {
      const [l, r] = M.side ? [foe, you] : [you, foe]; // where each one stands in the fight, in the fight's colors
      if (pairBox.firstChild !== l.box) { pairBox.prepend(l.box); pairBox.append(r.box); }
      l.box.classList.remove("b"); r.box.classList.add("b");
      drawSide(you, mine, M.side ? -1 : 1, record(M));
      if (M.rival.setup) drawSide(foe, M.rival.setup, M.side ? 1 : -1, record(M.rival));
      foe.who.textContent = S.beat === "fix" ? "Next rival" : "Rival"; note.textContent = say || ""; note.hidden = !say;
    }
    const arenaSay = () => { const ar = A2 && S.field && A2.ARENAS.find((x) => x.id === S.field); return ar && ar.id !== "normal" ? `Arena: ${ar.n}. ${ar.d} ` : ""; };

    // ---- Fix: one change, tested on the bench, then locked ----
    let fixEls = null;
    function drawFix(enter) {
      if (enter) {
        base = copy(M.setup); free = M.first; locked = !!M.locked && !M.locked.open; draft = M.locked ? copy(M.locked.setup) : copy(base); sent = ""; testing++; tests = new Map(); seed = (Math.random() * 2 ** 31) >>> 0;
        seen = { k: S.id + S.i, setup: M.rival.setup };
        if (!RB.slotsOf(base).includes(slot)) slot = "tool";
        const f = (fixEls = { slots: el("div", "r-slots"), tiles: el("div", "choices r-tiles"), desc: el("p", "pdesc"), rules: el("div", "rules"), msg: el("p", "r-msg"), bench: el("div", "r-bench"), test: null, lock: null });
        f.slots.setAttribute("role", "group"); f.slots.setAttribute("aria-label", "Your robot's parts"); f.msg.setAttribute("role", "status"); f.bench.setAttribute("role", "status");
        f.test = btn("btn ghost", "Test it", "The test bench runs 100 quick fights against this rival as you see it now. The rival can change one thing too.", runBench);
        f.lock = btn("btn", "Lock it in", "Send this robot to the round. You can still change your mind until the time runs out.", lock);
        main.append(el("h2", "", free ? "Set up your robot" : "You get one change"), el("p", "r-say", free ? "Change anything this time. After this round you get one change." : "Pick something else and it swaps with your last pick."), f.slots, f.tiles, f.desc, f.rules, el("div", "r-foot", null, f.bench, f.msg, el("div", "r-btns", null, f.test, f.lock)));
        fixParts();
      }
      if (M.locked && !M.locked.open && !locked && sent === JSON.stringify(M.locked.setup)) locked = true;
      fixFoot();
    }
    function use(b) { draft = b; fixEls.rules.dataset.sig = ""; fixParts(); fixFoot(); }
    function choose(s, i) { if (locked || S.paused) return; E.Sound.play("click"); use(pick(base, draft, s, i, free, opt().cap)); }
    function fixParts() {
      const f = fixEls, P = RB.partsOf(base), slots = RB.slotsOf(base);
      f.slots.replaceChildren(...slots.map((s) => {
        const b = btn("r-slot" + (draft[s] !== base[s] ? " new" : ""), null, `Change your robot's ${RB.slotName(base, s).toLowerCase()}.`, () => { slot = s; E.Sound.play("click"); fixEls.rules.dataset.sig = ""; fixParts(); });
        b.append(el("small", "", RB.slotName(base, s)), el("b", "", P[s][draft[s]].n)); b.setAttribute("aria-pressed", s === slot); b.style.setProperty("--sc", win.Builder.SLOT_COLOR[s]); return b;
      }));
      f.tiles.replaceChildren(...P[slot].map((p, i) => {
        const b = btn("choice pk", null, `${p.n} (${p.wt} kg): ${p.tip}`, () => choose(slot, i));
        b.style.setProperty("--sc", win.Builder.SLOT_COLOR[slot]); b.setAttribute("aria-pressed", draft[slot] === i);
        b.append(win.Builder.thumb(slot, { ...draft, [slot]: i }, P), el("b", "", p.n), el("em", "", p.wt + " kg")); return b;
      }));
      const p = P[slot][draft[slot]]; f.desc.replaceChildren(el("b", "", p.n + ":"), " " + p.tip);
      rules(f.rules);
    }
    function rules(box) { // shown with the brain: your own rules, or a New plan's rules to read or take over
      const own = RB.custom(draft), nw = RB.isNew(draft), cap = opt().cap;
      box.hidden = slot !== "brain" || (!own && !nw);
      if (box.hidden) return;
      const edited = () => { fixParts(); fixFoot(); };
      if (own) {
        if (!draft.rules) draft.rules = [];
        const most = Math.max(Math.min(cap, o.most(o.level())), draft.rules.length);
        win.Builder.rulesEditor(box, draft.rules, edited, nw ? { key: cadet() ? "k" : "n", IF: A2.IF, DO: A2.DO, max: most, tips: A2.DO_TIPS, notes: (rs) => A2.ruleNotes(rs, cap), otherwise: A2.OTHERWISE, ...(cadet() ? { cadet: A2.CADET, blank: { c: 4, v: 0, a: 1 } } : {}) } : {});
        return;
      }
      const list = A2.presetRules(draft.brain, cap), n = RB.partsOf(draft).brain[draft.brain].n;
      box.replaceChildren(el("p", "rplanh", `The ${n}'s rules`), ...list.map((r, i) => el("div", "rrow rplan", null, el("b", "", i + 1), el("span", "", cadet() ? A2.cadetText(r) : A2.ruleText(r)))), el("div", "rrow rother", null, el("b", "", "✓"), el("span", "", A2.OTHERWISE)),
        btn("btn ghost radd", "Change one of these rules", `Take over the ${n}'s plan and change one rule. That's your one change.`, () => choose("brain", RB.partsOf(draft).brain.findIndex((x) => x.custom))));
    }
    function fixFoot() {
      const f = fixEls, no = problem(base, draft, free, opt()), n = RB.changes(base, draft, opt().cap).n, t = tests.get(JSON.stringify(draft)), t0 = tests.get(JSON.stringify(base));
      drawVs(draft, arenaSay() + (M.rival.id === "house" ? "A ready-made robot. It won't change." : free ? "They're setting up too." : "They get one change too."));
      main.classList.toggle("locked", locked);
      main.querySelectorAll(".r-tiles button, .rules button, .rules select").forEach((b) => { if (locked || S.paused) { if (!b.disabled) { b.disabled = true; b.dataset.off = "1"; } } else if (b.dataset.off) { b.disabled = false; delete b.dataset.off; } });
      const row = (name, w, cls) => el("div", "r-wins " + cls, null, el("span", "", name), el("div", "bar", null, Object.assign(el("i"), { style: `width:${w}%` })), el("b", "", w));
      const sig = [t, t0, n, testing > 0 && tests.busy].join("|");
      if (f.sig !== sig) { f.sig = sig;
        f.bench.replaceChildren(...(tests.busy ? [el("p", "small", "Running 100 quick fights...")] : t == null ? [] : [el("p", "small", "Wins in 100 quick fights"), ...(n && !free && t0 != null ? [row("Before", t0, "was"), row("With your change", t, "now")] : [row("Your robot", t, "now")])]));
      }
      f.msg.className = "r-msg" + (no ? " bad" : locked ? " good" : "");
      f.msg.textContent = S.paused ? "" : no || (locked ? (free ? "Locked in! " : n ? `Locked in: ${RB.changeText(base, draft, opt().cap)}. ` : "Locked in: you kept your robot. ") + "Waiting for the class." : n ? (free ? "Ready? Lock it in." : `Your change: ${RB.changeText(base, draft, opt().cap)}.`) : free ? "Happy with your robot? Lock it in." : "No change yet. You can also keep your robot.");
      f.test.hidden = locked; f.test.disabled = !!no || !!tests.busy || S.paused || t != null; f.test.textContent = t != null ? "Tested ✓" : "Test it";
      f.lock.disabled = (!locked && !!no) || S.paused; f.lock.textContent = locked ? "Change my mind" : n || free ? "Lock it in" : "Keep my robot"; f.lock.classList.toggle("ghost", locked);
    }
    function lock() {
      E.Sound.play("click");
      if (locked) { locked = false; sent = ""; send({ open: true }); fixFoot(); return; } // the class waits for me again
      const b = copy(draft); sent = ""; locked = true;
      send({ fix: b }, (r) => { if (r.ok) { buzz(40); if (M.locked) { draft = copy(M.locked.setup); sent = JSON.stringify(M.locked.setup); } } else { locked = false; fixFoot(); if (r.error) { fixEls.msg.className = "r-msg bad"; fixEls.msg.textContent = r.error; } } });
      fixFoot();
    }
    let upFor = "";
    function timeUp() { // the clock ran out: what's on the screen counts, if it's allowed
      if (upFor === beatKey + S.endAt) return; upFor = beatKey + S.endAt; // the teacher can add time, so once per clock
      if (locked) return;
      const no = problem(base, draft, free, opt()); locked = true;
      o.socket.emit("player:round", { fix: no ? (M.locked ? M.locked.setup : null) : copy(draft) }, () => {});
      fixFoot();
    }
    // the bench: 100 quick fights against the rival as it looks now, for the robot before and after the change, on the same dice
    function runBench() {
      const a = copy(draft), rival = M.rival.setup, want = [a, ...(free ? [] : [base])].filter((b) => !tests.has(JSON.stringify(b))), run = ++testing, op = opt(), list = tests;
      if (!want.length || !rival) return;
      E.Sound.play("click"); list.busy = true; fixFoot();
      let i = 0, w = 0, n = 0;
      (function step() { // 20 at a time, so the page keeps moving on a slow Chromebook
        if (run !== testing || list !== tests) return;
        w += RB.wins(want[i], rival, op, seed + n, 20); n += 20;
        if (n >= 100) { list.set(JSON.stringify(want[i]), w); i++; w = n = 0; }
        if (i < want.length) win.setTimeout(step, 0); else { list.busy = false; E.Sound.play("beep"); if (S && S.beat === "fix") fixFoot(); }
      })();
    }

    // ---- Call: three choices ----
    function drawCall(enter) {
      if (enter) {
        main.append(el("h2", "", "What will happen?"), el("div", "r-opts"), el("p", "r-msg"), el("p", "small", RB.CALL_TIP));
        const meters = (i) => { const m = el("span", "r-meters" + (M.side ? " b" : ""), null, el("i"), el("i")); m.setAttribute("aria-hidden", "true"); m.children[0].style.width = [88, 46, 8][i] + "%"; m.children[1].style.width = [8, 40, 88][i] + "%"; return m; }; // health left: mine, then theirs
        RB.CALLS.forEach((t, i) => main.children[1].append(btn("r-opt", null, i === 1 ? RB.CALL_TIP : "Tap your call. A right call earns 3 points, even if you lose.", () => { if (!S.paused) { E.Sound.play("click"); buzz(40); send({ call: i }, (r) => { if (!r.ok && r.error) main.children[2].textContent = r.error; }); } })));
        [...main.children[1].children].forEach((b, i) => b.append(el("b", "", RB.CALLS[i]), meters(i)));
        main.children[2].setAttribute("role", "status");
      }
      const before = seen && seen.k === S.id + S.i && M.rival.id !== "house" && !M.first && seen.setup && M.rival.setup ? RB.changeText(seen.setup, M.rival.setup, opt().cap) : null;
      drawVs(M.setup, arenaSay() + (before ? (before === "nothing" ? "They kept their robot." : `They changed: ${before}.`) : ""));
      [...main.children[1].children].forEach((b, i) => { b.setAttribute("aria-pressed", M.call === i); b.disabled = S.paused; });
      main.children[2].textContent = M.call == null ? "Tap your call." : `Your call: ${RB.CALLS[M.call].toLowerCase().replace(/^i /, "I ")}. You can switch until time runs out.`;
    }

    // ---- Run: my own fight ----
    const pair = () => (M.side ? [M.rival.setup, M.setup] : [M.setup, M.rival.setup]);
    function drawRun(enter) {
      if (!enter) return;
      const [a, b] = pair(), nw = RB.isNew(a), so = nw ? { set: "new", cap: opt().cap, arena: S.field || "normal", cadet: cadet() } : undefined, sim = RB.fight(a, b, M.seed, opt());
      over = { done: false, sim }; rmsg.textContent = S.again ? "Watch it again. What decided it?" : M.call == null ? "Your fight. What decides it?" : `Your call: ${RB.CALLS[M.call].toLowerCase().replace(/^i /, "I ")}.`; rmsg.className = "r-msg"; rlog.textContent = "";
      [a, b].forEach((x, k) => { hpN[k].textContent = x.name; hpN[k].classList.toggle("me", k === M.side); });
      stage.speed = 1; stage.setBots(a, b, `ROUND ${S.i + 1}`, so); stage.play(sim.events, so);
    }
    function sayFight() {
      const won = over.sim.winner === M.side, c = RB.outcome(over.sim, M.side);
      rmsg.className = "r-msg " + (won ? "good" : "");
      rmsg.textContent = (won ? "You won! " : "You lost this one. ") + (M.call == null ? "" : M.call === c ? "And you called it! " : `The right call: ${RB.CALLS[c].toLowerCase().replace(/^i /, "I ")}. `) + "Watch the board.";
    }

    // ---- Why: a question first, then the answer, then "did my change help?" ----
    function drawWhy(enter) {
      const R = M.result, W = M.why, winner = pair()[W.winner].name;
      if (enter) {
        drawVs(M.setup, "");
        const opts = el("div", "r-opts" + (W.options.length === 4 ? " two" : ""));
        W.options.forEach((t, i) => { const b = btn("r-opt", null, "Tap the reason you think is right. A right reason earns 3 points.", () => { if (M.why.k == null) { E.Sound.play("click"); send({ why: i }, () => { if (M.why && M.why.k != null) E.Sound.play(M.why.yes ? "win" : "miss"); }); } }); b.append(Object.assign(el("span", "r-pic", EDGE_PIC[i]), { ariaHidden: "true" }), el("b", "", t), el("span", "", EDGE_SAY[i])); opts.append(b); });
        main.append(el("h2", "", (R.won ? "You won. " : "You lost. ") + `What gave ${winner} its biggest edge?`), opts, el("div", "r-after"));
      }
      const done = W.k != null;
      [...main.children[1].children].forEach((b, i) => { b.disabled = done; b.setAttribute("aria-pressed", W.k === i); b.classList.toggle("right", done && W.right.includes(i)); b.classList.toggle("wrong", done && W.k === i && !W.yes); });
      const box = main.children[2]; if (!done || box.children.length) return;
      const ch = changeText(R), names = pair().map((b) => b.name), tb = el("table", "r-table"), say = el("p", "r-msg " + (W.yes ? "good" : ""), whyText(W)); say.setAttribute("role", "status");
      tb.append(el("tr", "", null, el("th"), ...names.map((n, k) => el("th", k === W.winner ? "w" : "", n))), ...edgeRows(W.stats).map(([n, v], i) => el("tr", W.right.includes(i) ? "hit" : "", null, el("th", "", n), ...v.map((x) => el("td", "", x)))));
      const bars = R.changed && R.after != null ? el("div", "r-bench", null, ...[["Before", R.before, "was"], ["With your change", R.after, "now"]].map(([n, v, c]) => el("div", "r-wins " + c, null, el("span", "", n), el("div", "bar", null, Object.assign(el("i"), { style: `width:${v}%` })), el("b", "", v)))) : null;
      const total = POINTS.reduce((s, [k]) => s + (R.got[k] || 0), 0);
      box.append(say, tb, el("div", "r-change" + (ch.good ? " good" : ""), null, el("b", "", ch.text), bars, bars && el("p", "small", "Wins in 100 quick fights against this rival's real robot.")),
        el("ul", "r-got", null, ...POINTS.map(([k, n]) => el("li", R.got[k] ? "yes" : "", `${n} ${R.got[k] ? "+" + R.got[k] : "–"}`)), el("li", "sum", `${total} of 10`)));
      win.setTimeout(() => say.scrollIntoView({ behavior: E.RM ? "auto" : "smooth", block: "nearest" }), 60);
    }

    // ---- the end: my own rounds, never a place outside the top five ----
    function drawDone(enter) {
      if (!enter) return;
      const best = M.log.filter((l) => l.changed && l.before != null).sort((a, b) => b.after - b.before - (a.after - a.before))[0];
      const line = (l) => el("li", l.won ? "won" : "", null, el("b", "", `Round ${l.i + 1}`), el("span", "", l.won ? "Won" : "Lost"), el("span", "", l.changed && l.before != null ? `Change: ${l.before} → ${l.after} wins in 100` : l.after != null ? "Kept your robot" : "Starting robot"));
      main.append(el("h2", "", "That's all the rounds!"), el("p", "r-big", `${M.pts} points`), ...(M.awards || []).map((a) => el("div", "r-award", null, el("b", "", a.title), el("span", "", a.detail))),
        ...(M.place && M.pts > 0 ? [el("p", "r-msg good", `You're in the top five: number ${M.place}.`)] : []),
        ...(best && best.after - best.before >= HELPED ? [el("p", "r-say", `Your best change, in round ${best.i + 1}, took your robot from ${best.before} to ${best.after} wins in 100.`)] : []),
        el("ol", "r-log", null, ...M.log.map(line)), el("p", "r-say", "Your robot is saved the way it is now. Watch the board."));
    }

    return { state, me: got, render, plays, ann, get now() { return { S, M, draft, locked }; } };
  }
  return { ...pure, mount };
});
