/* Self-guided lessons: one card at a time, an interactive in each lesson, check questions, saved progress. */
(function () {
  const E = window.Engine, F = window.Flight;
  const $ = (id) => document.getElementById(id);
  E.Sound.button($("sound"));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  let progress = ls.get("learn-progress", {});

  // ---------------- lessons ----------------
  // Lessons are data: public/data/lessons/<id>.json, shown in the order of index.json (test/lessons.test.js checks them).
  // Steps: read {html}, quiz {q, options, answer, explain}, interactive {kind}, story {where, lines} (below). Any text can
  // be one value for every reading level or { cadet, recruit, operative } (Tier.text falls back to recruit).
  let LESSONS = [];
  const tier = Tier.current(), T = (v) => Tier.text(v, tier);
  // a lesson's last button opens its first mission (the offline copy links to the offline Racer or Lab instead)
  const PAGE = { racer: "race", lab: "lab", echo: "echo", repair: "repair", archive: "archive", power: "power" }; // a mission's game -> the page that plays it
  // offline, a game with no offline copy (Echo Lab) opens on the live site rather than a dead link
  const missionHref = (game, id) => { const page = PAGE[game] || "race", off = window.OFFLINE_PAGES; return `${off ? off[page] || "https://circuitrebels.org/" + page : "/" + page}?mission=${encodeURIComponent(id)}`; };  function fromData(d) {
    return {
      id: d.id, n: T(d.title), about: T(d.about), episode: d.episode || 0, card: d.card || null, core: d.core !== false,
      steps: d.steps.filter((s) => !s.only || s.only.includes(tier)).map((s) => {
        if (s.type === "read") { const h = T(s.html); return { type: "read", html: Array.isArray(h) ? h.join("\n") : h }; }
        if (s.type === "quiz") return { type: "quiz", q: T(s.q), options: T(s.options), answer: T(s.answer), explain: T(s.explain) };
        if (s.type === "story") return { type: "story", where: s.where ? T(s.where) : "", lines: s.lines.map((l) => ({ who: l.who, face: l.face, kind: l.kind || "line", note: l.note ? T(l.note) : "", text: T(l.text) })) };
        return { type: s.type, kind: s.kind };
      }),
      next: { label: T(d.next.label), href: d.next.mission ? missionHref(d.next.game, d.next.mission) : d.next.href },
    };
  }
  async function loadLessons() {
    if (window.LESSON_DATA) return window.LESSON_DATA; // the offline copy has them built in
    const get = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(p + " " + r.status); return r.json(); };
    const ids = await get("/data/lessons/index.json");
    return Promise.all(ids.map((id) => get(`/data/lessons/${id}.json`)));
  }
  // the glossary (public/data/glossary.json): a bold word in a read card that's in it shows its definition as a tooltip
  const GLOSS = new Map();
  const glossKey = (t) => t.toLowerCase().replace(/[\s:.✓✗]+$/, "").replace(/\s+/g, " ").trim();
  async function loadGlossary() {
    if (window.GLOSSARY_DATA) return window.GLOSSARY_DATA;
    const r = await fetch("/data/glossary.json"); if (!r.ok) throw new Error("glossary " + r.status);
    return r.json();
  }
  // A story card puts the lesson inside its episode: the characters pick up the briefing's question at the start and hand
  // off to the Build at the end. Names and faces come from data/characters.json (a face is a path, or an asset ID in the
  // story's asset list); the offline copy has the names built in and shows no faces.
  let CAST = null;
  const castReady = (async () => {
    const get = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(p + " " + r.status); return r.json(); };
    const off = window.CHARACTERS_DATA;
    const [c, a] = await Promise.all([off || get("/data/characters.json"), off ? {} : get("/assets/story-assets.json").catch(() => ({}))]);
    return (CAST = { chars: c.characters || c, assets: a.assets || a });
  })().catch(() => (CAST = { chars: {}, assets: {} }));
  const faceSrc = (c, face) => {
    const ref = c && c.faces && c.faces[face];
    if (!ref || window.OFFLINE_PAGES) return null;
    if (ref.startsWith("/")) return ref;
    const a = CAST.assets[ref]; return a && a.made && a.file ? a.file : null;
  };
  function renderStory(s, card) {
    card.classList.add("scard");
    if (s.where) card.appendChild(el("p", "swhere", s.where));
    const fill = (row, ln) => {
      const c = CAST && CAST.chars[ln.who], f = row.querySelector(".sface"), src = c && faceSrc(c, ln.face);
      row.querySelector(".sname").textContent = c ? c.name : ln.who.charAt(0).toUpperCase() + ln.who.slice(1);
      if (!src || f.querySelector("img")) return;
      const im = el("img"); im.alt = ""; im.src = src;
      im.onerror = () => { im.remove(); f.textContent = ln.who.charAt(0).toUpperCase(); };
      f.textContent = ""; f.appendChild(im);
    };
    const rows = s.lines.map((ln) => {
      const row = el("div", "sline" + (ln.kind === "beeps" ? " beeps" : "")), f = el("span", "sface", ln.who.charAt(0).toUpperCase());
      row.dataset.who = ln.who;
      f.setAttribute("aria-hidden", "true");
      const head = el("div", "shead"), body = el("div", "sbody");
      head.appendChild(el("b", "sname"));
      if (ln.note) head.appendChild(el("span", "snote", ln.note));
      body.append(head, el("p", "stext", ln.text));
      row.append(f, body); card.appendChild(row); fill(row, ln);
      return [row, ln];
    });
    if (!CAST) castReady.then(() => { if (card.isConnected) rows.forEach(([row, ln]) => fill(row, ln)); });
    setNext(true);
  }
  function glossTips(card) {
    const used = new Set(); // one tooltip per term per card
    card.querySelectorAll("b").forEach((b) => {
      const def = GLOSS.get(glossKey(b.textContent));
      if (!def || used.has(def)) return;
      used.add(def); b.classList.add("hastip"); b.tabIndex = 0; b.setAttribute("data-tip", def);
    });
  }

  // ---------------- list ----------------
  // The lessons as story chapters: one per Season 1 episode (season.json names it and its place), each with its place's
  // painted banner; a card shows the lesson's picture (`card` in its file), "Up next" on the first lesson not done, and a
  // DONE stamp with stars for the quiz. A welcome from Commander Rivet holds the reading level switch and the progress,
  // drawn as the Workshop's string of lights (a lit bulb per lesson done, with the count in words).
  let SEASON = null;
  async function loadSeason() {
    if (window.SEASON_DATA) return window.SEASON_DATA;
    const r = await fetch("/data/season.json"); if (!r.ok) throw new Error("season " + r.status);
    return r.json();
  }
  // a chapter's banner (a painted place), color and guide (the episode's spotlight character in the bible; the guide
  // only appears and cheers, the lesson text stays the lesson's); the words come from season.json
  const CREW = (id, name) => ({ id, name, pic: `/img/home/crew-${id}.webp` });
  const CHAPTER = {
    1: { bg: "/assets/scenes/archive.webp", c: "#35c2b0", guide: CREW("glitch", "Glitch") }, 2: { bg: "/assets/scenes/workshop.webp", c: "#f7b733", guide: CREW("torque", "Torque") },
    3: { bg: "/assets/scenes/scrap_pile.webp", c: "#f46524", guide: CREW("torque", "Torque") }, 4: { bg: "/assets/scenes/omni_core.webp", c: "#4cc9f0", guide: CREW("glitch", "Glitch") },
    5: { bg: "/assets/scenes/bridge_blockade.webp", c: "#ffb347", guide: CREW("sparrow", "Sparrow") }, 6: { bg: "/assets/scenes/city_restored.webp", c: "#9ad16b", guide: CREW("ezra", "Ezra") },
    7: { bg: "/assets/scenes/supply_depot.webp", c: "#c9a7ff", guide: CREW("rivet", "Rivet") }, 8: { bg: "/assets/scenes/city_2046.webp", c: "#ff7a7a", guide: CREW("rivet", "Rivet") },
  };
  const chapterOf = (L) => CHAPTER[L.episode] || { bg: "", c: "#f46524", guide: CREW("rivet", "Rivet") };
  // a lesson's picture tile (the card's pictures, or its icon), shared by the list and the lesson's header
  function artTile(L, cls) {
    const art = el("div", cls + (L.card && L.card.fit === "cover" ? " cover" : "")), pics = L.card ? L.card.pics || (L.card.pic ? [L.card.pic] : []) : [];
    const icon = () => el("span", "icon", (L.card && L.card.icon) || "⚙");
    if (pics.length > 1) art.classList.add("multi");
    for (const src of pics) { const im = el("img"); im.src = src; im.alt = ""; im.loading = "lazy"; if (L.card.pos) im.style.objectPosition = L.card.pos; im.onerror = () => { im.remove(); if (!art.querySelector("img, .icon")) { art.classList.remove("multi", "cover"); art.appendChild(icon()); } }; art.appendChild(im); }
    if (!pics.length) art.appendChild(icon());
    return art;
  }
  const LEVEL_NAME = { cadet: ["Cadet", "grades 1–3"], recruit: ["Recruit", "grades 4–8"], operative: ["Operative", "grades 9–12"] };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function renderHero(done) {
    const box = $("hero"); if (!box) return;
    box.innerHTML = "";
    const host = el("img", "host"); host.src = "/img/home/crew-rivet.webp"; host.alt = "Commander Rivet";
    const hello = el("div", "hello");
    hello.append(el("span", "kick", "THE WORKSHOP · TRAINING"), el("h2", "", T({ cadet: "Hi, Recruit! Ready to learn?", recruit: "Welcome to training, Recruit!", operative: "Welcome to training, Operative." })));
    const say = el("p"); say.append(el("b", "", "Rivet: "), document.createTextNode(T({ cadet: "Each lesson is short and fun. Finish one, and you can play its mission!", recruit: "Each lesson takes about 5 minutes and opens a mission in the story. Every lesson you finish is one more thing OMNI can't fool you with.", operative: "Five-minute lessons, each feeding a story mission. Every lesson you finish is one more thing OMNI can't fool you with." })));
    hello.appendChild(say);
    const lv = el("div", "levels"), locked = Tier.classTier();
    lv.appendChild(el("span", "lvlab", "Reading level"));
    for (const t of Tier.LEVELS) {
      const b = el("button", "lvl"); b.type = "button"; b.setAttribute("aria-pressed", String(t === tier));
      b.append(el("b", "", LEVEL_NAME[t][0]), el("small", "", LEVEL_NAME[t][1]));
      b.setAttribute("data-tip", locked ? "Your teacher set the reading level for your class." : `Show every lesson for ${LEVEL_NAME[t][1]}.`);
      b.disabled = !!locked;
      b.onclick = () => { if (t !== tier) { Tier.set(t); location.reload(); } };
      lv.appendChild(b);
    }
    hello.appendChild(lv);
    const lights = el("div", "lights"), bulbs = el("div", "bulbs");
    bulbs.setAttribute("aria-hidden", "true");
    storyOrder().forEach((x) => bulbs.appendChild(el("i", progress[x.L.id] && progress[x.L.id].done ? "on" : ""))); // a bulb per lesson, in story order
    const pt = el("span", "ptext", `${done} of ${LESSONS.length} lessons done`); pt.id = "ptext";
    lights.append(bulbs, pt);
    box.append(host, hello, lights);
  }
  function stars(p) { const n = p.total ? Math.max(1, Math.round((3 * p.score) / p.total)) : 3; return "★".repeat(n) + "☆".repeat(3 - n); }
  // the lessons in story order: chapters by episode, the index's order inside each ("Next lesson" follows it too)
  const storyOrder = () => [...new Set(LESSONS.map((L) => L.episode))].sort((a, b) => a - b).flatMap((ep) => LESSONS.map((L, i) => ({ L, i })).filter((x) => x.L.episode === ep));
  // side lessons (core: false) are extras: "Up next" and "Next lesson" stay on the story's path
  const nextInStory = (i) => { const o = storyOrder(), k = o.findIndex((x) => x.i === i), n = k >= 0 ? o.slice(k + 1).find((x) => x.L.core) : null; return n ? n.i : -1; };
  function renderList() {
    const box = $("lessons"); box.innerHTML = "";
    const done = LESSONS.filter((L) => progress[L.id] && progress[L.id].done).length;
    renderHero(done);
    const order = storyOrder(), eps = [...new Set(order.map((x) => x.L.episode))];
    const next = order.find((x) => x.L.core && !(progress[x.L.id] && progress[x.L.id].done));
    for (const ep of eps) {
      const info = (SEASON && SEASON.episodes.find((e) => e.num === ep)) || null, look = CHAPTER[ep] || { bg: "", c: "#f46524" };
      const items = order.filter((x) => x.L.episode === ep), n = items.filter((x) => progress[x.L.id] && progress[x.L.id].done).length;
      const sec = el("section", "chapter"); sec.style.setProperty("--c", look.c);
      const head = el("header", "chead"); if (look.bg) head.style.backgroundImage = `linear-gradient(90deg, rgba(12,10,16,.92) 0%, rgba(12,10,16,.55) 55%, rgba(12,10,16,.15) 100%), url("${look.bg}")`;
      const ht = el("div"); ht.append(el("span", "kick", info ? `EPISODE ${ep} · ${info.place.toUpperCase()}` : `EPISODE ${ep}`), el("h2", "", info ? info.title : `Episode ${ep}`));
      head.append(ht, el("span", "cprog", `${n} of ${items.length} done`));
      const grid = el("div", "lessons");
      for (const { L, i } of items) {
        const p = progress[L.id], isDone = !!(p && p.done), isNext = next && next.L === L;
        const b = el("button", "lcard" + (isDone ? " done" : "") + (isNext ? " next" : "")); b.type = "button";
        b.append(artTile(L, "art"));
        if (isNext) b.appendChild(el("span", "ribbon", T({ cadet: "START HERE", recruit: "UP NEXT", operative: "UP NEXT" })));
        const body = el("div", "lbody");
        body.append(el("h3", "", L.n), el("p", "", L.about));
        const meta = el("span", "meta"); meta.appendChild(el("span", "", "⏱ About 5 min"));
        if (!L.core) { const sm = el("span", "side", T({ cadet: "Extra", recruit: "Side mission", operative: "Side mission" })); sm.setAttribute("data-tip", "Extra practice. You don't need it to finish the episode."); meta.appendChild(sm); }
        if (isDone) { const s = el("span", "stars", stars(p)); s.setAttribute("aria-label", `${p.score} of ${p.total} questions right the first time`); s.setAttribute("data-tip", `${p.score} of ${p.total} questions right the first time.`); meta.appendChild(s); }
        body.appendChild(meta); b.appendChild(body);
        if (isDone) b.appendChild(el("span", "stamp", "DONE"));
        b.setAttribute("data-tip", isDone ? `Do "${L.n}" again.` : `Start "${L.n}": about 5 minutes.`);
        b.onclick = () => openLesson(i);
        grid.appendChild(b);
      }
      sec.append(head, grid); box.appendChild(sec);
    }
  }

  // ---------------- lesson view ----------------
  let cur = null; // { i, step, score, answered:{}, doneSteps:Set }
  function openLesson(i) {
    cur = { i, step: 0, score: 0, total: LESSONS[i].steps.filter((s) => s.type === "quiz").length, answered: {}, ok: {} };
    $("v-list").hidden = true; $("v-lesson").hidden = false;
    try { history.replaceState(null, "", "#lesson-" + LESSONS[i].id); } catch {}
    if (window.Presence) Presence.where(i + 1);
    renderStep(); window.scrollTo(0, 0);
  }
  function closeLesson() {
    if (canRead) RA.stop();
    cur = null; $("v-list").hidden = false; $("v-lesson").hidden = true;
    try { history.replaceState(null, "", location.pathname); } catch {}
    if (window.Presence) Presence.where(0);
    present.send();
    renderList();
  }
  $("back").onclick = closeLesson;
  $("prev").onclick = () => { if (cur && cur.step > 0) { cur.step--; renderStep(); } };
  $("next").onclick = () => {
    if (!cur) return;
    const L = LESSONS[cur.i];
    if (cur.step < L.steps.length) { cur.step++; renderStep(); }
    else if (nextInStory(cur.i) >= 0) openLesson(nextInStory(cur.i));
    else closeLesson();
  };
  function setNext(enabled) { $("next").disabled = !enabled && !present.on; } // presenting: the teacher sets the pace

  // read-along (RA-1, RA-2): each card is read aloud and the words light up. A story card's lines are said by the
  // characters speaking them; everything else by the chapter's guide. Recorded voices where they exist, the browser's
  // voice otherwise. On when the student switches it on (cr-readalong) or the teacher turns it on for the class (Tier.classRead).
  const RA = window.ReadAlong, canRead = !!(RA && RA.supported);
  const readPref = () => { try { return localStorage.getItem("cr-readalong") === "1"; } catch { return false; } };
  const classRead = () => !!(window.Tier && Tier.classRead && Tier.classRead());
  const readOn = () => canRead && (readPref() || classRead());
  function readBtn(L) {
    let b = $("readbtn");
    if (!b) { b = el("button", "readbtn"); b.id = "readbtn"; b.type = "button"; b.onclick = readToggle; document.querySelector(".lband .ltext").appendChild(b); }
    b.hidden = !canRead; if (!canRead) return;
    const g = chapterOf(L).guide.name, cls = classRead(), on = readOn(), talking = RA.speaking;
    b.setAttribute("aria-pressed", String(on)); b.classList.toggle("speaking", talking);
    b.innerHTML = `<span class="wave" aria-hidden="true"><i></i><i></i><i></i></span><span></span>`;
    b.lastChild.textContent = cls ? (talking ? "Stop reading" : "Read it again") : on ? `${g} reads to you` : "Read to me";
    b.setAttribute("data-tip", cls ? `Your teacher turned on read-along: ${g} reads each card aloud and the crew say their own lines. Tap to stop, or to hear it again.`
      : on ? `${g} reads each card aloud, the crew say their own lines, and the words light up. Tap to turn it off.` : `${g} reads each card aloud, the crew say their own lines, and the words light up.`);
  }
  // what a card says: a quiz's question and choices (with their letters), a read card's text, an activity's heading and intro
  function readItems(card) {
    const s = cur && LESSONS[cur.i].steps[cur.step]; if (!s) return [];
    if (s.type === "quiz") return [card.querySelector(".big"), ...[...card.querySelectorAll(".qopt")].map((b, i) => ({ el: b, prefix: "ABCDEF"[i] + ". " }))];
    if (s.type === "story") return [...card.querySelectorAll(".sline:not(.beeps)")].map((r) => ({ el: r.querySelector(".stext"), who: r.dataset.who, name: r.querySelector(".sname").textContent })); // each line in its speaker's voice; Volt's beeps aren't read out
    const all = [...card.querySelectorAll(s.type === "read" ? "h2, h3, h4, p, li, .sta" : ":scope > h3, :scope > p")];
    return all.filter((e) => !all.some((o) => o !== e && o.contains(e)));
  }
  function readEls(items) {
    if (!cur || !canRead) return;
    const L = LESSONS[cur.i], guide = chapterOf(L).guide;
    const said = items.filter(Boolean).map((it) => (it instanceof Element ? { el: it } : it)).map((it) => (it.who ? it : { ...it, who: guide.id }));
    RA.read(said, {
      rate: { cadet: 0.85, recruit: 0.92, operative: 1 }[Tier.current()] || 1, // the browser's voice only; recordings play as made
      onStart: () => { $("lguide").classList.add("talking"); readBtn(L); },
      onEnd: () => { $("lguide").classList.remove("talking"); if (cur) readBtn(LESSONS[cur.i]); },
    });
  }
  const readCard = () => { if (readOn()) readEls(readItems($("card"))); };
  function readToggle() {
    if (!cur) return;
    if (classRead()) { if (RA.speaking) RA.stop(); else readEls(readItems($("card"))); return; }
    const on = !readPref();
    try { localStorage.setItem("cr-readalong", on ? "1" : "0"); } catch {}
    if (on) readEls(readItems($("card"))); else RA.stop();
    readBtn(LESSONS[cur.i]);
  }

  // the lesson's header band (LV-2): its picture, its chapter, its title, and its chapter's guide
  function renderBand(L) {
    const look = chapterOf(L), info = (SEASON && SEASON.episodes.find((e) => e.num === L.episode)) || null;
    $("v-lesson").style.setProperty("--c", look.c);
    const art = $("lart"); art.innerHTML = ""; art.appendChild(artTile(L, "art"));
    $("lkick").textContent = info ? `EPISODE ${L.episode} · ${info.place.toUpperCase()}` : `EPISODE ${L.episode}`;
    const g = $("lguide"); g.innerHTML = "";
    const im = el("img"); im.src = look.guide.pic; im.alt = look.guide.name; g.append(im, el("span", "", T({ cadet: `with ${look.guide.name}`, recruit: `with ${look.guide.name}`, operative: look.guide.name })));
    readBtn(L);
  }
  function renderStep() {
    if (canRead) RA.stop();
    const L = LESSONS[cur.i], card = $("card"), n = L.steps.length;
    $("ltitle").textContent = L.n;
    renderBand(L);
    $("dots").innerHTML = Array.from({ length: n + 1 }, (_, k) => `<i class="${k < cur.step ? "done" : k === cur.step ? "on" : ""}"></i>`).join("");
    $("dots").setAttribute("aria-label", `Step ${Math.min(cur.step + 1, n + 1)} of ${n + 1}`);
    $("prev").disabled = cur.step === 0;
    card.className = "panel card"; card.innerHTML = ""; card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
    if (cur.step >= n) { renderDone(L, card); present.send(); return; }
    const s = L.steps[cur.step];
    $("next").textContent = "Next";
    if (s.type === "read") { card.innerHTML = s.html; glossTips(card); setNext(true); }
    else if (s.type === "quiz") renderQuiz(s, card);
    else if (s.type === "interactive") INTERACTIVES[s.kind](card);
    else if (s.type === "story") renderStory(s, card);
    present.send();
    readCard();
  }

  function renderQuiz(s, card) {
    if (present.on) return present.quiz(s, card);
    const key = cur.step;
    card.innerHTML = `<h3>Check your thinking</h3><p class="big"></p><div class="choices2"></div><div class="fb"></div>`;
    card.querySelector(".big").textContent = s.q;
    const box = card.querySelector(".choices2"), fb = card.querySelector(".fb");
    const show = (picked) => {
      const right = picked === s.answer;
      [...box.children].forEach((b, i) => { b.disabled = right; b.classList.toggle("right", right && i === s.answer); b.classList.toggle("wrong", i === picked && !right); });
      if (!right && box.children[picked]) { const w = box.children[picked]; w.classList.remove("shake"); void w.offsetWidth; w.classList.add("shake"); }
      const cheer = T({ cadet: ["Yay!", "You got it!", "Great job!"], recruit: ["Yes!", "Nice work!", "You got it!"], operative: ["Correct.", "Right.", "Exactly."] })[key % 3];
      fb.innerHTML = `<div class="feedback ${right ? "good" : "bad"}"><b>${right ? cheer : T({ cadet: "Not quite. Try again!", recruit: "Not quite. Try again.", operative: "Not quite. Try again." })}</b> ${right ? esc(s.explain) : ""}</div>`;
      setNext(right);
    };
    s.options.forEach((o, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "qopt"; b.textContent = o;
      b.onclick = () => {
        if (!(key in cur.answered)) { cur.answered[key] = i; if (i === s.answer) cur.score++; }
        E.Sound.play(i === s.answer ? "win" : "miss"); show(i);
        if (readOn()) readEls([fb.querySelector(".feedback")]); // the guide says whether it was right, and why
      };
      box.appendChild(b);
    });
    if (cur.ok[key]) show(s.answer); else setNext(false);
    // remember a right answer so Back/Next keeps it
    box.addEventListener("click", () => { if ([...box.children].some((b) => b.classList.contains("right"))) cur.ok[key] = true; });
  }

  function renderDone(L, card) {
    const pct = cur.total ? cur.score / cur.total : 1;
    if (!present.on) { progress[L.id] = { done: true, score: cur.score, total: cur.total }; ls.set("learn-progress", progress); }
    // the finish (LV-2): confetti, the guide's cheer, stars, the Workshop's lights with this lesson's bulb lit, the mission
    card.className = "panel card done-card";
    const look = chapterOf(L), done = LESSONS.filter((x) => progress[x.id] && progress[x.id].done).length;
    const p = progress[L.id] || { score: cur.score, total: cur.total };
    card.innerHTML = `<div class="confetti" aria-hidden="true"></div><div class="cheer"><img alt=""><div><span class="kick"></span><p class="big"></p></div></div>
      <div class="bigstars" aria-hidden="true"></div><p class="score"></p>
      <div class="lights done-lights"><div class="bulbs" aria-hidden="true"></div><span class="ptext"></span></div>
      <p class="mlabel"></p><a class="btn big" href="${L.next.href}"></a>`;
    const cf = card.querySelector(".confetti"), COL = ["#f46524", "#35c2b0", "#ffd36b", "#ff7a7a", "#4cc9f0", "#9ad16b"];
    for (let k = 0; k < 28; k++) { const c = el("i"); c.style.left = (k * 37) % 100 + "%"; c.style.background = COL[k % COL.length]; c.style.animationDelay = (k % 7) * 0.08 + "s"; c.style.setProperty("--x", ((k % 5) - 2) * 18 + "px"); cf.appendChild(c); }
    const cheer = card.querySelector(".cheer"); cheer.querySelector("img").src = look.guide.pic;
    cheer.querySelector(".kick").textContent = look.guide.name.toUpperCase();
    cheer.querySelector(".big").textContent = T({ cadet: "You did it! Lesson complete!", recruit: "Lesson complete! Nice work, Recruit.", operative: "Lesson complete. Well done, Operative." });
    card.querySelector(".bigstars").textContent = stars(p);
    card.querySelector(".score").innerHTML = `You got <b>${cur.score} of ${cur.total}</b> questions right on the first try.${pct === 1 ? " Perfect!" : ""}`;
    const bulbs = card.querySelector(".bulbs"), mine = storyOrder().findIndex((x) => x.L === L);
    storyOrder().forEach((x, k) => { const b = el("i", progress[x.L.id] && progress[x.L.id].done ? "on" : ""); if (k === mine) b.classList.add("new"); bulbs.appendChild(b); });
    card.querySelector(".ptext").textContent = `${done} of ${LESSONS.length} lessons done`;
    card.querySelector(".mlabel").textContent = T({ cadet: "Now play it!", recruit: "Your mission:", operative: "Your mission:" });
    card.querySelector("a").textContent = L.next.label;
    $("next").textContent = nextInStory(cur.i) >= 0 ? "Next lesson" : "All lessons";
    setNext(true);
    E.Sound.play("fanfare");
  }

  // update a feedback box in place so it doesn't re-animate on every slider move
  function setFb(card, good, html) {
    const host = card.querySelector(".fb");
    let el = host.firstElementChild;
    if (!el) { el = document.createElement("div"); host.appendChild(el); }
    el.className = "feedback " + (good ? "good" : "bad"); el.innerHTML = html;
  }
  // a row of choice chips (one pressed); tips are the tooltips for each chip
  function chipRow(el, labels, tips, sel, onPick) {
    el.innerHTML = "";
    labels.forEach((l, i) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = l; b.setAttribute("aria-pressed", i === sel);
      if (tips) b.setAttribute("data-tip", tips[i]);
      b.onclick = () => { E.Sound.play("click"); onPick(i); };
      el.appendChild(b);
    });
  }
  const fmt0 = (n) => Math.round(n).toLocaleString("en-US");
  const fmtDeg = (d) => (Number.isInteger(d) ? String(d) : d.toFixed(1)) + "°";
  // redraw every frame while the canvas is on screen; stops once the card moves on
  function animate(cv, frame) {
    const loop = (now) => { if (!cv.isConnected) return; if (cv.offsetParent) frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------------- interactives ----------------
  const INTERACTIVES = {
    robotornot(card) {
      const items = [
        ["Blender", false, "Not a robot. It has no sensors and makes no decisions. You press the button."],
        ["Robot vacuum", true, "Robot! It senses walls and stairs, decides where to go, and drives itself."],
        ["Microwave", false, "Not a robot. A basic microwave just counts down the time you set. It doesn't check the food or decide anything."],
        ["Self-driving car", true, "Robot! Cameras sense the road, a computer decides, and it steers and brakes."],
        ["Toaster", false, "Not a robot. A timer pops the toast. Nothing senses or decides."],
        ["Robot arm with a camera", true, "Robot! The camera sees a block, the Raspberry Pi decides, and the servos move. Just like our arm!"],
      ];
      let answered = 0;
      card.innerHTML = `<h3>Robot or not?</h3><p>For each machine, decide: does it Sense, Think, AND Act on its own?</p><div class="ron"></div>`;
      const grid = card.querySelector(".ron");
      items.forEach(([name, isRobot, why]) => {
        const d = document.createElement("div"); d.className = "ritem";
        d.innerHTML = `<b></b><div class="btns"><button type="button">Robot</button><button type="button">Not a robot</button></div><small hidden></small>`;
        d.querySelector("b").textContent = name;
        const [yes, no] = d.querySelectorAll("button"), sm = d.querySelector("small");
        const pick = (guess) => {
          const right = guess === isRobot;
          if (!d.dataset.done) { d.dataset.done = 1; answered++; }
          d.className = "ritem " + (right ? "right" : "wrong");
          sm.hidden = false; sm.textContent = (right ? "Correct. " : "Not quite. ") + why;
          E.Sound.play(right ? "click" : "miss");
          setNext(answered === items.length);
        };
        yes.onclick = () => pick(true); no.onclick = () => pick(false);
        grid.appendChild(d);
      });
      setNext(false);
    },

    match(card) {
      const rows = [["See a red block on the table", "Camera"], ["Know how far away a wall is", "Ultrasonic"], ["Feel when it bumps into something", "Touch"], ["Know if it's tipping over", "Gyro"]];
      const opts = ["Camera", "Ultrasonic", "Touch", "Gyro"];
      card.innerHTML = `<h3>Match the job to the sensor</h3><p>Pick the best sensor for each job.</p><div class="match"></div><div class="fb"></div>`;
      const box = card.querySelector(".match"), fb = card.querySelector(".fb");
      const check = () => {
        let right = 0, all = true;
        [...box.children].forEach((r, i) => {
          const v = r.querySelector("select").value; if (!v) { all = false; r.className = "mrow"; return; }
          const ok = v === rows[i][1]; right += ok; r.className = "mrow " + (ok ? "right" : "wrong");
        });
        const done = all && right === rows.length;
        fb.innerHTML = all ? `<div class="feedback ${done ? "good" : "bad"}"><b>${done ? "All correct!" : `${right} of ${rows.length} right.`}</b> ${done ? "A gyro is how the flying car's computer knows it's tilting." : "Fix the red ones."}</div>` : "";
        setNext(done);
      };
      rows.forEach(([job]) => {
        const r = document.createElement("div"); r.className = "mrow";
        r.innerHTML = `<span></span><select aria-label="Sensor"><option value="">Pick...</option>${opts.map((o) => `<option>${o}</option>`).join("")}</select>`;
        r.querySelector("span").textContent = job;
        r.querySelector("select").onchange = () => { E.Sound.play("click"); check(); };
        box.appendChild(r);
      });
      setNext(false);
    },

    // M1: a measurement is a number and a unit. Match each of the Archive's readings to the unit it needs.
    units(card) {
      const rows = T({
        cadet: [["How far away the shelf is", "meters"], ["How heavy Volt is", "kilograms"], ["How long Glitch waits by the door", "seconds"]],
        recruit: [["How far away a shelf is", "m"], ["How long an echo takes to come back", "ms"], ["How heavy Volt is", "kg"], ["How fast sound travels", "m/s"], ["How hard a thruster pushes", "N"]],
        operative: [["Distance to a shelf", "m"], ["An echo's round trip", "ms"], ["Volt's mass", "kg"], ["The speed of sound", "m/s"], ["A thruster's push", "N"], ["A maglev's speed on the city line", "km/h"]],
      });
      const NAMES = { m: "m (meters)", ms: "ms (milliseconds)", kg: "kg (kilograms)", "m/s": "m/s (meters per second)", N: "N (newtons)", "km/h": "km/h (kilometers per hour)", meters: "meters", kilograms: "kilograms", seconds: "seconds" };
      const opts = [...new Set(rows.map((r) => r[1]))].sort();
      card.innerHTML = `<h3></h3><p></p><div class="match"></div><div class="fb"></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Pick the right word", recruit: "Give each reading its unit", operative: "Match each quantity to its unit" });
      card.querySelector("p").textContent = T({ cadet: "Glitch's map needs a word after every number. Which word fits?", recruit: "Glitch's map needs a unit after every number. Which one fits each reading?", operative: "Every number on Glitch's map needs its unit. Pick the one that fits." });
      const box = card.querySelector(".match"), fb = card.querySelector(".fb");
      const check = () => {
        let right = 0, all = true;
        [...box.children].forEach((r, i) => {
          const v = r.querySelector("select").value; if (!v) { all = false; r.className = "mrow"; return; }
          const ok = v === rows[i][1]; right += ok; r.className = "mrow " + (ok ? "right" : "wrong");
        });
        const done = all && right === rows.length;
        const good = T({ cadet: "Every number has its word now.", recruit: "Every number on the map has its unit now.", operative: "Every quantity has its unit. Check the unit before you trust a reading." });
        fb.innerHTML = all ? `<div class="feedback ${done ? "good" : "bad"}"><b>${done ? "All correct!" : `${right} of ${rows.length} right.`}</b> ${done ? esc(good) : "Fix the red ones."}</div>` : "";
        setNext(done);
      };
      rows.forEach(([thing]) => {
        const r = document.createElement("div"); r.className = "mrow";
        r.innerHTML = `<span></span><select aria-label="Unit"><option value="">Pick...</option>${opts.map((o) => `<option value="${esc(o)}">${esc(NAMES[o] || o)}</option>`).join("")}</select>`;
        r.querySelector("span").textContent = thing;
        r.querySelector("select").onchange = () => { E.Sound.play("click"); check(); };
        box.appendChild(r);
      });
      setNext(false);
    },

    // E1 (electricity): a loop with a broken wire, a switch and a lamp. The lamp lights only when both gaps are closed
    // (power.js agrees: a gap or an open switch anywhere in a series loop stops the current everywhere)
    loop(card) {
      let fixed = false, on = false, lit = false;
      card.innerHTML = `<h3></h3><p></p>
        <svg viewBox="0 0 360 200" role="img" style="width:100%;max-width:520px;display:block;margin:6px auto;overflow:visible">
          <style>@keyframes lf { to { stroke-dashoffset: -24; } }</style>
          <circle class="lglow" cx="180" cy="170" r="70" fill="#ffd36b" opacity="0" style="filter:blur(18px)"/>
          <path d="M40 70 V30 H130 M160 30 H320 V75 M320 125 V170 H205 M155 170 H40 V130" stroke="#c9843a" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          <line class="lfix" x1="130" y1="30" x2="160" y2="30" stroke="#c9843a" stroke-width="6" stroke-linecap="round"/>
          <g class="lbreak"><circle cx="130" cy="30" r="5" fill="#c9843a"/><circle cx="160" cy="30" r="5" fill="#c9843a"/></g>
          <path class="lflow" d="M40 70 V30 H320 V170 H40 V130" stroke="#ffe28a" stroke-width="6" fill="none" stroke-dasharray="1 23" stroke-linecap="round" opacity="0"/>
          <rect x="22" y="70" width="36" height="60" rx="6" fill="#2e2d34" stroke="#8a8494" stroke-width="2"/>
          <rect x="33" y="64" width="14" height="7" rx="2" fill="#f46524"/>
          <text x="40" y="104" fill="#f2efe8" font-size="13" font-family="JetBrains Mono, monospace" font-weight="700" text-anchor="middle">12V</text>
          <circle cx="320" cy="75" r="5" fill="#efe6d6"/><circle cx="320" cy="125" r="5" fill="#efe6d6"/>
          <line class="lever" x1="320" y1="75" x2="320" y2="125" stroke="#efe6d6" stroke-width="5" stroke-linecap="round"/>
          <circle class="lbulb" cx="180" cy="170" r="24" fill="rgba(255,248,230,.12)" stroke="#d8cdb8" stroke-width="3"/>
          <path class="lfil" d="M156 170 H169 C169 153 191 153 191 170 H204" stroke="#9c8c72" stroke-width="2.5" fill="none"/>
          <text x="145" y="18" fill="#b9b3c2" font-size="12" font-family="JetBrains Mono, monospace" text-anchor="middle">wire</text>
          <text x="340" y="104" fill="#b9b3c2" font-size="12" font-family="JetBrains Mono, monospace" text-anchor="middle" transform="rotate(90 340 100)">switch</text>
        </svg>
        <div class="chips"></div><div class="fb"></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Light the lamp", recruit: "Close the loop", operative: "Close the circuit" });
      card.querySelector("p").textContent = T({ cadet: "This loop has a broken wire and a switch. Fix it so the lamp lights!", recruit: "Torque's loop has a broken wire and a switch. Make the loop complete so the lamp lights.", operative: "This series loop has a broken wire and an open switch. Complete the path." });
      const svg = card.querySelector("svg"), chips = card.querySelector(".chips"), fb = card.querySelector(".fb");
      svg.setAttribute("aria-label", T({ cadet: "A battery, a broken wire, a switch and a lamp in a loop.", recruit: "A loop: the battery, a broken wire, a switch and a lamp.", operative: "A series loop: battery, broken wire, switch, lamp." }));
      const mk = (tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("data-tip", tip); b.onclick = fn; chips.appendChild(b); return b; };
      const wire = mk("Fix the broken wire, or break it again.", () => { fixed = !fixed; E.Sound.play("click"); draw(); });
      const sw = mk("Flip the switch on or off.", () => { on = !on; E.Sound.play("click"); draw(); });
      mk("What happens if a wire goes straight from the battery back to the battery?", () => {
        E.Sound.play("click");
        fb.innerHTML = `<div class="feedback bad"><b>${esc(T({ cadet: "Stop!", recruit: "Torque: Stop! That's a short circuit.", operative: "Torque: Short circuit." }))}</b> ${esc(T({ cadet: "That's a short circuit. Nothing slows the current, so the wire gets hot. Torque takes it off right away.", recruit: "Nothing in that wire slows the current down, so it gets hot and damages the battery. I took it off before it could.", operative: "Nothing limits the current through that wire: it overheats and damages the battery. Removed before it could." }))}</div>`;
      }).textContent = T({ cadet: "Wire across the battery?", recruit: "Wire straight across the battery?", operative: "Short the battery?" });
      function draw() {
        lit = lit || (fixed && on);
        const glow = fixed && on;
        wire.textContent = fixed ? T({ cadet: "Wire: fixed ✓", recruit: "Wire: fixed ✓", operative: "Wire: fixed ✓" }) : T({ cadet: "Fix the wire", recruit: "Fix the broken wire", operative: "Repair the wire" });
        sw.textContent = on ? T({ cadet: "Switch: on", recruit: "Switch: on (closed)", operative: "Switch: closed" }) : T({ cadet: "Switch: off", recruit: "Switch: off (open)", operative: "Switch: open" });
        wire.setAttribute("aria-pressed", fixed); sw.setAttribute("aria-pressed", on);
        svg.querySelector(".lfix").style.display = fixed ? "" : "none";
        svg.querySelector(".lever").setAttribute("transform", on ? "" : "rotate(-35 320 75)");
        svg.querySelector(".lglow").setAttribute("opacity", glow ? ".55" : "0");
        svg.querySelector(".lbulb").setAttribute("fill", glow ? "#fff3c4" : "rgba(255,248,230,.12)");
        svg.querySelector(".lfil").setAttribute("stroke", glow ? "#fff" : "#9c8c72");
        const flow = svg.querySelector(".lflow"); flow.setAttribute("opacity", glow ? ".95" : "0"); flow.style.animation = glow && !E.RM ? "lf .6s linear infinite" : "none";
        const say = glow
          ? ["good", T({ cadet: "It lights!", recruit: "A closed loop!", operative: "Circuit closed." }), T({ cadet: "Now the electricity can go all the way around: out of the battery, through the lamp and back.", recruit: "Current flows out of the battery, through the lamp and back. The lamp lights.", operative: "With the path complete, current flows through the lamp and it lights." })]
          : !fixed && !on ? ["bad", T({ cadet: "Still dark.", recruit: "Two gaps.", operative: "Two open points." }), T({ cadet: "The broken wire and the switch both make gaps. Nothing can flow.", recruit: "The broken wire and the open switch both leave gaps, so no current flows.", operative: "Both the break and the open switch interrupt the path: zero current." })]
          : !fixed ? ["bad", T({ cadet: "Still dark.", recruit: "Still a gap.", operative: "Still open." }), T({ cadet: "The switch is on, but the broken wire still makes a gap.", recruit: "The switch is closed, but the broken wire still leaves a gap, so the current stops all the way around.", operative: "One break anywhere in a series loop stops the current everywhere." })]
          : ["bad", T({ cadet: "Still dark.", recruit: "Still a gap.", operative: "Still open." }), T({ cadet: "The wire is fixed, but the switch is off. Off makes a gap.", recruit: "The wire is fixed, but the open switch is a gap. Turn it on to close the loop.", operative: "The open switch still interrupts the path." })];
        fb.innerHTML = `<div class="feedback ${say[0]}"><b>${esc(say[1])}</b> ${esc(say[2])}</div>`;
        setNext(lit);
      }
      draw();
    },

    // E2 (series and parallel): three of June's bulbs, in a row or each on its own branch, with one cracked or none.
    // What lights comes from power.js's solve, so the simulator can't say anything the model doesn't.
    strings(card) {
      const P = window.Power, VIS = ["bright", "dim", "veryDim"], WORD = { bright: "bright", dim: "dim", veryDim: "very dim", tooDim: "too dim to see", off: "dark", broken: "cracked" };
      let par = false, crack = 0;
      const seen = new Set();
      card.innerHTML = `<h3></h3><p></p><svg viewBox="0 0 360 210" role="img" style="width:100%;max-width:520px;display:block;margin:6px auto;overflow:visible"></svg><div class="chips" data-row="wiring"></div><div class="chips" data-row="crack" style="margin-top:6px"></div><div class="fb"></div>`;
      card.querySelector("h3").textContent = T({ cadet: "In a row, or each its own path?", recruit: "Series or parallel?", operative: "Series or parallel?" });
      card.querySelector("p").textContent = T({ cadet: "Hook up three bulbs two ways. Crack one each way and see what happens!", recruit: "Wire three of June's bulbs in series, then in parallel. Crack a bulb each way and watch the others.", operative: "Compare a series string and parallel branches, each with one bulb failed open." });
      const svg = card.querySelector("svg"), wiringRow = card.querySelector('[data-row="wiring"]'), crackRow = card.querySelector('[data-row="crack"]'), fb = card.querySelector(".fb");
      svg.setAttribute("aria-label", T({ cadet: "A battery and three bulbs.", recruit: "A battery and three bulbs, wired in series or in parallel.", operative: "A 12 V battery and three 12 V, 1 W bulbs." }));
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); (parent || svg).appendChild(e); return e; };
      const chip = (row, text, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); fn(); draw(); }; row.appendChild(b); return b; };
      const ser = chip(wiringRow, T({ cadet: "In a row", recruit: "Series (one path)", operative: "Series" }), "Put the three bulbs one after another on a single path.", () => (par = false));
      const pal = chip(wiringRow, T({ cadet: "Each its own path", recruit: "Parallel (a path each)", operative: "Parallel" }), "Give each bulb its own branch from the battery and back.", () => (par = true));
      const cracks = [0, 1, 2, 3].map((k) => chip(crackRow, k ? `${T({ cadet: "Crack bulb", recruit: "Crack bulb", operative: "Fail bulb" })} ${k}` : T({ cadet: "No crack", recruit: "No cracked bulb", operative: "No failure" }), k ? `Crack bulb ${k} and see which bulbs stay on.` : "Use three good bulbs.", () => (crack = k)));
      function bulb(x, y, state, n) {
        const on = VIS.includes(state), g = sv("g", {});
        if (on) sv("circle", { cx: x, cy: y, r: 40, fill: "#ffd36b", opacity: { bright: 0.55, dim: 0.3, veryDim: 0.14 }[state], style: "filter:blur(10px)" }, g);
        sv("circle", { cx: x, cy: y, r: 16, fill: state === "bright" ? "#fff3c4" : state === "dim" ? "rgba(255,214,120,.6)" : state === "veryDim" ? "rgba(255,170,90,.35)" : state === "broken" ? "#3a3530" : "rgba(255,248,230,.12)", stroke: "#d8cdb8", "stroke-width": 2.5 }, g);
        sv("path", { d: state === "broken" ? `M${x - 16} ${y} H${x - 7} C${x - 7} ${y - 9} ${x - 2} ${y - 10} ${x - 1} ${y - 8} M${x + 3} ${y - 9} C${x + 6} ${y - 9} ${x + 7} ${y - 5} ${x + 7} ${y} H${x + 16}` : `M${x - 16} ${y} H${x - 7} C${x - 7} ${y - 11} ${x + 7} ${y - 11} ${x + 7} ${y} H${x + 16}`, stroke: state === "bright" ? "#fff" : on ? "#ffd36b" : "#9c8c72", "stroke-width": 2, fill: "none" }, g);
        if (state === "broken") sv("path", { d: `M${x - 9} ${y - 12} L${x - 2} ${y - 3} L${x - 6} ${y + 3} L${x + 4} ${y + 12}`, stroke: "#ff6b6b", "stroke-width": 2.5, fill: "none" }, g);
        const t = sv("text", { x, y: y + 34, fill: "#b9b3c2", "font-size": 12, "font-family": "JetBrains Mono, monospace", "text-anchor": "middle" }, g); t.textContent = String(n);
      }
      function draw() {
        const bulbs = [1, 2, 3].map((k) => ({ ...P.PARTS.stringBulb, id: "b" + k, broken: k === crack }));
        const s = P.solve({ v: 12, net: par ? P.parallel(...bulbs) : P.series(...bulbs) }), st = s.parts.map((q) => q.state);
        const lit = st.filter((x) => VIS.includes(x)).length;
        seen.add((par ? "p" : "s") + (crack ? "c" : ""));
        ser.setAttribute("aria-pressed", !par); pal.setAttribute("aria-pressed", par); cracks.forEach((b, k) => b.setAttribute("aria-pressed", k === crack));
        svg.innerHTML = "";
        const wire = (d) => sv("path", { d, stroke: "#c9843a", "stroke-width": 5, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
        const xs = par ? [130, 220, 310] : [110, 180, 250];
        if (par) { wire("M40 80 V30 H310 M40 140 V180 H310"); xs.forEach((x) => wire(`M${x} 30 V180`)); } else wire("M40 80 V30 H320 V180 H40 V140");
        sv("rect", { x: 22, y: 80, width: 36, height: 60, rx: 6, fill: "#2e2d34", stroke: "#8a8494", "stroke-width": 2 });
        sv("rect", { x: 33, y: 74, width: 14, height: 7, rx: 2, fill: "#f46524" });
        const bt = sv("text", { x: 40, y: 114, fill: "#f2efe8", "font-size": 13, "font-family": "JetBrains Mono, monospace", "font-weight": 700, "text-anchor": "middle" }); bt.textContent = "12V";
        xs.forEach((x, i) => bulb(x, par ? 105 : 30, st[i], i + 1));
        const word = WORD[st.find((x) => x !== "broken")] || "dark";
        const say = !par
          ? crack ? ["bad", T({ cadet: "All dark!", recruit: "All 3 are dark.", operative: "Zero current." }), T({ cadet: `Bulb ${crack} breaks the only loop, so nothing can flow.`, recruit: `Bulb ${crack} is on the only path. Cracked, it breaks the loop, so the current stops and every bulb goes dark.`, operative: `Bulb ${crack} opens the only path, so no current flows anywhere.` })]
            : ["bad", T({ cadet: `All 3 glow, but ${word}.`, recruit: `All 3 light, but ${word}.`, operative: `All 3 lit, ${word}.` }), T({ cadet: "They share the battery's push, so each gets a little.", recruit: `They share the battery's 12 V push: ${s.parts[0].v.toFixed(0)} V each.`, operative: `${s.parts[0].v.toFixed(0)} V each, ${s.current.toFixed(3)} A through all three: 1/9 of each bulb's rated power.` })]
          : crack ? ["good", T({ cadet: "Only one is dark!", recruit: `${lit} of 3 stay bright.`, operative: `${lit} of 3 at full power.` }), T({ cadet: `Bulb ${crack} is dark, but the others have their own paths.`, recruit: `Only bulb ${crack}'s branch is broken. The others have their own paths and still get the full 12 V.`, operative: `Only bulb ${crack}'s branch is open. The battery now gives ${s.current.toFixed(3)} A for the two good branches.` })]
            : ["good", T({ cadet: "All 3 are bright!", recruit: "All 3 are bright.", operative: "All 3 at full power." }), T({ cadet: "Each bulb gets the battery's whole push.", recruit: "Each bulb has its own path and gets the full 12 V push.", operative: `Each branch gets 12 V. The battery gives the sum: ${s.current.toFixed(2)} A, three times one bulb's current.` })];
        const more = seen.has("sc") && seen.has("pc") ? "" : ` <i>${esc(T({ cadet: "Now crack a bulb the other way!", recruit: "Try a cracked bulb both ways.", operative: "Test a failure in both layouts." }))}</i>`;
        fb.innerHTML = `<div class="feedback ${say[0]}"><b>${esc(say[1])}</b> ${esc(say[2])}${more}</div>`;
        setNext(seen.has("sc") && seen.has("pc"));
      }
      draw();
    },

    ohm(card) {
      const P = window.Power, VOLTS = [3, 6, 12], OHMS = [300, 600, 1200], MAX = 0.04; // the meter's full scale: 12 V ÷ 300 Ω
      const BAND = ["#1b1b1b", "#7a4a26", "#d0302a", "#f07a1a", "#f2d21b", "#2f9e4a", "#2f6fdc", "#8a4fd0", "#8a8a8a", "#f4f1ea"];
      let v = 6, r = 600, prev = null, moved = null;
      const seen = new Set();
      card.innerHTML = `<h3></h3><p></p><svg viewBox="0 0 360 200" role="img" style="width:100%;max-width:520px;display:block;margin:6px auto;overflow:visible"></svg><div class="lbl"></div><div class="chips" data-row="v"></div><div class="lbl" style="margin-top:8px"></div><div class="chips" data-row="r"></div><div class="fb"></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Push and slow", recruit: "Volts, amps and ohms", operative: "Ohm's law" });
      card.querySelector("p").textContent = T({ cadet: "Change the push and the slowing. Watch how much flows!", recruit: "Change the battery's push (volts) and the resistor (ohms). Watch the current (amps) on Torque's meter.", operative: "Vary V and R and read the current on Torque's meter." });
      const [lv, lr] = card.querySelectorAll(".lbl");
      lv.textContent = T({ cadet: "Push (the battery)", recruit: "Battery (volts)", operative: "Voltage, V" });
      lr.textContent = T({ cadet: "Slowing (the resistor)", recruit: "Resistor (ohms)", operative: "Resistance, R" });
      const svg = card.querySelector("svg"), vRow = card.querySelector('[data-row="v"]'), rRow = card.querySelector('[data-row="r"]'), fb = card.querySelector(".fb");
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); (parent || svg).appendChild(e); return e; };
      const ohms = (x) => `${x.toLocaleString("en-US")} Ω`;
      const chip = (row, text, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); fn(); draw(); }; row.appendChild(b); return b; };
      const vBtns = VOLTS.map((x) => chip(vRow, `${x} V`, `Use a ${x} V battery.`, () => { if (x !== v) { prev = { v, r }; moved = "v"; v = x; seen.add("v"); } }));
      const rBtns = OHMS.map((x) => chip(rRow, ohms(x), `Use the ${ohms(x)} resistor.`, () => { if (x !== r) { prev = { v, r }; moved = "r"; r = x; seen.add("r"); } }));
      const cur = (vv, rr) => P.solve({ v: vv, net: P.series(P.part.res(rr, "r")) }).current;
      const mA = (i) => `${+(i * 1000).toFixed(1)} mA`;
      function draw() {
        const i = cur(v, r);
        vBtns.forEach((b, k) => b.setAttribute("aria-pressed", VOLTS[k] === v)); rBtns.forEach((b, k) => b.setAttribute("aria-pressed", OHMS[k] === r));
        svg.setAttribute("aria-label", T({ cadet: `A ${v} volt battery and a resistor.`, recruit: `A ${v} V battery and a ${ohms(r)} resistor in a loop: ${mA(i)} flows.`, operative: `${v} V across ${ohms(r)}: I = ${mA(i)}.` }));
        svg.innerHTML = "";
        sv("path", { d: "M40 70 V30 H320 V170 H40 V130", stroke: "#c9843a", "stroke-width": 5, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
        sv("rect", { x: 22, y: 70, width: 36, height: 60, rx: 6, fill: "#2e2d34", stroke: "#8a8494", "stroke-width": 2 });
        sv("rect", { x: 33, y: 64, width: 14, height: 7, rx: 2, fill: "#f46524" });
        const bt = sv("text", { x: 40, y: 104, fill: "#f2efe8", "font-size": 13, "font-family": "JetBrains Mono, monospace", "font-weight": 700, "text-anchor": "middle" }); bt.textContent = `${v}V`;
        // the resistor, with its real color bands
        sv("rect", { x: 148, y: 20, width: 64, height: 20, rx: 8, fill: "#d9c49a", stroke: "#8a7a5a", "stroke-width": 1.5 });
        P.bands(r).forEach((d, k) => sv("rect", { x: 160 + k * 10, y: 20, width: 6, height: 20, fill: BAND[d] }));
        sv("rect", { x: 196, y: 20, width: 6, height: 20, fill: "#c9a227" });
        const rt = sv("text", { x: 180, y: 12, fill: "#f2e6d2", "font-size": 13, "font-family": "JetBrains Mono, monospace", "font-weight": 700, "text-anchor": "middle" }); rt.textContent = ohms(r);
        // Torque's meter: how much current flows
        sv("circle", { cx: 320, cy: 100, r: 24, fill: "#1f1d24", stroke: "#f7b733", "stroke-width": 2.5 });
        const mt = sv("text", { x: 320, y: 104, fill: "#f7b733", "font-size": 11, "font-family": "JetBrains Mono, monospace", "font-weight": 700, "text-anchor": "middle" }); mt.textContent = T({ cadet: "flow", recruit: mA(i), operative: mA(i) });
        sv("rect", { x: 90, y: 92, width: 180, height: 16, rx: 8, fill: "#2e2d34", stroke: "#5a5462" });
        sv("rect", { x: 90, y: 92, width: Math.max(8, (180 * i) / MAX), height: 16, rx: 8, fill: "#f7b733" });
        const bl = sv("text", { x: 180, y: 84, fill: "#b9b3c2", "font-size": 12, "font-family": "JetBrains Mono, monospace", "text-anchor": "middle" }); bl.textContent = T({ cadet: "how much flows", recruit: "current", operative: "I" });
        // what changed, and what it did
        const was = prev ? cur(prev.v, prev.r) : null;
        let say;
        if (!moved) say = ["", T({ cadet: "A little push and some slowing.", recruit: `${v} V ÷ ${ohms(r)} = ${mA(i)}.`, operative: `I = ${v} V ÷ ${ohms(r)} = ${mA(i)}.` }), ""];
        else if (moved === "v") { const up = v > prev.v; say = [up ? "good" : "bad", T(up ? { cadet: "More push, more flow!", recruit: "More volts, more current.", operative: "I rises with V." } : { cadet: "Less push, less flow.", recruit: "Fewer volts, less current.", operative: "I falls with V." }), T({ cadet: "The resistor didn't change. Only the push did.", recruit: `${prev.v} V → ${v} V took the current from ${mA(was)} to ${mA(i)}.`, operative: `V × ${+(v / prev.v).toFixed(2)}, so I × ${+(v / prev.v).toFixed(2)}: ${mA(was)} → ${mA(i)}.` })]; }
        else { const up = r > prev.r; say = [up ? "bad" : "good", T(up ? { cadet: "More slowing, less flow.", recruit: "More ohms, less current.", operative: "I falls as R rises." } : { cadet: "Less slowing, more flow!", recruit: "Fewer ohms, more current.", operative: "I rises as R falls." }), T({ cadet: "The battery didn't change. Only the resistor did.", recruit: `${ohms(prev.r)} → ${ohms(r)} took the current from ${mA(was)} to ${mA(i)}.`, operative: `R × ${+(r / prev.r).toFixed(2)}, so I ÷ ${+(r / prev.r).toFixed(2)}: ${mA(was)} → ${mA(i)}.` })]; }
        const both = seen.has("v") && seen.has("r");
        const more = both ? "" : ` <i>${esc(T(!seen.size ? { cadet: "Try a different push or a different resistor.", recruit: "Change the volts or the ohms, one at a time.", operative: "Vary V, then R." } : seen.has("v") ? { cadet: "Now change the resistor!", recruit: "Now change the resistor.", operative: "Now vary R." } : { cadet: "Now change the battery!", recruit: "Now change the battery.", operative: "Now vary V." }))}</i>`;
        fb.innerHTML = `<div class="feedback ${say[0]}"><b>${esc(say[1])}</b> ${esc(say[2])}${more}</div>`;
        setNext(both);
      }
      draw();
    },

    // E5 (solar panels): one panel on the hidden rooftop through a whole autumn day. Every number is power.js's
    // panelPower and energy (the Power Lab's rooftop model), and sunsky.js draws the sky and the roof.
    solar(card) {
      const P = window.Power, SK = window.SunSky, TILTS = [0, 35, 60, 90], FACES = [90, 180, 270], rad = Math.PI / 180;
      const FW = { 90: { cadet: "east", recruit: "east", operative: "E" }, 180: { cadet: "south", recruit: "south", operative: "S" }, 270: { cadet: "west", recruit: "west", operative: "W" } };
      const name = (t, f) => (t === 0 ? "Flat" : T({ cadet: `${t}°, ${FW[f].cadet}`, recruit: `${t}°, ${FW[f].recruit}`, operative: `${FW[f].operative} ${t}°` }));
      const fmtW = (w) => `${w >= 10 ? Math.round(w) : +w.toFixed(1)} W`;
      let tilt = 0, face = 180, hour = 7, timeMoved = false, anim = 0;
      const seen = new Set(), ghosts = [];
      card.innerHTML = `<h3></h3><p></p><svg class="solsim" role="img"></svg>
        <div class="solgrid"><div>
          <div class="slider"><div class="row"><span></span><b></b></div><input type="range" min="6" max="18" step="0.25"></div>
          <div class="chips" data-row="play" style="margin-top:6px"></div>
          <div class="lbl"></div><div class="chips" data-row="tilt"></div>
          <div class="lbl"></div><div class="chips" data-row="face"></div>
        </div><svg class="solday" viewBox="0 0 480 192" role="img"></svg></div><div class="fb"><div class="feedback"></div></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Follow the sun", recruit: "Follow the sun", operative: "A panel through the day" });
      card.querySelector("p").textContent = T({ cadet: "Tilt the panel, turn it, and move the clock. Watch how much power it makes!", recruit: "Tilt and turn Torque's test panel, then move the clock from sunrise to sunset. Watch its watts, and the day's total in watt-hours.", operative: "Set the tilt and azimuth, then sweep the day: power now, and energy over 6:00–18:00." });
      const svg = card.querySelector(".solsim"), day = card.querySelector(".solday"), range = card.querySelector("input"), fb = card.querySelector(".fb .feedback"); // one box, updated in place: it would pop on every frame of the day otherwise
      const [timeName, timeVal] = card.querySelectorAll(".slider .row > *"), [lt, lf] = card.querySelectorAll(".solgrid .lbl");
      timeName.textContent = T({ cadet: "Time of day", recruit: "Time of day", operative: "Time" });
      lt.textContent = T({ cadet: "Tilt", recruit: "Tilt (from flat)", operative: "Tilt" }); lf.textContent = T({ cadet: "Point it", recruit: "Faces", operative: "Azimuth" });
      range.setAttribute("aria-label", "Time of day"); range.setAttribute("data-tip", "Drag to move the sun across the sky, from sunrise at 6:00 to sunset at 18:00.");
      day.setAttribute("aria-label", T({ cadet: "A graph of the panel's power through the day.", recruit: "A graph of the panel's watts from 6:00 to 18:00.", operative: "Power against time, 6:00 to 18:00." }));
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
      // the scene: the sky looking south, and the panel alone on the hidden rooftop
      const W = 480, BAND = 118, PITCH = 30, WIN = { e0: -3.2, e1: 3.2, n0: SK.ROOF.n0, n1: -2.6 }, SPOT = [0, -4.6];
      const V0 = SK.view({ x: 0, y: 0, w: W, ...WIN, pitch: PITCH }), nearY = BAND + SK.WALL * Math.cos(PITCH * rad) * V0.s + V0.height, H = Math.round(nearY + 8);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const clip = sv("clipPath", { id: "solsim-clip" }, sv("defs", {}, svg)); sv("rect", { x: 0, y: 0, width: W, height: H, rx: 10 }, clip);
      const root = sv("g", { "clip-path": "url(#solsim-clip)" }, svg);
      const band = SK.band(root, { x: 0, y: 0, w: W, h: BAND, words: T, labels: "few" });
      sv("rect", { x: 0, y: BAND, width: W, height: H - BAND, fill: "#16131a" }, root);
      const roof = SK.roof(root, { x: 0, y: nearY, w: W, window: WIN, pitch: PITCH });
      root.appendChild(band.aimLayer);
      const box = sv("g", { class: "solread" }, root); // Torque's meter, small, in the roof's corner
      sv("rect", { x: 10, y: H - 58, width: 112, height: 48, rx: 9 }, box);
      sv("text", { x: 66, y: H - 44, class: "t" }, box).textContent = T({ cadet: "POWER NOW", recruit: "POWER NOW", operative: "P" });
      const big = sv("text", { x: 66, y: H - 22, class: "v" }, box);
      // chips
      const chip = (row, text, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); fn(); draw(); }; card.querySelector(`[data-row="${row}"]`).appendChild(b); return b; };
      const remember = () => { const k = `${tilt}-${tilt ? face : 0}`; if (!ghosts.some((g) => g.k === k)) ghosts.unshift({ k, tilt, face }); ghosts.length = Math.min(ghosts.length, 3); };
      const tBtns = TILTS.map((t) => chip("tilt", T(t === 0 ? { cadet: "Flat", recruit: "Flat 0°", operative: "0°" } : t === 90 ? { cadet: "Straight up", recruit: "Upright 90°", operative: "90°" } : { cadet: `${t}°`, recruit: `${t}°`, operative: `${t}°` }), t === 0 ? "Lay the panel flat, facing straight up." : t === 90 ? "Stand the panel straight up (90°)." : `Tilt the panel up ${t}° from flat.`, () => { if (t !== tilt) { remember(); tilt = t; } }));
      const fBtns = FACES.map((f) => chip("face", T({ cadet: { 90: "East", 180: "South", 270: "West" }[f], recruit: { 90: "East", 180: "South", 270: "West" }[f], operative: { 90: "East 90°", 180: "South 180°", 270: "West 270°" }[f] }), `Turn the panel to face ${{ 90: "east, toward the sunrise", 180: "south", 270: "west, toward the sunset" }[f]}.`, () => { if (f !== face) { if (tilt) remember(); face = f; } }));
      const play = chip("play", "", "Play the whole day, from sunrise to sunset.", () => {
        if (anim) { cancelAnimationFrame(anim); anim = 0; return; }
        if (hour >= 18) hour = 6;
        timeMoved = true;
        const from = hour, secs = ((18 - from) / 12) * 9, t0 = performance.now(); let last = -1;
        const tick = (now) => {
          if (!card.isConnected) return;
          const k = Math.min(1, (now - t0) / 1000 / secs), h = from + (18 - from) * k, shown = E.RM ? Math.floor(h) : Math.round(h * 4) / 4;
          if (shown !== last) { last = shown; hour = Math.min(18, shown); draw(); }
          if (k < 1) anim = requestAnimationFrame(tick); else { anim = 0; hour = 18; draw(); }
        };
        anim = requestAnimationFrame(tick);
      });
      range.oninput = () => { if (anim) { cancelAnimationFrame(anim); anim = 0; } hour = +range.value; timeMoved = true; draw(); };
      // the day graph: this panel's watts from sunrise to sunset, and up to three earlier setups to compare
      const X = (h) => 46 + ((h - 6) / 12) * 418, Y = (w) => 124 - (w / 100) * 88;
      const curve = (p) => { const pts = []; for (let h = 6; h <= 18.001; h += 0.125) pts.push([X(h), Y(P.panelPower(p, h, 0))]); return pts; };
      const line = (pts) => pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
      function graph(p, w, total) {
        day.innerHTML = "";
        sv("rect", { x: 0, y: 0, width: 480, height: 192, rx: 10, class: "gbg" }, day);
        [0, 50, 100].forEach((v) => { sv("line", { x1: X(6), y1: Y(v), x2: X(18), y2: Y(v), class: "ggrid" }, day); if (tier !== "cadet") sv("text", { x: X(6) - 6, y: Y(v) + 4, class: "gy" }, day).textContent = v + (v === 100 ? " W" : ""); });
        [6, 9, 12, 15, 18].forEach((h) => (sv("text", { x: Math.min(X(h), 452), y: 142, class: "gx" }, day).textContent = h === 12 ? "noon" : `${h}:00`));
        sv("text", { x: 14, y: 18, class: "gt" }, day).textContent = T({ cadet: "Power all day", recruit: "Watts through the day", operative: "P(t), 6:00–18:00" });
        ghosts.forEach((g, i) => sv("path", { d: line(curve({ tilt: g.tilt, face: g.face })), class: "ghost g" + i }, day));
        const c = curve(p), upTo = c.filter((q) => q[0] <= X(hour) + 0.01);
        if (upTo.length > 1) sv("path", { d: line(upTo) + ` L${upTo[upTo.length - 1][0].toFixed(1)} ${Y(0)} L${X(6)} ${Y(0)} Z`, class: "garea" }, day);
        sv("path", { d: line(c), class: "gnow" }, day);
        sv("line", { x1: X(hour), y1: Y(0), x2: X(hour), y2: Y(100) - 4, class: "gmark" }, day);
        sv("circle", { cx: X(hour), cy: Y(w), r: 5, class: "gdot" }, day);
        // the legend: this setup's day total first, then the earlier ones
        const items = [[name(tilt, face), total, "now"], ...ghosts.map((g, i) => [name(g.tilt, g.face), P.energy([{ tilt: g.tilt, face: g.face }], 6, 18, 0), "g" + i])];
        let x = 14, y = 164;
        items.forEach(([n, wh, cls]) => {
          const text = `${n}: ${Math.round(wh)} Wh`, wide = text.length * 6.6; // 11 px mono: about 6.6 px a letter (the card may not be laid out yet)
          if (x + wide > 468) { x = 14; y += 18; }
          sv("text", { x, y, class: "gl " + cls }, day).textContent = text;
          x += wide + 16;
        });
        sv("text", { x: 466, y: 18, class: "gt end" }, day).textContent = T({ cadet: `All day: ${Math.round(total)} watt-hours`, recruit: `Whole day: ${Math.round(total)} Wh`, operative: `E = ${Math.round(total)} Wh` });
      }
      function draw() {
        const p = { tilt, face }, w = P.panelPower(p, hour, 0), s = P.sun(hour), total = P.energy([p], 6, 18, 0);
        if (tilt) seen.add(face);
        tBtns.forEach((b, k) => b.setAttribute("aria-pressed", TILTS[k] === tilt)); fBtns.forEach((b, k) => b.setAttribute("aria-pressed", FACES[k] === face));
        play.textContent = anim ? T({ cadet: "❚❚ Stop", recruit: "❚❚ Pause", operative: "❚❚ Pause" }) : T({ cadet: "▶ Play the day", recruit: "▶ Play the day", operative: "▶ Sweep the day" });
        range.value = hour; timeVal.textContent = SK.clock(hour);
        band.set(hour, 0);
        band.aims([{ tilt, face, label: T({ cadet: "panel", recruit: "the panel faces here", operative: "normal" }) }], true);
        roof.set(hour, 0, [{ e: SPOT[0], n: SPOT[1], tilt, face, lit: w / 100, glint: s.up && P.facing(p, hour) >= 0.9 }]);
        big.textContent = T({ cadet: w >= 50 ? "Lots!" : w >= 10 ? "Some" : w > 0 ? "A little" : "None", recruit: fmtW(w), operative: fmtW(w) });
        svg.setAttribute("aria-label", `${SK.clock(hour)}: ${name(tilt, face).toLowerCase()}, ${fmtW(w)}.`);
        graph(p, w, total);
        // what's happening now
        const f = P.facing(p, hour), deg = Math.round(Math.acos(Math.max(-1, Math.min(1, f))) / rad), el = Math.round(s.el), where = { 90: "east", 135: "southeast", 180: "south", 225: "southwest", 270: "west" }[Math.round(s.az / 45) * 45] || "south";
        const now = !s.up
          ? T(hour < 12 ? { cadet: `At ${SK.clock(hour)} the sun is just coming up, so there is no power yet.`, recruit: `At ${SK.clock(hour)} the sun is just rising: no power yet.`, operative: `t = ${SK.clock(hour)}: sunrise, el 0°, P = 0.` } : { cadet: `At ${SK.clock(hour)} the sun has gone down, so there is no more power today.`, recruit: `At ${SK.clock(hour)} the sun has set: no more power today.`, operative: `t = ${SK.clock(hour)}: sunset, el 0°, P = 0.` })
          : T({
              cadet: `At ${SK.clock(hour)} the sun is ${el < 20 ? "low" : "high"} in the ${where}. ${deg >= 90 ? "The sun is behind the panel, so it makes 0 watts." : `The panel makes ${Math.round(w)} watts.`}`,
              recruit: `At ${SK.clock(hour)} the sun is ${el}° up in the ${where}. ${tilt === 0 ? "Lying flat, the panel faces straight up" : `The panel faces ${T(FW[face])}, tilted ${tilt}°`}: ${deg >= 90 ? "the sun is behind it" : `${deg}° away from the sun`}, so it makes ${fmtW(w)}.${el < P.LOW_SUN ? " The sun is low, so its light is weaker too." : ""}`,
              operative: `t = ${SK.clock(hour)}: sun az ${Math.round(s.az)}°, el ${el}°. θ = ${deg}°, cos θ = ${f.toFixed(2)}${f <= 0 ? " (the sun is behind it)" : ""}${el < P.LOW_SUN ? `, low-sun factor ${(s.el / P.LOW_SUN).toFixed(2)}` : ""}: P = ${fmtW(w)}.`,
            });
        const missing = FACES.filter((x) => !seen.has(x));
        const more = tilt === 0 && !seen.size ? T({ cadet: "Tilt it up, then point it different ways!", recruit: "Lying flat, turning it changes nothing. Tilt it up, then try east, south and west.", operative: "Flat, azimuth doesn't matter. Tilt it, then compare E, S and W." })
          : missing.length ? T({ cadet: `Now point it ${missing.map((x) => FW[x].cadet).join(" and ")}.`, recruit: `Now try facing ${missing.map((x) => FW[x].recruit).join(" and ")}.`, operative: `Now try ${missing.map((x) => FW[x].operative).join(" and ")}.` })
          : !timeMoved ? T({ cadet: "Now move the clock, or play the day!", recruit: "Now drag the time, or play the whole day.", operative: "Now sweep the time." })
          : T({ cadet: "Which way gets the most all day? Look at the totals.", recruit: "Compare the day totals under the graph: which setup collects the most?", operative: "Compare E across the setups under the graph." });
        fb.className = "feedback" + (w >= 50 ? " good" : ""); fb.innerHTML = `<b>${esc(fmtW(w))}</b> ${esc(now)} <i>${esc(more)}</i>`;
        setNext(seen.size === 3 && timeMoved);
      }
      draw();
    },

    // E4 (batteries): tonight's battery. Pick a battery and what stays on, and June's chalk log traces the night from
    // 18:00 to sunrise. Every number is power.js's night (the Power Lab's night mission); batterylog.js draws it.
    battery(card) {
      const P = window.Power, BL = window.BatteryLog, DEV = P.DEVICES, WH = P.BATTERIES.map((b) => b.v * b.ah);
      const num = (x) => Math.round(x).toLocaleString("en-US"), hrs = (h) => String(+h.toFixed(1));
      const low = (s) => (/^(Volt|Glitch)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)), the = (s) => (/^(Volt|Glitch)\b/.test(s) ? s : "the " + low(s)), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
      const SHORT = [{ cadet: "Small", recruit: "84 Wh", operative: "84 Wh" }, { cadet: "Big", recruit: "600 Wh", operative: "600 Wh" }, { cadet: "Two big", recruit: "1,200 Wh", operative: "1,200 Wh" }];
      const counts = { lamp: 4, string: 1, charger: 1, radio: 1, heater: 1, computer: 0 }; // the story's night: everything Torque fears is on
      let bat = 1, anim = 0, layout = "", lasted = false, wentDark = false;
      const bats = new Set([bat]), ghosts = []; // earlier setups, newest first
      card.innerHTML = `<h3></h3><p></p><svg class="batsim" role="img"></svg><div class="batleg" aria-live="polite"></div>
        <div class="batgrid"><div><div class="lbl"></div><div class="chips" data-row="bat"></div></div>
        <div><div class="lbl"></div><div class="chips" data-row="lamp"></div><div class="lbl"></div><div class="chips" data-row="dev"></div></div></div>
        <div class="fb"><div class="feedback"></div></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Tonight's battery", recruit: "Tonight's battery", operative: "Budget the night" });
      card.querySelector("p").textContent = T({ cadet: "Pick a battery and what stays on. Will the lights last until the sun comes up?", recruit: "Pick a battery and switch things on or off. June's log draws the night, from 18:00 to sunrise at 6:00.", operative: "Choose the battery and the load. June's log tracks the charge from 18:00 to sunrise at 6:00." });
      const [lb, ll, ld] = card.querySelectorAll(".batgrid .lbl");
      lb.textContent = T({ cadet: "Battery", recruit: "Battery", operative: "Battery (12 V)" });
      ll.textContent = T({ cadet: "Lamps (3 W each)", recruit: "Emergency lamps · 3 W each", operative: "Emergency lamps · 3 W each" });
      ld.textContent = T({ cadet: "Also on", recruit: "Also switched on", operative: "Other loads" });
      const svg = card.querySelector(".batsim"), leg = card.querySelector(".batleg"), fb = card.querySelector(".fb .feedback");
      const night = (b, c) => BL.night({ wh: WH[b], loads: c });
      const keyOf = (b, c) => b + ":" + DEV.map((d) => c[d.id] || 0).join("");
      // every change keeps the setup before it as a faint night on the log (three at most)
      function change(fn) {
        const before = { bat, counts: { ...counts } }, k0 = keyOf(bat, counts);
        fn();
        const k1 = keyOf(bat, counts);
        if (k1 === k0) return;
        const n0 = night(before.bat, before.counts);
        if (n0.watts > 0 && !ghosts.some((g) => g.key === k0)) ghosts.unshift({ key: k0, bat: before.bat, n: n0 });
        for (let i = ghosts.length - 1; i >= 0; i--) if (ghosts[i].key === k1) ghosts.splice(i, 1);
        ghosts.length = Math.min(ghosts.length, 3);
        render(true);
      }
      const mk = (row, html, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = html; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); change(fn); }; card.querySelector(`[data-row="${row}"]`).appendChild(b); return b; };
      const batBtns = P.BATTERIES.map((b, k) => mk("bat", `${esc(T(b.n))}<em>${num(WH[k])} Wh · ${b.kg} kg</em>`, `Use ${the(b.n.recruit)}: ${num(WH[k])} Wh, ${b.kg} kg.`, () => { bat = k; bats.add(k); }));
      const lampBtns = [0, 1, 2, 3, 4].map((k) => mk("lamp", String(k), k ? `Switch on ${k} emergency lamp${k > 1 ? "s" : ""}: ${3 * k} W.` : "Switch every emergency lamp off.", () => { counts.lamp = k; }));
      const devBtns = DEV.slice(1).map((d) => mk("dev", `${esc(T(d.n))}<em>${d.w} W</em>`, `Switch ${the(d.n.recruit)} on or off: ${d.w} W.`, () => { counts[d.id] = counts[d.id] ? 0 : 1; }));
      // the scene: the battery and the Workshop's six devices on Torque's bench, and June's log below
      const LAY = {
        wide: { W: 640, H: 392, bs: 0.8, bx: 104, bench: 116, flab: 137, ds: 0.64, read: [626, 20, "end"], log: [6, 156, 628, 230], dev: (k) => [252 + 70 * k, 86, 137], strip: [226, 630, 108] },
        narrow: { W: 420, H: 450, bs: 0.62, bx: 84, bench: 162, flab: 183, ds: 0.62, read: [12, 20, ""], log: [4, 204, 412, 240], shelf: 74, dev: (k) => [214 + 80 * (k % 3), k < 3 ? 54 : 138, k < 3 ? 92 : 183], strip: [178, 418, 76] },
      };
      const pick = () => (window.innerWidth < 640 ? "narrow" : "wide");
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
      function scene(n, axis) {
        layout = pick();
        const L = LAY[layout];
        svg.innerHTML = ""; delete svg.__bl; // its glow gradients go with it
        svg.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`);
        const defs = sv("defs", {}, svg), clip = sv("clipPath", { id: "batsim-clip" }, defs);
        sv("rect", { x: 0, y: 0, width: L.W, height: L.H, rx: 12 }, clip);
        const wall = sv("linearGradient", { id: "batsim-wall", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        sv("stop", { offset: 0, "stop-color": "#1a1620" }, wall); sv("stop", { offset: 1, "stop-color": "#2a2119" }, wall);
        const root = sv("g", { "clip-path": "url(#batsim-clip)" }, svg);
        sv("rect", { x: 0, y: 0, width: L.W, height: L.H, class: "floor" }, root);
        sv("rect", { x: 0, y: 0, width: L.W, height: L.bench, fill: "url(#batsim-wall)" }, root);
        if (L.shelf) sv("rect", { x: 172, y: L.shelf, width: L.W - 172, height: 6, rx: 2, class: "shelf" }, root);
        sv("rect", { x: 0, y: L.bench, width: L.W, height: 8, class: "benchtop" }, root);
        sv("rect", { x: 0, y: L.bench + 8, width: L.W, height: 30, class: "benchfront" }, root);
        const batt = BL.battery(root, bat, { x: L.bx, y: L.bench, s: L.bs });
        const [px, py] = batt.plus, [s0, s1, sy] = L.strip;
        sv("path", { d: `M${px} ${py} C${px} ${py - 26} ${s0 - 30} ${sy} ${s0} ${sy} H${s1}`, class: "bl-cable" }, root);
        sv("text", { x: L.bx, y: L.flab, class: "blab" }, root).textContent = layout === "wide" ? `${T({ cadet: P.BATTERIES[bat].n.cadet, recruit: P.BATTERIES[bat].n.recruit, operative: P.BATTERIES[bat].n.recruit })} · ${num(WH[bat])} Wh` : `${num(WH[bat])} Wh`;
        const devs = DEV.map((d, k) => {
          const [x, y, ly] = L.dev(k), on = counts[d.id] > 0;
          const dv = BL.device(root, d.id, { x, y, s: L.ds, n: Math.max(1, counts.lamp) });
          dv.el.classList.add("tap"); dv.el.classList.toggle("off", !on);
          dv.el.setAttribute("data-tip", d.id === "lamp" ? "Tap to add a lamp (after 4, they all go off)." : `Tap to switch ${the(d.n.recruit)} ${on ? "off" : "on"}.`);
          dv.el.addEventListener("click", () => { E.Sound.play("click"); change(() => { counts[d.id] = d.id === "lamp" ? (counts.lamp + 1) % 5 : on ? 0 : 1; }); });
          sv("text", { x, y: ly, class: "dlab" + (on ? " on" : "") }, root).textContent = !on ? "off" : d.id === "lamp" ? `${counts.lamp} × 3 W` : `${d.w} W`;
          return { id: d.id, dv };
        });
        const dim = sv("rect", { x: 0, y: 0, width: L.W, height: L.bench + 38, class: "lightsout" }, root);
        const [rx, ry, ra] = L.read;
        sv("text", { x: rx, y: ry, class: "rt" + (ra ? " end" : "") }, root).textContent = T({ cadet: "SWITCHED ON", recruit: "SWITCHED ON", operative: "LOAD" });
        sv("text", { x: rx, y: ry + 24, class: "rv" + (ra ? " end" : "") }, root).textContent = T({ cadet: `${n.watts} watts`, recruit: `${n.watts} W`, operative: `P = ${n.watts} W` });
        const [lx, ly, lw, lh] = L.log;
        const log = BL.log(root, { x: lx, y: ly, w: lw, h: lh, cap: axis, words: T, cadet: tier === "cadet", numbers: true });
        log.ghosts(ghosts.map((g) => g.n));
        return {
          at(t, done) {
            log.draw(n, t, done);
            batt.set(BL.at(n, t) / n.cap);
            const live = n.emptyAfter == null || t < n.emptyAfter;
            devs.forEach(({ id, dv }) => dv.set(counts[id] > 0 && live));
            dim.classList.toggle("on", n.watts > 0 && !live);
          },
        };
      }
      // the legend under the log: this night first, then the faint ones
      function legend(n) {
        const line = (b, x) => `${T(SHORT[b])} · ${x.watts} W: ${x.lasts ? T({ cadet: "made it", recruit: `${num(x.left)} Wh left`, operative: `${num(x.left)} Wh left` }) : T({ cadet: `dark at ${BL.clock(x.emptyAfter)}`, recruit: `dark at ${BL.clock(x.emptyAfter)}`, operative: `empty at ${BL.clock(x.emptyAfter)}` })}`;
        leg.innerHTML = (n.watts ? [`<span class="now"><i></i>${esc(T({ cadet: "Now", recruit: "Now", operative: "Now" }))}: ${esc(line(bat, n))}</span>`] : []).concat(ghosts.map((g, i) => `<span class="g${i}"><i></i>${esc(line(g.bat, g.n))}</span>`)).join("");
      }
      function say(n) {
        const w = n.watts, wh = WH[bat], h = wh / w, budget = wh / BL.HOURS;
        const top = DEV.map((d) => ({ d, w: d.w * (counts[d.id] || 0) })).sort((a, b) => b.w - a.w)[0];
        const hog = w && top.w >= w / 2 ? top : null, hogName = hog && the(T(hog.d.n));
        let cls = "", head, body;
        if (!w) {
          head = T({ cadet: "Everything is off.", recruit: "Nothing's switched on.", operative: "P = 0." });
          body = T({ cadet: "The battery stays full, but the Workshop is dark and cold! Turn something on.", recruit: "The battery stays full, but nothing gets light, heat or a charge. Switch something on.", operative: "No load, so nothing drains it. Switch something on." });
        } else if (n.lasts) {
          cls = "good";
          const exact = h < BL.HOURS + 1e-6, close = n.left < wh * 0.1;
          head = T({ cadet: "It lasts all night!", recruit: "It lasts until sunrise.", operative: `t = ${num(wh)} ÷ ${w} = ${hrs(h)} h${exact ? " = 12 h" : " > 12 h"}.` });
          body = T({
            cadet: close ? "The lights stay on until the sun comes up, but only just!" : "The lights stay on until the sun comes up.",
            recruit: `${num(wh)} Wh ÷ ${w} W = ${hrs(h)} hours, ${exact ? "exactly" : "longer than"} the 12-hour night: ${num(n.left)} Wh left at 6:00.${close ? " That's cutting it close: real batteries give a bit less than the label." : ""}`,
            operative: `Budget: ${num(wh)} Wh ÷ 12 h = ${num(budget)} W, and the load is ${w} W: ${num(n.left)} Wh left at sunrise.${close ? " No margin: real cells deliver less than their rating." : ""}`,
          });
        } else {
          cls = "bad";
          const when = BL.clock(n.emptyAfter);
          head = T({ cadet: "The lights go out before morning!", recruit: `Dark at ${when}.`, operative: `Empty at ${when}: t = ${num(wh)} ÷ ${w} = ${hrs(h)} h < 12 h.` });
          body = T({
            cadet: hog ? `${cap(hogName)} uses the most. Turn things off, or pick a bigger battery!` : "Turn things off, or pick a bigger battery!",
            recruit: `${num(wh)} Wh ÷ ${w} W = ${hrs(h)} hours, and the night is 12. To last until sunrise, this battery can run ${num(budget)} W at most.${hog ? ` ${cap(hogName)} alone uses ${hog.w} of the ${w} W.` : ""}`,
            operative: `Budget: P ≤ ${num(wh)} ÷ 12 = ${num(budget)} W, so cut ${num(w - budget)} W or carry more watt-hours.${hog ? ` ${cap(hogName)} alone draws ${hog.w} W.` : ""}`,
          });
        }
        const more = !lasted ? T({ cadet: "Turn things off until the lights last all night!", recruit: "Switch things off, or pick a bigger battery, until it lasts the night.", operative: "Find a setup that lasts the 12 h." })
          : bats.size < 2 ? T({ cadet: "Now try a different battery!", recruit: "Now try a different battery with the same things on.", operative: "Now change the battery and keep the load." })
          : T({ cadet: "Which battery keeps Volt's charger on all night?", recruit: "Which battery keeps Volt's charger and a lamp on all night, with the most left over?", operative: "What's the biggest load each battery can carry all night?" });
        fb.className = "feedback" + (cls ? " " + cls : "");
        fb.innerHTML = `<b>${esc(head)}</b> ${esc(body)} <i>${esc(more)}</i>`;
      }
      function render(animate) {
        if (anim) { cancelAnimationFrame(anim); anim = 0; }
        const n = night(bat, counts);
        if (n.watts) { if (n.lasts) lasted = true; else wentDark = true; }
        batBtns.forEach((b, k) => b.setAttribute("aria-pressed", k === bat));
        lampBtns.forEach((b, k) => b.setAttribute("aria-pressed", k === counts.lamp));
        devBtns.forEach((b, k) => b.setAttribute("aria-pressed", counts[DEV[k + 1].id] > 0));
        const axis = Math.max(WH[bat], ...ghosts.map((g) => WH[g.bat]));
        const sc = scene(n, axis);
        svg.setAttribute("aria-label", n.watts ? `${T(P.BATTERIES[bat].n)} with ${n.watts} W on: ${n.lasts ? `it lasts until sunrise, ${num(n.left)} Wh left` : `it runs out at ${BL.clock(n.emptyAfter)}`}.` : `${T(P.BATTERIES[bat].n)} with nothing on.`);
        legend(n); say(n);
        setNext(bats.size >= 2 && lasted && wentDark);
        if (!animate || E.RM || !n.watts) { sc.at(BL.HOURS, true); return; }
        const t0 = performance.now(), secs = 1.6;
        const tick = (now) => {
          if (!card.isConnected) return;
          const k = Math.min(1, (now - t0) / 1000 / secs);
          sc.at(k * BL.HOURS, k >= 1);
          anim = k < 1 ? requestAnimationFrame(tick) : 0;
        };
        sc.at(0, false);
        anim = requestAnimationFrame(tick);
      }
      const onResize = () => { if (!card.isConnected) return window.removeEventListener("resize", onResize); if (pick() !== layout) render(false); };
      window.addEventListener("resize", onResize);
      render(true);
    },

    daylog(card) {
      const P = window.Power, BL = window.BatteryLog, SKY = window.SunSky, D = P.DAY, WH = P.BATTERIES.map((b) => b.v * b.ah);
      const num = (x) => Math.round(x).toLocaleString("en-US");
      const SHORT = [{ cadet: "Small", recruit: "84 Wh", operative: "84 Wh" }, { cadet: "Big", recruit: "600 Wh", operative: "600 Wh" }, { cadet: "Two big", recruit: "1,200 Wh", operative: "1,200 Wh" }];
      const SKYW = [{ cadet: "sunny", recruit: "clear", operative: "clear" }, { cadet: "a few clouds", recruit: "thin clouds", operative: "thin clouds" }, { cadet: "very cloudy", recruit: "thick clouds", operative: "thick clouds" }];
      let panels = 2, bat = 1, sky = 1, anim = 0, layout = "", lasted = false;
      const bats = new Set([bat]), ghosts = []; // earlier days, newest first
      card.innerHTML = `<h3></h3><p></p><svg class="batsim daysim" role="img"></svg><div class="batleg" aria-live="polite"></div>
        <div class="daygrid"><div><div class="lbl"></div><div class="chips" data-row="pan"></div></div><div><div class="lbl"></div><div class="chips" data-row="bat"></div></div><div><div class="lbl"></div><div class="chips" data-row="sky"></div></div></div>
        <div class="fb"><div class="feedback"></div></div>`;
      card.querySelector("h3").textContent = T({ cadet: "Sun and storage", recruit: "Sun and storage", operative: "Size the system" });
      card.querySelector("p").textContent = T({ cadet: "Pick the solar panels, the battery and the sky. Will the lights stay on all day and all night?", recruit: "Pick how many solar panels, which battery and the sky. June's log draws a whole day, from sunrise to the next sunrise, with the Workshop's 44 W on the whole time.", operative: "Choose the array size, the storage and the sky. The log runs 6:00 to 6:00 with a constant 44 W load, starting at 72 Wh." });
      const [lp, lb, ls] = card.querySelectorAll(".daygrid .lbl");
      lp.textContent = T({ cadet: "Solar panels", recruit: "Solar panels (south, 35°)", operative: "Panels · 100 W, south 35°" });
      lb.textContent = T({ cadet: "Battery", recruit: "Battery", operative: "Storage" });
      ls.textContent = T({ cadet: "Sky", recruit: "Sky", operative: "Sky" });
      const svg = card.querySelector(".daysim"), leg = card.querySelector(".batleg"), fb = card.querySelector(".fb .feedback");
      const dayOf = (n, b, s) => BL.day({ panels: n, battery: b, sky: s, tilt: 35, face: 180 });
      const keyOf = () => `${panels}:${bat}:${sky}`;
      function change(fn) {
        const before = { panels, bat, sky }, k0 = keyOf();
        fn();
        const k1 = keyOf();
        if (k1 === k0) return;
        if (!ghosts.some((g) => g.key === k0)) ghosts.unshift({ key: k0, ...before, n: dayOf(before.panels, before.bat, before.sky) });
        for (let i = ghosts.length - 1; i >= 0; i--) if (ghosts[i].key === k1) ghosts.splice(i, 1);
        ghosts.length = Math.min(ghosts.length, 3);
        render(true);
      }
      const mk = (row, html, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = html; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); change(fn); }; card.querySelector(`[data-row="${row}"]`).appendChild(b); return b; };
      const panBtns = [1, 2, 3].map((k) => mk("pan", `${k}<em>${k * 100} W</em>`, `Put ${k} solar panel${k > 1 ? "s" : ""} on the roof, facing south at 35°: ${k * 100} W in full sun.`, () => { panels = k; }));
      const batBtns = P.BATTERIES.map((b, k) => mk("bat", `${esc(T(b.n).replace(/ \(.*\)$/, ""))}<em>${num(WH[k])} Wh · ${b.kg} kg</em>`, `Use the ${b.n.recruit.toLowerCase()}: ${num(WH[k])} Wh, ${b.kg} kg. The day starts with ${Math.min(D.start, WH[k])} Wh in it.`, () => { bat = k; bats.add(k); }));
      const skyBtns = P.SKIES.map((s, k) => mk("sky", esc(T(s.n)), `A whole day under ${["a clear sky", "thin clouds: half the light gets through", "thick clouds: a fifth of the light gets through"][k]}.`, () => { sky = k; }));
      // the scene: the sky over the roof, the panels, the Workshop's lamps on the battery, and June's log for the day
      const LAY = {
        wide: { W: 640, H: 486, band: 96, side: 124, log: [124, 104, 510, 376], pan: [20, 128], lamp: [62, 232], bat: [62, 392], lab: [62, 414] },
        narrow: { W: 420, H: 572, band: 86, side: 0, log: [4, 190, 412, 378], pan: [14, 106], lamp: [128, 140], bat: [262, 178], lab: [340, 138] },
      };
      const pick = () => (window.innerWidth < 640 ? "narrow" : "wide");
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
      function scene(n, axis) {
        layout = pick();
        const L = LAY[layout], wide = layout === "wide";
        svg.innerHTML = ""; delete svg.__bl;
        svg.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`);
        const clip = sv("clipPath", { id: "daysim-clip" }, sv("defs", {}, svg));
        sv("rect", { x: 0, y: 0, width: L.W, height: L.H, rx: 12 }, clip);
        const root = sv("g", { "clip-path": "url(#daysim-clip)" }, svg);
        sv("rect", { x: 0, y: 0, width: L.W, height: L.H, class: "floor" }, root);
        const band = SKY.band(root, { x: 0, y: 0, w: L.W, h: L.band, words: T, labels: "few" });
        root.appendChild(band.aimLayer);
        // the panels on the roof (drawn small, lit by the sun), the cable down, the lamps and the battery
        const [px0, py0] = L.pan, pg = sv("g", {}, root), cells = [];
        sv("text", { x: px0, y: py0 - 4, class: "rt" }, root).textContent = T({ cadet: "ON THE ROOF", recruit: "ON THE ROOF", operative: "ARRAY" });
        for (let k = 0; k < panels; k++) {
          const x = px0 + k * 32, y = py0 + 6;
          sv("path", { d: `M${x} ${y + 18} L${x + 8} ${y} H${x + 34 - 8} L${x + 26} ${y + 18} Z`, class: "dpanel" }, pg);
          cells.push(sv("path", { d: `M${x + 3} ${y + 15} L${x + 9} ${y + 3} H${x + 22} L${x + 23} ${y + 15} Z`, class: "dcell" }, pg));
        }
        const batt = BL.battery(root, bat, { x: L.bat[0], y: L.bat[1], s: (bat === 2 ? 0.46 : bat === 1 ? 0.78 : 1) * (wide ? 1 : 0.8) });
        const [bpx, bpy] = batt.plus, [bmx, bmy] = batt.minus, ex = px0 + panels * 32 - 4, ey = py0 + 24, xl = 7;
        // wide: the cable runs down the column's left edge to the + end, so it never crosses the lamps or the minus lead
        const cable = sv("path", { d: wide ? `M${px0 + 6} ${ey} Q${xl} ${ey} ${xl} ${ey + 20} V${bpy - 34} C${xl} ${bpy - 14} ${bpx} ${bpy - 22} ${bpx} ${bpy}` : `M${ex} ${ey} C${ex + 34} ${py0 + 60} ${bpx} ${bpy - 60} ${bpx} ${bpy}`, class: "solarcable" }, root);
        const lamps = BL.device(root, "lamp", { x: L.lamp[0], y: L.lamp[1], s: wide ? 0.88 : 0.72, n: 4 });
        sv("path", { d: `M${bmx} ${bmy} C${bmx} ${bmy - 40} ${L.lamp[0]} ${L.lamp[1] + 70} ${L.lamp[0]} ${L.lamp[1] + 20}`, class: "bl-lead minus" }, root);
        const [tx, ty] = L.lab, anchor = wide ? "" : " start", name = T(P.BATTERIES[bat].n).replace(/ \(.*\)$/, "");
        const nameT = sv("text", { x: tx, y: ty, class: "blab" + anchor }, root);
        (wide ? [name] : name.split(/ (?=\S+$)/)).forEach((w, k) => (sv("tspan", { x: tx, dy: k ? 15 : 0 }, nameT).textContent = w)); // a phone has room for one word a line
        const whT = sv("text", { x: tx, y: ty + (wide ? 20 : 34), class: "blab wh" + anchor }, root);
        const [lx, ly, lw, lh] = L.log;
        const log = BL.log(root, { x: lx, y: ly, w: lw, h: lh, cap: axis, words: T, cadet: tier === "cadet", numbers: true, from: D.from, hours: D.hours, strip: 56, stripMax: 300, title: wide ? null : T({ cadet: "JUNE'S LOG", recruit: "JUNE'S LOG · A WHOLE DAY", operative: "LOG · 6:00–6:00" }) });
        log.ghosts(ghosts.map((g) => g.n));
        const dim = sv("rect", { x: 0, y: L.band, width: wide ? L.side : L.W, height: wide ? L.H - L.band : L.log[1] - L.band, class: "lightsout" }, root);
        const inDark = (t) => n.dark.some(([a, b]) => t > a + 1e-9 && t < b - 1e-9);
        return {
          at(t, done) {
            const hour = (D.from + t) % 24, s = n.flow[Math.min(n.flow.length - 1, Math.max(0, Math.floor(t / P.STEP - 1e-9)))], c = BL.at(n, t), lit = !inDark(t);
            band.set(hour, sky); band.aims([{ tilt: 35, face: 180, label: T({ cadet: "panels", recruit: "panels", operative: "normal" }) }], false);
            log.draw(n, t, done);
            batt.set(c / n.cap); whT.textContent = tier === "cadet" ? "" : `${num(c)} Wh`;
            lamps.set(lit); dim.classList.toggle("on", !lit);
            const glow = s ? Math.min(1, s[1] / (100 * panels)) : 0;
            cells.forEach((el) => el.style.setProperty("--lit", glow.toFixed(2)));
            cable.classList.toggle("on", t > 0 && !!s && s[1] > s[2] && s[3] < n.cap - 1e-9);
          },
        };
      }
      const line = (g, x) => `${g.panels} ${T({ cadet: g.panels > 1 ? "panels" : "panel", recruit: g.panels > 1 ? "panels" : "panel", operative: "× 100 W" })} · ${T(SHORT[g.bat])} · ${T(SKYW[g.sky])}: ${x.lasts ? T({ cadet: "made it", recruit: `${num(x.left)} Wh left`, operative: `${num(x.left)} Wh left` }) : T({ cadet: `dark at ${BL.clock(x.emptyAfter, D.from)}`, recruit: `dark at ${BL.clock(x.emptyAfter, D.from)}`, operative: `empty at ${BL.clock(x.emptyAfter, D.from)}` })}`;
      function legend(n) {
        leg.innerHTML = [`<span class="now"><i></i>${esc(T({ cadet: "Now", recruit: "Now", operative: "Now" }))}: ${esc(line({ panels, bat, sky }, n))}</span>`].concat(ghosts.map((g, i) => `<span class="g${i}"><i></i>${esc(line(g, g.n))}</span>`)).join("");
      }
      function say(n) {
        const r = n.run, out = r.out, night = r.night, when = n.emptyAfter == null ? "" : BL.clock(n.emptyAfter, D.from), full = n.fullAfter == null ? "" : BL.clock(n.fullAfter, D.from);
        let cls, head, body;
        if (n.lasts) {
          cls = "good";
          head = T({ cadet: "The lights stay on all day and all night!", recruit: "It lasts until sunrise.", operative: `It lasts: ${num(n.left)} Wh at 6:00.` });
          body = T({
            cadet: n.wasted >= 20 ? "The battery even filled up, and some sunshine was left over." : "The battery saved enough sunshine for the night.",
            recruit: `The panels made ${num(n.inWh)} Wh, and the Workshop used ${num(out)}. At sunset the battery held ${num(r.sunset)} Wh, enough for the ${num(night)} Wh night: ${num(n.left)} Wh left at 6:00.${n.wasted >= 20 ? ` It was full at ${full}, so ${num(n.wasted)} Wh of sun went to waste.` : ""}`,
            operative: `E in ${num(n.inWh)} Wh ≥ E out ${num(out)} Wh; storage at 18:00 ${num(r.sunset)} Wh ≥ ${num(night)} Wh for the night.${n.wasted >= 20 ? ` Full at ${full}: ${num(n.wasted)} Wh curtailed.` : ""}`,
          });
        } else {
          cls = "bad";
          head = T({ cadet: "The lights go out!", recruit: `Dark at ${when}.`, operative: `Empty at ${when}.` });
          const small = WH[bat] < night, short = n.inWh < out;
          body = short ? T({
            cadet: "The panels didn't catch enough sunshine for a whole day. Add panels, or try a sunnier day.",
            recruit: `The panels made only ${num(n.inWh)} Wh, but the Workshop uses ${r.watts} W × 24 hours = ${num(out)} Wh. No battery can fix that: it stores energy, it doesn't make any. Add panels.`,
            operative: `E in ${num(n.inWh)} Wh < E out ${num(out)} Wh: a deficit of ${num(out - n.inWh)} Wh. Storage can't close an energy gap; add generation.`,
          }) : small ? T({
            cadet: "The small battery fills up fast, and then the extra sunshine is wasted. It can't hold enough for the night.",
            recruit: `The panels made ${num(n.inWh)} Wh, plenty for the day. But the ${num(WH[bat])} Wh battery was full at ${full} and ${num(n.wasted)} Wh went to waste. The night needs ${num(night)} Wh, and it can't hold that much.`,
            operative: `Generation is fine (${num(n.inWh)} Wh), but ${num(WH[bat])} Wh of storage can't carry a ${num(night)} Wh night: full at ${full}, ${num(n.wasted)} Wh lost.`,
          }) : T({
            cadet: "The battery ran out before the sun could catch up.",
            recruit: `The panels made ${num(n.inWh)} Wh, but the battery ran out at ${when}, before they caught up.`,
            operative: `E in ${num(n.inWh)} Wh, but storage hit zero at ${when}.`,
          });
        }
        const more = !lasted ? T({ cadet: "Change the panels, the battery or the sky until the lights last all day and all night!", recruit: "Find a setup that stays lit until the next sunrise.", operative: "Find a configuration that lasts the full 24 h." })
          : bats.size < 2 ? T({ cadet: "Now try a different battery!", recruit: "Now try a different battery with the same panels and sky.", operative: "Now vary the storage and hold the rest." })
          : T({ cadet: "On a cloudy day, how many panels do you need?", recruit: "Under thin clouds, how many panels does it take? And which battery wastes the least sun?", operative: "Find the smallest array and storage that survive thin clouds." });
        fb.className = "feedback " + cls;
        fb.innerHTML = `<b>${esc(head)}</b> ${esc(body)} <i>${esc(more)}</i>`;
      }
      function render(animate) {
        if (anim) { cancelAnimationFrame(anim); anim = 0; }
        const n = dayOf(panels, bat, sky);
        if (n.lasts) lasted = true;
        panBtns.forEach((b, k) => b.setAttribute("aria-pressed", k + 1 === panels));
        batBtns.forEach((b, k) => b.setAttribute("aria-pressed", k === bat));
        skyBtns.forEach((b, k) => b.setAttribute("aria-pressed", k === sky));
        const axis = Math.max(WH[bat], ...ghosts.map((g) => WH[g.bat]));
        const sc = scene(n, axis);
        svg.setAttribute("aria-label", `${panels} solar panel${panels > 1 ? "s" : ""}, ${T(P.BATTERIES[bat].n)}, ${T(SKYW[sky])}: ${n.lasts ? `it lasts until sunrise, ${num(n.left)} Wh left` : `dark at ${BL.clock(n.emptyAfter, D.from)}`}.`);
        legend(n); say(n);
        setNext(lasted && bats.size >= 2);
        if (!animate || E.RM) { sc.at(D.hours, true); return; }
        const t0 = performance.now(), secs = 3;
        const tick = (now) => {
          if (!card.isConnected) return;
          const k = Math.min(1, (now - t0) / 1000 / secs);
          sc.at(k * D.hours, k >= 1);
          anim = k < 1 ? requestAnimationFrame(tick) : 0;
        };
        sc.at(0, false);
        anim = requestAnimationFrame(tick);
      }
      const onResize = () => { if (!card.isConnected) return window.removeEventListener("resize", onResize); if (pick() !== layout) render(false); };
      window.addEventListener("resize", onResize);
      render(true);
    },

    // M12 (energy math): watts up, hours across, so the rectangle's area is the watt-hours. A battery's edge is the curve
    // where watts × hours is everything it holds (power.js's BATTERIES). June's three questions are answered on that edge,
    // worked out from the state, so no answer is stored
    energy(card) {
      const P = window.Power, BL = window.BatteryLog, WH = P.BATTERIES.map((b) => b.v * b.ah), VOLTS = P.BATTERIES[1].v;
      const num = (x, d = 0) => (+x).toLocaleString("en-US", { maximumFractionDigits: d });
      const DEV = ["string", "charger", "computer", "heater"].map((id) => P.DEVICES.find((d) => d.id === id));
      const TMAX = 24, WMAX = 120, TS = 0.5, WS = 5, cadet = tier === "cadet";
      const bname = (k) => T(P.BATTERIES[k].n).replace(/ \(.*\)$/, "");
      const devOf = (w) => DEV.find((d) => d.w === w);
      const used = (st) => st.w * st.t, onEdge = (st) => Math.abs(used(st) - WH[st.bat]) < 1e-9, runsFor = (st) => P.runtime(WH[st.bat], st.w);
      const theBat = (k, verb) => (k === 2 ? `${bname(2)} ${verb[1]}` : `The ${bname(k).toLowerCase()} ${verb[0]}`);
      const JOBS = {
        cadet: [
          { title: "The heater", ask: "Turn on the heater. Slide the hours until the big battery is empty.", set: { w: 100, bat: 1, t: 1 }, ready: (st) => st.w === 100 && st.bat === 1, setup: "Pick the heater and the big battery.", yay: (st) => `The heater empties the big battery in ${num(st.t, 1)} hours.` },
          { title: "The computer", ask: "Now Glitch's computer. It uses less power than the heater. Slide until the big battery is empty.", set: { w: 60, bat: 1, t: 1 }, ready: (st) => st.w === 60 && st.bat === 1, setup: "Pick Glitch's computer and the big battery.", yay: (st) => `${num(st.t, 1)} hours! Less power, so the battery lasts longer.` },
          { title: "Two batteries", ask: "The heater again. Pick two big batteries, then slide until they're empty.", set: { w: 100, bat: 1, t: 6 }, ready: (st) => st.w === 100 && st.bat === 2, setup: "Pick the heater and two big batteries.", yay: (st) => `${num(st.t, 1)} hours: twice the battery, twice as long!` },
        ],
        recruit: [
          { title: "How long?", ask: "The bank holds 600 Wh. How long can it run the 100 W heater? Drag the corner (or use the hours buttons) until the heater uses the whole bank.", set: { w: 100, bat: 1, t: 2 }, ready: (st) => st.w === 100 && st.bat === 1, setup: "Set the heater (100 W) and the battery bank.", yay: (st) => `${num(WH[1])} Wh ÷ ${st.w} W = ${num(st.t, 1)} hours. How long = watt-hours ÷ watts.` },
          { title: "How fast?", vary: "w", ask: "Tonight is 12 hours long. What's the most power the bank can give all night? Raise the watts until it lasts exactly 12 hours.", set: { w: 20, bat: 1, t: 12 }, ready: (st) => st.t === 12 && st.bat === 1, setup: "Keep the battery bank and 12 hours. Change only the watts.", yay: (st) => `${num(WH[1])} Wh ÷ ${num(st.t)} h = ${st.w} W. How fast = watt-hours ÷ hours. Use more, and it's dark before sunrise.` },
          { title: "How much?", fit: true, ask: "Volt's charger (20 W) has to run all night: 12 hours. How many watt-hours is that? Will the small battery do it? If not, pick one that will.", set: { w: 20, bat: 0, t: 12 }, ready: (st) => st.w === 20 && st.t === 12, setup: "Set Volt's charger (20 W) and 12 hours.", yay: (st) => `${st.w} W × ${num(st.t)} h = ${num(used(st))} Wh. The small battery holds only ${num(WH[0])} Wh: dark after ${num(WH[0] / st.w, 1)} hours. ${theBat(st.bat, ["does", "do"])} it with ${num(WH[st.bat] - used(st))} Wh left.` },
        ],
        operative: [
          { title: "t = E ÷ P", ask: "Runtime: set t so the 100 W heater uses all 600 Wh.", set: { w: 100, bat: 1, t: 2 }, ready: (st) => st.w === 100 && st.bat === 1, setup: "Hold P = 100 W on 600 Wh.", yay: (st) => `t = E ÷ P = ${num(WH[1])} Wh ÷ ${st.w} W = ${num(st.t, 1)} h, drawing ${num(st.w / VOLTS, 2)} A at ${VOLTS} V.` },
          { title: "P = E ÷ t", vary: "w", ask: "Largest constant load: set P so 600 Wh lasts exactly a 12 h night.", set: { w: 20, bat: 1, t: 12 }, ready: (st) => st.t === 12 && st.bat === 1, setup: "Hold t = 12 h on 600 Wh; vary P.", yay: (st) => `P = E ÷ t = ${num(WH[1])} ÷ ${num(st.t)} = ${st.w} W, so I = ${st.w} ÷ ${VOLTS} ≈ ${num(st.w / VOLTS, 2)} A, and ${P.BATTERIES[1].ah} Ah ÷ ${num(st.w / VOLTS, 2)} A ≈ ${num(P.BATTERIES[1].ah / (st.w / VOLTS))} h.` },
          { title: "E = P × t", fit: true, ask: "Energy: the 20 W charger for 12 h. Choose storage that covers it.", set: { w: 20, bat: 0, t: 12 }, ready: (st) => st.w === 20 && st.t === 12, setup: "Hold P = 20 W and t = 12 h.", yay: (st) => `E = ${st.w} W × ${num(st.t)} h = ${num(used(st))} Wh > ${num(WH[0])} Wh (empty at t = ${num(WH[0] / st.w, 1)} h). ${num(WH[st.bat])} Wh leaves ${num(WH[st.bat] - used(st))} Wh.` },
        ],
      }[tier] || [];
      const met = (j, st) => j.ready(st) && (j.fit ? WH[st.bat] >= used(st) : onEdge(st));
      let s = { ...JOBS[0].set }, job = 0, free = false, layout = "", sc = null, sceneKey = "", anim = 0;
      const finished = new Set(), ghosts = []; // each answered question's rectangle stays, dashed
      card.innerHTML = `<h3></h3><p></p><ol class="ejobs"></ol><svg class="esim" role="img" tabindex="0"></svg><div class="eq" aria-live="polite"><span class="main"></span><span class="sub"></span></div>
        <div class="egrid"><div><div class="lbl"></div><div class="chips" data-row="bat"></div></div><div><div class="lbl"></div><div class="chips" data-row="dev"></div></div><div class="esteps"></div></div>
        <div class="fb"><div class="feedback"></div></div>`;
      card.querySelector("h3").textContent = T({ cadet: "How long will it run?", recruit: "Watts × hours", operative: "E = P × t" });
      card.querySelector("p").textContent = T({ cadet: "The orange box shows the energy a machine uses. The longer it runs, the more it uses. When the box reaches the green line, the battery is empty.", recruit: "Watts go up, hours go across, so the orange rectangle's area is the watt-hours used. The green curve is the battery's edge: any corner on it uses everything the battery holds. Answer June's three questions.", operative: "P on the vertical axis, t on the horizontal: the rectangle's area is E. The green curve, where P × t equals the stored energy, is the storage limit. Work June's three problems." });
      const [lb, ld] = card.querySelectorAll(".egrid .lbl");
      lb.textContent = T({ cadet: "Battery", recruit: "Battery", operative: "Storage" });
      ld.textContent = T({ cadet: "What's on", recruit: "Device", operative: "Load" });
      const svg = card.querySelector(".esim"), jobsEl = card.querySelector(".ejobs"), eqMain = card.querySelector(".eq .main"), eqSub = card.querySelector(".eq .sub"), fb = card.querySelector(".fb .feedback");
      svg.style.touchAction = cadet ? "pan-y" : "none"; // Cadets only slide across, so the page still scrolls
      const clampT = (t) => Math.max(TS, Math.min(TMAX, Math.round(t / TS) * TS)), clampW = (w) => Math.max(WS, Math.min(WMAX, Math.round(w / WS) * WS));
      function change(fn, sweep = true) {
        const k0 = JSON.stringify(s);
        fn();
        s.t = clampT(s.t); s.w = clampW(s.w);
        if (JSON.stringify(s) === k0) return;
        if (finished.size === JOBS.length) free = true;
        render(sweep);
      }
      const mk = (row, html, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = html; b.setAttribute("data-tip", tip); b.onclick = () => { E.Sound.play("click"); change(fn); }; card.querySelector(`[data-row="${row}"]`).appendChild(b); return b; };
      const batBtns = P.BATTERIES.map((b, k) => mk("bat", `${esc(bname(k))}<em>${num(WH[k])} Wh</em>`, `Use the ${b.n.recruit.toLowerCase()}: ${b.v} V × ${b.ah} Ah = ${num(WH[k])} Wh.`, () => { s.bat = k; }));
      const devBtns = DEV.map((d) => mk("dev", `${esc(T(d.n))}<em>${d.w} W</em>`, `Switch on ${d.n.recruit === "Heater" ? "the heater" : d.n.recruit === "String lights" ? "the string lights" : d.n.recruit}: ${d.w} W.`, () => { s.w = d.w; }));
      const stepsEl = card.querySelector(".esteps"), outs = {};
      const stepper = (key, label, step, tip, unit) => {
        const d = document.createElement("div"); d.className = "estep";
        d.innerHTML = `<span class="lbl"></span><button type="button" aria-label="Less">−</button><output></output><button type="button" aria-label="More">+</button>`;
        d.querySelector(".lbl").textContent = label;
        const [minus, plus] = d.querySelectorAll("button");
        minus.setAttribute("data-tip", tip[0]); plus.setAttribute("data-tip", tip[1]);
        minus.onclick = () => { E.Sound.play("click"); change(() => { s[key] -= step; }); };
        plus.onclick = () => { E.Sound.play("click"); change(() => { s[key] += step; }); };
        outs[key] = { el: d.querySelector("output"), unit };
        stepsEl.appendChild(d);
      };
      stepper("t", T({ cadet: "Hours", recruit: "Hours", operative: "t (hours)" }), TS, ["Half an hour less.", "Half an hour more."], " h");
      if (!cadet) stepper("w", T({ recruit: "Watts", operative: "P (watts)" }), WS, ["5 watts less.", "5 watts more."], " W");
      // the scene: the graph (blocks of 1 h × 10 W = 10 Wh), the batteries' edges, the rectangle, and the battery with what it runs
      const LAY = {
        wide: { W: 660, H: 410, p: [62, 30, 500, 346], bat: [585, 262], lab: [585, 288], dev: [585, 112], sc: [1.15, 0.95, 0.55], ds: 0.9, every: 2 },
        narrow: { W: 380, H: 450, p: [46, 120, 364, 400], bat: [46, 88], lab: [98, 36], dev: [326, 54], sc: [0.75, 0.6, 0.33], ds: 0.62, every: 4 },
      };
      const pick = () => (window.innerWidth < 640 ? "narrow" : "wide");
      const NS = "http://www.w3.org/2000/svg";
      const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
      function scene() {
        layout = pick();
        const L = LAY[layout], wide = layout === "wide", [x0, y0, x1, y1] = L.p;
        const X = (t) => x0 + ((x1 - x0) * t) / TMAX, Y = (w) => y1 - ((y1 - y0) * w) / WMAX;
        svg.innerHTML = ""; delete svg.__bl;
        svg.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`); svg.classList.toggle("narrow", !wide);
        const defs = sv("defs", {}, svg), hatch = sv("pattern", { id: "ehatch", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
        sv("rect", { width: 8, height: 8, class: "ehatchbg" }, hatch); sv("line", { x1: 0, y1: 0, x2: 0, y2: 8, class: "ehatchln" }, hatch);
        const clip = sv("clipPath", { id: "esim-plot" }, defs); sv("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, clip);
        sv("rect", { x: 0, y: 0, width: L.W, height: L.H, rx: 12, class: "ebg" }, svg);
        // ghosts of answered questions, then the rectangle, then the grid on top so its blocks can be counted
        const plot = sv("g", { "clip-path": "url(#esim-plot)" }, svg);
        const ghostG = sv("g", {}, plot);
        ghosts.forEach((g) => sv("rect", { x: X(0), y: Y(g.w), width: X(Math.min(g.t, TMAX)) - X(0), height: Y(0) - Y(g.w), class: "eghost" }, ghostG));
        const area = sv("rect", { x: X(0), y: Y(0), width: 0, height: 0, class: "earea" }, plot), dark = sv("rect", { x: X(0), y: Y(0), width: 0, height: 0, class: "edark" }, plot);
        for (let t = 1; t < TMAX; t++) sv("line", { x1: X(t), y1: y0, x2: X(t), y2: y1, class: "egrid" + (t % L.every ? "" : " major") }, plot);
        for (let w = 10; w < WMAX; w += 10) sv("line", { x1: x0, y1: Y(w), x2: x1, y2: Y(w), class: "egrid" + (w % 20 ? "" : " major") }, plot);
        // each battery's edge: watts = its watt-hours ÷ hours
        const curves = WH.map((wh, k) => {
          let d = "";
          for (let t = wh / WMAX; t <= TMAX + 1e-9; t += 0.05) d += `${d ? "L" : "M"}${X(t).toFixed(1)} ${Y(wh / t).toFixed(1)}`;
          return sv("path", { d, class: "ecurve" }, plot);
        });
        const curveLab = WH.map((wh, k) => {
          const tl = wh / TMAX >= 15 ? TMAX : wh / 112, wl = wh / tl, end = tl === TMAX; // the small one's edge hugs the axes, so its label goes at the top
          return sv("text", { x: X(tl) + (end ? -6 : 8), y: Y(wl) + (end ? -8 : 4), class: "elab" + (end ? " end" : "") }, svg);
        });
        const areaT = sv("text", { class: "ealab" }, svg), darkT = sv("text", { class: "edarklab" }, svg);
        // axes, ticks and titles
        sv("line", { x1: x0, y1: y1, x2: x1, y2: y1, class: "eaxis" }, svg); sv("line", { x1: x0, y1: y0 - 6, x2: x0, y2: y1, class: "eaxis" }, svg);
        for (let t = 0; t <= TMAX; t += L.every) sv("text", { x: X(t), y: y1 + 18, class: "etick" }, svg).textContent = t;
        for (let w = 0; w <= WMAX; w += 20) sv("text", { x: x0 - 8, y: Y(w) + 4, class: "etick end" }, svg).textContent = w;
        sv("text", { x: (x0 + x1) / 2, y: y1 + 40, class: "etitle" }, svg).textContent = T({ cadet: "HOURS", recruit: "HOURS (h)", operative: "t (h)" });
        sv("text", { x: 10, y: y0 - 12, class: "etitle start" }, svg).textContent = T({ cadet: "POWER", recruit: "WATTS (W)", operative: "P (W)" });
        // guides and the corner you drag
        const gx = sv("line", { class: "eguide" }, svg), gy = sv("line", { class: "eguide" }, svg);
        const tagT = sv("text", { class: "etag" }, svg), tagW = sv("text", { class: "etag" }, svg);
        const handle = sv("circle", { r: wide ? 11 : 12, class: "ehandle" }, svg);
        // the battery and what it runs
        const devG = sv("g", {}, svg), dev = devOf(s.w), devArt = dev ? BL.device(devG, dev.id, { x: L.dev[0], y: L.dev[1], s: L.ds }) : null;
        if (!dev) sv("text", { x: L.dev[0], y: L.dev[1] + 6, class: "ewatts" }, devG).textContent = `${s.w} W`;
        const batt = BL.battery(svg, s.bat, { x: L.bat[0], y: L.bat[1], s: L.sc[s.bat] });
        if (wide) sv("path", { d: `M${batt.plus[0]} ${batt.plus[1]} C${batt.plus[0]} ${batt.plus[1] - 40} ${L.dev[0] - 20} ${L.dev[1] + 70} ${L.dev[0] - 10} ${L.dev[1] + 34}`, class: "elead" }, svg);
        const anchor = wide ? "" : " start", [tx, ty] = L.lab;
        const nameT = sv("text", { x: tx, y: ty, class: "ebname" + anchor }, svg); nameT.textContent = bname(s.bat);
        const whT = sv("text", { x: tx, y: ty + 21, class: "ebwh" + anchor }, svg), leftT = sv("text", { x: tx, y: ty + 42, class: "ebleft" + anchor }, svg);
        if (wide) sv("text", { x: L.dev[0], y: 40, class: "etitle" }, svg).textContent = T({ cadet: "WHAT'S ON", recruit: "RUNNING", operative: "LOAD" });
        return {
          // draw it for t hours of running (the sweep moves t; the corner stays where it was set)
          at(t) {
            const cap = WH[s.bat], tEmpty = runsFor(s), tOn = Math.min(t, tEmpty), useNow = Math.min(cap, s.w * t);
            curves.forEach((c, k) => c.setAttribute("class", "ecurve" + (k === s.bat ? " on" : "") + (k === s.bat && onEdge({ ...s }) && t >= s.t - 1e-9 ? " hit" : "")));
            curveLab.forEach((c, k) => { c.setAttribute("class", c.getAttribute("class").replace(/ on\b/g, "") + (k === s.bat ? " on" : "")); c.textContent = T({ cadet: ["small", "big", "two big"][k], recruit: `${num(WH[k])} Wh`, operative: `P·t = ${num(WH[k])}` }); });
            area.setAttribute("x", X(0)); area.setAttribute("y", Y(s.w)); area.setAttribute("width", Math.max(0, X(tOn) - X(0))); area.setAttribute("height", Y(0) - Y(s.w));
            const over = t > tEmpty + 1e-9;
            dark.setAttribute("x", X(tOn)); dark.setAttribute("y", Y(s.w)); dark.setAttribute("width", over ? X(t) - X(tOn) : 0); dark.setAttribute("height", Y(0) - Y(s.w));
            const aw = X(tOn) - X(0), ah = Y(0) - Y(s.w), big = aw > 70 && ah > 26;
            areaT.setAttribute("x", big ? X(tOn / 2) : X(tOn) + 6); areaT.setAttribute("y", big ? Y(s.w / 2) + 6 : Math.max(y0 + 14, Y(s.w) - 8)); areaT.setAttribute("class", "ealab" + (big ? "" : " out"));
            areaT.textContent = cadet ? "" : `${num(useNow)} Wh`;
            darkT.setAttribute("x", (X(tOn) + X(t)) / 2); darkT.setAttribute("y", Y(s.w / 2) + 5);
            darkT.textContent = over && X(t) - X(tOn) > 40 && ah > 18 ? T({ cadet: "dark", recruit: "dark", operative: "empty" }) : "";
            const hx = X(s.t), hy = Y(s.w);
            gx.setAttribute("x1", hx); gx.setAttribute("x2", hx); gx.setAttribute("y1", hy); gx.setAttribute("y2", y1);
            gy.setAttribute("x1", x0); gy.setAttribute("x2", hx); gy.setAttribute("y1", hy); gy.setAttribute("y2", hy);
            tagT.setAttribute("x", hx + 6); tagT.setAttribute("y", y1 - 8); tagT.textContent = `${num(s.t, 1)} h`;
            tagW.setAttribute("x", x0 + 4); tagW.setAttribute("y", hy - 7); tagW.textContent = `${s.w} W`;
            handle.setAttribute("cx", hx); handle.setAttribute("cy", hy);
            batt.set(1 - useNow / cap);
            whT.textContent = cadet ? "" : `${num(cap)} Wh`;
            leftT.textContent = cadet ? (useNow >= cap - 1e-9 ? "empty" : "") : `${num(cap - useNow)} Wh ${T({ recruit: "left", operative: "left" })}`;
            leftT.setAttribute("class", "ebleft" + anchor + (useNow >= cap - 1e-9 ? " empty" : ""));
            if (devArt) devArt.set(t < tEmpty - 1e-9); // it runs until the battery is empty
          },
        };
      }
      function equation() {
        const cap = WH[s.bat], u = used(s), d = devOf(s.w), name = d ? T(d.n) : `${s.w} W`, tE = runsFor(s);
        if (cadet) {
          eqMain.textContent = `${name} · ${num(s.t, 1)} ${s.t === 1 ? "hour" : "hours"}`;
          eqSub.textContent = Math.abs(u - cap) < 1e-9 ? "The battery is empty, right on time!" : u < cap ? "The battery still has some energy left." : `The battery ran out after ${num(tE, 1)} hours.`;
        } else if (tier === "operative") {
          eqMain.textContent = `E = P × t = ${s.w} W × ${num(s.t, 1)} h = ${num(u)} Wh`;
          eqSub.textContent = `I = P ÷ V = ${num(s.w / VOLTS, 2)} A · ${num(cap)} Wh ${u <= cap + 1e-9 ? `− ${num(u)} = ${num(cap - u)} Wh left` : `runs out at t = ${num(tE, 2)} h`}`;
        } else {
          eqMain.textContent = `${s.w} W × ${num(s.t, 1)} h = ${num(u)} Wh`;
          eqSub.textContent = u <= cap + 1e-9 ? `${bname(s.bat)}: ${num(cap)} − ${num(u)} = ${num(cap - u)} Wh left` : `${bname(s.bat)} holds ${num(cap)} Wh: empty after ${num(tE, 1)} hours, then dark`;
        }
      }
      function jobs() {
        jobsEl.innerHTML = "";
        JOBS.forEach((j, k) => {
          const li = document.createElement("li"), on = !free && k === job;
          li.className = (finished.has(k) ? "done" : "") + (on ? " on" : "");
          li.innerHTML = `<span class="n">${finished.has(k) ? "✓" : k + 1}</span><b></b>${on ? "<span class=\"ask\"></span>" : ""}`;
          li.querySelector("b").textContent = j.title;
          if (on) li.querySelector(".ask").textContent = j.ask;
          jobsEl.appendChild(li);
        });
      }
      function say() {
        const j = JOBS[job], cap = WH[s.bat], left = cap - used(s);
        let cls = "", html = "";
        if (free) {
          cls = "good";
          html = esc(T({ cadet: "You answered all three! Try your own: how long does the big battery run the string lights?", recruit: "All three questions use one rule: watt-hours = watts × hours. Try your own: what's the most power two car batteries can give all night?", operative: "One relation, three forms. Free play: find the largest constant load 1,200 Wh carries through 12 h, and its current." }));
        } else if (met(j, s)) {
          cls = "good";
          html = `<b>${esc(T({ cadet: "Yes!", recruit: "That's it!", operative: "Correct." }))}</b> ${esc(j.yay(s))}`;
          html += job < JOBS.length - 1 ? ` <button type="button" class="btn small enext">${esc(T({ cadet: "Next question", recruit: "Next question", operative: "Next problem" }))}</button>` : ` <i>${esc(T({ cadet: "All three done!", recruit: "That's all three of June's questions.", operative: "All three solved." }))}</i>`;
        } else if (!j.ready(s)) {
          cls = "";
          html = `<b>${esc(j.title)}</b> ${esc(j.setup)}`;
        } else if (j.fit) {
          cls = "bad";
          html = `<b>${esc(j.title)}</b> ${esc(T({ cadet: "", recruit: `${num(used(s))} Wh is more than the ${bname(s.bat).toLowerCase()} holds (${num(cap)} Wh): dark after ${num(runsFor(s), 1)} hours. Pick a bigger battery.`, operative: `E = ${num(used(s))} Wh > ${num(cap)} Wh: empty at t = ${num(runsFor(s), 1)} h. More storage.` }))}`;
        } else {
          cls = left > 0 ? "" : "bad";
          const h = num(runsFor(s), j.vary === "w" || tier === "operative" ? 2 : 1);
          html = `<b>${esc(j.title)}</b> ${esc(j.vary === "w"
            ? (left > 0 ? T({ recruit: `${num(left)} Wh still in the battery at sunrise. You can use more power.`, operative: `${num(left)} Wh unused at t = 12 h: raise P.` }) : T({ recruit: `Too much power: the battery is empty after ${h} hours, before the night is over.`, operative: `Overdrawn: empty at t = ${h} h. Lower P.` }))
            : (left > 0 ? T({ cadet: "There's still energy left. Keep going!", recruit: `${num(left)} Wh still in the battery. Keep going.`, operative: `${num(left)} Wh unused.` }) : T({ cadet: "Too far! The battery ran out. Go back a little.", recruit: `Too far: the battery is empty after ${h} hours, and the striped part is dark.`, operative: `Overdrawn: empty at t = ${h} h.` })))}`;
        }
        fb.className = "feedback " + cls;
        fb.innerHTML = html;
        const nx = fb.querySelector(".enext");
        if (nx) { nx.setAttribute("data-tip", "June's next question."); nx.onclick = () => { E.Sound.play("click"); job++; s = { ...JOBS[job].set }; render(true); }; }
      }
      function render(sweep) {
        if (anim) { cancelAnimationFrame(anim); anim = 0; }
        if (!free && JOBS[job] && met(JOBS[job], s) && !finished.has(job)) {
          finished.add(job); ghosts.push({ ...s }); E.Sound.play("win");
        }
        batBtns.forEach((b, k) => b.setAttribute("aria-pressed", k === s.bat));
        devBtns.forEach((b, k) => b.setAttribute("aria-pressed", DEV[k].w === s.w));
        for (const k in outs) outs[k].el.textContent = num(s[k], 1) + outs[k].unit;
        const key = `${pick()}|${s.bat}|${s.w}|${ghosts.length}`; // the hours alone only move things
        if (!sc || key !== sceneKey) { sc = scene(); sceneKey = key; }
        svg.setAttribute("aria-label", `${devOf(s.w) ? T(devOf(s.w).n) : s.w + " W"} for ${num(s.t, 1)} hours on the ${bname(s.bat).toLowerCase()}: ${num(used(s))} watt-hours of ${num(WH[s.bat])}.`);
        equation(); jobs(); say();
        setNext(finished.size === JOBS.length);
        const to = s.t, from = sweep ? 0 : to;
        if (!sweep || E.RM) { sc.at(to); return; }
        const t0 = performance.now(), ms = 700;
        const tick = (now) => {
          if (!card.isConnected) return;
          const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          sc.at(from + (to - from) * e);
          anim = k < 1 ? requestAnimationFrame(tick) : 0;
        };
        sc.at(from);
        anim = requestAnimationFrame(tick);
      }
      // drag (or tap) the corner: Cadets move the hours only, everyone else both
      let dragging = false;
      const toGraph = (e) => {
        const L = LAY[layout], [x0, y0, x1, y1] = L.p, pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        return { inside: p.x > x0 - 24 && p.x < x1 + 24 && p.y > y0 - 24 && p.y < y1 + 24, t: ((p.x - x0) / (x1 - x0)) * TMAX, w: ((y1 - p.y) / (y1 - y0)) * WMAX };
      };
      const moveTo = (e) => { const g = toGraph(e); change(() => { s.t = g.t; if (!cadet) s.w = g.w; }, false); };
      svg.addEventListener("pointerdown", (e) => { const g = toGraph(e); if (!g.inside) return; dragging = true; svg.setPointerCapture(e.pointerId); svg.classList.add("dragging"); moveTo(e); });
      svg.addEventListener("pointermove", (e) => { if (dragging) moveTo(e); });
      const stop = () => { if (!dragging) return; dragging = false; svg.classList.remove("dragging"); };
      svg.addEventListener("pointerup", stop); svg.addEventListener("pointercancel", stop);
      svg.addEventListener("keydown", (e) => {
        const k = { ArrowRight: ["t", TS], ArrowLeft: ["t", -TS], ArrowUp: ["w", WS], ArrowDown: ["w", -WS] }[e.key];
        if (!k || (cadet && k[0] === "w")) return;
        e.preventDefault(); change(() => { s[k[0]] += k[1]; }, false);
      });
      svg.setAttribute("data-tip", T({ cadet: "Drag across, or use the arrow keys, to change the hours.", recruit: "Drag the orange corner, or use the arrow keys: across for hours, up for watts.", operative: "Drag the corner or use the arrow keys: → t, ↑ P." }));
      const onResize = () => { if (!card.isConnected) return window.removeEventListener("resize", onResize); if (pick() !== layout) render(false); };
      window.addEventListener("resize", onResize);
      render(true);
    },

    budget(card) {
      const bot = { name: "MINE", body: 1, sensor: 0, brain: 2, tool: 1, color: 0 };
      let touched = false;
      card.innerHTML = `<h3>Fit a robot under 75 kg</h3><p>This robot is too heavy. Swap parts until it fits.</p>
        <div class="mini"><canvas aria-label="Your robot"></canvas><div>
        <div class="lbl">Body</div><div class="chips" data-slot="body"></div>
        <div class="lbl">Sensor</div><div class="chips" data-slot="sensor"></div>
        <div class="lbl">Tool</div><div class="chips" data-slot="tool"></div>
        <div style="margin-top:12px" class="readout"><b class="wt"></b>of 75 kg</div>
        <div class="meter" style="margin-top:6px"><i></i></div></div></div><div class="fb"></div>`;
      const cv = card.querySelector("canvas");
      const draw = () => {
        const { ctx, w, h } = E.fit(cv);
        ctx.clearRect(0, 0, w, h); ctx.fillStyle = "#2b2a30"; ctx.fillRect(0, h * 0.85, w, h * 0.15);
        E.drawBot(ctx, bot, w / 2 - 10, h * 0.85, Math.min(w / 4.4, h / 3.3), 1, performance.now() / 1000, {});
      };
      const update = () => {
        ["body", "sensor", "tool"].forEach((slot) => {
          const el = card.querySelector(`[data-slot="${slot}"]`); el.innerHTML = "";
          E.PARTS[slot].forEach((p, i) => {
            const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", bot[slot] === i);
            b.innerHTML = `${esc(p.n)}<em>${p.wt} kg</em>`;
            b.onclick = () => { bot[slot] = i; touched = true; E.Sound.play("click"); update(); };
            el.appendChild(b);
          });
        });
        const wt = E.statsOf(bot).wt, over = wt > E.MAXW;
        card.querySelector(".wt").textContent = wt + " kg";
        const m = card.querySelector(".meter"); m.classList.toggle("over", over); m.firstElementChild.style.width = Math.min(100, (wt / 75) * 100) + "%";
        setFb(card, !over, `<b>${over ? "Too heavy!" : "It fits!"}</b> ${over ? "The motors can't move it. Swap a heavy part for a lighter one." : `You gave up some strength to stay under the limit. That's a trade-off. ${75 - wt} kg left over.`}`);
        setNext(!over && touched);
        draw();
      };
      update();
      let raf; const loop = () => { if (!cv.isConnected) return cancelAnimationFrame(raf); draw(); raf = requestAnimationFrame(loop); }; loop();
    },

    thrust(card) {
      const st = { material: 2, lift: 6 };
      card.innerHTML = `<h3>Can your car lift itself?</h3><p>Pick a body and add lift nozzles. Get thrust-to-weight above 1.0.</p>
        <div class="mini"><canvas aria-label="Forces on the car"></canvas><div>
        <div class="lbl">Body material</div><div class="chips" id="t-mat"></div>
        <div class="slider" style="margin-top:12px"><div class="row"><span>Lift nozzles (1.6 kN each)</span><b id="t-n"></b></div><input type="range" id="t-lift" min="0" max="16" step="1" aria-label="Lift nozzles"></div>
        <div class="readout" style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><b id="t-tw"></b>thrust ÷ weight</div><div><b id="t-kg"></b>mass</div></div></div></div><div class="fb"></div>`;
      const cv = card.querySelector("canvas");
      let reached = false;
      const calc = () => {
        const S = F.sheet({ ...F.DEFAULT_DESIGN, material: st.material, lift: st.lift });
        return S;
      };
      const draw = (S) => {
        const { ctx, w, h } = E.fit(cv);
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h * 0.5, L = w * 0.42, H = L * 0.28;
        ctx.fillStyle = "#f46524"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2;
        E.rr(ctx, cx - L / 2, cy - H / 2, L, H, H * 0.4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#141316"; [-0.3, 0.3].forEach((k) => { ctx.beginPath(); ctx.arc(cx + L * k, cy + H / 2, H * 0.28, 0, 7); ctx.fill(); });
        for (let i = 0; i < st.lift; i++) {
          const x = cx - L * 0.4 + (i * L * 0.8) / Math.max(1, st.lift - 1);
          const g = ctx.createLinearGradient(0, cy + H / 2, 0, cy + H / 2 + H * 1.4); g.addColorStop(0, "rgba(191,230,255,.9)"); g.addColorStop(1, "rgba(56,167,240,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 3, cy + H / 2); ctx.lineTo(x + 3, cy + H / 2); ctx.lineTo(x + 7, cy + H / 2 + H * 1.4); ctx.lineTo(x - 7, cy + H / 2 + H * 1.4); ctx.fill();
        }
        const base = h * 0.28, wl = base, tl = base * (S.lift / S.weight);
        const arrow = (x, y1, y2, col, label, right) => {
          ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
          const d = y2 > y1 ? 1 : -1; ctx.beginPath(); ctx.moveTo(x, y2 + d * 6); ctx.lineTo(x - 9, y2 - d * 8); ctx.lineTo(x + 9, y2 - d * 8); ctx.fill();
          ctx.font = `700 ${Math.max(11, Math.round(w * 0.035))}px "JetBrains Mono", monospace`; if (right === "below") { ctx.textAlign = "right"; ctx.fillText(label, x + 10, y2 + 22); }
          else if (right === "above") { ctx.textAlign = "left"; ctx.fillText(label, x - 10, y2 - 14); }
          else { ctx.textAlign = right ? "left" : "right"; ctx.fillText(label, x + (right ? 12 : -12), y1 + (y2 - y1) * 0.6); }
        };
        arrow(cx + L * 0.56, cy, Math.min(cy + wl, h - 34), "#38a7f0", `WEIGHT ${F.kN(S.weight)}`, "below");
        if (st.lift) arrow(cx - L * 0.56, cy, Math.max(cy - tl, 34), "#ff8a50", `THRUST ${F.kN(S.lift)}`, "above");
      };
      const update = () => {
        const el = card.querySelector("#t-mat"); el.innerHTML = "";
        F.MATERIALS.forEach((m, i) => {
          const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", st.material === i);
          b.innerHTML = `${esc(m.n)}<em>${m.kg} kg</em>`; b.onclick = () => { st.material = i; E.Sound.play("click"); update(); };
          el.appendChild(b);
        });
        card.querySelector("#t-lift").value = st.lift; card.querySelector("#t-n").textContent = st.lift;
        const S = calc();
        card.querySelector("#t-tw").textContent = S.tw.toFixed(2); card.querySelector("#t-tw").style.color = S.tw >= 1 ? "var(--good)" : "var(--bad)";
        card.querySelector("#t-kg").textContent = F.kg(S.kg);
        if (S.tw >= 1) reached = true;
        setFb(card, S.tw >= 1, `<b>${S.tw >= 1 ? "Liftoff!" : "Not enough thrust."}</b> ${F.kN(S.lift)} ÷ ${F.kN(S.weight)} = ${S.tw.toFixed(2)}. ${S.tw >= 1 ? "Thrust beats weight, so the car can climb." : "Add nozzles or pick a lighter body."}`);
        setNext(reached);
        draw(S);
      };
      card.querySelector("#t-lift").addEventListener("input", (e) => { st.lift = +e.target.value; update(); });
      update();
    },

    falling(card) {
      let h = 5, moved = false;
      card.innerHTML = `<h3>How hard will it land?</h3><p>Drag the height and watch the landing speed.</p>
        <div class="slider"><div class="row"><span>Peak height</span><b id="f-h"></b></div><input type="range" id="f-range" min="1" max="20" step="0.5" aria-label="Peak height in meters"></div>
        <div class="readout" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><b id="f-v"></b>landing speed</div><div><b id="f-k"></b>same speed in km/h</div></div>
        <div class="lbl">Can an aluminum car survive? (Its body takes 2 m/s on top of the landing gear.)</div><div id="f-gear" style="display:grid;gap:6px"></div><div class="fb"></div>`;
      const gears = F.GEARS.map((g) => ({ n: g.n, max: g.absorb + F.MATERIALS[1].str }));
      const update = () => {
        const v = Math.sqrt(2 * F.G * h);
        card.querySelector("#f-range").value = h; card.querySelector("#f-h").textContent = h + " m";
        card.querySelector("#f-v").textContent = v.toFixed(1) + " m/s"; card.querySelector("#f-k").textContent = Math.round(v * 3.6) + " km/h";
        card.querySelector("#f-gear").innerHTML = gears.map((g) => {
          const ok = v <= g.max, pct = Math.min(100, (v / g.max) * 100);
          return `<div class="verdict" style="display:grid;grid-template-columns:7em 1fr auto;gap:10px;align-items:center"><b>${g.n} gear</b><div class="meter${ok ? "" : " over"}"><i style="width:${pct}%"></i></div><span style="color:${ok ? "var(--good)" : "var(--bad)"};font-weight:700">${ok ? "survives" : "crashes"}</span></div>`;
        }).join("");
        if (moved) setFb(card, true, `<b>Notice:</b> from 5 m you hit at ${Math.sqrt(2 * F.G * 5).toFixed(1)} m/s, but from 20 m at ${Math.sqrt(2 * F.G * 20).toFixed(1)} m/s. Four times higher, twice as fast.`);
        setNext(moved);
      };
      card.querySelector("#f-range").addEventListener("input", (e) => { h = +e.target.value; moved = true; update(); });
      update();
    },

    sonar(card) {
      const SN = window.Sensors, key = cur.step, V = 3; // V: on-screen speed of sound in m/s, super slow motion
      const span = (SN.SENSORS.ultrasonic.cone * Math.PI) / 180, MAX = SN.SENSORS.ultrasonic.range;
      const TARGETS = [["Hard wall", "wall", 0, "A flat, hard wall facing the sensor."], ["Pillow", "soft", 0, "Soft and fluffy, like a couch cushion."], ["Tilted wall", "wall", 45, "A hard wall turned 45° away from the sensor."]];
      const TASKS = [["ok", "Get an echo from the hard wall"], ["absorb", "Ping the pillow"], ["tilt", "Ping the tilted wall"], ["far", "Find a wall too far away to hear"]];
      const st = { t: 0, d: 2, ping: null, done: {} };
      card.innerHTML = `<h3>Ultrasonic simulator</h3><p>Pick a target, set the distance, and press <b>Ping</b>. The sound moves in super slow motion so you can watch it. Predict first: will the pillow send back an echo?</p>
        <div class="sim"><canvas aria-label="Top view: a robot's ultrasonic sensor pings a target"></canvas></div>
        <div class="simrow"><div class="chips" id="u-t"></div><button class="btn" id="u-ping" type="button" data-tip="Send one chirp and time how long the echo takes.">Ping!</button></div>
        <div class="slider" data-tip="Move the target closer or farther. The sensor's max range is about 4 m."><div class="row"><span>Distance to target</span><b id="u-d"></b></div><input type="range" id="u-range" min="0.5" max="5" step="0.1" aria-label="Distance to target in meters"></div>
        <div class="readout simout"><div tabindex="0" data-tip="Time since the chirp, in milliseconds (thousandths of a second)."><b id="u-time">0.0 ms</b>echo timer</div><div tabindex="0" data-tip="What the robot decides from the echo, right or wrong."><b id="u-says">?</b>robot thinks</div></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="u-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#u-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const reset = () => { st.ping = null; q("#u-time").textContent = "0.0 ms"; q("#u-says").textContent = "?"; q("#u-says").style.color = ""; };
      const chips = () => {
        const el = q("#u-t"); el.innerHTML = "";
        TARGETS.forEach(([n, , , tip], i) => {
          const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.setAttribute("aria-pressed", st.t === i); b.setAttribute("data-tip", tip);
          b.onclick = () => { st.t = i; E.Sound.play("click"); reset(); chips(); };
          el.appendChild(b);
        });
      };
      q("#u-range").value = st.d; q("#u-d").textContent = st.d.toFixed(1) + " m";
      q("#u-range").addEventListener("input", (e) => { st.d = +e.target.value; q("#u-d").textContent = st.d.toFixed(1) + " m"; reset(); });
      q("#u-ping").onclick = () => {
        const [, surface, tilt] = TARGETS[st.t], res = SN.read("ultrasonic", surface, st.d, tilt);
        // no echo: the sensor waits a little past when one would have arrived, then gives up
        st.ping = { t0: performance.now(), res, end: res.ok ? 2 * st.d : 2 * Math.min(st.d, MAX) + 0.6, fin: false };
        q("#u-says").textContent = "listening..."; q("#u-says").style.color = ""; E.Sound.play("scan");
      };
      const finish = (p) => {
        p.fin = true;
        q("#u-time").textContent = SN.fmtTime(p.end / SN.SOUND);
        q("#u-says").textContent = p.res.ok ? `wall at ${p.res.dist.toFixed(2)} m` : "path is clear!";
        q("#u-says").style.color = p.res.ok ? "var(--good)" : "var(--bad)";
        st.done[p.res.reason] = true; tasks();
        const all = TASKS.every(([k]) => st.done[k]);
        if (all) { cur.ok[key] = true; setNext(true); }
        setFb(card, p.res.ok || all, `<b>${p.res.ok ? "Echo!" : "No echo."}</b> ${p.res.why}${all ? "<br><b>All 4 experiments done!</b> Now you know what fools an ultrasonic sensor." : ""}`);
        E.Sound.play(p.res.ok ? "beep" : "miss");
      };
      const draw = (now) => {
        const { ctx, w, h } = E.fit(cv), s = w / 5.9, X = (x) => (x + 0.35) * s, cy = h * 0.45, p = st.ping, [, surface, tilt] = TARGETS[st.t], tx = X(st.d);
        const fs = Math.max(10, Math.round(s * 0.14)), ry = h - fs - 8;
        ctx.clearRect(0, 0, w, h);
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.textAlign = "center";
        ctx.fillStyle = "rgba(56,167,240,.07)"; ctx.beginPath(); ctx.moveTo(X(0), cy); ctx.arc(X(0), cy, 7 * s, -span, span); ctx.closePath(); ctx.fill();
        // target
        ctx.lineWidth = 2; ctx.strokeStyle = "#141316";
        if (surface === "soft") {
          ctx.fillStyle = "#b98be0"; E.rr(ctx, tx, cy - 0.5 * s, 0.35 * s, s, 0.14 * s); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "rgba(20,19,22,.35)"; [-0.17, 0.17].forEach((k) => { ctx.beginPath(); ctx.moveTo(tx + 0.06 * s, cy + k * s); ctx.lineTo(tx + 0.29 * s, cy + k * s); ctx.stroke(); });
        } else {
          ctx.save(); ctx.translate(tx, cy); if (tilt) ctx.rotate((tilt * Math.PI) / 180);
          ctx.fillStyle = "#8a8792"; ctx.fillRect(0, -1.6 * s, 0.12 * s, 3.2 * s); ctx.strokeRect(0, -1.6 * s, 0.12 * s, 3.2 * s); ctx.restore();
        }
        // ruler on top of the target so its labels stay readable
        ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.fillStyle = "#aaa6b0"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X(0), ry); ctx.lineTo(X(5.4), ry); ctx.stroke();
        for (let m = 0; m <= 5; m++) { ctx.beginPath(); ctx.moveTo(X(m), ry - 5); ctx.lineTo(X(m), ry + 5); ctx.stroke(); ctx.fillText(m + " m", X(m), h - 4); }
        ctx.strokeStyle = "rgba(255,93,93,.5)"; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(X(MAX), fs + 8); ctx.lineTo(X(MAX), ry - 8); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#ff8a8a"; ctx.fillText("max range", X(MAX), fs + 2);
        // robot with its sensor on the front
        ctx.fillStyle = "#f46524"; ctx.strokeStyle = "#141316"; E.rr(ctx, X(-0.32), cy - 0.24 * s, 0.32 * s, 0.48 * s, 0.08 * s); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#2468b3"; ctx.fillRect(X(-0.02), cy - 0.16 * s, 0.05 * s, 0.32 * s);
        ctx.fillStyle = "#cfd2d8"; [-0.08, 0.08].forEach((k) => { ctx.beginPath(); ctx.arc(X(0.03), cy + k * s, 0.045 * s, 0, 7); ctx.fill(); });
        if (!p) return;
        const r = Math.min(p.end, (V * (now - p.t0)) / 1000), reason = p.res.reason;
        if (!p.fin) q("#u-time").textContent = SN.fmtTime(r / SN.SOUND);
        const ring = (x, a, rad, alpha) => { if (rad <= 0 || alpha <= 0) return; ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, cy, rad * s, a - span, a + span); ctx.stroke(); ctx.globalAlpha = 1; };
        ctx.strokeStyle = "#38a7f0"; ctx.lineWidth = 3;
        [0, 0.15, 0.3].forEach((lag, k) => {
          const rk = r - lag, fade = [1, 0.55, 0.25][k], back = rk - st.d;
          if (reason === "far") { if (rk < Math.min(st.d, MAX + 0.6)) ring(X(0), 0, rk, fade * (1 - rk / (MAX + 0.6))); return; } // fades out as it spreads
          if (reason === "absorb") { if (rk < st.d + 0.35) ring(X(0), 0, rk, back < 0 ? fade : fade * (1 - back / 0.35)); return; } // dies inside the pillow
          if (back < 0) ring(X(0), 0, rk, fade);
          else if (reason === "ok" && back < st.d) ring(tx, Math.PI, back, fade); // echo heads home
          else if (reason === "tilt" && back < 2) ring(tx, -Math.PI / 2, back, fade); // bounces away sideways
        });
        if (!p.fin && r >= p.end) finish(p);
        if (p.fin) {
          ctx.font = `700 ${Math.round(fs * 1.5)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "left";
          ctx.fillStyle = p.res.ok ? "#4fd18b" : "#ff5d5d"; ctx.fillText(p.res.ok ? "ECHO!" : "NO ECHO", X(-0.3), cy - 0.4 * s);
        }
      };
      chips(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    lidar(card) {
      const SN = window.Sensors, key = cur.step, W = 10, H = 6, R = 0.3, CX = 6.3, CY = 3, RAYS = 240, SPIN = 1.5;
      const MYST = {
        Square: [[-0.65, -0.65], [0.65, -0.65], [0.65, 0.65], [-0.65, 0.65]],
        Triangle: [[-0.6, -0.75], [0.75, 0], [-0.6, 0.75]],
        Diamond: [[-0.8, 0], [0, -0.8], [0.8, 0], [0, 0.8]],
        Circle: SN.circle(0, 0, 0.7).pts,
      };
      const names = Object.keys(MYST), answer = names[Math.floor(Math.random() * names.length)];
      // a triangle can point either way, so from the front it can look like the square or the diamond
      const flip = answer === "Triangle" && Math.random() < 0.5 ? -1 : 1;
      const myst = { pts: MYST[answer].map(([x, y]) => [CX + x * flip, CY + y]), surface: "wall" };
      const furniture = [{ ...SN.box(0.5, 0.4, 2.7, 1.2, "soft"), n: "couch" }, { ...SN.box(7.6, 4.9, 9.6, 5.6, "wall"), n: "shelf" }, { ...SN.box(3.4, 4.3, 4.3, 5.2, "wall"), n: "box" }];
      const solid = [...furniture, myst], segs = SN.segments([SN.box(0, 0, W, H, "wall"), ...solid]);
      const st = { x: 1.6, y: 3, a: 0, pts: [], hit: null, moved: 0, drag: false, solved: false, last: 0, shown: 0 };
      const view = { s: 1, ox: 0, oy: 0 };
      card.innerHTML = `<h3>Lidar mystery room</h3><p>The robot's spinning laser paints a blue dot everywhere it hits. Something is hiding in the middle of the room. <b>Drag the robot</b> (or tap where it should go) to look from different sides.</p>
        <div class="sim room"><canvas tabindex="0" aria-label="Top view of a room. Drag the robot, or use the arrow keys, to move it. Blue dots show what its lidar sees."></canvas></div>
        <div class="readout simout"><div tabindex="0" data-tip="How far the laser went before it hit something."><b id="l-d">-</b>laser distance</div><div tabindex="0" data-tip="Time for the laser to go out and come back, in nanoseconds (billionths of a second)."><b id="l-t">-</b>light's round trip</div></div>
        <div class="lbl">What's hiding in the middle of the room?</div><div class="chips" id="l-q"></div><p class="hint" id="l-hint"></p><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const free = (x, y) => x > R && x < W - R && y > R && y < H - R && solid.every((sh) => !SN.inside(sh.pts, x, y)) && segs.every((sg) => SN.segDist(sg, x, y) >= R);
      const ready = () => st.moved >= 2.5;
      const choices = () => {
        const el = q("#l-q"); el.innerHTML = "";
        names.forEach((n) => {
          const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.disabled = st.solved || !ready();
          if (st.solved && n === answer) b.className = "right";
          b.onclick = () => {
            if (n === answer) {
              st.solved = true; cur.ok[key] = true; setNext(true); E.Sound.play("win"); choices();
              setFb(card, true, `<b>Yes, it's a ${answer.toLowerCase()}!</b> From one spot you only see the side facing you. Lidar only sees what its laser can reach, so you had to look from more than one side.`);
            } else { b.className = "wrong"; E.Sound.play("miss"); setFb(card, false, `<b>Not quite.</b> Drive to the other side of the shape and look at the dots again.`); }
          };
          el.appendChild(b);
        });
        q("#l-hint").textContent = st.solved ? "" : ready() ? "Make your guess. Not sure? Keep exploring." : "Explore first: move the robot around the room.";
      };
      const moveTo = (x, y) => {
        if (!free(x, y)) return;
        const wasReady = ready(); st.moved += Math.hypot(x - st.x, y - st.y); st.x = x; st.y = y;
        if (ready() !== wasReady) choices();
      };
      const toWorld = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - view.ox) / view.s, (e.clientY - r.top - view.oy) / view.s]; };
      cv.addEventListener("pointerdown", (e) => { st.drag = true; try { cv.setPointerCapture(e.pointerId); } catch {} moveTo(...toWorld(e)); });
      cv.addEventListener("pointermove", (e) => { if (st.drag) moveTo(...toWorld(e)); });
      ["pointerup", "pointercancel"].forEach((t) => cv.addEventListener(t, () => (st.drag = false)));
      cv.addEventListener("keydown", (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (d) { e.preventDefault(); moveTo(st.x + d[0] * 0.25, st.y + d[1] * 0.25); }
      });
      const draw = (now) => {
        const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
        for (let i = Math.round(dt * SPIN * RAYS); i > 0; i--) {
          st.a = (st.a + (2 * Math.PI) / RAYS) % (2 * Math.PI);
          st.hit = SN.cast(segs, st.x, st.y, st.a, "lidar");
          if (st.hit) st.pts.push([st.hit.x, st.hit.y]);
        }
        if (st.pts.length > 6000) st.pts.splice(0, st.pts.length - 6000);
        const { ctx, w, h } = E.fit(cv), s = Math.min(w / (W + 0.4), h / (H + 0.4)), ox = (w - W * s) / 2, oy = (h - H * s) / 2;
        Object.assign(view, { s, ox, oy });
        const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](ox + x * s, oy + y * s)); ctx.closePath(); };
        ctx.clearRect(0, 0, w, h);
        // the real room, faint: the robot itself only knows the dots
        ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.strokeRect(ox, oy, W * s, H * s);
        ctx.font = `600 ${Math.max(10, Math.round(s * 0.24))}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "rgba(255,255,255,.3)";
        furniture.forEach((f) => { path(f.pts); ctx.stroke(); const [x1, y1] = f.pts[0], [x2, y2] = f.pts[2]; ctx.fillText(f.n, ox + ((x1 + x2) / 2) * s, oy + ((y1 + y2) / 2) * s); });
        ctx.setLineDash([]);
        if (st.solved) { path(myst.pts); ctx.strokeStyle = "#ff8a50"; ctx.lineWidth = 3; ctx.stroke(); }
        else { ctx.font = `700 ${Math.round(s * 0.9)}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillText("?", ox + CX * s, oy + CY * s); }
        ctx.fillStyle = "#38a7f0"; const ds = Math.max(2, s * 0.035);
        for (const [x, y] of st.pts) ctx.fillRect(ox + x * s - ds / 2, oy + y * s - ds / 2, ds, ds);
        const rx = ox + st.x * s, ry = oy + st.y * s;
        if (st.hit) {
          ctx.strokeStyle = "rgba(255,93,93,.85)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(ox + st.hit.x * s, oy + st.hit.y * s); ctx.stroke();
          ctx.fillStyle = "#ff5d5d"; ctx.beginPath(); ctx.arc(ox + st.hit.x * s, oy + st.hit.y * s, 4, 0, 7); ctx.fill();
        }
        ctx.fillStyle = "#f46524"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(rx, ry, R * s, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#141316"; ctx.beginPath(); ctx.arc(rx, ry, R * 0.45 * s, 0, 7); ctx.fill();
        ctx.strokeStyle = "#ff5d5d"; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(st.a) * R * 0.45 * s, ry + Math.sin(st.a) * R * 0.45 * s); ctx.stroke();
        if (st.moved < 0.3) { ctx.font = `700 ${Math.max(11, Math.round(s * 0.26))}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#ffd23f"; ctx.fillText("drag me", rx, ry - R * s - 12); }
        ctx.textBaseline = "alphabetic";
        if (st.hit && now - st.shown > 250) { st.shown = now; q("#l-d").textContent = st.hit.dist.toFixed(2) + " m"; q("#l-t").textContent = SN.fmtTime(st.hit.time); } // slow enough to read
      };
      choices(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    showdown(card) {
      const SN = window.Sensors, key = cur.step, V = 2.5, VIEW = 3.45; // on-screen signal speed (m/s) and how many meters fit across
      const SENS = ["ultrasonic", "lidar", "infrared"];
      const TGT = [["wall", 0.6, "Wall", "A plain wall 0.6 m away."], ["glass", 0.6, "Glass door", "A clear glass door 0.6 m away."], ["soft", 0.6, "Couch", "A soft, fluffy couch 0.6 m away."], ["black", 0.6, "Black box", "A black box 0.6 m away."], ["wall", 3, "Far wall", "A plain wall 3 m away."]];
      const SENS_TIP = { ultrasonic: "Uses sound. Wide cone, reaches about 4 m.", lidar: "Uses a laser. One exact spot, reaches about 12 m.", infrared: "Uses invisible light. Short range: about 0.8 m." };
      const COL = { ultrasonic: "#38a7f0", lidar: "#ff5d5d", infrared: "#c58cff" };
      const st = { s: 0, t: 0, run: null, tested: {} };
      card.innerHTML = `<h3>Sensor showdown</h3><p>Pick a sensor and a target to test it. Find one thing that <b>each</b> sensor can't see.</p>
        <div class="sim"><canvas aria-label="Top view: a robot tests its sensor on a target"></canvas></div>
        <div class="lbl">Sensor</div><div class="chips" id="s-s"></div>
        <div class="lbl">Target</div><div class="chips" id="s-t"></div>
        <table class="rtab grid" aria-label="Results" data-tip="✓ means the sensor saw the target. ✗ means it missed."><thead><tr><th></th>${TGT.map((t) => `<th>${t[2]}</th>`).join("")}</tr></thead><tbody>
        ${SENS.map((k, i) => `<tr><th>${SN.SENSORS[k].n}</th>${TGT.map((_, j) => `<td id="c${i}-${j}"></td>`).join("")}</tr>`).join("")}</tbody></table>
        <ul class="tasks" id="s-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const blind = (i) => TGT.some((_, j) => st.tested[i + "," + j] === false);
      const table = () => SENS.forEach((_, i) => TGT.forEach((_, j) => {
        const c = q(`#c${i}-${j}`), v = st.tested[i + "," + j];
        c.textContent = v === undefined ? "" : v ? "✓" : "✗"; c.className = (v === undefined ? "" : v ? "yes" : "no") + (i === st.s && j === st.t ? " cur" : "");
      }));
      const tasks = () => { q("#s-tasks").innerHTML = SENS.map((k, i) => `<li${blind(i) ? ' class="done"' : ""}>Find ${SN.SENSORS[k].n}'s blind spot</li>`).join(""); };
      const test = () => {
        const [surface, dist] = TGT[st.t], k = SENS[st.s], res = SN.read(k, surface, dist), range = SN.SENSORS[k].range;
        // how far the signal travels on screen: to the target and back, through the glass, or until it dies out
        const out = res.reason === "far" ? range : res.reason === "pass" ? VIEW : dist;
        st.run = { t0: performance.now(), res, k, out, dur: (res.ok ? 2 * dist : out + 0.3) / V, fin: false };
        table();
      };
      const chips = (id, list, prop, tips) => {
        const el = q(id); el.innerHTML = "";
        list.forEach((label, i) => {
          const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.setAttribute("aria-pressed", st[prop] === i); b.setAttribute("data-tip", tips[i]);
          b.onclick = () => { st[prop] = i; E.Sound.play("click"); chips(id, list, prop, tips); test(); };
          el.appendChild(b);
        });
      };
      const finish = (run) => {
        run.fin = true; st.tested[st.s + "," + st.t] = run.res.ok; table(); tasks();
        const found = SENS.filter((_, i) => blind(i)).length;
        if (found === SENS.length) { cur.ok[key] = true; setNext(true); }
        setFb(card, run.res.ok || found === SENS.length, `<b>${SN.SENSORS[run.k].n} ${run.res.ok ? "reads " + run.res.dist.toFixed(2) + " m" : "sees nothing!"}</b> ${run.res.why}<br>${found === SENS.length ? "<b>You found every sensor's blind spot!</b> No sensor is perfect." : `Blind spots found: ${found} of ${SENS.length}.`}`);
        E.Sound.play(run.res.ok ? "beep" : "miss");
      };
      const draw = (now) => {
        const { ctx, w, h } = E.fit(cv), s = w / (VIEW + 0.45), X = (x) => (x + 0.45) * s, cy = h * 0.55, run = st.run, [surface, dist, label] = TGT[st.t], k = SENS[st.s], tx = X(dist);
        const fs = Math.max(10, Math.round(s * 0.11));
        ctx.clearRect(0, 0, w, h);
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.textAlign = "center";
        const range = SN.SENSORS[k].range;
        if (range < VIEW) {
          ctx.strokeStyle = "rgba(255,93,93,.5)"; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(X(range), fs + 8); ctx.lineTo(X(range), h - 6); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = "#ff8a8a"; ctx.fillText("max range", X(range), fs + 2);
        }
        // target
        ctx.lineWidth = 2; ctx.strokeStyle = "#141316";
        if (surface === "wall") { ctx.fillStyle = "#8a8792"; ctx.fillRect(tx, 0, 0.1 * s, h); ctx.strokeRect(tx, -2, 0.1 * s, h + 4); }
        if (surface === "glass") {
          ctx.fillStyle = "rgba(150,210,255,.22)"; ctx.strokeStyle = "rgba(190,230,255,.8)"; ctx.fillRect(tx, 0, 0.08 * s, h); ctx.strokeRect(tx, -2, 0.08 * s, h + 4);
          ctx.beginPath(); [0.3, 0.45].forEach((f) => { ctx.moveTo(tx + 0.01 * s, h * f); ctx.lineTo(tx + 0.07 * s, h * f - 0.12 * s); }); ctx.stroke();
        }
        if (surface === "soft") {
          ctx.fillStyle = "#9b6fd0"; E.rr(ctx, tx, cy - 0.6 * s, 0.5 * s, 1.2 * s, 0.12 * s); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "rgba(20,19,22,.35)"; [-0.2, 0.2].forEach((f) => { ctx.beginPath(); ctx.moveTo(tx + 0.08 * s, cy + f * s); ctx.lineTo(tx + 0.42 * s, cy + f * s); ctx.stroke(); });
        }
        if (surface === "black") { ctx.fillStyle = "#0c0c0e"; ctx.strokeStyle = "#55535c"; ctx.fillRect(tx, cy - 0.25 * s, 0.5 * s, 0.5 * s); ctx.strokeRect(tx, cy - 0.25 * s, 0.5 * s, 0.5 * s); }
        ctx.fillStyle = "#f4f1ea"; ctx.fillText(label, tx + 0.25 * s, surface === "wall" || surface === "glass" ? h - 8 : cy - 0.7 * s);
        // robot
        ctx.fillStyle = "#f46524"; ctx.strokeStyle = "#141316"; E.rr(ctx, X(-0.32), cy - 0.24 * s, 0.32 * s, 0.48 * s, 0.08 * s); ctx.fill(); ctx.stroke();
        ctx.fillStyle = COL[k]; ctx.beginPath(); ctx.arc(X(0), cy, 0.06 * s, 0, 7); ctx.fill();
        if (!run) return;
        const r = Math.min((V * (now - run.t0)) / 1000, run.dur * V), col = COL[run.k], back = r - run.out;
        ctx.strokeStyle = col; ctx.lineWidth = 3;
        if (run.k === "ultrasonic") {
          const span = (SN.SENSORS.ultrasonic.cone * Math.PI) / 180;
          const ring = (x, a, rad, al) => { if (rad <= 0 || al <= 0) return; ctx.globalAlpha = al; ctx.beginPath(); ctx.arc(x, cy, rad * s, a - span, a + span); ctx.stroke(); ctx.globalAlpha = 1; };
          if (back < 0) ring(X(0), 0, r, 1);
          else if (run.res.ok && back < run.out) ring(X(run.out), Math.PI, back, 1);
          else if (!run.res.ok) ring(X(0), 0, r, 1 - back / 0.3); // soaked up: fades into the couch
        } else {
          // light: a short flash travels out, then back (or through, or fades)
          if (run.k === "infrared") ctx.setLineDash([8, 5]);
          const flash = (a, b, al) => { if (al <= 0) return; ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(X(Math.max(0, a)), cy); ctx.lineTo(X(Math.max(0, b)), cy); ctx.stroke(); ctx.globalAlpha = 1; };
          if (back < 0) flash(r - 0.25, r, 1);
          else if (run.res.ok && back < run.out) flash(run.out - back, run.out - back + 0.25, 1);
          else if (!run.res.ok) flash(run.out - 0.25, run.out, 1 - back / 0.3);
          ctx.setLineDash([]);
        }
        if (!run.fin && r >= run.dur * V) finish(run);
        if (run.fin) {
          ctx.font = `700 ${Math.round(fs * 1.6)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "left";
          ctx.fillStyle = run.res.ok ? "#4fd18b" : "#ff5d5d"; ctx.fillText(run.res.ok ? `${run.res.dist.toFixed(2)} m` : "NOTHING", X(-0.4), cy - 0.45 * s);
        }
      };
      chips("#s-s", SENS.map((k) => SN.SENSORS[k].n), "s", SENS.map((k) => SENS_TIP[k])); chips("#s-t", TGT.map((t) => t[2]), "t", TGT.map((t) => t[3])); table(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    dcsim(card) {
      const MO = window.Motors, key = cur.step, LEN = 2; // the ramp is 2 m long
      // the ramps are the Racer's hill angles, so the numbers here are the ones students meet again in the game
      const [, MID, STEEP] = MO.RAMPS;
      const TASKS = [["stall", "Make the motor stall"], ["climb", `Climb the ${STEEP}° ramp`], ["best", `Find the fastest gear for the ${MID}° ramp`]];
      const RAMP_TIP = ["A flat track.", `A ${MID}° slope: as steep as the Big Hill on Garage Circuit in Robot Racer.`, `A ${STEEP}° slope: as steep as the climbs at Neon Peaks in Robot Racer.`];
      const GEAR_TIP = ["No gearbox: the motor turns the wheels directly.", "The motor turns 5 times for every wheel turn.", "The motor turns 20 times for every wheel turn.", "The motor turns 50 times for every wheel turn."];
      const st = { ramp: 2, gear: 0, volt: 1, run: null, done: {}, last: 0, puff: 0 };
      const fx = new E.FX();
      card.innerHTML = `<h3>Gearbox simulator</h3><p>Pick a ramp, a gearbox and a battery, then press <b>Go!</b> Predict first: can the robot climb the steep ramp with no gearbox?</p>
        <div class="sim"><canvas aria-label="Side view: a robot drives up a ramp. A diagram shows the motor gear turning the wheel gear."></canvas></div>
        <div class="lbl">Ramp</div><div class="chips" id="d-ramp"></div>
        <div class="lbl">Gearbox</div><div class="chips" id="d-gear"></div>
        <div class="simrow"><div><div class="lbl">Battery</div><div class="chips" id="d-volt"></div></div><button class="btn" id="d-go" type="button" data-tip="Drive up the ramp with these choices.">Go!</button></div>
        <div class="tq" tabindex="0" data-tip="The bar is the most twisting force the gearbox can give each wheel. The white line is what the ramp needs. Past the line, it climbs. Short of it, it stalls.">
          <div class="row"><span>Torque each wheel needs</span><b id="d-need">-</b></div><div class="row"><span>Most the motor and gears can give</span><b id="d-have">-</b></div>
          <div class="tqbar"><i id="d-havebar"></i><span id="d-needmark"></span></div></div>
        <div class="readout simout three"><div tabindex="0" data-tip="How fast the motor itself spins, in turns per minute."><b id="d-mrpm">-</b>motor rpm</div><div tabindex="0" data-tip="How fast the wheels turn, after the gearbox."><b id="d-wrpm">-</b>wheel rpm</div><div tabindex="0" data-tip="How fast the robot moves."><b id="d-spd">-</b>robot speed</div></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="d-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#d-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const rows = () => {
        chipRow(q("#d-ramp"), MO.RAMPS.map((r) => (r ? r + "° ramp" : "Flat")), RAMP_TIP, st.ramp, (i) => { st.ramp = i; reset(); });
        chipRow(q("#d-gear"), MO.GEARS.map((g) => (g === 1 ? "None (1:1)" : g + ":1")), GEAR_TIP, st.gear, (i) => { st.gear = i; reset(); });
        chipRow(q("#d-volt"), MO.VOLTS.map((v) => v + " V"), MO.VOLTS.map((v) => `A ${v}-volt battery. More volts make the motor spin faster and push harder.`), st.volt, (i) => { st.volt = i; reset(); });
      };
      const reset = () => {
        st.run = null; ["#d-mrpm", "#d-wrpm", "#d-spd", "#d-need", "#d-have"].forEach((s) => (q(s).textContent = "-"));
        q("#d-havebar").style.width = "0"; q("#d-needmark").style.left = "0"; rows();
      };
      q("#d-go").onclick = () => {
        const g = MO.GEARS[st.gear], r = MO.RAMPS[st.ramp], v = MO.VOLTS[st.volt], res = MO.drive(g, r, v);
        const secs = res.stalled ? 0 : LEN / res.speed; // real time to the top, squeezed into 1-6 s on screen
        st.run = { t0: performance.now(), res, g, r, v, secs, show: res.stalled ? 2.2 : Math.max(1, Math.min(6, secs)), fin: false };
        q(".fb").innerHTML = ""; // the last run's result would be confusing during this one
        const mx = Math.max(res.need, res.have) * 1.15;
        q("#d-need").textContent = res.need.toFixed(3) + " N·m"; q("#d-have").textContent = res.have.toFixed(3) + " N·m";
        q("#d-havebar").style.width = (res.have / mx) * 100 + "%"; q("#d-havebar").className = res.stalled ? "bad" : "";
        q("#d-needmark").style.left = (res.need / mx) * 100 + "%";
        q("#d-mrpm").textContent = res.stalled ? "0" : fmt0(res.motorRpm); q("#d-wrpm").textContent = res.stalled ? "0" : fmt0(res.wheelRpm);
        q("#d-spd").textContent = res.stalled ? "0 m/s" : res.speed.toFixed(2) + " m/s";
        E.Sound.play(res.stalled ? "miss" : "go");
      };
      const finish = (run) => {
        run.fin = true; const { res, g, r, v } = run;
        if (res.stalled) st.done.stall = true;
        if (!res.stalled && r === STEEP) st.done.climb = true;
        const best = !res.stalled && r === MID && g === MO.bestGear(MID, v);
        if (best) st.done.best = true;
        tasks();
        const all = TASKS.every(([k]) => st.done[k]);
        if (all) { cur.ok[key] = true; setNext(true); }
        const msg = res.stalled
          ? `<b>Stalled!</b> Each wheel needs ${res.need.toFixed(3)} N·m to move, but ${g === 1 ? "with no gearbox" : `through this ${g}:1 gearbox`} it can only get ${res.have.toFixed(3)} N·m. More gearing means more torque.`
          : `<b>Made it!</b> ${res.speed.toFixed(2)} m/s, so the 2 m ${r ? "ramp" : "track"} took ${run.secs.toFixed(1)} seconds. The motor spun ${fmt0(res.motorRpm)} rpm${g === 1 ? ", and with no gearbox the wheels spun just as fast" : `, and the ${g}:1 gearbox turned that into ${fmt0(res.wheelRpm)} rpm at the wheels`}.${best ? " That's the fastest gear for this ramp!" : ""}`;
        setFb(card, !res.stalled || all, msg + (all ? "<br><b>All 3 experiments done!</b> Gears trade speed for torque." : ""));
        E.Sound.play(res.stalled ? "miss" : "beep");
      };
      const draw = (now) => {
        const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
        const { ctx, w, h } = E.fit(cv), run = st.run, g = MO.GEARS[st.gear], r = run ? run.r : MO.RAMPS[st.ramp], th = (r * Math.PI) / 180;
        const gy = h * 0.88, x0 = w * 0.33, L = w * 0.6, cl = w * 0.11, rw = w * 0.02;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#2b2a30"; ctx.fillRect(0, gy, w, h - gy);
        const ex = x0 + Math.cos(th) * L, ey = gy - Math.sin(th) * L;
        ctx.strokeStyle = "#141316"; ctx.lineWidth = 2;
        if (r) { ctx.fillStyle = "#3a3842"; ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(ex, ey); ctx.lineTo(ex, gy); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(x0, gy - 1); ctx.lineTo(ex, gy - 1); ctx.stroke(); ctx.setLineDash([]); }
        ctx.fillStyle = "#4fd18b"; ctx.fillRect(ex - 2, ey - h * 0.13, 3, h * 0.13); ctx.beginPath(); ctx.moveTo(ex + 1, ey - h * 0.13); ctx.lineTo(ex + h * 0.07, ey - h * 0.1); ctx.lineTo(ex + 1, ey - h * 0.07); ctx.fill(); // finish flag
        const fs = Math.max(11, Math.round(h * 0.04));
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0"; ctx.textAlign = "left";
        ctx.fillText(r ? `${r}° ramp · 2 m` : "flat · 2 m", x0 + w * 0.05, gy + fs + 4);
        // where the robot is
        let along = 0, shake = 0, stalled = false;
        if (run) {
          const k = Math.min(1, (now - run.t0) / 1000 / run.show);
          if (run.res.stalled) { stalled = k < 1 || run.fin; shake = run.fin ? 0 : Math.sin(now / 16) * 2.2; } else along = k * (L - cl); // steady speed, like the real motor
          if (stalled && !run.fin && (st.puff -= dt) <= 0) { st.puff = 0.18; fx.burst(x0 + Math.cos(th) * cl * 0.45, gy - Math.sin(th) * cl * 0.45 - rw * 3.6, 2, { colors: ["#6d6a75", "#8a8792"], kind: "smoke", speed: 30, g: -60, life: 1.2, size: 6, drag: 0.95, angle: -Math.PI / 2, spread: 1 }); }
          if (!run.fin && k >= 1) finish(run);
        }
        const roll = along / rw; // wheels roll without slipping
        const cx = x0 + Math.cos(th) * (along + cl / 2), cy = gy - Math.sin(th) * (along + cl / 2);
        ctx.save(); ctx.translate(cx + shake, cy); ctx.rotate(-th); ctx.strokeStyle = "#141316"; ctx.lineWidth = 2;
        ctx.fillStyle = "#f46524"; E.rr(ctx, -cl / 2, -rw * 2.7, cl, rw * 1.8, rw * 0.4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = stalled ? "#ff5d5d" : "#cfd2d8"; E.rr(ctx, -cl * 0.22, -rw * 3.7, cl * 0.42, rw * 1.05, rw * 0.35); ctx.fill(); ctx.stroke();
        [-cl * 0.32, cl * 0.32].forEach((wx) => {
          ctx.fillStyle = "#222126"; ctx.beginPath(); ctx.arc(wx, -rw, rw, 0, 7); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "#8f8b98"; ctx.lineWidth = 2; for (let s = 0; s < 3; s++) { const a = roll + s * 2.094; ctx.beginPath(); ctx.moveTo(wx, -rw); ctx.lineTo(wx + Math.cos(a) * rw * 0.75, -rw + Math.sin(a) * rw * 0.75); ctx.stroke(); }
          ctx.strokeStyle = "#141316";
        });
        ctx.restore();
        fx.update(dt); fx.draw(ctx);
        // gear diagram (the same picture as the Racer's garage): the motor's small gear drives the wheel's big gear
        const R = Math.max(h * 0.09, 20), mr = Math.max(R / g, R * 0.07), py = h * 0.3, gx = w * 0.04 + 2 * mr + R + 6;
        const jitter = stalled && !(run && run.fin) ? Math.sin(now / 16) * 0.08 : 0;
        const gp = E.gearPair(ctx, gx, py, R, g, roll + jitter / g, { stalled });
        ctx.font = `600 ${Math.max(10, fs - 2)}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0"; ctx.textAlign = "left";
        ctx.fillText("motor gear → wheel gear", gp.left, py + R + fs + 6); ctx.textAlign = "center";
        ctx.font = `700 ${fs + 4}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#ffd23f";
        ctx.fillText(g === 1 ? "1:1" : `${g}:1`, (gp.motorX + gx) / 2, py - R - 12);
        if (stalled && !(run && run.fin)) { ctx.fillStyle = "#ff5d5d"; ctx.fillText("STALLED!", x0 + cl / 2, gy - h * 0.3); }
        if (run && run.fin && !run.res.stalled) { ctx.fillStyle = "#4fd18b"; ctx.fillText(`${run.secs.toFixed(1)} s`, ex - w * 0.04, ey - h * 0.16); }
        ctx.textAlign = "left";
      };
      rows(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    rulebot(card) {
      const R = window.Rulebot, key = cur.step, room = R.ROOM;
      const TASKS = [["wall", "Make it turn at a wall instead of bumping"], ["stairs", "Get past the stairs without falling"], ["clean", "Clean all 3 dirt spots"]];
      const DUR = 280; // ms per turn
      const st = { rules: R.START.map((r) => ({ ...r })), res: null, k: -1, t0: 0, playing: false, done: {} };
      card.innerHTML = `<h3>Program a robot vacuum</h3><p>Every turn, the vacuum checks its rules from the top and does the first one that's true. Fix its rules so it cleans the room. It starts in the top-left corner, facing right.</p>
        <div class="sim"><canvas aria-label="A room seen from above: a round robot vacuum, three dirt spots, and stairs going down along the bottom edge."></canvas></div>
        <p class="vstatus" id="vb-status" aria-live="polite">Press Run to watch it go.</p>
        <div class="rules" id="vb-rules"></div>
        <div class="btnrow"><button class="btn" id="vb-run" type="button" data-tip="Run your rules from the start and watch each turn.">Run</button><button class="btn ghost" id="vb-reset" type="button" data-tip="Put the vacuum and the dirt back where they started. Your rules stay.">Reset room</button></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="vb-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#vb-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const sel = (opts, val, tip, label) => { const el = document.createElement("select"); el.setAttribute("aria-label", label); el.setAttribute("data-tip", tip); opts.forEach((o, i) => { const op = document.createElement("option"); op.value = i; op.textContent = o; el.appendChild(op); }); el.value = val; return el; };
      const btn = (txt, cls, tip, label, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = txt; b.setAttribute("data-tip", tip); b.setAttribute("aria-label", label); b.onclick = () => { E.Sound.play("click"); fn(); }; return b; };
      function rules() {
        const box = q("#vb-rules"); box.innerHTML = "";
        st.rules.forEach((r, i) => {
          const row = document.createElement("div"); row.className = "rrow";
          const num = document.createElement("b"); num.textContent = i + 1;
          const ifl = document.createElement("span"); ifl.textContent = "IF";
          const c = sel(R.IF, r.c, "What the vacuum checks. \"always\" is true every turn.", `Rule ${i + 1} condition`);
          const thenl = document.createElement("span"); thenl.textContent = "THEN";
          const a = sel(R.DO, r.a, "What the vacuum does when this rule is the first true one.", `Rule ${i + 1} action`);
          c.onchange = () => { r.c = +c.value; changed(); }; a.onchange = () => { r.a = +a.value; changed(); };
          const up = btn("↑", "rdel rup", "Move this rule up, so it's checked sooner.", `Move rule ${i + 1} up`, () => { st.rules.splice(i - 1, 0, st.rules.splice(i, 1)[0]); changed(true); });
          up.disabled = i === 0;
          const del = btn("×", "rdel", "Remove this rule.", `Remove rule ${i + 1}`, () => { st.rules.splice(i, 1); changed(true); });
          row.append(num, ifl, c, thenl, a, up, del); box.appendChild(row);
        });
        const add = btn("+ Add a rule", "btn ghost radd", `Add another rule (up to ${R.MAX}). New rules go at the bottom.`, "Add a rule", () => { st.rules.push({ c: 1, a: 1 }); changed(true); });
        add.disabled = st.rules.length >= R.MAX; box.appendChild(add);
      }
      function changed(rebuild) { if (rebuild) rules(); reset(); }
      function reset() { st.res = null; st.k = -1; st.playing = false; highlight(-1); q("#vb-run").disabled = false; q("#vb-status").textContent = "Press Run to watch it go."; }
      function highlight(i) { [...q("#vb-rules").querySelectorAll(".rrow")].forEach((r, j) => r.classList.toggle("on", j === i)); }
      q("#vb-run").onclick = () => { E.Sound.play("go"); st.res = R.run(st.rules); st.k = 0; st.t0 = performance.now(); st.playing = true; q("#vb-run").disabled = true; showTurn(); };
      q("#vb-reset").onclick = () => { E.Sound.play("click"); reset(); };
      function showTurn() {
        const f = st.res.frames[st.k];
        if (!f) return;
        highlight(f.rule);
        const did = { bump: "BUMP! A wall is in the way.", fall: "It fell down the stairs!", move: "", turn: "", clean: "Dirt cleaned!", "nothing to clean": "There was no dirt here.", wait: "" }[f.what];
        q("#vb-status").textContent = `Turn ${st.k + 1}: ${f.rule < 0 ? "no rule is true, so it waits." : `rule ${f.rule + 1}, ${R.DO[st.rules[f.rule].a]}.`} ${did}`;
        if (f.what === "bump") E.Sound.play("hit"); else if (f.what === "clean") E.Sound.play("beep"); else if (f.what === "fall") E.Sound.play("miss");
      }
      function finish() {
        const res = st.res, msgs = []; st.playing = false;
        q("#vb-run").disabled = false;
        const newly = [];
        if (res.wallTurn && !st.done.wall) newly.push("wall");
        if (!res.fell && res.metStairs && !st.done.stairs) newly.push("stairs");
        if (res.allClean && !st.done.clean) newly.push("clean");
        newly.forEach((k) => (st.done[k] = true)); tasks();
        if (newly.length) E.Sound.play("win");
        const all = TASKS.every(([k]) => st.done[k]);
        if (all) { cur.ok[key] = true; setNext(true); }
        const dead = R.unreachable(st.rules), first = st.rules.findIndex((r) => r.c === 0);
        if (res.allClean) msgs.push(`<b>Spotless!</b> All 3 dirt spots cleaned in ${res.frames.length} turns, with no bumps and no falls.`);
        else if (dead.length) msgs.push(`<b>Rule ${dead[0] + 1} never ran.</b> Rule ${first + 1} (IF always) is true every turn, so the vacuum never looks below it. Move rule ${dead[0] + 1} up with ↑.`);
        else if (res.fell) msgs.push("<b>Oops, it drove down the stairs!</b> Add a rule for when stairs are ahead, above the drive rule.");
        else if (res.bumps) msgs.push("<b>It keeps bumping into the wall.</b> What should it do when a wall is ahead?");
        else if (!st.rules.some((r) => r.a === 3)) msgs.push(`<b>Safe, but it drove right over the dirt.</b> Cleaned ${res.cleaned} of 3. Add a rule for when there's dirt here.`);
        else msgs.push(`<b>Safe, but it's going in circles.</b> Cleaned ${res.cleaned} of 3. Watch where it gets stuck and try a different turn.`);
        if (all) msgs.push("<b>All 3 done!</b> You programmed a robot: Sense (IF), Think (pick the first true rule), Act (THEN).");
        setFb(card, res.allClean, msgs.join("<br>"));
      }
      const draw = (now) => {
        if (st.playing) {
          const n = st.res.frames.length;
          if (now - st.t0 > DUR) {
            if (st.k < n - 1) { st.k++; st.t0 = now; showTurn(); }
            else if (now - st.t0 > DUR * 1.5) finish();
          }
        }
        const { ctx, w, h } = E.fit(cv);
        ctx.clearRect(0, 0, w, h);
        const cs = Math.min((w - 24) / room.w, (h - 24) / room.h), ox = (w - cs * room.w) / 2, oy = (h - cs * room.h) / 2;
        ctx.fillStyle = "#55535c"; E.rr(ctx, ox - 7, oy - 7, cs * room.w + 14, cs * room.h + 14, 10); ctx.fill(); // walls
        for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) { ctx.fillStyle = (x + y) % 2 ? "#2f2d35" : "#36343d"; ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs); }
        room.stairs.forEach(([x, y]) => {
          ctx.fillStyle = "#141316"; ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
          for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(170,166,176,${0.5 - k * 0.11})`; ctx.fillRect(ox + x * cs + 3, oy + y * cs + 4 + k * cs * 0.24, cs - 6, cs * 0.1); }
        });
        const fs = Math.max(10, Math.round(cs * 0.2));
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#ff8a50"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("STAIRS", ox + (room.stairs[0][0] + room.stairs.length / 2) * cs, oy + room.stairs[0][1] * cs + cs * 0.5);
        const f = st.res && st.k >= 0 ? st.res.frames[st.k] : null, prev = !f ? room.start : st.k === 0 ? room.start : st.res.frames[st.k - 1];
        const dirt = f ? f.dirt.map((d) => d.split(",").map(Number)) : room.dirt;
        dirt.forEach(([x, y]) => { ctx.fillStyle = "#8a5a2b"; [[0.35, 0.4, 0.13], [0.6, 0.55, 0.1], [0.45, 0.68, 0.08], [0.66, 0.33, 0.07]].forEach(([a, b, r]) => { ctx.beginPath(); ctx.arc(ox + (x + a) * cs, oy + (y + b) * cs, r * cs, 0, 7); ctx.fill(); }); });
        // the vacuum, sliding and turning between turns
        const cur2 = f || room.start, p = f ? Math.min(1, (now - st.t0) / (DUR * 0.8)) : 1, e = E.ease.out(p);
        let da = cur2.d - prev.d; if (da > 2) da -= 4; if (da < -2) da += 4;
        let rx = prev.x + (cur2.x - prev.x) * e, ry = prev.y + (cur2.y - prev.y) * e, ang = (prev.d + da * e) * Math.PI / 2, sc = 1;
        if (f && f.what === "bump") { const b = Math.sin(p * Math.PI) * 0.18; rx += [1, 0, -1, 0][f.d] * b; ry += [0, 1, 0, -1][f.d] * b; }
        if (f && f.what === "fall") sc = 1 - e * 0.65;
        const cx = ox + (rx + 0.5) * cs, cy = oy + (ry + 0.5) * cs, r = cs * 0.36 * sc;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.globalAlpha = f && f.what === "fall" ? 1 - e * 0.5 : 1;
        ctx.fillStyle = "#f46524"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#f4f1ea"; ctx.lineWidth = r * 0.22; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, -0.9, 0.9); ctx.stroke(); // front bumper
        ctx.fillStyle = "#38a7f0"; ctx.beginPath(); ctx.arc(r * 0.35, 0, r * 0.16, 0, 7); ctx.fill(); // sensor
        ctx.restore(); ctx.globalAlpha = 1; ctx.textBaseline = "alphabetic";
      };
      rules(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    servosim(card) {
      const MO = window.Motors, key = cur.step;
      const BLOCKS = [[45, "#ff5d5d"], [135, "#38a7f0"]];
      const TASKS = [["b45", "Point the arm at the red block (45°)"], ["b135", "Point the arm at the blue block (135°)"], ["push", "Push the arm and watch it fix itself"]];
      const st = { ms: 1.5, angle: 90, done: {}, pushed: false, last: 0, shown: 0 };
      card.innerHTML = `<h3>Servo simulator</h3><p>Slide the pulse width to aim the servo's arm. The bottom shows the signal the robot's computer sends. Then push the arm and see what the servo does.</p>
        <div class="sim"><canvas aria-label="A servo with an arm that turns from 0 to 180 degrees, two target blocks, and the pulse signal underneath."></canvas></div>
        <div class="slider" data-tip="How long each pulse lasts, in milliseconds. 1.0 ms points to 0°, 1.5 ms to 90°, 2.0 ms to 180°."><div class="row"><span>Pulse width</span><b id="v-ms"></b></div><input type="range" id="v-range" min="1" max="2" step="0.05" aria-label="Pulse width in milliseconds"></div>
        <div class="simrow"><div class="readout simout" style="flex:1"><div tabindex="0" data-tip="The angle this pulse width asks for."><b id="v-target">-</b>target angle</div><div tabindex="0" data-tip="What the position sensor inside the servo measures right now."><b id="v-sense">-</b>sensor reads</div></div>
        <button class="btn ghost" id="v-push" type="button" data-tip="Shove the arm away from its target.">Push the arm</button></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="v-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#v-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const complete = (k, msg) => {
        if (st.done[k]) return;
        st.done[k] = true; tasks(); E.Sound.play("beep");
        const all = TASKS.every(([t]) => st.done[t]);
        if (all) { cur.ok[key] = true; setNext(true); }
        setFb(card, true, msg + (all ? "<br><b>All 3 done!</b> A servo is a tiny robot: Sense, Think, Act." : ""));
      };
      const setMs = (ms) => { st.ms = Math.round(ms * 100) / 100; q("#v-range").value = st.ms; q("#v-ms").textContent = st.ms.toFixed(2) + " ms"; };
      q("#v-range").addEventListener("input", (e) => setMs(+e.target.value));
      q("#v-push").onclick = () => { st.angle = Math.max(0, Math.min(180, st.angle + (st.angle < 120 ? 55 : -55))); st.pushed = true; E.Sound.play("hit"); };
      const draw = (now) => {
        const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
        const target = MO.servoAngle(st.ms);
        st.angle = MO.servoStep(st.angle, target, dt);
        const settled = Math.abs(st.angle - target) < 0.5;
        if (settled && target === 45) complete("b45", "<b>On target!</b> A 1.25 ms pulse means 45°.");
        if (settled && target === 135) complete("b135", "<b>On target!</b> A 1.75 ms pulse means 135°.");
        if (st.pushed && settled) { st.pushed = false; complete("push", "<b>It fixed itself!</b> The sensor saw the arm move, so the motor pushed it back. That's feedback."); }
        if (now - st.shown > 100) { st.shown = now; q("#v-target").textContent = fmtDeg(Math.round(target)); q("#v-sense").textContent = fmtDeg(Math.round(st.angle)); }
        const { ctx, w, h } = E.fit(cv);
        ctx.clearRect(0, 0, w, h);
        const scopeY = h * 0.7, cx = w / 2, cy = scopeY - h * 0.1, R = Math.min(w * 0.3, h * 0.46);
        const P = (deg, rad) => [cx + Math.cos((deg * Math.PI) / 180) * rad, cy - Math.sin((deg * Math.PI) / 180) * rad];
        const fs = Math.max(11, Math.round(h * 0.038));
        ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.stroke(); // protractor
        ctx.font = `600 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (let d = 0; d <= 180; d += 15) {
          const [x1, y1] = P(d, R), [x2, y2] = P(d, R - (d % 45 ? 6 : 12));
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          if (d % 45 === 0) { const [tx, ty] = P(d, R + fs * 1.3); ctx.fillText(d + "°", tx, ty); }
        }
        BLOCKS.forEach(([d, c]) => { const [bx, by] = P(d, R * 0.84), s = R * 0.12; ctx.fillStyle = c; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; E.rr(ctx, bx - s / 2, by - s / 2, s, s, 3); ctx.fill(); ctx.stroke(); });
        const [tx, ty] = P(target, R * 0.7); // where the pulse asks it to point
        ctx.strokeStyle = "rgba(255,138,80,.7)"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#2468b3"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; E.rr(ctx, cx - R * 0.42, cy - R * 0.12, R * 0.84, R * 0.32, 8); ctx.fill(); ctx.stroke(); // servo body
        const [ax, ay] = P(st.angle, R * 0.62);
        ctx.strokeStyle = "#141316"; ctx.lineWidth = R * 0.11; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ax, ay); ctx.stroke();
        ctx.strokeStyle = "#f4f1ea"; ctx.lineWidth = R * 0.075; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ax, ay); ctx.stroke(); ctx.lineCap = "butt";
        ctx.fillStyle = "#f4f1ea"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 0.07, 0, 7); ctx.fill(); ctx.stroke();
        // the signal: one pulse every 20 ms, drawn over a 40 ms window
        const sx = w * 0.06, sw = w * 0.88, sy = scopeY + h * 0.03, sh = h * 0.24, base = sy + sh * 0.85, top = sy + sh * 0.42, perMs = sw / 40;
        ctx.fillStyle = "#121116"; E.rr(ctx, sx, sy, sw, sh, 8); ctx.fill();
        ctx.strokeStyle = "rgba(79,209,139,.14)"; ctx.lineWidth = 1; for (let m = 0; m <= 40; m += 5) { ctx.beginPath(); ctx.moveTo(sx + m * perMs, sy); ctx.lineTo(sx + m * perMs, sy + sh); ctx.stroke(); }
        ctx.strokeStyle = "#4fd18b"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(sx, base);
        for (let p = 0; p < 2; p++) { const x = sx + (p * 20 + 2) * perMs; ctx.lineTo(x, base); ctx.lineTo(x, top); ctx.lineTo(x + st.ms * perMs, top); ctx.lineTo(x + st.ms * perMs, base); }
        ctx.lineTo(sx + sw, base); ctx.stroke();
        ctx.textAlign = "left"; ctx.fillStyle = "#4fd18b"; ctx.font = `600 ${Math.max(10, fs - 1)}px "JetBrains Mono", monospace`;
        ctx.fillText(`${st.ms.toFixed(2)} ms pulse, every 20 ms`, sx + 8, sy + fs * 0.9);
        ctx.textBaseline = "alphabetic";
      };
      setMs(st.ms); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    stepsim(card) {
      const MO = window.Motors, key = cur.step, PER = 360 / MO.STEPPER.stepsPerRev;
      const TASKS = [["quarter", "Make an exact quarter turn (90°)"], ["skip", "Make it skip steps"], ["full", "Make exactly one full turn (360°)"]];
      const STEPS = [10, 50, 100, 200], LOADS = ["light", "heavy"];
      const st = { si: 1, load: 0, rate: 400, sent: 0, moved: 0, run: null, done: {} };
      card.innerHTML = `<h3>Stepper simulator</h3><p>Pick how many steps to send, how fast, and how heavy the load is. The left side shows the coils switching on in order. Each run starts from 0°.</p>
        <div class="sim"><canvas aria-label="Left: a stepper's four coils and the magnet in the middle. Right: a dial showing where the shaft really is and where the controller thinks it is."></canvas></div>
        <div class="lbl">Steps to send</div><div class="chips" id="p-steps"></div>
        <div class="lbl">Load</div><div class="chips" id="p-load"></div>
        <div class="slider" data-tip="How many steps the controller sends each second. Too fast for the load and the motor can't keep up."><div class="row"><span>Speed</span><b id="p-rv"></b></div><input type="range" id="p-rate" min="100" max="1000" step="50" aria-label="Steps per second"></div>
        <div class="btnrow"><button class="btn" id="p-run" type="button" data-tip="Send the steps from 0°.">Run</button><button class="btn ghost" id="p-one" type="button" data-tip="Send a single step and watch the next coil switch on.">Step once</button></div>
        <div class="readout simout three"><div tabindex="0" data-tip="Steps the controller has sent."><b id="p-sent">0</b>steps sent</div><div tabindex="0" data-tip="Where the controller thinks the shaft is: steps × 1.8°."><b id="p-thinks">0°</b>controller thinks</div><div tabindex="0" data-tip="Where the shaft really is."><b id="p-real">0°</b>really turned</div></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="p-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#p-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const rows = () => {
        chipRow(q("#p-steps"), STEPS.map((n) => n + " steps"), STEPS.map((n) => `${n} × 1.8° = ${fmtDeg(n * PER)}`), st.si, (i) => { st.si = i; rows(); });
        chipRow(q("#p-load"), ["Light load", "Heavy load"], ["Easy to turn. It can follow up to 800 steps per second.", "Hard to turn. Past 250 steps per second it starts to slip."], st.load, (i) => { st.load = i; rows(); });
      };
      const readouts = () => { q("#p-sent").textContent = st.sent; q("#p-thinks").textContent = fmtDeg(st.sent * PER); q("#p-real").textContent = fmtDeg(st.moved * PER); };
      const setRate = (r) => { st.rate = r; q("#p-rate").value = r; q("#p-rv").textContent = r + " steps/s"; };
      q("#p-rate").addEventListener("input", (e) => setRate(+e.target.value));
      const complete = (msg, good) => {
        tasks();
        const all = TASKS.every(([t]) => st.done[t]);
        if (all) { cur.ok[key] = true; setNext(true); }
        setFb(card, good || all, msg + (all ? "<br><b>All 3 done!</b> Steppers are exact, as long as they don't skip." : ""));
      };
      q("#p-run").onclick = () => {
        if (st.run && !st.run.fin) return;
        const n = STEPS[st.si], load = LOADS[st.load];
        st.sent = 0; st.moved = 0;
        st.run = { t0: performance.now(), n, rate: st.rate, load, res: MO.stepperRun(n, st.rate, load), show: Math.max(0.8, Math.min(3, n / st.rate * 2)), fin: false };
        E.Sound.play("scan");
      };
      q("#p-one").onclick = () => {
        if (st.run && !st.run.fin) return;
        st.sent++; st.moved++; readouts(); E.Sound.play("click"); // single steps are slow, so they never slip
        if (st.sent === 50 && st.moved === 50 && !st.done.quarter) { st.done.quarter = true; complete("<b>Exactly 90°!</b> 50 steps × 1.8° = 90°.", true); }
      };
      const finish = (run) => {
        run.fin = true; const { n, res } = run;
        st.sent = n; st.moved = res.moved; readouts();
        if (res.moved < n) {
          st.done.skip = true; E.Sound.play("miss");
          complete(`<b>Skipped steps!</b> It sent ${n} steps, so the controller thinks the shaft turned ${fmtDeg(res.thinksDeg)}. It really turned ${fmtDeg(res.realDeg)}. With no sensor, nothing noticed. A slower speed or a lighter load keeps every step.`, false);
        } else {
          if (n === 50) st.done.quarter = true;
          if (n === 200) st.done.full = true;
          E.Sound.play("beep");
          complete(`<b>Every step landed.</b> ${n} steps × 1.8° = ${fmtDeg(res.realDeg)}, and the shaft really turned ${fmtDeg(res.realDeg)}.`, true);
        }
      };
      const draw = (now) => {
        const run = st.run;
        if (run && !run.fin) {
          const k = Math.min(1, (now - run.t0) / 1000 / run.show), sent = Math.floor(k * run.n);
          st.sent = sent; st.moved = MO.stepperRun(sent, run.rate, run.load).moved; readouts();
          if (k >= 1) finish(run);
        }
        const { ctx, w, h } = E.fit(cv);
        ctx.clearRect(0, 0, w, h);
        const fs = Math.max(11, Math.round(h * 0.04));
        // left: the simple model, four coils around a magnet
        const lx = w * 0.27, ly = h * 0.5, Rs = Math.min(w * 0.17, h * 0.36), active = st.sent % 4, rotor = st.moved % 4;
        ctx.strokeStyle = "#141316"; ctx.lineWidth = 2;
        ctx.fillStyle = "#2b2a30"; ctx.beginPath(); ctx.arc(lx, ly, Rs, 0, 7); ctx.fill(); ctx.stroke();
        MO.COILS.forEach((name, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 2, on = i === active;
          ctx.save(); ctx.translate(lx + Math.cos(a) * Rs * 0.72, ly + Math.sin(a) * Rs * 0.72); ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = on ? "#f46524" : "#55535c"; E.rr(ctx, -Rs * 0.16, -Rs * 0.14, Rs * 0.32, Rs * 0.28, 4); ctx.fill(); ctx.stroke();
          if (on) { ctx.shadowColor = "#f46524"; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0; }
          ctx.restore();
          ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = on ? "#ff8a50" : "#aaa6b0";
          ctx.fillText(name, lx + Math.cos(a) * (Rs + fs * 1.1), ly + Math.sin(a) * (Rs + fs * 1.1));
        });
        const ra = -Math.PI / 2 + (rotor * Math.PI) / 2; // the magnet points at the coil it last followed
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(ra);
        ctx.fillStyle = "#ff5d5d"; E.rr(ctx, 0, -Rs * 0.09, Rs * 0.42, Rs * 0.18, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#38a7f0"; E.rr(ctx, -Rs * 0.42, -Rs * 0.09, Rs * 0.42, Rs * 0.18, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f4f1ea"; ctx.font = `700 ${Math.round(Rs * 0.13)}px "JetBrains Mono", monospace`; ctx.fillText("N", Rs * 0.28, 1);
        ctx.restore();
        ctx.font = `600 ${Math.max(10, fs - 2)}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0";
        ctx.fillText(w < 520 ? "4-step model" : "simple model: 4 steps per turn", lx, h - fs * 0.8);
        if (active !== rotor) { ctx.font = `700 ${fs + 4}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#ff5d5d"; ctx.fillText("SKIPPED!", lx, ly - Rs - fs * 2.4); }
        // right: the real motor's shaft, 200 steps per turn
        const dx = w * 0.72, dy = h * 0.5, Rd = Math.min(w * 0.2, h * 0.38), realA = st.moved * PER, thinkA = st.sent * PER;
        const A = (deg) => -Math.PI / 2 + (deg * Math.PI) / 180;
        ctx.fillStyle = "#1b1a1e"; ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dx, dy, Rd, 0, 7); ctx.fill(); ctx.stroke();
        for (let s = 0; s < 200; s += 10) { const a = A(s * PER), long = s % 50 === 0; ctx.beginPath(); ctx.moveTo(dx + Math.cos(a) * Rd, dy + Math.sin(a) * Rd); ctx.lineTo(dx + Math.cos(a) * (Rd - (long ? 12 : 6)), dy + Math.sin(a) * (Rd - (long ? 12 : 6))); ctx.stroke(); }
        if (realA > 0) { ctx.strokeStyle = "rgba(79,209,139,.35)"; ctx.lineWidth = Rd * 0.12; ctx.beginPath(); ctx.arc(dx, dy, Rd * 0.8, A(0), A(Math.min(realA, 359.9))); ctx.stroke(); }
        const hand = (deg, col, dash, len) => { const a = A(deg); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(a) * Rd * len, dy + Math.sin(a) * Rd * len); ctx.stroke(); ctx.setLineDash([]); };
        if (thinkA !== realA) hand(thinkA, "#ff8a50", [7, 6], 0.9);
        hand(realA, "#f4f1ea", [], 0.78);
        ctx.fillStyle = "#f4f1ea"; ctx.beginPath(); ctx.arc(dx, dy, 6, 0, 7); ctx.fill();
        ctx.font = `600 ${Math.max(10, fs - 2)}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0";
        ctx.fillText(w < 520 ? "real: 200 steps/turn" : "real motor: 200 steps per turn", dx, h - fs * 0.8);
        ctx.fillStyle = "#f4f1ea"; ctx.fillText("white: really turned", dx, dy - Rd - fs * 1.6);
        if (thinkA !== realA) { ctx.fillStyle = "#ff8a50"; ctx.fillText("orange: controller thinks", dx, dy - Rd - fs * 0.5); }
        ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      };
      rows(); setRate(st.rate); readouts(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    motormatch(card) {
      const rows = [["Spin a drone's propellers super fast", "Brushless"], ["Move a robot arm's elbow to exactly 45°", "Servo"], ["Slide a 3D printer's nozzle to exact spots", "Stepper"], ["Drive the wheels of a robot car", "DC gearmotor"], ["Steer a toy car's front wheels left and right", "Servo"]];
      const opts = ["DC gearmotor", "Servo", "Stepper", "Brushless"];
      card.innerHTML = `<h3>Match the job to the motor</h3><p>Pick the best motor for each job. A motor can be the answer more than once.</p><div class="match"></div><div class="fb"></div>`;
      const box = card.querySelector(".match"), fb = card.querySelector(".fb");
      const check = () => {
        let right = 0, all = true;
        [...box.children].forEach((r, i) => {
          const v = r.querySelector("select").value; if (!v) { all = false; r.className = "mrow"; return; }
          const ok = v === rows[i][1]; right += ok; r.className = "mrow " + (ok ? "right" : "wrong");
        });
        const done = all && right === rows.length;
        fb.innerHTML = all ? `<div class="feedback ${done ? "good" : "bad"}"><b>${done ? "All correct!" : `${right} of ${rows.length} right.`}</b> ${done ? "Speed: brushless. Angles: servo. Exact steps: stepper. Nonstop wheels: DC gearmotor." : "Fix the red ones."}</div>` : "";
        if (done) cur.ok[cur.step] = true;
        setNext(done || !!cur.ok[cur.step]);
      };
      rows.forEach(([job]) => {
        const r = document.createElement("div"); r.className = "mrow";
        r.innerHTML = `<span></span><select aria-label="Motor" data-tip="Pick the motor that fits this job best."><option value="">Pick...</option>${opts.map((o) => `<option>${o}</option>`).join("")}</select>`;
        r.querySelector("span").textContent = job;
        r.querySelector("select").onchange = () => { E.Sound.play("click"); check(); };
        box.appendChild(r);
      });
      setNext(!!cur.ok[cur.step]);
    },

    armsim(card) {
      const AR = window.Arm, key = cur.step, B = Object.fromEntries(AR.BLOCKS.map((b) => [b.id, b])), R = AR.reach();
      const TASKS = [["green", "Touch the green block"], ["blue", "Touch the blue block"], ["red", "Try to reach the red block"]];
      const redDist = Math.hypot(B.red.x, B.red.y), redDir = (Math.atan2(B.red.y, B.red.x) * 180) / Math.PI;
      const st = { s: 120, e: -60, show: false, auto: null, byComputer: false, sol: 0, done: {}, shown: 0 };
      card.innerHTML = `<h3>Robot arm simulator</h3><p>Move the <b>shoulder</b> and <b>elbow</b> sliders to touch the blocks with the gripper.</p>
        <div class="sim"><canvas aria-label="Side view of a two-link robot arm on a table, with a green, a blue and a red block on stands."></canvas></div>
        <div class="slider" data-tip="Turns the whole arm at the base. 0° points right, 90° points up, 180° points left."><div class="row"><span>Shoulder</span><b id="a-sv"></b></div><input type="range" id="a-s" min="0" max="180" step="1" aria-label="Shoulder angle in degrees"></div>
        <div class="slider" data-tip="Bends the forearm. 0° keeps the arm straight. Negative bends it clockwise, positive counterclockwise."><div class="row"><span>Elbow</span><b id="a-ev"></b></div><input type="range" id="a-e" min="-150" max="150" step="1" aria-label="Elbow angle in degrees"></div>
        <div class="readout simout"><div tabindex="0" data-tip="Where the gripper is: x is sideways and y is up, measured from the shoulder."><b id="a-pos">-</b>hand position</div><div tabindex="0" data-tip="Straight-line distance from the shoulder to the gripper. It can never be more than 32 cm."><b id="a-dist">-</b>from the shoulder</div></div>
        <div class="btnrow"><button class="btn ghost" id="a-reach" type="button" aria-pressed="false" data-tip="Shade every spot the gripper can reach.">Show reach</button><button class="btn ghost" id="a-auto" type="button" data-tip="Let the computer work out the angles for the blue block (inverse kinematics). Press again to see the other way.">Computer: reach blue</button></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="a-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const tasks = () => { q("#a-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const sliders = () => { q("#a-s").value = Math.round(st.s); q("#a-e").value = Math.round(st.e); q("#a-sv").textContent = Math.round(st.s) + "°"; q("#a-ev").textContent = Math.round(st.e) + "°"; };
      const complete = (k, msg) => {
        if (st.done[k]) return;
        st.done[k] = true; tasks(); E.Sound.play(k === "red" ? "miss" : "beep");
        const all = TASKS.every(([t]) => st.done[t]);
        if (all) { cur.ok[key] = true; setNext(true); }
        setFb(card, true, msg + (all ? "<br><b>All 3 done!</b> An arm's reach is set by its links and joints." : ""));
      };
      const onSlide = () => { st.s = +q("#a-s").value; st.e = +q("#a-e").value; st.auto = null; st.byComputer = false; sliders(); };
      q("#a-s").addEventListener("input", onSlide); q("#a-e").addEventListener("input", onSlide);
      q("#a-reach").onclick = () => { st.show = !st.show; q("#a-reach").setAttribute("aria-pressed", st.show); q("#a-reach").textContent = st.show ? "Hide reach" : "Show reach"; E.Sound.play("click"); };
      q("#a-auto").onclick = () => {
        const up = st.sol % 2 === 0, sol = AR.inverse(B.blue.x, B.blue.y, up); st.sol++;
        st.auto = { from: { s: st.s, e: st.e }, to: { s: sol.shoulder, e: sol.elbow }, t0: performance.now(), up }; st.byComputer = true;
        E.Sound.play("scan");
        setFb(card, true, `<b>The computer solved it</b> with inverse kinematics: shoulder ${Math.round(sol.shoulder)}°, elbow ${Math.round(sol.elbow)}° (elbow ${up ? "up" : "down"}). Press again to see the other way.`);
      };
      const draw = (now) => {
        if (st.auto) {
          const k = Math.min(1, (now - st.auto.t0) / 900), z = E.ease.out(k);
          st.s = st.auto.from.s + (st.auto.to.s - st.auto.from.s) * z; st.e = st.auto.from.e + (st.auto.to.e - st.auto.from.e) * z; sliders();
          if (k >= 1) st.auto = null;
        }
        const { elbow, hand } = AR.forward(st.s, st.e), dist = Math.hypot(hand.x, hand.y);
        if (!st.byComputer) {
          for (const id of ["green", "blue"]) if (Math.hypot(hand.x - B[id].x, hand.y - B[id].y) < 1.8) complete(id, `<b>Got it!</b> Shoulder ${Math.round(st.s)}°, elbow ${Math.round(st.e)}° puts the gripper on the ${B[id].n}. You found the angles yourself, by trying.`);
          if (Math.abs(st.e) < 10 && Math.abs(st.s - redDir) < 8) complete("red", `<b>Out of reach.</b> The red block is ${redDist.toFixed(1)} cm from the shoulder, but the links only add up to ${R.max} cm (${AR.ARM.l1} + ${AR.ARM.l2}). No angles can reach it.`);
        }
        if (now - st.shown > 80) { st.shown = now; q("#a-pos").textContent = `${hand.x.toFixed(1)}, ${hand.y.toFixed(1)}`; q("#a-dist").textContent = dist.toFixed(1) + " cm"; }
        const { ctx, w, h } = E.fit(cv), sc = Math.min(w / 78, h / 41), ox = (w - 78 * sc) / 2 + 36 * sc, oy = h - 3 * sc;
        const P = (x, y) => [ox + x * sc, oy - y * sc];
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1; // 5 cm grid
        for (let x = -35; x <= 40; x += 5) { const [px] = P(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, oy); ctx.stroke(); }
        for (let y = 5; y <= 40; y += 5) { const [, py] = P(0, y); ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke(); }
        if (st.show) { // everywhere the gripper can reach (above the table)
          ctx.fillStyle = "rgba(79,209,139,.10)"; ctx.beginPath(); ctx.arc(ox, oy, R.max * sc, Math.PI, 0); ctx.arc(ox, oy, R.min * sc, 0, Math.PI, true); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "rgba(79,209,139,.6)"; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(ox, oy, R.max * sc, Math.PI, 0); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.fillStyle = "#2b2a30"; ctx.fillRect(0, oy, w, h - oy); ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(0, oy, w, 1.5); // table
        const fs = Math.max(10, Math.round(sc * 1.6));
        AR.BLOCKS.forEach((b) => { // blocks on stands
          const [bx, by] = P(b.x, b.y), [, base] = P(b.x, 0), half = 2 * sc;
          ctx.fillStyle = "#3a3842"; ctx.fillRect(bx - sc * 0.4, by + half, sc * 0.8, base - by - half);
          ctx.fillStyle = b.color; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; E.rr(ctx, bx - half, by - half, half * 2, half * 2, 3); ctx.fill(); ctx.stroke();
        });
        if (st.done.red) { const [bx, by] = P(B.red.x, B.red.y); ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#ff8a8a"; ctx.textAlign = "center"; ctx.fillText(`${redDist.toFixed(1)} cm away`, bx, by - 3 * sc); }
        const [sx, sy] = P(0, 0), [ex, ey] = P(elbow.x, elbow.y), [hx, hy] = P(hand.x, hand.y);
        ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke(); ctx.setLineDash([]); // shoulder-to-hand distance
        ctx.fillStyle = "#55535c"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 3.2 * sc, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); // base
        ctx.strokeStyle = "rgba(255,210,63,.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 5 * sc, 0, -(st.s * Math.PI) / 180, true); ctx.stroke(); // shoulder angle
        const link = (x1, y1, x2, y2, wdt, col) => { ctx.lineCap = "round"; ctx.strokeStyle = "#141316"; ctx.lineWidth = wdt + 5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.lineCap = "butt"; };
        link(sx, sy, ex, ey, 2 * sc, "#f46524"); link(ex, ey, hx, hy, 1.5 * sc, "#ff8a50");
        const ga = ((st.s + st.e) * Math.PI) / 180; // gripper fingers along the forearm
        ctx.strokeStyle = "#141316"; ctx.lineWidth = Math.max(3, sc * 0.6); ctx.lineCap = "round";
        [-0.6, 0.6].forEach((o) => { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ga + o) * 2 * sc, hy - Math.sin(ga + o) * 2 * sc); ctx.stroke(); });
        ctx.lineCap = "butt";
        [[sx, sy, 1.7], [ex, ey, 1.4]].forEach(([x, y, r]) => { ctx.fillStyle = "#2b2a30"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * sc, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#c9c5d1"; ctx.beginPath(); ctx.arc(x, y, r * sc * 0.4, 0, 7); ctx.fill(); });
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#ffd23f"; ctx.textAlign = "left";
        ctx.fillText(`${Math.round(st.s)}°`, sx + 5.5 * sc, sy - 1.2 * sc);
        if (st.byComputer) { ctx.fillStyle = "#38a7f0"; ctx.textAlign = "center"; ctx.fillText("computer is driving", w / 2, fs + 6); }
        ctx.textAlign = "left";
      };
      sliders(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },

    torquesim(card) {
      const AR = window.Arm, key = cur.step;
      const TASKS = [["fail", "Make the small servo give up"], ["strong", "Hold 200 g on the 30 cm arm"], ["smart", "Hold 200 g on the 30 cm arm with the small servo"]];
      const st = { w: 1, L: 1, sv: 0, ang: 0, run: null, done: {}, last: 0, puff: 0 };
      const fx = new E.FX();
      card.innerHTML = `<h3>Arm strength simulator</h3><p>Pick a block, an arm length and a servo, set the arm's angle, then press <b>Hold</b>. Can the shoulder servo hold it up?</p>
        <div class="sim tall"><canvas aria-label="Side view: a servo holds an arm with a block at the end. A line shows how far out the block is sideways."></canvas></div>
        <div class="lbl">Block</div><div class="chips" id="t-w"></div>
        <div class="lbl">Arm length</div><div class="chips" id="t-l"></div>
        <div class="lbl">Shoulder servo</div><div class="chips" id="t-sv"></div>
        <div class="slider" data-tip="How far above level the arm points. 0° is straight out sideways, 90° is straight up."><div class="row"><span>Arm angle</span><b id="t-av"></b></div><input type="range" id="t-ang" min="0" max="90" step="5" aria-label="Arm angle in degrees"></div>
        <div class="tq" tabindex="0" data-tip="The bar is how much torque the servo can give. The white line is how much it takes to hold this block here. Past the line, it holds. Short of it, it gives up.">
          <div class="row"><span>Torque needed (block + arm)</span><b id="t-need">-</b></div><div class="row"><span>Servo can give</span><b id="t-have">-</b></div>
          <div class="tqbar"><i id="t-havebar"></i><span id="t-needmark"></span></div></div>
        <div class="simrow"><div class="readout simout" style="flex:1"><div tabindex="0" data-tip="How far the block is from the joint, sideways. Only this distance counts for torque."><b id="t-d">-</b>sideways distance</div></div><button class="btn" id="t-hold" type="button" data-tip="Ask the servo to hold the arm at this angle.">Hold</button></div>
        <div class="lbl">Experiments</div><ul class="tasks" id="t-tasks"></ul><div class="fb"></div>`;
      const q = (sel) => card.querySelector(sel), cv = q("canvas");
      const cfg = () => { const kg = AR.WEIGHTS[st.w], L = AR.LENGTHS[st.L], sv = AR.SERVOS[st.sv]; return { kg, L, sv, d: L * Math.cos((st.ang * Math.PI) / 180), need: AR.holdTorque(kg, L, st.ang), have: sv.kgcm }; };
      const tasks = () => { q("#t-tasks").innerHTML = TASKS.map(([k, t]) => `<li${st.done[k] ? ' class="done"' : ""}>${t}</li>`).join(""); };
      const meter = () => { // live, so students can see the numbers change as they explore
        const c = cfg(), mx = Math.max(c.need, c.have) * 1.15;
        q("#t-need").textContent = c.need.toFixed(2) + " kg·cm"; q("#t-have").textContent = c.have + " kg·cm"; q("#t-d").textContent = c.d.toFixed(1) + " cm";
        q("#t-havebar").style.width = (c.have / mx) * 100 + "%"; q("#t-havebar").className = c.need > c.have ? "bad" : ""; q("#t-needmark").style.left = (c.need / mx) * 100 + "%";
        q("#t-av").textContent = st.ang + "°";
      };
      const rows = () => {
        chipRow(q("#t-w"), AR.WEIGHTS.map((k) => k * 1000 + " g"), AR.WEIGHTS.map((k) => `A ${k * 1000} g block in the gripper.`), st.w, (i) => { st.w = i; reset(); });
        chipRow(q("#t-l"), AR.LENGTHS.map((l) => l + " cm"), AR.LENGTHS.map((l) => `A ${l} cm arm from the shoulder to the gripper.`), st.L, (i) => { st.L = i; reset(); });
        chipRow(q("#t-sv"), AR.SERVOS.map((s) => `${s.n}: ${s.kgcm} kg·cm`), ["A small hobby servo, rated about 2 kg·cm.", "A standard-size hobby servo, rated about 10 kg·cm."], st.sv, (i) => { st.sv = i; reset(); });
      };
      const reset = () => { st.run = null; rows(); meter(); };
      q("#t-ang").addEventListener("input", (e) => { st.ang = +e.target.value; st.run = null; meter(); });
      q("#t-hold").onclick = () => {
        const c = cfg(); st.run = { t0: performance.now(), ...c, ok: c.need <= c.have, ang: st.ang, fin: false };
        q(".fb").innerHTML = ""; E.Sound.play("go");
      };
      const finish = (run) => {
        run.fin = true;
        if (!run.ok && run.sv.kgcm === AR.SERVOS[0].kgcm) st.done.fail = true;
        const big = run.ok && run.kg === 0.2 && run.L === 30;
        if (big) st.done.strong = true;
        if (big && run.sv.kgcm === AR.SERVOS[0].kgcm) st.done.smart = true;
        tasks();
        const all = TASKS.every(([t]) => st.done[t]);
        if (all) { cur.ok[key] = true; setNext(true); }
        const msg = run.ok
          ? `<b>Holding!</b> The block is ${run.d.toFixed(1)} cm out sideways, so it takes ${run.need.toFixed(2)} kg·cm. The servo can give ${run.have}.${big && run.sv.kgcm === AR.SERVOS[0].kgcm ? " Raising the arm made the sideways distance short enough for the small servo!" : ""}`
          : `<b>Too heavy!</b> At ${run.d.toFixed(1)} cm out sideways it takes ${run.need.toFixed(2)} kg·cm, but this servo only gives ${run.have}. Hold it closer, raise the arm, or use a stronger servo.`;
        setFb(card, run.ok || all, msg + (all ? "<br><b>All 3 done!</b> Torque is weight times sideways distance." : ""));
        E.Sound.play(run.ok ? "beep" : "miss");
      };
      const draw = (now) => {
        const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
        const run = st.run, c = cfg(), { ctx, w, h } = E.fit(cv);
        let ang = st.ang, shake = 0;
        if (run) {
          const k = Math.min(1, (now - run.t0) / 900);
          if (!run.ok) { ang = Math.max(-40, run.ang - 55 * E.ease.out(k)); shake = run.fin ? 0 : Math.sin(now / 15) * 1.5; if ((st.puff -= dt) <= 0 && !run.fin) { st.puff = 0.2; fx.burst(w * 0.17, h * 0.5, 2, { colors: ["#6d6a75"], kind: "smoke", speed: 30, g: -60, life: 1.1, size: 6, drag: 0.95, angle: -Math.PI / 2, spread: 1 }); } }
          if (!run.fin && k >= 1) finish(run);
        }
        ctx.clearRect(0, 0, w, h);
        const gy = h * 0.92, px = w * 0.17, py = h * 0.6, ppc = Math.min((w * 0.7) / 30, (py - h * 0.05) / 30), len = c.L * ppc, a = (ang * Math.PI) / 180; // the longest arm fits pointing up or sideways
        ctx.fillStyle = "#2b2a30"; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = "#3a3842"; ctx.fillRect(px - w * 0.018, py, w * 0.036, gy - py); // stand
        const failing = run && !run.ok;
        ctx.fillStyle = failing ? "#ff5d5d" : "#2468b3"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 2; E.rr(ctx, px - w * 0.06 + shake, py - h * 0.07, w * 0.12, h * 0.14, 8); ctx.fill(); ctx.stroke(); // servo
        const fs = Math.max(10, Math.round(h * 0.04));
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#f4f1ea"; ctx.textAlign = "center"; ctx.fillText(`${c.sv.kgcm} kg·cm`, px + shake, py + h * 0.07 + fs + 4);
        const tx = px + Math.cos(a) * len + shake, ty = py - Math.sin(a) * len;
        ctx.lineCap = "round"; ctx.strokeStyle = "#141316"; ctx.lineWidth = h * 0.05; ctx.beginPath(); ctx.moveTo(px + shake, py); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.strokeStyle = "#f46524"; ctx.lineWidth = h * 0.032; ctx.beginPath(); ctx.moveTo(px + shake, py); ctx.lineTo(tx, ty); ctx.stroke(); ctx.lineCap = "butt";
        ctx.fillStyle = "#f4f1ea"; ctx.strokeStyle = "#141316"; ctx.beginPath(); ctx.arc(px + shake, py, h * 0.03, 0, 7); ctx.fill(); ctx.stroke();
        const bs = h * (0.06 + c.kg * 0.25); // block hangs from the gripper; heavier blocks look bigger
        ctx.strokeStyle = "#aaa6b0"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + h * 0.05); ctx.stroke();
        ctx.fillStyle = "#8f8b98"; ctx.strokeStyle = "#141316"; E.rr(ctx, tx - bs / 2, ty + h * 0.05, bs, bs, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#141316"; ctx.font = `700 ${Math.max(9, Math.round(bs * 0.32))}px "JetBrains Mono", monospace`; ctx.fillText(`${c.kg * 1000}g`, tx, ty + h * 0.05 + bs / 2 + 4);
        // the sideways distance that counts
        const dy = gy - h * 0.05, dpx = px + c.d * ppc;
        ctx.strokeStyle = "#ffd23f"; ctx.fillStyle = "#ffd23f"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px, dy); ctx.lineTo(dpx, dy); ctx.stroke();
        [px, dpx].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, dy - 6); ctx.lineTo(x, dy + 6); ctx.stroke(); });
        ctx.setLineDash([3, 4]); ctx.strokeStyle = "rgba(255,210,63,.4)"; ctx.beginPath(); ctx.moveTo(dpx, dy); ctx.lineTo(dpx, ty + h * 0.05); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = `700 ${fs}px "JetBrains Mono", monospace`; ctx.fillText(`${c.d.toFixed(1)} cm sideways`, Math.max(px + 40, (px + dpx) / 2), dy - 8);
        if (run && run.fin) { ctx.font = `700 ${fs + 6}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = run.ok ? "#4fd18b" : "#ff5d5d"; ctx.fillText(run.ok ? "HOLDING" : "TOO HEAVY", w * 0.62, h * 0.14); }
        ctx.textAlign = "left";
        fx.update(dt); fx.draw(ctx);
      };
      q("#t-ang").value = st.ang; rows(); meter(); tasks(); setNext(!!cur.ok[key]);
      animate(cv, draw);
    },
  };

  // ---------------- presenting to a class ----------------
  // /learn?present (opened from the board): this tab takes over as the game's host. Each card is sent to the game,
  // quiz cards become polls on the students' devices, and the teacher reveals the answer when the class is ready.
  const present = (() => {
    const on = /[?&]present\b/.test(location.search) && !!window.baSocket;
    const api = { on, send() {}, quiz() {} };
    if (!on) return api;
    const socket = window.baSocket;
    const onConnect = (fn) => { socket.on("connect", fn); if (socket.connected) fn(); }; // the connection may already be up (made by the page's inline script)
    const back = /[?&]back=control\b/.test(location.search) ? { to: "/control", label: "Back to Mission Control", tip: "Stop presenting and go back to Mission Control, at the same step." } : { to: "/host", label: "Back to the game board", tip: "Stop presenting and go back to the game board. Students\' devices go back to normal." };
    let saved = null, ready = false, poll = null, onPoll = null, revealBtn = null;
    try { saved = JSON.parse(sessionStorage.getItem("ba-host")); } catch {}
    document.body.classList.add("present");
    const bar = document.createElement("div"); bar.className = "presentbar";
    bar.innerHTML = '<span id="pr-msg">Connecting to your game...</span><button class="btn ghost" id="pr-back" type="button" data-tip="Stop presenting and go back to the game board. Students\' devices go back to normal.">Back to the game board</button>';
    document.querySelector(".wrap").insertBefore(bar, document.querySelector(".wrap").children[1]);
    $("pr-back").textContent = back.label; $("pr-back").setAttribute("data-tip", back.tip);
    $("pr-back").onclick = () => { if (ready) socket.emit("host:lessonEnd", {}, () => (location.href = back.to)); else location.href = back.to; };
    if (!saved) { $("pr-msg").textContent = "No game found in this tab. Open the board (Host on the board) first, then press Present a lesson."; return api; }
    onConnect(() => socket.emit("host:resume", saved, (r) => {
      if (!r || !r.ok) { ready = false; $("pr-msg").textContent = "That game has ended. Go back to the board to start a new one."; return; }
      ready = true; $("pr-msg").innerHTML = `Presenting to game <b>${esc(r.code)}</b>. Students follow along on their devices.`; api.send();
    }));
    socket.on("room:poll", (p) => { poll = p; onPoll && onPoll(p); });
    // A presentation clicker (or Space and the arrows) runs the lesson (CLASS-1): forward shows a quiz's answer first, then goes
    // on. It stops at the last card, so one press too many never opens another lesson. Clickers send PageDown and PageUp, so
    // those work wherever the last click was; Space and the arrows are left to a button, slider or picture that's being used.
    $("next").setAttribute("data-tip", "The next card. Space, the right arrow or a presentation clicker works too, and shows a poll's answer first.");
    addEventListener("keydown", (e) => {
      const page = e.key === "PageDown" || e.key === "PageUp", fwd = [" ", "ArrowRight", "PageDown"].includes(e.key), bck = ["ArrowLeft", "PageUp"].includes(e.key);
      if (!cur || !(fwd || bck) || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const t = e.target.closest ? e.target : document.body;
      if (t.closest("input:not([type=range]), select, textarea") || (!page && t.closest("input, canvas, svg, [tabindex]")) || (e.key === " " && t.closest("button, a, summary"))) return;
      e.preventDefault();
      if (bck) $("prev").click();
      else if (revealBtn && revealBtn.isConnected && !revealBtn.disabled) revealBtn.click();
      else if (cur.step < LESSONS[cur.i].steps.length) $("next").click();
    });
    api.send = () => {
      if (!ready) return;
      if (!cur) { socket.emit("host:lessonEnd", {}); return; }
      const L = LESSONS[cur.i], s = L.steps[cur.step];
      socket.emit("host:lesson", { num: cur.i + 1, n: L.n, step: cur.step, steps: L.steps.length, quiz: s && s.type === "quiz" ? { q: s.q, options: s.options, answer: s.answer, explain: s.explain } : null });
    };
    // a quiz card on the board: live answer counts, then Reveal
    api.quiz = (s, card) => {
      const key = cur.step, id = `${cur.i + 1}-${key}`;
      card.innerHTML = `<h3>Class poll</h3><p class="big"></p><div class="choices2"></div><p class="pollmeta" aria-live="polite">Students: answer on your device!</p><div class="btnrow"><button class="btn" type="button" data-tip="Show the right answer on the board and on every device. Students who got it right earn a quiz point.">Reveal the answer</button></div><div class="fb"></div>`;
      card.querySelector(".big").textContent = s.q;
      const box = card.querySelector(".choices2"), meta = card.querySelector(".pollmeta"), reveal = revealBtn = card.querySelector(".btnrow .btn");
      s.options.forEach((o) => { const d = document.createElement("div"); d.className = "qopt poll"; d.innerHTML = '<span></span><div class="pbar2"><i></i></div><span class="pn">0</span>'; d.firstChild.textContent = o; box.appendChild(d); });
      const shown = (revealed, right, answered) => {
        [...box.children].forEach((d, i) => d.classList.toggle("right", revealed && i === s.answer));
        if (revealed) { reveal.disabled = true; setFb(card, true, `<b>${esc(s.options[s.answer])}</b> ${esc(s.explain)}${answered != null ? `<br>${right} of ${answered} got it right.` : ""}`); cur.ok[key] = true; setNext(true); }
      };
      onPoll = (p) => {
        if (p.id !== id || !card.isConnected) return;
        const max = Math.max(1, ...p.counts);
        [...box.children].forEach((d, i) => { d.querySelector("i").style.width = (p.counts[i] / max) * 100 + "%"; d.querySelector(".pn").textContent = `${p.counts[i]} pick${p.counts[i] === 1 ? "" : "s"}`; });
        meta.textContent = `${p.answered} of ${p.players} students answered`;
      };
      if (poll) onPoll(poll);
      reveal.onclick = () => socket.emit("host:reveal", { id }, (r) => { if (r && r.ok) { E.Sound.play("win"); shown(true, r.right, r.answered); } });
      setNext(!!cur.ok[key]);
      if (cur.ok[key]) shown(true);
    };
    return api;
  })();

  // ---------------- boot ----------------
  Promise.all([loadLessons(), loadGlossary().catch(() => []), loadSeason().catch(() => null)]).then(([data, glossary, season]) => {
    for (const g of glossary) for (const f of [g.term, ...g.forms]) GLOSS.set(glossKey(f), T(g.def));
    SEASON = season;
    try { const v = localStorage.getItem("cr-simple"); if (!(v === "1" || (v == null && navigator.connection && navigator.connection.saveData))) { const im = new Image(); im.onload = () => document.body.classList.add("painted"); im.src = "/assets/scenes/workshop.webp"; } } catch {}
    LESSONS = data.map(fromData);
    renderList();
    // #lesson-dcmotor opens a lesson by id; old #lesson-7 links still open by number
    const m = (location.hash || "").match(/^#lesson-([\w-]+)$/);
    const i = !m ? -1 : /^\d+$/.test(m[1]) ? +m[1] - 1 : LESSONS.findIndex((L) => L.id === m[1]);
    if (LESSONS[i]) openLesson(i);
    window.__learn = { LESSONS, storyOrder: () => storyOrder().map((x) => x.L.id) };
  }, () => { $("ptext").textContent = "The lessons didn't load. Check your connection, then refresh the page."; });
})();
