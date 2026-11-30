/*
 * The Archive run (ARC-1, docs/archive-run-plan.md): Episode 1, missions 2–4, in the dark Archive.
 * UMD: the server, the tests and the /archive page share it. Every reading comes from sensors.js, so what this game says
 * about a sensor is what the lessons teach (ultrasonic: soft, tilted, past 4 m; lidar: clear glass; a camera needs light;
 * a touch sensor only feels what it bumps).
 * - KIT: Volt's sensors, the repair bench's four Sense parts (a choice's value is its place here).
 * - Benches (Build): one target in front of Volt; bench(setting, choice) says whether the sensor finds it.
 * - Areas (Mission): Volt drives a path past checkpoints it must notice in time (or bump) or measure (or leave a gap in
 *   Glitch's map); run(setting, choice) goes checkpoint by checkpoint and stops at the first miss.
 * - MISSION for missions.js: predict finds / getsThrough, goals foundInDark / fools / through. No mission file stores an
 *   answer: the model works it out.
 * - The Sentinel (SEN-2, docs/sentinel-plan.md), Episode 1's boss at the Archive's exit, in three phases: the dark atrium
 *   (one sensor), the exit hall (`pair`: two sensors at once, sensor fusion: a checkpoint counts when either notices it)
 *   and the exit lever (GUARDS: how Volt sneaks up under the Sentinel's close-range infrared eye, decided by Sensors.cast,
 *   so glass passes the light and black soaks it up). Benches bench-pair and bench-eye; kinds findsBoth, eyeSees, and
 *   goals findsBoth, hidesClose, pullsLever.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sensors.js"));
  else root.Archive = factory(root.Sensors);
})(typeof self !== "undefined" ? self : this, function (Sensors) {
  const T = (v, tier) => (v && typeof v === "object" ? (v[tier] != null ? v[tier] : v.recruit) : v);

  // Volt's sensors, in order (places never change: mission files and progress use them)
  const KIT = [
    { key: "camera", pic: "part_camera", name: { cadet: "Camera", recruit: "Camera", operative: "Camera" }, term: "camera",
      does: { cadet: "It sees, like your eyes.", recruit: "It sees colors and shapes, like your eyes.", operative: "An image sensor: colors and shapes, like an eye. It needs light." } },
    { key: "ultrasonic", pic: "part_ultrasonic", name: { cadet: "Ultrasonic sensor", recruit: "Ultrasonic sensor", operative: "Ultrasonic sensor" }, term: "ultrasonic",
      does: { cadet: "It chirps and listens for the echo.", recruit: "It chirps sound you can't hear and times the echo.", operative: "It times an ultrasonic echo: distance = 343 × time ÷ 2. Reaches about 4 m." } },
    { key: "touch", pic: "part_touch", name: { cadet: "Touch whisker", recruit: "Touch whisker", operative: "Touch whisker" }, term: "touch-sensor",
      does: { cadet: "It feels bumps.", recruit: "It feels when Volt bumps into something.", operative: "A contact switch: it reports only on touch." } },
    { key: "lidar", pic: "part_lidar", name: { cadet: "Lidar", recruit: "Lidar puck", operative: "Lidar puck" }, term: "lidar",
      does: { cadet: "It sees with a laser.", recruit: "It times flashes of laser light. Reaches about 12 m.", operative: "A laser rangefinder: distance from the flash's round trip at light speed. Reaches about 12 m." } },
  ];
  const kitOf = (v) => KIT[v] || KIT[1];

  // what's in the Archive, as sensors.js surfaces (tilt in degrees)
  const THINGS = {
    shelf: { surface: "wall", name: { cadet: "bookshelf", recruit: "bookshelf", operative: "steel bookshelf" } },
    curtain: { surface: "soft", name: { cadet: "soft curtain", recruit: "velvet curtain", operative: "velvet curtain" } },
    leaning: { surface: "wall", tilt: 35, name: { cadet: "tipped-over shelf", recruit: "fallen shelf leaning at an angle", operative: "fallen shelf leaning 35°" } },
    farwall: { surface: "wall", name: { cadet: "far wall", recruit: "atrium's far wall", operative: "atrium's far wall" } },
    glass: { surface: "glass", name: { cadet: "glass case", recruit: "glass display case", operative: "glass display case" } },
    glassdoor: { surface: "glass", name: { cadet: "glass door", recruit: "glass door", operative: "glass door" } },
    door: { surface: "wall", name: { cadet: "exit door", recruit: "exit door", operative: "exit door" } },
  };
  const thingName = (id, tier) => T(THINGS[id].name, tier);

  // the test benches: what sits in front of Volt (a target's value is its place in `targets`)
  const BENCHES = {
    "bench-dark": { lesson: "sensors", targets: [{ thing: "shelf", dist: 1.5 }], lightChoice: true },
    "bench-soft": { lesson: "ultrasonic", focus: "ultrasonic", targets: [{ thing: "shelf", dist: 1.5 }, { thing: "curtain", dist: 1.5 }, { thing: "leaning", dist: 1.5 }, { thing: "farwall", dist: 6 }] },
    "bench-glass": { lesson: "lidar", focus: "lidar", targets: [{ thing: "shelf", dist: 1.5 }, { thing: "glass", dist: 1.5 }, { thing: "farwall", dist: 6 }] },
    // the Sentinel's benches: two sensors at once on a glass case and a curtain; the Sentinel's infrared eye pointed at Volt
    "bench-pair": { lesson: "showdown", pair: true, targets: [{ thing: "glass", dist: 2 }, { thing: "curtain", dist: 2 }] },
    "bench-eye": { lesson: "showdown", eye: true, dists: [0.3, 0.6, 1, 1.5], covers: [0, 1, 2] },
  };
  // the areas Volt drives through, in path order (need: notice = sense it in time or bump it; measure = Glitch's map)
  const AREAS = {
    dark: { lesson: "sensors", name: { cadet: "The dark stacks", recruit: "The dark stacks", operative: "The dark stacks" },
      checks: [{ thing: "shelf", dist: 2, need: "notice" }, { thing: "shelf", dist: 1.2, need: "notice" }, { thing: "shelf", dist: 3, need: "notice" }],
      volt: { cadet: "Volt points its camera into the dark and beeps. It thinks the camera can see!", recruit: "Volt swivels its camera into the dark and beeps proudly, as if a camera could see anything.", operative: "Volt beeps at its camera, confident it will see. It's dark in here." } },
    soft: { lesson: "ultrasonic", name: { cadet: "The reading room", recruit: "The reading room", operative: "The reading room" },
      checks: [{ thing: "shelf", dist: 2, need: "notice" }, { thing: "curtain", dist: 1.2, need: "notice" }, { thing: "leaning", dist: 1.5, need: "notice" }, { thing: "farwall", dist: 6, need: "measure" }],
      volt: { cadet: "Volt chirps like a bat. It thinks every echo comes back!", recruit: "Volt chirps happily, sure that every chirp will echo back.", operative: "Volt chirps, assuming every surface returns an echo." } },
    glass: { lesson: "lidar", name: { cadet: "The security wing", recruit: "The security wing", operative: "The security wing" },
      checks: [{ thing: "shelf", dist: 2.5, need: "notice" }, { thing: "glass", dist: 1.5, need: "notice" }, { thing: "glassdoor", dist: 2, need: "notice" }],
      volt: { cadet: "Volt flashes its laser and beeps. It thinks the laser sees everything!", recruit: "Volt flicks its laser around and beeps, sure the laser sees everything.", operative: "Volt trusts its lidar to see every surface." } },
    // the Sentinel, phases 1 and 2
    atrium: { lesson: "showdown", boss: 1, name: { cadet: "The dark hall", recruit: "The dark atrium", operative: "The dark atrium" },
      checks: [{ thing: "shelf", dist: 2, need: "notice" }, { thing: "door", dist: 9, need: "measure" }],
      volt: { cadet: "The lights go out. Volt turns on its camera and beeps. It thinks the camera can see!", recruit: "The lights go out, and Volt swings its camera toward the door, beeping as if it could see in the dark.", operative: "Lights out. Volt reaches for its camera first." } },
    hall: { lesson: "showdown", boss: 2, pair: true, name: { cadet: "The glass and curtain hall", recruit: "The exit hall", operative: "The exit hall" },
      checks: [{ thing: "glass", dist: 2.5, need: "notice" }, { thing: "curtain", dist: 2, need: "notice" }, { thing: "glass", dist: 1.5, need: "notice" }, { thing: "curtain", dist: 2.5, need: "notice" }],
      volt: { cadet: "Volt picks its favorite sensor and beeps. It thinks one sensor is enough!", recruit: "Volt beeps confidently, sure that one good sensor is all it needs.", operative: "Volt trusts a single sensor for the whole hall." } },
  };
  // phase 3: how Volt sneaks up to the exit lever under the Sentinel's close-range infrared eye (a choice's value is its
  // place). The eye looks along one line; what's in the way decides what it sees, through Sensors.cast.
  const COVERS = [
    { key: "open", icon: "🤖", name: { cadet: "Just roll up", recruit: "Roll up in the open", operative: "In the open" } },
    { key: "glass", icon: "🪟", name: { cadet: "Hide behind the glass", recruit: "Behind the glass case", operative: "Behind the glass case" } },
    { key: "tarp", icon: "⬛", name: { cadet: "Hide under the black cloth", recruit: "Under the black tarp", operative: "Under the black tarp" } },
    { key: "far", icon: "↩️", name: { cadet: "Wait far away", recruit: "Wait by the far wall", operative: "Wait by the far wall" } },
  ];
  const GUARDS = {
    lever: { lesson: "showdown", boss: 3, lever: 0.5, farAt: 2, name: { cadet: "The big lever", recruit: "The exit lever", operative: "The exit lever" },
      volt: { cadet: "Volt points at the glass case and beeps. It thinks glass hides it like a wall!", recruit: "Volt rolls toward the glass case, beeping happily, sure the glass will hide it like a wall.", operative: "Volt assumes the glass case blocks the eye like a wall." } },
  };
  const NONE = 4; // a pair's second slot left empty
  const LIGHT = false; // the Archive's power is off: every bench and area is dark unless a bench's flashlight is on

  // one reading of a thing, from sensors.js
  function reading(sensorKey, thing, dist, light) {
    const th = THINGS[thing];
    return Sensors.read(sensorKey, th.surface, dist, th.tilt || 0, { light });
  }

  // why a reading missed (or what it read), in the student's words
  function readText(sensorKey, thing, r, tier) {
    const name = thingName(thing, tier);
    if (tier === "operative") return r.why;
    if (tier === "cadet") return {
      ok: `It found the ${name}!`, dark: "It's too dark for the camera to see.", touch: "The whisker only feels things it bumps into.",
      absorb: `The ${name} soaked up the sound.`, tilt: `The ${name} bounced the sound away to the side.`,
      far: sensorKey === "ultrasonic" ? "Too far away for the sound." : "Too far away.", pass: `The laser went right through the ${name}.`,
    }[r.reason];
    if (r.reason === "ok") return r.time != null ? `The echo came back from the ${name}: ${r.dist.toFixed(1)} m away.` : r.why;
    return r.why;
  }

  // ---- the benches ----
  // choice: { sensor (KIT place), target (place in the bench's targets), light (0 off, 1 on: the flashlight) }
  function bench(setting, ch) {
    const B = BENCHES[setting], t = B.targets[ch.target] || B.targets[0], s = kitOf(ch.sensor);
    const light = B.lightChoice ? ch.light === 1 : LIGHT;
    const r = reading(s.key, t.thing, t.dist, light);
    return { kind: "bench", setting, sensor: s.key, thing: t.thing, dist: t.dist, light, found: r.ok, read: r };
  }

  // ---- two sensors at once (sensor fusion, lesson 5) ----
  const pairOf = (setting) => !!((AREAS[setting] && AREAS[setting].pair) || (BENCHES[setting] && BENCHES[setting].pair));
  // the sensors a choice switches on: one, or two where the setting allows a pair (sensor2 NONE, or the same, is one)
  function sensorsOf(setting, ch) {
    const a = kitOf(ch.sensor), b = pairOf(setting) && ch.sensor2 !== NONE ? KIT[ch.sensor2] : null;
    return b && b !== a ? [a, b] : [a];
  }
  // what the sensors notice of a thing: any one of them is enough
  function sense(ss, thing, dist, light) {
    const reads = ss.map((s) => ({ key: s.key, read: reading(s.key, thing, dist, light) })), hit = reads.find((x) => x.read.ok);
    return { ok: !!hit, read: (hit || reads[0]).read, by: hit ? hit.key : null, reads };
  }

  // ---- the runs ----
  function run(setting, ch) {
    const A = AREAS[setting], ss = sensorsOf(setting, ch), steps = [];
    let stopAt = null;
    for (let i = 0; i < A.checks.length; i++) {
      const c = A.checks[i], x = sense(ss, c.thing, c.dist, LIGHT);
      const result = x.ok ? (c.need === "measure" ? "measured" : "noticed") : c.need === "measure" ? "gap" : "bump";
      steps.push({ thing: c.thing, dist: c.dist, need: c.need, ok: x.ok, result, read: x.read, by: x.by, reads: x.reads });
      if (!x.ok) { stopAt = i; break; }
    }
    return { kind: "run", setting, sensor: ss[0].key, sensors: ss.map((s) => s.key), steps, through: stopAt === null, stopAt, of: A.checks.length };
  }

  // ---- the Sentinel's eye (phase 3 and its bench) ----
  // what its infrared eye sees along its line with Volt d m away, out in the open, behind a glass case or under the tarp
  function eyeAt(cover, d) {
    const volt = (x, surface) => Sensors.box(x, -0.2, x + 0.3, 0.2, surface), glassAt = Math.max(0.05, d - 0.2);
    const shapes = cover === "tarp" ? [volt(d, "black")] : cover === "glass" ? [Sensors.box(glassAt, -0.3, glassAt + 0.02, 0.3, "glass"), volt(d, "wall")] : [volt(d, "wall")];
    const hit = Sensors.cast(Sensors.segments(shapes), 0, 0, 0, "infrared");
    return { seen: !!hit, reason: hit ? "ok" : d > Sensors.SENSORS.infrared.range ? "far" : "absorb", time: hit ? hit.time : null };
  }
  function eye(setting, ch) {
    const G = GUARDS[setting], c = COVERS[ch.cover] || COVERS[0], far = c.key === "far", d = far ? G.farAt : G.lever, e = eyeAt(far ? "open" : c.key, d);
    return { kind: "eye", setting, cover: c.key, dist: d, seen: e.seen, reason: e.reason, time: e.time, reaches: !far, pulls: !e.seen && !far };
  }
  function eyeBench(setting, ch) {
    const B = BENCHES[setting], c = COVERS[B.covers.includes(ch.cover) ? ch.cover : B.covers[0]], d = B.dists[ch.dist] != null ? B.dists[ch.dist] : B.dists[1];
    const e = eyeAt(c.key, d), close = d <= Sensors.SENSORS.infrared.range;
    return { kind: "eyeBench", setting, cover: c.key, dist: d, seen: e.seen, reason: e.reason, time: e.time, close, hidden: !e.seen && close };
  }
  // the pair bench: both targets, one after the other, with the same sensors
  function pairBench(setting, ch) {
    const B = BENCHES[setting], ss = sensorsOf(setting, ch);
    const tests = B.targets.map((t) => ({ thing: t.thing, dist: t.dist, ...sense(ss, t.thing, t.dist, LIGHT) }));
    return { kind: "pairBench", setting, sensor: ss[0].key, sensors: ss.map((s) => s.key), tests, both: tests.every((x) => x.ok) };
  }
  // any setting's result, as missions.js and the page ask for it
  function result(setting, ch) {
    if (GUARDS[setting]) return eye(setting, ch);
    const B = BENCHES[setting];
    if (B) return B.pair ? pairBench(setting, ch) : B.eye ? eyeBench(setting, ch) : bench(setting, ch);
    return run(setting, ch);
  }

  // one change that gets Volt through an area, from the mission's allowed choices; for a pair, one slot at a time (the
  // second slot first, so an empty slot is filled before a working sensor is swapped)
  const sensorsAllowed = (m) => ((m && m.allow && m.allow.sensor) || KIT.map((k, i) => i));
  function better(m, setting, ch, ok = (c) => run(setting, c).through) {
    const allowed = sensorsAllowed(m);
    if (!pairOf(setting)) { const v = allowed.find((x) => ok({ sensor: x })); return v == null ? null : { sensor: v }; }
    for (const v of (m && m.allow && m.allow.sensor2) || [...KIT.keys(), NONE]) if (v !== ch.sensor2 && ok({ ...ch, sensor2: v })) return { sensor2: v };
    for (const v of allowed) if (v !== ch.sensor && ok({ ...ch, sensor: v })) return { sensor: v };
    return null;
  }
  // the tip for a pair: add or swap one sensor, and why it covers the blind spot (from the kept sensor's miss)
  function pairTip(change, ss, reads, tier) {
    const v = change.sensor2 != null ? change.sensor2 : change.sensor, name = T(KIT[v].name, tier);
    const kept = change.sensor2 != null ? ss[0] : ss[1] || ss[0], miss = (reads.find((x) => x.key === kept.key && !x.read.ok) || reads.find((x) => !x.read.ok) || reads[0]).read;
    const because = becauseText(v, miss.reason, tier), add = change.sensor2 != null && ss.length === 1;
    return add
      ? T({ cadet: `Add the ${name} too! ${because}`, recruit: `Switch on the ${name} as Volt's second sensor: ${because.replace(/^./, (c) => c.toLowerCase())} Two kinds of sensor cover each other's blind spots.`, operative: `Fuse in the ${name}. ${because}` }, tier)
      : T({ cadet: `Swap in the ${name}. ${because}`, recruit: `Swap in the ${name}: ${because.replace(/^./, (c) => c.toLowerCase())} Change just that one sensor, then run again.`, operative: `Swap to the ${name}. ${because}` }, tier);
  }
  // a short reason the suggested sensor works where the chosen one didn't
  function becauseText(sugg, reason, tier) {
    const k = KIT[sugg].key;
    const R = {
      ultrasonic: { dark: { cadet: "Sound doesn't need light.", recruit: "Sound doesn't need light, so it works in the dark.", operative: "Sound needs no light." },
        touch: { cadet: "It finds things before Volt bumps them.", recruit: "It finds things before Volt reaches them.", operative: "It ranges ahead of contact." },
        pass: { cadet: "Sound bounces off glass.", recruit: "Sound bounces off glass, so it hears the glass that the laser misses.", operative: "Glass reflects sound, though it passes the laser." } },
      lidar: { absorb: { cadet: "The laser bounces off soft things.", recruit: "Its laser comes back from soft things, tilted things and far walls.", operative: "Laser light scatters back from soft and tilted surfaces and ranges to 12 m." },
        dark: { cadet: "It makes its own light.", recruit: "It makes its own laser light, so the dark doesn't stop it.", operative: "Lidar supplies its own light." },
        touch: { cadet: "It finds things before Volt bumps them.", recruit: "It finds things before Volt reaches them.", operative: "It ranges ahead of contact." } },
    };
    const key = k === "lidar" && (reason === "tilt" || reason === "far") ? "absorb" : reason;
    return T((R[k] && R[k][key]) || { cadet: "It works here.", recruit: "It gets Volt through here.", operative: "It covers every checkpoint here." }, tier);
  }

  // the explain card for a bench test or a run (cards.js): the headline, findings, and one change to try
  function report(m, ch, tier = "recruit") {
    const setting = m.setting, B = BENCHES[setting];
    if (GUARDS[setting]) return eyeReport(m, ch, tier);
    if (B) return B.pair ? pairBenchReport(m, ch, tier) : B.eye ? eyeBenchReport(m, ch, tier) : benchReport(m, bench(setting, ch), ch, tier);
    const r = run(setting, ch), s = KIT.find((k) => k.key === r.sensor), A = AREAS[setting], ss = sensorsOf(setting, ch), pair = ss.length > 1;
    const kName = (key) => T(KIT.find((k) => k.key === key).name, tier);
    const items = r.steps.map((x) => {
      const name = thingName(x.thing, tier);
      // with two sensors: who noticed it, or what fooled each one
      const rt = !pair ? readText(r.sensor, x.thing, x.read, tier) : x.ok ? `${kName(x.by)}: ${readText(x.by, x.thing, x.read, tier)}` : x.reads.map((y) => `${kName(y.key)}: ${readText(y.key, x.thing, y.read, tier)}`).join(" ");
      const text = {
        noticed: T({ cadet: `Volt noticed the ${name} and turned. ${rt}`, recruit: `Volt noticed the ${name} ${x.dist} m away and turned in time. ${rt}`, operative: `${rt} Volt turns in time.` }, tier),
        measured: T({ cadet: `Volt measured the ${name} for Glitch's map. ${rt}`, recruit: `Volt measured the ${name} (${x.dist} m), and Glitch adds it to the map. ${rt}`, operative: `${rt} Glitch maps it.` }, tier),
        bump: T({ cadet: `Bump! Volt didn't notice the ${name}. ${rt}`, recruit: `Volt didn't notice the ${name} and bumped it. ${rt}`, operative: `Missed the ${name}: ${rt} Volt bumps it.` }, tier),
        gap: T({ cadet: `Volt couldn't measure the ${name}. Glitch's map has a hole. ${rt}`, recruit: `Volt couldn't measure the ${name}, so Glitch's map has a gap. ${rt}`, operative: `No range on the ${name}: ${rt} The map has a gap.` }, tier),
      }[x.result];
      return { tone: x.ok ? "good" : "bad", title: name.charAt(0).toUpperCase() + name.slice(1) + (x.ok ? " ✓" : " ✗"), text, terms: pair ? [...ss.map((k) => k.term), "sensor-fusion"] : [s.term] };
    });
    for (let i = r.steps.length; i < r.of; i++) items.push({ tone: "", title: thingName(A.checks[i].thing, tier).replace(/^./, (c) => c.toUpperCase()), text: T({ cadet: "Not tested yet.", recruit: "Not tested yet: Volt didn't get this far.", operative: "Not reached." }, tier) });
    let tip, change = null;
    const sName = pair ? `${kName(ss[0].key)} ${T({ cadet: "and", recruit: "and", operative: "+" }, tier)} ${kName(ss[1].key)}` : T(s.name, tier);
    if (r.through) tip = pair ? T({ cadet: `The ${sName} worked as a team!`, recruit: `The ${sName} together got Volt through: where one was fooled, the other noticed. That's sensor fusion.`, operative: `${sName}: each covers the other's blind spot (sensor fusion).` }, tier)
      : T({ cadet: `The ${sName} got Volt through!`, recruit: `The ${sName} works in ${T(A.name, tier).toLowerCase()}: every checkpoint, no bumps.`, operative: `${sName}: clean run.` }, tier);
    else {
      const last = r.steps[r.stopAt], sugg = better(m, setting, ch);
      if (sugg && pairOf(setting)) { change = sugg; tip = pairTip(sugg, ss, last.reads, tier); }
      else if (sugg && KIT[sugg.sensor].key !== r.sensor) {
        const v = sugg.sensor; change = sugg;
        tip = T({ cadet: `Try the ${T(KIT[v].name, tier)}. ${becauseText(v, last.read.reason, tier)}`, recruit: `Try the ${T(KIT[v].name, tier)}: ${becauseText(v, last.read.reason, tier).replace(/^./, (c) => c.toLowerCase())} Change just the sensor, then run again.`, operative: `Swap to the ${T(KIT[v].name, tier)}. ${becauseText(v, last.read.reason, tier)}` }, tier);
      } else tip = pairOf(setting) ? T({ cadet: "Pick two sensors that are fooled by different things.", recruit: "Pick two kinds of sensor that get fooled by different things, so one covers the other's blind spot.", operative: "Choose two sensors with different blind spots." }, tier)
        : T({ cadet: "Try a different sensor.", recruit: "Try a different sensor, one change at a time.", operative: "Change the sensor and test again." }, tier);
    }
    const stuck = r.steps[r.stopAt || 0];
    const headline = r.through
      ? { tone: "good", text: T({ cadet: "Volt got through!", recruit: "Volt got through without a bump!", operative: "Through: no bumps." }, tier) }
      : { tone: "bad", text: stuck.result === "gap" ? T({ cadet: "Glitch's map has a hole.", recruit: "Not yet: Glitch's map has a gap.", operative: "Incomplete map." }, tier) : T({ cadet: `Bump! Volt hit the ${thingName(stuck.thing, tier)}.`, recruit: `Not yet: Volt bumped the ${thingName(stuck.thing, tier)}.`, operative: `Contact: the ${thingName(stuck.thing, tier)}.` }, tier) };
    return { headline, items, tip: { text: tip, change }, through: r.through, stopAt: r.stopAt };
  }
  function benchReport(m, b, ch, tier) {
    const s = KIT.find((k) => k.key === b.sensor), name = thingName(b.thing, tier), B = BENCHES[m.setting], sName = T(s.name, tier);
    const items = [{ tone: b.found ? "good" : "bad", title: `${sName}${B.lightChoice ? (b.light ? T({ cadet: ", light on", recruit: ", flashlight on", operative: ", lit" }, tier) : T({ cadet: ", in the dark", recruit: ", in the dark", operative: ", dark" }, tier)) : ""}`, text: readText(b.sensor, b.thing, b.read, tier), terms: [s.term] }];
    // a tip's change is offered only when that one change reaches the bench's goal; otherwise the tip is advice only
    let tip, change = null;
    const goal = (x) => (B.lightChoice ? x.found && !x.light : x.sensor === B.focus && !x.found);
    const allowed = sensorsAllowed(m), targets = (m.allow && m.allow.target) || B.targets.map((x, i) => i);
    const reaches = (c) => goal(bench(m.setting, { ...ch, ...c }));
    if (B.lightChoice) { // the dark bench: the goal is finding the shelf with the light off, as in the Archive
      const sugg = allowed.find((v) => reaches({ sensor: v }));
      if (goal(b)) tip = T({ cadet: `The ${sName} works in the dark!`, recruit: `The ${sName} works in the dark, so it can guide Volt through the Archive.`, operative: `${sName}: works without light.` }, tier);
      else if (b.light && reaches({ light: 0 })) { change = { light: 0 }; tip = T({ cadet: "Now turn the light off. The Archive is dark!", recruit: "The Archive has no light. Switch the flashlight off and test again.", operative: "Retest dark: the Archive has no power." }, tier); }
      else if (sugg != null) { change = { sensor: sugg }; tip = T({ cadet: `Try the ${T(KIT[sugg].name, tier)}. ${becauseText(sugg, b.read.reason, tier)}`, recruit: `Try the ${T(KIT[sugg].name, tier)}: ${becauseText(sugg, b.read.reason, tier).replace(/^./, (c) => c.toLowerCase())}`, operative: `Try the ${T(KIT[sugg].name, tier)}. ${becauseText(sugg, b.read.reason, tier)}` }, tier); }
      else tip = T({ cadet: "The Archive is dark. Which sensor still works with the light off?", recruit: "The Archive has no light. Switch the flashlight off, then find a sensor that still works.", operative: "Find a sensor that works with the light off." }, tier);
    } else { // the ultrasonic and lidar benches: the goal is finding what fools the bench's sensor
      const focus = KIT.findIndex((k) => k.key === B.focus), fName = T(KIT[focus].name, tier);
      const fool = targets.find((v) => reaches({ target: v }));
      if (goal(b)) tip = T({ cadet: `You found what fools the ${fName}!`, recruit: `You found something that fools the ${fName}. Remember it in the Archive.`, operative: `Blind spot found for the ${fName}.` }, tier);
      else if (b.sensor !== B.focus && reaches({ sensor: focus })) { change = { sensor: focus }; tip = T({ cadet: `Now try the ${fName} on the same thing.`, recruit: `Now test the ${fName} on the same target.`, operative: `Run the ${fName} on this target.` }, tier); }
      else if (b.sensor === B.focus && fool != null) { change = { target: fool }; tip = T({ cadet: `Try the ${thingName(B.targets[fool].thing, tier)}.`, recruit: `Try the ${thingName(B.targets[fool].thing, tier)} next.`, operative: `Test the ${thingName(B.targets[fool].thing, tier)}.` }, tier); }
      else tip = T({ cadet: `What fools the ${fName}? Test it on each thing.`, recruit: `Find what fools the ${fName}: test it on each target.`, operative: `Test the ${fName} across the targets to find its blind spots.` }, tier);
    }
    if (!tip) tip = T({ cadet: "Try another test.", recruit: "Change one thing and test again.", operative: "Change one variable and retest." }, tier);
    const headline = { tone: b.found ? "good" : "bad", text: b.found ? T({ cadet: `It found the ${name}!`, recruit: `The ${sName} found the ${name}.`, operative: `${sName}: return from the ${name}.` }, tier) : T({ cadet: `It missed the ${name}.`, recruit: `The ${sName} missed the ${name}.`, operative: `${sName}: no return from the ${name}.` }, tier) };
    return { headline, items, tip: { text: tip, change }, found: b.found };
  }

  // ---- the Sentinel's explain cards ----
  // what the eye saw, and why: lesson 5's infrared rules (0.8 m, clear glass, black), as sensors.js decides them
  function eyeText(e, tier) {
    const d = e.dist, t = e.time != null ? Sensors.fmtTime(e.time) : "";
    if (e.seen && e.cover === "glass") return T({ cadet: "The eye's light went right through the glass and saw Volt.", recruit: `Infrared goes straight through clear glass, so the eye saw Volt behind it, ${d} m away.`, operative: `Infrared passes clear glass; the return came from Volt at ${d} m (${t}).` }, tier);
    if (e.seen) return T({ cadet: "The eye saw Volt's shiny metal.", recruit: `The infrared bounced off Volt's metal ${d} m away, inside the eye's 0.8 m reach.`, operative: `Return from Volt's hull at ${d} m (${t}), inside the 0.8 m range.` }, tier);
    if (e.reason === "absorb") return T({ cadet: "Black soaks up the eye's light, so it saw nothing.", recruit: "Black soaks up infrared light, so nothing came back. The eye thinks the floor is empty.", operative: "Black absorbs infrared: no return, so the Sentinel reads an empty floor." }, tier);
    return T({ cadet: "Too far for the eye to see.", recruit: `Too far: a simple infrared eye only reaches about 0.8 m, and Volt is ${d} m away.`, operative: `Out of range: ${d} m is past the eye's 0.8 m.` }, tier);
  }
  const coverName = (key, tier) => T(COVERS.find((c) => c.key === key).name, tier);
  const TARP = COVERS.findIndex((c) => c.key === "tarp");
  function eyeReport(m, ch, tier) {
    const e = eye(m.setting, ch), allowed = (m.allow && m.allow.cover) || COVERS.map((c, i) => i);
    const items = [{ tone: e.seen ? "bad" : "good", title: T({ cadet: "The Sentinel's eye", recruit: "The Sentinel's infrared eye", operative: "Infrared eye" }, tier) + (e.seen ? " ✗" : " ✓"), text: eyeText(e, tier), terms: ["infrared"] }];
    if (!e.seen) items.push({ tone: e.reaches ? "good" : "bad", title: T({ cadet: "The lever", recruit: "The lever", operative: "The lever" }, tier) + (e.reaches ? " ✓" : " ✗"),
      text: e.reaches ? T({ cadet: "Volt pulled the lever. The door opens!", recruit: "Hidden right under the eye, Volt pulled the lever. The exit opens!", operative: "Unseen at 0.5 m: lever pulled." }, tier)
        : T({ cadet: "Volt is safe out there, but the lever is too far away.", recruit: "It didn't see Volt, but the lever is 0.5 m from its eye, inside its range, so Volt can't reach it from out there.", operative: "Unseen, but the lever sits inside the eye's range: unreachable from 2 m." }, tier) });
    let tip, change = null;
    if (e.pulls) tip = T({ cadet: "Black soaks up the eye's light. That's what the Sentinel can't see!", recruit: "Black soaks up infrared, so the eye can't see what's under the tarp. That's what this Sentinel can't sense.", operative: "Its eye can't sense what absorbs infrared: the Sentinel only knows what its sensors detect." }, tier);
    else if (allowed.includes(TARP) && eye(m.setting, { cover: TARP }).pulls) {
      change = { cover: TARP };
      tip = T({
        open: { cadet: "Try hiding under the black cloth. Black soaks up the eye's light.", recruit: "Try the black tarp: black soaks up infrared light, so the eye sees nothing under it. Change just how Volt hides.", operative: "Use the black tarp: black absorbs infrared." },
        glass: { cadet: "Glass doesn't hide you from this eye. Try the black cloth!", recruit: "Clear glass doesn't block infrared. Try the black tarp: black soaks it up instead.", operative: "Glass passes infrared; black absorbs it. Use the tarp." },
        far: { cadet: "Volt has to get close. Try the black cloth so it can sneak up.", recruit: "Volt has to reach the lever, inside the eye's range. Under the black tarp it can get close and stay unseen.", operative: "The lever is in range; reach it under the tarp." },
      }[e.cover], tier);
    } else tip = T({ cadet: "Think: what can't the eye see?", recruit: "What can't an infrared eye sense? Lesson 5 has the answer.", operative: "Find what the infrared eye can't detect." }, tier);
    const headline = e.pulls ? { tone: "good", text: T({ cadet: "The door is open!", recruit: "The exit is open!", operative: "Lever pulled: exit open." }, tier) }
      : { tone: "bad", text: e.seen ? T({ cadet: "Spotted! The Sentinel saw Volt.", recruit: "Spotted! The Sentinel's eye saw Volt.", operative: "Detected." }, tier) : T({ cadet: "Safe, but too far from the lever.", recruit: "Not seen, but too far from the lever.", operative: "Undetected, but out of reach." }, tier) };
    return { headline, items, tip: { text: tip, change }, pulls: e.pulls };
  }
  function eyeBenchReport(m, ch, tier) {
    const B = BENCHES[m.setting], b = eyeBench(m.setting, ch), covers = (m.allow && m.allow.cover) || B.covers, dists = (m.allow && m.allow.dist) || B.dists.map((d, i) => i);
    const items = [{ tone: b.seen ? "bad" : "good", title: `${coverName(b.cover, tier)} · ${b.dist} m`, text: eyeText(b, tier), terms: ["infrared"] }];
    const reaches = (c) => eyeBench(m.setting, { ...ch, ...c }).hidden;
    let tip, change = null;
    if (b.hidden) tip = T({ cadet: "Volt hid right next to the eye! Remember how.", recruit: "Volt stayed hidden right next to the eye. Remember how: you'll need it at the exit.", operative: "Undetected inside range. Note the method." }, tier);
    else if (b.seen && covers.includes(TARP) && reaches({ cover: TARP })) { change = { cover: TARP }; tip = T({ cadet: "Try the black cloth at the same spot. Black soaks up the eye's light.", recruit: "Try the black tarp at the same distance: black soaks up infrared light.", operative: "Same distance, black tarp: black absorbs infrared." }, tier); }
    else if (!b.seen && !b.close) {
      const near = dists.find((v) => reaches({ dist: v }));
      if (near != null) { change = { dist: near }; tip = T({ cadet: "Now move Volt close. The black cloth still hides it!", recruit: "Now move Volt close: under the tarp it should stay hidden even right next to the eye.", operative: "Close the distance and retest." }, tier); }
      else tip = T({ cadet: "Out here the eye can't reach Volt. Can Volt get close and still hide?", recruit: "Out here the eye can't reach Volt at all. Can Volt get close and still stay hidden?", operative: "Out of range proves nothing. Find a way to stay hidden inside 0.8 m." }, tier);
    } else tip = T({ cadet: "Try another way to hide.", recruit: "Change one thing: how Volt hides, or how close it is.", operative: "Change one variable and retest." }, tier);
    const headline = b.hidden ? { tone: "good", text: T({ cadet: "Hidden, right under its nose!", recruit: "Hidden, right under its nose!", operative: "Undetected inside range." }, tier) }
      : { tone: "bad", text: b.seen ? T({ cadet: "The eye saw Volt.", recruit: "The eye saw Volt.", operative: "Detected." }, tier) : T({ cadet: "Too far for the eye.", recruit: "Too far for the eye to see.", operative: "Out of range." }, tier) };
    return { headline, items, tip: { text: tip, change }, hidden: b.hidden };
  }
  function pairBenchReport(m, ch, tier) {
    const b = pairBench(m.setting, ch), ss = sensorsOf(m.setting, ch), kName = (key) => T(KIT.find((k) => k.key === key).name, tier), pair = ss.length > 1;
    const items = b.tests.map((x) => ({ tone: x.ok ? "good" : "bad", title: thingName(x.thing, tier).replace(/^./, (c) => c.toUpperCase()) + (x.ok ? " ✓" : " ✗"),
      text: x.reads.map((y) => `${kName(y.key)}: ${readText(y.key, x.thing, y.read, tier)}`).join(" "), terms: [...ss.map((k) => k.term), ...(pair ? ["sensor-fusion"] : [])] }));
    let tip, change = null;
    if (b.both) tip = T({ cadet: "Two kinds of sensor make a good team!", recruit: "Together they cover each other's blind spots. That's sensor fusion, and the exit hall needs it.", operative: "Complementary blind spots: sensor fusion." }, tier);
    else {
      const miss = b.tests.find((x) => !x.ok), sugg = better(m, m.setting, ch, (c) => pairBench(m.setting, c).both);
      if (sugg) { change = sugg; tip = pairTip(sugg, ss, miss.reads, tier); }
      else tip = T({ cadet: "Pick two sensors that are fooled by different things.", recruit: "Pick two kinds of sensor that get fooled by different things.", operative: "Choose two sensors with different blind spots." }, tier);
    }
    const missed = b.tests.filter((x) => !x.ok).map((x) => thingName(x.thing, tier));
    const headline = b.both ? { tone: "good", text: T({ cadet: "Volt noticed both!", recruit: "Volt noticed both!", operative: "Both returns." }, tier) }
      : { tone: "bad", text: T({ cadet: `Volt missed the ${missed.join(" and the ")}.`, recruit: `Volt missed the ${missed.join(" and the ")}.`, operative: `No return from the ${missed.join(" or the ")}.` }, tier) };
    return { headline, items, tip: { text: tip, change }, both: b.both };
  }

  const yesNo =(yes, no) => (m, tier) => [{ value: "yes", label: T(yes, tier) }, { value: "no", label: T(no, tier) }];
  const MISSION = {
    setting: (id) => (BENCHES[id] || AREAS[id] || GUARDS[id] ? id : null),
    clamp: (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])),
    run: (m, ch) => result(m.setting, ch),
    predict: {
      finds: { // "Will Volt's sensor find it?"
        options: yesNo({ cadet: "Yes, it finds it", recruit: "Yes, it finds it", operative: "Yes: a return" }, { cadet: "No, it misses", recruit: "No, it misses it", operative: "No: nothing comes back" }),
        answer: (m, ch) => (bench(m.setting, ch).found ? "yes" : "no"),
      },
      getsThrough: { // "Will Volt get through without a bump?"
        options: yesNo({ cadet: "Yes, no bumps", recruit: "Yes, Volt gets through", operative: "Yes: a clean run" }, { cadet: "No, it bumps", recruit: "No, it gets stuck", operative: "No: contact or a gap" }),
        answer: (m, ch) => (run(m.setting, ch).through ? "yes" : "no"),
      },
      findsBoth: { // "Will Volt notice both?" (the pair bench)
        options: yesNo({ cadet: "Yes, both", recruit: "Yes, it notices both", operative: "Yes: two returns" }, { cadet: "No, it misses one", recruit: "No, it misses one", operative: "No: a blind spot" }),
        answer: (m, ch) => (pairBench(m.setting, ch).both ? "yes" : "no"),
      },
      eyeSees: { // "Will the Sentinel's eye see Volt?" (the eye bench and phase 3)
        options: yesNo({ cadet: "Yes, it sees Volt", recruit: "Yes, it sees Volt", operative: "Yes: a return from Volt" }, { cadet: "No, Volt stays hidden", recruit: "No, Volt stays hidden", operative: "No: no return" }),
        answer: (m, ch) => ((GUARDS[m.setting] ? eye(m.setting, ch) : eyeBench(m.setting, ch)).seen ? "yes" : "no"),
      },
    },
    goal: {
      foundInDark: { met: (m, r) => r.found && !r.light },
      fools: { met: (m, r) => r.sensor === BENCHES[m.setting].focus && !r.found },
      through: { met: (m, r) => r.through },
      findsBoth: { met: (m, r) => r.both },
      hidesClose: { met: (m, r) => r.hidden },
      pullsLever: { met: (m, r) => r.pulls },
    },
  };

  // problems with the benches and areas, as sentences (test/archive.test.js runs it)
  function check() {
    const p = [];
    const singles = KIT.map((k, i) => ({ sensor: i })), pairs = KIT.flatMap((k, i) => [...KIT.keys(), NONE].map((j) => ({ sensor: i, sensor2: j })));
    for (const [id, B] of Object.entries({ ...BENCHES, ...AREAS })) {
      for (const t of B.targets || B.checks || []) if (!THINGS[t.thing]) p.push(`${id}: no thing called ${t.thing}`);
      const tries = pairOf(id) ? pairs : singles;
      if (AREAS[id] && !tries.some((c) => run(id, c).through)) p.push(`${id}: no sensor gets Volt through`);
      if (AREAS[id] && tries.every((c) => run(id, c).through)) p.push(`${id}: every sensor gets through, so the choice doesn't matter`);
      if (AREAS[id] && B.pair && singles.some((c) => run(id, { ...c, sensor2: NONE }).through)) p.push(`${id}: one sensor alone gets through, so the pair doesn't matter`);
      if (B.focus && !B.targets.some((t, i) => !bench(id, { sensor: KIT.findIndex((k) => k.key === B.focus), target: i }).found)) p.push(`${id}: nothing fools the ${B.focus}`);
      if (BENCHES[id] && B.pair && (!pairs.some((c) => pairBench(id, c).both) || pairs.every((c) => pairBench(id, c).both))) p.push(`${id}: the pair bench needs some pairs that find both and some that don't`);
      if (BENCHES[id] && B.eye) { const all = B.covers.flatMap((c) => B.dists.map((d, i) => eyeBench(id, { cover: c, dist: i }))); if (!all.some((x) => x.hidden) || all.every((x) => x.hidden)) p.push(`${id}: the eye bench needs ways to hide close and ways to be seen`); }
    }
    for (const id of Object.keys(GUARDS)) { const all = COVERS.map((c, i) => eye(id, { cover: i })); if (all.filter((x) => x.pulls).length !== 1) p.push(`${id}: exactly one way to the lever should work`); }
    for (const k of KIT) if (!Sensors.SENSORS[k.key]) p.push(`sensors.js has no ${k.key}`);
    return p;
  }

  return { KIT, THINGS, BENCHES, AREAS, GUARDS, COVERS, NONE, bench, run, eye, eyeBench, pairBench, result, report, reading, readText, sensorsOf, MISSION, check, T };
});
