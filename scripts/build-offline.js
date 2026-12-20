// Builds single-file backups that open with a double-click, no internet or server needed:
//   offline/bot-arena-offline.html       practice mode (build robots, battle by bot code)
//   offline/flying-car-lab-offline.html  the Flying Car Lab
//   offline/robot-lessons-offline.html   the self-guided lessons
//   offline/robot-racer-offline.html     Robot Racer time trials (the class leaderboard needs the server)
// Run: npm run offline
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), pub = path.join(root, "public"), out = path.join(root, "offline");
fs.mkdirSync(out, { recursive: true });
const read = (p) => fs.readFileSync(path.join(pub, p), "utf8").replace(/\r\n/g, "\n"); // same output whatever line endings the checkout has
const logo = "data:image/svg+xml;base64," + Buffer.from(read("img/logo.svg")).toString("base64");

// the lessons and the glossary, which the online page loads from public/data
const lessons = JSON.parse(read("data/lessons/index.json")).map((id) => JSON.parse(read(`data/lessons/${id}.json`)));
const glossary = JSON.parse(read("data/glossary.json"));
const season = JSON.parse(read("data/season.json")); // the lessons page names its story chapters from it
// story cards (EP1-7) show who is talking; offline there are no faces, so only the names go in
const cast = JSON.parse(read("data/characters.json")), CHARACTERS = Object.fromEntries(Object.entries(cast.characters || cast).map(([id, c]) => [id, { name: c.name, faces: {} }]));
const missionIds = JSON.parse(read("data/missions/index.json"));
const missions = { index: missionIds, missions: Object.fromEntries(missionIds.map((id) => [id, JSON.parse(read(`data/missions/${id}.json`))])) };
const pages = { learn: "robot-lessons-offline.html", race: "robot-racer-offline.html", lab: "flying-car-lab-offline.html" }; // lesson buttons and mission links between the copies
// a lesson whose last button opens a page (next.href, like M1's Archive bench) opens that page's offline copy, or the live site
for (const L of lessons) if (L.next.href && L.next.href.startsWith("/")) { const [, page, rest] = L.next.href.match(/^\/([\w-]*)(.*)$/); L.next.href = pages[page] ? pages[page] + rest : "https://circuitrebels.org" + L.next.href; }

function bundle(page, links, data) {
  let html = read(page).replace(/<script src="\/socket\.io\/socket\.io\.js"><\/script>\n?/g, ""); // no server offline
  // data files become globals the page script reads instead of fetching them
  if (data) html = html.replace(/<script src="\/js\//, (m) => `<script>\n${Object.entries(data).map(([k, v]) => `window.${k} = ${JSON.stringify(v).replace(/<\/script/gi, "<\\/script")};`).join("\n")}\n</script>\n${m}`);
  // inline local scripts and the shared stylesheets
  html = html.replace(/<script src="\/js\/([\w-]+\.js)"><\/script>/g, (_m, f) => `<script>\n${read("js/" + f).replace(/<\/script/gi, "<\\/script")}\n</script>`);
  // fonts.css's files can't be inlined cheaply, so a copy fetches them from the live site (the server allows that) and falls back
  // to the device's fonts when there's no internet, as it did when they came from Google Fonts
  html = html.replace(/<link rel="stylesheet" href="\/css\/([\w-]+\.css)">/g, (_m, f) => `<style>\n${read("css/" + f).replace(/url\(\/fonts\//g, "url(https://circuitrebels.org/fonts/")}\n</style>`);
  html = html.replace(/(href|src)="\/img\/logo\.svg"/g, `$1="${logo}"`);
  // the crew's small portraits (the guides on the cards and bands) go in as pictures too, so the copies show them
  html = html.replace(/\/img\/home\/(crew-[a-z]+\.webp)/g, (_m, f) => "data:image/webp;base64," + fs.readFileSync(path.join(pub, "img/home", f)).toString("base64"));
  for (const [from, to] of Object.entries(links)) {
    html = html.split(`href="${from}"`).join(`href="${to}"`);
    html = html.split(`href: "${from}"`).join(`href: "${to}"`); // links inside script data
    html = html.split(`"href":"${from}"`).join(`"href":"${to}"`); // links inside inlined data files
  }
  // Google Fonts load when online; offline the page falls back to Arial
  html = html.replace("<title>", "<!-- Offline backup of a Circuit Rebels page. Built by scripts/build-offline.js -->\n<title>");
  if (/(src|href)(="|: "|":")\/(?!\/)/.test(html)) throw new Error(page + " still has a server path: " + html.match(/(src|href)(="|: "|":")\/[^"]*"/)[0]);
  return html;
}
fs.writeFileSync(path.join(out, "bot-arena-offline.html"), bundle("practice.html", { "/lab": "flying-car-lab-offline.html", "/": "bot-arena-offline.html" }, { MISSION_DATA: missions }));
fs.writeFileSync(path.join(out, "flying-car-lab-offline.html"), bundle("lab.html", { "/": "bot-arena-offline.html", "/learn": "robot-lessons-offline.html" }, { MISSION_DATA: missions }));
fs.writeFileSync(path.join(out, "robot-lessons-offline.html"), bundle("learn.html", { "/": "bot-arena-offline.html", "/practice": "bot-arena-offline.html", "/practice#challenges": "bot-arena-offline.html#challenges", "/lab": "flying-car-lab-offline.html", "/race": "robot-racer-offline.html", "/lessons/": "https://circuitrebels.org/lessons/" }, { LESSON_DATA: lessons, GLOSSARY_DATA: glossary, SEASON_DATA: season, CHARACTERS_DATA: CHARACTERS, OFFLINE_PAGES: pages }));
fs.writeFileSync(path.join(out, "robot-racer-offline.html"), bundle("race.html", { "/": "bot-arena-offline.html", "/learn": "robot-lessons-offline.html", "/practice": "bot-arena-offline.html", "/race": "robot-racer-offline.html" }, { MISSION_DATA: missions, GLOSSARY_DATA: glossary, OFFLINE_PAGES: pages }));
console.log("Built offline/bot-arena-offline.html, flying-car-lab-offline.html, robot-lessons-offline.html, robot-racer-offline.html");
