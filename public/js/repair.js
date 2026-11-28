/*
 * The repair bench (REP-1, docs/repair-bench-plan.md): Episode 1's first mission, at the Workshop.
 * UMD: the server, the tests and the /repair page share it.
 * - The salvage: ten parts from the scrap pile (a damaged part's `focus` is where its close look zooms: x%, y%, scale), each Sense, Think, Act, or neither (Glitch's battery powers all three
 *   but does none of them). Two are damaged, and only a close look shows it.
 * - sort(bins): which parts are in the right bin, and why each wrong one isn't.
 * - power(sockets): Volt's three sockets (Sense, Think, Act) with Glitch's battery clipped on. Volt wakes only with a
 *   working part of the right kind in every socket; otherwise the run says which socket failed and why.
 * - MISSION for missions.js: rep-sort (predict kindOf, goal allSorted) and rep-volt (predict wakes, goal awake).
 *   The model works out every answer, so no mission file stores one.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Repair = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const T = (v, tier) => (v && typeof v === "object" ? (v[tier] != null ? v[tier] : v.recruit) : v);
  const KINDS = ["sense", "think", "act", "none"]; // the bins, in order (a bin's value is its place here)
  const KIND_NAME = { sense: "Sense", think: "Think", act: "Act", none: { cadet: "None of these", recruit: "None of these", operative: "None of these" } };
  const SOCKETS = ["sense", "think", "act"];

  // the salvage, in the order the bench lays it out (ids never change: progress and the mission files use places)
  const PARTS = [
    { id: "camera", kind: "sense", works: false, pic: "part_camera", focus: [28, 58, 1.9], name: "Old camera",
      does: { cadet: "It sees.", recruit: "It sees the world around the robot.", operative: "An image sensor: it turns light into pictures the brain can read." },
      look: { cadet: "The glass is cracked! It can't see.", recruit: "Look closer: the lens is cracked right across. Light can't get through to the sensor, so it can't see.", operative: "The lens is shattered: no clean image reaches the sensor, so it reports nothing useful." } },
    { id: "ultrasonic", kind: "sense", works: true, pic: "part_ultrasonic", name: "Ultrasonic sensor",
      does: { cadet: "It hears echoes to find things.", recruit: "It sends a click of sound and times the echo to find how far away things are.", operative: "It times an ultrasonic echo to measure distance." },
      look: { cadet: "Both round speakers look fine.", recruit: "Both round transducers are clean and the wires are tight.", operative: "Transducers intact, connector seated." } },
    { id: "touch", kind: "sense", works: true, pic: "part_touch", name: "Touch whisker",
      does: { cadet: "It feels bumps.", recruit: "It feels when the robot bumps into something.", operative: "A switch that closes on contact: the simplest sensor there is." },
      look: { cadet: "The whisker springs back. It works!", recruit: "The whisker springs back and the switch clicks.", operative: "The switch clicks cleanly when the whisker bends." } },
    { id: "lidar", kind: "sense", works: true, pic: "part_lidar", name: "Lidar puck",
      does: { cadet: "It spins and sees with light.", recruit: "It spins a laser around to map what's near the robot.", operative: "A spinning laser rangefinder that maps distances all around." },
      look: { cadet: "It spins. It looks fine.", recruit: "It spins freely and the little window is clean.", operative: "Spins freely; the optical window is clean." } },
    { id: "board", kind: "think", works: false, pic: "part_board_burnt", focus: [55, 40, 1.9], name: "Green circuit board",
      does: { cadet: "It's a robot brain.", recruit: "A small computer: a robot brain that decides what to do.", operative: "A microcontroller board: it runs the program that decides what to do." },
      look: { cadet: "There's a black burn mark on the chip! It's broken.", recruit: "Look closer: the main chip has a black scorch mark. It's burnt out, so it can't run anything.", operative: "The processor is scorched: the board won't boot." } },
    { id: "controller", kind: "think", works: true, pic: "part_controller", name: "Teal controller",
      does: { cadet: "It's a robot brain.", recruit: "A small computer: a robot brain that decides what to do.", operative: "A microcontroller: it runs the program that decides what to do." },
      look: { cadet: "It looks clean. A tiny light blinks.", recruit: "Clean and shiny, and a tiny status light blinks when you touch the battery to it.", operative: "No damage; the status LED blinks under power." } },
    { id: "wheels", kind: "act", works: true, pic: "part_wheels", name: "Wheel motor",
      does: { cadet: "It makes wheels turn.", recruit: "A motor that turns wheels, so the robot can drive.", operative: "A DC gearmotor driving a pair of wheels." },
      look: { cadet: "The wheels spin. It works!", recruit: "The wheels spin smoothly when you push them.", operative: "Gearbox turns smoothly; no stripped teeth." } },
    { id: "treads", kind: "act", works: true, pic: "part_treads", name: "Treads",
      does: { cadet: "They roll the robot along.", recruit: "Tank treads with their motor, so the robot can roll over bumps.", operative: "Tracked drive with its motor." } ,
      look: { cadet: "The treads roll. They work!", recruit: "The treads roll and the motor hums when the battery touches it.", operative: "Track tension good; the motor turns under power." } },
    { id: "gripper", kind: "act", works: true, pic: "part_gripper", name: "Gripper arm",
      does: { cadet: "It grabs things.", recruit: "An arm with a claw that grabs and lifts things.", operative: "A servo-driven gripper that grabs and lifts." },
      look: { cadet: "The claw opens and shuts. It works!", recruit: "The claw opens and closes all the way.", operative: "The servo sweeps its full range." } },
    { id: "battery", kind: "none", works: true, pic: "part_battery", name: "Glitch's battery",
      does: { cadet: "It gives the robot power.", recruit: "It stores energy and powers every other part.", operative: "Stored electrical energy for every part: power, not a sense, a decision or an action." },
      look: { cadet: "It's charged. Glitch says it won't last long.", recruit: "Charged, but Glitch says it won't last long.", operative: "Charged; small capacity, so it won't last." } },
  ];
  const BATTERY = PARTS.findIndex((p) => p.id === "battery");
  const SALVAGE = PARTS.map((p, i) => i).filter((i) => i !== BATTERY); // what can go in Volt's sockets (the battery is clipped on)
  const partOfSocket = (v) => (Number.isInteger(v) && v >= 1 && v <= SALVAGE.length ? PARTS[SALVAGE[v - 1]] : null); // socket value: 0 = empty, 1.. = salvage place

  // ---- sorting the salvage ----
  // bins: { b0..b9: a bin's place in KINDS }; every part's right bin is its kind
  function sort(bins, tier = "recruit") {
    const each = PARTS.map((p, i) => {
      const bin = KINDS[bins["b" + i]] || "none", right = bin === p.kind;
      return { part: p.id, bin, right, why: right ? "" : whyNot(p, bin, tier) };
    });
    return { each, right: each.filter((e) => e.right).length, all: each.length };
  }
  function whyNot(p, bin, tier) {
    const name = T(p.name, tier), does = T(p.does, tier);
    if (p.kind === "none") return T({ cadet: `${name} gives power, but it doesn't sense, think or act. It goes in None of these.`, recruit: `${name} powers every part, but it doesn't sense, think or act by itself. Power is its own thing: None of these.`, operative: `${name} is the energy source. It enables Sense, Think and Act but performs none of them.` }, tier);
    const k = T(KIND_NAME[p.kind], tier);
    return T({ cadet: `${name}: ${does} That's ${k}.`, recruit: `${name}: ${does} That's a ${k} part.`, operative: `${name}: ${does} That makes it ${k}.` }, tier);
  }

  // ---- powering Volt ----
  // sockets: { sense, think, act }, each 0 (empty) or a salvage place (1..9); one part can't sit in two sockets
  function power(sockets, tier = "recruit") {
    const used = new Set();
    const steps = SOCKETS.map((s) => {
      let p = partOfSocket(sockets[s]);
      if (p && used.has(p.id)) p = null; // already in another socket
      if (p) used.add(p.id);
      return { socket: s, part: p ? p.id : null, ok: !!(p && p.kind === s && p.works), why: stepWhy(s, p, tier) };
    });
    const fail = steps.find((x) => !x.ok);
    return { steps, awake: !fail, stopAt: fail ? fail.socket : null };
  }
  function stepWhy(s, p, tier) {
    const S = T(KIND_NAME[s], tier);
    if (!p) return T({ cadet: `The ${S} socket is empty.`, recruit: `The ${S} socket is empty. ${{ sense: "With nothing to sense with, Volt can't notice the world.", think: "With no brain, nothing decides what to do.", act: "With nothing to move with, Volt can't do anything." }[s]}`, operative: `No part in the ${S} socket.` }, tier);
    const name = T(p.name, tier);
    if (p.kind !== s) return T({ cadet: `${name} can't ${s === "sense" ? "sense" : s === "think" ? "think" : "act"}. It's not a ${S} part.`, recruit: `${name} isn't a ${S} part. ${T(p.does, tier)}`, operative: `${name} is a ${T(KIND_NAME[p.kind], tier)} part, not ${S}.` }, tier);
    if (!p.works) return T(p.look, tier);
    return T({ cadet: { sense: `${name} works. Volt can notice things!`, think: `${name} works. Volt can decide!`, act: `${name} works. Volt can move!` }[s], recruit: { sense: `${name} works: Volt can notice the world.`, think: `${name} works: Volt can decide what to do.`, act: `${name} works: Volt can move.` }[s], operative: `${name}: working.` }, tier);
  }

  // the explain card for a power-on (cards.js): the headline, a finding per socket, and one change to try
  function report(sockets, tier = "recruit") {
    const r = power(sockets, tier);
    const items = r.steps.map((x) => ({ tone: x.ok ? "good" : "bad", title: T(KIND_NAME[x.socket], tier) + (x.ok ? " ✓" : " ✗"), text: x.why, terms: ["robot"] }));
    let tip, change = null;
    if (r.awake) tip = T({ cadet: "Volt is awake! It can sense, think and act.", recruit: "Sense, think, act: Volt has all three, so it's a robot again.", operative: "All three subsystems work: that's a robot." }, tier);
    else {
      const s = r.stopAt, step = r.steps.find((x) => x.socket === s), p = step.part && PARTS.find((q) => q.id === step.part);
      const good = SALVAGE.findIndex((i) => PARTS[i].kind === s && PARTS[i].works && !SOCKETS.some((o) => o !== s && partOfSocket(sockets[o]) === PARTS[i])) + 1;
      change = good ? { [s]: good } : null;
      const S = T(KIND_NAME[s], tier);
      tip = p && p.kind === s && !p.works
        ? T({ cadet: `That part is broken. Try another ${S} part.`, recruit: `That part looks right but it's damaged. Look closer at the parts before you fit them, then swap in a working ${S} part.`, operative: `Inspect before you install: swap the damaged part for a working ${S} part.` }, tier)
        : T({ cadet: `Put a ${S} part in the ${S} socket.`, recruit: `Put a working ${S} part in the ${S} socket. Change one thing, then power on again.`, operative: `Fit a working ${S} part and test again, one change at a time.` }, tier);
    }
    return { headline: { tone: r.awake ? "good" : "bad", text: r.awake ? T({ cadet: "Volt woke up!", recruit: "Volt is awake!", operative: "Volt is online." }, tier) : T({ cadet: "Volt didn't wake up.", recruit: "Not yet: Volt didn't wake up.", operative: "Volt failed to start." }, tier) }, items, tip: { text: tip, change }, awake: r.awake, stopAt: r.stopAt };
  }

  const MISSION = {
    setting: (id) => (id === "salvage" || id === "volt" ? id : null),
    clamp: (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])),
    run: (m, ch) => (m.setting === "salvage" ? sort(ch) : power(ch)),
    predict: {
      kindOf: { // "what kind of part is Glitch's battery?" (a fixed part, whatever the sort)
        options: (m, tier) => KINDS.map((k, i) => ({ value: i, label: T(KIND_NAME[k], tier) })),
        answer: (m, w) => KINDS.indexOf(PARTS[w.part != null ? w.part : BATTERY].kind),
      },
      wakes: {
        options: (m, tier) => [{ value: "yes", label: T({ cadet: "Yes, it wakes up", recruit: "Yes, Volt wakes up", operative: "Yes, it starts" }, tier) }, { value: "no", label: T({ cadet: "No, not yet", recruit: "No, not yet", operative: "No, it fails" }, tier) }],
        answer: (m, ch) => (power(ch).awake ? "yes" : "no"),
      },
    },
    goal: {
      allSorted: { met: (m, r) => r.right === r.all },
      awake: { met: (m, r) => r.awake },
    },
    // a change is a part moved (sorting) or swapped (sockets): one per key that differs
    changes: (a, b) => { const keys = Object.keys(b).filter((k) => a[k] !== b[k]); return { n: keys.length, keys }; },
  };

  // problems with the parts list, as sentences (test/repair.test.js runs it)
  function check() {
    const p = [];
    const ids = new Set();
    for (const x of PARTS) {
      if (ids.has(x.id)) p.push(`${x.id}: the id is used twice`); ids.add(x.id);
      if (!KINDS.includes(x.kind)) p.push(`${x.id}: kind must be one of ${KINDS.join(", ")}`);
      for (const f of ["name", "does", "look"]) for (const t of ["cadet", "recruit", "operative"]) if (!String(T(x[f], t) || "").trim()) p.push(`${x.id}: ${f} is empty for ${t}`);
    }
    for (const s of SOCKETS) if (!PARTS.some((x) => x.kind === s && x.works)) p.push(`no working ${s} part, so Volt can never wake`);
    if (BATTERY < 0) p.push("Glitch's battery is missing");
    return p;
  }

  return { PARTS, KINDS, KIND_NAME, SOCKETS, SALVAGE, BATTERY, partOfSocket, sort, power, report, whyNot, MISSION, check, T };
});
