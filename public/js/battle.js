/*
 * BattleStage — draws the arena and plays a list of battle events
 * (from Engine.simulate) with intro, Sense/Think/Act animation and KO.
 * Also shows a champion scene for the end of a tournament.
 * Everything here is presentation: the winner is already decided by the events.
 */
(function () {
  const E = window.Engine;
  const { clamp, ease, bigText, rr, FX, drawBot, COLORS, Sound, RM } = E;
  const DUR = { sense: 0.65, think: 0.75, act: 1.0, stall: 0.8 };
  // When each tool connects, in seconds into its attack: the hammer winds up first, so it lands later.
  const HIT = [0.2, 0.34, 0.22, 0.24, 0.3, 0.22, 0.26]; // gripper, hammer, spinner, flipper, drill, then the New rules' drum and plow
  const SPARKS = [["#ffd23f", "#fff", "#ff8a50"], ["#ff8a50", "#ffd23f", "#fff"], ["#fff6c8", "#ffd23f", "#9fdcff"], ["#ffd23f", "#fff", "#c58cff"], ["#ff8a50", "#ffd23f", "#fff6c8"], ["#fff6c8", "#ffd23f", "#ff8a50"], ["#ffd23f", "#fff", "#aaa6b0"]];

  // How far the attacker has lunged at time t into its attack (0..1; negative = leaning back to wind up).
  function reachAt(tool, t) {
    const hit = HIT[tool], back = tool === 1 ? -0.25 : 0, t0 = tool === 1 ? 0.16 : 0;
    if (tool === 1 && t < t0) return back * ease.out(t / t0);
    if (t < hit) return back + (1 - back) * ease.out((t - t0) / (hit - t0));
    if (t < hit + 0.08) return 1;
    return Math.max(0, 1 - (t - hit - 0.08) / 0.3);
  }
  // Flipper plate angle: slide under the enemy, snap up at the hit, then settle back down.
  function flipAt(t) {
    const hit = HIT[3];
    if (t < hit - 0.04) return 0.3 + 0.15 * (t / (hit - 0.04));
    if (t < hit + 0.04) return 0.45 - 1.75 * ((t - (hit - 0.04)) / 0.08);
    if (t < hit + 0.2) return -1.3;
    return -1.3 + 1.6 * Math.min(1, (t - hit - 0.2) / 0.3);
  }
  // Hammer swing angle: raise it high, slam down (speeding up), hold, then back to rest.
  function hammerAt(t) {
    if (t < 0.16) return -0.5 - 1.6 * ease.out(t / 0.16);
    if (t < 0.34) return -2.1 + 2.8 * Math.pow((t - 0.16) / 0.18, 2);
    if (t < 0.5) return 0.7;
    return 0.7 - 1.2 * Math.min(1, (t - 0.5) / 0.3);
  }

  // Bot Arena's New rules: how long each event plays, in seconds at speed 1 (a turn is both robots' callouts at once)
  const NDUR = { turn: 1.45, close: 0.6, back: 0.6, shield: 0.8, side: 0.8, aim: 0.8, charge: 0.85, attack: 1.0, power: 1.1, counter: 1.0, push: 1.0, held: 0.8, right: 0.9, pit: 1.5, save: 1.25, shrink: 1.6 };
  const SWING = ["attack", "power", "counter"];
  const PUSH_AT = 0.32; // when a push meets the enemy
  const SIDE = ["#ff8a50", "#38a7f0"];
  const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  class BattleStage {
    constructor(canvas, cb = {}) {
      this.c = canvas; this.cb = cb; this.fx = new FX();
      this.bots = [null, null]; this.state = "idle"; this.speed = 1;
      this.hp = [100, 100]; this.brace = [false, false]; this.hurt = [0, 0]; this.dodge = [0, 0]; this.head = [null, null];
      this.queue = []; this.ev = null; this.evT = 0; this.timer = null; this.banner = "";
      this.freeze = 0; this.slow = 0; this.flash = 0; this.zoom = { k: 0, x: 0, y: 0 };
      this.spinA = [0, 0]; this.held = [false, false]; this.ghost = [0, 0]; this.puff = [0, 0]; this.later = []; this.flipT = [0, 0];
      this.w = 640; this.h = 360; this.last = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
        try { this.draw(now / 1000, dt); } catch (e) { console.error(e); }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    // opts { set: "new", cap, cadet, arena } plays Bot Arena's New rules (Arena2.simulate's events) on a floor of spots
    setBots(a, b, banner = "", opts) {
      clearTimeout(this.timer);
      Object.assign(this, { bots: [a, b], state: a && b ? "idle" : "empty", hp: [100, 100], brace: [false, false], queue: [], ev: null, banner, champ: null, held: [false, false], later: [], flipT: [0, 0] });
      this.nw = opts && opts.set === "new" && a && b && window.Arena2 ? this.nState(a, b, opts) : null;
      this.cb.onHP && this.cb.onHP(this.hp, true);
    }
    play(events, opts) {
      if (!this.bots[0] || !this.bots[1]) return;
      if (opts && opts.set === "new" && window.Arena2) this.nw = this.nState(this.bots[0], this.bots[1], opts);
      if (this.nw) return this.nPlay(events);
      clearTimeout(this.timer);
      Object.assign(this, { state: "intro", introT: 0, lastCount: -1, landed: false, queue: events.slice(), ev: null, hp: [100, 100], brace: [false, false], held: [false, false], later: [] });
      this.cb.onHP && this.cb.onHP(this.hp, true);
    }
    skip() {
      if (this.state !== "intro" && this.state !== "fight") return;
      if (this.nw) return this.nSkip();
      clearTimeout(this.timer); this.ev = null; this.later = [];
      const win = this.queue.pop();
      while (this.queue.length) this.log(this.queue.shift());
      if (win && win.kind === "win") { this.log(win); this.hp = win.hp; this.held = [false, false]; this.cb.onHP && this.cb.onHP(this.hp); this.startKO(win.me); }
    }
    showChampion(bot, label, podium = {}) { // podium: { second, thirds: [] } for the steps beside the champion
      clearTimeout(this.timer);
      Object.assign(this, { state: "champ", champ: bot, champLabel: label || "", champT: 0, queue: [], ev: null, podium });
      this.fx.p = []; this.fx.rings = []; this.fx.txt = []; // nothing left over from the last fight
      Sound.play("fanfare");
      this.confetti(140);
    }
    confetti(n) { this.fx.burst(this.w / 2, this.h * 0.12, n, { colors: COLORS, kind: "confetti", speed: 420, g: 320, life: 2.6, size: 6, drag: 0.93 }); }
    log(e) { this.cb.onLog && this.cb.onLog(e, this.bots[e.me]); }
    pos(k) {
      const w = this.w, h = this.h, s = Math.min(w / 8.5, h / 4.6), gy = h * 0.82; // the height only counts on a stage wider than 16:9 (the rounds' board), so a bubble fits over a robot
      return { x: k === 0 ? w * 0.28 : w * 0.72, gy, s, mid: gy - s * 1.2, top: gy - s * 2.75 };
    }
    next() {
      if (!this.queue.length) return;
      const e = this.queue.shift(); this.ev = e; this.evT = 0; this.impactDone = false; this.later = [];
      this.log(e);
      if (e.kind === "sense") Sound.play("scan");
      if (e.kind === "think") { Sound.play("think"); this.brace = e.brace; if (e.bubble === "SHIELD!" || e.act === "shield") { const p = this.pos(e.me); this.fx.ring(p.x, p.mid - p.s * 0.3, p.s * 1.6, "#4fd18b", 0.5, 5); } }
      if (e.kind === "stall") { this.held[e.me] = false; const p = this.pos(e.me); this.fx.text(p.x, p.top, e.flip ? "FLIPPED OVER!" : "STUCK!", "#c58cff", 26); }
      if (e.kind === "win") { this.hp = e.hp; this.held = [false, false]; this.cb.onHP && this.cb.onHP(this.hp); this.startKO(e.me); return; }
      if (e.kind === "act" && e.burst) { const p = this.pos(e.me); this.fx.text(p.x, p.top - 30, "BONUS!", "#38a7f0", 22); }
      this.timer = setTimeout(() => this.next(), (DUR[e.kind] * 1000) / this.speed);
    }
    impact(e) {
      const op = 1 - e.me, p = this.pos(op), tool = this.bots[e.me].tool, side = op === 1 ? -1 : 1;
      const blocked = this.brace[op] && e.hits > 0 && !e.smash; // the shield was up when this hit landed (a power attack smashes it instead)
      const hx = p.x + side * p.s * 0.6, hy = p.mid;
      this.hp = e.hp; this.brace = e.brace; this.cb.onHP && this.cb.onHP(this.hp);
      if (e.hits) {
        this.hurt[op] = 1; this.fx.shake = e.crit ? 16 : tool === 1 ? 11 : 8;
        this.freeze = e.crit ? 0.13 : 0.06; // hit-stop: a tiny freeze makes hits feel heavy
        const sparks = (n) => this.fx.burst(hx, hy, n, { colors: SPARKS[tool], speed: tool === 1 ? 380 : 320, g: 500, life: 0.6, size: 4 });
        if (blocked) this.fx.ring(p.x, p.mid - p.s * 0.3, p.s * 1.5, "#4fd18b", 0.45, 6);
        else this.fx.ring(hx, hy, p.s * (e.crit ? 1.3 : 0.8), "#ffffff", 0.3, 4);
        sparks(e.crit ? 36 : 22);
        if (tool === 1) { // the hammer knocks bits loose and thumps the floor
          this.fx.burst(hx, hy, 8, { colors: ["#55535c", "#7a7782", "#3a3940"], kind: "confetti", speed: 260, g: 700, life: 1.1, size: 4, drag: 0.95, angle: -Math.PI / 2, spread: 2.4 });
          this.fx.burst(p.x, p.gy, 10, { colors: ["#4a4852"], kind: "dust", speed: 90, g: -10, life: 0.9, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 2.6 });
        }
        if (tool === 2 && e.hits > 1) this.later.push({ at: this.evT + 0.12, run: () => { sparks(18); this.fx.ring(hx, hy, p.s * 0.6, "#ffffff", 0.25, 3); this.hurt[op] = 1; } });
        this.fx.text(p.x, p.top, "-" + e.dmg, e.crit ? "#ffd23f" : "#ffffff", e.crit ? 40 : 32);
        if (e.crit) { this.fx.text(p.x, p.top - 34, "CRITICAL!", "#ff8a50", 20); this.flash = 1; this.zoom = { k: 1, x: hx, y: hy }; this.cheer = 1; }
        if (blocked) this.fx.text(p.x, p.top - 34, "BLOCKED!", "#4fd18b", 20);
        if (e.grab) { this.fx.text(p.x, p.top - (e.crit && e.smash ? 94 : e.crit || blocked || e.smash ? 64 : 34), "GRABBED!", "#c58cff", 22); this.held[op] = true; }
        if (e.flip) { this.fx.text(p.x, p.top - (e.crit && e.smash ? 94 : e.crit || blocked || e.smash ? 64 : 34), "FLIPPED!", "#c58cff", 24); this.flipT[op] = 1; } // launched into a full flip
        if (e.heavy) this.fx.text(p.x, p.top - 34, "TOO HEAVY!", "#aaa6b0", 18);
        if (e.low) this.fx.text(p.x, p.top - 34, "TOO LOW!", "#aaa6b0", 18);
        if (e.smash) { this.fx.text(p.x, p.top - (e.crit || e.heavy ? 64 : 34), "SHIELD SMASHED!", "#ffd23f", 20); this.fx.burst(hx, hy, 14, { colors: ["#4fd18b", "#bff5d6", "#ffd23f"], speed: 420, g: 500, life: 0.5, size: 4 }); }
        if (e.glance) { this.fx.text(p.x, p.top - 34, "GLANCED!", "#aaa6b0", 18); this.fx.burst(hx, hy, 10, { colors: ["#fff6c8", "#aaa6b0"], speed: 360, g: 300, life: 0.4, size: 3, angle: -Math.PI / 2, spread: 1.4 }); }
        Sound.play("hit");
      } else {
        this.dodge[op] = 1; this.ghost[op] = 1;
        this.fx.burst(hx, hy, 6, { colors: ["#aaa6b0", "#ffffff"], speed: 520, g: 0, life: 0.3, size: 5, drag: 0.85, angle: side > 0 ? Math.PI : 0, spread: 0.35 }); // whoosh
        this.fx.text(p.x, p.top, "MISS", "#aaa6b0", 28); Sound.play("miss");
      }
    }
    startKO(w) {
      this.state = "ko"; this.winner = w; this.koT = 0; this.brace = [false, false];
      Sound.play("ko"); setTimeout(() => Sound.play("win"), 700);
      this.fx.shake = 18; this.slow = 0.55; this.cheer = 1.4; // a moment of slow motion, and the crowd goes wild
      const p = this.pos(1 - w);
      this.fx.burst(p.x, p.mid, 14, { colors: ["#8f8b98", "#c9c5d1", "#55535c"], kind: "confetti", speed: 340, g: 650, life: 1.4, size: 4, drag: 0.96, angle: -Math.PI / 2, spread: 2.2 }); // bolts fly off
      this.fx.ring(p.x, p.mid, p.s * 2, "#ff8a50", 0.5, 6);
      setTimeout(() => this.confetti(80), 500);
      this.cb.onDone && setTimeout(() => this.cb.onDone(w), 1600 / this.speed);
    }
    // The parts of the garage arena that never move, drawn once per canvas size.
    backdrop(w, h) {
      const art = !E.simpleGfx() && E.paint("/assets/scenes/arena.webp");
      if (this.bg && this.bg.w === w && this.bg.h === h && this.bg.art === !!art) return this.bg.c;
      const dpr = Math.min(2, window.devicePixelRatio || 1), c = document.createElement("canvas");
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const g = c.getContext("2d"); g.scale(dpr, dpr);
      const fy = h * 0.66;
      if (art) { // the painted arena, its stage centre (66% down the picture) on the floor line, dimmed so the robots stand out
        const iw = art.naturalWidth, ih = art.naturalHeight, s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
        g.drawImage(art, (w - dw) / 2, Math.min(0, Math.max(h - dh, fy - 0.66 * dh)), dw, dh);
        const dim = g.createLinearGradient(0, 0, 0, h);
        dim.addColorStop(0, "rgba(10,9,14,.62)"); dim.addColorStop(0.55, "rgba(10,9,14,.4)"); dim.addColorStop(1, "rgba(10,9,14,.5)");
        g.fillStyle = dim; g.fillRect(0, 0, w, h);
        this.bg = { w, h, c, art: true };
        return c;
      }
      const wall = g.createLinearGradient(0, 0, 0, fy); wall.addColorStop(0, "#121116"); wall.addColorStop(1, "#211f27");
      g.fillStyle = wall; g.fillRect(0, 0, w, fy);
      g.strokeStyle = "rgba(255,255,255,.045)"; g.lineWidth = 1; // wall panel seams
      for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo((w / 8) * k, h * 0.2); g.lineTo((w / 8) * k, fy - h * 0.1); g.stroke(); }
      g.fillStyle = "#1b1a20"; g.fillRect(0, h * 0.17, w, h * 0.035); // steel beam with rivets
      g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(0, h * 0.17, w, 1.5);
      g.fillStyle = "rgba(255,255,255,.13)";
      for (let x = w / 32; x < w; x += w / 16) { g.beginPath(); g.arc(x, h * 0.1875, Math.max(1.2, h * 0.004), 0, 7); g.fill(); }
      [w * 0.22, w * 0.78].forEach((x) => { // the lamps the spotlights come from
        g.fillStyle = "#2c2a31"; g.fillRect(x - 1, 0, 2, h * 0.03);
        rr(g, x - w * 0.035, h * 0.03, w * 0.07, h * 0.035, 4); g.fill();
        g.fillStyle = "rgba(255,240,210,.55)"; g.fillRect(x - w * 0.028, h * 0.062, w * 0.056, 2);
      });
      const fg = g.createLinearGradient(0, fy, 0, h); fg.addColorStop(0, "#2e2c35"); fg.addColorStop(1, "#3a3842");
      g.fillStyle = fg; g.fillRect(0, fy, w, h - fy);
      g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1;
      for (let k = -10; k <= 10; k++) { g.beginPath(); g.moveTo(w / 2 + k * w * 0.05, fy); g.lineTo(w / 2 + k * w * 0.16, h); g.stroke(); }
      for (let k = 0; k < 5; k++) { const y = fy + (h - fy) * Math.pow(k / 5, 1.6); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      this.bg = { w, h, c, art: false };
      return c;
    }
    drawStage(ctx, w, h, t) {
      const fy = h * 0.66, rail = fy - h * 0.1;
      ctx.drawImage(this.backdrop(w, h), 0, 0, w, h);
      // the crowd in the stands: dim, so the robots stay easy to see, and they jump when something big happens
      const n = 26, cheer = this.cheer || 0;
      ctx.fillStyle = "rgba(9,8,12,.75)";
      for (let i = 0; i < n; i++) {
        const r = h * 0.02 * (0.85 + ((i * 37) % 10) / 30), x = ((i + 0.5) / n) * w + (((i * 53) % 7) - 3) * w * 0.003;
        const y = rail - r * 0.55 - Math.abs(Math.sin(t * (2 + cheer * 6) + i * 1.7)) * h * (0.004 + cheer * 0.018);
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        rr(ctx, x - r * 1.5, y + r * 0.7, r * 3, r * 2.2, r * 0.9); ctx.fill();
      }
      if (cheer > 0 && !RM && Math.random() < cheer * 0.6) (this.flashes = this.flashes || []).push({ x: Math.random() * w, y: rail - h * 0.03 * Math.random(), life: 0.12 }); // camera flashes
      if (this.flashes) {
        this.flashes = this.flashes.filter((f) => (f.life -= 1 / 60) > 0);
        for (const f of this.flashes) { ctx.fillStyle = `rgba(255,255,255,${f.life / 0.12})`; ctx.beginPath(); ctx.arc(f.x, f.y, h * 0.006, 0, 7); ctx.fill(); }
      }
      ctx.fillStyle = "#17161b"; ctx.fillRect(0, rail, w, fy - rail); // front of the stands
      ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(0, rail, w, 2);
      const sh = h * 0.022; // hazard stripes along the arena wall
      ctx.save(); ctx.beginPath(); ctx.rect(0, fy - sh, w, sh); ctx.clip();
      ctx.fillStyle = "#29231a"; ctx.fillRect(0, fy - sh, w, sh); ctx.fillStyle = "rgba(244,101,36,.5)";
      for (let x = -sh; x < w + sh; x += sh * 2) { ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x + sh, fy - sh); ctx.lineTo(x + sh * 2, fy - sh); ctx.lineTo(x + sh, fy); ctx.fill(); }
      ctx.restore();
      [[w * 0.22, "rgba(244,101,36,.19)", "rgba(244,101,36,.16)"], [w * 0.78, "rgba(56,167,240,.19)", "rgba(56,167,240,.14)"]].forEach(([sx, c, pool], k) => {
        const sway = Math.sin(t * 0.7 + k * 2) * w * 0.03;
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.85); g.addColorStop(0, c); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx - w * 0.03, h * 0.06); ctx.lineTo(sx + w * 0.03, h * 0.06); ctx.lineTo(sx + w * 0.17 + sway, h * 0.85); ctx.lineTo(sx - w * 0.17 + sway, h * 0.85); ctx.fill();
        const px = sx + sway * 0.9, py = h * 0.8, rg = ctx.createRadialGradient(px, py, 0, px, py, w * 0.16); // light pool on the floor
        rg.addColorStop(0, pool); rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(px, py, w * 0.16, h * 0.07, 0, 0, 7); ctx.fill();
      });
      if (/\bFINAL\b/.test(this.banner || "") && this.state !== "champ") { // the final gets gold lights sweeping the arena
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        [0.38, 0.62].forEach((sx, k) => {
          const a = Math.sin(t * (RM ? 0 : 0.9) + k * Math.PI) * 0.45, x0 = w * sx, y0 = h * 0.02, len = h * 0.95;
          const g = ctx.createLinearGradient(x0, y0, x0, y0 + len); g.addColorStop(0, "rgba(255,210,63,.22)"); g.addColorStop(1, "rgba(255,210,63,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - w * 0.012, y0); ctx.lineTo(x0 + w * 0.012, y0);
          ctx.lineTo(x0 + Math.sin(a + 0.12) * len, y0 + Math.cos(a + 0.12) * len); ctx.lineTo(x0 + Math.sin(a - 0.12) * len, y0 + Math.cos(a - 0.12) * len); ctx.closePath(); ctx.fill();
        });
        ctx.restore();
      }
      ctx.font = `700 ${Math.round(h * 0.04)}px "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.fillStyle = /\bFINAL\b/.test(this.banner || "") ? "rgba(255,210,63,.4)" : "rgba(255,255,255,.18)";
      if (this.state !== "champ" && !(this.nw && (this.state === "fight" || this.state === "ko"))) ctx.fillText(this.banner || "CIRCUIT REBELS  ·  BOT ARENA", w / 2, h * 0.135); // a New fight's header is its turn line
      if (this.state !== "champ" && !this.nw) {
        ctx.strokeStyle = "rgba(244,101,36,.4)"; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(w / 2, fy); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.textAlign = "left";
    }
    draw(t, dt) {
      if (!this.c.offsetParent) return;
      const { ctx, w, h } = E.fit(this.c); this.w = w; this.h = h;
      // hit-stop freezes the action for a beat; slow motion stretches the KO
      let tdt = dt;
      if (this.freeze > 0) { this.freeze -= dt; tdt = 0; }
      if (this.slow > 0) { this.slow -= dt; tdt *= 0.35; }
      this.fx.update(tdt);
      this.cheer = Math.max(0, (this.cheer || 0) - dt * 0.8);
      const sp = this.speed;
      ctx.save();
      if (!RM) {
        if (this.zoom.k > 0) { const z = 1 + 0.07 * ease.out(this.zoom.k); ctx.translate(this.zoom.x, this.zoom.y); ctx.scale(z, z); ctx.translate(-this.zoom.x, -this.zoom.y); this.zoom.k = Math.max(0, this.zoom.k - dt * 3.2); }
        if (this.fx.shake) ctx.translate((Math.random() - 0.5) * this.fx.shake, (Math.random() - 0.5) * this.fx.shake);
      }
      this.drawStage(ctx, w, h, t);

      if (this.state === "champ") { this.drawChampion(ctx, w, h, t, dt); this.fx.draw(ctx); ctx.restore(); return; }
      if (this.state === "empty") {
        bigText(ctx, "WAITING FOR BOTS", w / 2, h * 0.45, h * 0.08, "rgba(255,255,255,.35)");
        ctx.restore(); return;
      }
      if (this.nw) {
        this.nDraw(ctx, w, h, t, tdt, dt);
        ctx.restore();
        if (this.flash > 0 && !RM) { ctx.fillStyle = `rgba(255,255,255,${0.16 * this.flash})`; ctx.fillRect(0, 0, w, h); this.flash = Math.max(0, this.flash - dt * 6); }
        return;
      }
      const [a, b] = this.bots;
      let slide = [0, 0], countdown = null;
      if (this.state === "intro") {
        this.introT += dt * sp;
        const k = ease.out(clamp(this.introT / 0.6, 0, 1));
        slide = [-(1 - k) * w * 0.5, (1 - k) * w * 0.5];
        if (!this.landed && this.introT >= 0.6) { this.landed = true; [0, 1].forEach((j) => { const p = this.pos(j); this.fx.burst(p.x, p.gy, 12, { colors: ["#4a4852"], kind: "dust", speed: 110, g: -10, life: 0.8, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 3 }); }); }
        const ct = this.introT - 0.7, n = Math.floor(ct / 0.55);
        if (ct >= 0 && n !== this.lastCount) { this.lastCount = n; Sound.play(n < 3 ? "beep" : "go"); }
        if (ct >= 0 && n <= 3) countdown = { n, f: (ct % 0.55) / 0.55 };
        if (ct > 0.55 * 4) { this.state = "fight"; this.next(); }
      }
      const e = this.ev;
      if (e && this.state === "fight") {
        this.evT += tdt * sp;
        const tool = this.bots[e.me].tool;
        if (e.kind === "act" && !this.impactDone && this.evT > HIT[tool]) { this.impactDone = true; this.impact(e); }
        this.later = this.later.filter((l) => (this.evT >= l.at ? (l.run(), false) : true));
      }
      for (let k = 0; k < 2; k++) {
        this.hurt[k] = Math.max(0, this.hurt[k] - tdt * 4); this.dodge[k] = Math.max(0, this.dodge[k] - tdt * 2.5); this.ghost[k] = Math.max(0, this.ghost[k] - tdt * 2.2);
        if (this.flipT[k] > 0) { this.flipT[k] = Math.max(0, this.flipT[k] - tdt * 1.15); if (!this.flipT[k]) { const p = this.pos(k); this.fx.burst(p.x, p.gy, 14, { colors: ["#4a4852"], kind: "dust", speed: 120, g: -10, life: 0.8, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 3 }); this.fx.shake = Math.max(this.fx.shake, 7); } }
        const attacking = e && this.state === "fight" && e.kind === "act" && e.me === k && this.evT < 0.7;
        this.spinA[k] += tdt * (attacking ? 38 : 9);
      }
      if (this.state === "ko") this.koT += tdt;
      [[a, 0], [b, 1]].forEach(([bt, k]) => {
        if (!bt) return;
        const p = this.pos(k), dir = k === 0 ? 1 : -1, dmg = 1 - this.hp[k] / 100;
        if (!RM && tdt > 0 && this.hp[k] > 0 && this.hp[k] < 35 && (this.state === "fight" || this.state === "ko") && Math.random() < (this.hp[k] < 15 ? 0.45 : 0.2)) // badly hurt: smoke
          this.fx.burst(p.x + slide[k] + (Math.random() - 0.5) * p.s * 0.6, p.mid - p.s * 0.6, 1, { colors: ["#4a4852", "#6d6a75"], kind: "smoke", speed: 30, g: -60, life: 1.2, size: 9, drag: 0.96, angle: -Math.PI / 2, spread: 0.7 });
        let x = p.x + slide[k], reach = 0, tilt = 0, hop = 0, hammer, clamp2, flipA;
        const acting = e && this.state === "fight" && e.kind === "act" && e.me === k;
        if (acting) {
          reach = reachAt(bt.tool, this.evT);
          x += dir * reach * w * 0.14;
          if (bt.tool === 1) hammer = hammerAt(this.evT);
          if (bt.tool === 3) flipA = flipAt(this.evT);
          if (bt.tool === 0) clamp2 = this.evT < HIT[0] ? -0.4 * (this.evT / HIT[0]) : this.held[1 - k] ? 1 : Math.max(0, 1 - (this.evT - HIT[0] - 0.1) / 0.3);
          // dust from the wheels, treads or feet as it charges in
          if (this.evT < HIT[bt.tool] && Math.random() < tdt * 18) this.fx.burst(x - dir * p.s * 0.5, p.gy, 2, { colors: ["#4a4852"], kind: "dust", speed: 60, g: -10, life: 0.6, size: 6, drag: 0.9, angle: dir > 0 ? Math.PI : 0, spread: 1.2 });
        } else if (bt.tool === 0 && this.held[1 - k]) clamp2 = 1; // still gripping
        if (this.held[k]) { x += Math.sin(t * 40) * p.s * 0.04; hop = p.s * 0.12; } // stuck in the gripper: lifted and shaking
        if (this.dodge[k]) hop = Math.sin(this.dodge[k] * Math.PI) * p.s * 0.5;
        if (this.flipT[k]) { const f = 1 - this.flipT[k]; hop = Math.sin(f * Math.PI) * p.s * 1.4; tilt = -f * Math.PI * 2; } // up, over and down
        if (this.hurt[k]) x -= dir * this.hurt[k] * p.s * 0.25;
        let pose;
        if (this.state === "ko") {
          if (k !== this.winner) {
            tilt = -ease.out(clamp(this.koT / 0.6, 0, 1)) * 1.45;
            if (Math.random() < 0.3) this.fx.burst(x, p.gy - p.s * 0.8, 1, { colors: ["#55535c", "#7a7782"], kind: "smoke", speed: 30, g: -60, life: 1.6, size: 8, drag: 0.95, angle: -Math.PI / 2, spread: 1 });
          } else { hop = Math.abs(Math.sin(this.koT * 6)) * p.s * 0.35 * Math.max(0, 1 - this.koT / 4); if (this.koT > 0.5) pose = "win"; }
        } else if (dmg > 0.65 && this.state !== "intro") {
          // badly damaged robots smoke, and spark when they're nearly out
          this.puff[k] -= tdt;
          if (this.puff[k] <= 0) {
            this.puff[k] = dmg > 0.85 ? 0.14 : 0.32;
            this.fx.burst(x - dir * p.s * 0.2, p.mid - p.s * 0.6, 1, { colors: ["#55535c", "#6d6a75"], kind: "smoke", speed: 25, g: -50, life: 1.4, size: 7, drag: 0.95, angle: -Math.PI / 2, spread: 0.8 });
            if (dmg > 0.85 && Math.random() < 0.5) this.fx.burst(x, p.mid - p.s * 0.4, 4, { colors: ["#ffd23f", "#9fdcff"], speed: 160, g: 400, life: 0.35, size: 3 });
          }
        }
        if (this.ghost[k] && !RM) { // dodge afterimage
          ctx.save(); ctx.globalAlpha = this.ghost[k] * 0.3;
          drawBot(ctx, bt, x + dir * p.s * 0.3, p.gy, p.s, dir, t, { damage: dmg });
          ctx.restore();
        }
        this.head[k] = drawBot(ctx, bt, x, p.gy - hop, p.s, dir, t, { reach, hammer, flipA, clamp: clamp2, spinA: this.spinA[k], spinFast: acting && this.evT < 0.7, hurt: this.hurt[k], tilt, damage: dmg, pose, shield: this.brace[k] && this.state !== "ko" });
        // name plate under each bot
        ctx.font = `700 ${Math.round(p.s * 0.28)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "center";
        ctx.fillStyle = k === 0 ? "#ff8a50" : "#38a7f0"; ctx.fillText(bt.name, p.x + slide[k], p.gy + p.s * 0.45);
        if (bt.builder) { ctx.font = `500 ${Math.round(p.s * 0.18)}px "JetBrains Mono", monospace`; ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.fillText("by " + bt.builder, p.x + slide[k], p.gy + p.s * 0.7); }
        ctx.textAlign = "left";
      });
      if (e && this.state === "fight" && (e.kind === "sense" || e.kind === "think") && this.head[e.me]) {
        const p = this.pos(e.me), q = this.pos(1 - e.me), dir = e.me === 0 ? 1 : -1, k = clamp(this.evT / 0.5, 0, 1);
        if (e.kind === "sense") { // each sensor senses its own way, in the color of its part
          const { headX: hx, headY: hy } = this.head[e.me], sn = this.bots[e.me].sensor | 0, col = ["#38a7f0", "#4fd18b", "#ffd23f", "#ff3b3b"][sn];
          const tx = q.x - dir * q.s * 0.55, ty = q.mid - q.s * 0.35, T = this.evT;
          ctx.save(); ctx.lineCap = "round";
          if (sn === 0) { // camera: a lens flash, a view cone, then focus brackets close in on the target
            if (!RM && T < 0.18) { ctx.globalAlpha = 1 - T / 0.18; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hx, hy, p.s * (0.12 + T * 1.4), 0, 7); ctx.fill(); }
            ctx.globalAlpha = 0.4; const g = ctx.createLinearGradient(hx, 0, q.x, 0); g.addColorStop(0, "rgba(56,167,240,.8)"); g.addColorStop(1, "rgba(56,167,240,.05)"); ctx.fillStyle = g;
            const reachX = hx + (q.x - hx) * ease.out(k); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(reachX, q.mid - q.s * 1.1); ctx.lineTo(reachX, q.mid + q.s * 0.8); ctx.closePath(); ctx.fill();
            const grow = 1 + (1 - ease.out(k)) * 0.7, cx = q.x, cy = q.mid - q.s * 0.33, hw = q.s * grow, hh = q.s * 1.22 * grow, c = q.s * 0.35;
            ctx.globalAlpha = 0.95; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, q.s * 0.05);
            [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { const x0 = cx + sx * hw, y0 = cy + sy * hh; ctx.beginPath(); ctx.moveTo(x0, y0 - sy * c); ctx.lineTo(x0, y0); ctx.lineTo(x0 - sx * c, y0); ctx.stroke(); });
          } else if (sn === 1) { // ultrasonic: sound waves fly out to the target, and a fainter echo comes back
            ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, p.s * 0.045);
            const wave = (x, y, r, face) => { ctx.beginPath(); if (face > 0) ctx.arc(x - r, y, r, -0.7, 0.7); else ctx.arc(x + r, y, r, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke(); };
            for (let i = 0; i < 4; i++) { const f = T * 2.2 - i * 0.18; if (f > 0 && f < 1) { ctx.globalAlpha = 0.9 * (1 - f * 0.5); wave(hx + (tx - hx) * f, hy + (ty - hy) * f, p.s * (0.2 + 0.5 * f), dir); } }
            for (let i = 0; i < 3; i++) { const f = T * 2.2 - 0.8 - i * 0.18; if (f > 0 && f < 1) { ctx.globalAlpha = 0.45 * (1 - f); wave(tx + (hx - tx) * f, ty + (hy - ty) * f, p.s * (0.7 - 0.4 * f), -dir); } }
          } else if (sn === 2) { // touch: whiskers reach out and feel for the enemy, then a "felt it" ripple
            const reach = ease.out(k) * Math.abs(q.x - hx) * 0.55, jit = RM ? 0 : Math.sin(T * 60) * p.s * 0.02;
            ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(2, p.s * 0.035);
            [-1, 1].forEach((sy) => { const ex = hx + dir * reach, ey = hy + sy * p.s * 0.25 + jit; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + dir * reach * 0.5, hy + sy * p.s * 0.45, ex, ey); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, ey, p.s * 0.055, 0, 7); ctx.fill(); });
            if (k >= 1) { ctx.globalAlpha = Math.max(0, 1 - (T - 0.5) * 4); ctx.beginPath(); ctx.arc(hx + dir * reach, hy, p.s * (0.2 + (T - 0.5) * 1.2), 0, 7); ctx.stroke(); }
          } else { // lidar: a laser sweeps over the enemy and maps it, dot by dot
            const ly = q.mid - q.s * 0.4 + Math.sin(T * 16) * q.s * 0.85;
            ctx.strokeStyle = col; ctx.globalAlpha = 0.9; ctx.lineWidth = Math.max(1.5, p.s * 0.025); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(q.x - dir * q.s * 0.3, ly); ctx.stroke();
            ctx.fillStyle = col;
            for (let i = 0, n = Math.floor(30 * k); i < n; i++) { const a = i * 2.4, d = ((i * 53) % 100) / 100; { const z = Math.max(3, q.s * 0.045); ctx.fillRect(q.x + Math.cos(a) * q.s * 0.7 * d - z / 2, q.mid - q.s * 0.35 + Math.sin(a) * q.s * 0.95 * d - z / 2, z, z); } }
          }
          const pct = (/(\d+)% chance/.exec(e.txt) || [])[1];
          ctx.globalAlpha = Math.min(1, k * 1.5); ctx.font = `700 ${Math.round(q.s * 0.2)}px "JetBrains Mono", monospace`; ctx.fillStyle = col; ctx.textAlign = "center";
          ctx.fillText(`${E.PARTS.sensor[sn].n.toUpperCase()}${pct ? ` · ${pct}% TO HIT` : ""}`, q.x, q.mid - q.s * 1.65); ctx.textAlign = "left";
          ctx.restore();
        } else {
          const bx = p.x + dir * p.s * 0.2, by = p.top - p.s * 0.1, sc = ease.back(clamp(this.evT / 0.25, 0, 1));
          ctx.save(); ctx.translate(bx, by); ctx.scale(sc, sc);
          ctx.font = `700 ${Math.round(p.s * 0.32)}px "Chakra Petch", Arial, sans-serif`;
          const tw = ctx.measureText(e.bubble).width + p.s * 0.45, th = p.s * 0.56;
          ctx.fillStyle = "#f4f1ea"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 3;
          rr(ctx, -tw / 2, -th, tw, th, th / 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(-dir * tw * 0.22, p.s * 0.12, p.s * 0.07, 0, 7); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(-dir * tw * 0.3, p.s * 0.28, p.s * 0.04, 0, 7); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#8e4fd6"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e.bubble, 0, -th / 2 + 1);
          ctx.restore();
        }
      }
      this.fx.draw(ctx);
      if (countdown) {
        const { n, f } = countdown, lbl = n < 3 ? String(3 - n) : "FIGHT!", sc = 0.6 + ease.back(Math.min(1, f * 2.2)) * 0.5;
        bigText(ctx, lbl, w / 2, h * 0.38, h * (n < 3 ? 0.26 : 0.17), n < 3 ? "#f4f1ea" : "#ffd23f", sc, f > 0.75 ? (1 - f) / 0.25 : 1);
      }
      if (this.state === "ko") {
        if (this.koT < 0.6) { const k = this.koT / 0.6; bigText(ctx, "K.O.!", w / 2, h * 0.36, h * 0.2, "#ff5d5d", 0.7 + ease.back(Math.min(1, k * 3)) * 0.4, k > 0.7 ? (1 - k) / 0.3 : 1); }
        else {
          const wb = this.bots[this.winner], k = ease.back(clamp((this.koT - 0.6) / 0.4, 0, 1));
          if (wb) bigText(ctx, wb.name + " WINS!", w / 2, h * 0.22, h * 0.12, this.winner === 0 ? "#ff8a50" : "#38a7f0", k);
        }
      }
      if (this.state === "idle" && a && b) bigText(ctx, "VS", w / 2, h * 0.42, h * 0.11, "rgba(255,255,255,.3)");
      ctx.restore();
      if (this.flash > 0 && !RM) { ctx.fillStyle = `rgba(255,255,255,${0.16 * this.flash})`; ctx.fillRect(0, 0, w, h); this.flash = Math.max(0, this.flash - dt * 6); }
    }
    drawChampion(ctx, w, h, t, dt) {
      this.champT += dt;
      const b = this.champ, s = Math.min(w / 9, h / 5.6), gy = h * 0.84;
      const k = ease.back(clamp(this.champT / 0.6, 0, 1));
      // glow
      const g = ctx.createRadialGradient(w / 2, gy - s * 1.4, 10, w / 2, gy - s * 1.4, s * 3);
      g.addColorStop(0, "rgba(255,210,63,.35)"); g.addColorStop(1, "rgba(255,210,63,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // rays
      ctx.save(); ctx.translate(w / 2, gy - s * 1.4); ctx.rotate(t * 0.2); ctx.fillStyle = "rgba(255,210,63,.08)";
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, -w * 0.08); ctx.lineTo(w, w * 0.08); ctx.fill(); }
      ctx.restore();
      // the runner-up and the semifinalists on lower steps, looking at the champion
      const pd = this.podium || {}, k2 = ease.back(clamp((this.champT - 0.5) / 0.6, 0, 1));
      [[pd.second ? [pd.second] : [], -1, "#d9d5de", s * 0.25, "2"], [pd.thirds || [], 1, "#e0975a", s * 0.45, "3"]].forEach(([bots, side, col, drop, num]) => {
        if (!bots.length || k2 <= 0) return;
        const cx = w / 2 + side * s * 3.05, top = gy + drop;
        ctx.fillStyle = col; rr(ctx, cx - s * 1.25, top, s * 2.5, h - top + 10, 8); ctx.fill();
        ctx.font = `700 ${Math.round(s * 0.3)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#141316"; ctx.fillText(num, cx, top + s * 0.26);
        const bs = s * (bots.length > 1 ? 0.5 : 0.68) * k2;
        bots.forEach((bt, i) => {
          const bx = cx + (bots.length > 1 ? (i ? 1 : -1) * s * 0.58 : 0);
          drawBot(ctx, bt, bx, top, bs, -side, t, {});
          ctx.font = `700 ${Math.round(s * 0.2)}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#f4f1ea"; ctx.textAlign = "center";
          ctx.fillText(bt.name, bx, top - bs * 2.9 - s * 0.08);
        });
      });
      // podium
      ctx.fillStyle = "#ffd23f"; rr(ctx, w / 2 - s * 1.5, gy, s * 3, h - gy + 10, 8); ctx.fill();
      ctx.font = `700 ${Math.round(s * 0.35)}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#141316";
      ctx.fillText("1", w / 2, gy + s * 0.38);
      const hop = Math.abs(Math.sin(this.champT * 4)) * s * 0.15;
      drawBot(ctx, b, w / 2 - s * 0.2, gy - hop, s * k, 1, t, { pose: "win" });
      // crown
      ctx.save(); ctx.translate(w / 2 - s * 0.2, gy - hop - s * 2.95 * k); ctx.scale(k, k);
      ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = "#141316"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-s * 0.4, 0); ctx.lineTo(-s * 0.4, -s * 0.3); ctx.lineTo(-s * 0.2, -s * 0.12); ctx.lineTo(0, -s * 0.38); ctx.lineTo(s * 0.2, -s * 0.12); ctx.lineTo(s * 0.4, -s * 0.3); ctx.lineTo(s * 0.4, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      bigText(ctx, "CHAMPION", w / 2, h * 0.1, h * 0.085, "#ffd23f", k);
      bigText(ctx, b.name + (b.builder ? "  ·  " + b.builder : ""), w / 2, h * 0.19, h * 0.055, "#f4f1ea", k);
      if (Math.random() < 0.08 && !RM) this.fx.burst(Math.random() * w, -10, 6, { colors: COLORS, kind: "confetti", speed: 60, g: 160, life: 3, size: 6, drag: 0.97, angle: Math.PI / 2, spread: 1 });
    }

    // ---------------- Bot Arena's New rules (BAT-3) ----------------
    // A floor of seven spots with a pit past each end. Robots move spot to spot; a shield, a sidestep, an aim or a charge
    // stays drawn until the fight uses it; both robots' rules show as callouts while they pick their moves; the floor
    // closes in, robots fall, and the judges' card shows in the last turns. Like Classic, it only animates what
    // Arena2.simulate already decided.
    nState(a, b, o) {
      const A2 = window.Arena2, cap = o.cap || 5, bat = (x) => A2.PARTS.battery[x.battery].wh;
      return {
        opts: o, cap, cadet: !!o.cadet, arena: A2.arenaOf(o.arena), rules: [A2.rulesOf(a, cap), A2.rulesOf(b, cap)], max: [bat(a), bat(b)],
        pos: [3, 5], rx: [3, 5], dir: [1, -1], wh: [bat(a), bat(b)], spin: [a, b].map((x) => (A2.PARTS.tool[x.tool].spin ? 1 : 0)),
        see: [true, true], ready: [null, null], stance: [null, null], weak: [false, false], held: [false, false], flipped: [false, false], gone: [false, false],
        floor: [1, 7], dropT: 1, shrinkT: 0, turn: -1, score: null, think: null, thinkT: 0, acting: -1, how: null, card: null, pts: null,
        spinA: [0, 0], dodge: [0, 0], hurt: [0, 0], flipAnim: [null, null], fall: null, teeter: null, cam: { c: 4, span: 10.4 }, view: null, done: new WeakSet(),
      };
    }
    nPlay(events) {
      clearTimeout(this.timer);
      this.nw = this.nState(this.bots[0], this.bots[1], this.nw.opts);
      Object.assign(this, { state: "intro", introT: 0, lastCount: -1, landed: false, queue: events.slice(), ev: null, hp: [100, 100], later: [] });
      this.cb.onHP && this.cb.onHP(this.hp, true);
    }
    // the camera: spot u is drawn at sx(u), robots at scale s on the ground line gy
    nView(w, h) {
      const n = this.nw, spotW = w / n.cam.span, c = n.cam.c;
      return { spotW, s: Math.min(spotW * 0.44, h / 3.6), gy: h * 0.8, sx: (u) => w / 2 + (u - c) * spotW };
    }
    nAt(k) {
      const n = this.nw, v = n.view || this.nView(this.w, this.h), x = v.sx(n.rx[k]);
      return { x, gy: v.gy, s: v.s, mid: v.gy - v.s * 1.2, top: v.gy - v.s * 2.75 };
    }
    nSay(k, items) { // labels float up from a robot, the first one lowest
      const p = this.nAt(k);
      let y = p.top;
      items.filter(Boolean).slice(0, 5).forEach(([txt, col, size = 22]) => { this.fx.text(p.x, y, txt, col, size); y -= size + 8; });
    }
    nLog(e) {
      const x = window.Arena2.say(e, this.bots, this.nw.rules);
      if (x && this.cb.onLog) this.cb.onLog(x, x.me >= 0 ? this.bots[x.me] : { name: "" });
    }
    // what an event changes, with no animation (skip uses it alone); each event counts once
    nApply(e) {
      const n = this.nw;
      if (n.done.has(e)) return;
      n.done.add(e);
      if (e.k === "turn") {
        Object.assign(n, { turn: e.t, pos: e.pos.slice(), wh: e.wh.slice(), spin: e.spin.slice(), see: e.see.slice(), floor: e.floor.slice(), score: e.score });
        for (let k = 0; k < 2; k++) if (!e.charged[k]) n.ready[k] = null;
        this.hp = e.hp.slice();
        return;
      }
      if (e.k === "shrink") { n.floor = e.floor.slice(); return; }
      if (e.k === "pit") { n.held[e.i] = false; return; }
      if (e.k !== "act") return;
      const k = e.i, o = 1 - k, m = e.move, PT = window.Arena2.PARTS.tool, T = PT[this.bots[k].tool], OT = PT[this.bots[o].tool];
      if (m === "held") n.held[k] = false; // held loses its move, and the enemy's stance stays up
      else {
        n.stance[o] = null; // a stance lasts until the enemy's next move, whatever it is
        if (m === "right") n.flipped[k] = false;
        if (m === "shield" || m === "side") { n.stance[k] = m; n.weak[k] = !!e.again; }
        if (m === "aim") n.ready[k] = "aim";
        else if (m === "charge") { n.ready[k] = "charge"; if (e.spin != null) n.spin[k] = e.spin; }
        else n.ready[k] = null; // anything but aiming or charging loses an aim or a charge
        if (SWING.includes(m)) {
          if (T.spin) n.spin[k] = e.hit ? 1 : Math.max(1, n.spin[k] - 1);
          if (e.grab) n.held[o] = true;
          if (e.knock) n.ready[o] = null;
          if (e.flip) { if (!e.lands) n.flipped[o] = true; if (OT.spin) { n.spin[o] = 0; n.ready[o] = null; } }
        }
        if (m === "push" && e.pushed && OT.spin) { n.spin[o] = Math.max(0, n.spin[o] - 1); n.ready[o] = null; }
      }
      n.pos = e.pos.slice(); n.wh = e.wh.slice(); this.hp = e.hp.slice();
    }
    nNext() {
      const n = this.nw, prev = this.ev;
      if (!n || !this.queue.length) return;
      // frames can lag behind the timer (a busy laptop, hit-stop): finish the last move's impact and anything it left waiting
      if (prev && prev.k === "act" && !this.impactDone && (SWING.includes(prev.move) || prev.move === "push")) { this.impactDone = true; this.nImpact(prev); }
      this.later.forEach((l) => l.run());
      const e = this.queue.shift();
      this.ev = e; this.evT = 0; this.impactDone = false; this.later = [];
      let dur = 0.25;
      const pitNext = (k) => this.queue[0] && this.queue[0].k === "pit" && this.queue[0].i === k;
      if (e.k === "turn") {
        this.nApply(e); this.cb.onHP && this.cb.onHP(this.hp);
        Object.assign(n, { think: [null, null], thinkT: 0, acting: -1 });
        while (this.queue[0] && this.queue[0].k === "think") { const th = this.queue.shift(); n.think[th.i] = th; this.nLog(th); }
        Sound.play("think"); dur = NDUR.turn;
      } else if (e.k === "act") { this.nLog(e); dur = this.nAct(e); }
      else if (e.k === "shrink") {
        this.nLog(e); this.nApply(e);
        Object.assign(n, { think: null, shrinkT: 1e-4, dropT: 0 });
        this.fx.shake = Math.max(this.fx.shake, 9); Sound.play("thud");
        const falls = [0, 1].some(pitNext);
        for (let k = 0; k < 2; k++) if ((n.pos[k] < n.floor[0] || n.pos[k] > n.floor[1]) && !pitNext(k)) n.pos[k] = clamp(n.pos[k], n.floor[0], n.floor[1]); // both caught at the ends: both step in
        dur = falls ? 0.45 : NDUR.shrink; // a robot on a dropping spot falls with it
      } else if (e.k === "pit") { this.nLog(e); this.nPitStart(e); dur = NDUR.pit; }
      else if (e.k === "save") { this.nLog(e); n.teeter = { k: e.i, t: 0 }; this.nSay(e.i, [["SAVED!", "#4fd18b", 30], ["IT CAUGHT THE EDGE", "#4fd18b", 16]]); Sound.play("whoosh"); dur = NDUR.save; }
      else if (e.k === "end") { this.nLog(e); this.nEnd(e); return; }
      else this.nLog(e);
      this.timer = setTimeout(() => this.nNext(), (dur * 1000) / this.speed);
    }
    nAct(e) {
      const n = this.nw, k = e.i, m = e.move, T = window.Arena2.PARTS.tool[this.bots[k].tool];
      n.acting = k; n.wh = e.wh.slice(); // the move's watt-hours are spent as it starts
      const pre = { empty: ["BATTERY EMPTY", "#ff5d5d", 18], reach: ["OUT OF REACH", "#aaa6b0", 18], held: ["HELD: CAN'T BACK OFF", "#c58cff", 16] }[e.why];
      const again = e.again && ["AGAIN, SO IT WORKS LESS WELL", "#ffd23f", 15];
      if (m === "held") { this.later.push({ at: 0.6, run: () => this.nApply(e) }); this.nSay(k, [["HELD!", "#c58cff", 24]]); return NDUR.held; }
      if (m === "right") { this.nApply(e); n.flipAnim[k] = { from: Math.PI, to: Math.PI * 2, t: 0, d: 0.6 }; this.nSay(k, [["BACK ON ITS WHEELS", "#c58cff", 20]]); Sound.play("whoosh"); return NDUR.right; }
      if (SWING.includes(m) || m === "push") { // what happens lands at the impact
        this.nSay(k, [pre, m === "power" && ["POWER ATTACK!", "#ffd23f", 22], m === "counter" && ["COUNTERATTACK!", "#4fd18b", 22]]);
        const nx = this.queue[0];
        return nx && nx.k === "pit" ? (m === "push" ? PUSH_AT : HIT[this.bots[k].tool]) + 0.25 : NDUR[m]; // straight into the pit: no waiting at the edge
      }
      this.nApply(e);
      if (m === "close" || m === "back") {
        const stuck = e.to === e.from;
        this.nSay(k, [pre, stuck && (m === "close" ? ["ALREADY CLOSE", "#aaa6b0", 18] : ["THE EDGE IS RIGHT BEHIND IT", "#ffd23f", 16])]);
        if (!stuck) Sound.play("whoosh");
      } else if (m === "shield") { const p = this.nAt(k); this.fx.ring(p.x, p.mid - p.s * 0.3, p.s * 1.6, "#4fd18b", 0.5, 5); this.nSay(k, [pre, ["SHIELD UP", "#4fd18b", 24], again]); Sound.play("scan"); }
      else if (m === "side") { this.nSay(k, [pre, ["READY TO SIDESTEP", "#5fd4f4", 22], again]); Sound.play("whoosh"); }
      else if (m === "aim") { this.nSay(k, [pre, ["AIMING", "#c58cff", 24]]); Sound.play("scan"); }
      else if (m === "charge") { this.nSay(k, [pre, [T.spin ? `SPIN ${e.spin} OF 3` : T.windup ? `${T.n.toUpperCase()} RAISED` : "CHARGED UP", "#ffb347", 22]]); Sound.play("beep"); }
      return NDUR[m] || 0.8;
    }
    nImpact(e) {
      const n = this.nw, k = e.i, o = 1 - k, tool = this.bots[k].tool, p = this.nAt(o), side = n.rx[o] > n.rx[k] ? -1 : 1;
      const hx = p.x + side * p.s * 0.6, hy = p.mid, items = [];
      const whoosh = () => this.fx.burst(hx, hy, 6, { colors: ["#aaa6b0", "#ffffff"], speed: 520, g: 0, life: 0.3, size: 5, drag: 0.85, angle: side > 0 ? Math.PI : 0, spread: 0.35 });
      this.nApply(e); this.cb.onHP && this.cb.onHP(this.hp);
      if (e.move === "push") {
        if (e.lunge) { n.dodge[o] = 1; items.push(["SIDESTEPPED!", "#5fd4f4", 26]); this.nSay(k, [["IT LUNGES PAST!", "#ffd23f", 20]]); Sound.play("whoosh"); }
        else if (e.fail) { n.hurt[k] = 0.7; items.push(["HOLDS ITS GROUND", "#aaa6b0", 22], e.dug && ["DUG IN AFTER THE LAST PUSH", "#aaa6b0", 15]); this.fx.shake = Math.max(this.fx.shake, 4); Sound.play("thud"); }
        else {
          items.push([`PUSHED ${e.pushed} SPOT${e.pushed > 1 ? "S" : ""}`, "#ffb347", 24], e.grip && ["SIX WHEELS GRIP THE FLOOR", "#aaa6b0", 15]);
          this.fx.shake = Math.max(this.fx.shake, 7); Sound.play("thud");
          this.fx.burst(p.x, p.gy, 10, { colors: ["#4a4852"], kind: "dust", speed: 110, g: -10, life: 0.7, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 2.6 });
        }
        this.nSay(o, items);
        return;
      }
      if (e.dodged) { n.dodge[o] = 1; whoosh(); items.push(["SIDESTEPPED!", "#5fd4f4", 26]); Sound.play("miss"); }
      else if (e.miss) { whoosh(); items.push(["MISS", "#aaa6b0", 28]); Sound.play("miss"); }
      else {
        n.hurt[o] = 1; this.fx.shake = e.crit ? 16 : tool === 1 ? 11 : 8; this.freeze = e.crit ? 0.13 : 0.06;
        this.fx.burst(hx, hy, e.crit ? 36 : 22, { colors: SPARKS[tool], speed: tool === 1 ? 380 : 320, g: 500, life: 0.6, size: 4 });
        if (e.blocked) this.fx.ring(p.x, p.mid - p.s * 0.3, p.s * 1.5, "#4fd18b", 0.45, 6);
        else this.fx.ring(hx, hy, p.s * (e.crit ? 1.3 : 0.8), "#ffffff", 0.3, 4);
        if (e.smash) this.fx.burst(hx, hy, 14, { colors: ["#4fd18b", "#bff5d6", "#ffd23f"], speed: 420, g: 500, life: 0.5, size: 4 });
        if (tool === 1) { // the hammer knocks bits loose and thumps the floor
          this.fx.burst(hx, hy, 8, { colors: ["#55535c", "#7a7782", "#3a3940"], kind: "confetti", speed: 260, g: 700, life: 1.1, size: 4, drag: 0.95, angle: -Math.PI / 2, spread: 2.4 });
          this.fx.burst(p.x, p.gy, 10, { colors: ["#4a4852"], kind: "dust", speed: 90, g: -10, life: 0.9, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 2.6 });
        }
        items.push(["-" + e.dmg, e.crit ? "#ffd23f" : "#ffffff", e.crit ? 40 : 32]);
        if (e.crit) { items.push(["CRITICAL!", "#ff8a50", 20]); this.flash = 1; this.zoom = { k: 1, x: hx, y: hy }; this.cheer = 1; }
        if (e.smash) items.push(["SHIELD SMASHED!", "#ffd23f", 20]);
        if (e.blocked) items.push(e.cracked ? ["BLOCKED, BUT THE SHIELD CRACKED", "#4fd18b", 16] : ["BLOCKED!", "#4fd18b", 20]);
        if (e.flip) { n.flipAnim[o] = e.lands ? { from: 0, to: Math.PI * 2, t: 0, d: 0.7 } : { from: 0, to: Math.PI, t: 0, d: 0.6 }; items.push(e.lands ? ["FLIPPED, BUT IT DRIVES ON", "#c58cff", 18] : ["FLIPPED!", "#c58cff", 24]); }
        if (e.grab) items.push(["GRABBED!", "#c58cff", 22]);
        if (e.knock) items.push(["HAMMER KNOCKED DOWN", "#ffd23f", 16]);
        [e.charged && "CHARGED HIT", e.glance && "GLANCED OFF THE WEDGE", e.low && "LOW FRONT: EXTRA HARD", e.soak && `PLASTIC ARMOR SOAKED ${e.soak}`, e.ram && `RAM +${e.ram}`, e.sag && (e.sag === 2 ? "EMPTY BATTERY: HALF DAMAGE" : "LOW BATTERY: A WEAKER HIT")]
          .filter(Boolean).forEach((s) => items.push([s, "#d9d5de", 15]));
        Sound.play("hit");
      }
      this.nSay(o, items);
    }
    nPitStart(e) {
      const n = this.nw, k = e.i, o = 1 - k;
      let u = n.pos[k];
      if (u >= n.floor[0] && u <= n.floor[1]) u = n.pos[o] + (Math.sign(n.pos[o] - u) || (k ? -1 : 1)); // a lunge carries it past the enemy
      n.pos[k] = u; n.fall = { k, t: 0, drop: false }; n.think = null;
      n.held[k] = false; n.stance[k] = null; n.ready[k] = null; n.flipAnim[k] = null;
      Sound.play("whoosh");
    }
    nEnd(e) {
      const n = this.nw, w = e.winner, judges = e.how === "judges";
      Object.assign(n, { how: e.how, card: e.card || null, pts: e.pts || null, think: null, acting: -1, stance: [null, null], ready: [null, null], shrinkT: 0 });
      this.state = "ko"; this.winner = w; this.koT = 0; this.cheer = 1.4;
      if (e.how === "ko") {
        Sound.play("ko"); this.fx.shake = 18; this.slow = 0.55; // a moment of slow motion, and the crowd goes wild
        const p = this.nAt(1 - w);
        this.fx.burst(p.x, p.mid, 14, { colors: ["#8f8b98", "#c9c5d1", "#55535c"], kind: "confetti", speed: 340, g: 650, life: 1.4, size: 4, drag: 0.96, angle: -Math.PI / 2, spread: 2.2 });
        this.fx.ring(p.x, p.mid, p.s * 2, "#ff8a50", 0.5, 6);
      } else if (judges) Sound.play("go");
      setTimeout(() => Sound.play("win"), judges ? 1500 : 700);
      setTimeout(() => this.confetti(80), judges ? 1500 : 500);
      this.cb.onDone && setTimeout(() => this.cb.onDone(w), (judges ? 4200 : 1800) / this.speed);
    }
    nSkip() {
      const n = this.nw, cur = this.ev;
      clearTimeout(this.timer); this.ev = null; this.later = [];
      if (cur && cur.k === "act") this.nApply(cur);
      if (cur && cur.k === "pit") n.gone[cur.i] = true;
      let end = null;
      while (this.queue.length) {
        const e = this.queue.shift();
        if (e.k === "end") { end = e; break; }
        this.nLog(e); this.nApply(e);
        if (e.k === "pit") n.gone[e.i] = true;
      }
      Object.assign(n, { fall: null, teeter: null, flipAnim: [null, null], dropT: 1, rx: n.pos.slice(), dodge: [0, 0], hurt: [0, 0] });
      this.cb.onHP && this.cb.onHP(this.hp);
      if (end) { this.nLog(end); this.nEnd(end); }
    }
    nDraw(ctx, w, h, t, tdt, dt) {
      const n = this.nw, sp = this.speed;
      let slide = [0, 0], countdown = null;
      if (this.state === "intro") {
        this.introT += dt * sp;
        const k = ease.out(clamp(this.introT / 0.6, 0, 1));
        slide = [-(1 - k) * w * 0.5, (1 - k) * w * 0.5];
        if (!this.landed && this.introT >= 0.6) { this.landed = true; [0, 1].forEach((j) => { const p = this.nAt(j); this.fx.burst(p.x, p.gy, 12, { colors: ["#4a4852"], kind: "dust", speed: 110, g: -10, life: 0.8, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 3 }); }); }
        const ct = this.introT - 0.7, c = Math.floor(ct / 0.55);
        if (ct >= 0 && c !== this.lastCount) { this.lastCount = c; Sound.play(c < 3 ? "beep" : "go"); }
        if (ct >= 0 && c <= 3) countdown = { n: c, f: (ct % 0.55) / 0.55 };
        if (ct > 0.55 * 4) { this.state = "fight"; this.nNext(); }
      }
      const e = this.ev, fight = this.state === "fight";
      if (e && fight) {
        this.evT += tdt * sp;
        if (e.k === "act" && !this.impactDone && (SWING.includes(e.move) || e.move === "push") && this.evT > (e.move === "push" ? PUSH_AT : HIT[this.bots[e.i].tool])) { this.impactDone = true; this.nImpact(e); }
        this.later = this.later.filter((l) => (this.evT >= l.at ? (l.run(), false) : true));
      }
      if (this.state === "ko") this.koT += tdt;
      n.thinkT += tdt * sp;
      if (n.shrinkT && (n.shrinkT += tdt * sp) > 1.6) n.shrinkT = 0;
      if (n.dropT < 1) n.dropT = Math.min(1, n.dropT + tdt * sp * 0.8);
      // the camera follows the robots with a spot and a bit to spare, so a pit next to one is in view; the whole floor during the intro and with reduced motion
      const xs = [0, 1].filter((k) => !n.gone[k]).map((k) => n.rx[k]);
      if (n.fall) xs.push(n.pos[n.fall.k]);
      let lo = Math.min(...xs) - 1.7, hi = Math.max(...xs) + 1.7;
      if (hi - lo < 5.2) { const c = (lo + hi) / 2; lo = c - 2.6; hi = c + 2.6; }
      if (lo < -1.2) { hi += -1.2 - lo; lo = -1.2; }
      if (hi > 9.2) { lo = Math.max(-1.2, lo - (hi - 9.2)); hi = 9.2; }
      const whole = RM || this.state === "intro" || this.state === "idle", ck = RM ? 1 : 1 - Math.exp(-dt * 2.2);
      n.cam.c += ((whole ? 4 : (lo + hi) / 2) - n.cam.c) * ck; n.cam.span += ((whole ? 10.4 : hi - lo) - n.cam.span) * ck;
      const v = (n.view = this.nView(w, h));
      for (let k = 0; k < 2; k++) {
        n.rx[k] += (n.pos[k] - n.rx[k]) * (1 - Math.exp(-tdt * sp * 9));
        if (!n.gone[1 - k] && Math.abs(n.rx[1 - k] - n.rx[k]) > 0.05) n.dir[k] = Math.sign(n.rx[1 - k] - n.rx[k]); // always facing the enemy, even after lunging past it
        n.hurt[k] = Math.max(0, n.hurt[k] - tdt * 4); n.dodge[k] = Math.max(0, n.dodge[k] - tdt * 2.5);
        const swinging = e && fight && e.k === "act" && e.i === k && SWING.includes(e.move) && this.evT < 0.7;
        n.spinA[k] += tdt * (swinging ? 38 : 3 + n.spin[k] * 9);
      }
      this.nFloor(ctx, w, h, t);
      for (const k of n.acting === 0 ? [1, 0] : [0, 1]) this.nBot(ctx, k, t, tdt, slide[k], v, e, fight); // the one moving is drawn on top
      this.nMarks(ctx, t, v);
      this.fx.draw(ctx);
      this.nCallouts(ctx, w, h, v);
      this.nGauges(ctx, w, h, t);
      this.nTop(ctx, w, h);
      if (n.shrinkT) { const f = n.shrinkT / 1.6; bigText(ctx, "THE FLOOR CLOSES IN!", w / 2, h * 0.42, fitSize(ctx, "THE FLOOR CLOSES IN!", h * 0.075, w * 0.9), "#ffd23f", 0.7 + ease.back(Math.min(1, f * 4)) * 0.3, f > 0.8 ? (1 - f) / 0.2 : 1); }
      if (countdown) {
        const { n: c, f } = countdown, lbl = c < 3 ? String(3 - c) : "FIGHT!", sc = 0.6 + ease.back(Math.min(1, f * 2.2)) * 0.5;
        bigText(ctx, lbl, w / 2, h * 0.38, h * (c < 3 ? 0.26 : 0.17), c < 3 ? "#f4f1ea" : "#ffd23f", sc, f > 0.75 ? (1 - f) / 0.25 : 1);
      }
      if (this.state === "ko") this.nEndText(ctx, w, h);
      if (this.state === "idle") bigText(ctx, "VS", w / 2, h * 0.42, h * 0.11, "rgba(255,255,255,.3)");
    }
    nFloor(ctx, w, h, t) {
      const n = this.nw, { sx, spotW, gy } = n.view, ar = n.arena, lo = n.floor[0], hi = n.floor[1];
      if (ar.dark) { ctx.fillStyle = "rgba(3,3,9,.6)"; ctx.fillRect(0, 0, w, h); } // lights out
      const yb = gy - h * 0.035, yf = gy + h * 0.025, yd = yf + h * 0.045; // the tiles' back edge, front edge and bottom
      const p0 = sx(-0.5), p1 = sx(8.5);
      const g = ctx.createLinearGradient(0, yb, 0, h); g.addColorStop(0, "#09080c"); g.addColorStop(1, "#000");
      ctx.fillStyle = g; ctx.fillRect(p0, yb, p1 - p0, h - yb); // the pits: one dark shaft under the floor, with the tiles drawn over it
      [[Math.min(0, p0) - 2, p0], [p1, Math.max(w, p1) + 2]].forEach(([x0, x1], j) => { // the arena wall past each pit (foam bumpers in Foam bumpers)
        if (x1 <= x0) return;
        const top = ar.foam ? yb - h * 0.08 : yb - h * 0.02;
        ctx.fillStyle = ar.foam ? "#b8678e" : "#25232b"; ctx.fillRect(x0, top, x1 - x0, h - top);
        ctx.fillStyle = ar.foam ? "#e3a2c2" : "#36333d"; ctx.fillRect(x0, top, x1 - x0, h * 0.012);
        if (ar.foam) { ctx.fillStyle = "rgba(255,255,255,.14)"; for (let y = top + h * 0.03; y < h; y += h * 0.035) for (let x = x0 + ((y / (h * 0.035)) % 2) * 6; x < x1; x += 12) ctx.fillRect(x, y, 2, 2); }
        const sw = Math.min(spotW * 0.12, 14), ex = j ? x0 : x1 - sw;
        this.nStripes(ctx, ex, top, sw, h * 0.06);
      });
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (let u = 1; u <= 7; u++) {
        let dy = 0, al = 1;
        if (u < lo || u > hi) { if (n.dropT >= 1) continue; dy = n.dropT * n.dropT * h * 0.45; al = 1 - n.dropT; } // the end spots drop away
        const x0 = sx(u - 0.5) + 1.5, tw = spotW - 3;
        ctx.globalAlpha = al * (ar.dark ? 0.7 : 1);
        ctx.fillStyle = ar.black ? "#1a191d" : "#46434f"; ctx.fillRect(x0, yb + dy, tw, yf - yb);
        ctx.fillStyle = ar.black ? "#0e0d10" : "#2c2a32"; ctx.fillRect(x0, yf + dy, tw, yd - yf);
        ctx.fillStyle = ar.black ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.12)"; ctx.fillRect(x0, yf + dy - 1, tw, 2);
        ctx.font = `700 ${Math.max(10, Math.round(h * 0.024))}px "JetBrains Mono", monospace`; ctx.fillStyle = "rgba(255,255,255,.35)";
        ctx.fillText(String(u), x0 + tw / 2, (yf + yd) / 2 + dy); // its number, to find the log's "spot 3 → 4"
        if (u === lo || u === hi) { // the edge spots: hazard stripes on the pit side, and red while a robot stands there
          const sw = Math.min(spotW * 0.14, 18);
          this.nStripes(ctx, u === lo ? x0 : x0 + tw - sw, yb + dy, sw, yf - yb);
          if ([0, 1].some((k) => !n.gone[k] && n.pos[k] === u)) { ctx.fillStyle = `rgba(255,70,70,${RM ? 0.24 : 0.17 + 0.12 * Math.sin(t * 7)})`; ctx.fillRect(x0, yb + dy, tw, yf - yb); }
        }
      }
      ctx.globalAlpha = 1;
      ctx.font = `700 ${Math.max(11, Math.round(h * 0.03))}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "rgba(255,93,93,.6)";
      ctx.fillText("PIT", (p0 + sx(lo - 0.5)) / 2, yd + h * 0.07); ctx.fillText("PIT", (sx(hi + 0.5) + p1) / 2, yd + h * 0.07);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    }
    nStripes(ctx, x, y, w, h) {
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.fillStyle = "#1c1a14"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "#ffd23f";
      const d = Math.max(6, w * 0.6);
      for (let k = -h; k < w + h; k += d * 2) { ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + d, y + h); ctx.lineTo(x + k + d + h, y); ctx.lineTo(x + k + h, y); ctx.fill(); }
      ctx.restore();
    }
    nBot(ctx, k, t, tdt, slide, v, e, fight) {
      const n = this.nw, bt = this.bots[k], o = 1 - k, sp = this.speed, { sx, spotW, s, gy } = v;
      if (!bt || n.gone[k]) return;
      const base = sx(n.rx[k]) + slide, dir = n.dir[k], acting = e && fight && e.k === "act" && e.i === k, swing = acting && SWING.includes(e.move);
      let x = base, reach = 0, hammer, flipA, clampG, hop = 0, tilt = 0, alpha = 1, pose, gk = gy, clip = null;
      if (swing) {
        reach = reachAt(bt.tool, this.evT);
        if (bt.tool === 1) hammer = hammerAt(this.evT);
        if (bt.tool === 3) flipA = flipAt(this.evT);
        if (bt.tool === 0) clampG = this.evT < HIT[0] ? -0.4 * (this.evT / HIT[0]) : n.held[o] ? 1 : Math.max(0, 1 - (this.evT - HIT[0] - 0.1) / 0.3);
      } else if (acting && e.move === "push") reach = this.evT < PUSH_AT ? ease.out(this.evT / PUSH_AT) : Math.max(0, 1 - (this.evT - PUSH_AT) / 0.35);
      else if (bt.tool === 0 && n.held[o]) clampG = 1; // still gripping
      if (hammer === undefined && bt.tool === 1 && n.ready[k] === "charge") hammer = -2.1; // raised, ready to come down
      x += dir * reach * spotW * 0.3;
      if ((Math.abs(n.pos[k] - n.rx[k]) > 0.08 || (acting && reach > 0.05 && reach < 1)) && Math.random() < tdt * 18) // dust from the wheels as it drives
        this.fx.burst(x - dir * s * 0.5, gy, 2, { colors: ["#4a4852"], kind: "dust", speed: 60, g: -10, life: 0.6, size: 6, drag: 0.9, angle: dir > 0 ? Math.PI : 0, spread: 1.2 });
      if (n.held[k]) { x += RM ? 0 : Math.sin(t * 40) * s * 0.04; hop = s * 0.12; } // in the gripper: lifted and shaking
      if (n.dodge[k]) hop = Math.sin(n.dodge[k] * Math.PI) * s * 0.6;
      if (n.hurt[k]) x -= dir * n.hurt[k] * s * 0.25;
      let ang = n.flipped[k] ? Math.PI : 0;
      const fa = n.flipAnim[k];
      if (fa) { // up and over: onto its back, all the way round (the Invertible), or back onto its wheels
        fa.t += tdt * sp;
        const f = clamp(fa.t / fa.d, 0, 1);
        ang = fa.from + (fa.to - fa.from) * inOut(f); hop = Math.max(hop, Math.sin(f * Math.PI) * s * 1.3);
        if (f >= 1) { n.flipAnim[k] = null; this.fx.burst(base, gy, 14, { colors: ["#4a4852"], kind: "dust", speed: 120, g: -10, life: 0.8, size: 7, drag: 0.9, angle: -Math.PI / 2, spread: 3 }); this.fx.shake = Math.max(this.fx.shake, 7); }
      }
      if (n.teeter && n.teeter.k === k) { const f = (n.teeter.t += tdt * sp); tilt = (RM ? 0.12 : Math.sin(f * 17) * 0.24) * Math.max(0, 1 - f / 1.1); if (f > 1.15) n.teeter = null; }
      if (this.state === "ko") {
        if (k !== this.winner && n.how === "ko") {
          const kk = ease.out(clamp(this.koT / 0.6, 0, 1));
          tilt = -kk * 1.45; hop = s * 0.87 * kk; // tipped over onto its side, resting on the floor
          if (!RM && Math.random() < 0.3) this.fx.burst(x, gy - s * 0.8, 1, { colors: ["#55535c", "#7a7782"], kind: "smoke", speed: 30, g: -60, life: 1.6, size: 8, drag: 0.95, angle: -Math.PI / 2, spread: 1 });
        } else if (k === this.winner) { hop = Math.abs(Math.sin(this.koT * 6)) * s * 0.35 * Math.max(0, 1 - this.koT / 4); if (this.koT > 0.5) pose = "win"; }
      }
      if (n.fall && n.fall.k === k) { // over the pit, then down into it
        const f = n.fall;
        f.t += tdt * sp;
        if (f.t > 0.35) {
          const d = (f.t - 0.35) / 0.85;
          gk += d * d * this.h * 0.6; tilt += d * 1.3; alpha = Math.max(0, 1 - d);
          if (!f.drop) { f.drop = true; Sound.play("thud"); this.fx.shake = Math.max(this.fx.shake, 9); this.fx.text(base, gy - s * 2.2, "PIT!", "#ff5d5d", 46); }
        }
        if (f.t > 1.25) { n.gone[k] = true; n.fall = null; return; }
        clip = [sx(n.pos[k] - 0.5), sx(n.pos[k] + 0.5)];
      }
      if (!RM && tdt > 0 && this.hp[k] > 0 && this.hp[k] < 35 && (fight || this.state === "ko") && Math.random() < (this.hp[k] < 15 ? 0.45 : 0.2)) // badly hurt: smoke
        this.fx.burst(x + (Math.random() - 0.5) * s * 0.6, gy - s * 1.8, 1, { colors: ["#4a4852", "#6d6a75"], kind: "smoke", speed: 30, g: -60, life: 1.2, size: 9, drag: 0.96, angle: -Math.PI / 2, spread: 0.7 });
      const live = fight || this.state === "idle" || this.state === "intro", f = clamp(n.wh[k] / n.max[k], 0, 1);
      ctx.save(); ctx.globalAlpha = alpha;
      if (clip) { ctx.beginPath(); ctx.rect(0, 0, this.w, gy - this.h * 0.035); ctx.rect(clip[0], 0, clip[1] - clip[0], this.h); ctx.clip(); }
      if (n.ready[k] === "charge" && live) { // charged up: a glow until it swings
        const r = s * 1.5, g = ctx.createRadialGradient(x, gy - s * 1.1, 0, x, gy - s * 1.1, r);
        g.addColorStop(0, `rgba(255,179,71,${RM ? 0.3 : 0.24 + 0.1 * Math.sin(t * 9)})`); g.addColorStop(1, "rgba(255,179,71,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, gy - s * 1.1, r, 0, 7); ctx.fill();
      }
      if (n.stance[k] === "side" && live) { // ready to sidestep: a ring on the floor, dashed when it works less well
        ctx.save(); ctx.strokeStyle = "#5fd4f4"; ctx.lineWidth = Math.max(2, s * 0.06); ctx.globalAlpha = alpha * 0.9;
        ctx.setLineDash(n.weak[k] ? [s * 0.12, s * 0.12] : [s * 0.35, s * 0.1]); ctx.lineDashOffset = RM ? 0 : -t * s * 0.8;
        ctx.beginPath(); ctx.ellipse(x, gy, s * 1.25, s * 0.24, 0, 0, 7); ctx.stroke(); ctx.restore();
      }
      if (n.dodge[k] && !RM) { ctx.save(); ctx.globalAlpha = alpha * n.dodge[k] * 0.3; drawBot(ctx, bt, x - dir * s * 0.35, gk, s, dir, t, { damage: 1 - this.hp[k] / 100 }); ctx.restore(); } // sidestep afterimage
      if (ang) { const py = gk - hop - s * 1.375; ctx.translate(x, py); ctx.rotate(-ang * dir); ctx.translate(-x, -py); } // upside down: on its head, wheels in the air
      const charge = f < 0.25 && !RM && Math.floor(t * 3) % 2 ? 0 : f; // the battery pack's bars, blinking when it's nearly empty
      const shield = n.stance[k] === "shield" && this.state !== "ko";
      this.head[k] = drawBot(ctx, bt, x, gk - hop, s, dir, t, { reach, hammer, flipA, clamp: clampG, spinA: n.spinA[k], spinFast: swing || n.spin[k] >= 2, hurt: n.hurt[k], tilt, damage: 1 - this.hp[k] / 100, pose, shield, charge });
      if (shield && n.weak[k]) { // a second shield in a row works less well: drawn cracked
        ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.setLineDash([s * 0.1, s * 0.08]);
        ctx.beginPath(); ctx.ellipse(x, gk - hop - s * 1.2, s * 1.2, s * 1.25, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(x + dir * s * 0.9, gk - hop - s * 1.9); ctx.lineTo(x + dir * s * 0.7, gk - hop - s * 1.5); ctx.lineTo(x + dir * s * 1.0, gk - hop - s * 1.2); ctx.lineTo(x + dir * s * 0.8, gk - hop - s * 0.8); ctx.stroke();
      }
      ctx.restore();
      if (n.fall && n.fall.k === k) return;
      const yn = gy + this.h * 0.07 + Math.max(13, s * 0.28); // name plate under the floor
      ctx.font = `700 ${Math.max(13, Math.round(s * 0.28))}px "Chakra Petch", Arial, sans-serif`; ctx.textAlign = "center";
      ctx.fillStyle = SIDE[k]; ctx.fillText(bt.name, base, yn);
      const yb = yn + Math.max(14, s * 0.25); // the builder's name, when the stage is tall enough (a phone's isn't)
      if (bt.builder && yb + 3 < this.h) { ctx.font = `500 ${Math.max(11, Math.round(s * 0.18))}px "JetBrains Mono", monospace`; ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.fillText("by " + bt.builder, base, yb); }
      ctx.textAlign = "left";
    }
    // crosshairs on the enemy while a robot is aimed, and a "?" over a robot that can't see the enemy this turn
    nMarks(ctx, t, v) {
      const n = this.nw, { sx, s, gy } = v;
      if (this.state !== "fight") return;
      for (let k = 0; k < 2; k++) {
        const o = 1 - k;
        if (n.gone[k] || (n.fall && n.fall.k === k)) continue;
        if (n.ready[k] === "aim" && !n.gone[o]) {
          const cx = sx(n.rx[o]), cy = gy - s * 1.25, r = s * 0.95;
          ctx.save(); ctx.strokeStyle = SIDE[k]; ctx.lineWidth = Math.max(2, s * 0.05); ctx.globalAlpha = 0.9;
          ctx.setLineDash([r * 0.5, r * 0.28]); ctx.lineDashOffset = RM ? 0 : -t * r * 1.5;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
          for (let j = 0; j < 4; j++) { const q = (j * Math.PI) / 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(q) * r * 0.72, cy + Math.sin(q) * r * 0.72); ctx.lineTo(cx + Math.cos(q) * r * 1.2, cy + Math.sin(q) * r * 1.2); ctx.stroke(); }
          ctx.restore();
        }
        if (!n.see[k]) {
          const cx = sx(n.rx[k]) - n.dir[k] * s * 1.15, cy = gy - s * 2.45, r = Math.max(11, s * 0.24);
          ctx.save(); ctx.fillStyle = "rgba(20,19,22,.88)"; ctx.strokeStyle = "#aaa6b0"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#e9e6ee";
          ctx.font = `700 ${Math.round(r * 1.3)}px "Chakra Petch", Arial, sans-serif`; ctx.fillText("?", cx, cy + 1);
          ctx.font = `700 ${Math.max(10, Math.round(r * 0.6))}px "JetBrains Mono", monospace`; ctx.fillStyle = "#aaa6b0"; ctx.fillText("CAN'T SEE", cx, cy + r + Math.max(8, r * 0.55));
          ctx.restore();
        }
      }
    }
    // both robots' rules while they pick their moves; during the moves, the one acting stays bright
    nCallouts(ctx, w, h, v) {
      const n = this.nw;
      if (!n.think || this.state !== "fight") return;
      for (let k = 0; k < 2; k++) {
        const th = n.think[k];
        if (!th || n.gone[k]) continue;
        const txt = window.Arena2.callout(n.rules[k], th, n.cadet), at = txt.lastIndexOf("→ ");
        const l1 = at >= 0 ? txt.slice(0, at).trim() : txt, l2 = at >= 0 ? txt.slice(at) : "";
        const xr = v.sx(n.rx[k]), left = n.gone[1 - k] ? xr < w / 2 : n.rx[k] < n.rx[1 - k] || (n.rx[k] === n.rx[1 - k] && k === 0);
        const maxW = w * 0.46, f2 = Math.max(14, Math.round(h * 0.042)), pad = Math.max(8, h * 0.018);
        let f1 = Math.max(12, Math.round(h * 0.03));
        ctx.font = `600 ${f1}px "Barlow Semi Condensed", Arial, sans-serif`;
        let w1 = ctx.measureText(l1).width;
        if (w1 > maxW - pad * 2) { const f = Math.max(10, Math.floor((f1 * (maxW - pad * 2)) / w1)); w1 *= f / f1; f1 = f; }
        ctx.font = `700 ${f2}px "Chakra Petch", Arial, sans-serif`;
        const w2 = ctx.measureText(l2).width, bw = Math.min(maxW, Math.max(w1, w2) + pad * 2), bh = f1 + (l2 ? f2 : 0) + pad * 1.7;
        const bx = clamp(xr - bw / 2, left ? w * 0.015 : w * 0.515, (left ? w * 0.485 : w * 0.985) - bw), by = h * 0.175;
        const sc = RM ? 1 : ease.back(clamp(n.thinkT / 0.25, 0, 1));
        ctx.save(); ctx.globalAlpha = n.acting < 0 || n.acting === k ? 1 : 0.45;
        ctx.translate(bx + bw / 2, by + bh); ctx.scale(sc, sc); ctx.translate(-(bx + bw / 2), -(by + bh));
        const tx = clamp(xr, bx + 16, bx + bw - 16);
        ctx.fillStyle = "#f4f1ea"; ctx.strokeStyle = SIDE[k]; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(tx - 9, by + bh - 2); ctx.lineTo(tx, by + bh + h * 0.03); ctx.lineTo(tx + 9, by + bh - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        rr(ctx, bx, by, bw, bh, 10); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx - 7, by + bh - 1.5); ctx.lineTo(tx + 7, by + bh - 1.5); ctx.lineWidth = 4; ctx.strokeStyle = "#f4f1ea"; ctx.stroke(); // join the tail to the box
        ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
        ctx.font = `600 ${f1}px "Barlow Semi Condensed", Arial, sans-serif`; ctx.fillStyle = "#141316"; ctx.fillText(l1, bx + pad, by + pad * 0.7 + f1 * 0.9);
        if (l2) { ctx.font = `700 ${f2}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#8e4fd6"; ctx.fillText(l2, bx + pad, by + pad * 0.7 + f1 + f2 * 0.92); }
        ctx.restore();
      }
    }
    // each robot's battery in its top corner (red and blinking under a quarter), and a spinner's speed under it
    nGauges(ctx, w, h, t) {
      const n = this.nw, PT = window.Arena2.PARTS.tool;
      for (let k = 0; k < 2; k++) {
        const gw = Math.min(w * 0.19, 260), gh = Math.max(14, h * 0.034), x0 = k ? w * 0.975 - gw : w * 0.025, y0 = h * 0.035;
        const f = clamp(n.wh[k] / n.max[k], 0, 1), blink = f < 0.25 && !RM && Math.floor(t * 3) % 2;
        ctx.save();
        ctx.fillStyle = "rgba(10,9,14,.7)"; ctx.strokeStyle = SIDE[k]; ctx.lineWidth = 2;
        rr(ctx, x0, y0, gw, gh, gh * 0.3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = SIDE[k]; ctx.fillRect(k ? x0 - 5 : x0 + gw + 1, y0 + gh * 0.3, 4, gh * 0.4); // the battery's nub
        if (!blink && f > 0) { ctx.fillStyle = f > 0.5 ? "#4fd18b" : f >= 0.25 ? "#ffd23f" : "#ff5d5d"; rr(ctx, k ? x0 + 3 + (gw - 6) * (1 - f) : x0 + 3, y0 + 3, (gw - 6) * f, gh - 6, (gh - 6) * 0.3); ctx.fill(); }
        ctx.font = `700 ${Math.round(gh * 0.62)}px "JetBrains Mono", monospace`; ctx.textBaseline = "middle"; ctx.textAlign = k ? "right" : "left";
        ctx.lineWidth = 3; ctx.strokeStyle = "rgba(10,9,14,.85)"; ctx.fillStyle = "#f4f1ea";
        const label = `⚡ ${Math.round(n.wh[k] * 10) / 10} Wh`, lx = k ? x0 + gw - 8 : x0 + 8;
        ctx.strokeText(label, lx, y0 + gh / 2 + 1); ctx.fillText(label, lx, y0 + gh / 2 + 1);
        if (PT[this.bots[k].tool].spin) { // spin speed, 0 to 3
          const r = gh * 0.2, y = y0 + gh + r * 2.8;
          ctx.font = `700 ${Math.round(gh * 0.48)}px "JetBrains Mono", monospace`; ctx.textAlign = "left";
          const lw = ctx.measureText("SPIN").width, gw2 = lw + r * 2 + r * 7.6, gx = k ? x0 + gw - gw2 : x0 + 2;
          ctx.fillStyle = "#d9d5de"; ctx.fillText("SPIN", gx, y);
          for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(gx + lw + r * 2.2 + j * r * 2.7, y, r, 0, 7); ctx.fillStyle = j < n.spin[k] ? "#ffb347" : "rgba(255,255,255,.18)"; ctx.fill(); }
        }
        ctx.restore();
      }
    }
    // the turn, the arena, and in the last turns the judges' card so far (the same count as the end: hits 5, pressure 3, control 3)
    nTop(ctx, w, h) {
      const n = this.nw, K = window.Arena2.K;
      if (n.turn < 0 || this.state === "ko") return;
      const late = n.turn >= K.turns - 3;
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const line = `TURN ${n.turn + 1} OF ${K.turns}` + (n.arena.id !== "normal" ? `  ·  ${n.arena.n.toUpperCase()}` : "") + (late ? "  ·  JUDGES' CARD" : "");
      const room = w * 0.95 - 2 * Math.min(w * 0.19, 260) - 16; // between the two battery gauges
      let size = Math.max(12, Math.round(h * 0.03));
      ctx.font = `700 ${size}px "JetBrains Mono", monospace`;
      const tw = ctx.measureText(line).width;
      if (tw > room) { size = Math.max(8, size * (room / tw)); ctx.font = `700 ${size}px "JetBrains Mono", monospace`; }
      ctx.fillStyle = late ? "#ffd23f" : "rgba(255,255,255,.82)";
      ctx.fillText(line, w / 2, h * 0.052);
      if (late && n.score) {
        const S = n.score, tot = (j) => S[0][j] + S[1][j] || 1, pts = [0, 1].map((k) => (5 * S[k][0]) / tot(0) + (3 * S[k][1]) / tot(1) + (3 * S[k][2]) / tot(2));
        const bw = Math.min(w * 0.2, 240), bh = Math.max(8, h * 0.018), y = h * 0.095, f = pts[0] / (pts[0] + pts[1] || 1);
        ctx.fillStyle = "rgba(255,255,255,.15)"; rr(ctx, w / 2 - bw / 2, y - bh / 2, bw, bh, bh / 2); ctx.fill();
        ctx.fillStyle = SIDE[0]; rr(ctx, w / 2 - bw / 2, y - bh / 2, bw * f, bh, bh / 2); ctx.fill();
        ctx.fillStyle = SIDE[1]; rr(ctx, w / 2 - bw / 2 + bw * f, y - bh / 2, bw * (1 - f), bh, bh / 2); ctx.fill();
        ctx.font = `700 ${Math.max(12, Math.round(h * 0.03))}px "JetBrains Mono", monospace`;
        ctx.fillStyle = SIDE[0]; ctx.fillText(pts[0].toFixed(1), w / 2 - bw / 2 - h * 0.045, y); ctx.fillStyle = SIDE[1]; ctx.fillText(pts[1].toFixed(1), w / 2 + bw / 2 + h * 0.045, y);
      }
      ctx.restore();
    }
    nEndText(ctx, w, h) {
      const n = this.nw, wb = this.bots[this.winner], col = SIDE[this.winner];
      if (n.how === "judges") {
        this.nCard(ctx, w, h);
        if (this.koT > 1.4 && wb) { const lbl = wb.name + " WINS ON POINTS!"; bigText(ctx, lbl, w / 2, h * 0.1, fitSize(ctx, lbl, h * 0.08, w * 0.92), col, ease.back(clamp((this.koT - 1.4) / 0.4, 0, 1))); }
        return;
      }
      if (this.koT < 0.6) { const k = this.koT / 0.6; bigText(ctx, n.how === "pit" ? "PIT!" : "K.O.!", w / 2, h * 0.36, h * 0.2, "#ff5d5d", 0.7 + ease.back(Math.min(1, k * 3)) * 0.4, k > 0.7 ? (1 - k) / 0.3 : 1); }
      else if (wb) { const lbl = wb.name + " WINS!"; bigText(ctx, lbl, w / 2, h * 0.22, fitSize(ctx, lbl, h * 0.12, w * 0.92), col, ease.back(clamp((this.koT - 0.6) / 0.4, 0, 1))); }
    }
    // the judges' card at the end of a fight that went the distance, the rows counting in one by one
    nCard(ctx, w, h) {
      const n = this.nw, bots = this.bots;
      if (!n.card || !n.pts) return;
      const pw = Math.min(w * 0.62, h * 1.2), ph = h * 0.52, x0 = (w - pw) / 2, y0 = h * 0.18, k = RM ? 1 : ease.back(clamp(this.koT / 0.45, 0, 1));
      ctx.save(); ctx.translate(w / 2, y0 + ph / 2); ctx.scale(k, k); ctx.translate(-w / 2, -(y0 + ph / 2));
      ctx.fillStyle = "rgba(14,13,18,.94)"; ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 3; rr(ctx, x0, y0, pw, ph, 16); ctx.fill(); ctx.stroke();
      const f = Math.round(ph * 0.085), row = ph / 6.3, cx = w / 2, lx = x0 + pw * 0.15, rx = x0 + pw * 0.85;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `700 ${f}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = "#ffd23f"; ctx.fillText("JUDGES' CARD", cx, y0 + row * 0.75);
      [0, 1].forEach((j) => { const nm = bots[j].name; ctx.font = `700 ${fitSize(ctx, nm, f * 0.8, pw * 0.27)}px "Chakra Petch", Arial, sans-serif`; ctx.fillStyle = SIDE[j]; ctx.fillText(nm, j ? rx : lx, y0 + row * 1.7); });
      [["HITS", "out of 5", 0], ["PRESSURE", "out of 3", 1], ["CONTROL", "out of 3", 2], ["TOTAL", "", -1]].forEach(([lbl, sub, j], r) => {
        const y = y0 + row * (2.75 + r);
        if (j < 0) { ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + pw * 0.06, y - row * 0.5); ctx.lineTo(x0 + pw * 0.94, y - row * 0.5); ctx.stroke(); }
        ctx.font = `600 ${Math.round(f * 0.62)}px "Barlow Semi Condensed", Arial, sans-serif`; ctx.fillStyle = "#d9d5de"; ctx.fillText(sub ? `${lbl} (${sub})` : lbl, cx, y);
        if (!RM && this.koT < 0.35 + r * 0.25) return;
        ctx.font = `700 ${Math.round(f * (j < 0 ? 1 : 0.8))}px "JetBrains Mono", monospace`;
        [0, 1].forEach((q) => { ctx.fillStyle = SIDE[q]; ctx.fillText((j < 0 ? n.pts[q] : n.card[q][j]).toFixed(1), q ? rx : lx, y); });
      });
      ctx.restore();
    }
  }
  // the largest font size up to `size` that fits `txt` in maxW (bigText's bold display font)
  function fitSize(ctx, txt, size, maxW) {
    ctx.save(); ctx.font = `700 ${Math.round(size)}px "Chakra Petch", Arial, sans-serif`;
    const tw = ctx.measureText(txt).width; ctx.restore();
    return tw > maxW ? Math.max(10, size * (maxW / tw)) : size;
  }
  window.BattleStage = BattleStage;
})();
