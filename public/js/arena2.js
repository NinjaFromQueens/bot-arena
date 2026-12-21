/*
 * Bot Arena's New rules (BAT-1, docs/bot-arena-battle-plan.md), shared by the server and the browser
 * like engine.js. Classic (Engine.simulate) doesn't change: a room picks one or the other.
 * - A floor of seven spots with a pit past each end; nine moves; battery in Wh; what a robot's sensor
 *   can see decides what its rules know; knockout, pit or the judges after 12 turns.
 * - Every number lives in K, and PARTS reads them, so a tuner changes K with setK.
 * - simulate(a, b, seed, opts) only uses the seeded dice: the server decides and the board replays.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Arena2 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const Paintshop = typeof module === "object" && module.exports ? require("./paintshop.js") : (typeof self !== "undefined" && self.Paintshop) || null;

  // Tuned with test/tune2.js from the prototype's numbers (bestK7a), Dec 20; Treads' push set by hand so "ALWAYS push" on
  // Treads stays under 60%. The claims they must keep are in test/arena2-meta.js; check with npm run balance2.
  const K = {
    wheelsSpd: 5, wheelsPush: 1.5, wheelsDodge: 2.4, wheelsDef: 0.119,
    treadsSpd: 0.76, treadsPush: 12, treadsDodge: 0.08, treadsDef: 0.173,
    legsSpd: 4.1, legsPush: 2.8, legsDodge: 6.3, legsDef: 0.158,
    wedgeSpd: 2.2, wedgePush: 8.2, wedgeDodge: 0.179, wedgeDef: 0, ramp: 0.48,
    sixSpd: 4.1, sixPush: 6.1, sixDodge: 3, sixDef: 0.063,
    invSpd: 2.7, invPush: 2.5, invDodge: 2.8, invDef: 0.15,
    camAim: 6.4, usAim: 3.4, usDodge: 4.6, touchAim: 3, touchDef: 0.1, lidarAim: 5.3, lidarTrack: 0.354, irAim: 4.5,
    gripDmg: 12.4, gripAcc: 20.9, grab: 0.177,
    hamDmg: 36.2, hamAcc: -21, windup: 2.2,
    spinDmg: 36.8, spinAcc: 3.9,
    flipDmg: 10.5, flipAcc: 4.4, flip: 0.787,
    drillDmg: 16.4, drillAcc: 0.136, pierce: 0.6,
    drumDmg: 29.6, drumAcc: 0.231, drumLow: 1.3,
    plowDmg: 11.6, plowAcc: 15.3, plowPush: 3.4, ram: 1.8,
    steel: 0.131, titanium: 0.08, plastic: 0.029, soak: 8.7,
    batS: 15, batM: 19, batL: 29,
    base: 44.2, aimK: 2.9, dodgeK: 0.95, aimFirst: 23, power: 16.5, powerAcc: 21.1, counter: 23.8, shield: 0.315, blind: 8.6,
    pushNeed: 1.8, pushTwo: 4.7, pushShield: 0.8, pushHeavy: 4.1, pushUnder: 0.53, pushOver: 2.7, heldPush: 1.7, defPush: 0.95,
    sideBase: 67.2, sideSpd: 0.512, sideDodge: 0.111, // sidestep: the chance to get out of the way
    again: 0.65, // guard break: the same stance twice in a row works this much as well
    brace: 1.6, // charge up with a tool that has no spin or wind-up: the next hit lands this much harder
    braceWh: 1, // and that brace costs this much, not a full charge-up
    powerWh: 2.5, pushWh: 1.5, // what a power attack and a push cost (the other moves' costs are in COST)
    pushAgain: 6.8, // a second push in a row: the enemy has dug in
    iniDice: 3.1, hitMin: 10, hitMax: 68.4,
    spin1: 0.11, spin2: 0.479, // a spinner at speed 1 and 2 hits this share of its full-speed hit
    dmgVar: 0.396, crit: 0.097, critX: 2, pushDice: 6, edgeSave: 0.045,
    shrinkAt: 8, turns: 12, scale: 1.5,
  };

  // front: how low the front is (0 = lowest). It decides who gets underneath for pushes and flips.
  // Positions never change (codes store them): new parts go at the END of their slot.
  function build() {
    return {
      body: [
        { n: "Wheels", d: "Fastest", tip: "The fastest drive: it usually moves first and can close in two spots at once. It's light, so pushers shove it around.", wt: 20, spd: K.wheelsSpd, push: K.wheelsPush, def: K.wheelsDef, dodge: K.wheelsDodge, front: 2 },
        { n: "Treads", d: "Strongest push, can't be grabbed", tip: "The strongest pusher and the toughest drive, and grippers can't grab it. It's the slowest, so it nearly always moves last.", wt: 34, spd: K.treadsSpd, push: K.treadsPush, def: K.treadsDef, dodge: K.treadsDodge, front: 2, heavy: true },
        { n: "Legs", d: "Best dodge", tip: "Dodges better than any other drive. Its tall front lets wedges and flippers get underneath.", wt: 26, spd: K.legsSpd, push: K.legsPush, def: K.legsDef, dodge: K.legsDodge, front: 3 },
        { n: "Wedge", d: "Lowest front, spinners glance off", tip: "The lowest front gets under everything, and flat spinners glance off it. Drums hit low fronts harder.", wt: 26, spd: K.wedgeSpd, push: K.wedgePush, def: K.wedgeDef, dodge: K.wedgeDodge, front: 0, ramp: K.ramp, slope: 35 },
        { n: "Six-wheel", d: "Grips the floor", tip: "Six wheels grip the floor, so a push can never shove it two spots at once. A steady all-rounder with a low front.", wt: 28, spd: K.sixSpd, push: K.sixPush, def: K.sixDef, dodge: K.sixDodge, front: 1, grip: true },
        { n: "Invertible", d: "Drives upside down", tip: "Drives upside down, so a flip never costs it a turn. It's slow and a weak pusher.", wt: 24, spd: K.invSpd, push: K.invPush, def: K.invDef, dodge: K.invDodge, front: 1, invert: true },
      ],
      // What each sensor misses comes from the sensor lessons (sensors.js); test/arena2.test.js checks they agree.
      sensor: [
        { n: "Camera", d: "Best aim, needs light", tip: "Aims best, but it needs light: in Lights out it can't see.", wt: 8, aim: K.camAim, needLight: true },
        { n: "Ultrasonic", d: "Hears it coming, dodges", tip: "Hears the enemy coming, so it dodges better. Soft foam soaks up its sound, and a wedge's sloped front hides from it at range.", wt: 5, aim: K.usAim, dodge: K.usDodge, tilt: true },
        { n: "Touch", d: "Light, a little armor", tip: "Light, and its bumper adds a little armor, but it only feels the enemy when they touch.", wt: 2, aim: K.touchAim, def: K.touchDef, contact: true },
        { n: "Lidar", d: "Tracks dodgers", tip: "Tracks dodgers: part of their dodge doesn't work against it. The heaviest sensor.", wt: 10, aim: K.lidarAim, track: K.lidarTrack },
        { n: "Infrared", d: "Light, only up close", tip: "Light and cheap, but it only sees the enemy up close, and black rubber soaks up its light.", wt: 3, aim: K.irAim, near: true },
      ],
      // The brain slot is the plan. A preset is a plan in the same rule words students use (see PLANS below).
      brain: [
        { n: "Bull", style: "Aggressive", d: "Rushes in and hits", tip: "Aggressive: it attacks every turn, and a power attack smashes a raised shield.", wt: 0 },
        { n: "Turtle", style: "Defensive", d: "Shields, then hits back", tip: "Defensive: it raises its shield when the enemy is ready to strike, then hits back. Near a pit, it pushes. With room for 3 rules, it also charges up while the enemy is out of reach.", wt: 0 },
        { n: "Owl", style: "Smart", d: "Gets ready, then strikes", tip: "Smart: it charges up from far away, then strikes hard once it's ready. With room for 3 rules, it also aims first when the shot is hard.", wt: 0 },
        { n: "Custom", style: "Your own", d: "Follows your rules", tip: "Does what your if-then rules say, checked top to bottom every turn.", wt: 0, custom: true },
        { n: "Fox", style: "Passive", d: "Dodges, sets a trap", tip: "Passive, with a trap: it sidesteps big hits and pushes, so a pusher can lunge past it into the pit.", wt: 0 },
        { n: "Octopus", style: "Control", d: "Pushes toward the pit", tip: "Control: it pushes the enemy toward the pit.", wt: 0 },
      ],
      tool: [
        { n: "Gripper", d: "Accurate, grabs", tip: "The most accurate tool, and a grab makes the enemy lose its next move. It can't grab treads.", wt: 10, dmg: K.gripDmg, acc: K.gripAcc, grab: K.grab },
        { n: "Hammer", d: "Huge hits, often misses", tip: "Misses a lot, but Charge up raises it for a hit more than twice as hard.", wt: 24, dmg: K.hamDmg, acc: K.hamAcc, windup: K.windup },
        { n: "Spinner", d: "Spins up, hits harder", tip: "Spins faster every turn, and the faster it spins the harder it hits. A hit, a miss or a push slows it down.", wt: 20, dmg: K.spinDmg, acc: K.spinAcc, spin: true, flat: true },
        { n: "Flipper", d: "Flips, costs a turn", tip: "Three shots of air: a flip throws the enemy back a spot and costs it a turn. It can't get under a lower front.", wt: 14, dmg: K.flipDmg, acc: K.flipAcc, flip: K.flip, gas: 3 },
        { n: "Drill", d: "Goes through armor", tip: "Goes through part of any armor, and almost all of titanium.", wt: 18, dmg: K.drillDmg, acc: K.drillAcc, pierce: K.pierce },
        { n: "Drum", d: "Upright spinner", tip: "A spinner that stands up: it spins up, hits low fronts harder and knocks a raised hammer down.", wt: 22, dmg: K.drumDmg, acc: K.drumAcc, spin: true, vert: true },
        { n: "Plow", d: "Accurate, pushes hard", tip: "Accurate, and it pushes much harder. Its ram hurts more the heavier and faster your robot is.", wt: 12, dmg: K.plowDmg, acc: K.plowAcc, pushBonus: K.plowPush, ram: true },
      ],
      armor: [
        { n: "No armor", d: "Weight for other parts", tip: "No weight at all, so there's more left for everything else.", wt: 0, def: 0 },
        { n: "Steel", d: "Stops the most", tip: "Stops the most of every hit, but it's the heaviest armor.", wt: 14, def: K.steel },
        { n: "Titanium", d: "Light and strong", tip: "Light and strong, but drills go almost straight through it.", wt: 8, def: K.titanium, pierceWeak: true },
        { n: "Plastic", d: "Soaks up big hits", tip: "Soaks up spinner, drum and hammer hits until it's used up.", wt: 6, def: K.plastic, soak: K.soak },
      ],
      battery: [
        { n: "Small", d: "Light", tip: "Light, but power attacks and charge-ups drain it fast.", wt: 3, wh: K.batS },
        { n: "Standard", d: "Most fights", tip: "Enough watt-hours for most fights.", wt: 5, wh: K.batM },
        { n: "Big", d: "The whole fight", tip: "Lasts the whole fight with charge-ups to spare, but it's the heaviest.", wt: 8, wh: K.batL },
      ],
    };
  }
  const PARTS = build();
  // Change numbers (the tuner, tests) and rebuild PARTS in place, so anything holding PARTS sees them.
  function setK(o) {
    Object.assign(K, o || {});
    const p = build();
    for (const s in p) PARTS[s].splice(0, PARTS[s].length, ...p[s]);
  }

  const MAXW = 75;
  const SLOTS = ["body", "sensor", "brain", "tool", "armor", "battery"];
  const SPIN = (s) => [0, K.spin1, K.spin2, 1][s]; // how hard a spinner hits at each speed (its energy grows with speed squared)
  // Battery: every move but aim first costs watt-hours, like the Power Lab's (E4, M12)
  const COST = { attack: 1, aim: 0, shield: 1, close: 1, back: 1, charge: 2, side: 1, counter: 1 }; // a power attack and a push cost K.powerWh and K.pushWh
  const SPIN_WH = 0.5; // a spinner spends this every turn it spins up
  // What a move costs this robot: bracing a tool with no spin or wind-up is cheaper than a full charge-up
  function costOf(k, tool) {
    if (k === "charge" && tool && !tool.spin && !tool.windup) return K.braceWh;
    if (k === "power") return K.powerWh;
    if (k === "push") return K.pushWh;
    return COST[k];
  }

  // One rule language: IF something is true, DO a move; the first true rule wins; otherwise attack.
  // Positions 0-4 of IF and 0-3 of DO are Classic's words, so Classic codes keep their meaning.
  // Never reorder these: codes store positions.
  const IF = [
    { n: "always" },
    { n: "my health is below", v: [75, 50, 25] },
    { n: "the enemy's health is below", v: [75, 50, 25] },
    { n: "my hit chance is below", v: [80, 60, 40], pct: true },
    { n: "the enemy's shield is up" },
    { n: "the enemy is out of reach" },
    { n: "battery below half", v: ["mine", "the enemy's"], say: ["my battery is below half", "the enemy's battery is below half"] },
    { n: "ready to strike", v: ["me", "the enemy"], say: ["I'm ready to strike", "the enemy is ready to strike"] }, // aimed or charged up
    { n: "near a pit", v: ["me", "the enemy"], say: ["I'm near a pit", "the enemy is near a pit"] },
    { n: "the enemy's last move was", v: ["an attack", "a shield", "a push", "getting ready", "a sidestep"] }, // getting ready: aim first or charge up
  ];
  const DO = ["attack", "power attack", "aim first", "shield", "close in", "back off", "charge up", "push", "sidestep"];
  const MOVES = ["attack", "power", "aim", "shield", "close", "back", "charge", "push", "side"]; // DO's keys, same order
  const LASTKIND = { attack: 0, power: 0, counter: 0, shield: 1, push: 2, charge: 3, aim: 3, side: 4 };
  const CAPS = [2, 3, 5, 8]; // the room's brain class: how many rules a plan may have
  const R = (c, v, a) => ({ c, v, a });
  // Each preset in versions that fit a cap: the longest version that fits is used. "Otherwise: attack" is never a rule.
  const PLANS = [
    { 2: [R(4, 0, 1)] }, // Bull: IF the enemy's shield is up -> power attack
    { 2: [R(7, 1, 3), R(8, 0, 7)], 3: [R(7, 1, 3), R(8, 0, 7), R(5, 0, 6)] }, // Turtle: IF the enemy is ready to strike -> shield; IF I'm near a pit -> push; IF the enemy is out of reach -> charge up
    { 2: [R(5, 0, 6), R(7, 0, 1)], 3: [R(5, 0, 6), R(7, 0, 1), R(3, 2, 2)] }, // Owl: strike when ready before aiming, and aim only when the shot is hard (below 40%), or it aims forever
    null, // Custom: the robot's own rules
    { 2: [R(7, 1, 8), R(8, 0, 8)], 3: [R(7, 1, 8), R(9, 2, 8), R(8, 0, 8)], 5: [R(7, 1, 8), R(9, 2, 8), R(8, 0, 8), R(6, 1, 1)] }, // Fox
    { 2: [R(8, 1, 7), R(7, 1, 7)] }, // Octopus: IF the enemy is near a pit -> push; IF the enemy is ready to strike -> push
  ];
  function presetRules(brain, cap = 5) {
    const p = PLANS[brain];
    if (!p) return [];
    let best = null;
    for (const k of Object.keys(p).map(Number).sort((x, y) => x - y)) if (k <= cap || !best) best = p[k];
    return best.map((r) => ({ ...r }));
  }
  function rulesOf(b, cap = 5) {
    if (PARTS.brain[b.brain] && PARTS.brain[b.brain].custom) return Array.isArray(b.rules) ? b.rules.slice(0, cap) : []; // the room's cap counts for your own rules too
    return presetRules(b.brain, cap);
  }
  function ruleText(r) {
    const c = IF[r.c];
    let w = c.say ? c.say[r.v] : c.n;
    if (c.v && !c.say) w += " " + c.v[r.v] + (c.pct ? "%" : "");
    return r.c === 0 ? `ALWAYS ${DO[r.a]}` : `IF ${w} → ${DO[r.a]}`;
  }

  // Arena of the day: announced before building. Each one blinds one sensor, by the sensor lessons' rules.
  const ARENAS = [
    { id: "normal", n: "Normal", d: "Nothing changes." },
    { id: "dark", n: "Lights out", d: "A camera needs light.", dark: true },
    { id: "foam", n: "Foam bumpers", d: "Soft foam soaks up sound, so ultrasonic can't hear the enemy.", foam: true },
    { id: "black", n: "Black rubber", d: "Black rubber soaks up infrared light.", black: true },
  ];
  const arenaOf = (a) => ARENAS.find((x) => x.id === a) || (a && typeof a === "object" ? a : ARENAS[0]);

  // What a sensor can see of the enemy d spots away (about half a meter each, SPOT). From the sensor lessons
  // (sensors.js, checked by test/arena2.test.js): the camera needs light; ultrasonic misses soft foam, and a
  // wedge's front sloped past its cone at range; infrared misses black rubber and reaches about 0.8 m, one spot.
  // Next to each other counts as touching, so touch feels the enemy only there.
  const SPOT = 0.5;
  function canSee(sensor, enemyBody, d, arena) {
    if (sensor.contact && d > 1) return false;
    if (sensor.near && (d > 1 || arena.black)) return false;
    if (sensor.needLight && arena.dark) return false;
    if (sensor.tilt && (arena.foam || (enemyBody.slope && d > 1))) return false;
    return true;
  }

  const WEIGHT_CLASSES = [{ kg: 50, n: "Lightweight" }, { kg: 75, n: "Standard" }, { kg: 100, n: "Open" }];
  const weight = (b) => SLOTS.reduce((s, k) => s + PARTS[k][b[k] | 0].wt, 0);
  const legal = (b, maxw = MAXW) => weight(b) <= maxw;

  // ---------------- what the builder shows (BAT-2): every number comes from the fight's own formulas ----------------
  function statsOf(b) {
    const body = PARTS.body[b.body], sensor = PARTS.sensor[b.sensor], tool = PARTS.tool[b.tool], armor = PARTS.armor[b.armor], wt = weight(b);
    return {
      wt,
      hit: Math.round(tool.dmg * K.scale), // a hit's average damage before armor (a spinner or drum at full speed, a hammer without its wind-up)
      aim: Math.round(clamp(K.base + sensor.aim * K.aimK + (tool.acc || 0), 5, K.hitMax)), // the chance to hit a robot that doesn't dodge, while the sensor sees it
      dodge: Math.round((body.dodge + (sensor.dodge || 0)) * K.dodgeK), // taken off the enemy's chance to hit (Ultrasonic's part only while it hears the enemy)
      spd: body.spd,
      push: Math.round((body.push + (tool.pushBonus || 0) + wt / 20) * 10) / 10,
      armor: Math.round((armor.def + body.def + (sensor.def || 0)) * 100), // the share of each hit's damage that's stopped
      wh: PARTS.battery[b.battery].wh,
    };
  }
  // A short, true line for each move, in DO's order (the rules editor shows the picked move's line).
  const DO_TIPS = [
    "Swing your tool. The enemy has to be right next to you.",
    "A harder hit that misses more often and smashes through a shield. It uses more battery.",
    "Skip this attack. Your next one is much more likely to hit, and aiming uses no battery.",
    "Block most of the enemy's next hit and make yourself harder to push, then hit back if it hits your shield.",
    "Drive one spot toward the enemy (two for the fastest robots, if they can see it).",
    "Drive one spot away from the enemy (two for the fastest robots). Watch for the pit behind you.",
    "Get ready for a bigger next hit: a spinner or drum spins up, a hammer winds up, other tools brace.",
    "Shove the enemy toward a pit. It moves only when your push beats its grip.",
    "Slip out of the way of the enemy's next attack or push. Fast, dodgy robots do it best.",
  ];
  const OTHERWISE = "Otherwise: attack";
  // Cadets (grades 1-3) build with picture words (battle plan §7): four things to notice, each with its picture, and the
  // six moves the animals' 2-rule plans use. Each entry: [IF position, its choice, picture, the words].
  const CADET = {
    IF: [[4, 0, "🛡️", "the enemy's shield is up"], [5, 0, "📏", "the enemy is too far to hit"], [7, 0, "🎯", "I'm ready to strike"], [7, 1, "🎯", "the enemy is ready to strike"], [8, 0, "🕳️", "I'm near a pit"], [8, 1, "🕳️", "the enemy is near a pit"]],
    DO: [[0, "👊"], [1, "💥"], [3, "🛡️"], [6, "⚡"], [7, "✋"], [8, "↔️"]],
  };
  function cadetText(r) {
    const c = CADET.IF.find((x) => x[0] === r.c && x[1] === r.v), d = CADET.DO.find((x) => x[0] === r.a);
    return c && d ? `${c[2]} WHEN ${c[3]} → ${d[1]} ${DO[r.a]}` : ruleText(r);
  }
  // The rules editor's warnings, worked out from the rules alone. The "never" lines are measured claims (test/arena2.test.js):
  // an ALWAYS close in or back off never hurts the enemy, an ALWAYS push never swings the tool, an ALWAYS sidestep only
  // attacks with an empty battery, and an ALWAYS shield only hits back after a blocked hit.
  const MOVE_ONLY = [4, 5], NO_SWING = [4, 5, 7];
  function ruleNotes(rules, cap = CAPS[CAPS.length - 1]) {
    const out = [];
    let always = -1;
    rules.forEach((r, i) => {
      if (i >= cap) return out.push({ rule: i, text: `Rule ${i + 1} won't run: this game allows ${cap} rule${cap === 1 ? "" : "s"}.` });
      if (always >= 0) return out.push({ rule: i, text: `Rule ${i + 1} never runs: rule ${always + 1} is ALWAYS, so it fires first every turn.` });
      const j = rules.findIndex((q, k) => k < i && q.c === r.c && q.v === r.v);
      if (j >= 0) out.push({ rule: i, text: `Rule ${i + 1} never runs: rule ${j + 1} checks the same thing first.` });
      if (r.c === 0) always = i;
    });
    if (always >= 0) {
      const a = rules[always].a, moves = rules.slice(0, always + 1).map((q) => q.a), n = always + 1, w = `rule ${n} is ALWAYS ${DO[a]}`;
      if (moves.every((m) => MOVE_ONLY.includes(m))) out.push({ rule: always, text: `This robot can never hurt the enemy: ${w}, so it never gets to "${OTHERWISE}".` });
      else if (moves.every((m) => NO_SWING.includes(m))) out.push({ rule: always, text: `This robot never swings its tool: it only moves and pushes, and ${w}.` });
      else if (a === 8 && moves.slice(0, -1).every((m) => NO_SWING.includes(m))) out.push({ rule: always, text: `This robot only attacks once its battery is empty: ${w}.` });
      else if (a === 3 && moves.slice(0, -1).every((m) => NO_SWING.includes(m))) out.push({ rule: always, text: `This robot only hits back after blocking a hit: ${w}.` });
    }
    return out;
  }

  // ---------------- saved robots and codes: one saved robot per rule set (battle plan §7 "Codes", §13) ----------------
  const SET = "new"; // the rule-set field every New-rules robot carries; a Classic robot has none
  const COLORS = 6; // the same six paints as Classic (Engine.COLORS)
  const RULE_MAX = CAPS[CAPS.length - 1];
  const B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const cleanName = (n, max = 10) => String(n || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, max);
  // A whole number, or digits in a string; never null, "", true or 1.5 (+x would read those as parts).
  const int = (x) => (Number.isInteger(x) ? x : typeof x === "string" && /^\d{1,3}$/.test(x) ? +x : NaN);
  // Validate a New-rules robot that arrives from a client: every part, the plan, the paint, up to 8 rules, the weight.
  function sanitizeBot(b, maxw = MAXW) {
    if (!b || typeof b !== "object") return null;
    const out = { name: cleanName(b.name) || "BOT" };
    for (const k of SLOTS) { const v = int(b[k]); if (!(v >= 0 && v < PARTS[k].length)) return null; out[k] = v; }
    const c = int(b.color); if (!(c >= 0 && c < COLORS)) return null; out.color = c;
    if (weight(out) > maxw) return null;
    if (PARTS.brain[out.brain].custom) {
      if (b.rules != null && !Array.isArray(b.rules)) return null;
      const rules = b.rules || [];
      if (rules.length > RULE_MAX) return null;
      out.rules = [];
      for (const r of rules) {
        if (!r || typeof r !== "object") return null;
        const ci = int(r.c), v = int(r.v), a = int(r.a), cond = IF[ci];
        if (!cond || !(v >= 0 && v < (cond.v ? cond.v.length : 1)) || !(a >= 0 && a < DO.length)) return null;
        out.rules.push({ c: ci, v, a });
      }
    }
    const look = Paintshop && b.look != null ? Paintshop.clean(b.look) : null; // looks never change a fight; a bad one is dropped
    if (look) out.look = look;
    out.set = SET;
    return out;
  }
  // A Classic robot in a New room: its parts, plan and rules keep their positions, with No armor and a Standard battery.
  const fromClassic = (b, maxw = MAXW) => (b && typeof b === "object" ? sanitizeBot({ ...b, armor: 0, battery: 1 }, maxw) : null);
  // Today's code (NAME-bsbtc), a dot, armor and battery, then each Custom rule as three base-36 letters (condition, choice,
  // move). Old copies of the game refuse the dot instead of reading the robot wrong.
  const codeOf = (b) => `${b.name || "BOT"}-${b.body}${b.sensor}${b.brain}${b.tool}${b.color}.${b.armor}${b.battery}` + (b.rules && b.rules.length ? "-" + b.rules.map((r) => B36[r.c] + B36[r.v] + B36[r.a]).join("") : "");
  // A New code, or an old one (read with fromClassic). Anything else: null.
  function parseCode(code, maxw = MAXW) {
    const s = String(code).trim().toUpperCase().replace(/\s+/g, "");
    const m = s.match(/^([A-Z0-9]{1,10})-?([0-9])([0-9])([0-9])([0-9])([0-9])\.([0-9])([0-9])(?:-((?:[0-9A-Z]{3}){1,8}))?$/);
    if (m) {
      const rules = m[9] ? m[9].match(/.../g).map((t) => ({ c: B36.indexOf(t[0]), v: B36.indexOf(t[1]), a: B36.indexOf(t[2]) })) : undefined;
      return sanitizeBot({ name: m[1], body: +m[2], sensor: +m[3], brain: +m[4], tool: +m[5], color: +m[6], armor: +m[7], battery: +m[8], rules }, maxw);
    }
    const o = s.match(/^([A-Z0-9]{1,10})-?([0-9])([0-9])([0-9])([0-9])([0-5])(?:-([0-9]{3}|[0-9]{6}|[0-9]{9}))?$/); // Classic's own pattern
    if (!o) return null;
    const rules = o[7] ? o[7].match(/.../g).map((t) => ({ c: +t[0], v: +t[1], a: +t[2] })) : undefined;
    return fromClassic({ name: o[1], body: +o[2], sensor: +o[3], brain: +o[4], tool: +o[5], color: +o[6], rules }, maxw);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A fight. opts: arena (an ARENAS id), cap (the room's brain class; picks the presets' versions).
  // Spots 1-7, pits past each end, start on 3 and 5; from the 9th turn the floor shrinks to 2-6.
  // Events (t = turn from 0): turn (a snapshot), think (what each robot chose and which rule: -1 = Otherwise,
  // "counter" = the free counterattack), act (what it did and what happened), shrink, pit, save (edge save), end.
  function simulate(A, B, seed, opts = {}) {
    const rnd = rng(seed);
    const arena = arenaOf(opts.arena);
    const cap = opts.cap || 5;
    const bots = [A, B];
    const P = bots.map((b) => ({ body: PARTS.body[b.body], sensor: PARTS.sensor[b.sensor], tool: PARTS.tool[b.tool], armor: PARTS.armor[b.armor], bat: PARTS.battery[b.battery], wt: weight(b), rules: rulesOf(b, cap) }));
    const S = bots.map((b, i) => ({
      pos: i === 0 ? 3 : 5, hp: 100, wh: P[i].bat.wh, spin: P[i].tool.spin ? 1 : 0, raised: false, aimed: false, revved: false,
      shield: false, side: false, sideOk: 0, shieldX: 1, counter: false, prev: "", held: false, flipped: false, saved: false, last: -1,
      gas: P[i].tool.gas || 0, soak: P[i].armor.soak || 0, see: true, fired: -1, pushedLast: false, stats: { dmg: 0, attacks: 0, control: 0 },
    }));
    const ev = [];
    let result = null, lo = 1, hi = 7, turn = 0, cur = null;
    const dist = () => Math.abs(S[0].pos - S[1].pos);
    const dirTo = (i) => Math.sign(S[1 - i].pos - S[i].pos);
    const sag = (i) => (S[i].wh <= 0 ? 2 : S[i].wh < P[i].bat.wh * 0.25 ? 1 : 0);
    const speed = (i) => P[i].body.spd - sag(i) * 2;
    const charged = (i) => S[i].raised || S[i].aimed || S[i].revved; // ready to strike: aimed or charged up (a spinner just spun up). A spinner merely at full speed doesn't count, or a defender reacting to it never stops sidestepping or shielding
    const nearPit = (i) => S[i].pos <= lo || S[i].pos >= hi;
    const r1 = (x) => Math.round(x * 10) / 10;
    const snap = () => ({ pos: [S[0].pos, S[1].pos], hp: [Math.max(0, S[0].hp), Math.max(0, S[1].hp)], wh: [r1(Math.max(0, S[0].wh)), r1(Math.max(0, S[1].wh))] });
    const sees = (i) => canSee(P[i].sensor, P[1 - i].body, dist(), arena);
    // A sensor that can't see gives no aim, tracking or dodge help
    function chance(i) {
      const o = 1 - i, me = P[i], op = P[o];
      const seeMe = sees(i), seeOp = sees(o);
      const dodge = S[o].held || S[o].flipped ? 0 : op.body.dodge + (seeOp ? op.sensor.dodge || 0 : 0) - (op.tool.vert && S[o].spin >= 2 ? 3 : 0);
      let c = K.base + (seeMe ? me.sensor.aim * K.aimK : 0) + (me.tool.acc || 0) - Math.max(0, dodge) * (1 - (seeMe ? me.sensor.track || 0 : 0)) * K.dodgeK;
      if (S[i].aimed) c += K.aimFirst;
      return clamp(c, K.hitMin, K.hitMax);
    }
    const spend = (i, k) => { S[i].wh = Math.max(0, S[i].wh - costOf(k, P[i].tool)); };
    function move(i, toward, steps) {
      const d = toward ? dirTo(i) : -dirTo(i);
      for (let k = 0; k < steps; k++) {
        const nx = S[i].pos + d;
        if (nx === S[1 - i].pos || nx < lo || nx > hi) break;
        S[i].pos = nx;
      }
    }
    function fall(o, by) { result = { winner: by, how: "pit" }; ev.push({ t: turn, k: "pit", i: o, by }); }
    function shove(i, steps) { // push the enemy away from i; true if it went in a pit
      const o = 1 - i, d = dirTo(i);
      for (let k = 0; k < steps; k++) {
        S[o].pos += d;
        if (S[o].pos < lo || S[o].pos > hi) {
          if (!S[o].saved && rnd() < K.edgeSave) { S[o].saved = true; S[o].pos -= d; ev.push({ t: turn, k: "save", i: o }); return false; }
          fall(o, i); return true;
        }
        if (S[i].pos + d !== S[o].pos) S[i].pos += d;
      }
      return false;
    }
    // a stance (shield or sidestep) lasts until the enemy's next move, whatever it is
    function stanceUsed(o) { S[o].shield = false; S[o].side = false; }
    function hit(i, power, counter) {
      const o = 1 - i, me = P[i], op = P[o], T = me.tool;
      let c = chance(i) - (power ? K.powerAcc : 0);
      if (!sees(i)) { c -= K.blind; cur.blind = true; } // checked again at the moment of the swing
      cur.chance = Math.round(clamp(c, 5, K.hitMax));
      S[i].stats.attacks++;
      const wasRaised = S[i].raised;
      S[i].aimed = false; S[i].raised = false; S[i].revved = false;
      if (S[o].side && rnd() < S[o].sideOk) {
        S[o].stats.control++; cur.dodged = true;
        if (T.spin) S[i].spin = Math.max(1, S[i].spin - 1);
        stanceUsed(o); return;
      }
      if (rnd() * 100 >= clamp(c, 5, K.hitMax)) {
        cur.miss = true;
        if (T.spin) S[i].spin = Math.max(1, S[i].spin - 1);
        stanceUsed(o);
        return;
      }
      let d = T.dmg * K.scale * (1 - K.dmgVar / 2 + rnd() * K.dmgVar);
      const crit = rnd() < K.crit;
      if (crit) d *= K.critX;
      if (T.spin) { d *= SPIN(S[i].spin); cur.spin = S[i].spin; }
      if (wasRaised) { d *= T.windup || K.brace; cur.charged = true; }
      if (power) d += K.power;
      if (counter) d += K.counter;
      if (sag(i)) { d *= sag(i) === 2 ? 0.5 : 0.8; cur.sag = sag(i); }
      if (T.flat && op.body.ramp) { d *= op.body.ramp; cur.glance = true; }
      if (T.vert && op.body.front <= 1) { d *= K.drumLow; cur.low = true; }
      let armor = op.armor.def + op.body.def + (op.sensor.def || 0);
      if (T.pierce) { armor *= op.armor.pierceWeak ? 0.2 : 1 - T.pierce; cur.pierce = true; }
      d *= 1 - armor;
      if (S[o].soak > 0 && (T.spin || T.windup)) { const s = Math.min(S[o].soak, d * 0.6); S[o].soak -= s; d -= s; cur.soak = Math.round(s); }
      const blocked = S[o].shield && !power;
      if (blocked) { d *= 1 - (1 - K.shield) * S[o].shieldX; cur.blocked = true; if (S[o].shieldX < 1) cur.cracked = true; }
      else if (power && S[o].shield) cur.smash = true;
      d = Math.max(1, Math.round(d));
      if (blocked) S[o].counter = true;
      stanceUsed(o);
      S[o].hp -= d; S[i].stats.dmg += d;
      cur.hit = true; cur.dmg = d;
      if (crit) cur.crit = true;
      if (T.spin) S[i].spin = 1;
      if (T.vert && S[o].raised) { S[o].raised = false; cur.knock = true; }
      if (T.grab && !op.body.heavy && rnd() < T.grab) { S[o].held = true; S[i].stats.control++; cur.grab = true; }
      if (T.flip && S[i].gas > 0) {
        S[i].gas--; cur.gas = S[i].gas;
        if (op.body.front >= me.body.front && !blocked && rnd() < T.flip) {
          if (!op.body.invert) S[o].flipped = true; else cur.lands = true;
          if (op.tool.spin) { S[o].spin = 0; S[o].revved = false; }
          S[i].stats.control += 2;
          cur.flip = true;
          if (shove(i, 1)) return;
        }
      }
      if (T.ram) { const m = Math.round((K.ram * P[i].wt * Math.max(1, speed(i))) / 100); S[o].hp -= m; S[i].stats.dmg += m; cur.ram = m; }
    }
    function push(i) {
      const o = 1 - i, me = P[i], op = P[o];
      S[i].stats.attacks++;
      if (S[o].side && rnd() < S[o].sideOk) { // they step aside and i lunges past them
        stanceUsed(o);
        S[o].stats.control += 2;
        const d = dirTo(i), past = S[o].pos + d;
        cur.dodged = true; cur.lunge = true;
        if (past < lo || past > hi) {
          if (!S[i].saved && rnd() < K.edgeSave) { S[i].saved = true; ev.push({ t: turn, k: "save", i }); return; }
          fall(i, o); return;
        }
        S[i].pos = past;
        return;
      }
      let p = me.body.push + (me.tool.pushBonus || 0) + me.wt / 20 + (sag(i) ? -2 : 0) + rnd() * K.pushDice;
      const q = op.body.push * K.defPush + op.wt / 20 + rnd() * K.pushDice + (S[o].shield ? K.pushShield : 0) + (op.body.heavy ? K.pushHeavy : 0) + K.pushNeed + (S[i].pushedLast ? K.pushAgain : 0);
      if (S[i].pushedLast) cur.dug = true;
      stanceUsed(o);
      if (me.body.front < op.body.front) p += K.pushUnder; else if (me.body.front > op.body.front) p -= K.pushOver;
      if (S[o].held) p += K.heldPush;
      if (p <= q) { cur.fail = true; return; }
      S[i].stats.control += 1;
      if (op.tool.spin) { S[o].spin = Math.max(0, S[o].spin - 1); S[o].revved = false; }
      cur.pushed = p - q >= K.pushTwo ? 2 : 1;
      if (cur.pushed === 2 && op.body.grip) { cur.pushed = 1; cur.grip = true; } // six wheels grip the floor
      shove(i, cur.pushed);
    }
    function state(i) {
      const o = 1 - i;
      return {
        mine: S[i].hp, theirs: S[o].hp, chance: chance(i) - (S[i].see ? 0 : K.blind), shield: S[o].shield, out: dist() > 1,
        lowMe: S[i].wh < P[i].bat.wh / 2, lowThem: S[o].wh < P[o].bat.wh / 2, last: S[o].last, see: S[i].see,
      };
    }
    function ruleTrue(i, r, st) {
      const v = IF[r.c].v ? IF[r.c].v[r.v] : 0;
      // a robot that can't see the enemy can't read anything about it; touch and infrared do know nothing is near
      if (!st.see && r.c === 5) return !!(P[i].sensor.contact || P[i].sensor.near) && st.out;
      if (!st.see && (r.c === 2 || r.c === 4 || r.c === 9 || (r.c >= 6 && r.c <= 8 && r.v === 1))) return false;
      switch (r.c) {
        case 0: return true;
        case 1: return st.mine < v;
        case 2: return st.theirs < v;
        case 3: return st.chance < v;
        case 4: return st.shield;
        case 5: return st.out;
        case 6: return r.v === 0 ? st.lowMe : st.lowThem;
        case 7: return r.v === 0 ? charged(i) : charged(1 - i);
        case 8: return r.v === 0 ? nearPit(i) : nearPit(1 - i);
        case 9: return st.last === r.v;
      }
      return false;
    }
    function brain(i) {
      S[i].ok = null;
      if (S[i].counter) { S[i].fired = "counter"; return "counter"; }
      const rules = P[i].rules, st = state(i);
      S[i].ok = []; // every rule that was true this turn, so the fight can say why a rule didn't run (no dice: it changes nothing)
      for (let k = 0; k < rules.length; k++) if (ruleTrue(i, rules[k], st)) S[i].ok.push(k);
      if (S[i].ok.length) { const k = S[i].ok[0]; S[i].fired = k; return MOVES[rules[k].a]; }
      S[i].fired = -1;
      return "attack"; // Otherwise: attack
    }
    function act(i, want) {
      const o = 1 - i;
      let a = want;
      cur = { t: turn, k: "act", i, want, move: a };
      ev.push(cur);
      if (S[i].flipped) { S[i].flipped = false; cur.move = "right"; cur.why = "flipped"; stanceUsed(o); Object.assign(cur, snap()); return; }
      if (S[i].wh <= 0 && (a === "charge" || a === "power" || a === "side")) { a = "attack"; cur.why = "empty"; }
      if ((a === "attack" || a === "power" || a === "push" || a === "counter") && dist() > 1) { if (a === "counter") S[i].counter = false; a = "close"; cur.why = "reach"; }
      if (a === "back" && S[i].held) { a = "attack"; cur.why = "held"; }
      // already aimed or charged: the robot swings instead of waiting again
      if ((a === "aim" && S[i].aimed) || (a === "charge" && (S[i].raised || (P[i].tool.spin && S[i].spin >= 3)))) { a = dist() > 1 ? "close" : "attack"; cur.why = "ready"; }
      // an aim or a wind-up lasts one turn: anything but a swing loses it
      if (a !== "attack" && a !== "power" && a !== "counter" && a !== "aim" && a !== "charge") { S[i].aimed = false; S[i].raised = false; S[i].revved = false; }
      if (a === "charge") S[i].aimed = false;
      if (a === "aim") { S[i].raised = false; S[i].revved = false; }
      cur.move = a;
      spend(i, a);
      S[i].last = LASTKIND[a] != null ? LASTKIND[a] : -1;
      const prev = S[i].prev;
      S[i].prev = a;
      S[i].pushedLast = a === "push" && prev === "push";
      if (a === "close") { const from = S[i].pos; move(i, true, speed(i) >= 5 && S[i].see ? 2 : 1); cur.from = from; cur.to = S[i].pos; stanceUsed(o); }
      else if (a === "back") { const from = S[i].pos; move(i, false, speed(i) >= 5 ? 2 : 1); cur.from = from; cur.to = S[i].pos; stanceUsed(o); }
      else if (a === "shield") { stanceUsed(o); S[i].shield = true; S[i].shieldX = prev === "shield" ? K.again : 1; if (prev === "shield") cur.again = true; }
      else if (a === "side") {
        stanceUsed(o); S[i].side = true;
        const ok = (K.sideBase + (speed(i) - speed(o)) * K.sideSpd + (P[i].body.dodge + (P[i].sensor.dodge || 0)) * K.sideDodge) / 100;
        S[i].sideOk = clamp(ok, 0.1, 0.9) * (prev === "side" ? K.again : 1);
        if (prev === "side") cur.again = true;
      }
      else if (a === "aim") { stanceUsed(o); S[i].aimed = true; }
      else if (a === "charge") { stanceUsed(o); if (P[i].tool.spin) { S[i].spin = Math.min(3, S[i].spin + 1); cur.spin = S[i].spin; S[i].revved = true; } else S[i].raised = true; }
      else if (a === "attack" || a === "power") hit(i, a === "power", false);
      else if (a === "counter") { S[i].counter = false; hit(i, false, true); }
      else if (a === "push") push(i);
      if (S[o].hp <= 0 && !result) result = { winner: i, how: "ko" };
      Object.assign(cur, snap());
    }
    let half = null, played = 0;
    for (turn = 0; turn < K.turns && !result; turn++) {
      played = turn + 1;
      if (turn === K.turns / 2) half = [S[0].hp, S[1].hp];
      if (turn === K.shrinkAt) {
        lo = 2; hi = 6;
        ev.push({ t: turn, k: "shrink", floor: [lo, hi] });
        const out = [0, 1].map((i) => S[i].pos < lo || S[i].pos > hi);
        if (out[0] && out[1]) for (const i of [0, 1]) S[i].pos = clamp(S[i].pos, lo, hi); // both caught: nobody falls
        else for (let i = 0; i < 2; i++) if (out[i]) fall(i, 1 - i);
        if (result) break;
      }
      for (let i = 0; i < 2; i++) if (P[i].tool.spin && S[i].wh > 0) { S[i].spin = Math.min(3, S[i].spin + 1); S[i].wh -= SPIN_WH; }
      S[0].see = sees(0); S[1].see = sees(1);
      const score = [0, 1].map((i) => [S[i].stats.dmg, S[i].stats.attacks, S[i].stats.control]); // the judges' tally so far: hits, pressure, control
      ev.push({ t: turn, k: "turn", ...snap(), floor: [lo, hi], see: [S[0].see, S[1].see], spin: [S[0].spin, S[1].spin], charged: [charged(0), charged(1)], score });
      const plan = [brain(0), brain(1)];
      for (let i = 0; i < 2; i++) ev.push(S[i].ok ? { t: turn, k: "think", i, move: plan[i], rule: S[i].fired, ok: S[i].ok } : { t: turn, k: "think", i, move: plan[i], rule: S[i].fired });
      const ini = [speed(0) + rnd() * K.iniDice, speed(1) + rnd() * K.iniDice];
      const order = ini[0] > ini[1] || (ini[0] === ini[1] && rnd() < 0.5) ? [0, 1] : [1, 0];
      for (const i of order) {
        if (result) break;
        if (S[i].held) { S[i].held = false; ev.push({ t: turn, k: "act", i, want: plan[i], move: "held", why: "held", ...snap() }); continue; }
        act(i, plan[i]);
      }
    }
    if (!result) {
      const td = S[0].stats.dmg + S[1].stats.dmg || 1, ta = S[0].stats.attacks + S[1].stats.attacks || 1, tc = S[0].stats.control + S[1].stats.control || 1;
      const part = (i) => [(5 * S[i].stats.dmg) / td, (3 * S[i].stats.attacks) / ta, (3 * S[i].stats.control) / tc];
      const card = [part(0), part(1)], pts = card.map((c) => c[0] + c[1] + c[2]);
      result = { winner: pts[0] === pts[1] ? (rnd() < 0.5 ? 0 : 1) : pts[0] > pts[1] ? 0 : 1, how: "judges", pts: pts.map(r1), card: card.map((c) => c.map(r1)) };
    }
    ev.push(result.card ? { t: played - 1, k: "end", winner: result.winner, how: result.how, pts: result.pts, card: result.card } : { t: played - 1, k: "end", winner: result.winner, how: result.how });
    return { ...result, turns: played, half, hp: [Math.max(0, S[0].hp), Math.max(0, S[1].hp)], wh: [r1(Math.max(0, S[0].wh)), r1(Math.max(0, S[1].wh))], events: ev };
  }

  // ---------------- reading the fight (BAT-3, battle plan §10) ----------------
  // Words for the board's log (say), each robot's own turn-by-turn story ("Why did my robot do that?": timeline), why a
  // rule didn't run (unused), and why the winner won with a tip for the loser (explain). Every sentence is read from the
  // fight's events; the tips' claims about the rules are checked in test/arena2-words.test.js, like the part tips.
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + "s"}`;
  const ATTACKS = ["attack", "power", "counter"];
  // what a robot can't see, and why, in the sensor lessons' words
  function blindWhy(sensor, enemyBody, d, arena) {
    if (sensor.contact && d > 1) return "a touch sensor only feels the enemy when they touch";
    if (sensor.near && arena.black) return "black rubber soaks up infrared light";
    if (sensor.near && d > 1) return "infrared only sees up close";
    if (sensor.needLight && arena.dark) return "a camera needs light";
    if (sensor.tilt && arena.foam) return "soft foam soaks up sound";
    if (sensor.tilt && enemyBody.slope) return "the wedge's sloped front bounces sound away";
    return "it couldn't see the enemy";
  }
  // rules about the enemy read false while a robot can't see it (out of reach too, except for touch and infrared)
  const aboutEnemy = (r, sensor) => r.c === 2 || r.c === 4 || r.c === 9 || (r.c >= 6 && r.c <= 8 && r.v === 1) || (r.c === 5 && !sensor.contact && !sensor.near);
  // a fired rule's reason, in the first person and the past tense
  function because(r, k) {
    const v = IF[r.c].v ? IF[r.c].v[r.v] : null;
    return [`My rule ${k + 1} says ALWAYS ${DO[r.a]}`, `My health was below ${v}`, `The enemy's health was below ${v}`, `My hit chance was below ${v}%`,
      "I saw the enemy's shield was up", "The enemy was out of reach", r.v ? "The enemy's battery was below half" : "My battery was below half",
      r.v ? "I saw the enemy was ready to strike" : "I was ready to strike", r.v ? "The enemy was near a pit" : "I was near a pit", `The enemy's last move was ${v}`][r.c];
  }
  const SENSOR_WORD = ["camera", "ultrasonic sensor", "touch sensor", "lidar", "infrared sensor"]; // "my camera", "my touch sensor"
  const DID = { attack: "attacked", power: "used a power attack", aim: "aimed first", shield: "raised my shield", close: "closed in", back: "backed off", charge: "charged up", push: "pushed", side: "got ready to sidestep", counter: "hit back" };
  const DOES = { attack: "attacks", power: "power attacks", aim: "aims first", shield: "raises its shield", close: "closes in", back: "backs off", charge: "charges up", push: "pushes", side: "gets ready to sidestep", counter: "counterattacks" };
  // The board's callout when a robot picks its move: the rule that fired, in the student's own words
  function callout(rules, e, cadet) {
    if (e.rule === "counter") return "Blocked a hit → COUNTERATTACK";
    if (e.rule === -1 || !rules[e.rule]) return "Otherwise → ATTACK";
    const r = rules[e.rule], t = cadet ? cadetText(r) : ruleText(r), at = t.lastIndexOf("→ ");
    return `${e.rule + 1}. ${at >= 0 ? t.slice(0, at + 2) + t.slice(at + 2).toUpperCase() : t}`;
  }
  // One event as a line for the board's log, after the robot's name: { kind, me, txt } (me -1: the floor itself)
  function say(e, bots, rules) {
    const N = (k) => (bots[k] && bots[k].name) || "BOT", op = 1 - e.i;
    if (e.k === "think") return { kind: "think", me: e.i, txt: e.rule === "counter" ? ": it blocked a hit, so it counterattacks." : e.rule === -1 || !rules[e.i][e.rule] ? `: no rule fits, so it attacks (${OTHERWISE}).` : `: rule ${e.rule + 1}, ${ruleText(rules[e.i][e.rule])}.` };
    if (e.k === "shrink") return { kind: "floor", me: -1, txt: "The floor closes in: the end spots drop away!" };
    if (e.k === "pit") return { kind: "pit", me: e.i, txt: " falls into the pit!" };
    if (e.k === "save") return { kind: "save", me: e.i, txt: " catches itself at the edge of the pit!" };
    if (e.k === "end") return { kind: "win", me: e.winner, txt: e.how === "ko" ? ` knocks ${N(1 - e.winner)} out!` : e.how === "pit" ? ` wins: ${N(1 - e.winner)} is in the pit!` : ` wins on the judges' card, ${e.pts[e.winner]} to ${e.pts[1 - e.winner]}.` };
    if (e.k !== "act") return null;
    const P = PARTS.tool[bots[e.i].tool];
    if (e.move === "held") return { kind: "act", me: e.i, txt: " is held in the gripper and loses its move." };
    if (e.move === "right") return { kind: "act", me: e.i, txt: " is upside down and spends its move getting back up." };
    let t = { reach: ` wants to ${DO[MOVES.indexOf(e.want)] || "counterattack"}, but ${N(op)} is out of reach, so it `, ready: " is ready already, so it ", empty: " is out of battery, so it ", held: " can't back off while it's held, so it " }[e.why] || " ";
    const m = e.move;
    if (m === "close") t += e.to === e.from ? "stays put: it's right next to " + N(op) : `closes in (spot ${e.from} → ${e.to})`;
    else if (m === "back") t += e.to === e.from ? "can't back off: the edge is right behind it" : `backs off (spot ${e.from} → ${e.to})`;
    else if (m === "shield" || m === "side") t += DOES[m] + (e.again ? " again, so it works less well (guard break)" : "");
    else if (m === "aim") t += "aims first";
    else if (m === "charge") t += P.spin ? `spins up its ${P.n.toLowerCase()} (speed ${e.spin} of 3)` : P.windup ? `raises its ${P.n.toLowerCase()}` : `braces its ${P.n.toLowerCase()}`;
    else if (m === "push") t += e.lunge ? `pushes, but ${N(op)} sidesteps and it lunges past` : e.fail ? `pushes, but ${N(op)} holds its ground${e.dug ? " (it dug in after the last push)" : ""}` : `pushes ${N(op)} ${plural(e.pushed, "spot")}${e.grip ? " (six wheels grip the floor)" : ""}`;
    else if (ATTACKS.includes(m)) {
      t += DOES[m];
      if (e.dodged) t += `, but ${N(op)} sidesteps it`;
      else if (e.miss) t += ` and misses (${e.chance}% chance)`;
      else {
        t += ` and hits for ${e.dmg}${e.crit ? " (critical!)" : ""}${e.charged ? " (charged up)" : ""}`;
        if (e.smash) t += `, smashing ${N(op)}'s shield`;
        if (e.blocked) t += `; ${N(op)}'s shield blocks most of it${e.cracked ? " (its second shield in a row: cracked)" : ""}`;
        if (e.glance) t += "; it glances off the wedge";
        if (e.low) t += "; extra hard on a low front";
        if (e.soak) t += `; plastic armor soaks up ${e.soak}`;
        if (e.ram) t += `; the ram adds ${e.ram}`;
        if (e.knock) t += "; it knocks the raised hammer down";
        if (e.grab) t += `; ${N(op)} is grabbed`;
        if (e.flip) t += e.lands ? `; ${N(op)} flips over and drives on upside down` : `; ${N(op)} is flipped over`;
        if (e.sag) t += e.sag === 2 ? " (empty battery: half damage)" : " (low battery: a weaker hit)";
      }
      if (e.blind) t += ` (it can't see ${N(op)})`;
    }
    return { kind: "act", me: e.i, txt: t + "." };
  }
  // "Why did my robot do that?": robot k's fight, one line per turn, in the first person. opts: { cap, arena }
  function timeline(sim, bots, k, opts = {}) {
    const arena = arenaOf(opts.arena), cap = opts.cap || 5, rules = rulesOf(bots[k], cap), op = 1 - k, ev = sim.events;
    const me = { sensor: PARTS.sensor[bots[k].sensor], body: PARTS.body[bots[k].body] }, enemyBody = PARTS.body[bots[op].body];
    const seeRules = rules.some((r) => aboutEnemy(r, me.sensor));
    const out = [];
    let snap = null, think = null, wasBlind = false;
    ev.forEach((e, n) => {
      if (e.k === "turn") { snap = e; think = null; return; }
      if (e.k === "think" && e.i === k) { think = e; return; }
      if (e.k === "shrink") { out.push({ t: e.t, text: "The floor closed in: the end spots dropped away." }); return; }
      if (e.k === "save" && e.i === k) { out.push({ t: e.t, text: "I caught myself at the edge of the pit!" }); return; }
      if (e.k === "end") {
        const won = e.winner === k;
        out.push({ t: e.t, text: e.how === "ko" ? (won ? "I knocked the enemy out!" : "The enemy knocked me out.") : e.how === "pit" ? (won ? "The enemy fell into the pit, so I won!" : "I fell into the pit, so I lost.")
          : `After ${plural(sim.turns, "turn")}, the judges picked ${won ? "me" : "the enemy"}: ${e.pts[k]} to ${e.pts[op]} (hits, pressure and control).` });
        return;
      }
      if (e.k !== "act" || e.i !== k) return;
      const s = [];
      const blind = snap && !snap.see[k]; // said once when the robot loses sight of the enemy, and again when it sees it
      if (blind && !wasBlind) s.push(`I couldn't see the enemy: ${blindWhy(me.sensor, enemyBody, Math.abs(snap.pos[0] - snap.pos[1]), arena)}${seeRules ? ", so my rules about it read false" : ""}.`);
      else if (!blind && wasBlind && snap) s.push("Now I could see the enemy.");
      if (snap) wasBlind = blind;
      const want = think ? think.move : e.want;
      const instead = { reach: "the enemy was out of reach, so I closed in instead", ready: "I was ready already, so I " + (e.move === "close" ? "closed in" : "swung") + " instead", empty: "my battery was empty, so I attacked instead", flipped: "I was upside down, so I spent the turn getting back up", held: e.move === "held" ? "I was held in the gripper, so I lost my move" : "I was held, so I attacked instead" }[e.why];
      const r = think && think.rule >= 0 ? rules[think.rule] : null;
      const reason = !think ? "" : think.rule === "counter" ? "I blocked a hit" : !r ? "No rule was true" : because(r, think.rule);
      const tag = r ? (r.c === 0 ? "" : ` (rule ${think.rule + 1})`) : think && think.rule === -1 ? " (Otherwise: attack)" : "";
      const verb = instead ? `went to ${DO[MOVES.indexOf(want)] || "hit back"}` : DID[want] || "attacked";
      const choice = reason ? `${reason}, so I ${verb}${tag}${instead ? ", but " + instead : ""}` : instead ? instead.replace(/^./, (c) => c.toUpperCase()) : "";
      if (choice) s.push(choice + ".");
      const m = e.move;
      if (ATTACKS.includes(m)) s.push(e.dodged ? "They sidestepped it." : e.miss ? `I missed (${e.chance}% chance).` : `I hit for ${e.dmg}${e.crit ? ", a critical hit" : ""}${e.charged ? ", charged up" : ""}.` + (e.smash ? " It smashed their shield!" : "") + (e.blocked ? " Their shield blocked most of it." : "") + (e.grab ? " I grabbed them!" : "") + (e.flip && !e.lands ? " I flipped them over!" : "") + (e.sag ? " My battery was low, so the hit was weaker." : ""));
      else if (m === "push") s.push(e.lunge ? "They sidestepped, and I lunged past them!" : e.fail ? `They held their ground${e.dug ? ": they'd dug in after my last push" : ""}.` : `I pushed them ${plural(e.pushed, "spot")}.`);
      else if (m === "close" && e.to === e.from) s.push("I was right next to them already.");
      else if (m === "back" && e.to === e.from) s.push("The edge was right behind me, so I couldn't.");
      else if (m === "charge") s.push(PARTS.tool[bots[k].tool].spin ? `My spinner sped up to speed ${e.spin} of 3.` : PARTS.tool[bots[k].tool].windup ? "My hammer went up for a big hit." : "I braced for a harder hit.");
      else if (m === "shield" || m === "side") {
        if (e.again) s.push("It was the same stance twice in a row, so it worked less well.");
        const next = ev.slice(n + 1).find((x) => x.k === "act" && x.i === op && x.move !== "held"); // a held enemy's lost move doesn't use the stance up
        if (next) {
          const att = ATTACKS.includes(next.move), shield = m === "shield";
          s.push(next.dodged && next.lunge ? "It worked: they lunged right past me!" : next.dodged ? "It worked: I slipped out of the way!" : next.blocked ? "It worked: my shield blocked their hit." : next.smash ? "But their power attack smashed right through it."
            : next.move === "push" && next.fail ? (shield ? "My shield helped me hold my ground." : "They couldn't push me anyway.") : next.move === "push" ? "They pushed me anyway."
            : att && next.miss ? "They missed anyway." : att ? "They hit me anyway." : next.move === "right" ? "They were busy getting back up anyway."
            : `They ${DID[next.move] ? DID[next.move].replace(/\bmy\b/, "their") : "moved"} instead, so my ${shield ? "shield" : "sidestep"} was wasted.`);
        }
      }
      out.push({ t: e.t, rule: think ? think.rule : null, text: s.join(" ") });
    });
    return out;
  }
  // Why each of robot k's rules never ran in this fight
  function unused(sim, bot, k, opts = {}) {
    const cap = opts.cap || 5, all = PARTS.brain[bot.brain].custom ? bot.rules || [] : rulesOf(bot, cap), rules = all.slice(0, cap);
    const thinks = sim.events.filter((e) => e.k === "think" && e.i === k && e.ok), fired = new Set(thinks.map((e) => e.rule)), out = [];
    const blind = sim.events.filter((e) => e.k === "turn" && !e.see[k]).length, sensor = PARTS.sensor[bot.sensor];
    rules.forEach((r, i) => {
      if (fired.has(i)) return;
      const trueOn = thinks.filter((e) => e.ok.includes(i));
      if (trueOn.length) {
        const first = trueOn.map((e) => e.rule).sort((x, y) => trueOn.filter((e) => e.rule === y).length - trueOn.filter((e) => e.rule === x).length)[0];
        out.push({ rule: i, text: `Rule ${i + 1} was true on ${plural(trueOn.length, "turn")}, but rule ${first + 1} was true first${trueOn.length > 1 ? " each time" : ""}.` });
      } else out.push({ rule: i, text: `Rule ${i + 1} never came true in this fight.` + (blind && aboutEnemy(r, sensor) ? ` It's about the enemy, and my ${SENSOR_WORD[bot.sensor]} couldn't see it on ${plural(blind, "turn")}.` : "") });
    });
    all.slice(cap).forEach((r, j) => out.push({ rule: cap + j, text: `Rule ${cap + j + 1} didn't count: this game allows ${plural(cap, "rule")}.` }));
    return out;
  }
  // Why the winner won (up to three reasons) and a tip for each side; the same shape as Classic's explainBattle, plus each
  // robot's timeline and unused rules. opts: { cap, arena, maxw }
  function explain(a, b, sim, opts = {}) {
    const bots = [a, b], w = sim.winner, l = 1 - w, cap = opts.cap || 5, arena = arenaOf(opts.arena), maxw = opts.maxw || MAXW;
    const N = (k) => bots[k].name || "BOT";
    const st = [0, 1].map(() => ({ swings: 0, hits: 0, dmg: 0, blocks: 0, smashes: 0, dodges: 0, lunges: 0, pushes: 0, pushFails: 0, chargedDmg: 0, chargedPower: 0, chargedPlain: 0, again: 0, sag: 0, empty: 0, blind: 0, reach: 0, closes: 0, grabs: 0, flips: 0, saves: 0 }));
    let fall = null;
    for (const e of sim.events) {
      if (e.k === "turn") { for (const i of [0, 1]) if (!e.see[i]) st[i].blind++; continue; }
      if (e.k === "save") { st[e.i].saves++; continue; }
      if (e.k === "pit") { fall = e; continue; }
      if (e.k !== "act" || e.move === "held" || e.move === "right") continue;
      const s = st[e.i], o = st[1 - e.i];
      if (e.why === "empty") s.empty++;
      if (e.move === "close") s.closes++;
      if (e.again) s.again++;
      if (ATTACKS.includes(e.move)) {
        s.swings++;
        if (e.dodged) o.dodges++;
        if (e.hit) { s.hits++; s.dmg += e.dmg + (e.ram || 0); if (e.sag) s.sag++; if (e.charged) { s.chargedDmg += e.dmg; if (e.move === "power") s.chargedPower++; else s.chargedPlain++; } }
        if (e.blocked) o.blocks++; if (e.smash) s.smashes++; if (e.grab) s.grabs++; if (e.flip && !e.lands) s.flips++;
      }
      if (e.move === "push") { if (e.lunge) o.lunges++; else if (e.fail) s.pushFails++; else s.pushes++; }
    }
    const W = bots[w], L = bots[l], R = []; // [score, text, key]
    const flipped = fall && fall.by === w && sim.events.some((e) => e.k === "act" && e.i === w && e.flip && e.t === fall.t);
    const fits = (slot, i) => weight({ ...L, [slot]: i }) <= maxw;
    const lunged = fall && fall.by === w && sim.events.some((e) => e.k === "act" && e.i === l && e.lunge && e.t === fall.t);
    const shrunk = fall && sim.events.some((e) => e.k === "shrink" && e.t === fall.t) && !sim.events.some((e) => e.k === "act" && e.t === fall.t && e.i === w && e.move === "push");
    if (sim.how === "pit") R.push([5, lunged ? `${N(l)} pushed at the edge, ${N(w)} sidestepped, and ${N(l)} lunged past it into the pit.` : shrunk ? `${N(l)} was on an end spot when the floor closed in, so it fell into the pit.` : flipped ? `${N(w)} flipped ${N(l)} into the pit.` : `${N(w)} pushed ${N(l)} into the pit.`, lunged ? "pitLunge" : shrunk ? "pitShrink" : flipped ? "pitFlip" : "pitShove"]);
    if (sim.how === "judges") { const p = sim.pts, c = sim.card; R.push([4, `Nobody was knocked out, so the judges decided after ${K.turns} turns: ${N(w)} ${p[w]} to ${p[l]} (hits ${c[w][0]}–${c[l][0]}, pressure ${c[w][1]}–${c[l][1]}, control ${c[w][2]}–${c[l][2]}).`, "judges"]); }
    if (st[w].dmg - st[l].dmg >= 15) R.push([1 + (st[w].dmg - st[l].dmg) / 50, `${N(w)} did ${st[w].dmg} damage to ${N(l)}'s ${st[l].dmg}.`, "dmg"]);
    if (st[w].blocks >= 2) R.push([1.4 + st[w].blocks * 0.3, `${N(w)}'s shield blocked ${plural(st[w].blocks, "hit")}.`, "blocked"]);
    if (st[w].dodges + st[w].lunges >= 2) R.push([1.4 + (st[w].dodges + st[w].lunges) * 0.3, `${N(w)} sidestepped ${[st[w].dodges && plural(st[w].dodges, "attack"), st[w].lunges && plural(st[w].lunges, "push", "pushes")].filter(Boolean).join(" and ")}.`, "dodged"]);
    if (st[w].chargedDmg >= 30) R.push([1.2 + st[w].chargedDmg / 40, `${N(w)}'s charged-up hits did ${st[w].chargedDmg} damage.`, "charged"]);
    if (st[w].pushes >= 2 && sim.how !== "pit") R.push([1 + st[w].pushes * 0.3, `${N(w)} pushed ${N(l)} ${plural(st[w].pushes, "time")}.`, "pushes"]);
    if (st[w].smashes) R.push([1.3 + st[w].smashes * 0.4, `${N(w)}'s power attack smashed ${N(l)}'s shield${st[w].smashes > 1 ? ` ${st[w].smashes} times` : ""}.`, "smash"]);
    if (st[l].again >= 2) R.push([1.2 + st[l].again * 0.2, `${N(l)} used the same stance twice in a row ${plural(st[l].again, "time")}, so it worked less well (guard break).`, "guard"]);
    if (st[l].sag + st[l].empty >= 2) R.push([1.2 + (st[l].sag + st[l].empty) * 0.2, `${N(l)}'s battery ran low, so its hits got weaker.`, "battery"]);
    if (st[l].blind >= 3) R.push([1.3 + st[l].blind * 0.3, `${N(l)}'s ${SENSOR_WORD[L.sensor]} couldn't see ${N(w)} on ${plural(st[l].blind, "turn")}.`, "blind"]);
    if (st[l].closes >= 3 && st[w].swings > st[l].swings) R.push([1 + st[l].closes * 0.15, `${N(l)} spent ${plural(st[l].closes, "turn")} closing in.`, "reach"]);
    if (st[w].grabs) R.push([1.2 + st[w].grabs * 0.5, `${N(w)}'s gripper grabbed ${N(l)} ${plural(st[w].grabs, "time")}, and each grab cost ${N(l)} a move.`, "grab"]);
    if (st[w].flips) R.push([1.2 + st[w].flips * 0.5, `${N(w)} flipped ${N(l)} ${plural(st[w].flips, "time")}, and each flip cost ${N(l)} a move.`, "flip"]);
    if (st[w].saves) R.push([1.1, `${N(w)} caught itself at the edge of the pit!`, "save"]);
    const lead = R.filter((r) => r[2].startsWith("pit") || r[2] === "judges");
    const rest = R.filter((r) => !lead.includes(r)).sort((x, y) => y[0] - x[0]);
    let reasons = [...lead, ...rest].slice(0, 3).map((r) => r[1]);
    if (!rest.length && sim.how === "ko") reasons = [`It was almost even, so a few lucky hits decided it. A rematch could go the other way!`, ...reasons].slice(0, 3);
    // the tip goes to a cause: a pit's own lesson, otherwise the strongest reason (the judges are an outcome, not a cause)
    const top = (lead[0] && lead[0][2] !== "judges" ? lead[0] : rest[0] || lead[0] || [0, "", "luck"])[2];
    // the loser's tip: a rule mistake the editor warns about first, then the top reason's tip; parts only if they fit
    const has = (r) => (rulesOf(L, cap)).some((q) => q.c === r.c && q.v === r.v && q.a === r.a);
    const lr = rulesOf(L, cap), notes = PARTS.brain[L.brain].custom ? ruleNotes(lr, cap).filter((n) => /^This robot/.test(n.text)) : [];
    const seeHere = PARTS.sensor.map((s, i) => i).filter((i) => i !== L.sensor && canSee(PARTS.sensor[i], PARTS.body[W.body], 3, arena) && fits("sensor", i)).sort((x, y) => PARTS.sensor[y].aim - PARTS.sensor[x].aim);
    const TIPS = {
      pitShove: () => !has({ c: 8, v: 0, a: 8 }) ? "Near the edge, a sidestep makes a pusher lunge past you, and at the edge it falls in. Try IF I'm near a pit → sidestep."
        : L.body !== 1 && fits("body", 1) ? "Treads are the hardest drive to push." : "Six wheels grip the floor, so a push never moves them two spots at once.",
      pitFlip: () => "A flip also shoves you back a spot, so against a flipper, stay away from the edge.",
      pitLunge: () => "Pushing a robot that's at the edge is risky: if it sidesteps, you lunge past it into the pit. Watch out for robots that sidestep, like the Fox.",
      pitShrink: () => "From turn 9 the end spots drop away, so stay off them. On an end spot, closing in moves you away from the edge.",
      judges: () => "The judges score hits (5 points), pressure (3: attacks and pushes tried) and control (3: grabs, flips, pushes and sidesteps that worked). Attacking and pushing more raises your pressure score.",
      blocked: () => !has({ c: 4, v: 0, a: 1 }) ? "A power attack smashes a shield. Try IF the enemy's shield is up → power attack." : "A shield lasts for one move. If you charge up or aim while it's up, the shield is wasted.",
      dodged: () => "A sidestep lasts for your next move only. Charge up or aim first, and it has nothing to dodge.",
      charged: () => st[w].chargedPower > st[w].chargedPlain ? "Their charged-up power attacks smash shields, but a sidestep can dodge them. Try IF the enemy is ready to strike → sidestep." : "A raised shield blocks most of the next hit. Try IF the enemy is ready to strike → shield.",
      pushes: () => L.body !== 1 && fits("body", 1) ? "Treads are the hardest drive to push." : "A raised shield also braces you against a push.",
      smash: () => "A power attack smashes a raised shield. Against a power attacker, sidestep instead of shielding.",
      guard: () => "The same shield or sidestep twice in a row works only about two-thirds as well. Mix in another move.",
      battery: () => L.battery !== 2 && fits("battery", 2) ? `A Big battery holds ${PARTS.battery[2].wh} Wh, the most of any battery.` : "Power attacks use the most watt-hours. Save them for when they count.",
      blind: () => `${blindWhy(PARTS.sensor[L.sensor], PARTS.body[W.body], 3, arena).replace(/^./, (c) => c.toUpperCase())}.` + (seeHere.length ? ` ${/^[AEIOU]/.test(PARTS.sensor[seeHere[0]].n) ? "An" : "A"} ${PARTS.sensor[seeHere[0]].n} would see the enemy here.` : ""),
      reach: () => L.body !== 0 && fits("body", 0) ? "Wheels can close in two spots at once." : "Every turn spent closing in is a turn the enemy can get ready. Fast drives get there first.",
      grab: () => L.body !== 1 && fits("body", 1) ? "Grippers can't grab Treads." : "A sidestep can dodge the gripper.",
      flip: () => L.body === 5 ? "A flip also shoves you back a spot, so stay away from the edge." : L.body !== 5 && fits("body", 5) ? "The Invertible drives upside down, so a flip never costs it a move." : "Only another Wedge can flip a Wedge.",
      dmg: () => L.armor === 0 && fits("armor", 1) ? "Armor stops part of every hit, and Steel stops the most." : !has({ c: 7, v: 1, a: 3 }) ? "A raised shield blocks most of the next hit. Try IF the enemy is ready to strike → shield." : "Their robot hit harder this time. Try a different tool, or a rematch!",
      save: () => "That edge save was lucky: it happens about once in 22 falls.",
      luck: () => "It was close. A rematch could go the other way!",
    };
    const loserTip = notes.length ? notes[0].text : PARTS.brain[L.brain].custom && !lr.length ? `Your plan has no rules, so it always attacks (${OTHERWISE}). Add a rule, like IF the enemy's shield is up → power attack.` : (TIPS[top] || TIPS.luck)();
    const hp = sim.hp, close = hp[w] <= 25;
    const headline = (k) => k === w
      ? (sim.how === "pit" ? `${N(w)} won: ${N(l)} fell into the pit!` : sim.how === "judges" ? `${N(w)} won on the judges' card!` : close ? `Close one! ${N(w)} won with ${hp[w]} health left.` : hp[w] >= 70 ? `${N(w)} won easily!` : `${N(w)} won!`)
      : `Why ${N(w)} beat ${N(l)}`;
    return {
      winner: w, how: sim.how,
      sides: [0, 1].map((k) => ({ won: k === w, headline: headline(k), reasons, tip: k === w ? "Keep it up! Every plan has a counter, so keep testing new matchups." : loserTip, timeline: timeline(sim, bots, k, { cap, arena }), unused: unused(sim, bots[k], k, { cap }) })),
      stats: st,
    };
  }

  return { K, setK, PARTS, SLOTS, MAXW, WEIGHT_CLASSES, IF, DO, MOVES, costOf, CAPS, PLANS, ARENAS, arenaOf, SPOT, canSee, presetRules, rulesOf, ruleText, weight, legal, SET, sanitizeBot, fromClassic, codeOf, parseCode, statsOf, DO_TIPS, OTHERWISE, CADET, cadetText, ruleNotes, rng, simulate, blindWhy, callout, say, timeline, unused, explain };
});
