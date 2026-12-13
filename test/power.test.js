// Power Lab's model (public/js/power.js): every rule lessons E1–E6 and M12, Episode 2 and Gridlock state, and the plan's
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
  // lesson E3's read card: 300 Ω leaves 10 mA, safe and bright; its quizzes: 330 Ω about 9 mA, 180 Ω about 17, 1,000 Ω 3
  near(P.eye(300).i, 0.01, 1e-9, "3 V ÷ 300 Ω = 10 mA"); assert.strictEqual(P.eye(300).state, "bright", "10 mA is safe and bright");
  near(P.eye(330).i, 0.00909, 1e-5, "about 9 mA through 330 Ω"); near(P.eye(180).i, 0.0167, 1e-4, "about 17 mA through 180 Ω");
  assert.strictEqual(P.eye(0).state, "burnt", "no resistor at all burns the eye out");
  // lesson E3's simulator: current = volts ÷ ohms on its grid; twice the volts, twice the current; twice the ohms, half
  for (const v of [3, 6, 12]) for (const r of [300, 600, 1200]) {
    const i = solve({ v, net: series(part.res(r, "r")) }).current;
    near(i, v / r, 1e-12, `${v} V ÷ ${r} Ω`);
    if (v < 12) near(solve({ v: v * 2, net: series(part.res(r, "r")) }).current, 2 * i, 1e-12, "twice the volts, twice the current");
    if (r < 1200) near(solve({ v, net: series(part.res(r * 2, "r")) }).current, i / 2, 1e-12, "twice the ohms, half the current");
  }
  // the color code drawn on the resistors
  const code = { 10: [1, 0, 0], 47: [4, 7, 0], 180: [1, 8, 1], 330: [3, 3, 1], 1000: [1, 0, 2], 10000: [1, 0, 3], 300: [3, 0, 1], 600: [6, 0, 1], 1200: [1, 2, 2] };
  for (const r in code) assert.deepStrictEqual(P.bands(+r), code[r], `${r} Ω's color bands`);
}

