#!/usr/bin/env node
/*
 * Read-along's recorded voices (RA-2). The lessons page reads each card in the voice of whoever says it: a story line
 * its character, everything else the chapter's guide (public/js/readalong.js). This tool keeps the recordings:
 *
 *   node scripts/readalong-voices.js status [--lines <file>]
 *       every line read-along says (collected by docs/tools/readalong-collect.js), per speaker: how many, how many
 *       letters, recorded, a recorded story line with the same words (reused, free), still to record
 *   node scripts/readalong-voices.js batch <out.json> [--who glitch,rivet] [--lines <file>]
 *       the requests for the lines still to record, from the private docs/voice-cast.json (never spends anything)
 *   node scripts/readalong-voices.js add <batch.json>
 *       a batch whose items have a "url" (the finished take): downloads each into docs/readalong-raw/<who>/<key>.mp3,
 *       levels it with scripts/media.js (voice, -16 LUFS) into public/assets/readalong/<who>/<key>.mp3, and lists it
 *       in public/assets/readalong/index.json, along with every reusable story recording
 *
 * The manifest: { voices: { <who>: { <key>: 1 | "<path of a story recording>" } } }, key = ReadAlong.key(words said).
 */
const fs = require("fs"), path = require("path");
const { key } = require("../public/js/readalong.js");
const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public");
const DIR = path.join(PUB, "assets", "readalong"), MANIFEST = path.join(DIR, "index.json");
const RAW = path.join(ROOT, "docs", "readalong-raw"), CAST = path.join(ROOT, "docs", "voice-cast.json");
const LINES = path.join(ROOT, "docs", "tools", "readalong-lines.json");
const TIERS = ["cadet", "recruit", "operative"];

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const tidy = (s) => String(s).replace(/\s+/g, " ").trim();
function manifest() { try { return read(MANIFEST).voices || {}; } catch { return {}; } }
function saveManifest(voices) {
  const sorted = {};
  for (const who of Object.keys(voices).sort()) { sorted[who] = {}; for (const k of Object.keys(voices[who]).sort()) sorted[who][k] = voices[who][k]; }
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify({ about: "Read-along's recordings (scripts/readalong-voices.js): 1 = <who>/<key>.mp3 here, or the path of a story line's recording with the same words.", voices: sorted }, null, 1) + "\n");
}

// every distinct line, per speaker, from the collected list
function lines(file = LINES) {
  const got = new Map();
  for (const card of read(file)) for (const ln of [...card.lines, ...card.feedback]) {
    if (!ln || typeof ln !== "object" || !ln.who) continue;
    const id = ln.who + "/" + ln.key;
    if (!got.has(id)) got.set(id, { who: ln.who, key: ln.key, said: tidy(ln.said), where: [] });
    got.get(id).where.push(`${card.lesson}:${card.step}:${card.tier}`);
  }
  return [...got.values()];
}

// story lines recorded already, by speaker and words: a lesson line with the same words plays that file
function storyVoices() {
  const out = new Map(), dir = path.join(PUB, "data", "scenes");
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    for (const ln of read(path.join(dir, f)).lines || []) {
      if (!ln.who || !ln.voice || !ln.text) continue;
      for (const t of TIERS) {
        const text = typeof ln.text === "string" ? ln.text : ln.text[t] || ln.text.recruit, rtext = typeof ln.text === "string" ? ln.text : ln.text.recruit;
        const v = typeof ln.voice === "string" ? ln.voice : ln.voice[t] || (text === rtext ? ln.voice.recruit : null);
        if (text && typeof v === "string" && v.startsWith("/") && fs.existsSync(path.join(PUB, v))) out.set(ln.who + "/" + key(text), v);
      }
    }
  }
  return out;
}

