// New rules (BAT-1, docs/bot-arena-battle-plan.md section 12): the engine's data, determinism, what every fight's
// events promise the board, the sensor rules against the sensor lessons, and that Classic doesn't change.
// Balance, claims, the pit stop and the arenas' effects are in the balance checks (BAT-1's second session).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const A = require("../public/js/arena2.js");
const E = require("../public/js/engine.js");
const Sensors = require("../public/js/sensors.js");

// ---- the data ----
const COUNTS = { body: 6, sensor: 5, brain: 6, tool: 7, armor: 4, battery: 3 };
for (const s of A.SLOTS) {
  assert.strictEqual(A.PARTS[s].length, COUNTS[s], `${s}: ${A.PARTS[s].length} parts, the plan has ${COUNTS[s]}`);
  for (const p of A.PARTS[s]) {
    assert(p.n && p.d && p.tip, `${s} ${p.n}: every part needs a name, a short line and a tip`);
    assert(Number.isFinite(p.wt) && p.wt >= 0, `${p.n}: weight`);
    assert(!/\bkill|fire\b/i.test(p.tip + p.d), `${p.n}: keep the words kid-safe`);
  }
}
// Classic's parts keep their places, so a Classic code means the same parts in New rules
for (const s of ["body", "sensor", "tool"]) E.PARTS[s].forEach((p, i) => assert.strictEqual(A.PARTS[s][i].n, p.n, `${s} ${i}: ${A.PARTS[s][i].n} must stay where Classic's ${p.n} is`));
["Bull", "Turtle", "Owl", "Custom", "Fox", "Octopus"].forEach((n, i) => assert.strictEqual(A.PARTS.brain[i].n, n, `plan ${i} must be ${n}`));
assert(A.PARTS.brain[3].custom, "plan 3 stays Custom, as in Classic");
// the counts the plan states
let sets = 0;
for (let body = 0; body < 6; body++) for (let sensor = 0; sensor < 5; sensor++) for (let tool = 0; tool < 7; tool++) for (let armor = 0; armor < 4; armor++) for (let battery = 0; battery < 3; battery++)
  if (A.legal({ body, sensor, brain: 0, tool, armor, battery })) sets++;
assert.strictEqual(sets, 2371, `legal part sets at 75 kg: ${sets}; the plan says 2,371`);
const cards = A.IF.reduce((n, c) => n + (c.v ? c.v.length : 1), 0) * A.DO.length;
assert.strictEqual(cards, 207, `rule cards: ${cards}; the plan says 207`);
assert.strictEqual(A.MOVES.length, A.DO.length, "a key for every move");
// Classic's words keep their positions in New rules
E.RULES.IF.forEach((c, i) => assert.strictEqual(A.IF[i].n, c.n, `IF ${i} must stay "${c.n}"`));
E.RULES.DO.forEach((d, i) => assert.strictEqual(A.DO[i], d, `DO ${i} must stay "${d}"`));
// every rule card reads as a sentence
for (let c = 0; c < A.IF.length; c++) for (let v = 0; v < (A.IF[c].v ? A.IF[c].v.length : 1); v++) for (let a = 0; a < A.DO.length; a++) {
  const t = A.ruleText({ c, v, a });
  assert(/^(IF .+ → |ALWAYS )/.test(t) && t.endsWith(A.DO[a]) && !/undefined/.test(t), `rule text: ${t}`);
}

