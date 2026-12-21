// The robot look format (LOOK-1): the menus, the look code, the rules that keep looks apart, and the promise that a
// look never changes a fight and never breaks an old robot code.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const P = require("../public/js/paintshop.js"), E = require("../public/js/engine.js"), A2 = require("../public/js/arena2.js"), Race = require("../public/js/race.js");

// ---- the menus ----
assert.strictEqual(P.LEN, 14, "a look code is 14 characters");
const want = { main: 12, trim: 12, pattern: 8, finish: 3, decal: 14, num: 100, shell: 4, flair: 9, plate: 8, word1: 16, word2: 16, entrance: 4, pose: 6 };
assert.deepStrictEqual(Object.fromEntries(P.SLOTS.map((s) => [s.k, s.count])), want, "the slots and their option counts (new options go at the end)");
for (const s of P.SLOTS) {
  assert(s.w === 2 ? s.count <= 100 : s.count <= 36, `${s.k}: one base-36 character holds 36 options`);
  if (s.list) assert.strictEqual(new Set(s.list.map((o) => o.n)).size, s.list.length, `${s.k}: every option has its own name`);
}
// the Racer shares the paint list, the first 7 patterns and the blocked numbers
const racedraw = fs.readFileSync(path.join(__dirname, "../public/js/racedraw.js"), "utf8");
const extra = racedraw.match(/const PAINT = \[\.\.\.E\.COLORS, ([^\]]+)\]/)[1].match(/#[0-9a-f]{6}/gi);
assert.deepStrictEqual(P.PAINTS.map((p) => p.hex), [...E.COLORS, ...extra], "the paints are the Racer's, in its order");
assert.deepStrictEqual(P.PAINTS.slice(0, 6).map((p) => p.hex), E.COLORS, "the first six paints are a robot code's colors");
const liveries = JSON.parse(racedraw.match(/LIVERIES: (\[[^\]]+\])/)[1]);
assert.deepStrictEqual(P.SLOT.pattern.list.slice(0, liveries.length).map((o) => o.n), liveries, "the first patterns are the Racer's liveries, in its order");
assert.strictEqual(Race.LOOK.c1, P.PAINTS.length); assert.strictEqual(Race.LOOK.liv, liveries.length);
assert.deepStrictEqual(Race.NO_NUM, P.BLOCKED_NUMS, "the Racer blocks the same numbers");
for (const n of P.BLOCKED_NUMS) assert.strictEqual(Race.cleanLook({ num: n }).num, 7, `the Racer never keeps number ${n}`);
// earned looks are real options, and every main paint keeps a choice of trims
for (const e of P.EARNED) assert(e.option < P.SLOT[e.slot].count && /^[a-z-]+$/.test(e.reward), `earned ${e.slot} ${e.option}`);
P.PAINTS.forEach((p, m) => { const n = P.PAINTS.filter((_, t) => !P.blockedPair(m, t)).length; assert(n >= 4, `${p.n} keeps ${n} trims`); });
assert(P.blockedPair(6, 1) && P.blockedPair(1, 6), "white with blue is blocked");
P.PAINTS.forEach((_, m) => assert(P.blockedPair(m, m), "a trim the same as the main paint is blocked"));

// ---- codes ----
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const seen = new Set();
for (let i = 0; i < 5000; i++) {
  const code = P.random(rnd), l = P.parse(code);
  assert(l, "a random look is clean: " + code);
  assert.strictEqual(P.clean(code.toLowerCase()), code, "codes read in either case");
  assert.strictEqual(P.codeOf(l), code, "a look writes back to the same code");
  assert(!P.blockedPair(l.main, l.trim) && !P.BLOCKED_NUMS.includes(l.num), "random looks never use a blocked pair or number");
  assert(!P.EARNED.some((e) => l[e.slot] === e.option), "random looks never use an earned option");
  seen.add(code);
}
assert(seen.size > 4990, "random looks rarely repeat");
const good = P.random(rnd), swap = (code, i, ch) => code.slice(0, i) + ch + code.slice(i + 1);
for (const [bad, why] of [[good.slice(1), "too short"], [good + "0", "too long"], [swap(good, 0, "-"), "a stray sign"], [swap(good, 3, "3"), "a fourth finish"],
  [swap(swap(good, 5, "A"), 6, "B"), "a number that isn't two digits"], [swap(swap(good, 5, "1"), 6, "4"), "number 14"], [swap(swap(good, 0, "6"), 1, "1"), "white with blue"],
  [swap(swap(good, 0, "3"), 1, "3"), "trim the same as the paint"], [null, "nothing"], [42, "a number"], [{ main: 1 }, "an object"]])
  assert.strictEqual(P.clean(bad), null, "a bad look is refused: " + why);