// what the voice is asked to say: symbols a voice model might skip or misread, in words. SAY has whole lines whose
// symbols no rule reads well (by key).
const SAY = {
  "1qtojwag63t": "Exactly. Meters per second, times seconds, gives meters. 343 divided by t comes out in meters per second squared, and t divided by 343 in seconds squared per meter: neither one is a distance.",
  "oe865zvrog": "A formula has to come out in the right unit. Ultrasonic: distance equals speed times time divided by 2, so meters per second, times seconds, gives meters. If the units come out as anything else, the formula is wrong.",
  "2da890gp2zg": "\"2\" alone means nothing. 2 M means 2 meters. The unit says what you counted.",
};
// a unit after a number is said as its word (one, many); a symbol in brackets after its own word is the lesson
// teaching it, so its letters are said
const UNITS = [["kg·cm", "kilogram-centimeter", "kilogram-centimeters"], ["m/s", "meter per second", "meters per second"], ["km/h", "kilometer per hour", "kilometers per hour"],
  ["km", "kilometer", "kilometers"], ["cm", "centimeter", "centimeters"], ["mm", "millimeter", "millimeters"], ["m", "meter", "meters"],
  ["ms", "millisecond", "milliseconds"], ["ns", "nanosecond", "nanoseconds"], ["s", "second", "seconds"], ["h", "hour", "hours"],
  ["kg", "kilogram", "kilograms"], ["g", "gram", "grams"], ["kN", "kilonewton", "kilonewtons"], ["N", "newton", "newtons"],
  ["Wh", "watt-hour", "watt-hours"], ["mA", "milliamp", "milliamps"], ["W", "watt", "watts"], ["V", "volt", "volts"], ["Hz", "hertz", "hertz"]];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const letters = (u) => u.split(/[/·]/).map((p) => p.toUpperCase().split("").join(" ")).join(u.includes("/") ? " per " : " ");
const ALONE = ["kg·cm", "m/s", "km/h", "ms", "ns", "cm", "mm", "km", "kg", "kN"]; // never English words, so safe to say without a number
function spoken(s) {
  const k = key(s);
  if (SAY[k]) return SAY[k];
  let t = tidy(s).replace(/m\/s²/g, "meters per second squared").replace(/s²\/m/g, "seconds squared per meter");
  for (const [u, one, many] of UNITS) {
    t = t.replace(new RegExp(`\\b(${esc(many)}|${esc(one)}) \\(${esc(u)}\\)`, "g"), (_, w) => `${w}, ${letters(u)},`);
    t = t.replace(new RegExp(`(^|[^\\w.,])((?:[Aa]n?) )?(\\d[\\d,]*(?:\\.\\d+)?) ${esc(u)}(?![\\w/·])( pulse)?`, "g"),
      (_, pre, art, n, pulse) => `${pre}${art || ""}${n} ${n === "1" || art || pulse ? one : many}${pulse || ""}`);
  }
  for (const u of ALONE) t = t.replace(new RegExp(`(^|[^\\w/·])${esc(u)}(?![\\w/·])`, "g"), (_, pre) => pre + UNITS.find((x) => x[0] === u)[2]);
  return t.replace(/\brpm\b/g, "R P M").replace(/\b([a-z][a-z -]*) \(\1\)/gi, "$1").replace(/\s*·\s*/g, ", ").replace(/√\(([^)]*)\)/g, "the square root of $1").replace(/√/g, "the square root of ")
    .replace(/²/g, " squared").replace(/Ω/g, " ohms").replace(/°/g, " degrees").replace(/×/g, " times").replace(/÷/g, " divided by")
    .replace(/\s*≈\s*/g, " is about ").replace(/\s*=\s*/g, " equals ").replace(/ \+ /g, " plus ").replace(/→/g, " to ")
    .replace(/\s+/g, " ").replace(/ ([,.!?:])/g, "$1").replace(/,([,.:])/g, "$1").trim();
}

function state(file) {
  const m = manifest(), story = storyVoices();
  return lines(file).map((ln) => {
    const v = m[ln.who] && m[ln.who][ln.key];
    const has = v === 1 ? fs.existsSync(path.join(DIR, ln.who, ln.key + ".mp3")) : typeof v === "string" && fs.existsSync(path.join(PUB, v));
    return { ...ln, has, reuse: !has && story.get(ln.who + "/" + ln.key) || null };
  });
}