// ---- the presets ----
const valid = (r) => Number.isInteger(r.c) && A.IF[r.c] && Number.isInteger(r.v) && r.v >= 0 && r.v < (A.IF[r.c].v ? A.IF[r.c].v.length : 1) && Number.isInteger(r.a) && r.a >= 0 && r.a < A.DO.length;
A.PLANS.forEach((p, b) => {
  if (!p) return assert(A.PARTS.brain[b].custom, "only Custom has no preset");
  for (const [k, rules] of Object.entries(p)) {
    assert(rules.length <= +k, `${A.PARTS.brain[b].n}'s ${k}-rule version has ${rules.length} rules`);
    for (const r of rules) assert(valid(r), `${A.PARTS.brain[b].n}: a rule outside the vocabulary`);
    assert(!(rules[rules.length - 1].c === 0 && rules[rules.length - 1].a === 0), `${A.PARTS.brain[b].n}: "Otherwise: attack" is shown by the editor, never a rule`);
  }
  for (const cap of A.CAPS) assert(A.presetRules(b, cap).length <= cap, `${A.PARTS.brain[b].n} at a ${cap}-rule cap`);
});

// ---- the sensor rules agree with the sensor lessons (sensors.js) ----
// Spots are half a meter apart. Two limits of a 7-spot floor, named in the plan: next to each other counts as
// touching, and a wedge's slope only hides it from ultrasonic at range (up close the rest of the robot echoes).
const SLOPE = A.PARTS.body.find((b) => b.slope).slope;
assert(SLOPE > Sensors.SENSORS.ultrasonic.cone, "the wedge's front must slope past the ultrasonic cone to hide from it");
const KEY = { Camera: "camera", Ultrasonic: "ultrasonic", Touch: "touch", Lidar: "lidar", Infrared: "infrared" };
for (const ar of A.ARENAS) for (const sensor of A.PARTS.sensor) for (const enemy of A.PARTS.body) for (let d = 1; d <= 6; d++) {
  const k = KEY[sensor.n], m = d * A.SPOT;
  const surface = k === "ultrasonic" && ar.foam ? "soft" : k === "infrared" && ar.black ? "black" : "wall";
  const tilt = k === "ultrasonic" && enemy.slope && d > 1 ? enemy.slope : 0;
  const want = Sensors.read(k, surface, k === "touch" && d === 1 ? 0 : m, tilt, { light: !ar.dark }).ok;
  assert.strictEqual(A.canSee(sensor, enemy, d, ar), want, `${sensor.n} vs ${enemy.n} ${d} spots away in ${ar.n}: the sensor lesson says ${want ? "it sees" : "it can't"}`);
}
// each arena blinds exactly the sensor it names, at every distance
const blinds = { normal: [], dark: ["Camera"], foam: ["Ultrasonic"], black: ["Infrared"] };
for (const ar of A.ARENAS) for (const sensor of A.PARTS.sensor) {
  const normal = A.ARENAS[0], wheels = A.PARTS.body[0];
  const lost = [1, 2, 3, 4, 5, 6].some((d) => A.canSee(sensor, wheels, d, normal) && !A.canSee(sensor, wheels, d, ar));
  assert.strictEqual(lost, blinds[ar.id].includes(sensor.n), `${ar.n} should ${blinds[ar.id].includes(sensor.n) ? "" : "not "}blind the ${sensor.n}`);
}