assert(P.parse(swap(good, 4, "D")), "an earned option in a traded code is fine: looks never matter in a fight");

// ---- looks made from a name ----
const names = new Set();
for (let i = 0; i < 300; i++) {
  const name = "BOT" + i, color = i % 6, code = P.fromName(name, color), l = P.parse(code);
  assert(l && l.main === color, "a name-made look keeps the robot's color");
  assert.strictEqual(P.fromName(name, color), code, "the same name always makes the same look");
  assert(!P.EARNED.some((e) => l[e.slot] === e.option) && !P.BLOCKED_NUMS.includes(l.num), "a name-made look uses free options");
  names.add(code);
}
assert(names.size === 300, "different names make different looks");
assert.deepStrictEqual(P.lookOf({ name: "ZAP", color: 2 }), P.parse(P.fromName("ZAP", 2)), "a robot without a look gets its name's");
assert.deepStrictEqual(P.lookOf({ name: "ZAP", color: 2, look: good }), P.parse(good), "a robot with a look keeps it");
assert.strictEqual(P.colorOf({ main: 3 }, 1), 3); assert.strictEqual(P.colorOf({ main: 9 }, 1), 1, "the Racer's six paints leave the code's color digit alone");

// ---- two robots in one fight never look alike (Y10) ----
for (let a = 0; a < 12; a++) for (let am = 0; am < 12; am++) for (let bm = 0; bm < 12; bm++) for (let bt = 0; bt < 12; bt++) {
  if (P.blockedPair(a, am) || P.blockedPair(bm, bt)) continue;
  const A = { ...P.parse(good), main: a, trim: am }, B = { ...P.parse(good), main: bm, trim: bt };
  const [la, lb] = P.fightLooks(A, B);
  assert.deepStrictEqual(la, A, "the left robot always keeps its look");
  assert(!P.tooClose(la.main, lb.main), `paints ${a} and ${bm} (trim ${bt}) stay apart`);
  if (!P.tooClose(a, bm)) assert.deepStrictEqual(lb, B, "robots far enough apart keep their looks");
}
assert(P.tooClose(2, 10) && P.tooClose(0, 5) && !P.tooClose(0, 1), "Green and Teal, Orange and Pink are too close; Orange and Blue aren't");

// ---- earned looks and the teacher's switch ----
const withEye = { ...P.parse(good), decal: 13 };
assert.strictEqual(P.plain(withEye).decal, 0, "hiding earned looks takes the earned decal off");
assert.deepStrictEqual(P.plain(P.parse(good)), P.parse(good), "a look with nothing earned stays the same");
assert.deepStrictEqual(P.earnedFrom({ rewards: { "look-sentinel-eye": 5 } }).map((e) => e.option), [13]);
assert.deepStrictEqual(P.earnedFrom({ rewards: {} }), []); assert.deepStrictEqual(P.earnedFrom(null), []);

