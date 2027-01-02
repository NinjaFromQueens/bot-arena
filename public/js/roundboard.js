/* The teacher's board for Rounds (BAT-4): the class's beat on the whole screen, with one small bar of controls under it.
 * host.js mounts it in #v-rounds and shows it while room.phase is "rounds". The server decides everything (lib/rounds.js);
 * this draws round:state (the beat, the clock, who's in) and round:board (the pairs, the fight on the board, how the class
 * is doing) and sends host:round. Robots carry the names here; a student's name only comes up in the top five and the awards.
 * The words at the top are plain functions, tested in test/roundboard.test.js. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./roundbot.js"), require("./roundplay.js"), require("./engine.js"), require("./arena2.js"), null);
  else root.RoundBoard = factory(root.RoundBot, root.RoundPlay, root.Engine, root.Arena2, root);
})(typeof self !== "undefined" ? self : this, function (RB, RP, Engine, Arena2, win) {
  "use strict";
  const SIZES = [3, 4, 5, 6], TALK = 30; // seconds of talking a round, for the lobby's "about 11 min"
  const minutes = (n, fix) => Math.round((n * (fix + 15 + 55 + TALK)) / 60);
  const cols = (n) => (n <= 3 ? Math.max(1, n) : n === 4 ? 2 : n <= 6 ? 3 : n <= 16 ? 4 : 5);
  const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // the robots with a part, in words that read right for every part of both rule sets
  function withPart(slot, part, nw) {
    const an = (w) => (/^[AEIOU]/.test(w) ? "an " : "a ") + w;
    if (slot === "body") return ["Wheels", "Treads", "Legs"].includes(part) ? `Robots on ${part}` : `${part} robots`;
    if (slot === "sensor") return `Robots with ${an(part)}${part === "Camera" || part === "Lidar" ? "" : " sensor"}`;
    if (slot === "brain") return part === "Custom" ? "Robots with their own rules" : `Robots with the ${part} ${nw ? "plan" : "brain"}`;
    if (slot === "armor") return part === "No armor" ? "Robots with no armor" : `Robots with ${part} armor`;
    if (slot === "battery") return `Robots with a ${part} battery`;
    return `Robots with ${an(part)}`;
  }
  const arenaText = (ar) => (ar.d.startsWith(ar.n) ? ar.d : `${ar.n}: ${ar.d}`); // "Black rubber soaks up…" already says its name
  const BLINDS = { dark: "Camera", foam: "Ultrasonic", black: "Infrared" }; // Arena2's arenas, each against one sensor
  // One question to ask the class, with an answer to talk about: a part that stood out in the class's own fights, otherwise
  // what the robot that lost on the board could change. b is round:board; o: { cap, maxw, field }.
  function ask(b, o) {
    if (b.fact) {
      const f = b.fact, nw = !!(b.fight && RB.isNew(b.fight.a)), P = (nw ? Arena2 : Engine).PARTS, ar = nw && o.field && Arena2.ARENAS.find((x) => x.id === o.field), blind = f.slot === "sensor" && BLINDS[o.field] === f.part && f.won * 2 < f.of;
      return { q: `${withPart(f.slot, f.part, nw)} won ${f.won} of ${f.of} fights. Why?`, a: (blind ? arenaText(ar) : `One clue: ${P[f.slot].find((p) => p.n === f.part).tip}`) + (f.of < 10 ? ` It could also be luck: ${f.of} fights is a small test.` : "") };
    }
    if (!b.fight || b.fight.seed == null) return null;
    const { a, b: z, seed } = b.fight, sim = RB.fight(a, z, seed, o), why = RB.isNew(a) ? Arena2.explain(a, z, sim, { cap: o.cap, arena: o.field || "normal", maxw: o.maxw }) : Engine.explainBattle(a, z, sim, o.maxw), L = 1 - why.winner;
    return { q: `${[a, z][why.winner].name} beat ${[a, z][L].name}. What could ${[a, z][L].name} change?`, a: why.sides[L].tip };
  }
  // what the big button does next. step: how far the teacher is in Why (0 the class answers, 1 the results, 2 the answer)
  function nextText(s, step, q) {
    if (s.paused) return "Go on";
    if (s.beat === "fix") return "On to the call";
    if (s.beat === "call") return "Start the fights";
    if (s.beat === "run") return "On to why";
    if (s.beat === "why") return step === 0 ? "Show the results" : step === 1 && q ? "Show an answer" : s.i + 1 < s.n ? "Next round" : "Finish";
    return "Back to the lobby";
  }
  // the three numbers after a round (a round with no changes in it has no number for them)
  function scores(b) {
    const out = [];
    if (b.calls && b.calls.of) out.push(["Right calls", b.calls.right, b.calls.of]);
    if (b.reasons && b.reasons.of) out.push(["Right reasons", b.reasons.right, b.reasons.of]);
    if (b.changes && b.changes.of) out.push(["Changes that helped", b.changes.helped, b.changes.of]);
    return out;
  }
  const pure = { SIZES, BLINDS, minutes, cols, withPart, arenaText, ask, nextText, scores };
  if (!win) return pure;

  // ---------------- the screen ----------------
  // o: { root, socket, music, tools (the header's buttons, which move into the bar), byId(id) -> a player, settings() -> the
  //      room's, where() -> { url, code } }
  function mount(o) {
    const E = Engine, doc = win.document;
    let S = null, B = null, off = 0, key = "", step = 0, fight = null, last = -1, q = null, sure = 0;
    const el = (tag, cls, text, ...kids) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; n.append(...kids.filter(Boolean)); return n; };
    const btn = (cls, text, tip, fn) => { const b = el("button", cls, text); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = fn; return b; };
    const opt = () => { const s = o.settings(); return { cap: s.ruleCap, maxw: s.maxw, field: S && S.field }; };
    const now = () => Date.now() + off;

    // ---- the frame ----
    const lamps = el("ol", "r-lamps"); RP.BEATS.forEach(([id, n]) => { const li = el("li", "", n); li.dataset.b = id; lamps.append(li); });
    const roundNo = el("span", "rb-no"), clock = el("span", "rb-clock"), bar = el("i"), timebar = el("div", "r-bar", null, bar);
    const head = el("h2", "rb-head"), sub = el("p", "rb-sub"), count = el("div", "rb-count"), countN = el("b"), countT = el("span"), countBar = el("i");
    head.setAttribute("role", "status"); count.append(el("div", "", null, countN, " ", countT), el("div", "r-bar", null, countBar));
    const say = el("div", "rb-say", null, el("div", "", null, head, sub), count), main = el("div", "rb-main");
    // the fight on the board (one player for the whole game: it belongs to its canvas)
    const canvas = el("canvas"); canvas.id = "rb-arena"; canvas.setAttribute("aria-label", "The fight on the board");
    const side = (c) => { const n = el("b"), v = el("span", "", "100"), i = el("i"); return { n, v, i, box: el("div", "rb-hp " + c, null, el("div", "", null, c === "a" ? n : v, " ", c === "a" ? v : n), el("div", "bar", null, i)) }; };
    const hp = [side("a"), side("b")], ring = el("div", "rb-ring", null, canvas, el("div", "rb-hps", null, hp[0].box, hp[1].box));
    const stage = new win.BattleStage(canvas, {
      onHP(h) { h.forEach((v, k) => { hp[k].i.style.width = v + "%"; hp[k].v.textContent = Math.round(v); }); },
      onLog(e) { o.music.play(e.kind === "win" || e.kind === "end" ? null : "fight"); },
      onDone() { if (fight) fight.done = true; },
    });
    // ---- the teacher's bar ----
    const send = (d) => o.socket.emit("host:round", d, (r) => { msg.textContent = r && r.error ? r.error : ""; });
    const nextB = btn("btn big", "", "On to the next part, now. Without this, Fix, Call it and Run move on by themselves when time's up or everyone's in. Why always waits for you.\nShortcut: Space or → (works with a presentation clicker).", () => next());
    const pauseB = btn("btn ghost", "Pause", "Stop the clock for everyone. Students' screens say: Paused. Eyes on your teacher.\nShortcut: P", () => send({ do: "pause" }));
    const moreB = btn("btn ghost", "+30 s", "Give this part 30 more seconds.", () => send({ do: "more" }));
    const backB = btn("btn ghost", "Watch again", "Play this round's fights again, here and on every device. Nobody's points change.\nShortcut: ←", () => back());
    const endB = btn("btn ghost", "End now", "The bell is about to ring? Go straight to the awards. A round still going doesn't count. Click twice.", () => {
      if (Date.now() < sure) { sure = 0; send({ do: "end" }); } else { sure = Date.now() + 3000; win.setTimeout(bars, 3050); } bars();
    });
    const msg = el("span", "rb-msg"), join = el("span", "rb-join"), tools = el("span", "rb-tools"); msg.setAttribute("role", "status");
    join.tabIndex = 0; join.setAttribute("data-tip", "A student who comes in late joins with this code and plays from the next round.");
    o.root.append(el("div", "rb-top", null, lamps, roundNo, clock), timebar, say, main, ring, el("div", "rb-bar", null, nextB, pauseB, moreB, backB, endB, msg, el("span", "spacer"), join, tools));

    // ---- messages ----
    function state(s) {
      const had = S, same = s && had && s.id === had.id && s.i === had.i && s.beat === had.beat && s.again === had.again;
      S = s ? { ...s, who: s.who || (same ? had.who : []) } : null;
      if (!S) { B = null; key = ""; fight = null; stage.setBots(null, null); return; }
      off = S.now - Date.now(); render();
    }
    function board(b) { if (!b || !b.state) return; B = b; state(b.state); }
    o.socket.on("round:state", state); // null: the rounds closed
    o.socket.on("round:board", board);
    const fresh = () => !!B && B.state.id === S.id && B.state.i === S.i && B.state.beat === S.beat && B.state.again === S.again;

    // ---- the teacher moves on ----
    function next() {
      if (!S) return;
      if (S.paused) return send({ do: "resume" });
      if (S.beat === "done") return send({ do: "close" });
      if (S.beat === "why" && step < (q ? 2 : 1)) { step++; E.Sound.play("beep"); render(true); return; }
      send({ do: "next", from: S.i + ":" + S.beat });
    }
    function back() { if (S && S.beat === "why") { if (step) { step--; render(true); } else send({ do: "back" }); } }
    function press(e) { // a clicker's forward and back keys always work; Space leaves a focused button to the button
      if (!S || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest("input, select, textarea, dialog") || (e.key === " " && e.target.closest("button, a"))) return;
      const k = e.key;
      if ([" ", "ArrowRight", "PageDown"].includes(k)) { if (S.beat !== "done") next(); } // the clicker stops at the awards
      else if (k === "ArrowLeft" || k === "PageUp") back();
      else if (k === "p" || k === "P") { if (S.beat !== "done") send({ do: S.paused ? "resume" : "pause" }); }
      else return;
      e.preventDefault();
    }
    doc.addEventListener("keydown", press);

    // ---- drawing ----
    function bars() {
      if (!S) return;
      const done = S.beat === "done";
      nextB.textContent = nextText(S, step, q); pauseB.hidden = done || S.paused; moreB.hidden = done || !(S.endAt || S.left); backB.hidden = S.beat !== "why"; backB.textContent = step ? "Back" : "Watch again"; endB.hidden = done;
      endB.textContent = Date.now() < sure ? "Sure? End now" : "End now"; endB.classList.toggle("sure", Date.now() < sure);
      const w = o.where(); join.replaceChildren("Late? ", el("b", "", w.url), " code ", el("b", "code", w.code)); join.hidden = done;
    }
    function tick() {
      if (!S || o.root.hidden) return;
      const t = now(), s = RP.left(S, t), all = S.endAt ? S.endAt - S.startAt : 0;
      clock.textContent = s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      const short = s != null && s <= 10 && !S.paused && (S.beat === "fix" || S.beat === "call"); clock.classList.toggle("hurry", short);
      if (short && s !== last && s <= 3 && s > 0) E.Sound.play("beep"); last = s;
      timebar.style.visibility = s == null ? "hidden" : ""; if (all) bar.style.width = Math.max(0, Math.min(100, (100 * (S.endAt - t)) / all)) + "%";
      if (fight && !fight.done && S.beat === "run" && S.endAt && !S.paused) { const x = RP.pace(S.endAt - t); if (x) stage.speed = x; else stage.skip(); }
    }
    win.setInterval(tick, 200);

    function render(again) {
      if (!S || o.root.hidden) return;
      if (tools.firstChild !== o.tools) tools.append(o.tools);
      const ok = fresh(), k = [S.id, S.i, S.beat, S.again, ok].join(":"), enter = k !== key;
      if (enter) { // a new beat, or its board just came in (watching the fights again leaves Why where it was)
        key = k; sure = 0; if (S.beat !== "why" && !S.again) step = 0;
        if (S.beat !== "run") { fight = null; stage.setBots(null, null); }
        q = S.beat !== "why" ? null : ok ? ask(B, opt()) : q; main.replaceChildren();
        if (ok) { if (S.beat === "run") E.Sound.play("go"); else if (S.beat !== "done") E.Sound.play("beep"); o.music.play({ fix: "garage", call: "hype", done: "champion" }[S.beat] || null); } // Why is talking time, so it's quiet
      }
      o.root.dataset.beat = S.beat; o.root.dataset.step = step; o.root.classList.toggle("paused", S.paused);
      [...lamps.children].forEach((li) => { const on = li.dataset.b === S.beat; li.classList.toggle("on", on); if (on) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      roundNo.textContent = S.beat === "done" ? "" : `Round ${S.i + 1} of ${S.n}`;
      const counting = ["fix", "call"].includes(S.beat) || (S.beat === "why" && !step);
      count.hidden = !counting; countN.textContent = `${S.in} of ${S.of}`; countT.textContent = { fix: "ready", call: "called it", why: "answered" }[S.beat]; countBar.style.width = (S.of ? (100 * S.in) / S.of : 0) + "%";
      const ar = Arena2 && S.field && Arena2.ARENAS.find((x) => x.id === S.field), arena = ar && ar.id !== "normal" ? arenaText(ar) : "";
      const words = {
        fix: [S.i ? "You get one change." : "Set up your robot.", arena || (S.i ? "Your next rival is on your screen." : "Everyone fights every round.")],
        call: ["What will happen?", "I win clearly, it's close, or I lose clearly?"],
        run: ["", ""], done: ["That's all the rounds!", ""],
        why: step ? ["How did we do?", ""] : ["What decided your fight?", "Tap your reason."],
      }[S.beat];
      head.textContent = S.paused ? "Paused. Eyes on your teacher." : words[0]; sub.textContent = S.paused ? "" : words[1]; sub.hidden = !sub.textContent; say.hidden = S.beat === "run" && !S.paused;
      ring.hidden = S.beat !== "run"; main.hidden = S.beat === "run";
      bars(); tick();
      if (!ok) return;
      ({ fix: drawPairs, call: drawCall, run: drawRun, why: step ? drawResults : drawPairs, done: drawDone })[S.beat](enter || again);
    }

    // every pair, lit up as their students lock in; in Why the winners land one after another
    const half = (bot, dir, px = 1) => { const c = el("canvas"); c.width = 260 * px; c.height = 200 * px; c.setAttribute("aria-hidden", "true"); E.portrait(c, bot, "rgba(0,0,0,0)", dir, 1.12); return el("div", "rb-half", null, c, el("b", bot.name.length > 7 ? "long" : "", bot.name), el("span", "rb-tag")); };
    function drawPairs(enter) {
      let box = main.querySelector(".rb-pairs");
      if (enter || !box) {
        box = el("div", "rb-pairs"); box.style.setProperty("--cols", cols(B.pairs.length)); const few = B.pairs.length <= 6; box.classList.toggle("few", few);
        B.pairs.forEach((p, i) => { const t = el("div", "rb-pair", null, half(p.aBot, 1, few ? 3 : 1), el("span", "r-v", "VS"), half(p.bBot, -1, few ? 3 : 1)); t.style.setProperty("--d", i * 0.12 + 0.3 + "s"); box.append(t); });
        main.replaceChildren(box);
      }
      const ins = new Set(S.who);
      B.pairs.forEach((p, i) => [p.a, p.b].forEach((id, k) => {
        const h = box.children[i].children[k * 2], tag = h.lastChild, why = S.beat === "why", won = why && p.won === k;
        h.classList.toggle("in", !why && (ins.has(id) || id === "house")); h.classList.toggle("won", won); h.classList.toggle("lost", why && !won);
        tag.textContent = why ? (won ? "WON" : "") : id === "house" ? "ready-made" : ins.has(id) ? "✓" : "";
      }));
    }
    function drawCall(enter) { // the fight the board will show: both robots big, with their parts
      if (!enter) return;
      const f = B.fight; if (!f) return;
      const big = (bot, c, dir) => { const P = RB.partsOf(bot), h = half(bot, dir, 3); h.classList.add("big", c); h.lastChild.remove(); h.append(el("div", "rb-parts", null, ...RB.slotsOf(bot).map((s) => el("span", "", P[s][bot[s]].n)))); return h; };
      main.replaceChildren(el("div", "rb-feature", null, el("p", "rb-kick", "On the board this round"), big(f.a, "a", 1), el("span", "r-v", "VS"), big(f.b, "b", -1)));
    }
    function drawRun(enter) {
      if (!enter || !B.fight || B.fight.seed == null) return;
      const { a, b, seed } = B.fight, set = o.settings(), so = RB.isNew(a) ? { set: "new", cap: set.ruleCap, arena: S.field || "normal", cadet: set.tier === "cadet" } : undefined, sim = RB.fight(a, b, seed, opt());
      fight = { done: false }; hp[0].n.textContent = a.name; hp[1].n.textContent = b.name;
      stage.speed = 1; stage.setBots(a, b, `ROUND ${S.i + 1}`, so); stage.play(sim.events, so);
    }
    const person = (id) => { const p = o.byId(id); return p ? p.builder : "?"; };
    function drawResults() {
      const nums = scores(B), top = B.top && B.top.length ? el("div", "rb-top5", null, el("h3", "", "Top five"), el("ol", "", null, ...B.top.map((t) => el("li", "", null, el("b", "", person(t.id)), el("span", "", some(t.pts, "point", "points")))))) : null;
      main.replaceChildren(el("div", "rb-results" + (top ? "" : " wide"), null,
        el("div", "rb-nums", null, ...nums.map(([n, x, y]) => el("div", "rb-num", null, el("b", "", `${x} of ${y}`), el("span", "", n))), nums.length ? null : el("p", "rb-sub", "Nobody has answered yet.")), top,
        q && el("div", "rb-ask", null, el("span", "rb-kick", "Ask the class"), el("p", "rb-q", q.q), step > 1 ? el("p", "rb-a", q.a) : null)));
    }
    function drawDone(enter) {
      if (!enter) return;
      const list = B.awards || [], rows = (B.rounds || []).filter((r) => r.called), pct = (r) => Math.round((100 * r.right) / r.called);
      const aw = el("div", "rb-awards", null, ...list.map((a) => { const p = o.byId(a.playerId), c = el("canvas"); c.width = 220; c.height = 170; c.setAttribute("aria-hidden", "true"); if (p) E.portrait(c, p.bot, "rgba(0,0,0,0)", 1, 1.12); return el("div", "rb-award", null, c, el("div", "", null, el("span", "rb-kick", a.title), el("b", "", B.top && p ? p.builder : p ? p.bot.name : "?"), el("span", "", a.detail))); }));
      const bars = rows.length ? el("div", "rb-trend", null, el("h3", "", "Right calls, round by round"), el("div", "rb-cols", null, ...rows.map((r) => { const i = el("i"); i.style.height = Math.max(3, pct(r)) + "%"; return el("div", "", null, el("b", "", `${r.right} of ${r.called}`), el("div", "rb-col", null, i), el("span", "", `Round ${r.i + 1}`)); }))) : null;
      main.replaceChildren(el("div", "rb-done" + (bars ? "" : " wide"), null, list.length ? aw : el("p", "rb-sub", "The bell rang before the first round was over. Play again any time."), bars));
      E.Sound.play("fanfare");
    }
    return { state, board, render, get now() { return { S, B, step, q, fight }; } };
  }
  return { ...pure, mount };
});
