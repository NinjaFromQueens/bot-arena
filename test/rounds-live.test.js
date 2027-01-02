// Rounds (BAT-4) against a real server with a class of 30: only the board runs them, everyone gets their own rival and their
// own round and nobody else's, a change stays hidden until every robot is locked, a second change is refused, two students
// come late, one refreshes, one closes the laptop, one is removed, the board closes and comes back, the teacher pauses, and it
// stays small on the Wi-Fi. Then a round under New rules, and today's tournament still works after it.
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const RB = require("../public/js/roundbot.js"), Engine = require("../public/js/engine.js"), Arena2 = require("../public/js/arena2.js");

const PORT = 3193, BASE = `http://localhost:${PORT}`;
const server = spawn(process.execPath, [path.join(__dirname, "../server.js")], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
server.on("exit", (n) => { if (n !== null) { console.error("the server stopped:", log.slice(-1500)); process.exitCode = 1; } }); // or the test would end quietly, waiting for answers that never come
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 4000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(20)) { const x = fn(); if (x) return x; } throw new Error("waited too long: " + what); };

function connect() { // a tiny Socket.IO client (Engine.IO v4 over WebSocket) that counts the bytes it's sent
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE.replace("http", "ws") + "/socket.io/?EIO=4&transport=websocket");
    let n = 0; const acks = new Map();
    const io = {
      events: [], bytes: 0,
      emit: (ev, data) => new Promise((r) => { const id = ++n; acks.set(id, r); ws.send("42" + id + JSON.stringify([ev, data])); }),
      got: (ev) => io.events.filter((e) => e[0] === ev).map((e) => e[1]),
      last: (ev) => io.got(ev).pop(),
      close: () => ws.close(),
    };
    ws.addEventListener("error", reject);
    ws.addEventListener("message", (e) => {
      const d = String(e.data); io.bytes += d.length;
      if (d[0] === "0") ws.send("40");
      else if (d === "2") ws.send("3");
      else if (d.startsWith("40")) resolve(io);
      else if (d.startsWith("43")) { const m = /^43(\d+)(.*)$/.exec(d), a = m && acks.get(+m[1]); if (a) { acks.delete(+m[1]); a(JSON.parse(m[2])[0]); } }
      else if (d.startsWith("42")) io.events.push(JSON.parse(d.slice(2)));
    });
  });
}
const LEGAL = []; for (let body = 0; body < 3; body++) for (let tool = 0; tool < 5; tool++) for (let sensor = 0; sensor < 4; sensor++) { const b = { body, sensor, brain: (body + tool) % 3, tool }; if (Engine.statsOf(b).wt <= 75) LEGAL.push(b); }
const bot = (i) => ({ name: "BOT" + i, ...LEGAL[(i * 7) % LEGAL.length], color: i % 6 });
const lighter = (b) => { for (let k = 0; k < 20; k++) { const c = { ...b, sensor: (b.sensor + 1 + k) % Engine.PARTS.sensor.length }; if (c.sensor !== b.sensor && Engine.statsOf(c).wt <= 75) return c; } return null; };
async function join(code, name, b) { const k = await connect(), r = await k.emit("player:join", { code, builder: name, bot: b }); assert(r.ok, name + ": " + r.error); return Object.assign(k, { id: r.playerId, token: r.token, name, bot: b }); }
const beat = (io, b, i) => until(`${b} ${i}`, () => { const s = io.last("round:state"); return s && s.beat === b && s.i === i && s; });

