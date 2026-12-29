// One file per game with everything its page needs before the first question: the game's missions in the list's order and
// the names of the lessons they belong to (/data/missions/game/power.json). Echo Lab's has its cases and sets too. The
// pages used to ask for every mission file on the site, one by one (FAST-1).
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "..", "public", "data");
const read = (rel) => JSON.parse(fs.readFileSync(path.join(DATA, rel), "utf8"));

function pack(game) {
  const missions = read("missions/index.json").map((id) => read(`missions/${id}.json`)).filter((m) => m.game === game);
  if (!missions.length) return null;
  const out = { missions, lessons: Object.fromEntries([...new Set(missions.map((m) => m.lesson))].map((id) => [id, read(`lessons/${id}.json`).title])) };
  if (game === "echo") Object.assign(out, { cases: read("echoes/index.json").map((id) => read(`echoes/${id}.json`)), sets: read("echoes/sets.json") });
  return out;
}

// keep: hold each pack from its first use (Render, where the files can't change); otherwise they're read every time
function mount({ app, keep }) {
  const held = new Map();
  app.get("/data/missions/game/:game.json", (req, res) => {
    const g = req.params.game;
    const p = held.get(g) || pack(g); if (!p) return res.status(404).json({ error: "No such game" });
    if (keep) held.set(g, p);
    res.set("Cache-Control", "public, max-age=0").json(p); // like express.static's files: checked again each time (an ETag answers 304)
  });
}
module.exports = { pack, mount };
