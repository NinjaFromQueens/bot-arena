/*
 * The robot paint shop (LOOK-1, docs/bot-arena-design-plan.md section 4), shared by the server and the browser.
 * - The style menus. Each slot keeps its order forever: a look code stores positions, so new options go at the end.
 * - A look code is 14 characters, one per slot (base 36), with two digits for the number. It travels beside the robot
 *   code, which doesn't change, so old copies of the game still read robots. Joined, it's ROBOTCODE.LOOKCODE.
 * - Looks never change a fight: nothing in the fight code reads them.
 * - The paint list and the first 7 patterns are the Racer's, in the same order (test/paintshop.test.js checks it).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Paintshop = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Bot Arena's 6 robot colors first (a robot code's color digit), then the Racer's other six
  const PAINTS = [
    { n: "Orange", hex: "#f46524" }, { n: "Blue", hex: "#38a7f0" }, { n: "Green", hex: "#4fd18b" },
    { n: "Purple", hex: "#c58cff" }, { n: "Yellow", hex: "#ffd23f" }, { n: "Pink", hex: "#ff5d8f" },
    { n: "White", hex: "#f4f1ea" }, { n: "Black", hex: "#2b2a30" }, { n: "Silver", hex: "#a9a6b0" },
    { n: "Lime", hex: "#9be15d" }, { n: "Teal", hex: "#2ec4b6" }, { n: "Gold", hex: "#d4a017" },
  ];
  const names = (...l) => l.map((n) => ({ n }));
  // Working names for the parts and poses that are drawn later (KIT-1, ART-3, STY-1); only positions are stored.
  const SLOTS = [
    { k: "main", n: "Main paint", list: PAINTS },
    { k: "trim", n: "Trim paint", list: PAINTS },
    { k: "pattern", n: "Pattern", list: names("Plain", "Stripe", "Twin stripes", "Flames", "Checkers", "Lightning", "Dots", "Chevron") },
    { k: "finish", n: "Finish", list: names("Flat", "Gloss", "Metallic") },
    { k: "decal", n: "Decal", list: names("None", "Bolt", "Gear", "Star", "Wrench", "Circuit", "Wing", "Paw", "Heart", "Crown", "Leaf", "Wave", "Atom", "Sentinel's eye") },
    { k: "num", n: "Number", count: 100, w: 2 },
    { k: "shell", n: "Hull shell", list: names("Workshop", "Bumper", "Dome", "Crate") },
    { k: "flair", n: "Flair", list: names("None", "Little flag", "String of bulbs", "Scrap fin", "Pinwheel", "Pennant", "Spare gear", "Lantern", "Little bell") },
    { k: "plate", n: "Nameplate", list: names("Plain", "Ribbon", "Ticket", "Tag", "Gear rim", "Circuit board", "Starburst", "Badge") },
    { k: "word1", n: "Title, first word", list: names("Mighty", "Rusty", "Brave", "Speedy", "Clever", "Lucky", "Steady", "Turbo", "Tiny", "Jumbo", "Quiet", "Wild", "Shiny", "Cosmic", "Electric", "Bold") },
    { k: "word2", n: "Title, second word", list: names("Wrench", "Spark", "Gear", "Bolt", "Comet", "Circuit", "Engine", "Magnet", "Piston", "Rover", "Beacon", "Dynamo", "Gadget", "Pilot", "Rebel", "Ranger") },
    { k: "entrance", n: "Entrance", list: names("Roll in", "Wave", "Spin", "Hop") },
    { k: "pose", n: "Victory pose", list: names("Arms up", "Spin", "Bow", "Flex", "Dance", "Salute") },
  ];
  for (const s of SLOTS) { s.count = s.count || s.list.length; s.w = s.w || 1; }
  const SLOT = Object.fromEntries(SLOTS.map((s) => [s.k, s]));
  const LEN = SLOTS.reduce((t, s) => t + s.w, 0); // 14
  const B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  // Story rewards, given to the whole class (rewards.json kind "look"); never in a random or name-made look
  const EARNED = [{ slot: "decal", option: 13, reward: "look-sentinel-eye" }];
  const isEarned = (slot, option) => EARNED.some((e) => e.slot === slot && e.option === option);
  const BLOCKED_NUMS = [14, 18, 69, 88];

  // OKLab (Björn Ottosson): lightness for the trim rule, distance for two robots in one fight
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const LAB = PAINTS.map(({ hex }) => {
    const r = lin(parseInt(hex.slice(1, 3), 16)), g = lin(parseInt(hex.slice(3, 5), 16)), b = lin(parseInt(hex.slice(5, 7), 16));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  });
  const MIN_LIGHT = 0.05; // trim must differ this much in lightness, so the pattern reads in grayscale
  const MIN_APART = 0.15; // two robots' main paints closer than this read as the same robot on a projector
  const WHITE = 6, BLUE = 1; // A2: white with blue reads as a Warden
  const dist = (a, b) => Math.hypot(LAB[a][0] - LAB[b][0], LAB[a][1] - LAB[b][1], LAB[a][2] - LAB[b][2]);
  const blockedPair = (main, trim) => Math.abs(LAB[main][0] - LAB[trim][0]) < MIN_LIGHT || (main === WHITE && trim === BLUE) || (main === BLUE && trim === WHITE);
  const tooClose = (a, b) => dist(a, b) < MIN_APART;

  // A look as an object ({main, trim, ...}) from a code, or null if any slot is out of range or the pair or number is blocked
  function parse(code) {
    if (typeof code !== "string") return null;
    const s = code.trim().toUpperCase();
    if (s.length !== LEN || !/^[0-9A-Z]+$/.test(s)) return null;
    const out = {};
    let i = 0;
    for (const slot of SLOTS) {
      const part = s.slice(i, i + slot.w); i += slot.w;
      const v = slot.w === 2 ? (/^\d\d$/.test(part) ? +part : NaN) : B36.indexOf(part);
      if (!(v >= 0 && v < slot.count)) return null;
      out[slot.k] = v;
    }
    if (blockedPair(out.main, out.trim) || BLOCKED_NUMS.includes(out.num)) return null;
    return out;
  }
  const codeOf = (look) => SLOTS.map((s) => (s.w === 2 ? String(look[s.k]).padStart(2, "0") : B36[look[s.k]])).join("");
  const clean = (code) => { const l = parse(code); return l ? codeOf(l) : null; };

  // Looks without a code: from a seed, picking only free options and never a blocked pair or number
  function pick(rnd, main) {
    const free = (slot) => { const all = []; for (let v = 0; v < slot.count; v++) if (!isEarned(slot.k, v) && !(slot.k === "num" && BLOCKED_NUMS.includes(v))) all.push(v); return all; };
    const out = {};
    for (const slot of SLOTS) { const opts = free(slot); out[slot.k] = opts[Math.floor(rnd() * opts.length)]; }
    if (main != null) out.main = main;
    const trims = free(SLOT.trim).filter((t) => !blockedPair(out.main, t));
    out.trim = trims[Math.floor(rnd() * trims.length)];
    return out;
  }
  const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  // An old robot, or one with no look code, gets a look made from its name, in its own color
  const fromName = (name, color) => codeOf(pick(mulberry(hash(String(name || "BOT").toUpperCase())), Number.isInteger(color) && color >= 0 && color < 6 ? color : null));
  const random = (rnd = Math.random) => codeOf(pick(rnd));
  // The robot's look: its own code if it's clean, otherwise made from its name
  const lookOf = (bot) => parse(bot && bot.look) || parse(fromName(bot && bot.name, bot && bot.color));
  // The robot code's color digit (0-5) for a look: its main paint, or the robot's own color for the Racer's six
  const colorOf = (look, color) => (look.main < 6 ? look.main : color);

  /* Paint by mask (K12): each paint's three shades for a part's paint levels (shadow, base, light). The shadow's hue
   * turns toward red on warm paints and toward blue on cool ones, so yellow doesn't go olive. TUNE holds hand-tuned
   * shades for a paint when the formula isn't enough (the contact sheet, /kitsheet, is where to judge them). */
  const TUNE = {};
  function hsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, s, l];
  }
  function rgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [r, g, b].map((v) => Math.round((v + m) * 255));
  }
  function shades(p) {
    if (TUNE[p]) return TUNE[p];
    const [h, s, l] = hsl(PAINTS[p].hex), warm = h >= 20 && h <= 100, sh = (h + (warm ? -12 : 10) + 360) % 360;
    return { shadow: rgb(sh, Math.min(1, s * 1.08), l * 0.7), base: rgb(h, s, l), light: rgb(h, s, l + (1 - l) * 0.38) };
  }

  // Two robots in one fight never look alike (Y10): if their main paints are too close, the right one wears its trim,
  // or, if that's close too, the paint farthest from the left robot's
  function fightLooks(a, b) {
    const la = { ...a }, lb = { ...b };
    if (!tooClose(la.main, lb.main)) return [la, lb];
    if (!tooClose(la.main, lb.trim)) return [la, { ...lb, main: lb.trim, trim: lb.main }];
    let far = 0;
    for (let p = 0; p < PAINTS.length; p++) if (dist(la.main, p) > dist(la.main, far)) far = p;
    return [la, { ...lb, main: far, trim: blockedPair(far, lb.trim) ? lb.main : lb.trim }];
  }

  // The teacher can hide earned looks on the board: each one becomes its slot's first option
  const plain = (look) => { const out = { ...look }; for (const e of EARNED) if (out[e.slot] === e.option) out[e.slot] = 0; return out; };
  // The earned options a student has, from the story rewards in their cr-record
  const earnedFrom = (record) => EARNED.filter((e) => record && record.rewards && record.rewards[e.reward]);

  // A typed or pasted code: ROBOTCODE.LOOKCODE, or a robot code alone. The look is the last dot part when it's exactly
  // 14 letters and digits, which no part of a robot code is; a bad look is dropped and the robot still reads.
  function split(text) {
    const s = String(text == null ? "" : text).trim().replace(/\s+/g, "");
    const m = s.match(/^(.+)\.([0-9A-Za-z]{14})$/);
    return m ? { robot: m[1], look: clean(m[2]) } : { robot: s, look: null };
  }

  return { PAINTS, SLOTS, SLOT, LEN, EARNED, BLOCKED_NUMS, MIN_LIGHT, MIN_APART, TUNE, isEarned, blockedPair, tooClose, dist, parse, codeOf, clean, fromName, random, lookOf, colorOf, shades, fightLooks, plain, earnedFrom, split };
});
