/* Robot builder UI: part pickers, live preview, weight meter, stats.
   Expects these ids in the page: bot-name, random, sw, c-body, c-sensor, c-brain, c-tool,
   preview, wtxt, wmeter, warn, stats. Bot Arena's New rules (BAT-2, window.Arena2) add Armor and Battery slots, which the
   builder makes itself after the Tool slot, and turn the brain into the plan: an animal's rules, or your own. */
(function () {
  const E = window.Engine, A2 = window.Arena2;
  const { COLORS, MAXW, statsOf, clamp, FX, drawBot, bigText, Sound } = E;
  const $ = (id) => document.getElementById(id);
  // what each stat does in Engine.simulate
  const STAT_TIPS = {
    atk: "Damage each hit does. Your tool matters most.",
    def: "Takes away some damage from every hit you get. Your body matters most.",
    spd: "The faster robot usually attacks first, and speed helps you dodge. Comes from your body.",
    aim: "Your chance to hit. Comes from your sensor.",
  };
  // the same for New rules: each bar is a number from Arena2.statsOf, which uses the fight's own formulas
  const NEW_TIPS = {
    hit: "How hard each hit lands before armor. A spinner or drum hits this hard only at full speed, and a hammer hits much harder after it charges up.",
    aim: "Your chance to hit a robot that doesn't dodge, while your sensor can see it. Aiming first adds more.",
    dodge: "How much harder you are to hit. Ultrasonic's part works only while it can hear the enemy.",
    spd: "Faster robots move first more often and sidestep better. The fastest move two spots at once.",
    push: "How hard you shove. Heavier robots push harder, and a push moves the enemy only when it beats its grip.",
    armor: "The share of every hit's damage that your body, armor and sensor stop. A drill goes through more than half of it.",
    wh: "Watt-hours for the whole fight. Every move but aiming uses some, and an almost empty battery makes your robot slower and its hits weaker.",
  };

  // UI-1: each part's tile shows your robot wearing that part (drawn by the game, so it matches the preview), or an icon
  // for a brain, which doesn't change the look. Sensor and tool pictures are closer, because a head and a tool are small.
  const SLOT_COLOR = { body: "#aaa6b0", sensor: "#38a7f0", brain: "#c58cff", tool: "#f46524", armor: "#9fc1d8", battery: "#4fd18b" };
  const BRAIN_ICON = { Aggressive: "🔥", Defensive: "🛡️", Smart: "🎯", Custom: "🧩", Bull: "🐂", Turtle: "🐢", Owl: "🦉", Fox: "🦊", Octopus: "🐙" };
  const scratch = typeof document !== "undefined" ? document.createElement("canvas") : null;
  function thumb(slot, b, parts) {
    if (slot === "brain") { const s = document.createElement("span"); s.className = "pic icon"; s.setAttribute("aria-hidden", "true"); s.textContent = BRAIN_ICON[parts.brain[b.brain].n] || "🧠"; return s; }
    const c = document.createElement("canvas"), W = 240, H = 150; c.className = "pic"; c.width = W; c.height = H; c.setAttribute("aria-hidden", "true");
    const ctx = c.getContext("2d");
    if (slot === "sensor") { // find the head first, then draw it in the middle
      scratch.width = W; scratch.height = H;
      const s = 78, at = drawBot(scratch.getContext("2d"), b, 0, 0, s, 1, 0, { bob: 0 });
      drawBot(ctx, b, W / 2 - at.headX, H * 0.52 - at.headY, s, 1, 0, { bob: 0 });
    } else {
      const tool = slot === "tool", s = tool ? 68 : 54, gy = H * (tool ? 1.1 : 0.9), x = tool ? W * 0.3 : W * 0.5 - s * 0.2; // a tool's picture is closer, on the arm
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(x + s * 0.1, gy + 2, s * 1.25, s * 0.14, 0, 0, 7); ctx.fill();
      drawBot(ctx, b, x, gy, s, 1, 0, { bob: 0 });
    }
    return c;
  }

  // The rules editor, used by the builder and the brain challenges. It edits `rules` in place and calls onChange. It only
  // rebuilds when rules are added or removed (or a condition changes), so a select keeps focus while you change it.
  // o (New rules): IF, DO, max, tips (a line per move), notes(rules) -> [{rule, text}] warnings, otherwise (the last line),
  // and for Cadets cadet (Arena2.CADET: one picture choice for what to notice, one for the move) and blank (a new rule).
  function rulesEditor(box, rules, onChange, o = {}) {
    const R = E.RULES, IF = o.IF || R.IF, DO = o.DO || R.DO, max = o.max || R.max;
    const sig = (o.key || "c") + max + ":" + rules.length + ":" + rules.map((r) => r.c).join("");
    if (sig === box.dataset.sig) { box._refresh && box._refresh(); return; }
    box.dataset.sig = sig; box.innerHTML = "";
    const sel = (opts, val, tip, label) => { const s = document.createElement("select"); s.setAttribute("aria-label", label); s.setAttribute("data-tip", tip); opts.forEach((x, i) => { const op = document.createElement("option"); op.value = i; op.textContent = x; s.appendChild(op); }); s.value = val; return s; };
    const moveSel = [];
    rules.forEach((r, i) => {
      const row = document.createElement("div"); row.className = "rrow"; row.dataset.i = i;
      const num = document.createElement("b"); num.textContent = i + 1; row.appendChild(num);
      const ifl = document.createElement("span"); ifl.textContent = o.cadet ? "WHEN" : "IF"; row.appendChild(ifl);
      if (o.cadet) { // Cadets: what to notice and what to do, each one picture choice (a rule from outside the picture words keeps its own words)
        row.classList.add("card");
        const conds = o.cadet.IF.slice(), moves = o.cadet.DO.slice();
        if (!conds.some((x) => x[0] === r.c && x[1] === r.v)) { const q = IF[r.c]; conds.push([r.c, r.v, "•", q.say ? q.say[r.v] : q.n + (q.v ? " " + q.v[r.v] : "")]); }
        if (!moves.some((x) => x[0] === r.a)) moves.push([r.a, "•"]);
        const c = sel(conds.map((x) => x[2] + " " + x[3]), conds.findIndex((x) => x[0] === r.c && x[1] === r.v), "What your robot notices.", "Rule " + (i + 1) + ": when");
        c.onchange = () => { const x = conds[+c.value]; r.c = x[0]; r.v = x[1]; Sound.play("click"); onChange(); }; row.appendChild(c);
        const thenl = document.createElement("span"); thenl.textContent = "DO"; const pair = document.createElement("div"); pair.className = "rpair"; pair.appendChild(thenl); row.appendChild(pair); // the label wraps with its choice
        const a = sel(moves.map((x) => x[1] + " " + DO[x[0]]), moves.findIndex((x) => x[0] === r.a), o.tips[r.a], "Rule " + (i + 1) + ": do");
        a.onchange = () => { r.a = moves[+a.value][0]; Sound.play("click"); onChange(); }; pair.appendChild(a); moveSel.push(a);
      } else {
      const c = sel(IF.map((x) => x.n), r.c, "When this rule should fire.", "Rule " + (i + 1) + " condition"); row.appendChild(c);
      const cond = IF[r.c];
      if (cond.v) { const v = sel(cond.v.map((x) => x + (cond.pct ? "%" : "")), r.v, "The number to compare with.", "Rule " + (i + 1) + " number"); v.onchange = () => { r.v = +v.value; Sound.play("click"); onChange(); }; row.appendChild(v); }
      const thenl = document.createElement("span"); thenl.textContent = "THEN"; const pair = document.createElement("div"); pair.className = "rpair"; pair.appendChild(thenl); row.appendChild(pair);
      const a = sel(DO, r.a, o.tips ? o.tips[r.a] : "Attack. Power attack: more damage, misses more, and smashes through a shield. Aim first: skip this attack, the next one is much more accurate. Shield: skip this attack, halve the next hit, then counterattack.", "Rule " + (i + 1) + " move");
      a.onchange = () => { r.a = +a.value; Sound.play("click"); onChange(); }; pair.appendChild(a); moveSel.push(a);
      c.onchange = () => { r.c = +c.value; r.v = Math.min(r.v, (IF[r.c].v || [0]).length - 1); Sound.play("click"); onChange(); };
      }
      const body = document.createElement("div"); body.className = "rbody"; body.append(...row.childNodes); row.appendChild(body); // the words and choices wrap together, so the × stays beside them
      const del = document.createElement("button"); del.type = "button"; del.className = "rdel"; del.textContent = "×"; del.setAttribute("aria-label", "Remove rule " + (i + 1)); del.setAttribute("data-tip", "Remove this rule.");
      del.onclick = () => { rules.splice(i, 1); Sound.play("click"); onChange(); }; row.appendChild(del);
      box.appendChild(row);
    });
    const add = document.createElement("button"); add.type = "button"; add.className = "btn ghost radd"; add.textContent = "+ Add a rule";
    add.disabled = rules.length >= max; add.setAttribute("data-tip", `Add another rule (up to ${max}).`);
    add.onclick = () => { rules.push({ ...(o.blank || { c: 0, v: 0, a: 0 }) }); Sound.play("click"); onChange(); };
    if (o.otherwise) { const last = document.createElement("div"); last.className = "rrow rother"; last.innerHTML = "<b>✓</b><span></span>"; last.lastChild.textContent = o.otherwise; last.setAttribute("data-tip", "When no rule fits, your robot attacks."); box.appendChild(last); }
    const warn = document.createElement("div"); warn.className = "rwarns"; warn.setAttribute("role", "status");
    const note = document.createElement("p"); note.className = "rnote"; note.textContent = o.otherwise ? "Rules are checked top to bottom at the start of every turn. The first one that fits wins." : "Rules are checked top to bottom at the start of every turn. If none fit, it attacks.";
    box.append(add, warn, note);
    box._refresh = () => {
      if (o.tips) moveSel.forEach((s, i) => s.setAttribute("data-tip", o.tips[rules[i].a]));
      const list = o.notes ? o.notes(rules) : [];
      warn.innerHTML = "";
      list.forEach((n) => { const p = document.createElement("p"); p.className = "rwarn"; p.textContent = "⚠ " + n.text; warn.appendChild(p); });
      box.querySelectorAll(".rrow[data-i]").forEach((row) => row.classList.toggle("dead", list.some((n) => n.rule === +row.dataset.i && /never runs|won't run/.test(n.text))));
    };
    box._refresh();
  }

  // The two rule sets the builder can build for. Classic is exactly today's game; New is Arena2 (when the page loads it).
  const KITS = {
    classic: {
      id: "classic", PARTS: E.PARTS, SLOTS: E.SLOTS, weight: (b) => statsOf(b).wt,
      start: { name: "BOLT", body: 0, sensor: 0, brain: 2, tool: 2, color: 0 },
      rows(b) {
        const s = statsOf(b);
        return [["Attack", s.atk, 12, "var(--orange)", STAT_TIPS.atk, s.atk], ["Defense", s.def, 11, "var(--good)", STAT_TIPS.def, s.def], ["Speed", s.spd, 10, "var(--blue)", STAT_TIPS.spd, s.spd], ["Aim", s.aim, 10, "var(--purple)", STAT_TIPS.aim, s.aim]];
      },
    },
  };
  if (A2) {
    const P = A2.PARTS, top = (slot, f) => Math.max(...P[slot].map(f));
    const MAX = { // the best each bar can be, from the parts themselves
      hit: top("tool", (t) => t.dmg) * A2.K.scale, aim: A2.K.hitMax, dodge: (top("body", (x) => x.dodge) + top("sensor", (x) => x.dodge || 0)) * A2.K.dodgeK, spd: top("body", (x) => x.spd),
      push: top("body", (x) => x.push) + top("tool", (x) => x.pushBonus || 0) + A2.WEIGHT_CLASSES[A2.WEIGHT_CLASSES.length - 1].kg / 20,
      armor: (top("armor", (x) => x.def) + top("body", (x) => x.def) + top("sensor", (x) => x.def || 0)) * 100, wh: top("battery", (x) => x.wh),
    };
    KITS.new = {
      id: "new", PARTS: P, SLOTS: A2.SLOTS, weight: A2.weight,
      start: { name: "BOLT", body: 0, sensor: 0, brain: 2, tool: 2, armor: 0, battery: 1, color: 0, set: A2.SET },
      rows(b) {
        const s = A2.statsOf(b);
        return [["Hit", s.hit, MAX.hit, "var(--orange)", NEW_TIPS.hit, s.hit], ["Aim", s.aim, MAX.aim, "var(--purple)", NEW_TIPS.aim, s.aim + "%"], ["Dodge", s.dodge, MAX.dodge, "var(--blue)", NEW_TIPS.dodge, s.dodge],
          ["Speed", s.spd, MAX.spd, "#38d6f0", NEW_TIPS.spd, s.spd], ["Push", s.push, MAX.push, "#ffd23f", NEW_TIPS.push, s.push], ["Armor", s.armor, MAX.armor, "var(--good)", NEW_TIPS.armor, s.armor + "%"], ["Battery", s.wh, MAX.wh, "#7be0a0", NEW_TIPS.wh, s.wh + " Wh"]];
      },
    };
  }
  // slot headings that change with the rule set (the page's own words are Classic's)
  const NEW_HEAD = {
    body: ["Body", "How your robot moves. Changes speed, push, armor and dodging."],
    sensor: ["Sensor", "How your robot notices the enemy. Changes aim, and what your rules can know about the enemy."],
    brain: ["Plan", "How your robot decides what to do each turn: an animal's plan, or your own rules. Plans weigh 0 kg."],
    tool: ["Tool", "What your robot fights with. Changes damage, aim and push."],
  };
  const EXTRA = {
    armor: ["Protect", "c-protect", "Armor", "Plates that stop part of every hit. Heavier armor stops more."],
    battery: ["Power", "c-power", "Battery", "Watt-hours for the whole fight. A bigger battery lasts longer but weighs more."],
  };

  function mount(opts = {}) {
    let kit = KITS[opts.kit] || KITS.classic;
    let bot = opts.bot || { ...kit.start };
    let limit = opts.maxw || MAXW; // a class game can set 50 or 100 kg (setLimit)
    let cap = opts.cap || 3; // New rules: how many rules this robot may have (the room's limit and the reading level's)
    let tier = opts.tier || "recruit"; // New rules: Cadets build with picture words
    let kept = null; // New rules: your own rules, kept while you try an animal's plan
    const pv = { fx: new FX(), pop: 0, w: 300, h: 240 };
    const pick = (slot) => (Math.random() * kit.PARTS[slot].length) | 0;
    const heads = {};
    ["body", "sensor", "brain", "tool"].forEach((k) => { const h = $("c-" + k).parentElement.querySelector(".hastip"); if (h) heads[k] = [h, h.textContent, h.getAttribute("data-tip")]; });
    $("bot-name").value = bot.name;

    function slotsFor() { // make the New slots once (after the Tool slot), and show them only for New rules
      let after = $("c-tool").parentElement;
      for (const k of ["armor", "battery"]) {
        let el = $("c-" + k);
        if (!el && kit.SLOTS.includes(k)) {
          const [chip, cls, name, tip] = EXTRA[k], s = document.createElement("div");
          s.className = "slot"; s.innerHTML = `<h3><span class="chip ${cls}"></span> <span class="hastip" tabindex="0"></span></h3><div class="choices" id="c-${k}"></div>`;
          s.querySelector(".chip").textContent = chip; const h = s.querySelector(".hastip"); h.textContent = name; h.setAttribute("data-tip", tip);
          after.after(s); el = $("c-" + k);
        }
        if (el) { el.parentElement.hidden = !kit.SLOTS.includes(k); after = el.parentElement; }
      }
      for (const k in heads) { const [h, text, tip] = heads[k], n = kit.id === "new" && NEW_HEAD[k]; h.textContent = n ? n[0] : text; h.setAttribute("data-tip", n ? n[1] : tip); }
      $("stats").classList.toggle("wide", kit.id === "new");
    }

    function choose(slot, i) {
      const P = kit.PARTS;
      if (kit.id === "new" && slot === "brain" && i !== bot.brain) {
        if (P.brain[bot.brain].custom) kept = bot.rules;
        else if (P.brain[i].custom && !kept) kept = A2.presetRules(bot.brain, cap); // start from the animal you had
        if (P.brain[i].custom) bot.rules = (kept || []).map((r) => ({ ...r }));
      }
      bot[slot] = i;
    }
    function renderChoices() {
      kit.SLOTS.forEach((slot) => {
        const el = $("c-" + slot); el.innerHTML = "";
        kit.PARTS[slot].forEach((p, i) => {
          const b = document.createElement("button");
          b.className = "choice pk"; b.type = "button"; b.setAttribute("aria-pressed", bot[slot] === i); b.style.setProperty("--sc", SLOT_COLOR[slot]);
          b.innerHTML = `<b></b><span></span><em>${p.wt} kg</em>`;
          b.querySelector("b").textContent = p.n; b.querySelector("span").textContent = p.d;
          b.prepend(thumb(slot, { ...bot, [slot]: i }, kit.PARTS));
          b.setAttribute("data-tip", `${p.n} (${p.wt} kg): ${p.tip}`);
          b.onclick = () => { choose(slot, i); pv.pop = 1; Sound.play("click"); update(); };
          el.appendChild(b);
        });
        // the picked part's full description, so phones (which hide the short text) still explain each part
        let d = $("d-" + slot);
        if (!d) { d = document.createElement("p"); d.className = "pdesc"; d.id = "d-" + slot; d.setAttribute("aria-live", "polite"); el.after(d); }
        const p = kit.PARTS[slot][bot[slot]];
        d.innerHTML = "<b></b> <span></span>"; d.firstChild.textContent = p.n + ":"; d.lastChild.textContent = p.tip;
      });
      renderRules();
      const sw = $("sw"); sw.innerHTML = "";
      COLORS.forEach((c, i) => {
        const b = document.createElement("button");
        b.className = "swatch"; b.type = "button"; b.style.background = c; b.setAttribute("aria-label", "Color " + (i + 1));
        b.setAttribute("data-tip", "Color only changes how your robot looks. It doesn't change any stats.");
        b.setAttribute("aria-pressed", bot.color === i);
        b.onclick = () => { bot.color = i; pv.pop = 1; Sound.play("click"); update(); };
        sw.appendChild(b);
      });
    }
    function renderRules() {
      let box = $("rules");
      if (!box) { box = document.createElement("div"); box.className = "rules"; box.id = "rules"; $("d-brain").after(box); }
      const custom = kit.PARTS.brain[bot.brain].custom;
      if (kit.id === "new" && !custom) return renderPlan(box);
      box.hidden = !custom;
      if (!custom) { box.dataset.sig = ""; return; }
      if (kit.id === "new" && !bot.rules) bot.rules = [];
      if (kit.id === "new") return rulesEditor(box, bot.rules, update, { key: tier === "cadet" ? "k" : "n", IF: A2.IF, DO: A2.DO, max: cap, tips: A2.DO_TIPS, notes: (rs) => A2.ruleNotes(rs, cap), otherwise: A2.OTHERWISE, ...(tier === "cadet" ? { cadet: A2.CADET, blank: { c: 4, v: 0, a: 1 } } : {}) });
      if (!bot.rules) bot.rules = E.RULES.defaults.map((r) => ({ ...r }));
      rulesEditor(box, bot.rules, update);
    }
    // an animal's plan, read-only: the rules it really uses at this limit, then "Otherwise: attack"
    function renderPlan(box) {
      const sig = "p" + bot.brain + ":" + cap + tier;
      box.hidden = false;
      if (box.dataset.sig === sig) return;
      box.dataset.sig = sig; box._refresh = null; box.innerHTML = "";
      const p = kit.PARTS.brain[bot.brain], rules = A2.presetRules(bot.brain, cap);
      const h = document.createElement("p"); h.className = "rplanh"; h.innerHTML = "<b></b> <span></span>"; h.firstChild.textContent = `${BRAIN_ICON[p.n] || ""} The ${p.n}'s rules`; h.lastChild.textContent = `(${p.style})`; box.appendChild(h);
      rules.forEach((r, i) => { const row = document.createElement("div"); row.className = "rrow rplan"; row.innerHTML = "<b></b><span></span>"; row.firstChild.textContent = i + 1; row.lastChild.textContent = tier === "cadet" ? A2.cadetText(r) : A2.ruleText(r); box.appendChild(row); });
      const last = document.createElement("div"); last.className = "rrow rother"; last.innerHTML = "<b>✓</b><span></span>"; last.lastChild.textContent = A2.OTHERWISE; box.appendChild(last);
      const own = document.createElement("button"); own.type = "button"; own.className = "btn ghost radd"; own.textContent = "Change these rules";
      own.setAttribute("data-tip", `Switch to your own plan, starting from the ${p.n}'s rules, so you can change them.`);
      own.onclick = () => { kept = A2.presetRules(bot.brain, cap); choose("brain", kit.PARTS.brain.findIndex((x) => x.custom)); Sound.play("click"); update(); };
      box.appendChild(own);
    }
    function update() {
      bot.name = E.cleanName($("bot-name").value) || "BOT";
      renderChoices();
      const wt = kit.weight(bot), over = wt > limit;
      $("wtxt").textContent = `${wt} / ${limit} kg`;
      $("wmeter").classList.toggle("over", over);
      $("wmeter").firstElementChild.style.width = Math.min(100, (wt / limit) * 100) + "%";
      $("warn").textContent = over ? "Too heavy! The motors can't move it. Swap a part." : "";
      $("stats").innerHTML = kit.rows(bot).map(([l, v, mx, c, tip, shown]) => `<span class="hastip" tabindex="0" data-tip="${tip}">${l}</span><div class="bar"><i style="width:${clamp((v / mx) * 100, 4, 100)}%;background:${c}"></i></div><span class="n">${shown}</span>`).join("");
      if (!kit.PARTS.brain[bot.brain].custom) delete bot.rules;
      opts.onChange && opts.onChange(copy(bot), over);
    }
    const copy = (b) => ({ ...b, ...(b.rules ? { rules: b.rules.map((r) => ({ ...r })) } : {}) });
    $("bot-name").addEventListener("input", update);
    function shuffle() { // random parts that fit the limit, in a random color
      const plans = kit.PARTS.brain.map((p, i) => i).filter((i) => kit.id === "classic" || !kit.PARTS.brain[i].custom); // a random New robot gets an animal, not empty rules
      let b; do { b = { ...bot }; kit.SLOTS.forEach((k) => (b[k] = k === "brain" ? plans[(Math.random() * plans.length) | 0] : pick(k))); b.color = (Math.random() * COLORS.length) | 0; } while (kit.weight(b) > limit);
      if (kit.PARTS.brain[bot.brain].custom && bot.rules) kept = bot.rules;
      bot = b; pv.pop = 1; update();
    }
    $("random").onclick = () => { shuffle(); Sound.play("go"); };

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const c = $("preview");
      if (c.offsetParent) {
        const { ctx, w, h } = E.fit(c); pv.w = w; pv.h = h;
        pv.fx.update(dt); pv.pop = Math.max(0, pv.pop - dt * 3);
        const bg = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, w * 0.7); bg.addColorStop(0, "#34323c"); bg.addColorStop(1, "#1b1a1e");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        const gy = h * 0.86;
        ctx.fillStyle = "#2b2a30"; ctx.fillRect(0, gy, w, h - gy);
        ctx.fillStyle = "#3a3842"; ctx.beginPath(); ctx.ellipse(w * 0.55, gy + 2, Math.min(w * 0.3, h * 0.7), h * 0.045, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(244,101,36,.4)"; ctx.lineWidth = 2; ctx.stroke();
        const s = Math.min(w / 4.6, h / 3.3) * (1 + Math.sin(pv.pop * Math.PI) * 0.08);
        const ph = t % 3.2, lunge = ph < 0.55 ? ph / 0.55 : 0;
        drawBot(ctx, bot, w * 0.55 - s * 0.25, gy, s, 1, t, { lunge });
        const fs = Math.round(clamp(h * 0.075, 14, 26));
        ctx.font = `700 ${fs}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#ffffff"; ctx.fillText(bot.name, 14, 10 + fs);
        ctx.font = `500 ${Math.round(fs * 0.5)}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0";
        kit.SLOTS.map((k) => kit.PARTS[k][bot[k]].n).forEach((p, i) => ctx.fillText(p.toUpperCase(), 14, 14 + fs + (i + 1) * fs * 0.62));
        if (kit.weight(bot) > limit) { ctx.fillStyle = "rgba(255,93,93,.14)"; ctx.fillRect(0, 0, w, h); bigText(ctx, "TOO HEAVY", w / 2, h * 0.5, h * 0.11, "#ff5d5d"); }
        pv.fx.draw(ctx);
      }
      requestAnimationFrame(loop);
    }
    slotsFor();
    requestAnimationFrame(loop);
    update();

    return {
      get bot() { return copy(bot); },
      get kit() { return kit.id; },
      set(b) { bot = copy(b); kept = null; if ($("rules")) $("rules").dataset.sig = ""; $("bot-name").value = bot.name; update(); },
      // switch rule sets with that set's own saved robot (each rule set keeps its own)
      useKit(id, b) { if (!KITS[id]) return; kit = KITS[id]; bot = b ? copy(b) : { ...kit.start }; kept = null; if ($("rules")) $("rules").dataset.sig = ""; $("bot-name").value = bot.name; slotsFor(); update(); },
      setCap(n) { if (n && n !== cap) { cap = n; update(); } },
      setLevel(t, n) { if ((t && t !== tier) || (n && n !== cap)) { tier = t || tier; cap = n || cap; if ($("rules")) $("rules").dataset.sig = ""; update(); } },
      celebrate() { pv.fx.burst(pv.w / 2, pv.h * 0.35, 50, { colors: COLORS, kind: "confetti", speed: 280, g: 380, life: 1.5, size: 5, drag: 0.92 }); },
      overweight() { return kit.weight(bot) > limit; },
      // nobody has built here yet: still the robot every device starts with (a class game then deals a ready-made one)
      get untouched() { return bot.name === kit.start.name && !bot.look && (bot.color | 0) === 0 && kit.SLOTS.every((k) => bot[k] === kit.start[k]); },
      shuffle,
      setLimit(kg) { if (kg && kg !== limit) { limit = kg; update(); } },
    };
  }
  window.Builder = { mount, rulesEditor, thumb, SLOT_COLOR, kits: Object.keys(KITS) };
})();
