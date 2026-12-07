// Read-along's recorded voices (RA-2): the recording names, the manifest against the files, who can speak, and the tool's
// helpers. The browser half (each story line in its speaker's voice, the guide for the rest) is checked in the browser.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const { key, src } = require("../public/js/readalong.js");
const Voices = require("../scripts/readalong-voices.js");
const pub = path.join(__dirname, "../public"), dir = path.join(pub, "assets/readalong");

// a recording is named by its exact words; spacing doesn't change them, any letter does
assert.strictEqual(key("Hello there, Recruit."), key("  Hello   there,\nRecruit. "), "spaces and line breaks don't change a line's key");
assert.notStrictEqual(key("Hello there, Recruit."), key("Hello there, recruit."), "any letter changes a line's key");
assert(/^[0-9a-z]+$/.test(key("A. Sense")), "keys are file-name safe");
assert.strictEqual(src("glitch", "abc", 1), "/assets/readalong/glitch/abc.mp3");
assert.strictEqual(src("rivet", "abc", "/assets/story/ep1/voice/x.mp3"), "/assets/story/ep1/voice/x.mp3", "a reused story recording plays from its own place");

// every guide and every speaker in a lesson's story card is a character with a voice
const chars = JSON.parse(fs.readFileSync(path.join(pub, "data/characters.json"), "utf8"));
const cast = chars.characters || chars;
const learn = fs.readFileSync(path.join(pub, "js/learn.js"), "utf8");
const guides = [...learn.matchAll(/CREW\("([a-z]+)"/g)].map((m) => m[1]);
assert(guides.length >= 8, "learn.js names each chapter's guide");
for (const g of guides) assert(cast[g], `the guide ${g} is in characters.json`);
for (const id of JSON.parse(fs.readFileSync(path.join(pub, "data/lessons/index.json"), "utf8"))) {
  const L = JSON.parse(fs.readFileSync(path.join(pub, `data/lessons/${id}.json`), "utf8"));
  for (const s of L.steps.filter((s) => s.type === "story")) for (const ln of s.lines) assert(cast[ln.who], `${id}: ${ln.who} is in characters.json`);
}
assert(/who: r\.dataset\.who/.test(learn), "a story line is read by its speaker, not the guide");

// the manifest matches the files, both ways
const voices = fs.existsSync(path.join(dir, "index.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8")).voices : {};
const listed = new Set();
for (const [who, lines] of Object.entries(voices)) {
  assert(cast[who], `manifest: ${who} is a character`);
  for (const [k, v] of Object.entries(lines)) {
    assert(/^[0-9a-z]+$/.test(k), `manifest: ${who}/${k} is a key`);
    if (v === 1) { assert(fs.existsSync(path.join(dir, who, k + ".mp3")), `manifest: ${who}/${k}.mp3 is there`); listed.add(`${who}/${k}.mp3`); }
    else assert(typeof v === "string" && v.startsWith("/assets/") && fs.existsSync(path.join(pub, v)), `manifest: ${who}/${k} points at a recording that's there (${v})`);
  }
}
if (fs.existsSync(dir)) for (const who of fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isDirectory())) {
  for (const f of fs.readdirSync(path.join(dir, who))) assert(listed.has(`${who}/${f}`), `public/assets/readalong/${who}/${f} is in the manifest`);
}

// the tool: words for symbols, and requests that follow the cast's rules
assert.strictEqual(Voices.spoken("The Archive · the dark stacks"), "The Archive, the dark stacks");
assert.strictEqual(Voices.spoken("A 330 Ω resistor at 45°"), "A 330 ohms resistor at 45 degrees");
assert.strictEqual(Voices.spoken("About 3.4 m, or 1 m = 100 cm."), "About 3.4 meters, or 1 meter equals 100 centimeters.", "a unit after a number is said as its word");
assert.strictEqual(Voices.spoken("A 1,000 kg car and a 1.5 ms pulse"), "A 1,000 kilogram car and a 1.5 millisecond pulse");
assert.strictEqual(Voices.spoken("Speed: meters per second (m/s)."), "Speed: meters per second, M per S.", "a symbol the lesson teaches is spelled out");
assert.strictEqual(Voices.spoken("Speed when it lands ≈ √(2 × 9.8 × height)."), "Speed when it lands is about the square root of 2 times 9.8 times height.");
const fake = { glitch: { model: "seed_audio", audio_reference_job: "J" }, rivet: { model: "text2speech_v2", voice: "V" } };
const seed = Voices.request(fake, "glitch", "Hi.");
assert.deepStrictEqual(seed.medias, [{ role: "audio_references", value: "J" }], "a teen's line uses only the picked take (never an image reference too)");
assert.strictEqual(Voices.request(fake, "rivet", "Hi.").voice_id, "V");
assert.strictEqual(Voices.request(fake, "volt", "Hi."), null, "no voice in the cast, no request");
for (const [k, v] of Voices.storyVoices()) assert(/^[a-z0-9_]+\/[0-9a-z]+$/.test(k) && fs.existsSync(path.join(pub, v)), `story recording ${k} is there`);

console.log(`readalong ok (${Object.values(voices).reduce((n, l) => n + Object.keys(l).length, 0)} recorded lines)`);
