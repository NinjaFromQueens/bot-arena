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
  };
  const thingName = (id, tier) => T(THINGS[id].name, tier);

  // the test benches: what sits in front of Volt (a target's value is its place in `targets`)
  const BENCHES = {
    "bench-dark": { lesson: "sensors", targets: [{ thing: "shelf", dist: 1.5 }], lightChoice: true },
    "bench-soft": { lesson: "ultrasonic", focus: "ultrasonic", targets: [{ thing: "shelf", dist: 1.5 }, { thing: "curtain", dist: 1.5 }, { thing: "leaning", dist: 1.5 }, { thing: "farwall", dist: 6 }] },
    "bench-glass": { lesson: "lidar", focus: "lidar", targets: [{ thing: "shelf", dist: 1.5 }, { thing: "glass", dist: 1.5 }, { thing: "farwall", dist: 6 }] },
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
  };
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

  // ---- the runs ----
  function run(setting, ch) {
    const A = AREAS[setting], s = kitOf(ch.sensor), steps = [];
    let stopAt = null;
    for (let i = 0; i < A.checks.length; i++) {
      const c = A.checks[i], r = reading(s.key, c.thing, c.dist, LIGHT);
      const result = r.ok ? (c.need === "measure" ? "measured" : "noticed") : c.need === "measure" ? "gap" : "bump";
      steps.push({ thing: c.thing, dist: c.dist, need: c.need, ok: r.ok, result, read: r });
      if (!r.ok) { stopAt = i; break; }
    }
    return { kind: "run", setting, sensor: s.key, steps, through: stopAt === null, stopAt, of: A.checks.length };
  }

  // a sensor that gets through an area (or finds a target), from the mission's allowed choices
  const sensorsAllowed = (m) => ((m && m.allow && m.allow.sensor) || KIT.map((k, i) => i));
  function better(m, setting, failing) {
    const ok = sensorsAllowed(m).filter((v) => run(setting, { sensor: v }).through);
    return ok.length ? ok[0] : null;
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
    const setting = m.setting;
    if (BENCHES[setting]) return benchReport(m, bench(setting, ch), ch, tier);
    const r = run(setting, ch), s = KIT.find((k) => k.key === r.sensor), A = AREAS[setting];
    const items = r.steps.map((x) => {
      const name = thingName(x.thing, tier), rt = readText(r.sensor, x.thing, x.read, tier);
      const text = {
        noticed: T({ cadet: `Volt noticed the ${name} and turned. ${rt}`, recruit: `Volt noticed the ${name} ${x.dist} m away and turned in time. ${rt}`, operative: `${rt} Volt turns in time.` }, tier),
        measured: T({ cadet: `Volt measured the ${name} for Glitch's map. ${rt}`, recruit: `Volt measured the ${name} (${x.dist} m), and Glitch adds it to the map. ${rt}`, operative: `${rt} Glitch maps it.` }, tier),
        bump: T({ cadet: `Bump! Volt didn't notice the ${name}. ${rt}`, recruit: `Volt didn't notice the ${name} and bumped it. ${rt}`, operative: `Missed the ${name}: ${rt} Volt bumps it.` }, tier),
        gap: T({ cadet: `Volt couldn't measure the ${name}. Glitch's map has a hole. ${rt}`, recruit: `Volt couldn't measure the ${name}, so Glitch's map has a gap. ${rt}`, operative: `No range on the ${name}: ${rt} The map has a gap.` }, tier),
      }[x.result];
      return { tone: x.ok ? "good" : "bad", title: name.charAt(0).toUpperCase() + name.slice(1) + (x.ok ? " ✓" : " ✗"), text, terms: [s.term] };
    });
    for (let i = r.steps.length; i < r.of; i++) items.push({ tone: "", title: thingName(A.checks[i].thing, tier).replace(/^./, (c) => c.toUpperCase()), text: T({ cadet: "Not tested yet.", recruit: "Not tested yet: Volt didn't get this far.", operative: "Not reached." }, tier) });
    let tip, change = null;
    const sName = T(s.name, tier);
    if (r.through) tip = T({ cadet: `The ${sName} got Volt through!`, recruit: `The ${sName} works in ${T(A.name, tier).toLowerCase()}: every checkpoint, no bumps.`, operative: `${sName}: clean run.` }, tier);
    else {
      const last = r.steps[r.stopAt], sugg = better(m, setting, last);
      if (sugg != null && KIT[sugg].key !== r.sensor) {
        change = { sensor: sugg };
        tip = T({ cadet: `Try the ${T(KIT[sugg].name, tier)}. ${becauseText(sugg, last.read.reason, tier)}`, recruit: `Try the ${T(KIT[sugg].name, tier)}: ${becauseText(sugg, last.read.reason, tier).replace(/^./, (c) => c.toLowerCase())} Change just the sensor, then run again.`, operative: `Swap to the ${T(KIT[sugg].name, tier)}. ${becauseText(sugg, last.read.reason, tier)}` }, tier);
      } else tip = T({ cadet: "Try a different sensor.", recruit: "Try a different sensor, one change at a time.", operative: "Change the sensor and test again." }, tier);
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

  const yesNo = (yes, no) => (m, tier) => [{ value: "yes", label: T(yes, tier) }, { value: "no", label: T(no, tier) }];
  const MISSION = {
    setting: (id) => (BENCHES[id] || AREAS[id] ? id : null),
    clamp: (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])),
    run: (m, ch) => (BENCHES[m.setting] ? bench(m.setting, ch) : run(m.setting, ch)),
    predict: {
      finds: { // "Will Volt's sensor find it?"
        options: yesNo({ cadet: "Yes, it finds it", recruit: "Yes, it finds it", operative: "Yes: a return" }, { cadet: "No, it misses", recruit: "No, it misses it", operative: "No: nothing comes back" }),
        answer: (m, ch) => (bench(m.setting, ch).found ? "yes" : "no"),
      },
      getsThrough: { // "Will Volt get through without a bump?"
        options: yesNo({ cadet: "Yes, no bumps", recruit: "Yes, Volt gets through", operative: "Yes: a clean run" }, { cadet: "No, it bumps", recruit: "No, it gets stuck", operative: "No: contact or a gap" }),
        answer: (m, ch) => (run(m.setting, ch).through ? "yes" : "no"),
      },
    },
    goal: {
      foundInDark: { met: (m, r) => r.found && !r.light },
      fools: { met: (m, r) => r.sensor === BENCHES[m.setting].focus && !r.found },
      through: { met: (m, r) => r.through },
    },
  };

  // problems with the benches and areas, as sentences (test/archive.test.js runs it)
  function check() {
    const p = [];
    for (const [id, B] of Object.entries({ ...BENCHES, ...AREAS })) {
      for (const t of B.targets || B.checks) if (!THINGS[t.thing]) p.push(`${id}: no thing called ${t.thing}`);
      if (AREAS[id] && !KIT.some((k, i) => run(id, { sensor: i }).through)) p.push(`${id}: no sensor gets Volt through`);
      if (AREAS[id] && KIT.every((k, i) => run(id, { sensor: i }).through)) p.push(`${id}: every sensor gets through, so the choice doesn't matter`);
      if (B.focus && !B.targets.some((t, i) => !bench(id, { sensor: KIT.findIndex((k) => k.key === B.focus), target: i }).found)) p.push(`${id}: nothing fools the ${B.focus}`);
    }
    for (const k of KIT) if (!Sensors.SENSORS[k.key]) p.push(`sensors.js has no ${k.key}`);
    return p;
  }

  return { KIT, THINGS, BENCHES, AREAS, bench, run, report, reading, readText, MISSION, check, T };
});
