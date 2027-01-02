// Rounds in a running class game (BAT-4): the clock and the messages around the round engine (rounds.js). server.js keeps the
// rooms and sockets and calls this. Three messages, so a round stays small on school Wi-Fi: round:state (the beat and the
// clock, to every device, under 1 KB), round:me (one student's own round, to that student only) and round:board (the
// fights and how the class is doing, to the board only). How many have locked in goes to the board only too.
const Rounds = require("./rounds.js");
const { arena } = require("./roundsarena.js");

const SIZES = [3, 4, 5, 6], FIX = [60, 90];
const GRACE = 700;  // a device sends what's on its screen when the clock runs out: wait this long for it (ms)
const SOON = 1200;  // everyone's in: a breath, then on

// fieldOf(room): the round's arena under New rules; ready(room): why the game can't start yet, or null
module.exports = ({ io, toHosts, broadcast, fieldOf, ready }) => {
  const players = (room) => [...room.players.values()].filter((p) => !p.out).map((p) => ({ id: p.id, setup: p.bot }));
  const online = (room) => new Set([...room.players.values()].filter((p) => p.connected && !p.out).map((p) => p.id));
  const state = (room) => (room.rounds ? Rounds.state(room.rounds, Date.now()) : null);
  const me = (room, id) => (room.rounds ? { id: room.rounds.id, ...Rounds.me(room.rounds, id) } : null);
  const boardState = (room) => ({ ...state(room), who: Rounds.who(room.rounds) });
  const board = (room) => ({ state: boardState(room), ...Rounds.board(room.rounds) });

  function send(room) { // the beat or the clock changed
    room.lastActive = Date.now();
    io.to(room.code).to("class:" + room.code).emit("round:state", state(room));
    for (const p of room.players.values()) if (p.connected && !p.out && p.socketId) io.to(p.socketId).emit("round:me", me(room, p.id));
    toHosts(room, "round:board", board(room));
  }
  function count(room) { // somebody locked in: the board only, a few times a second at most (in Why the class's reasons come with it)
    if (room.roundCount) return;
    room.roundCount = setTimeout(() => { room.roundCount = null; if (!room.rounds) return; toHosts(room, "round:state", boardState(room)); if (room.rounds.beat === "why") toHosts(room, "round:board", board(room)); }, 250);
  }
  function schedule(room, soon) {
    clearTimeout(room.roundTimer); room.roundTimer = null; room.roundSoon = !!soon;
    const ms = soon ? SOON : Rounds.due(room.rounds, Date.now());
    if (ms != null) room.roundTimer = setTimeout(() => step(room), soon ? ms : ms + GRACE);
  }
  // everyone who's connected is in, so nobody has to sit out the clock (when the teacher moves the class, the teacher decides)
  function check(room) { const rd = room.rounds; if (rd && !rd.manual && !room.roundSoon && Rounds.everyone(rd, online(room))) schedule(room, true); }
  function crunch(room, rd) { setImmediate(() => { if (room.rounds === rd && Rounds.work(rd)) crunch(room, rd); }); }

  function step(room) {
    const rd = room.rounds, beat = rd && Rounds.next(rd, players(room), Date.now());
    if (!beat) return false;
    if (beat === "fix") for (const id of rd.cur.sides.keys()) { const p = room.players.get(id); if (p) p.late = false; }
    if (beat === "call") { // the changes are in and both robots of every fight are locked, so the class may see them now
      for (const [id, row] of rd.rows) { const p = room.players.get(id); if (p) p.bot = row.setup; }
      crunch(room, rd);
    }
    schedule(room); send(room);
    return true;
  }
  function start(room, d) {
    const n = d.n === undefined ? 4 : d.n, fix = d.fix === undefined ? FIX[0] : d.fix, names = d.names === undefined ? "top5" : d.names;
    if (!SIZES.includes(n) || !FIX.includes(fix) || !["top5", "none"].includes(names) || (d.manual !== undefined && typeof d.manual !== "boolean")) return { ok: false };
    if (room.phase !== "lobby") return { ok: false, error: "Finish this game first, then start rounds from the lobby." };
    const why = ready(room); if (why) return { ok: false, error: why };
    const s = room.settings;
    room.rounds = Rounds.create(arena({ kit: s.arena === "new" ? "new" : "classic", cap: s.ruleCap, maxw: s.maxw, field: () => fieldOf(room) }), { n, names, manual: !!d.manual, secs: { fix } });
    room.phase = "rounds";
    step(room); broadcast(room);
    return { ok: true };
  }
  function clear(room) { // no rounds any more (closed, or the board started over): every page hears it
    if (room.rounds) io.to(room.code).to("class:" + room.code).emit("round:state", null);
    clearTimeout(room.roundTimer); clearTimeout(room.roundCount); room.roundTimer = room.roundCount = null; room.roundSoon = false; room.rounds = null;
  }
  function close(room) { // back to the lobby, each robot as its student left it
    clear(room); room.phase = "lobby";
    for (const [id, p] of room.players) { if (p.out) room.players.delete(id); else p.late = false; }
    broadcast(room);
  }

  // host:round { do }: the board's buttons. Next says which beat it's leaving (from: "2:fix"), so a double press, or a press
  // just as the clock runs out, doesn't skip a whole beat
  function host(room, d) {
    const what = d && d.do, rd = room.rounds, now = Date.now();
    if (what === "start") return start(room, d);
    if (!rd) return { ok: false, error: "No rounds are running." };
    if (what === "close") { close(room); return { ok: true }; }
    if (what === "next") { if (d.from !== undefined && d.from !== rd.i + ":" + rd.beat) return { ok: false, moved: true }; if (rd.paused) Rounds.resume(rd, now); return { ok: step(room) }; }
    let ok = false;
    if (what === "end") { ok = rd.beat !== "done"; if (ok) Rounds.finish(rd, now); }
    else if (what === "back") ok = Rounds.back(rd, now);
    else if (what === "pause") ok = Rounds.pause(rd, now);
    else if (what === "resume") ok = Rounds.resume(rd, now);
    else if (what === "more") ok = Rounds.more(rd, now);
    if (ok) { schedule(room); send(room); }
    return { ok };
  }
  // player:round { fix: robot | null } | { open: true } (Change my mind) | { call: 0-2 } | { why: place } | {}: a student's own answer, or just "where am I?"
  function player(room, p, d) {
    const rd = room.rounds; if (!rd) return { ok: false, error: "No rounds are running." };
    let r = { ok: true };
    if (d && "fix" in d) r = Rounds.fix(rd, p.id, d.fix);
    else if (d && d.open === true) { r = Rounds.open(rd, p.id); if (r.ok && room.roundSoon) schedule(room); } // the class was about to move on: back to the clock
    else if (d && "call" in d) r = Rounds.call(rd, p.id, d.call);
    else if (d && "why" in d) r = Rounds.why(rd, p.id, d.why);
    else return { ok: true, state: state(room), me: me(room, p.id) };
    if (r.ok) { room.lastActive = Date.now(); count(room); check(room); }
    return { ...r, me: me(room, p.id) };
  }
  function kick(room, id) { if (room.rounds) { Rounds.drop(room.rounds, id); count(room); check(room); } }

  return { state, me, board, host, player, kick, check, clear };
};