// ---- fights ----
const r = A.rng(31);
const pick = (n) => Math.floor(r() * n);
function robot() {
  for (;;) {
    const b = { body: pick(6), sensor: pick(5), brain: pick(6), tool: pick(7), armor: pick(4), battery: pick(3) };
    if (!A.legal(b)) continue;
    if (A.PARTS.brain[b.brain].custom) b.rules = Array.from({ length: pick(6) }, () => { const c = pick(A.IF.length); return { c, v: A.IF[c].v ? pick(A.IF[c].v.length) : 0, a: pick(A.DO.length) }; });
    return b;
  }
}
const MOVE = new Set([...A.MOVES, "counter", "right", "held"]);
const tally = { ko: 0, pit: 0, judges: 0 };
let differ = 0;
for (let f = 0; f < 3000; f++) {
  const a = robot(), b = robot(), arena = A.ARENAS[f % 4].id, cap = A.CAPS[f % 4], seed = 5000 + f;
  const x = A.simulate(a, b, seed, { arena, cap });
  // determinism: the same seed gives the same fight, event for event
  assert.strictEqual(JSON.stringify(A.simulate(a, b, seed, { arena, cap })), JSON.stringify(x), `fight ${f}: the same seed must give the same fight`);
  if (JSON.stringify(A.simulate(a, b, seed + 1, { arena, cap }).events) !== JSON.stringify(x.events)) differ++;
  assert(x.winner === 0 || x.winner === 1, "a winner");
  assert(x.how in tally, `how: ${x.how}`);
  tally[x.how]++;
  assert(x.turns >= 1 && x.turns <= A.K.turns, `turns: ${x.turns}`);
  const loser = 1 - x.winner, last = x.events[x.events.length - 1];
  assert(last.k === "end" && last.winner === x.winner && last.how === x.how, "the last event is the end");
  if (x.how === "ko") assert(x.hp[loser] === 0 && x.hp[x.winner] > 0, "a knockout leaves the loser at 0 health");
  if (x.how === "pit") assert(x.events.some((e) => e.k === "pit" && e.i === loser && e.by === x.winner), "a pit win has the loser's fall");
  if (x.how === "judges") assert(x.turns === A.K.turns && x.hp[0] > 0 && x.hp[1] > 0 && x.pts && x.card, "the judges decide only after every turn, with a card");
  let lastTurn = -1;
  for (const e of x.events) {
    assert(e.t >= lastTurn && e.t < A.K.turns, "events in turn order");
    lastTurn = e.t;
    if (e.k === "turn") {
      assert(e.pos[0] !== e.pos[1], "two robots never share a spot");
      for (const p of e.pos) assert(p >= e.floor[0] && p <= e.floor[1], "robots start a turn on the floor");
      for (const w of e.wh) assert(w >= 0, "battery never below empty");
    }
    if (e.k === "think") assert(MOVE.has(e.move) && (e.rule === -1 || e.rule === "counter" || Number.isInteger(e.rule)), `think: ${e.move} ${e.rule}`);
    if (e.k === "act") {
      assert(MOVE.has(e.move) && MOVE.has(e.want), `act: ${e.want} -> ${e.move}`);
      assert(e.pos && e.hp && e.wh, "every act carries where things stand after it");
      if (e.hit) assert(Number.isInteger(e.dmg) && e.dmg >= 1, "a hit does at least 1 damage");
    }
  }
}
assert(differ > 2700, `a different seed should usually give a different fight (${differ} of 3000)`);
for (const k in tally) assert(tally[k] > 0, `some fights should end by ${k}`);
// only the seeded dice: Math.random never appears in the engine
assert(!/Math\.random/.test(fs.readFileSync(path.join(__dirname, "../public/js/arena2.js"), "utf8")), "arena2.js must only use the seeded dice");
// setK changes the numbers everywhere PARTS is used, and puts them back
const held = A.PARTS.body;
A.setK({ wheelsSpd: 9 });
assert(held === A.PARTS.body && A.PARTS.body[0].spd === 9, "setK rebuilds PARTS in place");
A.setK({ wheelsSpd: 5 });

// ---- New-rules robots: the cleaner, codes, old robots (BAT-1 session 3) ----
const zap = { name: "zap!!", body: 4, sensor: 2, brain: 3, tool: 6, armor: 1, battery: 2, color: 3, rules: [{ c: 7, v: 1, a: 3 }, { c: 8, v: 1, a: 7 }] };
const clean = A.sanitizeBot(zap);
assert(clean && clean.set === "new" && clean.name === "ZAP", "the cleaner keeps a legal robot, tidies the name and marks it New");
assert.deepStrictEqual(Object.keys(clean).sort(), ["armor", "battery", "body", "brain", "color", "name", "rules", "sensor", "set", "tool"], "and keeps nothing else");
assert.strictEqual(A.sanitizeBot({ ...zap, brain: 0 }).rules, undefined, "only a Custom plan keeps rules");
const junk = [null, "ZAP", 7, [], { ...zap, armor: 4 }, { ...zap, battery: 3 }, { ...zap, body: -1 }, { ...zap, tool: 1.5 }, { ...zap, color: 6 }, { ...zap, sensor: null }, { ...zap, sensor: "" }, { ...zap, body: true }, { ...zap, color: [3] },
  { ...zap, rules: "713" }, { ...zap, rules: Array(A.CAPS[A.CAPS.length - 1] + 1).fill({ c: 0, v: 0, a: 0 }) }, { ...zap, rules: [{ c: A.IF.length, v: 0, a: 0 }] },
  { ...zap, rules: [{ c: 7, v: 1, a: A.DO.length }] }, { ...zap, rules: [{ c: 0, v: 5, a: 0 }] }, { ...zap, rules: [null] }];
