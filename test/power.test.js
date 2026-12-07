// Power Lab's model (public/js/power.js): every rule lessons E1–E3, Episode 2 and Gridlock will state, and the plan's
// tables (docs/power-lab-plan.md). Change a number in power.js and this says which claim broke.
const assert = require("assert");
const P = require("../public/js/power.js");
const { part, series, parallel, PARTS, solve, find } = P;
const near = (a, b, tol, what) => assert(Math.abs(a - b) <= tol, `${what}: ${a} isn't ${b} (±${tol})`);
const lamp = (id, broken) => ({ ...PARTS.lamp, id, broken: !!broken });
const sbulb = (id, broken) => ({ ...PARTS.stringBulb, id, broken: !!broken });
const V = P.WORKSHOP_VOLTS;

// ---- E1: a part only works in a closed loop ----
{
  const s = solve({ v: V, net: series(part.wire(), lamp("L"), part.wire()) });
  assert(s.closed && !s.short, "a battery, wires and a lamp make a closed loop");
  assert.strictEqual(find(s, "L").state, "bright", "a 12 V lamp on the 12 V battery is bright");
  near(find(s, "L").p, 3, 1e-9, "the lamp gives its rated 3 W");
  near(s.current, 0.25, 1e-9, "3 W at 12 V is 0.25 A");
  for (const brk of [part.gap(), part.sw(false)]) {
    const o = solve({ v: V, net: series(part.wire(), brk, lamp("L"), part.wire()) });
    assert(!o.closed && find(o, "L").state === "off" && o.current === 0, `a ${brk.k} anywhere in the loop stops the lamp`);
  }
  assert.strictEqual(find(solve({ v: V, net: series(part.sw(true), lamp("L")) }), "L").state, "bright", "a closed switch lets it light");
  assert.strictEqual(find(solve({ v: V, net: series(lamp("L", true)) }), "L").state, "broken", "a cracked bulb doesn't light");
}

// ---- E2: series shares the push, and one break stops everything ----
{
  const two = solve({ v: V, net: series(lamp("a"), lamp("b")) });
  for (const id of ["a", "b"]) { assert.strictEqual(find(two, id).state, "dim", "two lamps in series are dim"); near(find(two, id).share, 0.25, 1e-9, "each gets a quarter of its power"); }
  assert(find(two, "a").i === find(two, "b").i, "in series the same current runs through every part");
  near(find(two, "a").v + find(two, "b").v, V, 1e-9, "in series the battery's push is shared: the volts add up to the battery's");
  const three = solve({ v: V, net: series(sbulb("a"), sbulb("b"), sbulb("c")) });
  assert.strictEqual(find(three, "b").state, "veryDim", "three string bulbs in series are very dim (each a ninth of its power)");
  const ten = solve({ v: V, net: series(...Array.from({ length: 10 }, (_, k) => sbulb("b" + k))) });
  assert.strictEqual(find(ten, "b0").state, "tooDim", "the ten 12 V string bulbs in series are too dim to see");
  const cracked = solve({ v: V, net: series(...Array.from({ length: 10 }, (_, k) => sbulb("b" + k, k === 9))) });
  assert(cracked.parts.every((q) => q.state === "off" || q.state === "broken") && cracked.current === 0, "one cracked bulb in a series string darkens every bulb");
}

// ---- E2: parallel gives each branch the full push, and a break stops only its own branch ----
{
  const one = solve({ v: V, net: sbulb("x") }).current;
  const string = (crack) => solve({ v: V, net: parallel(...Array.from({ length: 10 }, (_, k) => sbulb("b" + k, k === crack))) });
  const whole = string(-1);
  assert(whole.parts.every((q) => q.state === "bright"), "the string wired in parallel: every bulb bright");
  near(whole.current, 10 * one, 1e-9, "in parallel the battery gives the sum of the branch currents");
  near(whole.power, 10, 1e-9, "the parallel string is 10 W");
  for (let c = 0; c < 10; c++) {
    const s = string(c);
    assert(s.parts.every((q) => (q.id === "b" + c ? q.state === "broken" : q.state === "bright")), `a cracked bulb ${c} in parallel darkens only its own branch`);
    near(s.current, 9 * one, 1e-9, "the others keep the full push");
  }
  // Gridlock phase 1's idea: cut one branch's line, and only that branch stops
  const cut = solve({ v: V, net: parallel(series(part.gap("cut"), lamp("chapel")), lamp("charger-lamp")) });
  assert(find(cut, "chapel").state === "off" && find(cut, "charger-lamp").state === "bright", "a cut line stops only its own branch");
}