function status(o) {
  const all = state(o.lines), by = {};
  for (const ln of all) {
    const b = (by[ln.who] = by[ln.who] || { lines: 0, letters: 0, has: 0, reuse: 0, todo: 0, todoLetters: 0 });
    b.lines++; b.letters += ln.said.length;
    if (ln.has) b.has++; else if (ln.reuse) b.reuse++; else { b.todo++; b.todoLetters += spoken(ln.said).length; }
  }
  console.log("who".padEnd(10) + "lines".padStart(6) + "letters".padStart(9) + "recorded".padStart(10) + "reused".padStart(8) + "to record".padStart(11) + "letters".padStart(9));
  const sum = { lines: 0, letters: 0, has: 0, reuse: 0, todo: 0, todoLetters: 0 };
  for (const [who, b] of Object.entries(by).sort()) {
    console.log(who.padEnd(10) + String(b.lines).padStart(6) + String(b.letters).padStart(9) + String(b.has).padStart(10) + String(b.reuse).padStart(8) + String(b.todo).padStart(11) + String(b.todoLetters).padStart(9));
    for (const k in sum) sum[k] += b[k];
  }
  console.log("all".padEnd(10) + String(sum.lines).padStart(6) + String(sum.letters).padStart(9) + String(sum.has).padStart(10) + String(sum.reuse).padStart(8) + String(sum.todo).padStart(11) + String(sum.todoLetters).padStart(9));
  const odd = all.filter((ln) => !ln.has && !ln.reuse && /[^\x20-\x7E’‘“”—–…é]|[=+/]/.test(spoken(ln.said)));
  if (odd.length) { console.log("\nlines whose words still have symbols (add them to SAY):"); for (const ln of odd) console.log(`  ${ln.who} ${ln.key}: ${spoken(ln.said)}`); }
  return 0;
}

function request(cast, who, prompt) {
  const c = cast[who];
  if (!c) return null;
  if (c.model === "seed_audio") return { model: "seed_audio", format: "mp3", prompt, medias: [{ role: "audio_references", value: c.audio_reference_job }] };
  return { model: "text2speech_v2", variant: "elevenlabs", voice_type: c.voice_type || "preset", voice_id: c.voice, prompt };
}

function batch(out, o) {
  if (!out) return usage();
  if (!fs.existsSync(CAST)) { console.log("docs/voice-cast.json isn't here (it's private): can't write the requests."); return 1; }
  const cast = read(CAST).cast, only = o.who ? new Set(o.who.split(",")) : null, items = [], none = new Set();
  for (const ln of state(o.lines)) {
    if (ln.has || ln.reuse || (only && !only.has(ln.who))) continue;
    const params = request(cast, ln.who, spoken(ln.said));
    if (!params) { none.add(ln.who); continue; }
    items.push({ who: ln.who, key: ln.key, said: ln.said, where: ln.where.slice(0, 3), params, url: null });
  }
  fs.writeFileSync(out, JSON.stringify({ made: new Date().toISOString(), items }, null, 1) + "\n");
  console.log(`${items.length} lines to record -> ${path.relative(ROOT, out)}` + (none.size ? ` (no voice in the cast for: ${[...none].join(", ")})` : ""));
  return 0;
}

async function add(file) {
  if (!file) return usage();
  const b = read(file), m = manifest(), ready = b.items.filter((it) => it.url);
  let got = 0;
  for (const it of ready) {
    const raw = path.join(RAW, it.who, it.key + ".mp3");
    if (!fs.existsSync(raw)) {
      const r = await fetch(it.url);
      if (!r.ok) { console.log(`skip ${it.who}/${it.key}: download failed (${r.status})`); continue; }
      fs.mkdirSync(path.dirname(raw), { recursive: true });
      fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
    }
    got++;
  }
  if (got) require("./media.js").main(["make", RAW, DIR, "--kind", "voice"]);
  for (const it of ready) if (fs.existsSync(path.join(DIR, it.who, it.key + ".mp3"))) (m[it.who] = m[it.who] || {})[it.key] = 1;
  let all = [];
  try { all = state(); } catch { console.log("no collected line list: reused story recordings not added"); }
  for (const ln of all) if (ln.reuse) (m[ln.who] = m[ln.who] || {})[ln.key] = ln.reuse;
  saveManifest(m);
  console.log(`${got} of ${b.items.length} takes in; manifest has ${Object.values(m).reduce((n, v) => n + Object.keys(v).length, 0)} lines`);
  return 0;
}

function usage() {
  console.log("Usage:\n  node scripts/readalong-voices.js status [--lines <file>]\n  node scripts/readalong-voices.js batch <out.json> [--who a,b] [--lines <file>]\n  node scripts/readalong-voices.js add <batch.json>");
  return 2;
}

async function main(argv) {
  const [cmd, ...rest] = argv, o = {}, pos = [];
  for (let i = 0; i < rest.length; i++) { if (rest[i] === "--lines") o.lines = rest[++i]; else if (rest[i] === "--who") o.who = rest[++i]; else pos.push(rest[i]); }
  if (cmd === "status") return status(o);
  if (cmd === "batch") return batch(pos[0], o);
  if (cmd === "add") return add(pos[0]);
  return usage();
}
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
module.exports = { lines, storyVoices, spoken, request, state };