(async () => {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + "/healthz")).ok) break; } catch {} await sleep(100); }
  let host = await connect();
  const { code, hostKey } = await host.emit("host:create", {});
  assert(/at least 2/.test((await host.emit("host:round", { do: "start" })).error), "not with an empty class");
  const kids = await Promise.all(Array.from({ length: 28 }, (_, i) => join(code, "Kid " + i, bot(i))));
  const ana = kids[0];

  // only the board starts and moves it, with real settings
  for (const d of [{ do: "start" }, { do: "next" }, { do: "end" }]) assert(!(await ana.emit("host:round", d)).ok, "a student can't run the rounds");
  for (const bad of [{ n: 99 }, { n: "4" }, { fix: 5 }, { names: "all" }, { manual: 1 }]) assert(!(await host.emit("host:round", { do: "start", ...bad })).ok, "refused: " + JSON.stringify(bad));
  for (const d of [null, {}, { do: "next" }, { do: "constructor" }]) assert(!(await host.emit("host:round", d)).ok, "nothing running yet");
  assert(!(await ana.emit("player:round", { call: 1 })).ok && ana.last("room:state").rounds === null);
  for (const k of kids) k.bytes = 0;
  assert((await host.emit("host:round", { do: "start", n: 3 })).ok, "the board starts the rounds");
  let st = await beat(ana, "fix", 0);
  assert(st.of === 28 && st.n === 3 && st.endAt - st.startAt === 60000);
  assert(/End them first/.test((await host.emit("host:start", {})).error), "no tournament in the middle of rounds");
  assert(!(await host.emit("host:settings", { maxw: 100 })).ok && !(await host.emit("host:settings", { arena: "new" })).ok, "the rules can't change under a running game");
  assert(/says Fix/.test((await ana.emit("player:update", { bot: bot(3) })).error), "the old way of changing a robot is closed");

  // round 1: everyone sees their own rival, sets up freely, and the beat ends by itself once they're all in
  await until("everyone's own round", () => kids.every((k) => k.last("round:me")));
  for (const k of kids) { const m = k.last("round:me"); assert(m.first && m.rival.id !== k.id && m.setup.name === k.bot.name && !m.locked); const r = kids.find((x) => x.id === m.rival.id); assert.equal(r.last("round:me").rival.id, k.id, "rivals see each other"); }
  let r = await ana.emit("player:round", { fix: { ...ana.bot, body: 2, tool: 1, sensor: 1 } }); assert(r.ok, "round 1 sets up freely: " + r.error);
  assert(/over 75 kg|isn't valid/.test((await ana.emit("player:round", { fix: { ...ana.bot, body: 77 } })).error));
  const anaBot = r.me.locked.setup, foe = kids.find((k) => k.id === r.me.rival.id);
  assert.notDeepEqual((await foe.emit("player:round", {})).me.rival.setup, anaBot, "the rival doesn't see it yet");
  assert(!JSON.stringify(host.last("room:state").players.find((p) => p.id === ana.id).bot).includes('"body":2'), "nor does the class");
  await until("the board's count", () => (host.last("round:state") || {}).in === 1);
  assert(ana.last("round:state").in === 0 && !kids.some((k) => JSON.stringify(k.got("round:state")).includes('"who"')), "the count, and who is in, go to the board only");
  assert.deepEqual(host.last("round:state").who, [ana.id]); { const p = host.last("round:board").pairs.find((x) => x.a === ana.id || x.b === ana.id); assert.notDeepEqual(p.a === ana.id ? p.aBot : p.bBot, anaBot, "the board doesn't give a change away"); }
  // two come late: in the room, in from the next round
  const late = [await join(code, "Late 1", bot(5)), await join(code, "Late 2", bot(6))];
  assert((await late[0].emit("player:round", {})).me.in === false); assert(/next round/.test((await late[0].emit("player:round", { fix: null })).error));
  // one closes the laptop: nobody waits for it
  const gone = kids[9]; gone.close(); await sleep(150);
  // "Change my mind": everyone else is in, but the class waits for the one who's still changing something, and a refresh shows it unlocked
  assert((await ana.emit("player:round", { open: true })).ok && !(await late[0].emit("player:round", { open: true })).ok);
  await Promise.all(kids.filter((k) => k !== gone && k !== ana).map(async (k) => assert((await k.emit("player:round", { fix: null })).ok)));
  await sleep(1600); assert.equal(ana.last("round:state").beat, "fix", "nobody is hurried while they change their mind"); assert.equal(host.last("round:state").in, 26);
  const mind = (await ana.emit("player:round", {})).me; assert(mind.locked.open && mind.locked.setup.body === 2, "what they had locked in is kept");
  assert(!("open" in (await ana.emit("player:round", { fix: anaBot })).me.locked));
  const t0 = Date.now(); await beat(ana, "call", 0); assert(Date.now() - t0 < 3000, "everyone who's here is in, so it moves on without the clock");
  assert.deepEqual((await foe.emit("player:round", {})).me.rival.setup, anaBot, "now the rival sees the real robot");

  // a refresh in the middle comes back to the same beat with the call kept
  assert((await ana.emit("player:round", { call: 1 })).ok);
  assert(!(await ana.emit("player:round", { fix: null })).ok, "too late to change");
  ana.close(); const ana2 = await connect(); const back = await ana2.emit("player:join", { code, builder: ana.name, bot: ana.bot, playerId: ana.id, token: ana.token });
  assert(back.ok && back.rejoined); const mine = await until("her round", () => ana2.last("round:me")); assert(mine.beat === "call" && mine.call === 1 && mine.setup.body === 2 && !("seed" in mine));
  Object.assign(ana2, { id: ana.id, token: ana.token, name: ana.name, bot: anaBot }); kids[0] = ana2;
  // from another page with the game pass, and not without it
  const tab = await connect(); assert((await tab.emit("player:round", { who: { code, playerId: ana.id, token: ana.token } })).me.call === 1); assert(!(await tab.emit("player:round", { who: { code, playerId: ana.id, token: "x" }, call: 2 })).ok && !(await tab.emit("player:round", { call: 2 })).ok);

  // a fire drill: the clock stops, and so do the answers; then the board's tab closes and comes back
  assert((await host.emit("host:round", { do: "pause" })).ok); st = await until("paused", () => { const s = ana2.last("round:state"); return s && s.paused && s; }); assert(st.left > 0 && st.endAt === 0);
  assert(/Paused/.test((await foe.emit("player:round", { call: 0 })).error));
  host.close(); await sleep(100); host = await connect(); assert((await host.emit("host:resume", { code, hostKey })).ok);
  const bd = await until("the board's round", () => host.last("round:board")); assert(bd.state.paused && bd.state.beat === "call" && bd.pairs.length === 14 && !JSON.stringify(bd).includes('"seed"'));
  assert((await host.emit("host:round", { do: "resume" })).ok); assert((await host.emit("host:round", { do: "more" })).ok);
  await Promise.all(kids.slice(1, 20).filter((k) => k !== gone).map((k, i) => k.emit("player:round", { call: i % 3 })));
  const twice = await Promise.all([1, 2].map(() => host.emit("host:round", { do: "next", from: "0:call" }))); assert(twice[0].ok && !twice[1].ok && twice[1].moved, "a double press moves one beat"); await beat(ana2, "run", 0);
  // the fight on the device is the fight the server scored
  const runs = await Promise.all(kids.filter((k) => k !== gone).map(async (k) => [k, (await k.emit("player:round", {})).me]));
  assert(runs.every(([, m]) => Number.isInteger(m.seed) && !m.result)); assert((await host.emit("host:round", { do: "next" })).ok); await beat(ana2, "why", 0);
  let wins = 0;
  for (const [k, m] of runs) {
    const now = (await k.emit("player:round", {})).me, sim = RB.fight(m.side ? m.rival.setup : m.setup, m.side ? m.setup : m.rival.setup, m.seed);
    assert.equal(now.result.won, sim.winner === m.side); wins += now.result.won;
    const e = RB.edge(sim), a = (await k.emit("player:round", { why: 0 })).me; assert.equal(a.why.yes, !e.right.length || e.right.includes(0)); assert(a.pts >= now.pts && a.pts <= 10);
  }
  const b1 = await until("the board's results", () => { const x = host.last("round:board"); return x.state.beat === "why" && x; }); assert(b1.pairs.every((p) => p.aBot.name && p.bBot.name) && b1.calls.of >= 18 && b1.top.length <= 5 && b1.pairs.every((p) => p.won === 0 || p.won === 1));
  assert(kids.every((k) => !k.got("round:board").length), "students never get the board's data");

  // round 2: the late two are in, one student is removed, and one change means one
  assert((await host.emit("host:round", { do: "next" })).ok); st = await beat(ana2, "fix", 1); assert.equal(st.of, 30);
  await until("the late one's round", () => (late[0].last("round:me") || {}).in); assert(late[0].last("round:me").first);
  assert((await host.emit("host:kick", { playerId: kids[4].id })).ok); assert(!(await kids[4].emit("player:round", { fix: null })).ok, "removed means out");
  const two = await ana2.emit("player:round", { fix: { ...anaBot, body: 0, tool: 0 } }); assert(!two.ok && /one change/.test(two.error), "a second change is refused");
  const nb = lighter(anaBot); assert((await ana2.emit("player:round", { fix: nb })).n === 1);
  assert((await host.emit("host:round", { do: "next" })).ok); await beat(ana2, "call", 1);
  await sleep(400); // the server measures between messages: the class still gets quick answers
  const t1 = Date.now(); await ana2.emit("player:round", { call: 0 }); assert(Date.now() - t1 < 250, "quick answers while it measures");
  await host.emit("host:round", { do: "next" }); await host.emit("host:round", { do: "next" }); await beat(ana2, "why", 1);
  const res = (await ana2.emit("player:round", {})).me.result; assert(res.changed && res.before >= 0 && res.after <= 100 && res.got.fix === (res.after - res.before >= 5 ? 2 : 0));
  // again, without scoring twice
  const p1 = ana2.last("round:me").pts; assert((await host.emit("host:round", { do: "back" })).ok); await until("again", () => ana2.last("round:state").again); await host.emit("host:round", { do: "next" }); await until("why again", () => ana2.last("round:state").beat === "why"); assert.equal((await ana2.emit("player:round", {})).me.pts, p1);
  // the bell rings in round 3
  await host.emit("host:round", { do: "next" }); await beat(ana2, "fix", 2); assert((await host.emit("host:round", { do: "end" })).ok); await until("done", () => ana2.last("round:state").beat === "done");
  const end = await until("the awards", () => { const x = host.last("round:board"); return x.awards && x; }); assert(end.awards.length && end.rounds.length === 2); const me = ana2.last("round:me"); assert(me.log.length === 2);
  for (const k of kids.filter((x) => x !== gone)) { const m = k.last("round:me"); if (!m || m.beat !== "done") continue; assert(m.place <= 5 && (!end.top.some((t) => t.id === k.id) || m.place >= 1), "a place only for the top five the board shows"); assert(m.awards.every((a) => a.title && a.detail && !a.playerId)); }
  const quiet = kids[15], perRound = quiet.bytes / 3; assert(perRound < 25000, `a round costs a device ${Math.round(perRound / 1000)} KB, joins and refreshes included`);
  const own = quiet.events.filter((e) => e[0].startsWith("round:")).reduce((n, e) => n + JSON.stringify(e).length, 0); assert(own / 3 < 6000, `rounds' own messages: ${Math.round(own / 3)} bytes a round`);

  // back to the lobby with the robots as they ended up; the tournament works as always
  assert((await host.emit("host:round", { do: "close" })).ok); const lob = await until("the lobby", () => { const s = ana2.last("room:state"); return s.phase === "lobby" && !s.rounds && s; });
  assert(lob.players.find((p) => p.id === ana.id).bot.sensor === nb.sensor && !lob.players.some((p) => p.id === kids[4].id || p.late)); assert.equal(ana2.last("round:state"), null);
  assert((await host.emit("host:start", {})).ok && (await host.emit("host:next", {})).match); assert(/lobby/.test((await host.emit("host:round", { do: "start" })).error), "rounds don't start over a tournament");
  await host.emit("host:reset", {});

  // New rules, moved by hand: no clock runs, the arena is on screen before the change, and reset ends it cleanly
  assert((await host.emit("host:settings", { arena: "new", field: "surprise" })).ok); assert((await host.emit("host:round", { do: "start", manual: true, names: "none" })).ok);
  st = await until("New rules", () => { const s = ana2.last("round:state"); return s && s.beat === "fix" && s.i === 0 && s; }); assert(st.endAt === 0 && st.field !== "normal" && Arena2.ARENAS.some((x) => x.id === st.field), "the surprise arena is named before the change");
  await Promise.all(kids.filter((k) => k !== gone && k !== kids[4]).concat(late).map((k) => k.emit("player:round", { fix: null }))); await sleep(1500); assert.equal(ana2.last("round:state").beat, "fix", "the teacher moves it, even when everyone's in");
  for (const b of ["call", "run", "why"]) { await host.emit("host:round", { do: "next" }); await until(b, () => ana2.last("round:state").beat === b); }
  const nm = (await ana2.emit("player:round", {})).me; const sim = RB.fight(nm.side ? nm.rival.setup : nm.setup, nm.side ? nm.setup : nm.rival.setup, nm.seed, { cap: 3, field: st.field }); assert.equal(nm.result.won, sim.winner === nm.side); assert(nm.why.options.length === 4 && !host.last("round:board").top);
  await host.emit("host:reset", {}); await until("reset", () => { const s = ana2.last("room:state"); return s.phase === "lobby" && !s.rounds; }); await sleep(200);
  assert((await fetch(BASE + "/healthz")).ok && !/Error/.test(log), "the server is fine: " + log.slice(-400));
  console.log(`rounds live: 30 students, two late, a refresh, a closed laptop, a pause, a closed board, New rules OK (${(perRound / 1000).toFixed(1)} KB a round per device, ${(own / 3000).toFixed(1)} KB of it Rounds)`);
  server.kill(); process.exit(0);
})().catch((e) => { console.error(e, log.slice(-800)); server.kill(); process.exit(1); });