// ---- E3: Ohm's law and power ----
{
  for (const r of [10, 47, 180, 330, 1000]) {
    const s = solve({ v: 6, net: series(part.res(r, "R")) });
    near(s.current, 6 / r, 1e-12, `current = volts ÷ resistance (${r} Ω)`);
    near(find(s, "R").p, 6 * (6 / r), 1e-12, "power = volts × current");
  }
  near(P.resistance(series(lamp("a"), lamp("b"))), 96, 1e-9, "series resistances add up (48 + 48 Ω)");
  near(P.resistance(parallel(lamp("a"), lamp("b"))), 24, 1e-9, "two equal resistances in parallel make half (24 Ω)");
  assert.strictEqual(P.resistance(series(part.gap())), Infinity, "an open path has no way through");
}

// ---- shorts, bypasses and burning out ----
{
  const s = solve({ v: V, net: parallel(lamp("L"), part.wire("short")) });
  assert(s.short && s.current === Infinity && s.parts.every((q) => q.state === "short"), "a wire straight across the battery is a short circuit");
  assert(solve({ v: V, net: series(part.wire(), part.sw(true)) }).short, "a loop of only wire and a switch is a short circuit");
  const by = solve({ v: V, net: series(parallel(lamp("a"), part.wire("w")), lamp("b")) });
  assert(!by.short && find(by, "a").state === "off" && find(by, "b").state === "bright", "a wire across one lamp skips it, and the other lamp gets the whole push (not a short: the other lamp limits the current)");
  const six = solve({ v: V, net: series({ k: "bulb", rv: 6, rw: 3, id: "six" }) });
  assert(find(six, "six").state === "burnt" && six.current === 0 && find(six, "six").before.p > 3 * P.LIMITS.BULB_BURNS, "a 6 V bulb on 12 V burns out, and the loop goes dark");
  assert.deepStrictEqual(six.burnt, ["six"], "the result names what burnt out");
  const pair = solve({ v: V, net: series({ k: "bulb", rv: 2, rw: 0.2, id: "tiny" }, lamp("L")) }); // 20 Ω and 48 Ω: 0.18 A, the tiny bulb at three times its rating
  assert(find(pair, "tiny").state === "burnt" && find(pair, "L").state === "off" && pair.current === 0, "a bulb that burns out stops the rest of its loop");
  assert(find(pair, "tiny").before.p > 0.2 * P.LIMITS.BULB_BURNS, "the result keeps the moment before it burnt out");
}

// ---- E3: Volt's eye, a blue LED (3 V, 20 mA) on Volt's 6 V battery: the plan's table ----
{
  const want = { 10: ["burnt", 0.3], 47: ["burnt", 0.0638], 180: ["bright", 0.0167], 330: ["bright", 0.0091], 1000: ["dim", 0.003], 10000: ["tooDim", 0.0003] };
  for (const r of P.RESISTORS) {
    const e = P.eye(r);
    assert.strictEqual(e.state, want[r][0], `Volt's eye with ${r} Ω is ${want[r][0]}`);
    near(e.i, want[r][1], want[r][1] * 0.01 + 1e-6, `Volt's eye current with ${r} Ω`);
    near(e.i, (6 - 3) / r, 1e-12, "LED current = (battery − LED volts) ÷ resistance");
  }
  const right = P.RESISTORS.filter((r) => P.eye(r).state === "bright");
  assert.deepStrictEqual(right, [180, 330], "two resistors keep Volt's eye safe and bright");
  assert.strictEqual(P.RESISTORS.filter((r) => P.eye(r).state === "burnt").length, 2, "two burn it out");
  const bare = solve({ v: 6, net: series({ ...PARTS.voltEye, id: "eye" }) });
  assert(find(bare, "eye").state === "burnt" && bare.current === 0, "an LED with no resistor burns out");
  const popped = solve(P.eyeCircuit(47));
  assert(find(popped, "resistor").i === 0 && popped.burnt.includes("eye"), "once the eye burns out, no current flows");
  assert.strictEqual(find(solve({ v: 3, net: series(part.res(10), { ...PARTS.voltEye, id: "eye" }) }), "eye").state, "off", "3 V can't push past the LED's own 3 V: it stays off");
  assert.throws(() => solve({ v: 6, net: parallel(series(part.res(330), { ...PARTS.voltEye }), part.res(330)) }), /single loop/, "an LED in a parallel branch isn't modeled, and says so");
  for (const r of P.RESISTORS) assert.deepStrictEqual(P.eye(r), P.eye(r), "the same circuit always gives the same answer");
}

console.log(`Power tests passed (circuits; Volt's eye: ${P.RESISTORS.map((r) => `${r} Ω ${P.eye(r).state}`).join(", ")})`);
