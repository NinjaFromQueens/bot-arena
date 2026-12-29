// The game pages (SEO-6): a page per game at /games/<slug> and the hub at /games/, so searches like "gear ratio game" or
// "circuit simulator for kids" find a page with words on it (the games themselves are apps with almost no text). Coolmath
// Games' pattern: a page per game with how to play, the controls, what it teaches and real questions, plus a hub. The words
// are content/games.json (claims like part tips: keep them true to the games); the lessons and missions each game lists
// come from the lesson and mission files, so a new mission or lesson shows up without touching this file. The games keep
// their own addresses (/race, /lab ...): these pages only add a way in.
const fs = require("fs");
const path = require("path");
const Lessons = require("./lessonpages.js");
const { esc, org, page } = require("./siteshell.js");

const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public");
const readJSON = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const UPDATED = "2026-12-29"; // change it with the pages' words
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const T = Lessons.T;
const tip = (s) => ` data-tip="${esc(s)}"`;
const pathOf = (href) => String(href || "").split(/[?#]/)[0];

function load() {
  const content = readJSON(path.join(ROOT, "content", "games.json"));
  const ids = readJSON(path.join(PUB, "data", "lessons", "index.json"));
  const lessons = (Array.isArray(ids) ? ids : ids.lessons).map((id) => readJSON(path.join(PUB, "data", "lessons", `${id}.json`)));
  const mids = readJSON(path.join(PUB, "data", "missions", "index.json"));
  const missions = (Array.isArray(mids) ? mids : mids.missions).map((id) => ({ id, ...readJSON(path.join(PUB, "data", "missions", `${id}.json`)) }));
  return { ...content, lessons, missions, config: Lessons.load().config };
}

// a game's missions (in index.json order) and the lessons that end in it (their mission is this game's, or their last button
// opens its page)
const missionsOf = (data, g) => data.missions.filter((m) => m.game === g.mission);
function lessonsOf(data, g) {
  const game = (L) => (L.next.mission ? (data.missions.find((m) => m.id === L.next.mission) || {}).game : null);
  return data.lessons.filter((L) => game(L) === g.mission || (!L.next.mission && pathOf(L.next.href) === g.href));
}
const missionHref = (g, m) => `${g.href}?mission=${m.id}${g.missionHash || ""}`;

function check(data) {
  const problems = [], slugs = new Set(), groups = new Set(data.groups.map((x) => x.id));
  const pics = (src) => fs.existsSync(path.join(PUB, src));
  for (const g of data.games) {
    const at = `game ${g.id}`;
    for (const k of ["slug", "name", "href", "mission", "group", "title", "summary", "answer", "inClass"]) if (typeof g[k] !== "string" || !g[k].trim()) problems.push(`${at}: ${k} is missing`);
    if (g.slug && !SLUG.test(g.slug)) problems.push(`${at}: the slug "${g.slug}" should be lowercase words joined by hyphens`);
    if (slugs.has(g.slug)) problems.push(`${at}: the slug "${g.slug}" is used twice`); slugs.add(g.slug);
    if (!groups.has(g.group)) problems.push(`${at}: no group "${g.group}"`);
    if (g.title && g.title.length > 70) problems.push(`${at}: the title is ${g.title.length} characters (70 at most)`);
    if (g.summary && g.summary.length > 155) problems.push(`${at}: the summary is ${g.summary.length} characters (155 at most)`);
    const n = words(g.answer); if (n < 40 || n > 60) problems.push(`${at}: the answer is ${n} words (40 to 60)`);
    if (!g.faq || g.faq.length < 3 || g.faq.length > 6) problems.push(`${at}: ${(g.faq || []).length} questions (3 to 6)`);
    if (!g.how || g.how.length < 3) problems.push(`${at}: how to play needs 3 steps or more`);
    if (!g.pic || !pics(g.pic.src)) problems.push(`${at}: its picture ${g.pic && g.pic.src} isn't in public/`);
    if (!fs.existsSync(path.join(PUB, `${g.href.slice(1)}.html`))) problems.push(`${at}: ${g.href} has no page in public/`);
    if (!missionsOf(data, g).length) problems.push(`${at}: no missions with game "${g.mission}"`);
    if (!lessonsOf(data, g).length) problems.push(`${at}: no lesson ends in this game`);
  }
  for (const k of ["title", "summary"]) if (!data.index[k]) problems.push(`the hub's ${k} is missing`);
  if (data.index.summary.length > 155) problems.push(`the hub's summary is ${data.index.summary.length} characters (155 at most)`);
  const n = words(data.index.answer); if (n < 40 || n > 60) problems.push(`the hub's answer is ${n} words (40 to 60)`);
  return problems;
}

// ---------------- the pages ----------------
const FACTS = (g, nLessons) => [
  ["Price", "Free"], ["Sign-up", "None needed"], ["Devices", "Any browser: Chromebooks, laptops, tablets, phones"],
  ["Grades", "5 to 8"], ["Skills", g.skills.join(", ")], ["Lessons", `${nLessons} free lesson${nLessons === 1 ? " leads" : "s lead"} here`]];
const card = (g, k) => `<a class="ls-item" href="/games/${g.slug}"${tip(g.summary)}><span class="ls-art cover" aria-hidden="true"><img src="${esc(g.pic.src)}" alt="" width="${g.pic.w}" height="${g.pic.h}" loading="lazy" decoding="async"></span><span class="k">${esc(k)}</span><b>${esc(g.name)}</b><span class="a">${esc(g.summary)}</span></a>`;

function gamePage(data, g, updated) {
  const { config } = data, site = config.site, url = `${site}/games/${g.slug}`;
  const ms = missionsOf(data, g), ls = lessonsOf(data, g), others = data.games.filter((o) => o !== g);
  const body = `<article class="hp-in bl-post ls gm">
  <nav class="bl-crumb" aria-label="Breadcrumb"><a href="/games/">Games</a> <span aria-hidden="true">›</span> ${esc(g.name)}</nav>
  <h1>${esc(g.title)}</h1>
  <p class="bl-by">A free game · Grades 5 to 8 · Updated ${updated}</p>
  <p class="ls-play"><a class="btn big" href="${esc(g.href)}"${tip(`Opens ${g.name}. Free, no sign-up.`)}>Play ${esc(g.name)}</a><span>Free · no sign-up · works on Chromebooks</span></p>
  <figure class="gm-pic"><img src="${esc(g.pic.src)}" width="${g.pic.w}" height="${g.pic.h}" alt="${esc(g.pic.alt)}" decoding="async"></figure>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(g.answer)}</p></div>
  <dl class="gm-facts">${FACTS(g, ls.length).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>

  <section class="ls-group bl-body" aria-labelledby="how-h"><h2 class="bl-h" id="how-h">How to play ${esc(g.name)}</h2>
    <ol class="gm-steps">${g.how.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <h3>Controls</h3>
    <table class="tc-t gm-keys"><tbody>${g.controls.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
  </section>

  <section class="ls-group bl-body" aria-labelledby="learn-h"><h2 class="bl-h" id="learn-h">What ${esc(g.name)} teaches</h2>
${g.teaches.map((p) => `    <p>${esc(p)}</p>`).join("\n")}
  </section>

  <section class="ls-group" aria-labelledby="mis-h"><h2 class="bl-h" id="mis-h">Missions to try</h2>
    <p class="gm-note">Each mission asks you to predict first, then test it. The game explains the result.</p>
    <div class="ls-list">${ms.map((m) => { const r = (m.tiers && m.tiers.recruit) || {}; return `<a class="ls-item" href="${esc(missionHref(g, m))}"${tip(`Opens the mission "${T(m.title)}".`)}><span class="k">Mission</span><b>${esc(T(m.title))}</b><span class="a">${esc(T(r.question || ""))}</span></a>`; }).join("")}</div>
  </section>

  <section class="ls-group" aria-labelledby="les-h"><h2 class="bl-h" id="les-h">Lessons that lead here</h2>
    <div class="ls-list">${ls.map((L) => `<a class="ls-item" href="/lessons/${L.page.slug}"${tip(L.page.summary)}><span class="k">${esc(T(L.title))} · ${L.minutes} min</span><b>${esc(L.page.title)}</b><span class="a">${esc(L.page.summary)}</span></a>`).join("")}</div>
  </section>

  <section class="ls-teach" aria-labelledby="class-h"><h2 id="class-h">Playing it in class</h2>
    <ul>
      <li>${esc(g.inClass)}</li>
      <li>To start, <a href="/host">host a class</a>: the board shows a join code, and students join from their own devices.</li>
      <li>Planning a unit? The <a href="/curriculum">free curriculum page</a> shows every lesson and game and what you see as the teacher.</li>
    </ul>
  </section>

  <section class="bl-faq" aria-labelledby="faq-h"><h2 id="faq-h">Questions and answers</h2>
${g.faq.map((x) => `    <h3>${esc(x.q)}</h3>\n    <p>${esc(x.a)}</p>`).join("\n")}
  </section>

  <section class="ls-group" aria-labelledby="more-h"><h2 class="bl-h" id="more-h">More free games</h2>
    <div class="ls-list">${others.map((o) => card(o, "Free game")).join("")}</div>
  </section>
</article>`;
  const author = { "@type": "Person", name: config.author.name, url: `${site}/#about`, jobTitle: config.author.role };
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": ["VideoGame", "LearningResource"], "@id": `${url}#game`, name: g.name, headline: g.title, description: g.summary, abstract: g.answer, url,
      image: site + g.pic.src, inLanguage: "en", dateModified: UPDATED, isAccessibleForFree: true, gamePlatform: "Web browser",
      applicationCategory: "GameApplication", operatingSystem: "Any (runs in a web browser)", offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
      learningResourceType: "Game", educationalLevel: "Grades 5 to 8", teaches: g.skills, audience: { "@type": "EducationalAudience", educationalRole: "student" },
      potentialAction: { "@type": "PlayAction", target: site + g.href }, author, publisher: { "@id": `${site}/#org` }, isPartOf: { "@id": `${site}/games/#list` } },
    { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: g.faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Games", item: `${site}/games/` },
      { "@type": "ListItem", position: 2, name: g.name, item: url }] },
    org(config)] };
  return page(config, { title: `${g.title} | Circuit Rebels`, ogTitle: g.title, description: g.summary, canonical: url, ogImage: `${site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "games", css: ["/css/lessons.css", "/css/games.css"] });
}

function hubPage(data, updated) {
  const { config, index } = data, site = config.site, url = `${site}/games/`;
  const body = `<article class="hp-in bl-post ls gm">
  <h1>${esc(index.title)}</h1>
  <p class="bl-by">Free · no sign-up · Grades 5 to 8 · Updated ${updated}</p>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(index.answer)}</p></div>
${data.groups.map((gr) => { const list = data.games.filter((g) => g.group === gr.id); return list.length ? `  <section class="ls-group" id="${gr.id}" aria-labelledby="h-${gr.id}"><h2 class="bl-h" id="h-${gr.id}">${esc(gr.name)}</h2>
    <div class="ls-list">${list.map((g) => card(g, g.skills.slice(0, 2).join(" · "))).join("")}</div>
  </section>` : ""; }).join("\n")}
  <section class="ls-teach" aria-labelledby="class-h"><h2 id="class-h">Play as a class</h2>
    <ul>
      <li><a href="/host">Host a class</a> on the board: a robot tournament, Race Day, a Flying Car challenge, a Speed Run, a story mission or a live lesson. Students join with a code.</li>
      <li>Every mission asks students to predict, then test, and explains the result. In a class game, the board shows who predicted right.</li>
      <li>Each game starts from a free <a href="/lessons/">5-minute lesson</a>. The <a href="/curriculum">free curriculum page</a> shows them all in order.</li>
    </ul>
  </section>
</article>`;
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": `${url}#page`, name: index.title, description: index.summary, url, inLanguage: "en", publisher: { "@id": `${site}/#org` },
      mainEntity: { "@type": "ItemList", "@id": `${url}#list`, numberOfItems: data.games.length,
        itemListElement: data.games.map((g, k) => ({ "@type": "ListItem", position: k + 1, name: g.name, url: `${site}/games/${g.slug}` })) } },
    org(config)] };
  return page(config, { title: `${index.title} | Circuit Rebels`, ogTitle: index.title, description: index.summary, canonical: url, ogImage: `${site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "games", css: ["/css/lessons.css", "/css/games.css"] });
}

// every page, as { "": hub, slug: game page }, and the list the sitemap and tests use
function render(data = load()) {
  const problems = check(data), pages = {};
  const updated = `${MONTHS[+UPDATED.slice(5, 7) - 1]} ${UPDATED.slice(0, 4)}`;
  if (!problems.length) {
    pages[""] = hubPage(data, updated);
    for (const g of data.games) pages[g.slug] = gamePage(data, g, updated);
  }
  const site = data.config.site;
  return { pages, problems, list: problems.length ? [] : data.games.map((g) => ({ id: g.id, slug: g.slug, name: g.name, title: g.title, href: g.href, url: `${site}/games/${g.slug}`, faq: g.faq, answer: g.answer, missions: missionsOf(data, g).map((m) => missionHref(g, m)), lessons: lessonsOf(data, g).map((L) => L.id) })) };
}

// one address each: /games/ for the hub, /games/<slug> for a game. keep: built once at start (on Render); off: every request
function mount({ app, stamp = (h) => h, keep = true }) {
  let built = null;
  const get = () => {
    if (keep && built) return built;
    const r = render();
    if (r.problems.length) console.warn("Game page problems, so /games is off:\n  " + r.problems.join("\n  "));
    const out = {}; for (const [k, v] of Object.entries(r.pages)) out[k] = stamp(v);
    return (built = out);
  };
  if (keep) get();
  app.get(["/games", "/games/:slug"], (req, res, next) => {
    if (req.path === "/games") return res.redirect(301, "/games/");
    const slug = req.params.slug || "", pages = get(), html = Object.prototype.hasOwnProperty.call(pages, slug) ? pages[slug] : null;
    if (html == null) return next();
    if (slug && req.path.endsWith("/")) return res.redirect(301, `/games/${slug}`);
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
}

module.exports = { load, check, render, mount, UPDATED };
