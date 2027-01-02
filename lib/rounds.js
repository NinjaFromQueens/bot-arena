// The round every class game shares (F-57, BAT-4): Fix one thing -> Call it -> Run -> Why, then again. This file keeps the
// beats, the clock, who has locked in, the points and the history, and knows nothing about robots, cars or batteries: each
// game brings an adapter (Bot Arena's is roundsarena.js). Pure state, no timers and no sockets: the server passes the time
// in, so a test can play a whole class period in a moment.
//
// The adapter: { challenge(rd) -> { field, pairs: [{ a, b }] } (player ids, "house" for the ready-made one; field: anything
//   the round needs), house(rd) -> a setup, settle(prev, raw, rd, free) -> { bot, n } or { error }, run(rd, pair) -> { seed, a, b }
//   (each side { call: its right call, won, why: { options, right: [] } }), calls: how many choices the call has,
//   measure(rd, id, before, after) -> a job { step(), n, least, done, before, after } (how much a change helped, in small
//   steps: before and after are wins in 100 so far) }
const crypto = require("crypto");

const BEATS = ["fix", "call", "run", "why"];
const SECS = { fix: 60, call: 15, run: 55, why: 0 }; // why waits for the teacher: it's the talking time
const POINTS = { call: 3, why: 3, fix: 2, win: 2 }; // 10 a round, and only 2 of them for winning. Nothing is ever taken away
const HELPED = 5; // wins in 100 a change has to add before it counts as helping: at 3, one "it helped" in 14 was only luck; at 5, one in 40
const HOUSE = "house";

function create(game, { n = 4, manual = false, names = "top5", secs = {}, id } = {}) {
  return { game, id: id || crypto.randomBytes(4).toString("hex"), n, manual, names, secs: { ...SECS, ...secs }, i: -1, beat: "ready", startAt: 0, endAt: 0, left: 0, paused: false, again: false,
    rows: new Map(), cur: null, history: [] };
}

// ---------------- who's in ----------------
// everyone in the class now, [{ id, setup }]: new students come in here, at the next Fix; a student who was removed is out
function seat(rd, players) {
  const now = new Set(players.map((p) => p.id));
  for (const id of rd.rows.keys()) if (!now.has(id)) rd.rows.delete(id);
  for (const p of players) if (!rd.rows.has(p.id)) rd.rows.set(p.id, { setup: p.setup, since: Math.max(0, rd.i), wins: 0, fights: 0, met: [], house: 0, pts: 0, calls: 0, called: 0, whys: 0, helped: 0, kept: 0, log: [] });
}
function drop(rd, id) { // removed by the teacher: their robot finishes this round (its rival still needs it), then it's gone
  if (!rd.cur) rd.rows.delete(id); else rd.cur.gone.add(id);
  if (rd.cur) { rd.cur.calls.delete(id); rd.cur.whys.delete(id); }
}
const inRound = (rd) => (rd.cur ? [...rd.rows.keys()].filter((id) => rd.cur.sides.has(id) && !rd.cur.gone.has(id)) : []);