for (const b of junk) assert.strictEqual(A.sanitizeBot(b), null, "refused: " + JSON.stringify(b));
assert.strictEqual(A.sanitizeBot({ ...zap, sensor: "2", color: "3" }).sensor, 2, "digits in a string are read as the number (as Classic does)");
const fat = { name: "FAT", body: 1, sensor: 0, brain: 0, tool: 1, armor: 1, battery: 2, color: 0 };
assert(A.weight(fat) > 75 && !A.sanitizeBot(fat) && A.sanitizeBot(fat, 100), "the weight limit is the class's (75 kg unless given)");
// codes: NAME-bsbtc.AB-rules, and they come back exactly
assert.strictEqual(A.codeOf(clean), "ZAP-42363.12-713817", "a New code");
assert.deepStrictEqual(A.parseCode(A.codeOf(clean)), clean, "and it reads back");
let trips = 0;
for (let n = 0; n < 2000; n++) {
  const b = A.sanitizeBot({ name: "R" + n, body: pick(6), sensor: pick(5), brain: pick(6), tool: pick(7), armor: pick(4), battery: pick(3), color: pick(6),
    rules: Array.from({ length: pick(9) }, () => { const c = pick(A.IF.length); return { c, v: pick(A.IF[c].v ? A.IF[c].v.length : 1), a: pick(A.DO.length) }; }) }, 100);
  if (!b) continue;
  assert.deepStrictEqual(A.parseCode(A.codeOf(b), 100), b, "round trip: " + A.codeOf(b)); trips++;
}
assert(trips > 1000, "most random robots are legal at 100 kg");
for (const bad of ["", "ZAP-42363.12-71", "ZAP-42363.12-713948713948713948713948713948713948713948713948713", "ZAP-92363.12", "ZAP-42363.52", "ZAP-42363.1", "ZAP-42363.12-7Z3", "ZAP-42363.12-71Z", "ZAP-42373.12-713", "ZAP-42366.12"])
  assert.strictEqual(A.parseCode(bad), null, "a bad code reads as nothing: " + bad);
assert.deepStrictEqual(A.parseCode(" zap-42363.12-713817 "), clean, "codes are read the way students type them (any case, spaces around)");
assert.strictEqual(E.parseCode(A.codeOf(clean)), null, "Classic never reads a New code");
// old robots and Classic codes: same parts and plan, No armor, a Standard battery
let olds = 0;
for (let b = 0; b < E.PARTS.body.length; b++) for (let s = 0; s < E.PARTS.sensor.length; s++) for (let br = 0; br < E.PARTS.brain.length; br++) for (let t = 0; t < E.PARTS.tool.length; t++) {
  const old = E.sanitizeBot({ name: "OLD", body: b, sensor: s, brain: br, tool: t, color: 2 }, 100);
  if (!old) continue;
  for (const max of [50, 75, 100]) if (E.sanitizeBot(old, max)) assert(A.fromClassic(old, max), `a Classic robot that fits ${max} kg still fits in New weights: ${E.codeOf(old)}`);
  const nb = A.fromClassic(old, 100);
  assert(nb.body === b && nb.sensor === s && nb.brain === br && nb.tool === t && nb.armor === 0 && nb.battery === 1 && nb.set === "new", "converted part for part");
  assert.deepStrictEqual(A.parseCode(E.codeOf(old), 100), nb, "a Classic code reads as the converted robot"); olds++;
}
assert(olds === E.PARTS.body.length * E.PARTS.sensor.length * E.PARTS.brain.length * E.PARTS.tool.length, "every Classic robot converts");
const oldRules = E.sanitizeBot({ name: "RUL", body: 0, sensor: 0, brain: 3, tool: 0, color: 0, rules: [{ c: 1, v: 1, a: 2 }, { c: 0, v: 0, a: 3 }] });
assert.deepStrictEqual(A.fromClassic(oldRules).rules, oldRules.rules, "Classic rules keep their words (Classic's IF and DO are the New lists' first entries)");
// the room's cap counts for a student's own rules too
const five = A.sanitizeBot({ ...zap, rules: Array.from({ length: 5 }, (_, i) => ({ c: i, v: 0, a: i })) });
for (const cap of A.CAPS) assert.strictEqual(A.rulesOf(five, cap).length, Math.min(5, cap), "Custom rules are cut to the cap: " + cap);

