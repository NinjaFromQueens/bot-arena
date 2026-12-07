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

  return {
    part, series, parallel, PARTS, RESISTORS, VOLT_BATTERY, WORKSHOP_VOLTS,
    LIMITS: { BRIGHT, DIM, VERY_DIM, BULB_BURNS, LED_BRIGHT, LED_DIM },
    resistance: (n) => R(prepare(n)), solve, find, eyeCircuit, eye,
  };
});
