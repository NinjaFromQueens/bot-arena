// Bot Arena's rule sets against a real server (BAT-1): a room stays Classic unless the board picks New in the lobby; a
// New-rules robot is refused in a Classic room; in a New room an old robot is read as No armor and a Standard battery,
// New robots are cleaned field by field, the weight limit uses New weights and fights are decided by Arena2.simulate with
// the room's rule cap; switching back to Classic restores converted robots and marks robots built for New rules, and the
// tournament won't start until they're sorted; NEW_ARENA=0 takes New rules away. BAT-3: the arena of the day (a fixed one or
// Surprise, picked per match and shared by its games) decides the fights, travels with the match, the watched fight (now
// sent for New fights too, with the rule limit) and the explanation, and stays on the bracket for replays.
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const Engine = require("../public/js/engine.js");
const Arena2 = require("../public/js/arena2.js");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function start(port, env = {}) {
  const proc = spawn(process.execPath, [path.join(__dirname, "../server.js")], { env: { ...process.env, PORT: String(port), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  proc.log = ""; proc.stdout.on("data", (d) => (proc.log += d)); proc.stderr.on("data", (d) => (proc.log += d));
  proc.on("exit", (n) => { if (n !== null) { console.error("the server stopped:", proc.log.slice(-1500)); process.exitCode = 1; } }); // or the test would end quietly, waiting for answers that never come
  proc.base = `http://localhost:${port}`;
  return proc;
}
async function ready(proc) { for (let i = 0; i < 100; i++) { try { if ((await fetch(proc.base + "/healthz")).ok) return; } catch {} await sleep(100); } throw new Error("server didn't start"); }
function connect(base) { // the same tiny Socket.IO client as live.test.js
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/socket.io/?EIO=4&transport=websocket");
    let n = 0; const acks = new Map();
    const io = {
      events: [],
      emit: (ev, data) => new Promise((r) => { const id = ++n; acks.set(id, r); ws.send("42" + id + JSON.stringify([ev, data])); }),
      last: (ev) => io.events.filter((e) => e[0] === ev).map((e) => e[1]).pop(),
      close: () => ws.close(),
    };
    ws.addEventListener("error", reject);
    ws.addEventListener("message", (e) => {
      const d = String(e.data);
      if (d[0] === "0") ws.send("40");
      else if (d === "2") ws.send("3");
      else if (d.startsWith("40")) resolve(io);
      else if (d.startsWith("43")) { const m = /^43(\d+)(.*)$/.exec(d), a = m && acks.get(+m[1]); if (a) { acks.delete(+m[1]); a(JSON.parse(m[2])[0]); } }
      else if (d.startsWith("42")) io.events.push(JSON.parse(d.slice(2)));
    });
  });
}
const classic = (name, i) => ({ name, body: 0, sensor: i % 4, brain: i % 3, tool: i % 5, color: i % 6 });
const fox = { name: "FOXY", body: 4, sensor: 4, brain: 4, tool: 6, armor: 2, battery: 1, color: 1, set: "new" };
const custom = { name: "RULER", body: 0, sensor: 0, brain: 3, tool: 0, armor: 0, battery: 0, color: 2, set: "new", rules: [{ c: 7, v: 1, a: 3 }, { c: 8, v: 1, a: 7 }, { c: 0, v: 0, a: 0 }, { c: 5, v: 0, a: 4 }] };
assert(Arena2.weight(fox) <= 75 && Arena2.weight(custom) <= 75, "the test's New robots fit 75 kg");

const main = start(3195), render = start(3194, { RENDER: "1", NEW_ARENA: "0" });
(async () => {
  await ready(main); await ready(render);

  // NEW_ARENA=0 takes New rules away from the lobby
  {
    const h = await connect(render.base);
    await h.emit("host:create", {});
    await sleep(100);
    assert.strictEqual(h.last("room:state").newArena, false, "the board is told not to offer New rules");
    assert(!(await h.emit("host:settings", { arena: "new" })).ok, "and a room can't switch to them");
    h.close();
  }

  const host = await connect(main.base);
  const { code } = await host.emit("host:create", {});
  await sleep(100);
  let st = host.last("room:state");
  assert.strictEqual(st.settings.arena, "classic", "rooms start on Classic rules");
  assert.strictEqual(st.settings.ruleCap, 3, "and a 3-rule brain class");
  assert.strictEqual(st.settings.field, "normal", "and the Normal arena");
  assert.strictEqual(st.newArena, true, "New rules are on offer (no NEW_ARENA=0)");

  // a Classic room
  const kids = [];
  for (const [i, name] of ["Ana", "Ben", "Cy"].entries()) {
    const k = await connect(main.base), r = await k.emit("player:join", { code, builder: name, bot: classic(["ZAPPY", "TANKO", "RUSTY"][i], i + 1) });
    assert(r.ok, "joined: " + name); Object.assign(k, { id: r.playerId, token: r.token }); kids.push(k);
  }
  const [ana, ben, cy] = kids;
  const dee = await connect(main.base);
  const refused = await dee.emit("player:join", { code, builder: "Dee", bot: fox });
  assert(!refused.ok && /built for the New arena rules/.test(refused.error), "a New-rules robot is refused in a Classic room, in plain words");
  assert(!(await ana.emit("host:settings", { arena: "new" })).ok, "students can't change the arena rules");
  assert(!(await host.emit("host:settings", { arena: "space" })).ok && !(await host.emit("host:settings", { ruleCap: 4 })).ok, "only Classic / New, and 3, 5 or Open");
  assert(!(await host.emit("host:settings", { field: "moon" })).ok && !(await host.emit("host:settings", { field: 2 })).ok, "only the four arenas or Surprise");
  assert(!(await ana.emit("host:settings", { field: "dark" })).ok, "students can't pick the arena");

  // switch to New: everyone's robot is read in New rules
  assert((await host.emit("host:settings", { arena: "new" })).ok, "the board picks New rules in the lobby");
  await sleep(100);
  st = host.last("room:state");
  const anaBot = st.players.find((p) => p.id === ana.id).bot;
  assert.strictEqual(anaBot.set, "new", "Ana's Classic robot is now a New-rules robot");
  assert(anaBot.armor === 0 && anaBot.battery === 1 && anaBot.body === classic("ZAPPY", 1).body && anaBot.brain === classic("ZAPPY", 1).brain, "with No armor, a Standard battery and the same parts and plan");
  assert(st.players.every((p) => !p.wrong && !p.over), "nobody is marked");
  const chk = await dee.emit("room:check", { code });
  assert(chk.arena === "new" && chk.ruleCap === 3 && chk.field === "normal", "room:check tells a build screen the rules, the rule limit and the arena");
  assert((await host.emit("host:settings", { field: "dark" })).ok, "the board picks Lights out");
  assert.strictEqual((await dee.emit("room:check", { code })).field, "dark", "and build screens hear it");

  // New robots, cleaned field by field
  const bad = [{ ...fox, armor: 9 }, { ...fox, battery: -1 }, { ...fox, brain: 6 }, { ...fox, color: 6 }, { ...custom, rules: Array(9).fill({ c: 0, v: 0, a: 0 }) }, { ...custom, rules: [{ c: 10, v: 0, a: 0 }] }, { ...custom, rules: [{ c: 7, v: 2, a: 0 }] }, { ...custom, rules: [{ c: 0, v: 0, a: 9 }] }];
  for (const b of bad) assert(/isn't valid/.test((await dee.emit("player:join", { code, builder: "Dee", bot: b })).error), "refused: " + JSON.stringify(b).slice(0, 80));
  const heavy = { ...fox, body: 1, armor: 1, battery: 2, tool: 1 };
  assert(Arena2.weight(heavy) > 75 && Arena2.weight(heavy) <= 100, "the heavy robot is over 75 kg in New weights");
  assert(/over 75 kg/.test((await dee.emit("player:join", { code, builder: "Dee", bot: heavy })).error), "the weight limit uses New weights");
  const r = await dee.emit("player:join", { code, builder: "Dee", bot: { ...fox, sneaky: true } });
  assert(r.ok, "a New robot joins a New room"); dee.id = r.playerId; dee.token = r.token;
  await sleep(100);
  const deeBot = host.last("room:state").players.find((p) => p.id === dee.id).bot;
  assert.deepStrictEqual(deeBot, Arena2.sanitizeBot(fox), "the server keeps only the cleaned robot");
  assert((await cy.emit("player:update", { bot: custom })).ok, "Cy builds a Custom New robot");
  assert((await ben.emit("player:update", { bot: classic("TANKO", 5) })).ok, "Ben sends a Classic robot: it's read in New rules");
  await sleep(100);
  st = host.last("room:state");
  assert.strictEqual(st.players.find((p) => p.id === ben.id).bot.set, "new", "Ben's update was converted");

  // back to Classic: converted robots come back, New-built ones are marked and hold the start
  assert((await host.emit("host:settings", { arena: "classic" })).ok, "back to Classic");
  await sleep(100);
  st = host.last("room:state");
  const P = (id) => st.players.find((p) => p.id === id);
  assert.deepStrictEqual(P(ana.id).bot, Engine.sanitizeBot(classic("ZAPPY", 1)), "Ana's Classic robot is back exactly");
  assert.deepStrictEqual(P(ben.id).bot, Engine.sanitizeBot(classic("TANKO", 5)), "so is Ben's latest");
  assert(P(dee.id).wrong && P(cy.id).wrong && !P(ana.id).wrong, "robots built for New rules are marked");
  const dee2 = await connect(main.base), back = await dee2.emit("player:join", { code, builder: "Dee", bot: fox, playerId: dee.id, token: dee.token });
  assert(back.ok && back.rejoined, "a refresh still gets Dee back into her game (a rejoin never fails over the rules)");
  await sleep(100); st = host.last("room:state");
  assert(P(dee.id).wrong && P(dee.id).bot.set === "new", "her robot stays as it was, still marked");
  const blocked = await host.emit("host:start", {});
  assert(!blocked.ok && /2 robots were built for the other arena rules/.test(blocked.error), "the tournament won't start with them");
  assert((await host.emit("host:settings", { arena: "new", ruleCap: 5, field: "surprise" })).ok, "New again, with 5 rules and a surprise arena each match");

  // a New tournament: the server decides with Arena2 and the room's cap
  assert((await host.emit("host:start", {})).ok, "start");
  assert(/before the tournament starts/.test((await host.emit("host:settings", { arena: "classic" })).error), "the rules are locked once it starts");
  assert(/before the tournament starts/.test((await host.emit("host:settings", { field: "foam" })).error), "so is the arena");
  const SURPRISE = Arena2.ARENAS.filter((x) => x.id !== "normal").map((x) => x.id), fields = [];
  const bots = new Map(host.last("room:state").players.map((p) => [p.id, p.bot]));
  for (let m = 0; m < 3; m++) {
    const nx = await host.emit("host:next", {});
    if (!nx.match) break;
    const { a, b, seeds, field } = nx.match;
    assert(SURPRISE.includes(field), "a surprise is one of the tricky arenas: " + field); fields.push(field);
    await sleep(80);
    assert.strictEqual(host.last("room:state").predict.field, field, "devices hear the match's arena with the prediction");
    const wins = [0, 0];
    for (const seed of seeds) wins[Arena2.simulate(bots.get(a.id), bots.get(b.id), seed, { cap: 5, arena: field }).winner]++;
    await host.emit("host:lock", {});
    assert.deepStrictEqual(await host.emit("host:watch", { matchId: nx.match.id, g: 0 }), { ok: true }, "the board's fight goes to students' devices");
    await sleep(80);
    const w = ana.last("room:watch");
    assert(w && w.matchId === nx.match.id && w.seed === seeds[0] && w.set === "new" && w.cap === 5 && w.field === field, "a New fight, with the seed, the rule limit and the arena the server used");
    const done = await host.emit("host:matchDone", { matchId: nx.match.id });
    assert.strictEqual(done.winnerId, wins[0] > wins[1] ? a.id : b.id, "the winner is Arena2's, replayed from the seeds");
    await sleep(80);
    const why = host.last("room:result").why, last = Arena2.explain(bots.get(a.id), bots.get(b.id), Arena2.simulate(bots.get(a.id), bots.get(b.id), seeds[seeds.length - 1], { cap: 5, arena: field }), { cap: 5, arena: field });
    assert(why && why.aId === a.id && why.bId === b.id, "a New fight's explanation goes to both fighters");
    assert.deepStrictEqual([why.a, why.b], last.sides, "the last game's reasons, tips, timelines and unused rules, worked out by Arena2");
    assert(why.a.timeline.length && why.b.timeline.length, "each robot's turn-by-turn story");
    const bm = host.last("room:state").bracket.rounds.flatMap((r) => r.matches).find((x) => x.id === nx.match.id);
    assert(bm.field === field && bm.seeds.length === seeds.length, "the bracket keeps the match's seeds and arena for a replay");
    if (done.done) break;
  }
  await sleep(100);
  st = host.last("room:state");
  assert.strictEqual(st.phase, "done", "the tournament finishes");
  assert(st.awards && st.awards.some((w) => w.key === "champion"), "with awards from the New fights' stats");
  assert(fields.length >= 3, "every match had an arena");

  // and a Classic tournament still plays Classic fights
  await host.emit("host:reset", {});
  assert((await host.emit("host:settings", { arena: "classic" })).ok, "Classic again after a reset");
  await sleep(100);
  st = host.last("room:state");
  for (const p of st.players.filter((x) => x.wrong)) await host.emit("host:kick", { playerId: p.id });
  assert((await host.emit("host:start", {})).ok, "a Classic tournament starts");
  const cb = new Map(host.last("room:state").players.map((p) => [p.id, p.bot]));
  const nx = await host.emit("host:next", {});
  assert.strictEqual(nx.match.field, null, "a Classic match has no arena of the day");
  const w = Engine.simulate(cb.get(nx.match.a.id), cb.get(nx.match.b.id), nx.match.seed).winner;
  await host.emit("host:lock", {});
  assert.strictEqual((await host.emit("host:matchDone", { matchId: nx.match.id })).winnerId, w ? nx.match.b.id : nx.match.a.id, "Classic's winner, as before");
  await sleep(80);
  assert(host.last("room:result").why, "and Classic's explanation");

  console.log("New rules room tests passed (Classic by default, NEW_ARENA=0, codes cleaned, weights, switching, arena of the day, watched fights, Arena2 winners, awards)");
})().catch((e) => { console.error(e.message || e); console.error("server log:\n" + main.log + render.log); process.exitCode = 1; }).finally(() => { main.kill(); render.kill(); });