// ---- E4: batteries, devices and runtime ----
{
  assert.deepStrictEqual(P.BATTERIES.map(P.wh), [84, 600, 1200], "watt-hours = volts × amp-hours (the small battery, the bank, two car batteries)");
  assert(P.BATTERIES.every((b, k) => k === 0 || (P.wh(b) > P.wh(P.BATTERIES[k - 1]) && b.kg > P.BATTERIES[k - 1].kg)), "a bigger battery holds more and weighs more");
  near(P.runtime(600, 44), 13.64, 0.01, "the bank runs the night's essentials (44 W) for 13.6 hours");
  near(P.runtime(600, 144), 4.17, 0.01, "with the heater too (144 W), about 4 hours");
  assert.strictEqual(P.runtime(600, 0), Infinity, "nothing on, nothing used");
  assert.strictEqual(P.loadWatts({ lamp: 4, string: 1, charger: 1, radio: 1 }), 44, "four lamps, the string lights, Volt's charger and the radio: 44 W");
  assert.strictEqual(P.loadWatts({ lamp: 9, heater: 3 }), 112, "there are only four lamps and one heater");

  // lesson E4's words and quizzes, worked out from the model (a quiz's answer can be one per level)
  const L = require("../public/data/lessons/batteries.json"), quiz = L.steps.filter((s) => s.type === "quiz"), reads = L.steps.filter((s) => s.type === "read");
  const pick = (q, t) => (q.options[t] || q.options.recruit)[q.answer !== null && typeof q.answer === "object" ? (q.answer[t] != null ? q.answer[t] : q.answer.recruit) : q.answer];
  const html = (t) => reads.map((s) => [].concat(s.html[t] || s.html.recruit).join(" ")).join(" ");
  const [small, bank, double] = P.BATTERIES.map(P.wh), W = Object.fromEntries(P.DEVICES.map((d) => [d.id, d.w]));
  const n = (x) => x.toLocaleString("en-US");
  for (const [x, kg] of [[small, 2.5], [bank, 15], [double, 30]]) assert(html("recruit").includes(`${n(x)} Wh`) && html("recruit").includes(`${kg} kg`) && html("operative").includes(n(x)), `E4: the battery table says ${n(x)} Wh, ${kg} kg`);
  assert(html("recruit").includes(`${bank} ÷ ${W.charger} = ${P.runtime(bank, W.charger)} hours`) && html("recruit").includes(`${bank} ÷ ${W.heater} = ${P.runtime(bank, W.heater)} hours`), "E4: the read card's runtimes are the model's");
  assert(html("operative").includes(`${bank} ÷ 12 = ${bank / 12} W`), "E4: the Operative budget, 600 ÷ 12 = 50 W");
  for (const d of P.DEVICES) assert(html("recruit").includes(`${d.w} W`), `E4: the read card lists ${d.id} at ${d.w} W`);
  assert(L.page.answer.includes(`for ${P.runtime(bank, W.charger)} hours`) && L.page.answer.includes(`for only ${P.runtime(bank, W.heater)}`), "E4: the lesson page's quick answer is the model's");
  assert.strictEqual(pick(quiz[0], "cadet"), "The big battery", "E4 quiz 1 (Cadet): the same lamp lasts longer on the big battery");
  assert(P.runtime(bank, W.lamp) > P.runtime(small, W.lamp), "E4: the same lamp lasts longer on the bigger battery");
  assert.strictEqual(pick(quiz[0], "recruit"), `${P.runtime(bank, W.charger)} hours`, "E4 quiz 1: the bank charges Volt for 30 hours");
  assert.strictEqual(pick(quiz[0], "operative"), `${+P.runtime(12 * 7, W.charger).toFixed(1)} h`, "E4 quiz 1 (Operative): 12 V × 7 Ah ÷ 20 W = 4.2 h");
  assert.strictEqual(P.DEVICES.filter((d) => ["lamp", "radio", "heater"].includes(d.id)).sort((a, b) => b.w - a.w)[0].id, "heater", "E4: the heater empties it fastest");
  assert(/heater/i.test(pick(quiz[1], "cadet")) && /heater/i.test(pick(quiz[3], "cadet")), "E4 quizzes 2 and 4 (Cadet): the heater");
  assert.strictEqual(pick(quiz[1], "recruit"), `${P.runtime(bank, W.heater)} hours`, "E4 quiz 2: the heater runs 6 hours on the bank");
  const BL = require("../public/js/batterylog.js"), cold = BL.night({ wh: bank, loads: { lamp: 4, string: 1, charger: 1, radio: 1, heater: 1 } });
  assert.strictEqual(cold.watts, 144, "E4 quiz 2 (Operative): four lamps, the string lights, the charger, the radio and the heater are 144 W");
  assert.strictEqual(pick(quiz[1], "operative"), BL.clock(cold.emptyAfter), "E4 quiz 2 (Operative): empty at 22:10");
  assert(pick(quiz[2], "recruit").includes(`${P.BATTERIES[2].kg} kg`) && P.BATTERIES[2].kg === 2 * P.BATTERIES[1].kg && double === 2 * bank, "E4 quiz 3: two car batteries hold twice as much and weigh twice as much: 30 kg");
  assert.strictEqual(pick(quiz[2], "operative"), `${12 * 50} Wh`, "E4 quiz 3 (Operative): 12 V × 50 Ah = 600 Wh");
  assert.strictEqual(pick(quiz[3], "recruit"), `${bank / 12} W`, "E4 quiz 4: 600 Wh over 12 hours is 50 W");
  assert.strictEqual(pick(quiz[3], "operative"), `${bank / 12 - W.charger - W.lamp} W`, "E4 quiz 4 (Operative): 50 − 20 − 3 = 27 W left");

  // June's battery log (batterylog.js): the night as the model works it out, with the exact moment it runs out
  near(BL.at(cold, 2), bank - 144 * 2, 1e-9, "the log at 20:00 with 144 W on");
  assert(cold.pts.some((p) => Math.abs(p[0] - bank / 144) < 1e-9 && p[1] === 0), "the log has the exact moment the battery empties");
  assert(cold.pts.every((p, k) => k === 0 || (p[0] > cold.pts[k - 1][0] && p[1] <= cold.pts[k - 1][1])), "the log runs forward in time and never charges at night");
  assert.deepStrictEqual([cold.pts[0], cold.pts[cold.pts.length - 1]], [[0, bank], [12, 0]], "it starts full at 18:00 and ends at sunrise");
  const ok = BL.night({ wh: bank, loads: { lamp: 4, string: 1, charger: 1, radio: 1 } });
  assert(ok.lasts && ok.watts === 44 && Math.abs(ok.left - 72) < 1e-9 && Math.abs(BL.at(ok, 12) - 72) < 1e-9, "44 W lasts the night with 72 Wh left");
  assert.strictEqual(BL.clock(BL.night({ wh: bank, loads: { computer: 1 } }).emptyAfter), "4:00", "Glitch's computer alone empties the bank at 4:00");
  const edge = BL.night({ wh: double, loads: { heater: 1 } });
  assert(edge.lasts && Math.abs(edge.left) < 1e-9, "two car batteries run the heater exactly 12 hours: it lasts, with nothing left");
  assert.deepStrictEqual([0, 6, 12, 4 + 1 / 6].map((t) => BL.clock(t)), ["18:00", "0:00", "6:00", "22:10"], "the log's clock");
}

