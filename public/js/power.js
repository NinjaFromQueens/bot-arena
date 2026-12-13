/*
 * Power Lab's model (PWR-1, docs/power-lab-plan.md): circuits now; batteries, solar, the day budget and Gridlock's sense
 * next. Shared by the browser, the server and the tests; no randomness. Volts, amps, ohms, watts.
 * Lessons E1–E3, Episode 2 and Gridlock rely on these rules, so keep them true (test/power.test.js checks each one):
 * a part only works in a closed loop; in series the same current runs through every part, the battery's push is shared and
 * one break stops everything; in parallel each branch gets the full push, a break stops only its own branch, and the
 * battery gives the sum of the branch currents; current = volts ÷ resistance and power = volts × current; an LED takes a
 * fixed voltage drop and burns out over its maximum current; a path with no resistance across the battery is a short
 * circuit. The school model: resistances don't change with heat (a real bulb's filament does).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Power = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // ---------------- parts ----------------
  // A circuit is { v: the battery's volts, net }. A net is a part, { s: [nets] } (series) or { p: [nets] } (parallel).
  // Parts: wire, gap, switch {on}, bulb {rv, rw, broken} (rated volts and watts), res {r}, led {vf, imax},
  // device {rv, rw} (rated volts and watts, like a heater or a charger). Any part may carry an id.
  const part = {
    wire: (id) => ({ k: "wire", id }),
    gap: (id) => ({ k: "gap", id }),
    sw: (on, id) => ({ k: "switch", on: !!on, id }),
    bulb: (rv, rw, id, broken) => ({ k: "bulb", rv, rw, id, broken: !!broken }),
    res: (r, id) => ({ k: "res", r, id }),
    led: (vf, imax, id) => ({ k: "led", vf, imax, id }),
    device: (rv, rw, id) => ({ k: "device", rv, rw, id }),
  };
  const series = (...s) => ({ s }), parallel = (...p) => ({ p });

  // The Workshop's parts (the plan's numbers): everything runs at 12 V; Volt has its own 6 V battery.
  const PARTS = {
    lamp: { k: "bulb", rv: 12, rw: 3, n: "Emergency lamp" }, // 48 Ω
    stringBulb: { k: "bulb", rv: 12, rw: 1, n: "String light bulb" }, // 144 Ω; ten make the 10 W string
    voltEye: { k: "led", vf: 3, imax: 0.02, n: "Volt's eye (a blue LED)" },
  };
  const VOLT_BATTERY = 6, WORKSHOP_VOLTS = 12;
  const RESISTORS = [10, 47, 180, 330, 1000, 10000]; // standard values (Ω): Volt's eye bench and mission
  // a resistor's color code: two digits and how many zeros follow (0 black, 1 brown … 9 white), for 10 Ω and up
  const bands = (r) => { const e = Math.floor(Math.log10(r) + 1e-9) - 1, d = Math.round(r / 10 ** e); return [Math.floor(d / 10), d % 10, e]; };

  // ---------------- the rules ----------------
  // A bulb's brightness from its share of its rated power; an LED's from its current. Over its limit, a part burns out.
  const BRIGHT = 0.8, DIM = 0.2, VERY_DIM = 0.05, BULB_BURNS = 1.5; // shares of rated power
  const LED_BRIGHT = 0.005, LED_DIM = 0.001; // amps
  const open =(q) => q.k === "gap" || (q.k === "switch" && !q.on) || (q.k === "bulb" && q.broken) || q.burnt;
  const resistance = (q) => {
    if (open(q)) return Infinity;
    if (q.k === "bulb" || q.k === "device") return (q.rv * q.rv) / q.rw;
    if (q.k === "res") return q.r;
    return 0; // wire, a closed switch; an LED is handled on its own (a fixed drop, not a resistance)
  };
  // the network's resistance: series adds up; parallel is 1 ÷ (the sum of 1 ÷ each branch); a branch with none shorts the group
  function R(n) {
    if (n.s) return n.s.reduce((t, c) => t + R(c), 0);
    if (n.p) {
      const rs = n.p.map(R);
      if (rs.some((r) => r === 0)) return 0;
      const g = rs.reduce((t, r) => t + (r === Infinity ? 0 : 1 / r), 0);
      return g === 0 ? Infinity : 1 / g;
    }
    return resistance(n);
  }
  const hasParallel = (n) => !!(n.p || (n.s && n.s.some(hasParallel)));
  const leaves = (n, out = []) => { if (n.s || n.p) (n.s || n.p).forEach((c) => leaves(c, out)); else out.push(n); return out; };

  // copy the net and give every part an id (its path, unless it has one), so results can name parts
  function prepare(n, path = "n") {
    if (n.s || n.p) { const key = n.s ? "s" : "p"; return { [key]: n[key].map((c, i) => prepare(c, `${path}.${i}`)) }; }
    return { ...n, id: n.id || path, burnt: false };
  }
  // the current through and volts across every part of a resistive network carrying current i
  function spread(n, i, out) {
    if (n.s) { n.s.forEach((c) => spread(c, i, out)); return; }
    if (n.p) {
      const rs = n.p.map(R), zero = rs.findIndex((r) => r === 0);
      if (zero >= 0) { n.p.forEach((c, j) => spread(c, j === zero ? i : 0, out)); return; } // a wire across the group carries it all
      const v = i * R(n);
      n.p.forEach((c, j) => spread(c, rs[j] === Infinity ? 0 : v / rs[j], out));
      return;
    }
    const r = resistance(n);
    out.set(n.id, { i, v: r === Infinity ? 0 : i * r }); // an open part has no current; the volts across it aren't shown
  }

  function stateOf(q, i, v) {
    if (q.burnt) return "burnt";
    if (q.k === "led") return i <= 0 ? "off" : i > q.imax ? "burnt" : i >= LED_BRIGHT ? "bright" : i >= LED_DIM ? "dim" : "tooDim";
    if (q.k === "bulb" || q.k === "device") {
      if (q.k === "bulb" && q.broken) return "broken";
      const share = (v * i) / q.rw;
      if (i <= 0) return "off";
      if (share > BULB_BURNS) return "burnt";
      if (q.k === "device") return share >= BRIGHT ? "on" : "weak";
      return share >= BRIGHT ? "bright" : share >= DIM ? "dim" : share >= VERY_DIM ? "veryDim" : "tooDim";
    }
    if (q.k === "switch") return q.on ? "closed" : "open";
    if (q.k === "gap") return "open";
    return i > 0 ? "carrying" : "idle";
  }

  // One pass with the parts as they are: the battery's current, and every part's current and volts.
  function pass(v, net) {
    const parts = leaves(net), leds = parts.filter((q) => q.k === "led" && !q.burnt);
    const at = new Map();
    if (leds.length) {
      // an LED only in a single loop (lesson E3 and Volt's eye): current = (battery − the LEDs' drops) ÷ the resistance
      if (hasParallel(net)) throw new Error("power.js: an LED is only modeled in a single loop, not in a parallel branch");
      const r = R(net), drop = leds.reduce((t, q) => t + q.vf, 0);
      const i = r === Infinity || v <= drop ? 0 : r === 0 ? Infinity : (v - drop) / r;
      for (const q of parts) at.set(q.id, { i, v: q.k === "led" ? (i > 0 ? q.vf : 0) : i === Infinity ? 0 : i * resistance(q) });
      return { i, short: false, at };
    }
    const r = R(net);
    if (r === 0) return { i: Infinity, short: true, at }; // a path with no resistance straight across the battery
    const i = r === Infinity ? 0 : v / r;
    spread(net, i, at);
    return { i, short: false, at };
  }

  // Solve a circuit: what every part does. A part pushed past its limit burns out, which opens its path, so the circuit is
  // solved again until nothing more burns (the bulb pops, then the rest goes dark). `before` keeps the first moment.
  function solve(circuit) {
    const v = circuit.v, net = prepare(circuit.net);
    const parts = leaves(net);
    let first = null, res, burnt = [];
    for (let round = 0; round <= parts.length; round++) {
      res = pass(v, net);
      if (!first) first = res;
      if (res.short) break;
      const pops = parts.filter((q) => !q.burnt && stateOf(q, res.at.get(q.id).i, res.at.get(q.id).v) === "burnt");
      if (!pops.length) break;
      for (const q of pops) { q.burnt = true; burnt.push(q.id); }
    }
    if (res.short) return { v, short: true, closed: true, current: Infinity, power: Infinity, burnt: [], parts: parts.map((q) => ({ id: q.id, k: q.k, i: 0, v: 0, p: 0, state: "short" })) };
    const list = parts.map((q) => {
      const { i, v: pv } = res.at.get(q.id), b = first.at.get(q.id);
      const o = { id: q.id, k: q.k, i, v: pv, p: i * pv, state: stateOf(q, i, pv) };
      if (q.burnt) o.before = { i: b.i, v: b.v, p: b.i * b.v };
      if (q.k === "bulb" || q.k === "device") o.share = q.rw ? (pv * i) / q.rw : 0;
      return o;
    });
    return { v, short: false, closed: res.i > 0, current: res.i, power: v * res.i, burnt, parts: list };
  }
  const find = (result, id) => result.parts.find((q) => q.id === id);

  // Volt's eye (E3): the LED in a loop with one resistor on Volt's 6 V battery
  const eyeCircuit = (r) => ({ v: VOLT_BATTERY, net: series(part.res(r, "resistor"), { ...PARTS.voltEye, id: "eye" }) });
  const eye = (r) => { const s = solve(eyeCircuit(r)), e = find(s, "eye"); return { r, i: e.before ? e.before.i : e.i, state: e.state }; };

  // ---------------- batteries and devices (E4) ----------------
  // watt-hours = volts × amp-hours; a battery runs a load for its watt-hours ÷ the load's watts
  const BATTERIES = [
    { id: "small", n: { cadet: "Small battery", recruit: "Small battery", operative: "Small battery (12 V, 7 Ah)" }, v: 12, ah: 7, kg: 2.5 },
    { id: "bank", n: { cadet: "Big battery", recruit: "Battery bank", operative: "Battery bank (12 V, 50 Ah)" }, v: 12, ah: 50, kg: 15 },
    { id: "double", n: { cadet: "Two big batteries", recruit: "Two car batteries", operative: "Two car batteries (12 V, 100 Ah)" }, v: 12, ah: 100, kg: 30 },
  ];
  const wh = (b) => b.v * b.ah;
  // the Workshop's devices at 12 V, in watts; max is how many there are
  const DEVICES = [
    { id: "lamp", n: { cadet: "Lamp", recruit: "Emergency lamp", operative: "Emergency lamp" }, w: 3, max: 4 },
    { id: "string", n: { cadet: "String lights", recruit: "String lights", operative: "String lights" }, w: 10, max: 1 },
    { id: "charger", n: { cadet: "Volt's charger", recruit: "Volt's charger", operative: "Volt's charger" }, w: 20, max: 1 },
    { id: "radio", n: { cadet: "Radio", recruit: "Battery radio", operative: "Battery radio" }, w: 2, max: 1 },
    { id: "heater", n: { cadet: "Heater", recruit: "Heater", operative: "Heater" }, w: 100, max: 1 },
    { id: "computer", n: { cadet: "Glitch's computer", recruit: "Glitch's computer", operative: "Glitch's computer" }, w: 60, max: 1 },
  ];
  const runtime = (whr, watts) => (watts > 0 ? whr / watts : Infinity);
  const loadWatts = (counts) => DEVICES.reduce((t, d) => t + d.w * Math.min(d.max, Math.max(0, Math.floor(counts[d.id] || 0))), 0);

  // ---------------- the free calculators (SEO-5, /tools) ----------------
  // Standard resistor sizes: the E12 series (IEC 60063), 1 Ω to 8.2 MΩ. Volt's bench resistors are all in it.
  const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
  const STANDARD = [];
  for (let e = 0; e <= 6; e++) for (const m of E12) STANDARD.push(Math.round(m * 10 ** e) / 10);
  const RATINGS = [0.125, 0.25, 0.5, 1, 2, 3, 5, 10]; // common resistor power ratings (W)
  // n identical LEDs in a row with one resistor on a v-volt supply, for a wanted current of ma milliamps. The resistor
  // takes what the LEDs' drops leave: exact = (v − n × vf) ÷ current. The pick is the smallest standard size at or above
  // it that the model says keeps the LEDs under their limit, run through solve like Volt's eye; rating = room for twice
  // the resistor's power.
  function ledResistor({ v, vf, ma, n = 1 }) {
    const imax = ma / 1000, drop = n * vf, base = { v, vf, ma, n, drop };
    if (!(v > drop)) return { ...base, ok: false };
    const exact = (v - drop) / imax;
    const run = (r) => {
      const leds = Array.from({ length: n }, (_, k) => part.led(vf, imax, `led${k}`));
      const s = solve({ v, net: series(part.res(r, "r"), ...leds) }), led = find(s, "led0"), res = find(s, "r");
      return { r, i: led.i, state: led.state, resW: res.p };
    };
    let k = STANDARD.findIndex((s) => s >= exact * (1 - 1e-9));
    if (k < 0) return { ...base, ok: false, exact };
    let pick = run(STANDARD[k]);
    while (pick.state === "burnt" && k + 1 < STANDARD.length) pick = run(STANDARD[++k]);
    return { ...base, ok: true, exact, r: pick.r, i: pick.i, state: pick.state, resW: pick.resW, rating: RATINGS.find((w) => w >= 2 * pick.resW) || null,
      ledW: pick.i * vf, totalW: v * pick.i };
  }
  // Battery life: capacity in mAh, Ah or Wh; load in mA, A or W; v is the battery's volts (it turns amps into watts, and
  // cancels when both are in amps). usable is the share of the capacity to count on, in percent.
  function batteryLife({ cap, capUnit, v, load, loadUnit, usable = 100 }) {
    const whr = capUnit === "Wh" ? cap : v * (capUnit === "Ah" ? cap : cap / 1000);
    const watts = loadUnit === "W" ? load : v * (loadUnit === "A" ? load : load / 1000);
    const usableWh = (whr * usable) / 100;
    const amps = capUnit !== "Wh" && loadUnit !== "W"; // amp-hours ÷ amps: the volts cancel, and the sum stays exact
    const hours = amps ? runtime(((capUnit === "Ah" ? cap * 1000 : cap) * usable) / 100, loadUnit === "A" ? load * 1000 : load) : runtime(usableWh, watts);
    return { wh: whr, watts, usableWh, hours };
  }

  // ---------------- the sun and solar panels (E5) ----------------
  // Neo Harbor's sun: New York's latitude on an autumn day. It rises in the east at 6:00, is 49° up in the south at noon
  // and sets in the west at 18:00. A panel gives its rating × how squarely the light hits it (the cosine of the angle
  // between its face and the sun) × the low-sun factor (morning and evening light crosses more air: nothing at sunrise,
  // full once the sun is 15° up) × the clouds × the shade (a hard shadow leaves a tenth).
  const SUN = { rise: 6, set: 18, noon: 49 }, LOW_SUN = 15, SHADE = 0.1, PANEL_W = 100;
  const SKIES = [
    { id: "clear", f: 1, n: { cadet: "Sunny", recruit: "Clear sky", operative: "Clear sky" } },
    { id: "thin", f: 0.5, n: { cadet: "A few clouds", recruit: "Thin clouds", operative: "Thin clouds (half the light)" } },
    { id: "thick", f: 0.2, n: { cadet: "Very cloudy", recruit: "Thick clouds", operative: "Thick clouds (a fifth of the light)" } },
  ];
  const MAST = [[6, 9]]; // the drone mast's shadow falls on its side of the rooftop from sunrise until 9:00
  const rad = Math.PI / 180;
  function sun(hour) {
    const h = ((hour % 24) + 24) % 24, up = h > SUN.rise && h < SUN.set;
    return { el: up ? SUN.noon * Math.sin(15 * (h - SUN.rise) * rad) : 0, az: 90 + 15 * (h - SUN.rise), up };
  }
  const skyAt = (sky, hour) => SKIES[Array.isArray(sky) ? sky[Math.floor(((hour % 24) + 24) % 24)] || 0 : sky || 0] || SKIES[0];
  const facing = (p, hour) => { const s = sun(hour); return s.up ? Math.sin(s.el * rad) * Math.cos(p.tilt * rad) + Math.cos(s.el * rad) * Math.sin(p.tilt * rad) * Math.cos((s.az - p.face) * rad) : 0; };
  // a panel { tilt (degrees from flat), face (degrees: 90 east, 180 south, 270 west), shade: [[from, to] hours], w }
  function panelPower(p, hour, sky) {
    const s = sun(hour); if (!s.up) return 0;
    const shaded = (p.shade || []).some(([a, b]) => hour >= a && hour < b);
    return (p.w || PANEL_W) * Math.max(0, facing(p, hour)) * Math.min(1, s.el / LOW_SUN) * skyAt(sky, hour).f * (shaded ? SHADE : 1);
  }
  const STEP = 0.25; // hours: the day is worked out in 15-minute steps
  const energy = (panels, from, to, sky) => { let t = 0; for (let h = from; h < to - 1e-9; h += STEP) t += panels.reduce((a, p) => a + panelPower(p, h + STEP / 2, sky), 0) * STEP; return t; };

  // ---------------- day and night (E6) ----------------
  // o: { cap and start (Wh), from (clock hour), hours, panels, sky, loads (device counts, or a function of the clock) }.
  // Each step: the panels' power in, the devices' power out, the battery between empty and full. When it's empty the
  // devices go off until the panels catch up.
  function day(o) {
    const { cap, from, hours, panels = [], sky = 0 } = o, loadsAt = typeof o.loads === "function" ? o.loads : () => o.loads || {};
    let charge = o.start == null ? cap : o.start, emptyAfter = null, dark = 0, wasted = 0, full = charge >= cap, inWh = 0, outWh = 0;
    const timeline = [];
    for (let k = 0; k < Math.round(hours / STEP); k++) {
      const t0 = from + k * STEP, mid = t0 + STEP / 2;
      const sw = panels.reduce((a, p) => a + panelPower(p, mid % 24, sky), 0), lw = loadWatts(loadsAt(mid % 24));
      let next = charge + (sw - lw) * STEP;
      if (next < 0) { // it runs out partway through this step
        const left = charge / (lw - sw); if (emptyAfter == null) emptyAfter = k * STEP + left;
        dark += STEP - left; next = 0;
      } else if (charge <= 0 && lw > sw) dark += STEP;
      if (next > cap) { wasted += next - cap; next = cap; full = true; }
      inWh += sw * STEP; outWh += Math.min(lw * STEP, charge + sw * STEP);
      timeline.push({ t: t0 % 24, solar: sw, load: lw, charge: next });
      charge = next;
    }
    return { cap, start: o.start == null ? cap : o.start, end: charge, lasts: emptyAfter == null, emptyAfter, emptyAt: emptyAfter == null ? null : (from + emptyAfter) % 24, darkHours: dark, full, wasted, inWh, outWh, timeline };
  }

  // ---------------- solar plus battery: a whole day (E6) ----------------
  // The day after the night: from sunrise, 24 hours, with last night's 44 W still on (four lamps, the string lights, Volt's
  // charger and the radio) and the battery down to what that night left the bank (600 − 44 × 12 = 72 Wh). Panels all
  // aimed the same way. o: { panels (how many), tilt, face, sky, battery (a place in BATTERIES) }.
  const DAY = { from: 6, hours: 24, start: 72, panels: 2, loads: { lamp: 4, string: 1, charger: 1, radio: 1 } };
  function solarDay(o = {}) {
    const b = BATTERIES[o.battery == null ? 1 : o.battery] || BATTERIES[1], cap = wh(b), n = o.panels == null ? DAY.panels : o.panels;
    const p = { tilt: o.tilt == null ? 35 : o.tilt, face: o.face == null ? 180 : o.face }, sky = o.sky || 0;
    const d = day({ cap, start: Math.min(DAY.start, cap), from: DAY.from, hours: DAY.hours, panels: Array.from({ length: n }, () => p), sky, loads: DAY.loads });
    const watts = loadWatts(DAY.loads), tl = d.timeline;
    // the first moment it's full, and every dark stretch [from, to] in hours after sunrise (each starts partway through a
    // step, when the charge reaches 0, and ends when the panels alone cover the load again)
    let fullAt = null, c = d.start, span = null;
    const dark = [];
    tl.forEach((s, k) => {
      const t0 = k * STEP, rate = s.solar - s.load;
      if (fullAt == null && s.charge >= cap - 1e-9 && rate > 0) fullAt = DAY.from + t0 + Math.max(0, (cap - c) / rate);
      if (!span && rate < 0 && c + rate * STEP < 1e-9) { span = [t0 + c / -rate, null]; dark.push(span); }
      else if (span && rate >= 0) { span[1] = t0; span = null; }
      c = s.charge;
    });
    if (span) span[1] = DAY.hours;
    const relit = dark.length && dark[0][1] < DAY.hours ? DAY.from + dark[0][1] : null;
    const sunset = tl[Math.round((SUN.set - DAY.from) / STEP) - 1].charge;
    return { setting: "day", battery: b, panel: p, n, sky, wh: cap, watts, out: watts * DAY.hours, night: watts * (24 - (SUN.set - SUN.rise)),
      day: d, lasts: d.lasts, inWh: d.inWh, wasted: d.wasted, fullAt: fullAt == null ? null : fullAt % 24, dark, relit: relit == null ? null : relit % 24, sunset, end: d.end,
      low: Math.min(d.start, ...tl.map((x) => x.charge)) };
  }

  // ---------------- Gridlock's sense (GRID-1) ----------------
  // current on a line = watts ÷ volts; Gridlock feels any current over 3 A on the line it's touching
  const GRIDLOCK = { amps: 3 };
  const lineCurrent = (watts, volts = WORKSHOP_VOLTS) => watts / volts;
  const sensed = (amps, threshold = GRIDLOCK.amps) => amps > threshold;

  // ---------------- missions (missions.js) and explain cards (cards.js) ----------------
  const T = (v, tier) => (v && typeof v === "object" && !Array.isArray(v) ? (v[tier] != null ? v[tier] : v.recruit) : v);
  const VISIBLE = ["bright", "dim", "veryDim"];
  const SLOT = ["wire", "gap", "switchOff", "switchOn", "lamp"];
  const slotPart = (v, id) => [part.wire(id), part.gap(id), part.sw(false, id), part.sw(true, id), { ...PARTS.lamp, id }][v] || part.wire(id);
  const slotKeys = (ch) => Object.keys(ch).filter((k) => /^s\d+$/.test(k)).sort((a, b) => a.slice(1) - b.slice(1));
  const nOf = (setting) => (setting === "string10" ? 10 : 3);
  const panelsOf = (ch) => [1, 2].filter((k) => ch["t" + k] != null).map((k) => ({ tilt: ch["t" + k], face: ch["f" + k], shade: ch["s" + k] ? MAST : [] }));
  const band = (x, edges) => edges.filter((e) => x >= e).length;
  const nearEdge = (x, edges, tol) => edges.some((e) => Math.abs(x - e) < tol);
  const SUN_BANDS = [10, 50], SUN_TOL = 2, HOUR_BANDS = [2, 12], HOUR_TOL = 0.25;
  const SETTINGS = ["loop", "string3", "string10", "eye", "sun", "roof", "battery", "night", "day"];

  // each setting's run: the answer to everything its missions ask
  function loopRun(ch) {
    const keys = slotKeys(ch), s = solve({ v: WORKSHOP_VOLTS, net: series(...keys.map((k) => slotPart(ch[k], k))) });
    const lamps = s.parts.filter((q) => q.k === "bulb");
    return { setting: "loop", solve: s, slots: keys.map((k) => SLOT[ch[k]] || "wire"), lamps: lamps.length, lit: lamps.filter((q) => VISIBLE.includes(q.state)).length, bright: lamps.filter((q) => q.state === "bright").length, short: s.short, closed: s.closed };
  }
  function stringNet(n, wiring, crack) {
    const bulbs = Array.from({ length: n }, (_, k) => ({ ...PARTS.stringBulb, id: "b" + (k + 1), broken: k + 1 === crack }));
    return wiring ? parallel(...bulbs) : series(...bulbs);
  }
  function stringRun(ch, setting) {
    const n = nOf(setting), wiring = ch.wiring ? 1 : 0, crack = ch.crack || 0, s = solve({ v: WORKSHOP_VOLTS, net: stringNet(n, wiring, crack) });
    const good = s.parts.filter((q) => q.state !== "broken"), lit = s.parts.filter((q) => VISIBLE.includes(q.state)).length;
    const robust = Array.from({ length: n }, (_, c) => solve({ v: WORKSHOP_VOLTS, net: stringNet(n, wiring, c + 1) })).every((x) => x.parts.every((q) => q.state === "broken" || q.state === "bright"));
    return { setting, solve: s, n, wiring, crack, lit, bright: good.filter((q) => q.state === "bright").length, good: good.length, state: s.parts[0] && (crack === 1 ? s.parts[1] : s.parts[0]).state, robust };
  }
  const sunRun = (ch) => { const p = { tilt: ch.tilt || 0, face: ch.face || 180, shade: ch.shade ? [[0, 24]] : [] }; return { setting: "sun", panel: p, hour: ch.hour, sky: ch.sky || 0, watts: panelPower(p, ch.hour, ch.sky || 0), sun: sun(ch.hour), facing: Math.max(0, facing(p, ch.hour)) }; };
  const roofRun = (m, ch) => { const ps = panelsOf(ch), by = m.goal.by, from = m.goal.from == null ? SUN.rise : m.goal.from; return { setting: "roof", panels: ps, wh: energy(ps, from, by, ch.sky || 0), from, by, each: ps.map((p) => energy([p], from, by, ch.sky || 0)) }; };
  const batteryRun = (ch) => { const b = BATTERIES[ch.battery] || BATTERIES[0], d = DEVICES[ch.load] || DEVICES[0]; return { setting: "battery", battery: b, device: d, wh: wh(b), watts: d.w, hours: runtime(wh(b), d.w) }; };
  const NIGHT = { from: 18, hours: 12, battery: 1 }; // the night: the bank, full at 18:00, until sunrise
  function nightRun(ch) {
    const counts = Object.fromEntries(DEVICES.map((d) => [d.id, Math.min(d.max, ch[d.id] || 0)])), b = BATTERIES[NIGHT.battery];
    const d = day({ cap: wh(b), from: NIGHT.from, hours: NIGHT.hours, loads: counts });
    return { setting: "night", counts, watts: loadWatts(counts), wh: wh(b), day: d, lasts: d.lasts, essentials: counts.charger >= 1 && counts.lamp >= 1 };
  }
  function run(m, ch) {
    const s = m.setting;
    if (s === "loop") return loopRun(ch);
    if (s === "string3" || s === "string10") return stringRun(ch, s);
    if (s === "eye") return { setting: s, ...eye(ch.r) };
    if (s === "sun") return sunRun(ch);
    if (s === "roof") return roofRun(m, ch);
    if (s === "battery") return batteryRun(ch);
    if (s === "night") return nightRun(ch);
    if (s === "day") return solarDay(ch);
    throw new Error("power.js: no setting " + s);
  }

  const yesNo = (tier) => [{ value: "yes", label: T({ cadet: "Yes", recruit: "Yes", operative: "Yes" }, tier) }, { value: "no", label: T({ cadet: "No", recruit: "No", operative: "No" }, tier) }];
  const eyeRank = { burnt: 0, tooDim: 1, dim: 2, bright: 3, off: 1 };
  // how good a run is, to pick the "Try this" change that helps most (and for the test to prove it does)
  function score(m, r) {
    switch (r.setting) {
      case "loop": return r.short ? -1 : r.bright * 10 + r.lit;
      case "string3": case "string10": return r.robust ? 1000 : r.bright * 10 + r.lit; // robust is the goal; no nudge to swap the crack out once it's met
      case "eye": return eyeRank[r.state] * 1000; // safe and bright is the goal; no nudge once it's met
      case "sun": return r.watts;
      case "roof": return r.wh;
      case "battery": return Math.min(r.hours, (m.goal && m.goal.hours) || 1e6); // lasting the night is the goal; no nudge past it
      case "night": // met (lasts, with the essentials) is the top; otherwise the essentials first, then lasting longer
        return r.essentials ? (r.lasts ? 2e6 : 1e6 + r.day.emptyAfter * 100) : r.lasts ? 5e5 : r.day.emptyAfter * 100;
      case "day": return r.lasts ? 1e6 : 24 - r.day.darkHours; // lasting until sunrise is the goal; otherwise fewer dark hours
    }
    return 0;
  }
  // the single allowed change (one choice moved) that improves the run most, or null when nothing helps
  function bestChange(m, ch) {
    const base = score(m, run(m, ch));
    let best = null, bestScore = base;
    for (const k of Object.keys(m.allow || {})) for (const v of m.allow[k]) {
      if (v === ch[k]) continue;
      const s = score(m, run(m, Object.assign({}, ch, { [k]: v })));
      if (s > bestScore + 1e-9) { bestScore = s; best = { [k]: v }; }
    }
    return best;
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const low = (s) => (/^(Volt|Glitch)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)); // a name inside a sentence: "the battery radio", "Volt's charger"
  const the = (s) => (/^(Volt|Glitch)\b/.test(s) ? s : "the " + low(s)), The = (s) => cap(the(s));
  const num = (x) => Math.round(x).toLocaleString("en-US");
  const mA = (i) => (i === Infinity ? "far too much" : i >= 0.1 ? `${Math.round(i * 1000)} mA` : `${(i * 1000).toFixed(1).replace(/\.0$/, "")} mA`);
  const W = (x) => `${x >= 10 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, "")} W`;
  const H = (x) => (x === Infinity ? "forever" : `${x >= 10 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, "")} hours`);
  const clock = (h) => { const m = Math.round(h * 60) % (24 * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
  const DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  const dirWord = (az) => DIRS[Math.round((((az % 360) + 360) % 360) / 45) % 8];
  const STATE_WORD = { bright: { cadet: "bright", recruit: "bright", operative: "at full brightness" }, dim: "dim", veryDim: "very dim", tooDim: { cadet: "too dim to see", recruit: "too dim to see", operative: "too dim to see" }, off: "off", broken: "broken", burnt: "burnt out" };

  // the explain card: a headline, findings, and one change to try (the one that helps most)
  function report(m, ch, tier = "recruit") {
    const r = run(m, ch), items = [];
    let headline, tip;
    const say = (tone, title, text, terms = []) => items.push({ tone, title: T(title, tier), text: T(text, tier), terms });
    if (r.setting === "loop") {
      if (r.short) {
        headline = { tone: "bad", text: T({ cadet: "Stop! That's a short circuit.", recruit: "Short circuit!", operative: "Short circuit." }, tier) };
        say("bad", { cadet: "Nothing in the way", recruit: "No lamp in the loop", operative: "Zero resistance" }, { cadet: "The wire goes from the battery straight back to the battery. It gets hot, and that's dangerous.", recruit: "The wire runs from one end of the battery straight to the other, with nothing to slow the current. The wire gets hot and the battery gets damaged.", operative: "With no resistance in the loop, current = volts ÷ resistance has no limit: the wire overheats and the battery is damaged." }, ["circuit"]);
      } else {
        const open = r.slots.map((s, i) => [s, i]).filter(([s]) => s === "gap" || s === "switchOff");
        for (const [s, i] of open) say("bad", { cadet: `Slot ${i + 1}: a gap`, recruit: `Slot ${i + 1}: ${s === "gap" ? "a gap" : "the switch is open"}`, operative: `Slot ${i + 1}: ${s === "gap" ? "a gap" : "an open switch"}` }, { cadet: "The loop has a gap, so nothing can flow around it.", recruit: "The loop isn't closed, so no current can flow around it.", operative: "An open loop: no path, so no current." }, ["circuit"]);
        if (!r.lamps) say("bad", "No lamp", { cadet: "There's no lamp to light.", recruit: "There's no lamp in the loop.", operative: "There's no lamp in the loop." });
        else if (r.lamps > 1 && !open.length) say("info", { cadet: "Two lamps", recruit: `${r.lamps} lamps in a row`, operative: `${r.lamps} lamps in series` }, { cadet: "They share the battery's push, so each one is dim.", recruit: "They share the battery's push, so each gets less and glows dimmer.", operative: `Each lamp gets ${WORKSHOP_VOLTS / r.lamps} V of the 12 V, so a fraction of its rated power.` }, ["series"]);
        else if (r.bright) say("good", { cadet: "A closed loop", recruit: "A closed loop", operative: "A closed loop" }, { cadet: "The push goes from the battery, through the lamp, and back. The lamp lights!", recruit: "Current flows from the battery, through the lamp, and back to the battery. The lamp lights.", operative: "A complete path: 12 V across a 48 Ω lamp drives 0.25 A, its rated 3 W." }, ["circuit"]);
        headline = { tone: r.bright ? "good" : "bad", text: r.bright ? T({ cadet: "It lights up!", recruit: "The lamp lights!", operative: "The lamp is on." }, tier) : r.lit ? T({ cadet: "It's dim.", recruit: "It lights, but only dimly.", operative: "It glows, dimly." }, tier) : T({ cadet: "It stays dark.", recruit: "The lamp stays dark.", operative: "No current: the lamp is off." }, tier) };
      }
    } else if (r.setting === "string3" || r.setting === "string10") {
      if (r.wiring) {
        say("good", { cadet: "Each bulb has its own path", recruit: "Parallel: a branch for each bulb", operative: "Parallel branches" }, { cadet: "Every bulb gets the battery's whole push.", recruit: "Every bulb gets the battery's full 12 V push, so each is bright.", operative: `Each branch has the full 12 V; the battery gives the sum, ${r.good} × 0.083 A.` }, ["parallel"]);
        if (r.crack) say("info", { cadet: "The cracked bulb", recruit: `Bulb ${r.crack} is cracked`, operative: `Bulb ${r.crack}: open` }, { cadet: "Only the cracked bulb is dark. The rest stay on.", recruit: "Its branch is broken, so only that bulb is dark. The other branches don't need it.", operative: "An open branch stops only its own current." }, ["parallel"]);
      } else if (r.crack) say("bad", { cadet: "One path for all", recruit: "Series: one path for every bulb", operative: "Series: one path" }, { cadet: "The cracked bulb breaks the only path, so every bulb goes dark.", recruit: `Bulb ${r.crack} is cracked, and it's on the only path, so the current stops and every bulb goes dark.`, operative: "One open part opens the whole series loop: no current anywhere." }, ["series"]);
      else say("bad", { cadet: "They share the push", recruit: "Series: the bulbs share the push", operative: "Series: the voltage is shared" }, { cadet: "Each bulb gets only a little of the push, so they're very dim.", recruit: `Each bulb gets only 1/${r.n} of the battery's 12 V push, so they're ${T(STATE_WORD[r.state] || "dim", tier)}.`, operative: `Each 12 V bulb gets ${(12 / r.n).toFixed(1)} V: 1/${r.n * r.n} of its rated power.` }, ["series"]);
      headline = { tone: r.robust ? "good" : "bad", text: T(r.robust ? { cadet: "Every good bulb shines!", recruit: "Every good bulb is bright, whichever one cracks.", operative: "Robust: any one bulb can fail." } : r.lit ? { cadet: "Some light, but not right yet.", recruit: "Some light, but one bulb could still darken the rest.", operative: "Not robust: one failure darkens the string." } : { cadet: "The string stays dark.", recruit: "The string stays dark.", operative: "No usable light." }, tier) };
    } else if (r.setting === "eye") {
      const formula = `(6 V − 3 V) ÷ ${r.r} Ω = ${mA(r.i)}`;
      const it = T(m.spare ? { cadet: "the light", recruit: "the LED", operative: "the LED" } : { cadet: "the eye", recruit: "the eye", operative: "the LED" }, tier); // a bench's spare LED, or Volt's own eye
      if (r.state === "burnt") say("bad", { cadet: "Too much!", recruit: `${mA(r.i)}: too much current`, operative: formula }, { cadet: `The little resistor lets too much through, and ${it} pops.`, recruit: `${cap(it)} can take 20 mA at most. ${mA(r.i)} is far over, so it burns out.`, operative: "Over the LED's 20 mA maximum: it burns out, and the loop opens." }, ["resistor", "led"]);
      else if (r.state === "bright") say("good", { cadet: "Just right", recruit: `${mA(r.i)}: safe and bright`, operative: formula }, { cadet: "The resistor lets just enough through.", recruit: `That's under ${it}'s 20 mA limit and enough to shine.`, operative: "Under 20 mA and over 5 mA: safe and bright." }, ["resistor", "led"]);
      else say("bad", { cadet: "Too little", recruit: `${mA(r.i)}: safe, but ${T(STATE_WORD[r.state], tier)}`, operative: formula }, { cadet: `The big resistor slows it too much, so ${it} is dim.`, recruit: `A bigger resistor slows the current more. This one slows it so much ${it} can barely glow.`, operative: "Safe, but under 5 mA: dim." }, ["resistor", "led"]);
      headline = { tone: r.state === "bright" ? "good" : "bad", text: T({ burnt: { cadet: `Pop! ${cap(it)} burnt out.`, recruit: `${cap(it)} burnt out.`, operative: "The LED burnt out." }, bright: m.spare ? { cadet: "It glows just right!", recruit: "The LED is safe and bright.", operative: "Safe and bright." } : { cadet: "Volt's eye glows!", recruit: "Volt's eye is safe and bright.", operative: "Safe and bright." }, dim: { cadet: "It's too dim.", recruit: "Safe, but dim.", operative: "Safe, but dim." }, tooDim: { cadet: "It's too dim to see.", recruit: "Safe, but too dim to see.", operative: "Too dim to see." } }[r.state], tier) };
    } else if (r.setting === "sun") {
      const f = Math.round(Math.max(0, r.facing) * 100), deg = Math.round(Math.acos(Math.max(-1, Math.min(1, facing(r.panel, r.hour)))) / rad), el = Math.round(r.sun.el), where = dirWord(r.sun.az), flat = r.panel.tilt === 0;
      say("info", { cadet: "The sun", recruit: "Where the sun is", operative: "The sun's position" }, { cadet: `At ${clock(r.hour)} the sun is ${el < 20 ? "low" : "high"}, over on the ${where} side.`, recruit: `At ${clock(r.hour)} the sun is in the ${where}, ${el}° above the horizon.`, operative: `${clock(r.hour)}: elevation ${el}°, azimuth ${Math.round(r.sun.az)}°.` });
      const lying = { cadet: "Lying flat, it faces straight up. ", recruit: "Lying flat, it faces straight up. ", operative: "Flat: its face points straight up. " };
      const aimTitle = { cadet: "Which way it points", recruit: "How squarely the sun hits it", operative: "Angle of incidence" };
      if (r.facing <= 0) say("bad", aimTitle, { cadet: "The sun is behind it, so no sunlight lands on its front.", recruit: "The sun is behind the solar panel. No direct sunlight reaches its face.", operative: `θ = ${deg}°: cos θ ≤ 0, so the sun is behind the panel.` }, ["solar-panel"]);
      else say(f >= 90 ? "good" : f >= 50 ? "info" : "bad", aimTitle, {
        cadet: f >= 90 ? "It points almost right at the sun. Great!" : (flat ? lying.cadet : "") + (f >= 50 ? "It points partly toward the sun." : "The sun hits it at a slant, so it catches only a little."),
        recruit: f >= 90 ? `It points almost right at the sun (${deg}° off), so it catches ${f}% of the light it could.` : `${flat ? lying.recruit : ""}It points ${deg}° away from the sun, so the light hits at a slant: ${f}% of what it could catch.`,
        operative: `${flat ? lying.operative : ""}θ = ${deg}° between its face and the sun: cos θ = ${r.facing.toFixed(2)}, so ${f}% of the light.`,
      }, ["solar-panel"]);
      if (r.sun.up && r.sun.el < LOW_SUN) say("info", { cadet: "The sun is low", recruit: "Low sun", operative: "Low sun" }, { cadet: "Early light is weaker.", recruit: `The sun is only ${el}° up, and its light crosses more air, so it's weaker.`, operative: `At ${el}° up, the light crosses more air: ${Math.round((r.sun.el / LOW_SUN) * 100)}% strength.` });
      if (r.panel.shade.length) say("bad", "In the shade", { cadet: "A shadow covers it, so it gets hardly any sun.", recruit: "A hard shadow leaves only a tenth of the power.", operative: "Shaded: about 10% (scattered light only)." });
      if (r.sky) say("info", T(SKIES[r.sky].n, tier), { cadet: "Clouds block some light.", recruit: `${SKIES[r.sky].f === 0.5 ? "Half" : "A fifth"} of the light gets through.`, operative: `× ${SKIES[r.sky].f}` });
      headline = { tone: r.watts >= 50 ? "good" : r.watts >= 10 ? "info" : "bad", text: T({ cadet: r.watts >= 50 ? "Lots of power!" : r.watts >= 10 ? "Some power." : "Almost no power.", recruit: `${W(r.watts)} from the 100 W panel.`, operative: `${W(r.watts)} of 100 W.` }, tier) };
    } else if (r.setting === "roof") {
      const end = sun(r.by);
      say("info", { cadet: "The morning sun", recruit: "The morning sun", operative: `The sun, ${clock(r.from)} to ${clock(r.by)}` }, { cadet: "The sun comes up in the east and stays low all morning. Solar panels that face it get the most.", recruit: `It rises in the east at ${clock(r.from)} and is only ${Math.round(end.el)}° up by ${clock(r.by)}, still in the ${dirWord(end.az)}. Solar panels that face it catch the most.`, operative: `Azimuth 90° to ${Math.round(end.az)}°, elevation 0° to ${Math.round(end.el)}°: low and in the east all morning, so solar panels aimed east and steep catch it most squarely.` }, ["solar-panel"]);
      r.panels.forEach((p, k) => {
        const wh = r.each[k], shaded = p.shade.length > 0, flat = p.tilt === 0, tone = wh >= m.goal.wh / 2 ? "good" : wh >= m.goal.wh / 6 ? "info" : "bad";
        say(tone, { cadet: `Panel ${k + 1}`, recruit: `Panel ${k + 1}: ${Math.round(wh)} Wh`, operative: `Panel ${k + 1}: ${Math.round(wh)} Wh` }, {
          cadet: shaded ? "It sat in the mast's shadow, so it got hardly any sun." : flat ? "Lying flat, it caught some of the low sun." : p.face === 90 ? "It faced the sunrise. Great!" : p.face === 270 ? "It faced away from the morning sun." : "It faced south, so the morning sun hit it from the side.",
          recruit: `${shaded ? "In the mast's shadow until 9:00: about a tenth of the light. " : ""}${flat ? "Lying flat, it faces straight up, so the low morning sun hits it at a slant." : `Tilted ${p.tilt}°, facing ${dirWord(p.face)}: ${p.face === 90 ? "it faces the rising sun." : p.face === 270 ? "the morning sun is behind it." : "the morning sun hits it from the side."}`}`,
          operative: `Tilt ${p.tilt}°, azimuth ${p.face}°${shaded ? ", shaded 6:00–9:00 (× 0.1)" : ""}.`,
        });
      });
      const met = r.wh >= m.goal.wh;
      headline = { tone: met ? "good" : "bad", text: T({ cadet: met ? "Enough charge!" : "Not enough charge yet.", recruit: `${Math.round(r.wh)} Wh by ${clock(r.by)}${met ? ": enough." : `: ${Math.round(m.goal.wh)} Wh needed.`}`, operative: `${Math.round(r.wh)} Wh of ${Math.round(m.goal.wh)} Wh by ${clock(r.by)}.` }, tier) };
    } else if (r.setting === "battery") {
      const need = (m.goal && m.goal.hours) || 12, met = r.hours >= need, it = the(T(r.device.n, tier));
      say("info", T(r.battery.n, tier), { cadet: "A bigger battery holds more, and it's heavier.", recruit: `It holds ${num(r.wh)} Wh, and it weighs ${r.battery.kg} kg.`, operative: `${r.battery.v} V × ${r.battery.ah} Ah = ${num(r.wh)} Wh; ${r.battery.kg} kg.` }, ["battery"]);
      say("info", T(r.device.n, tier), { cadet: r.watts >= 60 ? "It's hungry: it uses a lot of power." : r.watts >= 10 ? "It uses some power." : "It uses only a little power.", recruit: `It uses ${r.watts} W: ${r.watts} watt-hours every hour.`, operative: `${r.watts} W = ${(r.watts / 12).toFixed(2)} A at 12 V.` }, ["watt"]);
      say(met ? "good" : "bad", { cadet: met ? "All night" : "Not all night", recruit: "How long it lasts", operative: "Runtime" }, {
        cadet: met ? `The battery can run ${it} all night and longer.` : r.hours < 2 ? `${cap(it)} empties the battery fast.` : `The battery runs ${it} for a few hours, then it's empty.`,
        recruit: `Hours = watt-hours ÷ watts: ${num(r.wh)} ÷ ${r.watts} = ${H(r.hours)}. ${met ? `That's past the ${need}-hour night.` : `The night is ${need} hours.`}`,
        operative: `t = E ÷ P = ${num(r.wh)} Wh ÷ ${r.watts} W = ${H(r.hours).replace(" hours", " h")}${met ? ` ≥ ${need} h.` : ` < ${need} h.`}`,
      }, ["watt-hour"]);
      headline = { tone: met ? "good" : "bad", text: T({ cadet: met ? "It lasts all night!" : r.hours < 2 ? "It runs out fast!" : "It runs out before morning.", recruit: `${num(r.wh)} Wh ÷ ${r.watts} W = ${H(r.hours)}.`, operative: `${num(r.wh)} Wh ÷ ${r.watts} W = ${H(r.hours)}.` }, tier) };
    } else if (r.setting === "night") {
      const on = DEVICES.filter((d) => r.counts[d.id]), most = r.wh / NIGHT.hours, left = r.day.end;
      const list = on.map((d) => `${T(d.n, tier)}${r.counts[d.id] > 1 ? ` × ${r.counts[d.id]}` : ""}`).join(", ") || "Nothing";
      say(r.lasts ? "good" : "bad", { cadet: "What's on", recruit: `${r.watts} W all night`, operative: `${r.watts} W × 12 h = ${num(r.watts * 12)} Wh` }, { cadet: on.length ? on.map((d) => (r.counts[d.id] > 1 ? `${r.counts[d.id]} lamps` : T(d.n, tier))).join(", ") + "." : "Nothing is on.", recruit: `${list}. The battery holds ${num(r.wh)} Wh: ${r.lasts ? `enough for 12 hours, with ${num(left)} Wh left at sunrise.` : `it's empty at ${clock(r.day.emptyAt)}.`}`, operative: `The bank holds ${num(r.wh)} Wh; at ${r.watts} W it lasts ${H(runtime(r.wh, r.watts))}${r.lasts ? `, past sunrise (${num(left)} Wh left).` : `, so it's empty at ${clock(r.day.emptyAt)}.`}` }, ["watt-hour"]);
      say("info", { cadet: "Tonight's budget", recruit: "Tonight's budget", operative: "The power budget" }, { cadet: "The battery can't run everything all night. Pick what matters most.", recruit: `${num(r.wh)} Wh ÷ 12 hours = ${num(most)} W: the most that can stay on all night.`, operative: `P max = ${num(r.wh)} Wh ÷ 12 h = ${num(most)} W.` }, ["watt"]);
      const big = on.slice().sort((a, b) => b.w * r.counts[b.id] - a.w * r.counts[a.id])[0];
      if (!r.lasts && big && big.w > most) {
        const rest = r.watts - big.w;
        say("bad", { cadet: The(big.n.cadet), recruit: `${The(big.n.recruit)}: ${big.w} W`, operative: `${The(big.n.operative)}: ${big.w} W` }, {
          cadet: big.w > rest ? "It uses more power than everything else together." : "It uses lots of power.",
          recruit: `By itself it needs ${num(big.w * 12)} Wh for the night${big.w * 12 > r.wh ? `, more than the whole battery holds` : ""}${big.w > rest && rest > 0 ? `. Everything else together uses ${rest} W` : ""}.`,
          operative: `${big.w} W × 12 h = ${num(big.w * 12)} Wh${big.w * 12 > r.wh ? ` > ${num(r.wh)} Wh` : ""}: over the ${num(most)} W budget on its own.`,
        }, ["watt"]);
      }
      if (!r.essentials) say("bad", { cadet: "Volt needs its charger", recruit: "The essentials", operative: "The essentials" }, { cadet: r.counts.charger ? "Keep a lamp on too." : "Keep Volt's charger and a lamp on.", recruit: `Volt's charger and at least one lamp have to stay on all night.${!r.counts.charger ? " Volt's charger is off." : " No lamp is on."}`, operative: `Required loads: Volt's charger and one lamp (${r.counts.charger ? "no lamp" : "the charger is off"}).` }, []);
      headline = { tone: r.lasts && r.essentials ? "good" : "bad", text: T(r.lasts ? (r.essentials ? { cadet: "The lights stay on all night!", recruit: "It lasts until sunrise.", operative: "It lasts the night." } : r.counts.charger ? { cadet: "It lasts, but it's dark in here.", recruit: "It lasts, but no lamp is on.", operative: "It lasts, without a lamp." } : { cadet: "It lasts, but Volt's charger is off.", recruit: "It lasts, but Volt isn't charging.", operative: "It lasts, without the charger." }) : { cadet: "The battery runs out in the night.", recruit: `Dark at ${clock(r.day.emptyAt)}: the battery ran out.`, operative: `Empty at ${clock(r.day.emptyAt)}.` }, tier) };
    } else if (r.setting === "day") {
      const d = r.day, more = r.inWh >= r.out, sky = SKIES[r.sky], flat = r.panel.tilt === 0, they = r.n === 1 ? "The panel" : r.n === 2 ? "The two panels" : `The ${r.n} panels`;
      const aim = flat ? "lying flat" : `tilted ${r.panel.tilt}°, facing ${dirWord(r.panel.face)}`;
      say(more ? "good" : "bad", { cadet: "Sunshine in", recruit: `In: ${num(r.inWh)} Wh of sun`, operative: `E in = ${num(r.inWh)} Wh` }, {
        cadet: more ? "The panels caught more than the Workshop uses in a whole day." : "The panels didn't catch enough for a whole day.",
        recruit: `${they} made ${num(r.inWh)} Wh today, ${aim}${r.sky ? ` under ${low(T(sky.n, "recruit"))}` : ""}. The Workshop uses ${r.watts} W × 24 hours = ${num(r.out)} Wh, so that's ${more ? `${num(r.inWh - r.out)} Wh more than it needs` : `${num(r.out - r.inWh)} Wh short`}.`,
        operative: `${r.n} × 100 W, tilt ${r.panel.tilt}°, azimuth ${r.panel.face}°${r.sky ? `, sky × ${sky.f}` : ""}: ${num(r.inWh)} Wh in, against E out = ${r.watts} W × 24 h = ${num(r.out)} Wh${more ? "." : `: ${num(r.out - r.inWh)} Wh short.`}`,
      }, ["solar-panel", "watt-hour"]);
      const at = d.emptyAt, when = r.lasts ? null : at >= DAY.from && at < 12 ? "morning" : at >= 12 && at < SUN.set ? "afternoon" : "night", nightShort = when === "night";
      if (r.wasted >= 20) say(nightShort ? "bad" : "info", { cadet: "Full!", recruit: `Full at ${clock(r.fullAt)}: ${num(r.wasted)} Wh wasted`, operative: `Full at ${clock(r.fullAt)}: ${num(r.wasted)} Wh lost` }, {
        cadet: "The battery filled up, and the extra sunshine had nowhere to go.",
        recruit: `${The(T(r.battery.n, "recruit"))} holds ${num(r.wh)} Wh. Once it was full, the panels' extra power had nowhere to go${nightShort ? ": energy the night needed." : "."}`,
        operative: `At ${num(r.wh)} Wh capacity, surplus power after ${clock(r.fullAt)} can't be stored${nightShort ? ", so the night runs short." : "."}`,
      }, ["battery"]);
      else if (more && r.wh > 600) say("good", { cadet: "Room for it all", recruit: "Room for every watt-hour", operative: "No curtailment" }, { cadet: "The big batteries never filled up, so they saved all the sunshine.", recruit: `${The(T(r.battery.n, "recruit"))} never filled up, so none of the sun was wasted.`, operative: `${num(r.wh)} Wh never saturates: every watt-hour in is stored.` }, ["battery"]);
      if (r.sky) say("info", T(sky.n, tier), { cadet: "Clouds block a lot of the sunshine.", recruit: `Only ${sky.f === 0.5 ? "half" : "a fifth"} of the light got through, so the panels made ${sky.f === 0.5 ? "half" : "a fifth"} as much.`, operative: `× ${sky.f} on every hour of sun.` });
      if (!r.lasts) {
        const night = r.dark.length === 1 && r.end > 0; // dark only in the morning: the rest of the day and the night were fine
        const back = r.relit != null ? { cadet: ` The lights came back on when the sun got higher${night ? ", and stayed on all night" : ""}.`, recruit: ` The lights came back at ${clock(r.relit)}${night ? ` and stayed on all night (${num(r.end)} Wh left at sunrise)` : ""}.`, operative: ` Back on at ${clock(r.relit)}${night ? `; the night is covered (${num(r.end)} Wh at 6:00)` : ""}.` } : { cadet: "", recruit: "", operative: "" };
        say("bad", { cadet: when === "night" ? "A dark night" : "Dark in the day", recruit: `Dark at ${clock(at)}`, operative: `Empty at ${clock(at)}` }, when === "morning" ? {
          cadet: "The battery ran out in the morning, before the panels caught enough sun." + back.cadet,
          recruit: `The day started with only ${DAY.start} Wh in the battery. It ran out before the panels made ${r.watts} W.${back.recruit}`,
          operative: `${DAY.start} Wh covers ${H(DAY.start / r.watts).replace(" hours", " h")} at ${r.watts} W; the panels hadn't reached ${r.watts} W by then.${back.operative}`,
        } : when === "afternoon" ? {
          cadet: "The panels couldn't keep up, and the battery ran out before sunset.",
          recruit: `The panels made less than ${r.watts} W, and the battery had nothing left before the sun even set.`,
          operative: `P in < ${r.watts} W with nothing stored: empty before sunset.`,
        } : {
          cadet: "There wasn't enough saved up for the whole night.",
          recruit: `The night needs ${r.watts} W × 12 hours = ${num(r.night)} Wh, saved up before sunset. At 18:00 the battery had ${num(r.sunset)} Wh.`,
          operative: `The night needs ${r.watts} W × 12 h = ${num(r.night)} Wh; at 18:00 the battery held ${num(r.sunset)} Wh.`,
        }, ["battery", "watt-hour"]);
      } else say("good", { cadet: "Morning again!", recruit: `Sunrise: ${num(r.end)} Wh left`, operative: `${num(r.end)} Wh at 6:00` }, {
        cadet: "The battery saved enough sunshine for the whole night.",
        recruit: `At sunset the battery had ${num(r.sunset)} Wh, enough for the ${num(r.night)} Wh the night needs. Tomorrow starts with ${num(r.end)} Wh${Math.round(r.end) < DAY.start ? `, a little less than today's ${DAY.start}` : Math.round(r.end) > DAY.start ? `, more than today's ${DAY.start}` : ""}.`,
        operative: `${num(r.sunset)} Wh at 18:00 ≥ ${num(r.night)} Wh for the night; tomorrow starts at ${num(r.end)} Wh (today: ${DAY.start}).`,
      }, ["battery"]);
      headline = { tone: r.lasts ? "good" : "bad", text: T(r.lasts ? { cadet: "The lights stayed on all day and all night!", recruit: `Lit until sunrise, with ${num(r.end)} Wh left.`, operative: `It lasts 24 h: ${num(r.end)} Wh at sunrise.` } : { cadet: d.emptyAt >= DAY.from && d.emptyAt < SUN.set ? "The lights went out in the day." : "The lights went out in the night.", recruit: `Dark at ${clock(d.emptyAt)}: the battery ran out.`, operative: `Empty at ${clock(d.emptyAt)}.` }, tier) };
    }
    const change = bestChange(m, ch);
    if (change) {
      const [k, v] = Object.entries(change)[0];
      const words = {
        wiring: { cadet: "Give each bulb its own path.", recruit: "Wire the bulbs in parallel, a branch for each, then test again.", operative: "Rewire as parallel branches and test again." },
        crack: v ? { cadet: `Crack bulb ${v} instead.`, recruit: `Try it with bulb ${v} cracked instead.`, operative: `Fail bulb ${v} instead.` } : { cadet: "Swap in a good bulb.", recruit: "Swap the cracked bulb for a good one.", operative: "Replace the failed bulb." },
        r: { cadet: v < ch.r ? "Try a smaller resistor." : "Try a bigger resistor.", recruit: `Try the ${v} Ω resistor${v < ch.r ? ": smaller lets more current through" : ": bigger slows the current more"}.`, operative: `Try ${v} Ω: (6 − 3) ÷ ${v} = ${mA(3 / v)}.` },
        heater: { cadet: "Turn off the heater.", recruit: "Turn off the heater: it uses 100 W by itself.", operative: "Drop the 100 W heater." },
        computer: { cadet: "Turn off Glitch's computer.", recruit: "Turn off Glitch's computer: it uses 60 W.", operative: "Drop the 60 W computer." },
        charger: { cadet: "Turn on Volt's charger.", recruit: "Turn on Volt's charger.", operative: "Add Volt's charger." },
        lamp: !ch.lamp ? { cadet: "Turn on a lamp.", recruit: `Turn on ${v === 1 ? "one lamp" : v + " lamps"}.`, operative: `Add ${v === 1 ? "one lamp" : v + " lamps"}.` } : { cadet: v < ch.lamp ? "Turn off some lamps." : "Turn on more lamps.", recruit: `Use ${v} lamp${v === 1 ? "" : "s"} instead of ${ch.lamp}.`, operative: `${v} lamp${v === 1 ? "" : "s"}, not ${ch.lamp}.` },
        string: { cadet: v ? "Turn on the string lights." : "Turn off the string lights.", recruit: v ? "Turn on the string lights (10 W)." : "Turn off the string lights: 10 W.", operative: v ? "Add the 10 W string." : "Drop the 10 W string." },
        radio: { cadet: v ? "Turn on the radio." : "Turn off the radio.", recruit: v ? "Turn on the radio (2 W)." : "Turn off the radio: 2 W.", operative: v ? "Add the 2 W radio." : "Drop the 2 W radio." },
        load: DEVICES[v] && { cadet: `Try ${the(DEVICES[v].n.cadet)} instead.`, recruit: `Try ${the(DEVICES[v].n.recruit)} instead: ${DEVICES[v].w} W.`, operative: `${The(DEVICES[v].n.operative)} instead: ${DEVICES[v].w} W.` },
      }[k];
      tip = { text: T(words || { cadet: "Change one thing, then test again.", recruit: "Change one thing, then test again.", operative: "Change one variable and test again." }, tier), change };
      if (!words && r.setting === "loop") tip.text = T({ cadet: `Put a ${SLOT[v] === "lamp" ? "lamp" : "wire"} in slot ${+k.slice(1) + 1}.`, recruit: `In slot ${+k.slice(1) + 1}, put ${SLOT[v] === "lamp" ? "a lamp" : SLOT[v] === "switchOn" ? "a closed switch" : "a wire"}.`, operative: `Slot ${+k.slice(1) + 1}: ${SLOT[v]}.` }, tier);
      const turn = (v) => (v === 90 ? { cadet: "toward the sunrise", recruit: "face east", operative: "azimuth 90°" } : { cadet: `to face ${dirWord(v)}`, recruit: `face ${dirWord(v)}`, operative: `azimuth ${v}°` });
      const tiltTo = (v, was, it) => ({ cadet: v === 0 ? `Lay ${it} flat.` : v > was ? `Tilt ${it} up more.` : `Tilt ${it} down a bit.`, recruit: v === 0 ? `Lay ${it} flat.` : v === 90 ? `Stand ${it} upright (90°).` : `Tilt ${it} to ${v}°.`, operative: it === "it" ? `Tilt ${v}°.` : `${cap(it)}: tilt ${v}°.` });
      if (!words && r.setting === "roof") {
        const it = `panel ${k[1]}`;
        tip.text = T(k[0] === "s" ? { cadet: `Move ${it} out of the mast's shadow.`, recruit: `Move ${it} away from the mast, out of its shadow.`, operative: `${cap(it)}: the open spot.` } : k[0] === "t" ? tiltTo(v, ch[k], it) : { cadet: `Turn ${it} ${T(turn(v), "cadet")}.`, recruit: `Turn ${it} to ${T(turn(v), "recruit")}.`, operative: `${cap(it)}: ${T(turn(v), "operative")}.` }, tier);
      }
      if (!words && r.setting === "sun") tip.text = T(k === "shade" ? { cadet: "Move it out of the shadow.", recruit: "Move the panel out of the shadow.", operative: "Unshade it." } : k === "sky" ? { cadet: "Test it on a sunny day.", recruit: "Test it under a clear sky.", operative: "Clear sky (× 1)." } : k === "tilt" ? tiltTo(v, ch.tilt, "it") : { cadet: `Turn it ${T(turn(v), "cadet")}.`, recruit: `Turn it to ${T(turn(v), "recruit")}.`, operative: `Turn it to ${T(turn(v), "operative")}.` }, tier);
      if (!words && r.setting === "day") tip.text = T(k === "battery" ? (wh(BATTERIES[v]) > r.wh ? { cadet: "Try the bigger batteries.", recruit: `Try ${low(T(BATTERIES[v].n, "recruit"))}: ${num(wh(BATTERIES[v]))} Wh, room to save more of the sun.`, operative: `${num(wh(BATTERIES[v]))} Wh of storage instead of ${num(r.wh)}.` } : { cadet: "Try the smaller battery.", recruit: `Try ${low(T(BATTERIES[v].n, "recruit"))}.`, operative: `${num(wh(BATTERIES[v]))} Wh instead.` }) : k === "sky" ? { cadet: "Try it on a sunny day.", recruit: "Try a clear day: clouds cut what the panels make.", operative: "Clear sky (× 1)." } : k === "tilt" ? tiltTo(v, ch.tilt, "the panels") : k === "face" ? { cadet: `Turn the panels ${T(turn(v), "cadet")}.`, recruit: `Turn the panels to ${T(turn(v), "recruit")}.`, operative: `The panels: ${T(turn(v), "operative")}.` } : { cadet: "Change one thing, then test again.", recruit: "Change one thing, then test again.", operative: "Change one variable and test again." }, tier);
      else if (!words && k === "battery") tip.text = T({ cadet: wh(BATTERIES[v]) > r.wh ? "Try a bigger battery." : "Try a smaller battery.", recruit: `Try the ${low(T(BATTERIES[v].n, tier))} (${wh(BATTERIES[v])} Wh, ${BATTERIES[v].kg} kg).`, operative: `${wh(BATTERIES[v])} Wh instead (${BATTERIES[v].kg} kg).` }, tier);
    } else tip = { text: T({ cadet: "You got it! Try another setup to see what changes.", recruit: "That's the best here. Change one thing to see what it does.", operative: "Optimal among these choices. Vary one thing to test the model." }, tier), change: null };
    return { headline, items, tip, result: r };
  }

  const MISSION = {
    setting: (id) => (SETTINGS.includes(id) ? id : null),
    clamp: (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])),
    run,
    predict: {
      lights: { options: (m, tier) => yesNo(tier), answer: (m, ch) => (loopRun(ch).lit > 0 ? "yes" : "no") },
      howManyLit: {
        options: (m, tier) => { const n = nOf(m.setting); return Array.from({ length: n + 1 }, (_, k) => ({ value: k, label: T(k === 0 ? { cadet: "None", recruit: "None", operative: "0" } : k === n ? { cadet: `All ${n}`, recruit: `All ${n}`, operative: String(n) } : String(k), tier) })); },
        answer: (m, ch) => stringRun(ch, m.setting).lit,
      },
      ledResult: {
        options: (m, tier) => [{ value: 0, label: T({ cadet: "It pops", recruit: "It burns out", operative: "Burns out (over 20 mA)" }, tier) }, { value: 1, label: T({ cadet: "It's too dim", recruit: "Safe, but dim", operative: "Safe, but under 5 mA" }, tier) }, { value: 2, label: T({ cadet: "It glows just right", recruit: "Safe and bright", operative: "Safe and bright (5–20 mA)" }, tier) }],
        answer: (m, ch) => ({ burnt: 0, bright: 2 }[eye(ch.r).state] ?? 1),
      },
      outputBand: {
        options: (m, tier) => [{ value: 0, label: T({ cadet: "Almost none", recruit: "Under 10 W", operative: "Under 10 W" }, tier) }, { value: 1, label: T({ cadet: "Some", recruit: "10 to 50 W", operative: "10 to 50 W" }, tier) }, { value: 2, label: T({ cadet: "Lots", recruit: "Over 50 W", operative: "Over 50 W" }, tier) }],
        answer: (m, ch) => band(sunRun(ch).watts, SUN_BANDS),
        close: (m, ch) => nearEdge(sunRun(ch).watts, SUN_BANDS, SUN_TOL),
      },
      lasts: {
        options: (m, tier) => [{ value: 0, label: T({ cadet: "Not long", recruit: "Under 2 hours", operative: "Under 2 h" }, tier) }, { value: 1, label: T({ cadet: "A few hours", recruit: "2 to 12 hours", operative: "2 to 12 h" }, tier) }, { value: 2, label: T({ cadet: "All night", recruit: "12 hours or more", operative: "12 h or more" }, tier) }],
        answer: (m, ch) => band(batteryRun(ch).hours, HOUR_BANDS),
        close: (m, ch) => nearEdge(batteryRun(ch).hours, HOUR_BANDS, HOUR_TOL),
      },
      lastsTillSunrise: { options: (m, tier) => yesNo(tier), answer: (m, ch) => (nightRun(ch).lasts ? "yes" : "no") },
      chargedBy: { options: (m, tier) => yesNo(tier), answer: (m, ch) => (roofRun(m, ch).wh >= m.goal.wh ? "yes" : "no"), close: (m, ch) => Math.abs(roofRun(m, ch).wh - m.goal.wh) < 5 },
      lastsDay: { options: (m, tier) => yesNo(tier), answer: (m, ch) => (solarDay(ch).lasts ? "yes" : "no"), close: (m, ch) => { const r = solarDay(ch); return r.lasts ? r.low < 5 : r.day.darkHours < 0.25; } },
    },
    goal: {
      lit: { met: (m, r) => !r.short && r.bright >= 1 },
      stringRobust: { met: (m, r) => r.robust },
      safeBright: { met: (m, r) => r.state === "bright" },
      powerAtLeast: { met: (m, r) => r.watts >= m.goal.w },
      chargedBy: { met: (m, r) => r.wh >= m.goal.wh },
      batteryLasts: { met: (m, r) => r.hours >= m.goal.hours },
      lastsNight: { met: (m, r) => r.lasts && r.essentials },
      lastsDay: { met: (m, r) => r.lasts },
    },
    explain: report,
  };

  return {
    part, series, parallel, PARTS, RESISTORS, bands, VOLT_BATTERY, WORKSHOP_VOLTS,
    LIMITS: { BRIGHT, DIM, VERY_DIM, BULB_BURNS, LED_BRIGHT, LED_DIM },
    resistance: (n) => R(prepare(n)), solve, find, eyeCircuit, eye,
    BATTERIES, DEVICES, wh, runtime, loadWatts,
    E12, STANDARD, RATINGS, ledResistor, batteryLife,
    SUN, SKIES, MAST, LOW_SUN, SHADE, PANEL_W, STEP, sun, facing, panelPower, energy, day, DAY, solarDay,
    GRIDLOCK, lineCurrent, sensed,
    SETTINGS, SLOT, MISSION, report, score, bestChange, T,
  };
});