// ---------------- the beats ----------------
function setBeat(rd, beat, now) {
  const s = rd.secs[beat] || 0;
  rd.beat = beat; rd.startAt = now; rd.paused = false; rd.left = 0;
  rd.endAt = s && !rd.manual ? now + s * 1000 : 0;
}
function fixBeat(rd, players, now) {
  if (rd.cur) for (const id of rd.cur.gone) rd.rows.delete(id);
  seat(rd, players);
  rd.i++; rd.again = false;
  const ch = rd.game.challenge(rd), sides = new Map();
  ch.pairs.forEach((p, k) => { sides.set(p.a, { k, side: 0, rival: p.b }); if (p.b !== HOUSE) sides.set(p.b, { k, side: 1, rival: p.a }); });
  rd.cur = { i: rd.i, field: ch.field, pairs: ch.pairs, sides, house: ch.pairs.some((p) => p.b === HOUSE) ? rd.game.house(rd) : null, fixes: new Map(), open: new Set(), calls: new Map(), whys: new Map(), gone: new Set(), before: new Map(), runs: null, jobs: new Map(), featured: 0 };
  setBeat(rd, "fix", now);
}
function callBeat(rd, now) { // every robot is locked, so both rivals see each other's; the fights are decided here and stay on the server until Run
  const c = rd.cur;
  for (const id of c.sides.keys()) {
    const row = rd.rows.get(id); if (!row) continue;
    c.before.set(id, row.setup);
    const f = c.fixes.get(id); if (f && f.n) row.setup = f.bot; // no change: the very same setup, so there's nothing to compare
  }
  c.runs = c.pairs.map((p) => rd.game.run(rd, p));
  if (rd.i > 0) for (const id of c.sides.keys()) if (rd.rows.has(id)) c.jobs.set(id, rd.game.measure(rd, id, c.before.get(id), rd.rows.get(id).setup));
  c.featured = feature(rd);
  setBeat(rd, "call", now);
}
function whyBeat(rd, now) { // the points for the call, the result and the change; the reason's come when they answer
  const c = rd.cur;
  hurry(rd);
  for (const [id, s] of c.sides) {
    const row = rd.rows.get(id); if (!row) continue;
    const mine = side(rd, id), call = c.calls.get(id), j = c.jobs.get(id), fix = c.fixes.get(id), changed = !!fix && fix.n > 0 && rd.i > 0;
    const got = { call: call === mine.call ? POINTS.call : 0, win: mine.won ? POINTS.win : 0, fix: 0, why: 0 };
    if (j) { // a change that helped, or a setup that was already the favorite and was kept
      const helped = changed ? j.after - j.before >= HELPED : j.after > 50;
      if (helped) { got.fix = POINTS.fix; if (changed) row.helped++; else row.kept++; }
    }
    row.fights++; if (mine.won) row.wins++;
    if (call != null) row.called++; if (got.call) row.calls++;
    row.met.push(s.rival); if (s.rival === HOUSE) row.house++;
    row.pts += got.call + got.win + got.fix;
    row.log.push({ i: rd.i, won: mine.won, call: call == null ? null : call, right: mine.call, changed, before: j ? j.before : null, after: j ? j.after : null, got });
  }
  setBeat(rd, "why", now);
}
const side = (rd, id) => { const s = rd.cur.sides.get(id); return s && rd.cur.runs ? (s.side ? rd.cur.runs[s.k].b : rd.cur.runs[s.k].a) : null; };
// the pair the board shows big: the best record that hasn't been shown yet (never a fight against the ready-made robot when there's another)
function feature(rd) {
  const shown = new Set(rd.history.flatMap((h) => h.featured)), w = (id) => (rd.rows.get(id) || { wins: 0 }).wins;
  let best = 0, score = -Infinity;
  rd.cur.pairs.forEach((p, k) => { const s = w(p.a) + (p.b === HOUSE ? -9 : w(p.b)) - 5 * (shown.has(p.a) + shown.has(p.b)); if (s > score) { score = s; best = k; } });
  return best;
}
function close(rd) { // the round is over: what the report and the awards need
  const c = rd.cur; if (!c || c.closed) return; c.closed = true;
  const ids = [...c.sides.keys()].filter((id) => rd.rows.has(id)), last = (id) => rd.rows.get(id).log[rd.rows.get(id).log.length - 1];
  rd.history.push({ i: rd.i, field: c.field, featured: [c.pairs[c.featured].a, c.pairs[c.featured].b], n: ids.length, called: c.calls.size, right: ids.filter((id) => last(id).got.call).length,
    answered: c.whys.size, reasons: [...c.whys.values()].filter((w) => w.right).length, changed: ids.filter((id) => last(id).changed).length, helped: ids.filter((id) => last(id).changed && last(id).got.fix).length, places: places(rd) });
}