// ---- E5: the sun and solar panels: the plan's table ----
{
  const flat = { tilt: 0, face: 180 }, south = { tilt: 35, face: 180 }, east = { tilt: 60, face: 90 };
  const table = [[flat, 19, 75, 591], [south, 27, 99, 814], [east, 78, 38, 432]];
  for (const [p, seven, noon, all] of table) {
    near(P.panelPower(p, 7), seven, 1, `panel (tilt ${p.tilt}°, face ${p.face}°) at 7:00`);
    near(P.panelPower(p, 12), noon, 1, `panel (tilt ${p.tilt}°, face ${p.face}°) at noon`);
    near(P.energy([p], 6, 18), all, 1, `panel (tilt ${p.tilt}°, face ${p.face}°) all day`);
  }
  assert(P.panelPower(east, 7) > P.panelPower(flat, 7) && P.panelPower(east, 7) > P.panelPower(south, 7), "at sunrise, facing the rising sun beats lying flat or facing south");
  assert(P.energy([south], 6, 18) > P.energy([flat], 6, 18) && P.energy([south], 6, 18) > P.energy([east], 6, 18), "over the whole day, tilted toward the south wins");
  for (const h of [0, 3, 6, 18, 21]) assert.strictEqual(P.panelPower(south, h), 0, `no sun, no power (${h}:00)`);
  near(P.panelPower({ ...south, shade: [[0, 24]] }, 12), P.panelPower(south, 12) * P.SHADE, 1e-9, "a hard shadow leaves a tenth");
  near(P.panelPower(south, 12, 1), P.panelPower(south, 12) / 2, 1e-9, "thin clouds let half the light through");
  near(P.panelPower(south, 12, 2), P.panelPower(south, 12) / 5, 1e-9, "thick clouds, a fifth");
  assert(P.panelPower(east, 6.5) < P.panelPower(east, 7.5), "low sun is weaker: the morning grows stronger");
  near(P.sun(12).el, 49, 1e-9, "the sun is 49° up at noon");
  assert(P.sun(7).az < 180 && P.sun(17).az > 180, "it rises in the east and sets in the west");
  const mast = P.energy([{ ...east, shade: P.MAST }], 6, 9), open = P.energy([east], 6, 9);
  assert(mast < open / 2, "the drone mast's shadow costs a panel most of its morning");

  // lesson E5's quizzes: the options are flat, east 60° and south 35°, in that order
  const L = require("../public/data/lessons/solar.json"), quiz = L.steps.filter((s) => s.type === "quiz");
  const setups = [flat, east, south], best = (f) => setups.map(f).reduce((b, v, i, a) => (v > a[b] ? i : b), 0);
  for (const q of quiz.slice(0, 2)) for (const t of ["cadet", "recruit", "operative"]) {
    const o = q.options[t] || q.options.recruit;
    assert(/flat/i.test(o[0]) && /east/i.test(o[1]) && /south/i.test(o[2]), `E5: the panel quiz options stay flat, east, south (${t})`);
    if (t !== "cadet") assert(/60/.test(o[1]) && /35/.test(o[2]), `E5: the panel quiz says 60° east and 35° south (${t})`);
  }
  assert.strictEqual(quiz[0].answer, best((p) => P.panelPower(p, 7)), "E5: at 7:00 the east-facing panel wins");
  assert.strictEqual(quiz[1].answer, best((p) => P.energy([p], 6, 18)), "E5: over the day the south-facing panel wins");
  for (const [p, n] of [[south, 814], [flat, 591], [east, 432]]) {
    assert.strictEqual(Math.round(P.energy([p], 6, 18)), n, `E5: the day total ${n} Wh`);
    assert(quiz[1].explain.recruit.includes(n + " Wh") && quiz[1].explain.operative.includes(n + " Wh"), `E5: the quiz explanation says ${n} Wh`);
  }
  assert.strictEqual(quiz[2].answer, 1, "E5: a hard shadow leaves about a tenth");
  assert.strictEqual(P.SHADE, 0.1, "E5: the shade factor is a tenth");
  assert(/2 × 45 W × 3 h = 270 Wh/.test(quiz[3].explain.operative), "E5: the watt-hours quiz shows its working");

  // the rooftop as drawn (sunsky.js): the shed's shadow falls on the mast-side spots all morning and never on the open
  // ones, matching power.js's MAST for every way a panel can stand there; Torque's bench: the vent hood's shadow at 7:00
  const SK = require("../public/js/sunsky.js"), roofM = require("../public/data/missions/pwr-roof.json"), benchM = require("../public/data/missions/pwr-bench-sun.json");
  const corners = (spot, allowT, allowF) => allowT.flatMap((t) => allowF.map((f) => SK.panelCorners(spot[0], spot[1], t, f).c)).flat();
  for (const [k, spot] of SK.SPOTS.mast.entries()) {
    const cs = corners(spot, roofM.allow["t" + (k + 1)], roofM.allow["f" + (k + 1)]);
    for (let h = 6.25; h < 9; h += 0.25) assert(cs.every((c) => SK.shaded(c, SK.SHED, h)), `the shed shades panel ${k + 1}'s mast spot at ${h} h, every corner, every tilt and facing`);
    assert(cs.every((c) => c[0] < SK.SHED.e0 - 0.02), `panel ${k + 1}'s mast spot stands clear of the shed`);
  }
  for (const [k, spot] of SK.SPOTS.open.entries()) {
    const cs = corners(spot, roofM.allow["t" + (k + 1)], roofM.allow["f" + (k + 1)]);
    for (let h = 6.25; h <= 9; h += 0.25) assert(!cs.some((c) => SK.shaded(c, SK.SHED, h)), `nothing shades panel ${k + 1}'s open spot at ${h} h`);
  }
  const hour = benchM.start.hour;
  assert(corners(SK.BENCH.shade, benchM.allow.tilt, benchM.allow.face).every((c) => SK.shaded(c, SK.HOOD, hour)), "the vent hood shades the bench's shade spot at 7:00");
  assert(!corners(SK.BENCH.open, benchM.allow.tilt, benchM.allow.face).some((c) => SK.shaded(c, SK.HOOD, hour)), "and not the open spot");
}

