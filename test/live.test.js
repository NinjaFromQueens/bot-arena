// Class chat and the fight on students' devices, against a real server: quick messages only, the rate limit and slow
// mode, chat off, muting, cheering only during a match, announcements, the chat catching a rejoining device up, the
// fight reaching devices only after predictions close (same seed as the server's), speed and Skip following the board,
// "Fights on devices" off, students kept out of teacher controls, and Race Day positions reaching game pages.
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const Engine = require("../public/js/engine.js");

const PORT = 3197, BASE = `http://localhost:${PORT}`;
const server = spawn(process.execPath, [path.join(__dirname, "../server.js")], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
server.on("exit", (n) => { if (n !== null) { console.error("the server stopped:", log.slice(-1500)); process.exitCode = 1; } }); // or the test would end quietly, waiting for answers that never come
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect() { // a tiny Socket.IO client (Engine.IO v4 over WebSocket): emit with an answer, and every event it gets
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE.replace("http", "ws") + "/socket.io/?EIO=4&transport=websocket");
    let n = 0; const acks = new Map();
    const io = {
      events: [],
      emit: (ev, data) => new Promise((r) => { const id = ++n; acks.set(id, r); ws.send("42" + id + JSON.stringify([ev, data])); }),
      send: (ev, data) => ws.send("42" + JSON.stringify([ev, data])),
      got: (ev) => io.events.filter((e) => e[0] === ev).map((e) => e[1]),
      last: (ev) => io.got(ev).pop(),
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
const bot = (name, color) => ({ name, body: 0, sensor: color % 4, brain: 0, tool: color % 5, color: color % 6 });

(async () => {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + "/healthz")).ok) break; } catch {} await sleep(100); }
  const host = await connect();
  const { code } = await host.emit("host:create", {});
  const kids = [];
  for (const [i, name] of ["Ana", "Ben", "Cy", "Dee"].entries()) {
    const k = await connect(), r = await k.emit("player:join", { code, builder: name, bot: bot(["ZAPPY", "TANKO", "RUSTY", "VOLTA"][i], i + 1) });
    assert(r.ok, "joined: " + name); Object.assign(k, { id: r.playerId, token: r.token, name }); kids.push(k);
  }
  const [ana, ben, cy, dee] = kids;
  await sleep(200);
  let st = host.last("room:state");
  assert.strictEqual(st.players.find((p) => p.id === ana.id).bot.look, undefined, "no look sent, none made up on the server");
  assert((await ana.emit("player:update", { bot: { ...bot("ZAPPY", 1), look: "21300420000000" } })).ok, "Ana styles her robot (LOOK-1)");
  await sleep(100);
  st = host.last("room:state");
  assert.strictEqual(st.players.find((p) => p.id === ana.id).bot.look, "21300420000000", "the board gets Ana's look");
  assert.deepStrictEqual(st.live, { chat: true, slow: false, fights: true, muted: [] }, "chat on, slow off, fights on devices on, nobody muted");

  // quick chat
  assert((await ana.emit("player:chat", { q: 0 })).ok, "Ana sends a quick message");
  await sleep(100);
  const m0 = ben.last("room:chat");
  assert(m0 && m0.name === "Ana" && m0.text === Engine.QUICK[0] && m0.pid === ana.id && host.last("room:chat").id === m0.id, "everyone (and the board) gets it, with her name");
  assert(/Wait a moment/.test((await ana.emit("player:chat", { q: 1 })).error), "one message every 3 seconds");
  assert(!(await ben.emit("player:chat", { q: 99 })).ok && !(await ben.emit("player:chat", { q: "hello" })).ok && !(await ben.emit("player:chat", { text: "anything I want" })).ok, "only the quick messages: nothing typed");
  assert(/no match/.test((await ben.emit("player:chat", { q: Engine.QUICK.indexOf("Go {a}!") })).error), "cheering for a robot needs a match on");
  assert(!(await ana.emit("host:live", { chat: false })).ok, "students can't change chat settings");

  // teacher controls
  await host.emit("host:live", { chat: false });
  assert(/off/.test((await ben.emit("player:chat", { q: 2 })).error), "chat off");
  await host.emit("host:live", { chat: true, slow: true });
  assert((await ben.emit("player:chat", { q: 2 })).ok, "chat back on");
  await sleep(100);
  assert(/Slow mode/.test((await ben.emit("player:chat", { q: 3 })).error), "slow mode: one message every 10 seconds");
  await host.emit("host:live", { slow: false });
  await host.emit("host:mute", { playerId: cy.id, on: true });
  await sleep(100);
  assert(host.last("room:state").live.muted.includes(cy.id), "Cy muted (devices see it)");
  assert(/turned off chat for you/.test((await cy.emit("player:chat", { q: 4 })).error), "a muted student can't send");
  await host.emit("host:mute", { playerId: cy.id, on: false });
  assert((await cy.emit("player:chat", { q: 4 })).ok, "unmuted");
  assert(!(await host.emit("host:announce", { text: "   " })).ok, "an announcement needs words");
  assert((await host.emit("host:announce", { text: "  Two   minutes\nleft!  " })).ok, "announce");
  await sleep(100);
  assert.strictEqual(dee.last("room:state").announce.text, "Two minutes left!", "every device gets the announcement, tidied");

  // a device that comes back gets the chat so far
  const ana2 = await connect();
  assert((await ana2.emit("player:join", { code, builder: "Ana", bot: bot("ZAPPY", 1), playerId: ana.id, token: ana.token })).rejoined, "Ana rejoins");
  await sleep(100);
  assert.deepStrictEqual(ana2.last("room:chatlog").map((m) => m.text), [Engine.QUICK[0], Engine.QUICK[2], Engine.QUICK[4]], "and sees the messages so far");

  // the fight on devices
  assert((await host.emit("host:start", {})).ok, "start the tournament");
  const nx = await host.emit("host:next", {}), match = nx.match;
  assert(nx.ok && match.seeds.length >= 1, "first match");
  assert(!(await host.emit("host:watch", { matchId: match.id, g: 0 })).ok, "not before predictions close");
  const fan = kids.find((k) => k.id !== match.a.id && k.id !== match.b.id);
  await sleep(3100); // past the 3-second limit, whoever the fan is
  r = await fan.emit("player:chat", { q: Engine.QUICK.indexOf("Go {a}!") });
  await sleep(100);
  assert(r.ok && host.last("room:chat").text === `Go ${match.a.bot.name}!` && host.last("room:chat").side === "a", "cheering names the robot: " + host.last("room:chat").text);
  await host.emit("host:lock", {});
  assert((await host.emit("host:watch", { matchId: match.id, g: 0, speed: 2 })).ok, "the board starts the fight");
  await sleep(150);
  for (const k of [ana2, ben, cy, dee]) {
    const w = k.last("room:watch");
    assert(w && w.matchId === match.id && w.seed === match.seeds[0] && w.a.name === match.a.bot.name && w.b.name === match.b.bot.name && w.speed === 2, "every device gets the same fight (seed and robots) at the board's speed");
  }
  assert.strictEqual(Engine.simulate(ben.last("room:watch").a, ben.last("room:watch").b, ben.last("room:watch").seed).winner === 0 ? match.a.id : match.b.id, (await (async () => { const sim = Engine.simulate(match.a.bot, match.b.bot, match.seeds[0]); return sim.winner === 0 ? match.a.id : match.b.id; })()), "a device replaying it gets the board's winner");
  host.send("host:watchCtl", { speed: 3 }); host.send("host:watchCtl", { skip: true }); host.send("host:watchCtl", { speed: 9 });
  ben.send("host:watchCtl", { skip: true }); // students can't
  await sleep(150);
  assert.deepStrictEqual(dee.got("room:watchCtl"), [{ speed: 3 }, { skip: true }], "speed and Skip follow the board (bad values and students ignored)");
  await host.emit("host:matchDone", { matchId: match.id });
  host.send("host:watchCtl", { speed: 1 }); await sleep(100);
  assert.strictEqual(dee.got("room:watchCtl").length, 2, "match over: speed changes aren't sent any more");
  await host.emit("host:live", { fights: false });
  const nx2 = await host.emit("host:next", {}); await host.emit("host:lock", {});
  const before = dee.got("room:watch").length, off = await host.emit("host:watch", { matchId: nx2.match.id, g: 0 });
  await sleep(100);
  assert(off.ok && off.off && dee.got("room:watch").length === before, "Fights on devices off: nothing is sent");
  await host.emit("host:matchDone", { matchId: nx2.match.id });

  // late students (CLASS-1): in after Start, with a ready-made robot whose name nobody else has, and out of the bracket
  const late = [];
  for (const name of ["Eve", "Fay"]) { const k = await connect(), j = await k.emit("player:join", { code, builder: name, bot: bot("BOLT", 0), ready: true }); assert(j.ok, name + " joins after Start: " + j.error); late.push(Object.assign(k, { id: j.playerId, token: j.token, bot: j.bot })); }
  assert(late.every((k) => Engine.READY_NAMES.includes(k.bot.name)) && late[0].bot.name !== late[1].bot.name, "ready-made robots get different names: " + late.map((k) => k.bot.name));
  await sleep(100); st = host.last("room:state");
  assert(st.players.filter((p) => p.late).length === 2 && !st.bracket.rounds.flatMap((x) => x.matches).some((m) => late.some((k) => k.id === m.a || k.id === m.b)), "late robots aren't in this bracket");
  assert(!(await ana2.emit("player:update", { bot: bot("ZAPPY", 2) })).ok && (await late[0].emit("player:update", { bot: bot("EVEBOT", 2) })).ok, "a robot in the bracket is locked in; a late one can still change");
  const nx3 = await host.emit("host:next", {});
  await sleep(100); const states = late[1].got("room:state").length;
  assert(nx3.ok && (await late[0].emit("player:predict", { matchId: nx3.match.id, side: "a" })).ok && (await late[1].emit("player:predict", { matchId: nx3.match.id, side: "b" })).ok, "late students vote");
  await late[0].emit("player:predict", { matchId: nx3.match.id, side: "b" }); await late[0].emit("player:predict", { matchId: nx3.match.id, side: "a" }); await sleep(100);
  assert.deepStrictEqual(host.got("room:votes").filter((v) => v.matchId === nx3.match.id).map((v) => v.n), [1, 2], "the board hears how many have picked (a changed pick isn't one more)");
  assert(late[1].got("room:state").length === states && !late[1].got("room:votes").length, "a vote sends nothing to the other students' devices");
  assert(!("a" in host.last("room:state").predict) && !("b" in late[1].last("room:state").predict), "the split stays hidden while predictions are open");
  await host.emit("host:lock", {}); await sleep(100);
  assert.deepStrictEqual([host.last("room:state").predict.n, host.last("room:state").predict.a, host.last("room:state").predict.b], [2, 1, 1], "and shows once they close");
  const end = await host.emit("host:matchDone", { matchId: nx3.match.id }); await sleep(100); st = host.last("room:state");
  assert(end.done && late.filter((k) => st.players.find((p) => p.id === k.id).pts === 1).length === 1, "the final ends with late students there, and the right pick scores");
  await host.emit("host:reset", {}); await host.emit("host:start", {}); await sleep(100); st = host.last("room:state");
  assert(!st.players.some((p) => p.late) && late.every((k) => st.bracket.rounds.flatMap((x) => x.matches).some((m) => k.id === m.a || k.id === m.b)), "and they fight in the next tournament");

  // a board closed by mistake (CLASS-1): the computer that has the game's key can ask about it and go back to it
  const other = await connect(), hostKey = (await other.emit("host:create", {})).hostKey;
  assert(hostKey && !(await other.emit("host:peek", { code, hostKey })).ok && !(await other.emit("host:peek", { code })).ok && !(await other.emit("host:peek", null)).ok, "someone else's key says nothing about the game");
  const lost = await connect(), g = await lost.emit("host:create", {}), kid = await connect();
  assert((await kid.emit("player:join", { code: g.code, builder: "Gia", bot: bot("GIABOT", 1) })).ok, "Gia joins");
  assert.deepStrictEqual(await other.emit("host:peek", g), { ok: true, code: g.code, players: 1, open: true }, "the game is running, on a board");
  lost.close(); await sleep(150);
  assert.deepStrictEqual(await other.emit("host:peek", g), { ok: true, code: g.code, players: 1, open: false }, "the tab closed: the game and its student are still there");
  const again = await connect(); assert((await again.emit("host:resume", g)).ok, "go back to it"); await sleep(100);
  assert(again.last("room:state").players[0].builder === "Gia", "with the class in it");
  [other, again, kid, ...late].forEach((k) => k.close());

  // Race Day: positions reach students' game pages
  await host.emit("host:gp", { tracks: [0] });
  await host.emit("host:gpGo", {});
  await sleep(700);
  assert(dee.got("gp:live").length >= 2, "Race Day positions reach the game page (" + dee.got("gp:live").length + " updates)");
  await host.emit("host:gpClose", {});
  [host, ana2, ...kids].forEach((k) => k.close());
  console.log("Live tests passed");
})().catch((e) => { console.error(e.message || e); console.error("server log:\n" + log); process.exitCode = 1; }).finally(() => server.kill());
let r;