// Start, or on to the next beat. Returns the new beat; after the last round's Why it's "done".
function next(rd, players, now) {
  if (rd.beat === "ready") { if (players.length < 2) return null; fixBeat(rd, players, now); }
  else if (rd.beat === "fix") callBeat(rd, now);
  else if (rd.beat === "call") setBeat(rd, "run", now);
  else if (rd.beat === "run") { if (rd.again) { rd.again = false; setBeat(rd, "why", now); } else whyBeat(rd, now); }
  else if (rd.beat === "why") { close(rd); if (rd.i + 1 >= rd.n || players.length < 2) finish(rd, now); else fixBeat(rd, players, now); }
  else return null;
  return rd.beat;
}
function finish(rd, now) { // the last round, or the bell rang early: a round still going is dropped and nobody loses a point
  if (rd.beat === "why") close(rd);
  rd.beat = "done"; rd.startAt = now; rd.endAt = 0; rd.paused = false; rd.awards = awards(rd);
}
function back(rd, now) { if (rd.beat !== "why") return false; rd.again = true; setBeat(rd, "run", now); return true; } // watch it again; the points stay as they are
function pause(rd, now) { if (rd.paused || !BEATS.includes(rd.beat)) return false; rd.paused = true; rd.left = rd.endAt ? Math.max(0, rd.endAt - now) : 0; rd.endAt = 0; return true; }
function resume(rd, now) { if (!rd.paused) return false; rd.paused = false; if (rd.left) rd.endAt = now + rd.left; rd.left = 0; return true; }
function more(rd, now, secs = 30) { if (rd.paused && rd.left) rd.left += secs * 1000; else if (rd.endAt) rd.endAt = Math.max(rd.endAt, now) + secs * 1000; else return false; return true; }
const due = (rd, now) => (rd.endAt && !rd.paused ? Math.max(0, rd.endAt - now) : null); // ms until the beat ends by itself

// ---------------- the students ----------------
function fix(rd, id, raw) { // can be changed again until the beat ends; the first round sets up freely
  if (rd.beat !== "fix" || rd.paused) return { ok: false, error: rd.paused ? "Paused. Eyes on your teacher." : "The changes are locked in for this round." };
  const row = rd.rows.get(id); if (!row || !rd.cur.sides.has(id)) return { ok: false, error: "You're in from the next round." };
  const r = raw == null ? { bot: row.setup, n: 0 } : rd.game.settle(row.setup, raw, rd, row.fights === 0);
  if (r.error) return { ok: false, error: r.error, n: r.n };
  rd.cur.fixes.set(id, r); rd.cur.open.delete(id); return { ok: true, n: r.n };
}
function open(rd, id) { // "Change my mind": the class waits for them again, and what they had locked in still counts if they say nothing more
  if (rd.beat !== "fix" || rd.paused || !rd.cur.fixes.has(id)) return { ok: false };
  rd.cur.open.add(id); return { ok: true };
}
function call(rd, id, k) {
  if (rd.beat !== "call" || rd.paused) return { ok: false, error: rd.paused ? "Paused. Eyes on your teacher." : "Calls are closed." };
  if (!rd.rows.has(id) || !rd.cur.sides.has(id) || !Number.isInteger(k) || k < 0 || k >= rd.game.calls) return { ok: false };
  rd.cur.calls.set(id, k); return { ok: true };
}
function why(rd, id, k) { // one answer: me() gives the right one straight after it
  if (rd.beat !== "why") return { ok: false };
  const row = rd.rows.get(id), mine = row && side(rd, id); if (!mine || !Number.isInteger(k) || k < 0 || k >= mine.why.options.length) return { ok: false };
  if (!rd.cur.whys.has(id)) {
    const right = !mine.why.right.length || mine.why.right.includes(k);
    rd.cur.whys.set(id, { k, right });
    if (right) { row.whys++; row.pts += POINTS.why; row.log[row.log.length - 1].got.why = POINTS.why; }
  }
  return { ok: true };
}
const thinking = (rd, id) => rd.beat === "fix" && rd.cur.open.has(id); // locked in, then tapped "Change my mind"
// is everybody (of the ones connected) in, so the beat can end early?
function everyone(rd, online) {
  const m = rd.beat === "fix" ? rd.cur.fixes : rd.beat === "call" ? rd.cur.calls : null; if (!m || rd.paused) return false;
  const ids = inRound(rd).filter((id) => online.has(id)); return ids.length > 0 && ids.every((id) => m.has(id) && !thinking(rd, id));
}
// measure how much the changes helped, a little at a time and everyone's evenly (the server calls it between other work, so
// the class never waits for it). True while there's more.
function work(rd, steps = 1) {
  const c = rd.cur; if (!c) return false;
  for (; steps > 0; steps--) {
    let j = null; for (const x of c.jobs.values()) if (!x.done && (!j || x.n < j.n)) j = x;
    if (!j) return false;
    j.step();
  }
  return [...c.jobs.values()].some((j) => !j.done);
}
// the teacher pressed on before the measuring was finished: what's there counts, after a short minimum each
function hurry(rd) { for (const j of rd.cur.jobs.values()) while (!j.done && j.n < j.least) j.step(); }