// ---- joined codes, and old readers ----
const bot = { name: "ZAP", body: 2, sensor: 1, brain: 0, tool: 1, color: 3 }, nb = A2.fromClassic(bot);
for (const [text, robot] of [[E.codeOf(bot), E.codeOf(bot)], [A2.codeOf(nb), A2.codeOf(nb)], [`${E.codeOf(bot)}.${good}`, E.codeOf(bot)], [`${A2.codeOf(nb)}.${good}`, A2.codeOf(nb)],
  [`  ${E.codeOf(bot).toLowerCase()}.${good.toLowerCase()} `, E.codeOf(bot).toLowerCase()]]) {
  const sp = P.split(text);
  assert.strictEqual(sp.robot, robot, "the robot part of " + text);
  assert.strictEqual(sp.look, text.includes(".") && text.trim().length > robot.length + 3 ? good : null, "the look part of " + text);
}
assert.deepStrictEqual(P.split(`${E.codeOf(bot)}.${swap(good, 3, "3")}`), { robot: E.codeOf(bot), look: null }, "a bad look is dropped and the robot still reads");
assert.deepStrictEqual(E.parseCode(P.split(`${E.codeOf(bot)}.${good}`).robot), { ...bot, name: "ZAP" }, "Classic reads the robot part");
assert.strictEqual(E.parseCode(`${E.codeOf(bot)}.${good}`), null, "an old Classic reader refuses a joined code instead of misreading it");
assert.strictEqual(A2.parseCode(`${A2.codeOf(nb)}.${good}`), null, "an old New-rules reader refuses it too");
assert.strictEqual(E.codeOf({ ...bot, look: good }), E.codeOf(bot), "the robot code never carries the look");
assert.strictEqual(A2.codeOf({ ...nb, look: good }), A2.codeOf(nb));

// ---- both sanitizeBots keep a clean look, drop a bad one, and never refuse a robot over its look ----
assert.strictEqual(E.sanitizeBot({ ...bot, look: good.toLowerCase() }).look, good);
assert.strictEqual(A2.sanitizeBot({ ...nb, look: good }).look, good);
assert.strictEqual(A2.fromClassic({ ...bot, look: good }).look, good, "switching to the New rules keeps the look");
for (const bad of ["nope", 7, {}, [], true, swap(good, 3, "3")]) {
  assert.deepStrictEqual(E.sanitizeBot({ ...bot, look: bad }), E.sanitizeBot(bot), "Classic drops a bad look");
  assert.deepStrictEqual(A2.sanitizeBot({ ...nb, look: bad }), A2.sanitizeBot(nb), "New drops a bad look");
}

// ---- every look gives the same fight ----
function legal(make, clean) { for (;;) { const b = clean(make()); if (b) return b; } }
const pickN = (n) => Math.floor(rnd() * n);
const classic = () => legal(() => ({ name: "B" + pickN(99), body: pickN(E.PARTS.body.length), sensor: pickN(E.PARTS.sensor.length), brain: pickN(E.PARTS.brain.length), tool: pickN(E.PARTS.tool.length), color: pickN(6) }), (b) => E.sanitizeBot(b));
const newer = () => legal(() => ({ name: "N" + pickN(99), body: pickN(A2.PARTS.body.length), sensor: pickN(A2.PARTS.sensor.length), brain: pickN(A2.PARTS.brain.length), tool: pickN(A2.PARTS.tool.length), armor: pickN(A2.PARTS.armor.length), battery: pickN(A2.PARTS.battery.length), color: pickN(6) }), (b) => A2.sanitizeBot(b));
for (let i = 0; i < 400; i++) {
  const a = classic(), b = classic(), la = E.sanitizeBot({ ...a, look: P.random(rnd) }), lb = E.sanitizeBot({ ...b, look: P.random(rnd) });
  assert(la.look && lb.look);
  assert.strictEqual(JSON.stringify(E.simulate(la, lb, 1000 + i).events), JSON.stringify(E.simulate(a, b, 1000 + i).events), "a Classic fight doesn't change with looks");
  const c = newer(), d = newer(), lc = A2.sanitizeBot({ ...c, look: P.random(rnd) }), ld = A2.sanitizeBot({ ...d, look: P.random(rnd) }), arena = A2.ARENAS[i % A2.ARENAS.length].id;
  assert.strictEqual(JSON.stringify(A2.simulate(lc, ld, 2000 + i, { arena, cap: 5 })), JSON.stringify(A2.simulate(c, d, 2000 + i, { arena, cap: 5 })), "a New fight doesn't change with looks");
}

console.log(`Paint shop tests passed (${P.SLOTS.length} slots, ${seen.size} random looks, 400 Classic and 400 New fights the same with looks)`);
