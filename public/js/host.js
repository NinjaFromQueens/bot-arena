/* Teacher's board: create a game, show join code + QR, run the bracket, predictions and battles. */
(function () {
  const E = window.Engine, M = window.Music;
  const $ = (id) => document.getElementById(id);
  const socket = io(); window.baSocket = socket;
  let state = null, code = null, playing = null, autoTimer = null, upnext = null;
  let series = null; // the match on the board: { m, g (game index), score, last (winner of the game just played) }
  let replay = null; // a finished match being watched again: { a, b, seeds, g, round, why }
  const seen = new Set();
  let status = {}; // playerId -> { page, n } from the server: which page each student is on

  // Bot Arena's New rules (BAT-3): a New room's fights come from Arena2 with the room's rule limit, as the server's do
  const A2 = window.Arena2;
  const isNew = () => !!(A2 && state && state.settings && state.settings.arena === "new");
  // field: the match's arena, picked by the server (the room's arena of the day, or a surprise for this match)
  const stageOpts = (field) => (isNew() ? { set: "new", cap: state.settings.ruleCap, cadet: state.settings.tier === "cadet", arena: field || "normal" } : undefined); // the class's Cadet level reads the callouts in picture words
  function runFight(a, b, seed, field) { // the seeded fight, why it went that way, and how the stage should play it
    const maxw = state && state.settings && state.settings.maxw;
    if (!isNew()) { const sim = E.simulate(a, b, seed); return { sim, why: E.explainBattle(a, b, sim, maxw) }; }
    const opts = stageOpts(field), sim = A2.simulate(a, b, seed, { cap: opts.cap, arena: opts.arena });
    return { sim, why: A2.explain(a, b, sim, { cap: opts.cap, arena: opts.arena, maxw }), opts };
  }

  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { sessionStorage.removeItem(k); } catch {} },
  };
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  // prediction time is set in the lobby or during the tournament; both selects stay in sync
  ["ptime", "ptime2"].forEach((id, _, ids) => {
    $(id).value = String(ls.get("ba-ptime", 12));
    $(id).onchange = () => { ls.set("ba-ptime", +$(id).value); ids.forEach((o) => ($(o).value = $(id).value)); };
  });
  E.WEIGHT_CLASSES.forEach((w) => { const o = document.createElement("option"); o.value = w.kg; o.textContent = `${w.n} (${w.kg} kg)`; $("wclass").appendChild(o); });
  $("wclass").onchange = () => socket.emit("host:settings", { maxw: +$("wclass").value }, (r) => { if (r && !r.ok && r.error) $("hostmsg").textContent = r.error; });
  $("bo3").onchange = () => socket.emit("host:settings", { bo3: +$("bo3").value });
  // Bot Arena's New rules (BAT-3): the rule set, the rule limit and the arena of the day, all picked in the lobby
  if (A2) [...A2.ARENAS.map((x) => [x.id, x.n]), ["surprise", "Surprise (one per match)"]].forEach(([v, n]) => { const o = document.createElement("option"); o.value = v; o.textContent = n; $("field").appendChild(o); });
  const setRule = (o) => socket.emit("host:settings", o, (r) => { if (r && !r.ok && r.error) $("hostmsg").textContent = r.error; });
  $("arules").onchange = () => setRule({ arena: $("arules").value });
  $("rcap").onchange = () => setRule({ ruleCap: +$("rcap").value });
  $("field").onchange = () => setRule({ field: $("field").value });
  $("tier").onchange = () => socket.emit("host:settings", { tier: $("tier").value });
  // the teacher's mute for students' devices (any time); the server passes it on to every page they have open
  $("classmute").onclick = () => socket.emit("host:settings", { quiet: $("classmute").getAttribute("aria-pressed") !== "true" });
  const muteLabel = (s) => { const q = !!(s && s.settings && s.settings.quiet), b = $("classmute"); b.setAttribute("aria-pressed", String(q)); b.textContent = q ? "Students: muted" : "Students: sound on"; $("classnote").hidden = !q; };
  $("readalong").onchange = () => socket.emit("host:settings", { read: $("readalong").value === "1" });
  // Class settings (reading, students' sound, chat) live in one dialog, reachable from the header in every phase
  $("classbtn").onclick = () => $("classset").showModal();
  $("classclose").onclick = () => $("classset").close();
  $("classset").addEventListener("click", (e) => { if (e.target === $("classset")) $("classset").close(); }); // a click on the dimmed backdrop

  // ---------- the lobby: today's activities ----------
  // painted pictures on the activity cards, never downloaded with Simple graphics on
  if (!E.simpleGfx()) document.querySelectorAll("[data-art]").forEach((el) => {
    const pic = el.classList.contains("pic") ? el : el.querySelector(".pic");
    pic.style.backgroundImage = `url("/img/host/${el.dataset.art}.webp")`; pic.classList.add("art");
  });
  // picking the tournament opens its settings and Start in place of the cards; the tab remembers it across a reload
  const pickTour = (on) => {
    $("picks").hidden = on; $("tourset").hidden = !on; ss.set("ba-host-pick", on ? "tour" : null);
    if (state && state.phase === "lobby") renderLobby();
  };
  // focus follows only for the keyboard (a click has e.detail > 0), so a mouse click doesn't pop a tooltip on the projector
  $("picktour").onclick = (e) => { pickTour(true); if (!e.detail) $("pickback").focus({ preventScroll: true }); };
  $("pickback").onclick = (e) => { pickTour(false); if (!e.detail) $("picktour").focus({ preventScroll: true }); };
  if (ss.get("ba-host-pick") === "tour") pickTour(true);
  // the two ways to play (BAT-4): a bracket, or rounds where everyone fights. This computer keeps the last settings
  const way = { way: "bracket", n: 4, fix: 60, names: "top5", manual: false, ...ls.get("ba-rounds", {}) }, wayIn = [...document.querySelectorAll("input[name=way]")];
  function showWay() {
    const rounds = way.way === "rounds", mins = (n) => window.RoundBoard.minutes(n, way.fix);
    wayIn.forEach((r) => (r.checked = r.value === way.way));
    document.querySelectorAll("[data-way]").forEach((el) => (el.hidden = el.dataset.way !== way.way));
    $("rn").replaceChildren(...window.RoundBoard.SIZES.map((n) => new Option(`${n} (about ${mins(n)} min)`, n))); $("rn").value = String(way.n);
    $("rfix").value = String(way.fix); $("rnames").value = way.names; $("rmanual").checked = way.manual; $("rfix").disabled = way.manual;
    $("start").textContent = $("leadstart").textContent = rounds ? "Start rounds" : "Start tournament";
    const s = $("field").querySelector('[value="surprise"]'); if (s) s.textContent = `Surprise (one per ${rounds ? "round" : "match"})`;
  }
  const setWay = (o) => { Object.assign(way, o); ls.set("ba-rounds", way); showWay(); if (state && state.phase === "lobby") renderLobby(); };
  wayIn.forEach((r) => (r.onchange = () => setWay({ way: r.value })));
  $("rn").onchange = () => setWay({ n: +$("rn").value }); $("rfix").onchange = () => setWay({ fix: +$("rfix").value });
  $("rnames").onchange = () => setWay({ names: $("rnames").value }); $("rmanual").onchange = () => setWay({ manual: $("rmanual").checked });
  showWay();
  // the story card names the class's next mission: the first one this device hasn't marked done in Mission Control
  fetch("/data/episodes/index.json").then((r) => r.json())
    .then((ids) => Promise.all(ids.map((id) => fetch(`/data/episodes/${id}.json`).then((r) => r.json()))))
    .then((eps) => {
      const done = ls.get("cr-control", { done: {} }).done || {}, T = (t) => (t && typeof t === "object" ? t.recruit : t);
      for (const ep of eps) for (const m of ep.missions) if (!done[m.id]) { $("nextup").textContent = `Next up: Episode ${ep.num}, ${T(m.title)}`; $("nextup").dataset.has = "1"; if (state) renderStoryAct(); return; }
    }).catch(() => {});

  // ---------- battle stage ----------
  const stage = new BattleStage($("arena"), {
    onHP(hp, instant) {
      [["ba", "ga", 0], ["bb", "gb", 1]].forEach(([m, g, k]) => {
        if (instant) { $(g).style.transition = "none"; $(m).style.transition = "none"; }
        $(m).style.width = hp[k] + "%"; $(g).style.width = hp[k] + "%";
        if (instant) { void $(m).offsetWidth; $(g).style.transition = ""; $(m).style.transition = ""; }
      });
      $("ha").textContent = Math.round(hp[0]); $("hb").textContent = Math.round(hp[1]);
    },
    onLog(e, bot) {
      M.play(e.kind === "win" ? null : "fight"); // music cuts at the KO so the win sound lands
      const d = document.createElement("div"), labels = { sense: "SENSE", think: "THINK", act: "ACT", win: "WINNER", stall: "STUCK", floor: "FLOOR", pit: "PIT", save: "SAVED" };
      d.innerHTML = `<span class="chip c-${{ stall: "act", floor: "sense", pit: "act", save: "win" }[e.kind] || e.kind}">${labels[e.kind]}</span><span><span class="${e.me === 0 ? "a" : "b"}"></span><span></span></span>`;
      const p = d.lastElementChild.children; p[0].textContent = bot.name; p[1].textContent = e.txt;
      $("log").appendChild(d); $("log").scrollTop = $("log").scrollHeight;
    },
    onDone() {
      if (replay) { // a replay never reports to the server
        showWhy(replay.why, replay.a, replay.b); $("skip").disabled = true; replay.g++;
        if (replay.g < replay.seeds.length) { setTimeout(() => replay && replayGame(), 2500); return; }
        replay = null; $("next").disabled = false; M.play("garage"); if (state) render(); // render brings back the champion screen when the tournament is over
        return;
      }
      if (!playing) return;
      const id = playing.id;
      if (playing.why) showWhy(playing.why, playing.A, playing.B);
      playing = null;
      $("skip").disabled = true;
      if (series) {
        series.score[series.last]++; series.g++;
        if (series.g < series.m.seeds.length) { // best of 3, and nobody has 2 wins yet
          showScore(); M.play("garage");
          $("next").disabled = false; $("next").textContent = `Play game ${series.g + 1}`;
          if ($("auto").checked) autoTimer = setTimeout(nextMatch, 6000);
          return;
        }
        series = null;
      }
      socket.emit("host:matchDone", { matchId: id }, (r) => {
        if (r && r.done) return; // champion screen comes from state
        M.play("garage");
        $("next").disabled = false; $("next").textContent = "Next match";
        if ($("auto").checked) autoTimer = setTimeout(nextMatch, 7000); // time to read "why"
      });
    },
  });

  // an art pack (public/art/) swaps parts for pictures; redraw the lobby portraits once they've loaded
  E.loadArt("/art/manifest.json").then((p) => { if (!p) return; document.querySelectorAll(".pcard").forEach((el) => (el.dataset.sig = "")); if (state) render(); });

  // ---------- connection ----------
  // This tab keeps its game's key. The computer keeps the last one too (cr-board), so a tab closed by mistake doesn't lose
  // the class: opening the board again offers the game that's still running (CLASS-1).
  const keep = (g) => { ss.set("ba-host", g); ls.set("cr-board", g); };
  function create() {
    socket.emit("host:create", {}, (r) => {
      if (!r.ok) { $("hostmsg").textContent = r.error; return; }
      code = r.code; keep({ code: r.code, hostKey: r.hostKey }); setupJoin();
    });
  }
  function resume(g) {
    socket.emit("host:resume", g, (r) => {
      if (r.ok) { code = r.code; keep({ code: g.code, hostKey: g.hostKey }); setupJoin(); } else { ss.del("ba-host"); create(); }
    });
  }
  let asking = false;
  function lookBack() {
    const g = ls.get("cr-board", null);
    if (!g || !g.code || !g.hostKey) return create();
    socket.emit("host:peek", g, (r) => {
      if (code || asking) return;
      if (!r || !r.ok) { ls.del("cr-board"); return create(); }
      if (!r.players) return r.open ? create() : resume(g); // nobody in it: the same code again, unless another tab is showing it
      asking = true;
      $("gb-code").textContent = $("gb-code2").textContent = r.code; $("gb-n").textContent = r.players === 1 ? "1 student is" : `${r.players} students are`;
      $("goback").showModal();
      const pick = (fn) => { if (!asking) return; asking = false; $("goback").close(); fn(); };
      $("gb-yes").onclick = $("goback").onclose = () => pick(() => resume(g)); // Escape goes back too: a board always has a game
      $("gb-no").onclick = () => pick(create);
    });
  }
  socket.on("connect", () => {
    const saved = ss.get("ba-host");
    if (saved) resume(saved);
    else if (!code) lookBack();
  });
  socket.on("disconnect", () => { $("hostmsg").textContent = "Reconnecting to the server..."; });
  socket.on("room:state", (s) => {
    muteLabel(s);
    $("hostmsg").textContent = ""; state = s; $("rxon").checked = s.reactions;
    if (s.settings) {
      $("wclass").value = String(s.settings.maxw); $("bo3").value = String(s.settings.bo3); $("tier").value = s.settings.tier || ""; $("readalong").value = s.settings.read ? "1" : "0";
      const nw = s.settings.arena === "new";
      $("arules-w").hidden = !(A2 && (s.newArena || nw)); $("rcap-w").hidden = $("field-w").hidden = !(A2 && nw);
      $("arules").value = s.settings.arena; $("rcap").value = String(s.settings.ruleCap); $("field").value = s.settings.field || "normal";
    }
    render();
  });
  socket.on("room:status", (s) => { status = s || {}; if (state) render(); });
  socket.on("room:missions", (d) => { missions = d || null; if (state) renderMissions(); });
  socket.on("room:react", ({ e }) => {
    const layer = $("rxlayer"), emo = E.REACTIONS[e];
    if (!emo || layer.childElementCount > 24) return; // a full screen of emoji is enough
    const s = document.createElement("span"); s.className = "rx"; s.textContent = emo;
    s.style.left = 4 + Math.random() * 88 + "%"; layer.appendChild(s); setTimeout(() => s.remove(), 2600);
  });

  function setupJoin() {
    const url = location.origin;
    $("joinurl").textContent = url.replace(/^https?:\/\//, "");
    $("bigcode").textContent = $("latecode").textContent = code; $("lateurl").textContent = url.replace(/^https?:\/\//, "");
    try {
      const qr = qrcode(0, "M"); qr.addData(`${url}/play?code=${code}`); qr.make();
      $("qr").innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
    } catch { $("qr").hidden = true; }
  }

  // ---------- render ----------
  const byId = (id) => state && state.players.find((p) => p.id === id);
  const tools = $("boardtools"), head = tools.parentNode; // the header's buttons move into the rounds' own bar and back
  const roundBoard = window.RoundBoard.mount({ root: $("v-rounds"), socket, music: M, tools, byId, settings: () => state.settings, where: () => ({ url: location.host, code }) });
  function render() {
    if (!state) return;
    $("v-lobby").hidden = state.phase !== "lobby";
    const inRounds = state.phase === "rounds";
    $("v-tour").hidden = state.phase === "lobby" || inRounds; $("v-rounds").hidden = !inRounds; document.body.classList.toggle("inrounds", inRounds);
    if (!inRounds && tools.parentNode !== head) head.appendChild(tools);
    $("boardtitle").textContent = state.phase === "lobby" ? "Class game" : "Bot Arena";
    renderRace(); renderMissions(); renderStoryAct();
    renderChat();
    if (inRounds) roundBoard.render();
    else if (state.phase === "lobby") renderLobby();
    else { renderTour(); renderLeaders(); renderVotes(); renderAwards(); renderClass(); }
  }

  function renderLobby() {
    M.play("garage");
    const n = state.players.length, over = state.players.filter((p) => p.over).length, wrong = state.players.filter((p) => p.wrong).length, picked = !$("tourset").hidden;
    $("pcount").textContent = n; $("pword").textContent = n === 1 ? "student" : "students"; $("emptymsg").hidden = n > 0;
    $("start").disabled = n < 2 || over > 0 || wrong > 0;
    $("starthint").textContent = n < 2 ? `Waiting for robots: ${n} of 2 needed.`
      : over ? `${over} ${over === 1 ? "robot is" : "robots are"} over the weight limit. ${over === 1 ? "It needs" : "They need"} to swap a part first.`
      : wrong ? `${wrong} ${wrong === 1 ? "robot was" : "robots were"} built for the New rules. ${wrong === 1 ? "That student taps" : "Those students tap"} Change my robot, then Save, to send a Classic one.`
      : way.way === "rounds" ? `${n} robots ready. A student who comes in later plays from the next round.`
      : `${n} robots ready. A student who comes in later can vote and cheer, and fights in the next one.`;
    $("rivetsay").textContent = !n ? "Get everyone in with the code. Then pick what we're doing today."
      : picked ? `${n} ${n === 1 ? "recruit is" : "recruits are"} in. When everyone's robot is here, press ${$("start").textContent}.`
      : `${n} ${n === 1 ? "recruit is" : "recruits are"} in. Pick what we're doing today, or wait for the rest.`;
    const grid = $("players"), have = new Map([...grid.children].map((el) => [el.dataset.id, el]));
    state.players.forEach((p) => {
      let el = have.get(p.id);
      const sig = JSON.stringify(p.bot) + p.builder;
      if (!el) {
        el = document.createElement("div"); el.className = "pcard"; el.dataset.id = p.id;
        el.innerHTML = `<button class="kick" type="button" aria-label="Remove" data-tip="Remove this robot. Click twice to confirm.">×</button><canvas width="240" height="240"></canvas><div class="bn"></div><div class="bl"></div><span class="stag"></span><span class="otag" hidden>TOO HEAVY</span>`;
        const k = el.querySelector(".kick");
        k.onclick = () => {
          if (!k.classList.contains("confirm")) { k.classList.add("confirm"); k.textContent = "Remove?"; setTimeout(() => { k.classList.remove("confirm"); k.textContent = "×"; }, 3000); return; }
          socket.emit("host:kick", { playerId: p.id });
        };
        grid.appendChild(el);
        if (!seen.has(p.id)) { seen.add(p.id); E.Sound.play("join"); }
      }
      if (el.dataset.sig !== sig) {
        el.dataset.sig = sig;
        E.portrait(el.querySelector("canvas"), p.bot, "#26252b");
        el.querySelector(".bn").textContent = p.bot.name; el.querySelector(".bn").style.color = E.COLORS[p.bot.color];
        el.querySelector(".bl").textContent = "by " + p.builder;
      }
      el.classList.toggle("off", !p.connected);
      const ot = el.querySelector(".otag"); el.classList.toggle("heavy", !!(p.over || p.wrong)); ot.hidden = !(p.over || p.wrong);
      ot.textContent = p.over ? "TOO HEAVY" : "NEW RULES";
      ot.setAttribute("data-tip", p.over ? `Over the ${state.settings.maxw} kg limit. The student needs to swap a part before you can start.` : "Built for the New rules, and this game is Classic. The student taps Change my robot, then Save, before you can start.");
      const tag = statusTag(p), st = el.querySelector(".stag"); st.textContent = tag.text; st.className = "stag " + tag.cls; st.setAttribute("data-tip", tag.tip);
      have.delete(p.id);
    });
    have.forEach((el) => el.remove());
    const nw = state.settings.arena === "new", ar = nw && A2 && A2.ARENAS.find((x) => x.id === state.settings.field);
    $("arenanote").hidden = !nw;
    if (nw) $("arenanote").innerHTML = `<b>New rules</b> · ${ar ? `<b>${ar.n}</b>: ${ar.d}` : "<b>Surprise</b>: each match gets Lights out, Foam bumpers or Black rubber."} Students see it before they build.`;
  }

  // Class missions (R-19): totals per mission always; each student's row only behind "Show names", which starts off
  // every time the board loads because the board is usually projected. The server worked out every number.
  let missions = null, showNames = false;
  document.querySelectorAll(".misnames").forEach((cb) => (cb.onchange = () => { showNames = cb.checked; renderMissions(); }));
  function renderMissions() {
    const d = missions, have = !!(d && d.summary.length);
    ["misp", "misp2"].forEach((id) => {
      const box = $(id); box.hidden = !have; if (!have) return;
      box.querySelector(".misnames").checked = showNames;
      const ul = box.querySelector(".mislist"); ul.innerHTML = "";
      d.summary.forEach(([, title, n, right, goal, one]) => {
        const li = document.createElement("li"), b = document.createElement("b"); b.textContent = title + ": ";
        li.append(b, `${right} of ${n} predicted right on the first try · ${goal} met the goal · ${one} changed one thing at a time`); ul.appendChild(li);
      });
      const wrap = box.querySelector(".mistable"); wrap.hidden = !showNames; wrap.innerHTML = "";
      if (!showNames) return;
      const titles = Object.fromEntries(d.summary.map((s) => [s[0], s[1]])), name = (pid) => (byId(pid) || {}).builder || "?";
      const t = document.createElement("table"), head = document.createElement("tr");
      ["Student", "Mission", "First prediction", "Tries", "One at a time", "Goal"].forEach((x) => { const th = document.createElement("th"); th.textContent = x; head.appendChild(th); });
      t.appendChild(head);
      d.rows.slice().sort((a, b) => name(a[0]).localeCompare(name(b[0])) || d.summary.findIndex((s) => s[0] === a[1]) - d.summary.findIndex((s) => s[0] === b[1])).forEach(([pid, mid, first, tries, one, several, goal]) => {
        const tr = document.createElement("tr");
        [[name(pid)], [titles[mid]], [first ? "✓ right" : "✗ wrong", first ? "y" : "n"], [String(tries)], tries < 2 ? ["–"] : [one && !several ? "✓" : "✗", one && !several ? "y" : "n"], [goal ? "✓" : "✗", goal ? "y" : "n"]]
          .forEach(([x, cls]) => { const td = document.createElement("td"); td.textContent = x; if (cls) td.className = cls; tr.appendChild(td); });
        t.appendChild(tr);
      });
      wrap.appendChild(t);
    });
  }

  // a story mission still running (Mission Control keeps the class's place): the lobby's card says so
  function renderStoryAct() {
    const a = document.querySelector('.acts a[href="/control"]'); if (!a) return;
    const ad = a.querySelector(".ad"), STEP = ["briefing", "discover", "build", "mission", "reward"], NAME = ["Briefing", "Discover", "Build", "Mission", "Reward"];
    if (!a.dataset.ad) a.dataset.ad = ad.textContent;
    const k = state.now ? STEP.indexOf(state.now.step) : -1;
    ad.textContent = k >= 0 ? `In progress: step ${k + 1} of 5, ${NAME[k]}. Open it to go on or end it.` : a.dataset.ad;
    a.classList.toggle("live", k >= 0);
    $("nextup").hidden = k >= 0 || !$("nextup").dataset.has;
  }

  // the fastest Robot Racer lap on each track from this game (checked by the server)
  function renderRace() {
    const list = (state.race || []).filter((r, i, all) => all.findIndex((q) => q.track === r.track) === i), fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
    ["racep", "racep2"].forEach((id) => {
      const box = $(id); box.hidden = !list.length; if (!list.length) return;
      const ol = box.querySelector("ol"); ol.innerHTML = "";
      list.forEach((r) => { const li = document.createElement("li"); li.innerHTML = '<span class="who"></span><span class="pts"></span>'; li.firstChild.textContent = `${r.n}: ${r.builder}`; li.lastChild.textContent = fmt(r.time); ol.appendChild(li); });
    });
  }

  function renderTour() {
    const br = state.bracket; if (!br) return;
    const wrap = $("bracket"); wrap.innerHTML = "";
    let remaining = 0;
    br.rounds.forEach((round, r) => {
      const col = document.createElement("div"); col.className = "round";
      col.innerHTML = `<h3></h3>`; col.firstChild.textContent = round.name;
      round.matches.forEach((m) => {
        if (r === 0 && m.bye) return;
        if (!m.winner && m.a && m.b) remaining++;
        const box = document.createElement("div"); box.className = "bm" + (m.id === state.currentMatchId ? " cur" : "");
        if (m.winner && m.seeds && byId(m.a) && byId(m.b)) {
          box.classList.add("replayable");
          const rp = document.createElement("button"); rp.type = "button"; rp.className = "rp"; rp.textContent = "▶";
          rp.setAttribute("aria-label", "Replay this match"); rp.setAttribute("data-tip", "Watch this match again, exactly as it happened. It doesn't change the bracket. Works between matches.");
          rp.disabled = !!(playing || upnext || series || replay); rp.onclick = () => startReplay(m, r);
          box.appendChild(rp);
        }
        [m.a, m.b].forEach((pid) => {
          const row = document.createElement("div"), p = byId(pid);
          row.className = "slotrow" + (!p ? " tbd" : m.winner ? (m.winner === pid ? " win" : " lose") : "");
          row.innerHTML = `<span class="d"></span><span class="nm"></span><span class="by"></span>`;
          row.querySelector(".d").style.background = p ? E.COLORS[p.bot.color] : "var(--line)";
          row.querySelector(".nm").textContent = p ? p.bot.name : "TBD";
          row.querySelector(".by").textContent = p ? p.builder : "";
          box.appendChild(row);
        });
        col.appendChild(box);
      });
      if (col.children.length > 1) wrap.appendChild(col);
    });
    wrap.classList.toggle("many", wrap.children.length >= 3);
    $("left").textContent = state.phase === "done" ? "Finished" : `${remaining} match${remaining === 1 ? "" : "es"} left`;
    $("donectl").hidden = state.phase !== "done";
    ["next", "skip", "ptimewrap", "autowrap", "speedseg"].forEach((id) => ($(id).hidden = state.phase === "done")); // nothing left to play
    if (state.phase === "done" && stage.state !== "champ" && !playing && !replay) {
      const c = byId(state.championId);
      if (c) { hideUpNext(); stage.showChampion({ ...c.bot, builder: c.builder }, "", podiumOf(br)); M.play("champion", 1.5); $("roundname").textContent = "Champion"; $("matchinfo").textContent = ""; }
    }
  }

  // who stands beside the champion: the final's loser, then whoever lost the semifinals
  function podiumOf(br) {
    const loser = (m) => (m && m.winner && m.a && m.b ? byId(m.winner === m.a ? m.b : m.a) : null), bot = (p) => p && { ...p.bot, builder: p.builder };
    const fin = br.rounds[br.rounds.length - 1].matches[0], semis = br.rounds.length > 1 ? br.rounds[br.rounds.length - 2].matches : [];
    return { second: bot(loser(fin)), thirds: semis.map(loser).filter(Boolean).map(bot) };
  }
  function statusTag(p) {
    const s = status[p.id];
    if (!s) return p.connected ? { text: "GAME", cls: "play", tip: "On the game page." } : { text: "OFFLINE", cls: "", tip: "Not connected right now." };
    if (s.page === "learn") return s.n ? { text: "LESSON " + s.n, cls: "learn", tip: "Working on Lesson " + s.n + " in Robot Lessons." } : { text: "LESSONS", cls: "learn", tip: "Looking at the list of Robot Lessons." };
    if (s.page === "lab") return { text: s.n ? "LAB " + s.n : "LAB", cls: "lab", tip: s.n ? "Flying Car Lab, mission " + s.n + "." : "In the Flying Car Lab." };
    if (s.page === "practice") return { text: "BOT ARENA", cls: "practice", tip: "Building or battling robots on the Bot Arena page." };
    if (s.page === "race") return { text: "RACER", cls: "practice", tip: "Driving in Robot Racer." };
    if (s.page === "mission") return { text: "STORY", cls: "learn", tip: "On a story mission." };
    if (s.page === "map") return { text: "MAP", cls: "learn", tip: "Looking at the Neo Harbor story map." };
    if (s.page === "echo") return { text: "ECHO LAB", cls: "practice", tip: "Checking Echoes in Echo Lab." };
    if (s.page === "repair") return { text: "REPAIR BENCH", cls: "practice", tip: "Fixing Volt at the Workshop's repair bench." };
    if (s.page === "archive") return { text: "ARCHIVE", cls: "practice", tip: "Guiding Volt through the dark Archive with its sensors." };
    if (s.page === "power") return { text: "POWER LAB", cls: "practice", tip: "Testing circuits at the Workshop's Power Lab." };
    if (s.page === "home") return { text: "HOME", cls: "", tip: "On the home page." };
    return { text: "GAME", cls: "play", tip: "On the game page." };
  }
  function renderClass() {
    const ps = state.players.filter((p) => !p.out);
    $("clslist").innerHTML = "";
    ps.forEach((p) => {
      const li = document.createElement("li"), tag = statusTag(p);
      li.innerHTML = '<span class="who"></span><span class="stag"></span>';
      li.firstChild.textContent = p.builder; li.lastChild.textContent = tag.text; li.lastChild.className = "stag " + tag.cls; li.lastChild.setAttribute("data-tip", tag.tip);
      $("clslist").appendChild(li);
    });
    $("classp").hidden = !ps.length;
  }

  function renderLeaders() {
    const top = state.players.filter((p) => p.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 5);
    $("leaderlist").innerHTML = "";
    top.forEach((p) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="who"></span><span class="pts"></span>`;
      li.querySelector(".who").textContent = p.builder; li.querySelector(".pts").textContent = p.pts;
      $("leaderlist").appendChild(li);
    });
    $("leaderempty").hidden = top.length > 0;
    $("leaders").hidden = state.phase === "done";
  }

  let awardsShown = "";
  function renderAwards() {
    const list = state.awards || [];
    $("awardsp").hidden = state.phase !== "done" || !list.length;
    const sig = JSON.stringify(list);
    if (sig === awardsShown) return;
    awardsShown = sig;
    $("awards").innerHTML = "";
    list.forEach((a, i) => {
      const p = byId(a.playerId); if (!p) return;
      const el = document.createElement("div"); el.className = "award"; el.style.animationDelay = (0.6 + i * 0.25) + "s";
      el.innerHTML = `<canvas width="96" height="96" aria-hidden="true"></canvas><div style="min-width:0"><div class="t"></div><div class="w"></div><div class="dt"></div></div>`;
      E.portrait(el.querySelector("canvas"), p.bot, "#26252b");
      el.querySelector(".t").textContent = a.title;
      el.querySelector(".w").textContent = `${p.builder} · ${p.bot.name}`;
      el.querySelector(".dt").textContent = a.detail;
      $("awards").appendChild(el);
    });
  }


  function showWhy(x, A, B) {
    const L = 1 - x.winner, loser = [A, B][L];
    $("why-h").textContent = `Why ${[A, B][x.winner].name} won`;
    $("why-r").innerHTML = "";
    x.sides[0].reasons.forEach((r) => { const li = document.createElement("li"); li.textContent = r; $("why-r").appendChild(li); });
    $("why-t").innerHTML = "<b></b> <span></span>"; $("why-t").firstChild.textContent = `Tip for ${loser.name}:`; $("why-t").lastChild.textContent = x.sides[L].tip;
    $("why").hidden = false;
  }

  // ---------- up next card + predictions ----------
  function partsList(b) {
    if (b.set === "new" && A2) return A2.SLOTS.map((k) => {
      if (k !== "brain") return A2.PARTS[k][b[k]].n;
      const n = A2.rulesOf(b, state.settings.ruleCap).length;
      return b.brain === 3 ? `Custom: ${n} rule${n === 1 ? "" : "s"}` : `${A2.PARTS.brain[b.brain].n} plan`;
    });
    return E.SLOTS.map((k) => (k === "brain" && b.rules ? `Custom: ${b.rules.length} rule${b.rules.length === 1 ? "" : "s"}` : E.PARTS[k][b[k]].n));
  }
  let newMax = null; // the New rules' best stat of each kind, for the Up Next bars
  function newRows() {
    if (!newMax) {
      const P = A2.PARTS, mx = (list, f) => Math.max(...list.map(f));
      newMax = { hit: mx(P.tool, (t) => Math.round(t.dmg * A2.K.scale)), aim: Math.round(A2.K.hitMax), armor: Math.round((mx(P.armor, (x) => x.def) + mx(P.body, (x) => x.def) + mx(P.sensor, (x) => x.def || 0)) * 100), spd: mx(P.body, (x) => x.spd), push: mx(P.body, (x) => x.push) + mx(P.tool, (x) => x.pushBonus || 0) + A2.MAXW / 20 };
    }
    return [["HIT", "hit", newMax.hit, "var(--orange)"], ["AIM", "aim", newMax.aim, "var(--purple)", "%"], ["ARMOR", "armor", newMax.armor, "var(--good)", "%"], ["SPD", "spd", newMax.spd, "var(--blue)"], ["PUSH", "push", newMax.push, "#ffb347"]];
  }
  function showUpNext(m) {
    const A = m.a.bot, B = m.b.bot;
    $("un-round").textContent = m.round + (m.bestOf === 3 ? " · Best of 3" : "");
    const ar = m.field && A2 && A2.ARENAS.find((x) => x.id === m.field); // a New match's arena (Normal isn't worth a line)
    $("un-arena").hidden = !ar || ar.id === "normal";
    if (ar) $("un-arena").innerHTML = `Arena: <b>${ar.n}</b> · ${ar.d}`;
    E.portrait($("un-pa"), A, "rgba(0,0,0,0)", 1, 1.12); E.portrait($("un-pb"), B, "rgba(0,0,0,0)", -1, 1.12);
    $("un-na").textContent = A.name; $("un-nb").textContent = B.name;
    $("un-ba").textContent = "by " + A.builder; $("un-bb").textContent = "by " + B.builder;
    [["un-xa", A], ["un-xb", B]].forEach(([id, b]) => { $(id).innerHTML = ""; partsList(b).forEach((n) => { const s = document.createElement("span"); s.textContent = n; $(id).appendChild(s); }); });
    const nb = A2 && A.set === "new" && B.set === "new", num = (v) => (Number.isInteger(v) ? v : v.toFixed(1));
    const sa = nb ? A2.statsOf(A) : E.statsOf(A), sb = nb ? A2.statsOf(B) : E.statsOf(B);
    const rows = nb ? newRows() : [["ATK", "atk", 13, "var(--orange)"], ["DEF", "def", 12, "var(--good)"], ["SPD", "spd", 10, "var(--blue)"], ["AIM", "aim", 10, "var(--purple)"]];
    $("un-stats").innerHTML = rows.map(([l, k, mx, c, u = ""]) =>
      `<span class="n">${num(sa[k])}${u}</span><div class="bar ra"><i style="width:${E.clamp((sa[k] / mx) * 100, 4, 100)}%;background:${c}"></i></div><span class="l">${l}</span><div class="bar"><i style="width:${E.clamp((sb[k] / mx) * 100, 4, 100)}%;background:${c}"></i></div><span class="n">${num(sb[k])}${u}</span>`).join("");
    $("upnext").hidden = false;
    M.play("hype");
    renderVotes();
  }
  function hideUpNext() { $("upnext").hidden = true; clearInterval(upnext && upnext.iv); upnext = null; }
  function renderVotes() {
    if (!state || !state.predict || $("upnext").hidden) return;
    const P = state.predict, box = $("un-va").closest(".un-vote"); box.classList.toggle("open", P.open);
    if (P.open) { // how many have picked, never which way: the split comes when time's up, so nobody copies the crowd
      const cur = state.bracket.rounds.flatMap((r) => r.matches).find((x) => x.id === state.currentMatchId) || {};
      const can = Math.max(P.n, state.players.filter((p) => p.connected && p.id !== cur.a && p.id !== cur.b).length);
      $("un-va").style.width = (can ? (P.n / can) * 100 : 0) + "%"; $("un-vb").style.width = "0";
      $("un-ca").textContent = can ? `${P.n} of ${can} picked` : ""; $("un-cb").textContent = can ? "Picks stay secret" : "";
      return;
    }
    const { a, b } = P, n = a + b;
    $("un-va").style.width = (n ? (a / n) * 100 : 50) + "%"; $("un-vb").style.width = (n ? (b / n) * 100 : 50) + "%";
    $("un-ca").textContent = `${a} pick${a === 1 ? "" : "s"}`; $("un-cb").textContent = `${b} pick${b === 1 ? "" : "s"}`;
  }
  socket.on("room:votes", (v) => { if (state && state.predict && state.predict.open && state.currentMatchId === v.matchId) { state.predict.n = v.n; renderVotes(); } });
  function startFight(m) {
    if (!upnext || upnext.started) return;
    upnext.started = true;
    clearInterval(upnext.iv);
    socket.emit("host:lock", {});
    $("un-msg").textContent = "Predictions locked!";
    E.Sound.play("go");
    M.play(null); // quiet for the 3-2-1 countdown; the fight track starts with the first move
    setTimeout(() => { hideUpNext(); playGame(); }, state.predict && state.predict.n ? 1900 : 900); // time to see how the class picked
  }
  // one fight of the match on the board (a best of 3 plays up to three, all seeded by the server)
  function playGame() {
    const m = series.m, f = runFight(m.a.bot, m.b.bot, m.seeds[series.g], m.field), sim = f.sim;
    series.last = sim.winner;
    playing.why = f.why; playing.A = m.a.bot; playing.B = m.b.bot;
    $("log").innerHTML = ""; $("why").hidden = true;
    stage.setBots(m.a.bot, m.b.bot, m.bestOf === 3 ? `${m.round.toUpperCase()} · GAME ${series.g + 1}` : m.round.toUpperCase(), f.opts);
    showScore();
    setTimeout(() => {
      stage.play(sim.events, f.opts); $("skip").disabled = false; $("next").textContent = "Next match";
      socket.emit("host:watch", { matchId: m.id, g: series.g, speed: stage.speed }); // students' devices play the same fight now
    }, 300);
  }
  function showScore() {
    const m = series.m, base = `${m.a.bot.name} (${m.a.bot.builder}) vs ${m.b.bot.name} (${m.b.bot.builder})`;
    $("matchinfo").textContent = m.bestOf === 3 ? `${base} · Best of 3: ${series.score[0]}–${series.score[1]}` : base;
  }

  // ---------- replays: a finished match, watched again (the same seeds give the same fight) ----------
  function startReplay(m, r) {
    if (playing || upnext || series || replay) return;
    const A = byId(m.a), B = byId(m.b); if (!A || !B) return;
    clearTimeout(autoTimer);
    replay = { a: { ...A.bot, builder: A.builder }, b: { ...B.bot, builder: B.builder }, seeds: m.seeds, field: m.field, g: 0, round: state.bracket.rounds[r].name };
    $("next").disabled = true; render(); replayGame();
  }
  function replayGame() {
    const { a, b, seeds, field, g, round } = replay, f = runFight(a, b, seeds[g], field), sim = f.sim, many = seeds.length > 1;
    replay.why = f.why;
    $("log").innerHTML = ""; $("why").hidden = true; hideUpNext();
    $("na").textContent = a.name; $("nb").textContent = b.name;
    $("roundname").textContent = "Replay: " + round;
    $("matchinfo").textContent = `${a.name} (${a.builder}) vs ${b.name} (${b.builder})${many ? ` · game ${g + 1} of ${seeds.length}` : ""}`;
    stage.setBots(a, b, `REPLAY · ${round.toUpperCase()}${many ? ` · GAME ${g + 1}` : ""}`, f.opts);
    setTimeout(() => { stage.play(sim.events, f.opts); $("skip").disabled = false; }, 300);
  }

  // ---------- class chat: the feed, muting, announcements, and bubbles over the battle ----------
  let feed = [], feedSig = "";
  socket.on("room:chatlog", (log) => { feed = (log || []).slice(-40); renderChat(); });
  socket.on("room:chat", (m) => { feed.push(m); if (feed.length > 40) feed.shift(); renderChat(); bubble(m); });
  socket.on("room:chatClear", () => { feed = []; $("chatlayer").innerHTML = ""; renderChat(); });
  function bubble(m) {
    if ($("v-tour").hidden) return;
    const layer = $("chatlayer"); while (layer.childElementCount >= 5) layer.firstChild.remove();
    const b = document.createElement("div"), r = Math.random(); b.className = "bub" + (m.side ? " " + m.side : "");
    if (m.side === "a") { b.style.left = 5 + r * 14 + "%"; b.style.top = 12 + Math.random() * 16 + "%"; }
    else if (m.side === "b") { b.style.right = 5 + r * 14 + "%"; b.style.top = 12 + Math.random() * 16 + "%"; }
    else { b.style.left = 28 + r * 30 + "%"; b.style.top = 6 + Math.random() * 12 + "%"; }
    const who = document.createElement("small"); who.textContent = m.name; b.append(who, document.createTextNode(m.text));
    layer.appendChild(b); setTimeout(() => b.remove(), 4500);
  }
  function renderChat() {
    if (!state || !state.live) return;
    const slot = state.phase === "lobby" || state.phase === "rounds" ? $("chatslot-lobby") : $("chatslot-tour");
    if ($("chatp").parentNode !== slot) slot.appendChild($("chatp")); // the panel follows the board from the lobby to the tournament
    const L = state.live, muted = new Set(L.muted), name = (id) => { const p = state.players.find((x) => x.id === id); return p ? p.builder : "?"; };
    $("chaton").checked = L.chat; $("chatslow").checked = L.slow; $("fightson").checked = L.fights;
    const sig = JSON.stringify([feed.length, feed.length && feed[feed.length - 1].id, L.muted, L.chat]);
    if (sig === feedSig) return; // only rebuild when something changed, so a click on Mute isn't lost
    feedSig = sig;
    const ol = $("hfeed"); ol.innerHTML = "";
    if (!feed.length) { const li = document.createElement("li"); li.className = "small"; li.textContent = L.chat ? "No messages yet." : "Chat is off."; ol.appendChild(li); }
    feed.slice(-20).forEach((m) => {
      const li = document.createElement("li"), b = document.createElement("b"), t = document.createElement("span"), btn = document.createElement("button");
      if (muted.has(m.pid)) li.className = "muted";
      b.textContent = m.name; t.textContent = m.text; btn.type = "button";
      btn.textContent = muted.has(m.pid) ? "Unmute" : "Mute"; btn.setAttribute("data-tip", muted.has(m.pid) ? `Let ${m.name} send chat messages again.` : `Stop ${m.name} from sending chat messages.`);
      btn.onclick = () => socket.emit("host:mute", { playerId: m.pid, on: !muted.has(m.pid) });
      li.append(b, t, btn); ol.appendChild(li);
    });
    ol.scrollTop = ol.scrollHeight;
    const ml = $("mutedline"); ml.innerHTML = ""; ml.hidden = !muted.size;
    if (muted.size) {
      const lbl = document.createElement("span"); lbl.className = "small"; lbl.textContent = "Muted:"; ml.appendChild(lbl);
      muted.forEach((id) => { const b = document.createElement("button"); b.type = "button"; b.textContent = name(id) + " ×"; b.setAttribute("data-tip", `Unmute ${name(id)}.`); b.onclick = () => socket.emit("host:mute", { playerId: id, on: false }); ml.appendChild(b); });
    }
  }
  ["chaton", "chatslow", "fightson"].forEach((id) => ($(id).onchange = () => socket.emit("host:live", { chat: $("chaton").checked, slow: $("chatslow").checked, fights: $("fightson").checked })));
  $("chatclear").onclick = () => socket.emit("host:chatClear", {});
  $("annform").addEventListener("submit", (e) => {
    e.preventDefault();
    socket.emit("host:announce", { text: $("anntext").value }, (r) => {
      $("annmsg").textContent = r && r.ok ? "Sent to every device." : (r && r.error) || "Couldn't send.";
      if (r && r.ok) $("anntext").value = "";
      setTimeout(() => ($("annmsg").textContent = ""), 4000);
    });
  });

  // ---------- controls ----------
  $("start").onclick = () => {
    E.Sound.play("go");
    if (way.way === "rounds") { socket.emit("host:round", { do: "start", n: way.n, fix: way.fix, names: way.names, manual: way.manual }, (r) => { if (!r || !r.ok) $("hostmsg").textContent = (r && r.error) || "Couldn't start. Try again."; }); return; }
    socket.emit("host:start", {}, (r) => { if (!r.ok) $("hostmsg").textContent = r.error; else { $("log").innerHTML = ""; setTimeout(nextMatch, 600); } });
  };
  function nextMatch() {
    clearTimeout(autoTimer);
    if (upnext) { startFight(upnext.m); return; } // "Fight now" while the card is up
    if (playing || replay) return;
    if (series) { playing = { id: series.m.id }; playGame(); return; } // the next game of a best of 3
    $("next").disabled = true;
    socket.emit("host:next", {}, (r) => {
      $("next").disabled = false;
      if (!r || !r.ok) { if (r && r.error) $("hostmsg").textContent = r.error; return; }
      if (r.done) return;
      const m = r.match;
      playing = { id: m.id }; series = { m, g: 0, score: [0, 0] };
      $("log").innerHTML = ""; $("why").hidden = true;
      $("na").textContent = m.a.bot.name; $("nb").textContent = m.b.bot.name;
      $("roundname").textContent = m.round;
      showScore();
      stage.setBots(m.a.bot, m.b.bot, m.round.toUpperCase(), stageOpts(m.field));
      const secs = +$("ptime").value;
      upnext = { m, started: false, left: secs };
      showUpNext(m);
      if (!secs) { $("un-msg").textContent = "Get ready!"; setTimeout(() => startFight(m), 1800); return; }
      $("next").textContent = "Fight now";
      const tick = () => {
        if (!upnext) return;
        $("un-msg").innerHTML = `Predict on your device! Closes in <b>${upnext.left}</b>`;
        if (upnext.left <= 3 && upnext.left > 0) E.Sound.play("beep");
        if (upnext.left <= 0) startFight(m);
        upnext && upnext.left--;
      };
      tick(); upnext.iv = setInterval(tick, 1000);
    });
  }
  $("next").onclick = nextMatch;
  $("rxon").onchange = () => socket.emit("host:reactions", { on: $("rxon").checked });
  // Space or → runs Next match, so a presentation clicker can drive the tournament
  document.addEventListener("keydown", (e) => {
    if (![" ", "ArrowRight", "PageDown"].includes(e.key) || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.target.closest("input, select, textarea, button, a")) return;
    if ($("v-tour").hidden || $("next").hidden || $("next").disabled) return;
    e.preventDefault(); nextMatch();
  });
  $("skip").onclick = () => { stage.skip(); if (playing) socket.emit("host:watchCtl", { skip: true }); };
  $("auto").onchange = () => { if ($("auto").checked && !playing && state && state.phase === "tournament") nextMatch(); else clearTimeout(autoTimer); };
  [["sp1", 1], ["sp2", 2], ["sp3", 3]].forEach(([id, v]) => ($(id).onclick = () => {
    stage.speed = v; ["sp1", "sp2", "sp3"].forEach((x) => $(x).setAttribute("aria-pressed", x === id));
    if (playing) socket.emit("host:watchCtl", { speed: v });
  }));
  $("again").onclick = () => socket.emit("host:reset", {}, () => { series = null; stage.setBots(null, null); $("log").innerHTML = ""; $("why").hidden = true; awardsShown = ""; });
  $("newgame").onclick = () => { ss.del("ba-host"); ls.del("cr-board"); location.reload(); };
  E.Sound.button($("sound"));
  M.button($("music"));
  $("fullscreen").onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} };
})();