// ---------------- what everybody sees ----------------
function state(rd, now) { // under 1 KB: the beat, the clock and how many are in. Never a call, a change or a name
  const c = rd.cur, m = c && (rd.beat === "fix" ? c.fixes : rd.beat === "call" ? c.calls : rd.beat === "why" ? c.whys : null);
  return { id: rd.id, i: rd.i, n: rd.n, beat: rd.beat, field: c ? c.field : null, startAt: rd.startAt, endAt: rd.endAt, left: rd.left, paused: rd.paused, again: rd.again, now, in: m ? inRound(rd).filter((id) => m.has(id) && !thinking(rd, id)).length : 0, of: inRound(rd).length };
}
// who has locked in this beat (the board lights their robots up; never what they picked)
function who(rd) { const c = rd.cur, m = c && { fix: c.fixes, call: c.calls, why: c.whys }[rd.beat]; return m ? inRound(rd).filter((id) => m.has(id) && !thinking(rd, id)) : []; }
const placeOf = (rd, id) => places(rd)[id] || 0;
function places(rd) { const list = [...rd.rows].sort((a, b) => b[1].pts - a[1].pts), out = {}; list.forEach(([id, r], i) => { out[id] = i && list[i - 1][1].pts === r.pts ? out[list[i - 1][0]] : i + 1; }); return out; }
// one student's own round. rival: the robot they know about (last round's until everyone has locked in, then the real one)
function me(rd, id) {
  const row = rd.rows.get(id); if (!row) return { in: false, beat: rd.beat };
  const out = { in: true, i: rd.i, beat: rd.beat, setup: row.setup, pts: row.pts, wins: row.wins, fights: row.fights, first: row.fights === 0 };
  const c = rd.cur, s = c && c.sides.get(id); if (!s) return { ...out, sitting: true };
  if (rd.beat === "done") return { ...out, place: rd.names === "top5" && placeOf(rd, id) <= 5 ? placeOf(rd, id) : 0, of: rd.rows.size, awards: (rd.awards || []).filter((a) => a.playerId === id).map(({ title, detail }) => ({ title, detail })), log: row.log.map(({ i, won, changed, before, after }) => ({ i, won, changed, before, after })) };
  const r = rd.rows.get(s.rival), f = c.fixes.get(id);
  out.side = s.side; out.rival = s.rival === HOUSE ? { id: HOUSE, setup: c.house } : r ? { id: s.rival, setup: rd.beat === "fix" ? r.setup : c.runs[s.k][s.side ? "aBot" : "bBot"] || r.setup, wins: r.wins, fights: r.fights } : { id: s.rival, setup: c.runs ? c.runs[s.k][s.side ? "aBot" : "bBot"] : null };
  if (rd.beat === "fix") { out.locked = f ? { setup: f.bot, n: f.n, ...(c.open.has(id) ? { open: true } : {}) } : null; return out; }
  out.call = c.calls.has(id) ? c.calls.get(id) : null;
  if (rd.beat === "call") return out;
  out.seed = c.runs[s.k].seed;
  if (rd.beat === "run" && !rd.again) return out;
  const mine = side(rd, id), l = row.log[row.log.length - 1], w = c.whys.get(id);
  out.result = { won: mine.won, right: mine.call, changed: l.changed, before: l.before, after: l.after, got: l.got };
  out.why = { options: mine.why.options, winner: mine.won === !s.side ? 0 : 1, ...(w ? { k: w.k, yes: w.right, right: mine.why.right, stats: mine.why.stats } : {}) };
  return out;
}
// the board: the fights with no student names, how the class is doing, and the top five when the teacher shows them
function board(rd) {
  const c = rd.cur; if (!c) return null;
  const setup = (id) => (id === HOUSE ? c.house : (rd.rows.get(id) || {}).setup), after = !!c.runs && (rd.beat === "why" || rd.again || (rd.beat === "done" && !!c.closed)), ids = [...c.sides.keys()].filter((id) => rd.rows.has(id));
  const out = { pairs: c.pairs.map((p, k) => ({ a: p.a, b: p.b, aBot: (c.runs && c.runs[k].aBot) || setup(p.a), bBot: (c.runs && c.runs[k].bBot) || setup(p.b), ...(c.runs && rd.beat !== "call" && (rd.beat !== "done" || c.closed) ? { won: c.runs[k].a.won ? 0 : 1 } : {}) })), featured: c.runs ? c.featured : null };
  if (c.runs && (rd.beat !== "done" || c.closed)) { const p = c.pairs[c.featured], r = c.runs[c.featured]; out.fight = { a: r.aBot || setup(p.a), b: r.bBot || setup(p.b), ...(rd.beat === "call" ? {} : { seed: r.seed }) }; }
  if (after) {
    const last = ids.map((id) => rd.rows.get(id).log).map((l) => l[l.length - 1]).filter((l) => l && l.i === rd.i);
    out.calls = { right: last.filter((l) => l.got.call).length, of: c.calls.size };
    out.changes = { helped: last.filter((l) => l.changed && l.got.fix).length, of: last.filter((l) => l.changed).length };
    out.reasons = { right: [...c.whys.values()].filter((w) => w.right).length, of: c.whys.size };
    out.fact = rd.game.fact ? rd.game.fact(rd) : null;
  }
  if (rd.names === "top5" && (after || rd.beat === "done")) out.top = [...rd.rows].filter(([, r]) => r.pts > 0).sort((a, b) => b[1].pts - a[1].pts).slice(0, 5).map(([id, r]) => ({ id, pts: r.pts, wins: r.wins })); // also when the bell rings in the middle of a round
  if (rd.beat === "done") { out.awards = rd.awards; out.rounds = rd.history.map(({ i, n, called, right, answered, reasons, changed, helped }) => ({ i, n, called, right, answered, reasons, changed, helped })); }
  return out;
}