// ---- E6: day and night ----
{
  const night = P.day({ cap: 600, from: 18, hours: 12, loads: { lamp: 4, string: 1, charger: 1, radio: 1 } });
  assert(night.lasts && Math.abs(night.end - (600 - 44 * 12)) < 1e-6, "the essentials last the 12-hour night, with 72 Wh to spare");
  const cold = P.day({ cap: 600, from: 18, hours: 12, loads: { lamp: 4, string: 1, charger: 1, radio: 1, heater: 1 } });
  assert(!cold.lasts && Math.abs(cold.emptyAt - (18 + 600 / 144)) < 1e-6, "with the heater the bank is empty at about 22:10, long before sunrise");
  near(cold.darkHours, 12 - 600 / 144, 1e-6, "and dark for the rest of the night");
  const south = { tilt: 35, face: 180 };
  const clear = P.day({ cap: 600, start: 0, from: 6, hours: 12, panels: [south, south] });
  const thick = P.day({ cap: 600, start: 0, from: 6, hours: 12, panels: [south, south], sky: 2 });
  assert(clear.full && clear.end === 600 && clear.wasted > 0, "two south-facing panels fill the empty bank on a clear day (with power to spare)");
  assert(!thick.full && thick.end < 400, "under thick clouds they don't");
  const whole = P.day({ cap: 600, start: 600, from: 18, hours: 24, panels: [south, south], loads: { lamp: 4, string: 1, charger: 1, radio: 1 } });
  assert(whole.lasts && whole.full, "solar plus battery: run by night, charge by day, for 24 hours");

  // the whole day (lesson E6 and the day bench): from sunrise with what last night left, the Workshop's 44 W all day
  const D = P.DAY, clk = (h) => { const m = Math.round(h * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
  assert.strictEqual(P.loadWatts(D.loads), 44, "the day runs last night's 44 W");
  near(D.start, night.end, 1e-6, "the day starts with what last night left the bank: 72 Wh");
  const day = (o) => P.solarDay(o);
  const r0 = day({});
  assert.strictEqual(r0.out, 1056, "44 W × 24 h = 1,056 Wh a day"); assert.strictEqual(r0.night, 528, "44 W × 12 night hours = 528 Wh");
  const one = day({ panels: 1 }), tiny = day({ battery: 0, sky: 0 }), cloudy = day({ sky: 2 }), thin = day({ sky: 1 }), thin3 = day({ panels: 3, sky: 1 });
  near(one.inWh, 814, 0.5, "E6: one south-facing panel makes 814 Wh on a clear day");
  assert(!one.lasts && clk(one.day.emptyAt) === "2:08", "E6: one panel and the bank: dark at 2:08");
  assert(r0.lasts && Math.round(r0.inWh) === 1628, "E6: two panels (south, 35°, clear) make 1,628 Wh and last with the bank");
  assert(!tiny.lasts && clk(tiny.fullAt) === "7:51" && clk(tiny.day.emptyAt) === "19:20" && Math.round(tiny.wasted) === 1114, "E6: the small battery is full at 7:51, wastes 1,114 Wh and is dark at 19:20");
  near(cloudy.inWh, r0.inWh / 5, 1e-6, "E6: thick clouds leave a fifth: 1,628 ÷ 5"); assert.strictEqual(Math.round(cloudy.inWh), 326, "E6: about 326 Wh under thick clouds");
  assert(!thin.lasts && Math.round(thin.inWh) === 814 && thin3.lasts && Math.round(thin3.inWh) === 1221, "E6: under thin clouds two panels (814 Wh) fail; three (1,221 Wh) last with the bank");
  for (const b of [0, 1, 2]) assert(!day({ panels: 1, battery: b }).lasts && !day({ battery: b, sky: 2 }).lasts, `E6: no battery fixes an energy deficit (battery ${b})`);
  for (const sky of [0, 1, 2]) for (const n of [1, 2, 3]) assert(!day({ panels: n, battery: 0, sky }).lasts, "E6: the small battery never lasts the night: 84 Wh < 528");
  // the bench's claims
  const east60 = day({ tilt: 60, face: 90 }), east35 = day({ tilt: 35, face: 90 }), west35 = day({ tilt: 35, face: 270 });
  assert(!east60.lasts && clk(east60.day.emptyAt) === "3:11" && east60.inWh < east60.out, "the bench's start (east, 60°): 863 Wh, dark at 3:11");
  assert(!day({ tilt: 60, face: 90, battery: 2 }).lasts, "a bigger battery can't save a day that's short of sun");
  assert(east35.inWh > east35.out && !east35.lasts && clk(east35.day.emptyAt) === "4:44" && Math.round(east35.wasted) === 130, "east at 35°: more in than out, but 130 Wh wasted while full, so dark at 4:44");
  assert(day({ tilt: 35, face: 90, battery: 2 }).lasts, "two car batteries keep east 35°'s extra, and it lasts");
  assert(!west35.lasts && west35.dark.length === 1 && clk(west35.day.emptyAt) === "7:38" && clk(west35.relit) === "9:30" && west35.end > 0, "west at 35°: dark from 7:38 to 9:30 (the morning gap), then fine all night");
  for (const r of [one, tiny, cloudy, east60, east35, west35]) near(r.dark.reduce((a, [x, y]) => a + y - x, 0), r.day.darkHours, 1e-9, "the dark stretches add up to the model's dark hours");
  // lesson E6's words and quizzes
  const L6 = require("../public/data/lessons/solar-battery.json"), q6 = L6.steps.filter((x) => x.type === "quiz"), r6 = L6.steps.filter((x) => x.type === "read");
  const pick6 = (q, t) => (q.options[t] || q.options.recruit)[typeof q.answer === "object" ? (q.answer[t] != null ? q.answer[t] : q.answer.recruit) : q.answer];
  const ex6 = (q, t) => q.explain[t] || q.explain.recruit, html6 = (t) => r6.map((x) => [].concat(x.html[t] || x.html.recruit).join(" ")).join(" ");
  assert(html6("recruit").includes("44 × 24 = 1,056") && html6("recruit").includes("814 Wh") && html6("recruit").includes("1,628 Wh") && html6("recruit").includes("528 Wh"), "E6: the read cards' budget is the model's");
  assert(html6("recruit").includes("before 8:00") && html6("recruit").includes("19:20") && html6("operative").includes("7:51") && html6("operative").includes("242 Wh"), "E6: the small battery's day and the one-panel deficit");
  assert.strictEqual(pick6(q6[0], "recruit"), "1,056 Wh", "E6 quiz 1: 1,056 Wh a day"); assert(pick6(q6[0], "operative").startsWith("1,056 Wh; 528 Wh"), "E6 quiz 1 (Operative): 1,056 and 528");
  assert(pick6(q6[1], "recruit").includes(`${r0.out - Math.round(one.inWh)} Wh short`) && ex6(q6[1], "recruit").includes("2:08") && pick6(q6[1], "operative").startsWith("−242"), "E6 quiz 2: one panel is 242 Wh short, dark at 2:08");
  assert(pick6(q6[2], "recruit").includes("528") && ex6(q6[2], "recruit").includes("7:51") && ex6(q6[2], "recruit").includes("1,114"), "E6 quiz 3: the small battery, full at 7:51, 1,114 Wh wasted");
  assert.strictEqual(pick6(q6[3], "recruit"), "326 Wh", "E6 quiz 4: thick clouds, about 326 Wh"); assert.strictEqual(pick6(q6[3], "operative"), "3", "E6 quiz 4 (Operative): three panels under thin clouds");
  assert(!day({ panels: 2, sky: 1 }).lasts && Math.round(P.solarDay({ panels: 1, sky: 1 }).inWh) === 407, "E6 quiz 4 (Operative): 407 Wh a panel under thin clouds");
  // June's log for a whole day (batterylog.js): the exact moment it fills, every dark stretch
  const BL = require("../public/js/batterylog.js"), w = BL.day({ tilt: 35, face: 270 }), s2 = BL.day({ battery: 0 });
  assert(s2.pts.some((p) => Math.abs(p[0] - (tiny.fullAt - 6)) < 1e-9 && p[1] === 84), "the day's log has the exact moment the battery is full");
  assert(w.pts.every((p, k) => k === 0 || p[0] > w.pts[k - 1][0]) && w.pts[0][0] === 0 && w.pts[w.pts.length - 1][0] === 24, "the day's log runs forward from sunrise to sunrise");
  assert(w.flow.length === 96 && w.dark.length === 1 && BL.clock(w.dark[0][0], 6) === "7:38" && BL.clock(w.dark[0][1], 6) === "9:30", "the log knows the morning's dark stretch, 7:38 to 9:30");
  near(BL.at(w, 24), west35.end, 1e-9, "the log ends at the model's charge at sunrise");
}

// ---- M12: energy math (watts × hours), the energy rectangle's questions and the quizzes ----
{
  const wh = (id) => { const b = P.BATTERIES.find((x) => x.id === id); return b.v * b.ah; }, w = (id) => P.DEVICES.find((d) => d.id === id).w;
  assert(wh("small") === 84 && wh("bank") === 600 && wh("double") === 1200, "M12: the batteries hold 84, 600 and 1,200 Wh (volts × amp-hours)");
  assert(w("heater") === 100 && w("computer") === 60 && w("charger") === 20 && w("lamp") === 3 && w("radio") === 2 && w("string") === 10, "M12: the devices' watts the lesson names");
  // the simulator's questions: each answer is on its 0.5 h × 5 W grid and inside its 24 h × 120 W chart
  const onGrid = (t, p) => Math.abs(t * 2 - Math.round(t * 2)) < 1e-9 && p % 5 === 0 && t <= 24 && p <= 120;
  for (const [cap, p, t] of [[600, 100, 6], [600, 60, 10], [1200, 100, 12]]) { assert.strictEqual(P.runtime(cap, p), t, `M12: ${cap} Wh runs ${p} W for ${t} h`); assert(onGrid(t, p), "M12: the answer is on the simulator's grid"); }
  assert(600 / 12 === 50 && onGrid(12, 50), "M12: the bank's most power for a 12 h night is 50 W, on the grid");
  assert(w("charger") * 12 === 240 && 240 > wh("small") && P.runtime(wh("small"), w("charger")) === 4.2 && wh("bank") - 240 === 360 && wh("double") - 240 === 960, "M12: the charger's night is 240 Wh: the small battery is dark after 4.2 h, the bank keeps 360, two car batteries 960");
  assert(P.DEVICES.filter((d) => ["string", "charger", "computer", "heater"].includes(d.id)).every((d) => d.w % 5 === 0 && d.w <= 120), "M12: the simulator's devices fit its 5 W grid");
  // the lesson's words and quizzes
  const L = require("../public/data/lessons/energy-math.json"), q = L.steps.filter((x) => x.type === "quiz"), r = L.steps.filter((x) => x.type === "read");
  const pick = (x, t) => (x.options[t] || x.options.recruit)[typeof x.answer === "object" ? (x.answer[t] != null ? x.answer[t] : x.answer.recruit) : x.answer];
  const html = (t) => r.map((x) => [].concat(x.html[t] || x.html.recruit).join(" ")).join(" ");
  assert(html("recruit").includes(`20 × 12 = ${w("charger") * 12} Wh`) && html("recruit").includes(`600 ÷ 100 = ${P.runtime(600, w("heater"))} hours`) && html("recruit").includes("600 ÷ 12 = 50 W") && html("recruit").includes(`12 V × 50 Ah = ${wh("bank")} Wh`), "M12: the read cards' three questions are the model's");
  assert(html("recruit").includes(`100 × 3 = ${w("heater") * 3} Wh`) && html("cadet").includes("6 hours") && html("cadet").includes("12 hours"), "M12: the heater's 300 Wh, and the cadets' 6 and 12 hours");
  const D = P.DAY.loads, dayW = Object.keys(D).reduce((a, k) => a + D[k] * w(k), 0);
  assert(dayW === 44 && html("operative").includes(`${dayW} W for 24 h is ${(dayW * 24).toLocaleString("en-US")} Wh`) && html("operative").includes(`≈ ${(20 / 12).toFixed(2)} `) && html("operative").includes(`≈ ${(50 / 12).toFixed(2)} A`) && Math.round(50 / (50 / 12)) === 12, "M12: the operative card's 44 W day, 1.67 A, 4.17 A and 12 h");
  assert(pick(q[0], "recruit") === "The heater: 100 Wh" && w("heater") * 1 > w("lamp") * 30 && w("lamp") * 30 === 90, "M12 quiz 1: the heater's hour (100 Wh) beats 30 lamp-hours (90 Wh)");
  assert(pick(q[0], "operative") === "A > C > B" && 100 > 2 * 48 && 2 * 48 > 3 * 30, "M12 quiz 1 (Operative): 100 > 96 > 90 Wh");
  assert(pick(q[1], "recruit") === `${P.runtime(wh("bank"), w("computer"))} hours` && pick(q[1], "operative") === "10 h" && (50 / 60).toFixed(2) === "0.83" && 60 / 50 === 1.2, "M12 quiz 2: the bank runs the computer 10 h");
  assert(pick(q[1], "cadet") === `${P.runtime(wh("double"), w("heater"))} hours`, "M12 quiz 2 (Cadet): two big batteries run the heater 12 h");
  assert(pick(q[2], "recruit") === `${(w("charger") + w("lamp")) * 12} Wh` && pick(q[2], "operative") === `${((w("charger") + w("lamp")) / 12).toFixed(2)} A` && (12 / 23).toFixed(2) === "0.52", "M12 quiz 3: charger and lamp, 276 Wh a night, 1.92 A");
  assert(pick(q[3], "recruit") === `${wh("small")} Wh` && pick(q[3], "operative") === `${wh("double") / 12} W, ${(wh("double") / 12 / 12).toFixed(2)} A` && wh("double") / 12 === w("heater"), "M12 quiz 4: 12 V × 7 Ah = 84 Wh; two car batteries carry 100 W (the heater) for 12 h at 8.33 A");
  const close = L.steps[L.steps.length - 1].lines.map((x) => x.text.operative).join(" ");
  assert(close.includes(`${wh("bank") / 12} W budget`), "M12: the night's budget is the bank ÷ 12 h");
}

// ---- Gridlock's sense ----
{
  assert(!P.sensed(P.lineCurrent(34)), "34 W (Volt's charger, four lamps, the radio) is 2.8 A: Gridlock can't feel it");
  assert(P.sensed(P.lineCurrent(44)) && P.sensed(P.lineCurrent(37)), "add the string lights and it feels the Workshop");
  assert(!P.sensed(P.lineCurrent(36)), "exactly 3 A isn't over its threshold");
  near(P.lineCurrent(36), 3, 1e-12, "current on a line = watts ÷ volts");
}

// ---- missions: every setting, every allowed choice, every tier ----
{
  const M = require("../public/js/missions.js");
  M.register("power", P.MISSION);
  const tiers = ["cadet", "recruit", "operative"];
  const range = (n) => Array.from({ length: n }, (_, k) => k);
  const sample = [
    { setting: "loop", allow: { s0: range(5), s1: range(5), s2: range(5) }, start: { s0: 0, s1: 1, s2: 4 }, predict: { kind: "lights" }, goal: { kind: "lit" } },
    { setting: "string3", allow: { wiring: [0, 1], crack: range(4) }, start: { wiring: 0, crack: 2 }, predict: { kind: "howManyLit" }, goal: { kind: "stringRobust" } },
    { setting: "string10", allow: { wiring: [0, 1], crack: range(11) }, start: { wiring: 0, crack: 7 }, predict: { kind: "howManyLit" }, goal: { kind: "stringRobust" } },
    { setting: "eye", allow: { r: P.RESISTORS }, start: { r: 47 }, predict: { kind: "ledResult" }, goal: { kind: "safeBright" } },
    { setting: "sun", allow: { tilt: [0, 35, 60, 90], face: [90, 180, 270], shade: [0, 1], sky: [0, 1, 2] }, start: { tilt: 0, face: 180, shade: 0, sky: 0, hour: 7 }, predict: { kind: "outputBand" }, goal: { kind: "powerAtLeast", w: 50 } },
    { setting: "roof", allow: { t1: [0, 35, 60], f1: [90, 180], s1: [0, 1], t2: [0, 35, 60], f2: [90, 180], s2: [0, 1] }, start: { t1: 0, f1: 180, s1: 1, t2: 0, f2: 180, s2: 0 }, predict: { kind: "chargedBy" }, goal: { kind: "chargedBy", from: 6, by: 9, wh: 250 } },
    { setting: "battery", allow: { battery: range(3), load: range(6) }, start: { battery: 0, load: 4 }, predict: { kind: "lasts" }, goal: { kind: "batteryLasts", hours: 12 } },
    { setting: "night", allow: { lamp: range(5), string: [0, 1], charger: [0, 1], radio: [0, 1], heater: [0, 1], computer: [0, 1] }, start: { lamp: 4, string: 1, charger: 1, radio: 1, heater: 1, computer: 0 }, predict: { kind: "lastsTillSunrise" }, goal: { kind: "lastsNight" } },
    { setting: "day", allow: { battery: range(3), face: [90, 180, 270], tilt: [0, 35, 60, 90], sky: [0, 1, 2] }, start: { battery: 1, face: 90, tilt: 60, sky: 0 }, predict: { kind: "lastsDay" }, goal: { kind: "lastsDay" } },
  ].map((m, k) => ({ id: "pwr-sample-" + k, game: "power", lesson: "units", ...m, tiers: { recruit: { brief: "b", question: "q" } } }));
  // and every real Power Lab mission, with its own choices
  const real = require("../public/data/missions/index.json").map((id) => require(`../public/data/missions/${id}.json`)).filter((m) => m.game === "power");
  let runs = 0;
  for (const m of [...sample, ...real]) {
    if (m.id.startsWith("pwr-sample-")) assert.deepStrictEqual(M.check(m, ["units"]), [], `${m.setting}: the sample mission is well formed`);
    const all = M.allChoices(m), met = all.filter((c) => M.result(m, c).goal);
    assert(met.length > 0 && met.length < all.length, `${m.setting}: some choices meet the goal and some don't`);
    for (const c of all) {
      const ch = M.choice(m, c);
      for (const tier of tiers) {
        const values = M.options(m, tier).map((o) => o.value), ans = M.answer(m, c);
        assert(values.includes(ans), `${m.setting} ${JSON.stringify(c)}: the answer ${ans} is one of the options (${tier})`);
        const card = P.report(m, ch, tier);
        assert(card.headline && String(card.headline.text).trim() && card.items.length && card.items.every((it) => String(it.title).trim() && String(it.text).trim()) && String(card.tip.text).trim(), `${m.setting} ${JSON.stringify(c)}: a full explain card (${tier})`);
        if (card.tip.change) {
          const [k, v] = Object.entries(card.tip.change)[0];
          assert(m.allow[k] && m.allow[k].includes(v), `${m.setting}: the tip's change is an allowed choice`);
          // a loop's tip names the slot it changes (the roof's shade keys s1 and s2 look like slots, and once took over)
          if (m.setting === "loop") assert(new RegExp(`(slot|Slot) ${+k.slice(1) + 1}\\b`).test(card.tip.text), `loop ${JSON.stringify(c)}: the tip "${card.tip.text}" names slot ${+k.slice(1) + 1} (${tier})`);
          assert(P.score(m, P.MISSION.run(m, M.choice(m, Object.assign({}, ch, card.tip.change)))) > P.score(m, P.MISSION.run(m, ch)), `${m.setting} ${JSON.stringify(c)}: "Try this" makes it better`);
        } else assert(!all.some((o) => Object.keys(o).filter((k) => o[k] !== ch[k]).length === 1 && P.score(m, P.MISSION.run(m, M.choice(m, o))) > P.score(m, P.MISSION.run(m, ch))), `${m.setting} ${JSON.stringify(c)}: no tip only when no single change helps`);
      }
      runs++;
    }
  }
  // the claims the outline and the lessons make, through the missions
  const [loop, s3, s10, eyeM, sunM, roof, batt, night] = sample;
  assert(M.allChoices(s10).every((c) => M.result(s10, c).goal === (c.wiring === 1)), "only the parallel string survives any one bulb cracking");
  assert(M.allChoices(s10).filter((c) => c.wiring === 0).every((c) => M.answer(s10, c) === 0), "the 10-bulb series string never gives visible light (too dim, or cracked)");
  assert(M.allChoices(s3).filter((c) => c.wiring === 0 && c.crack === 0).every((c) => M.answer(s3, c) === 3), "three bulbs in series do glow (very dim) when none is cracked");
  assert(M.allChoices(loop).every((c) => M.result(loop, c).goal === (Object.values(c).filter((v) => v === 4).length === 1 && !Object.values(c).some((v) => v === 1 || v === 2))), "a loop lights its lamp brightly when it has exactly one lamp and no gap or open switch");
  assert(M.allChoices(night).filter((c) => c.heater).every((c) => !M.result(night, c).goal), "with the heater on, the night always fails");
  assert(M.result(night, { lamp: 4, string: 1, charger: 1, radio: 1, heater: 0, computer: 0 }).goal, "the essentials and the string lights last the night");
  assert(M.result(roof, { t1: 60, f1: 90, s1: 0, t2: 60, f2: 90, s2: 0 }).goal && !M.result(roof, { t1: 0, f1: 180, s1: 0, t2: 0, f2: 180, s2: 0 }).goal, "by 9:00, panels facing the rising sun charge enough; flat ones don't");
  assert(!M.result(roof, { t1: 60, f1: 90, s1: 1, t2: 60, f2: 90, s2: 1 }).goal, "in the mast's shadow, even well-aimed panels fall short");
  assert(M.allChoices(eyeM).filter((c) => M.result(eyeM, c).goal).map((c) => c.r).join() === "180,330", "two resistors meet Volt's eye goal");
  assert(M.result(sunM, { tilt: 60, face: 90, shade: 0, sky: 0 }).goal && !M.result(sunM, { tilt: 0, face: 180, shade: 0, sky: 0 }).goal, "at 7:00, east and steep makes 50 W; flat doesn't");
  assert(M.close(batt, { battery: 2, load: 4 }) && M.allChoices(batt).filter((c) => M.close(batt, c)).length === 1, "two car batteries and the heater land exactly on 12 hours: close() flags it (the only one), so a mission can't ask about it");
  console.log(`Power tests passed (circuits; Volt's eye: ${P.RESISTORS.map((r) => `${r} Ω ${P.eye(r).state}`).join(", ")}; batteries, solar and the rooftop's shadows, the day budget, Gridlock's sense; ${sample.length} sample and ${real.length} real missions, ${runs} choices at 3 levels)`);
}
