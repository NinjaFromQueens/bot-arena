/* Practice mode (one device): build bots and battle them.
   Uses the same engine as the tournament, so the rules match. */
(function () {
  const LOOK = { guide: { pic: "/img/home/crew-glitch.webp", name: "Glitch" }, color: "#4cc9f0" }; // the shared cards in this game's guide and chapter color (UI-1)
  const E = window.Engine;
  const { fit, rr, ease, clamp, bigText, FX, RM, COLORS, PARTS, statsOf, MAXW, codeOf, parseCode } = E;
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---------------- MY PART PICTURES ----------------
  // A student's photo of a drawn part replaces that part on this device (practice mode only, never sent anywhere).
  // Boxes use the art pack frames (see public/art-sample/README.md): the picture is fitted inside its slot's space.
  let myArt = store.get("rba-art", {});
  const ART_SPACE = { body: [-1, -0.78, 2, 0.78], sensor: [-0.48, -0.36, 0.96, 0.72], tool: [0, -0.34, 0.68, 0.68] };
  function fitBox(slot, aspect) {
    const [x, y, w, h] = ART_SPACE[slot], fw = Math.min(w, h * aspect), fh = fw / aspect;
    return slot === "body" ? [-fw / 2, -fh, fw, fh] : slot === "tool" ? [0, -fh / 2, fw, fh] : [-fw / 2, -fh / 2, fw, fh];
  }
  function applyArt() { return E.loadArt("/art/manifest.json", myArt).then(() => { renderRoster(); }); }
  let artSlot = null;
  function renderArtRows(bot) {
    const box = $("artrows"); if (!box) return; box.innerHTML = "";
    const P = bot.set === "new" && window.Arena2 ? Arena2.PARTS : PARTS; // a New-rules robot's parts (part numbers match where both have them)
    ["body", "sensor", "tool"].forEach((slot) => {
      const key = slot + "." + bot[slot], mine = !!myArt[key], row = document.createElement("div"); row.className = "artrow";
      row.innerHTML = `<div><b></b><span class="st${mine ? " on" : ""}">${mine ? "Your picture ✓" : "Drawn by the game"}</span></div><button class="btn ghost" type="button">${mine ? "Change" : "Upload"}</button><button class="btn ghost" type="button"${mine ? "" : " disabled"}>Remove</button>`;
      row.querySelector("b").textContent = `${slot[0].toUpperCase() + slot.slice(1)}: ${P[slot][bot[slot]].n}`;
      const [up, rm] = row.querySelectorAll("button");
      up.setAttribute("data-tip", `Upload a picture to use for the ${P[slot][bot[slot]].n}${slot === "tool" ? ". Draw it pointing right, held at the left end." : slot === "body" ? ", facing right." : "."}`);
      rm.setAttribute("data-tip", "Go back to the game's own drawing of this part.");
      up.onclick = () => { artSlot = { slot, key }; $("artfile").value = ""; $("artfile").click(); };
      rm.onclick = () => { delete myArt[key]; store.set("rba-art", myArt); E.Sound.play("click"); applyArt(); renderArtRows(builder.bot); };
      box.appendChild(row);
    });
  }
  $("artfile").addEventListener("change", () => {
    const file = $("artfile").files[0]; if (!file || !artSlot) return;
    const { slot, key } = artSlot, fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
        if ($("artwhite").checked) { const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) if (d.data[i] > 200 && d.data[i + 1] > 200 && d.data[i + 2] > 200) d.data[i + 3] = 0; x.putImageData(d, 0, 0); }
        myArt[key] = { src: c.toDataURL("image/png"), box: fitBox(slot, c.width / c.height) };
        store.set("rba-art", myArt);
        if (!store.get("rba-art", {})[key]) { delete myArt[key]; $("artmsg").textContent = "That picture is too big to save on this device. Try a smaller one."; return; }
        $("artmsg").textContent = ""; E.Sound.play("go"); applyArt(); renderArtRows(builder.bot); builder.celebrate();
      };
      img.onerror = () => { $("artmsg").textContent = "That file isn't a picture this browser can open."; };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });

  // ---------------- BUILD ----------------
  // Bot Arena's New rules (BAT-2, BAT-3): each rule set keeps its own robot (rba-bot, rba-bot-new) and its own code, and the
  // Arena tab fights by the rules picked here. Not in the offline copy.
  const A2 = window.Arena2;
  const NEW_OK = !!A2 && location.protocol !== "file:";
  const capOf = () => ({ cadet: 2, operative: 8 })[window.Tier ? Tier.current() : "recruit"] || 3; // how many rules: Cadet 2, Recruit 3, Operative 8
  let kitId = NEW_OK && store.get("rba-kit", "classic") === "new" ? "new" : "classic";
  const savedBot = (id) => (id === "new" ? A2.sanitizeBot(store.get("rba-bot-new", null), 100) : store.get("rba-bot", null)) || undefined;
  const builder = Builder.mount({
    kit: kitId, cap: capOf(), tier: window.Tier ? Tier.current() : "recruit",
    bot: savedBot(kitId),
    onChange(bot, over) {
      const isNew = kitId === "new";
      store.set(isNew ? "rba-bot-new" : "rba-bot", bot);
      $("code").textContent = isNew ? A2.codeOf(bot) : codeOf(bot);
      $("save").disabled = over; $("copy").disabled = over;
      renderArtRows(bot);
    },
  });
  const CODE_TIP = $("code").getAttribute("data-tip");
  function kitUi() {
    const isNew = kitId === "new";
    $("kit-classic").setAttribute("aria-pressed", !isNew); $("kit-new").setAttribute("aria-pressed", isNew);
    $("kitnote").textContent = isNew ? "The Arena tab fights by New rules now. Your Classic robots join in with the same parts, no armor and a Standard battery." : "";
    $("code").setAttribute("data-tip", isNew ? "Your New-rules code: your robot's name, a number for each part and the color, then armor and battery after the dot, then your own rules. Anyone who types it gets your exact robot." : CODE_TIP);
    $("arenarules").hidden = $("parena-w").hidden = !isNew;
  }
  function setKit(id) {
    if (id === kitId) return; // a fight left playing in the Arena tab is reset with the roster
    kitId = id; store.set("rba-kit", id); E.Sound.play("click");
    builder.useKit(id, savedBot(id)); kitUi(); renderRoster(); resetFight();
  }
  if (NEW_OK) {
    $("ruleset").hidden = false;
    $("kit-classic").onclick = () => setKit("classic");
    $("kit-new").onclick = () => setKit("new");
    kitUi();
  }
  let toastT;
  function toast(msg) { $("toast").textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => ($("toast").textContent = ""), 3500); }
  $("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(kitId === "new" ? A2.codeOf(builder.bot) : codeOf(builder.bot)); toast("Copied!"); }
    catch { const r = document.createRange(); r.selectNodeContents($("code")); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast("Code selected. Press Ctrl+C to copy."); }
  };
  $("save").onclick = () => {
    if (builder.overweight()) return;
    addToRoster(kitId === "new" ? A2.sanitizeBot(builder.bot, A2.MAXW) : builder.bot, false); E.Sound.play("win"); builder.celebrate();
    toast(`${builder.bot.name} joined the Arena roster!`);
  };

  // ---------------- ROSTER ----------------
  // One roster for both rule sets: New-rules robots (set "new") only show under New rules, where Classic robots fight too,
  // read the way a New class game reads them (Arena2.fromClassic).
  const SAMPLES = ["CRUSHER-12011", "ZIPZAP-00222", "SPIDEY-22113", "FLIPZ-31232", "BRAINY-20304-401322001"];
  const SAMPLES_NEW = ["FOXY-44461.21", "BULWARK-21113.31", "DRUMMER-02554.10"];
  const keyOf = (b) => (b.set === "new" ? A2.codeOf(b) : codeOf(b));
  const shows = (r) => kitId === "new" || r.set !== "new";
  const fighter = (r) => (r && kitId === "new" && r.set !== "new" ? A2.fromClassic(r, A2.MAXW) : r);
  let roster = store.get("rba-roster", null);
  if (!Array.isArray(roster) || !roster.length) roster = SAMPLES.map((c) => ({ ...parseCode(c), sample: true, w: 0, l: 0 }));
  roster = roster.filter((r) => (r.set === "new" ? A2 && A2.sanitizeBot(r, A2.MAXW) : E.sanitizeBot(r))); // drop bots made under old rules that are now invalid
  if (roster.filter((r) => r.set !== "new").length < 2) roster = [...SAMPLES.map((c) => ({ ...parseCode(c), sample: true, w: 0, l: 0 })), ...roster.filter((r) => r.set === "new")];
  if (A2) SAMPLES_NEW.forEach((c) => { const b = A2.parseCode(c); if (b && !roster.some((r) => keyOf(r) === keyOf(b))) roster.push({ ...b, sample: true, w: 0, l: 0 }); });
  let pick = [0, 1], activeCorner = 0, busy = false;

  function addToRoster(b, isSample) {
    const code = keyOf(b), i = roster.findIndex((r) => keyOf(r) === code);
    if (i >= 0) { if (b.look && roster[i].look !== b.look) { roster[i] = { ...roster[i], look: b.look }; store.set("rba-roster", roster); } return i; } // a new look for the same robot
    roster.push({ ...b, sample: !!isSample, w: 0, l: 0 }); store.set("rba-roster", roster); renderRoster();
    return roster.length - 1;
  }
  function setCorner(k) { activeCorner = k; $("cornerA").setAttribute("aria-pressed", k === 0); $("cornerB").setAttribute("aria-pressed", k === 1); }
  $("cornerA").onclick = () => { E.Sound.play("click"); setCorner(0); };
  $("cornerB").onclick = () => { E.Sound.play("click"); setCorner(1); };
  function renderRoster() {
    const vis = roster.map((r, i) => (shows(r) ? i : -1)).filter((i) => i >= 0);
    pick = pick.map((p) => clamp(p, 0, roster.length - 1));
    pick.forEach((p, k) => { if (!shows(roster[p])) pick[k] = vis.find((i) => i !== pick[1 - k]) ?? vis[0]; }); // a corner holding a New robot after switching to Classic
    const el = $("roster"); el.innerHTML = "";
    roster.forEach((r, i) => {
      if (!shows(r)) return;
      const row = document.createElement("button"); row.type = "button";
      row.className = "rbot" + (pick[0] === i ? " in-a" : "") + (pick[1] === i ? " in-b" : "");
      row.innerHTML = `<canvas width="80" height="80" aria-hidden="true"></canvas><div style="min-width:0"><div class="nm"></div><div class="meta"></div></div><div class="rec"></div>`;
      const nm = row.querySelector(".nm"); nm.textContent = r.name;
      if (r.sample) { const t = document.createElement("span"); t.className = "tag"; t.textContent = "sample"; nm.appendChild(t); }
      if (kitId === "new" && r.set !== "new") { const t = document.createElement("span"); t.className = "tag"; t.textContent = "classic"; nm.appendChild(t); }
      const P = r.set === "new" ? A2.PARTS : PARTS;
      row.querySelector(".meta").textContent = `${P.body[r.body].n} · ${P.sensor[r.sensor].n} · ${P.tool[r.tool].n}`;
      row.querySelector(".rec").innerHTML = `${r.w}W<br>${r.l}L`;
      row.setAttribute("aria-label", `${r.name}: put in the active corner`);
      row.setAttribute("data-tip", `Put ${r.name} in the selected corner. W and L are its wins and losses on this device.`);
      E.portrait(row.querySelector("canvas"), r, "#2b2a30");
      row.onclick = () => { if (busy) return; E.Sound.play("click"); pick[activeCorner] = i; setCorner(1 - activeCorner); renderRoster(); resetFight(); };
      el.appendChild(row);
    });
    $("cna").textContent = roster[pick[0]]?.name || "—"; $("cnb").textContent = roster[pick[1]]?.name || "—";
  }
  $("add").onclick = () => {
    const sp = window.Paintshop ? Paintshop.split($("addcode").value) : { robot: $("addcode").value, look: null }; // ROBOTCODE.LOOKCODE works too
    const nw = kitId === "new", b = nw ? A2.parseCode(sp.robot, 100) : parseCode(sp.robot); // New rules read Classic codes too
    if (b && sp.look) b.look = sp.look;
    if (!b) { $("addmsg").textContent = `That code doesn't look right. It should look like ${nw ? "ZAP-21013.01" : "ZAP-21013"}.`; return; }
    if ((nw ? A2.weight(b) : statsOf(b).wt) > MAXW) { $("addmsg").textContent = "That bot is over 75 kg, so it can't fight."; return; }
    if (busy) return;
    $("addmsg").textContent = ""; $("addcode").value = "";
    const i = addToRoster(b, false); pick[activeCorner] = i; setCorner(1 - activeCorner); renderRoster(); resetFight(); E.Sound.play("go");
  };
  $("addcode").addEventListener("keydown", (e) => { if (e.key === "Enter") $("add").click(); });
  $("randmatch").onclick = () => {
    const vis = roster.map((r, i) => (shows(r) ? i : -1)).filter((i) => i >= 0);
    if (busy || vis.length < 2) return;
    const a = (Math.random() * vis.length) | 0; let b; do { b = (Math.random() * vis.length) | 0; } while (b === a);
    pick = [vis[a], vis[b]]; renderRoster(); resetFight(); E.Sound.play("go");
  };


  function showWhy(x, A, B, pre = "") {
    const L = 1 - x.winner, loser = [A, B][L];
    $(pre + "why-h").textContent = `Why ${[A, B][x.winner].name} won`;
    $(pre + "why-r").innerHTML = "";
    x.sides[0].reasons.forEach((r) => { const li = document.createElement("li"); li.textContent = r; $(pre + "why-r").appendChild(li); });
    $(pre + "why-t").innerHTML = "<b></b> <span></span>"; $(pre + "why-t").firstChild.textContent = `Tip for ${loser.name}:`; $(pre + "why-t").lastChild.textContent = x.sides[L].tip;
    const tl = $(pre + "why-tl"); // a New fight's turn-by-turn story for both robots, and why a rule never ran
    if (tl) {
      tl.hidden = !x.sides[0].timeline; tl.open = false; $(pre + "why-tls").innerHTML = "";
      if (!tl.hidden) [A, B].forEach((bot, k) => {
        const col = document.createElement("div"), h = document.createElement("h5"), ol = document.createElement("ol");
        h.textContent = bot.name; h.style.color = k ? "var(--blue)" : "var(--orange-hi)"; col.append(h, ol);
        x.sides[k].timeline.forEach((t) => {
          const li = document.createElement("li"), end = !("rule" in t);
          li.className = end ? "end" : ""; li.innerHTML = '<span class="tn"></span><span></span>';
          li.firstChild.textContent = end ? "End" : `Turn ${t.t + 1}`; li.lastChild.textContent = t.text; ol.appendChild(li);
        });
        if (x.sides[k].unused.length) { const ul = document.createElement("ul"); ul.className = "un"; x.sides[k].unused.forEach((u) => { const li = document.createElement("li"); li.textContent = u.text; ul.appendChild(li); }); col.appendChild(ul); }
        $(pre + "why-tls").appendChild(col);
      });
    }
    $(pre + "why").hidden = false;
  }

  // ---------------- BATTLE ----------------
  // health bars and battle log for a stage whose element ids start with pre
  const hud = (pre) => ({
    onHP(hp, instant) {
      [["ba", "ga", 0], ["bb", "gb", 1]].forEach(([m, g, k]) => {
        m = $(pre + m); g = $(pre + g);
        if (instant) { g.style.transition = "none"; m.style.transition = "none"; }
        m.style.width = hp[k] + "%"; g.style.width = hp[k] + "%";
        if (instant) { void m.offsetWidth; g.style.transition = ""; m.style.transition = ""; }
      });
      $(pre + "ha").textContent = Math.round(hp[0]); $(pre + "hb").textContent = Math.round(hp[1]);
    },
    onLog(e, bot) {
      const d = document.createElement("div"), labels = { sense: "SENSE", think: "THINK", act: "ACT", win: "WINNER", stall: "STUCK", floor: "FLOOR", pit: "PIT", save: "SAVED" };
      d.innerHTML = `<span class="chip c-${{ stall: "act", floor: "sense", pit: "act", save: "win" }[e.kind] || e.kind}">${labels[e.kind]}</span><span><span class="${e.me === 0 ? "a" : "b"}"></span><span></span></span>`;
      const p = d.lastElementChild.children; p[0].textContent = bot.name; p[1].textContent = e.txt;
      $(pre + "log").appendChild(d); $(pre + "log").scrollTop = $(pre + "log").scrollHeight;
    },
  });
  const stage = new BattleStage($("arena"), {
    ...hud(""),
    onDone(w) {
      if (!busy) return; // the fight was reset (a new matchup or the other rules) before it finished
      if (lastFight) showWhy(lastFight.why, lastFight.A, lastFight.B);
      busy = false; $("skip").disabled = true; $("fight").disabled = false; $("fight").textContent = "Rematch";
      if (pick[0] !== pick[1]) { roster[pick[w]].w++; roster[pick[1 - w]].l++; store.set("rba-roster", roster); renderRoster(); }
    },
  });
  let lastFight = null;
  // New-rules fights: this device's rule limit (as the builder's) and the arena picked beside Fight!; Cadets read picture words
  if (A2) A2.ARENAS.forEach((x) => { const o = document.createElement("option"); o.value = x.id; o.textContent = x.n; $("parena").appendChild(o); });
  $("parena").value = A2 && A2.ARENAS.some((x) => x.id === store.get("rba-arena", "normal")) ? store.get("rba-arena", "normal") : "normal";
  $("parena").onchange = () => { store.set("rba-arena", $("parena").value); if (!busy) resetFight(); };
  const newOpts = () => (kitId === "new" ? { set: "new", cap: capOf(), arena: $("parena").value || "normal", cadet: (window.Tier ? Tier.current() : "recruit") === "cadet" } : undefined);
  function resetFight() {
    busy = false; $("log").innerHTML = ""; $("why").hidden = true; $("skip").disabled = true; $("fight").disabled = false; $("fight").textContent = "Fight!";
    const a = fighter(roster[pick[0]]), b = fighter(roster[pick[1]]);
    $("na").textContent = a?.name || "—"; $("nb").textContent = b?.name || "—";
    stage.setBots(a, b, "", newOpts());
  }
  $("fight").onclick = () => {
    const a = fighter(roster[pick[0]]), b = fighter(roster[pick[1]]); if (!a || !b) return;
    resetFight(); busy = true; $("fight").disabled = true; $("skip").disabled = false;
    const o = newOpts();
    if (o) {
      const sim = A2.simulate(a, b, (Math.random() * 2 ** 31) >>> 0, { cap: o.cap, arena: o.arena });
      lastFight = { why: A2.explain(a, b, sim, { cap: o.cap, arena: o.arena, maxw: MAXW }), A: a, B: b };
      stage.play(sim.events, o);
      return;
    }
    const sim = E.simulate(a, b);
    lastFight = { why: E.explainBattle(a, b, sim), A: a, B: b };
    stage.play(sim.events);
  };
  $("skip").onclick = () => stage.skip();
  // the painted Workshop behind the page (UI-1), only once it has loaded and never with Simple graphics
  function backdrop() {
    if (E.simpleGfx()) { document.body.classList.remove("painted"); return; }
    const im = new Image(); im.onload = () => { if (!E.simpleGfx()) document.body.classList.add("painted"); }; im.src = "/assets/scenes/workshop.webp";
  }
  $("simplegfx").checked = E.simpleGfx();
  $("simplegfx").onchange = () => { E.setSimpleGfx($("simplegfx").checked); backdrop(); };
  backdrop();
  [["sp1", 1], ["sp2", 2]].forEach(([id, v]) => ($(id).onclick = () => { stage.speed = v; $("sp1").setAttribute("aria-pressed", v === 1); $("sp2").setAttribute("aria-pressed", v === 2); }));

  // ---------------- BRAIN CHALLENGES ----------------
  // A fixed robot against a boss; the student only writes the Custom brain rules. Same 10 seeds every run (challenges.js).
  const CH = window.Challenges;
  let chProg = store.get("rba-challenges", {}), chRules = store.get("rba-ch-rules", {}); // id -> { best, done } | id -> rules
  let chI = 0, chRes = null, chHint = 0, chWatch = null;
  const partsOf = (b) => `${PARTS.body[b.body].n} · ${PARTS.sensor[b.sensor].n} · ${PARTS.tool[b.tool].n}`;
  const chOpen = (i) => i === 0 || !!(chProg[CH.LIST[i - 1].id] || {}).done;
  const chStage = new BattleStage($("ch-arena"), {
    ...hud("ch-"),
    onDone() { if (chWatch) showWhy(chWatch.why, chWatch.A, chWatch.B, "ch-"); $("ch-skip").disabled = true; },
  });
  chStage.speed = 2;
  function renderChPick() {
    $("ch-list").innerHTML = "";
    CH.LIST.forEach((ch, i) => {
      const b = document.createElement("button"), p = chProg[ch.id] || {}, boss = parseCode(ch.boss).name;
      b.type = "button"; b.textContent = (i + 1) + (p.done ? " ✓" : chOpen(i) ? "" : " 🔒");
      b.className = p.done ? "done" : ""; b.disabled = !chOpen(i); b.setAttribute("aria-pressed", i === chI);
      b.setAttribute("aria-label", `Challenge ${i + 1}: ${ch.n}, against ${boss}${p.done ? ", beaten" : chOpen(i) ? "" : ", locked"}`);
      b.setAttribute("data-tip", chOpen(i) ? `Challenge ${i + 1}: ${ch.n} (vs ${boss}).${p.done ? ` Best: ${p.best} of ${CH.FIGHTS} wins.` : ""}` : "Beat the challenge before this one to unlock it.");
      b.onclick = () => { E.Sound.play("click"); openCh(i); };
      $("ch-list").appendChild(b);
    });
  }
  function rulesChanged() {
    Builder.rulesEditor($("ch-rules"), chRules[CH.LIST[chI].id], rulesChanged);
    store.set("rba-ch-rules", chRules);
    $("ch-results").hidden = true; // results belong to the old rules
  }
  function openCh(i) {
    chI = i; chRes = null; chHint = 0; chWatch = null;
    const ch = CH.LIST[i], [you, boss] = CH.bots(ch, []);
    if (!Array.isArray(chRules[ch.id])) chRules[ch.id] = [];
    $("ch-num").textContent = `CHALLENGE ${i + 1} OF ${CH.LIST.length}`; $("ch-title").textContent = ch.n;
    [["you", you], ["boss", boss]].forEach(([k, b]) => {
      const cv = $("ch-" + k); cv.width = cv.height = 128;
      E.portrait(cv, b, "#1b1a1e", k === "you" ? 1 : -1);
      $(`ch-${k}name`).textContent = b.name; $(`ch-${k}parts`).textContent = partsOf(b) + (k === "boss" && !b.rules ? ` · ${PARTS.brain[b.brain].n} brain` : "");
    });
    $("ch-intro").textContent = ch.intro;
    $("ch-rules").dataset.sig = ""; rulesChanged();
    $("ch-hints").innerHTML = ""; $("ch-hint").disabled = false; $("ch-hint").textContent = "Need a hint?";
    $("ch-results").hidden = true; $("ch-why").hidden = true; $("ch-skip").disabled = true;
    $("ch-log").innerHTML = '<p class="small" style="margin:0">Run the 10 fights, then tap any result to watch that fight here.</p>';
    $("ch-na").textContent = you.name; $("ch-nb").textContent = boss.name;
    chStage.setBots(you, boss, ch.n.toUpperCase());
    $("ch-verdict").innerHTML = "";
    renderChPick();
    loop.open(i);
  }
  // ---------------- predict, test, explain, improve ----------------
  // Each challenge has a mission file (public/data/missions/bc-<id>.json, read by missions.js). Before Run 10 fights the
  // student predicts how many they'll win; the prediction locks on Run, and the results start with whether they were right
  // and what their one change (a rule added, removed or edited) did. Challenges.MISSION runs the fights for the answer.
  const loop = (() => {
    const off = !window.Missions || !window.Cards;
    const tier = () => (window.Tier ? Tier.current() : "recruit");
    const files = {};
    let m = null, card = null, prev = null, pending = null;
    if (!off) Missions.register("challenge", CH.MISSION);
    const fileOf = (id) => {
      if (!files[id]) {
        const data = window.MISSION_DATA; // the offline copy has the missions built in
        files[id] = (data ? (data.missions[id] ? Promise.resolve(data.missions[id]) : Promise.reject(new Error(id)))
          : fetch("/data/missions/" + id + ".json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(id)))))
          .then((f) => { if (f.game !== "challenge" || Missions.check(f).length) throw new Error(id); return f; });
      }
      return files[id];
    };
    const waiting = () => !!card && card.value == null;
    function gate() { const b = $("ch-run"), w = waiting(); b.classList.toggle("wait", w); b.setAttribute("aria-disabled", String(w)); }
    function ask() {
      const box = $("ch-predict"); box.innerHTML = ""; card = null; pending = null;
      if (m) card = Cards.predict(box, { ...LOOK, question: Missions.text(m, "question", tier()), options: Missions.options(m, tier()), go: "Run 10 fights", kicker: prev ? "Next try: predict first" : "Predict first", onPick: () => { gate(); } });
      gate();
    }
    function open(i) {
      m = null; prev = null; ask();
      if (off) return;
      fileOf("bc-" + CH.LIST[i].id).then((f) => { if (chI === i) { m = f; ask(); } }, () => {}); // no file: the challenge works without predictions
    }
    function go() {
      if (waiting()) { card.say("Pick one first, then press Run 10 fights."); try { card.card.scrollIntoView({ behavior: E.RM ? "auto" : "smooth", block: "center" }); } catch {} return false; }
      if (card && pending) { ask(); return go(); }
      if (card) { pending = { predicted: card.value, rules: chRules[CH.LIST[chI].id].map((r) => ({ ...r })) }; card.lock(); }
      return true;
    }
    // rules as short phrases, so a change can be named
    const phrase = (r) => { const cond = E.RULES.IF[r.c]; return "IF " + cond.n + (cond.v ? " " + cond.v[r.v] + (cond.pct ? "%" : "") : "") + " THEN " + E.RULES.DO[r.a]; };
    const same = (a, b) => a.c === b.c && a.v === b.v && a.a === b.a;
    // what changed between two rule lists: { n, text }
    function diff(a, b) {
      const k = Math.max(a.length, b.length), ch = [];
      for (let i = 0; i < k; i++) {
        if (!a[i]) ch.push("added rule " + (i + 1) + " (" + phrase(b[i]) + ")");
        else if (!b[i]) ch.push("removed rule " + (i + 1) + " (" + phrase(a[i]) + ")");
        else if (!same(a[i], b[i])) ch.push("changed rule " + (i + 1) + " to " + phrase(b[i]));
      }
      return { n: ch.length, text: ch.join("; ") };
    }
    // fills #ch-verdict after a run, then a fresh question for the next try
    function report(res) {
      const box = $("ch-verdict"); box.innerHTML = "";
      if (!pending || !m) return;
      const opts = Missions.options(m, tier()), label = (v) => (opts.find((o) => o.value === v) || {}).label || v;
      const answer = CH.BANDS.findIndex(([lo, hi]) => res.wins >= lo && res.wins <= hi);
      const t = { predicted: pending.predicted, rules: pending.rules, right: pending.predicted === answer, wins: res.wins, passed: res.passed };
      const prog = store.get("cr-missions", {}), p = prog[m.id] || { tries: 0, firstRight: null, goal: false }; // this device only
      p.tries++; if (p.firstRight === null) p.firstRight = t.right; p.goal = p.goal || t.passed; prog[m.id] = p; store.set("cr-missions", prog);
      Missions.send(m, t.predicted, CH.choiceOf(t.rules)); // in a class game, the teacher's board gets the numbers
      const v = document.createElement("div"), vb = document.createElement("b");
      v.className = "verdict " + (t.right ? "good" : "bad"); vb.textContent = t.right ? "✓ Your prediction was right." : "✗ Not what you predicted.";
      v.append(vb, " You predicted “" + label(t.predicted) + "”. Your rules won " + res.wins + " of " + CH.FIGHTS + ".");
      box.appendChild(v);
      if (prev) {
        const d = diff(prev.rules, t.rules), line = document.createElement("p"); line.className = "changeline";
        const did = prev.wins === t.wins ? " It won " + t.wins + " again." : " Wins went from " + prev.wins + " to " + t.wins + ", " + (t.wins > prev.wins ? "so that helped." : "so that hurt.");
        line.textContent = d.n === 0 ? "Same rules as last time, so the same fights happen. Change one thing to find out more."
          : d.n === 1 ? "You " + d.text + "." + did + " One change, so you know it was that rule."
          : "You made " + d.n + " changes (" + d.text + "), so you can't tell which one made the difference. Try changing one rule at a time.";
        box.appendChild(line);
      }
      prev = t; ask();
    }
    return { open, go, report };
  })();

  $("ch-hint").onclick = () => {
    const ch = CH.LIST[chI];
    if (chHint >= ch.hints.length) return;
    const li = document.createElement("li"); li.textContent = ch.hints[chHint++]; $("ch-hints").appendChild(li);
    E.Sound.play("click");
    if (chHint >= ch.hints.length) { $("ch-hint").disabled = true; $("ch-hint").textContent = "No more hints"; }
    else $("ch-hint").textContent = "Another hint";
  };
  function watchCh(k) {
    const f = chRes.fights[k], sim = E.simulate(chRes.a, chRes.b, f.seed);
    chWatch = { why: E.explainBattle(chRes.a, chRes.b, sim), A: chRes.a, B: chRes.b };
    [...$("ch-dots").children].forEach((d, j) => d.setAttribute("aria-pressed", j === k));
    $("ch-log").innerHTML = ""; $("ch-why").hidden = true; $("ch-skip").disabled = false;
    chStage.setBots(chRes.a, chRes.b, `FIGHT ${k + 1}`); chStage.play(sim.events);
  }
  $("ch-run").onclick = () => {
    const ch = CH.LIST[chI];
    if (!loop.go()) return;
    chRes = CH.run(ch, chRules[ch.id]);
    if (!chRes) return;
    loop.report(chRes);
    $("ch-dots").innerHTML = "";
    chRes.fights.forEach((f, k) => {
      const d = document.createElement("button"); d.type = "button"; d.className = f.won ? "w" : "l"; d.textContent = f.won ? "W" : "L";
      d.setAttribute("aria-label", `Fight ${k + 1}: ${f.won ? "won" : "lost"}. Watch it.`); d.setAttribute("data-tip", `Watch fight ${k + 1} (${f.won ? "a win" : "a loss"}).`);
      d.onclick = () => { E.Sound.play("click"); watchCh(k); };
      $("ch-dots").appendChild(d);
    });
    const p = chProg[ch.id] || {};
    $("ch-score").textContent = chRes.passed ? `You won ${chRes.wins} of ${CH.FIGHTS}. Challenge beaten!` : `You won ${chRes.wins} of ${CH.FIGHTS}. You need ${CH.NEED}. Watch a loss, read the tip, then change a rule.`;
    if (chRes.passed) {
      chProg[ch.id] = { done: true, best: Math.max(p.best || 0, chRes.wins) }; store.set("rba-challenges", chProg);
      $("ch-lessontext").textContent = ch.lesson;
      $("ch-next").hidden = chI >= CH.LIST.length - 1;
      E.Sound.play("fanfare");
    } else { if (p.done) { chProg[ch.id].best = Math.max(p.best || 0, chRes.wins); store.set("rba-challenges", chProg); } E.Sound.play("miss"); }
    $("ch-lesson").hidden = !chRes.passed;
    $("ch-results").hidden = false;
    renderChPick();
    // beaten: replay a win; not yet: replay a loss, which teaches the most
    const k = chRes.fights.findIndex((f) => f.won === chRes.passed);
    watchCh(k < 0 ? 0 : k);
  };
  $("ch-next").onclick = () => { if (chI < CH.LIST.length - 1) { E.Sound.play("go"); openCh(chI + 1); } };
  $("ch-skip").onclick = () => chStage.skip();
  [["ch-sp1", 1], ["ch-sp2", 2]].forEach(([id, v]) => ($(id).onclick = () => { chStage.speed = v; $("ch-sp1").setAttribute("aria-pressed", v === 1); $("ch-sp2").setAttribute("aria-pressed", v === 2); }));
  { // a mission link (?mission=bc-<id>) opens that challenge when it's unlocked; otherwise the first one still to beat
    const asked = CH.LIST.findIndex((c, i) => new RegExp("[?&]mission=bc-" + c.id + "(&|$)").test(location.search) && chOpen(i));
    const first = CH.LIST.findIndex((c, i) => chOpen(i) && !(chProg[c.id] || {}).done); openCh(asked >= 0 ? asked : first < 0 ? 0 : first); }

  window.__ch = { setRules(r) { chRules[CH.LIST[chI].id] = r; rulesChanged(); }, get rules() { return chRules[CH.LIST[chI].id]; } }; // for the browser checks

  // ---------------- tabs + loop ----------------
  function show(bay) {
    ["build", "arena", "challenges"].forEach((k) => { $("bay-" + k).hidden = k !== bay; $("tab-" + k).setAttribute("aria-selected", k === bay); });
    try { history.replaceState(null, "", "#" + bay); } catch {}
  }
  document.querySelectorAll(".tab[data-bay]").forEach((t) => (t.onclick = () => { E.Sound.play("click"); show(t.dataset.bay); }));
  const start = (location.hash || "").replace("#", "");
  show(["build", "arena", "challenges"].includes(start) ? start : "build");
  E.Sound.button($("sound"));

  renderRoster(); resetFight(); renderArtRows(builder.bot); applyArt();
})();