// ---------------- the end ----------------
// Three of the four can't be won by winning. Shares, so coming in late doesn't ruin a day (3 answers at least). Ties of up to 3 share.
function awards(rd) {
  const rows = [...rd.rows], out = [];
  const best = (key, title, score, detail) => { let top = [], val = 0; for (const [id, r] of rows) { const v = score(r, id); if (v > val + 1e-9) { val = v; top = [id]; } else if (v > 0 && Math.abs(v - val) < 1e-9) top.push(id); } if (top.length && top.length <= 3) for (const id of top) out.push({ key, title, playerId: id, detail: detail(rd.rows.get(id), val) }); };
  const least = Math.min(3, rd.history.length);
  best("points", "Top of the class", (r) => r.pts, (r) => `${r.pts} points`);
  best("calls", "Sharpest calls", (r) => (r.called >= least ? r.calls / r.called : 0), (r) => `${r.calls} of ${r.called} calls right`);
  best("reasons", "Best reasons", (r) => (r.fights >= least ? r.whys / r.fights : 0), (r) => `${r.whys} of ${r.fights} reasons right`);
  const first = (rd.history[Math.floor((rd.history.length - 1) / 2)] || {}).places || {}, end = places(rd);
  best("comeback", "Biggest comeback", (_r, id) => (rd.history.length > 1 && first[id] - end[id] >= 3 ? first[id] - end[id] : 0), (_r, v) => `Climbed ${v} places`);
  return out;
}

module.exports = { BEATS, SECS, POINTS, HELPED, HOUSE, create, next, finish, back, pause, resume, more, due, fix, open, call, why, everyone, work, drop, inRound, state, who, me, board, places };