// ---- what the builder shows (BAT-2) ----
// the stat bars: a robot with a better number in a bar really does better at it in the fight's formulas
const st = A.statsOf(clean);
assert.strictEqual(st.wt, A.weight(clean), "the weight is the robot's weight");
assert.strictEqual(st.hit, Math.round(A.PARTS.tool[clean.tool].dmg * A.K.scale), "hit is the tool's damage before armor");
assert(A.statsOf({ ...clean, tool: 1, sensor: 0 }).aim > A.statsOf({ ...clean, tool: 1, sensor: 2 }).aim && A.statsOf({ ...clean, tool: 0 }).aim > A.statsOf({ ...clean, tool: 1 }).aim && A.statsOf({ ...clean, tool: 6, sensor: 0 }).aim === Math.round(A.K.hitMax), "the camera aims better than touch, the gripper better than the hammer, and no robot passes the cap");
assert(A.statsOf({ ...clean, armor: 1 }).armor > A.statsOf({ ...clean, armor: 3 }).armor && A.statsOf({ ...clean, body: 2 }).dodge > A.statsOf({ ...clean, body: 1 }).dodge, "steel stops more than plastic, legs dodge more than treads");
assert(A.statsOf({ ...clean, battery: 2 }).wh > A.statsOf({ ...clean, battery: 0 }).wh && A.statsOf({ ...clean, body: 1 }).push > A.statsOf({ ...clean, body: 0 }).push, "a big battery holds more, treads push harder");
assert.strictEqual(A.DO_TIPS.length, A.DO.length, "a tip for every move");
// the editor's warnings
const Rl = (c, v, a) => ({ c, v, a });
const notes = (rs, cap) => A.ruleNotes(rs, cap).map((n) => n.text).join(" | ");
assert.strictEqual(notes([Rl(5, 0, 6), Rl(7, 0, 1)], 3), "", "a sensible plan gets no warnings");
assert(/Rule 2 never runs: rule 1 is ALWAYS/.test(notes([Rl(0, 0, 0), Rl(5, 0, 6)], 3)), "a rule under ALWAYS never runs");
assert(/Rule 2 never runs: rule 1 checks the same thing/.test(notes([Rl(8, 1, 7), Rl(8, 1, 0)], 3)) && !notes([Rl(8, 1, 7), Rl(8, 0, 0)], 3), "a repeat never runs (me and the enemy are different checks)");
assert(/Rule 4 won't run: this game allows 3 rules/.test(notes([Rl(1, 0, 0), Rl(2, 0, 0), Rl(3, 0, 0), Rl(4, 0, 1)], 3)), "rules past the room's limit are flagged");
const never = { hurt: [[Rl(0, 0, 4)], [Rl(0, 0, 5)], [Rl(8, 0, 5), Rl(0, 0, 4)]], swing: [[Rl(0, 0, 7)], [Rl(8, 1, 7), Rl(0, 0, 4)]], side: [[Rl(0, 0, 8)], [Rl(8, 1, 7), Rl(0, 0, 8)]], shield: [[Rl(0, 0, 3)]] };
const said = { hurt: /can never hurt the enemy/, swing: /never swings its tool/, side: /only attacks once its battery is empty/, shield: /only hits back after blocking a hit/ };
for (const k in never) for (const rs of never[k]) {
  assert(said[k].test(notes(rs, 8)), `warned (${k}): ${JSON.stringify(rs)}`);
  // and the fights agree: 300 robots with these rules against varied enemies
  const rr2 = A.rng(rs.length * 97 + rs[rs.length - 1].a);
  for (let n = 0; n < 300; n++) {
    const me = A.sanitizeBot({ name: "ME", body: n % 6, sensor: n % 5, brain: 3, tool: n % 7, armor: n % 4, battery: n % 3, color: 0, rules: rs }, 200);
    const op = A.sanitizeBot({ name: "OP", body: Math.floor(rr2() * 6), sensor: Math.floor(rr2() * 5), brain: [0, 1, 2, 4, 5][Math.floor(rr2() * 5)], tool: Math.floor(rr2() * 7), armor: Math.floor(rr2() * 4), battery: Math.floor(rr2() * 3), color: 1 }, 200);
    for (const e of A.simulate(me, op, 5000 + n).events) if (e.k === "act" && e.i === 0) {
      if (k === "hurt") assert(!e.hit && !e.ram, "an ALWAYS close in or back off never hurts the enemy");
      if (k === "swing") assert(!e.hit && e.chance == null, "moving and pushing never swings the tool");
      if (k === "side" && e.hit) assert.strictEqual(e.why, "empty", "a sidestepper attacks only with an empty battery");
      if (k === "shield" && e.hit) assert.strictEqual(e.move, "counter", "a shielder hits only as a counterattack");
    }
  }
}
assert.strictEqual(notes([Rl(0, 0, 2)], 8), "", "ALWAYS aim first still attacks (an aimed robot strikes), so no warning");
// Cadets' picture words cover every animal's 2-rule plan, so a Cadet can read (and change) any of them
for (const [i, p] of A.PARTS.brain.entries()) if (!p.custom) for (const r of A.presetRules(i, 2)) {
  assert(A.CADET.IF.some((x) => x[0] === r.c && x[1] === r.v) && A.CADET.DO.some((x) => x[0] === r.a), `the ${p.n}'s Cadet plan uses only picture words: ${A.ruleText(r)}`);
  assert(/ WHEN .* → /.test(A.cadetText(r)), "and reads in them: " + A.cadetText(r));
}
assert(A.CADET.IF.every(([c, v]) => A.IF[c] && v < (A.IF[c].v ? A.IF[c].v.length : 1)) && A.CADET.DO.every(([a]) => a < A.DO.length), "the picture words are real conditions and moves");

// ---- Classic doesn't change (plan section 13): 400 Classic fights, fingerprinted ----
const h = crypto.createHash("sha256"), rc = E.rng(77), pc = (n) => Math.floor(rc() * n);
for (let n = 0; n < 400;) {
  const mk = () => E.sanitizeBot({ name: "B", body: pc(4), sensor: pc(4), brain: pc(4), tool: pc(5), color: 0 });
  const a = mk(), b = mk();
  if (!a || !b) continue;
  const s = E.simulate(a, b, 1000 + n);
  h.update(JSON.stringify([s.winner, s.events]));
  n++;
}
assert.strictEqual(h.digest("hex"), "339acd808db33065a9b6ee4799ef143adc58f4661bd94d66809a1f986cbf05ce", "Classic fights changed. New rules live in arena2.js; Classic's Engine.simulate stays exactly as it is (if a Classic change was meant, update this fingerprint and run npm run balance)");

console.log(`New rules tests passed (3,000 fights: KO ${tally.ko}, pit ${tally.pit}, judges ${tally.judges})`);
