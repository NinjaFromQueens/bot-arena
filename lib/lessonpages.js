// The lesson library (SEO-2, docs/seo-content-plan.md): every lesson as a plain page search engines and AI assistants can
// read, at /lessons/<slug>, plus the list at /lessons/. The lessons themselves stay at /learn, where they're interactive;
// these pages hold the same words (the Recruit level), the quizzes with their answers, the key words from the glossary,
// and buttons into the lesson and its game. Made on the server from the lesson files, so they're never out of date: a
// lesson's `page` gives its address, its title as the question people search, a 40-60 word answer and a summary.
const fs = require("fs");
const path = require("path");
const Tier = require("../public/js/tiers.js");
const { esc, ld, org, page } = require("./siteshell.js");

const ROOT = path.join(__dirname, ".."), PUB = path.join(ROOT, "public");
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(PUB, rel), "utf8"));
const T = (v) => Tier.text(v, "recruit"); // the pages show the Recruit level (grades 4-8), the one search visitors expect
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TRACKS = { robotics: "Robotics", programming: "Programming", physics: "Physics", engineering: "Engineering", power: "Power and energy", ai: "AI", math: "Math", info: "Information literacy" };
// a mission's game -> the page that plays it (learn.js's PAGE, plus Brain Challenges)
const GAME_PAGE = { racer: "/race", lab: "/lab", echo: "/echo", repair: "/repair", archive: "/archive", power: "/power" };
const missionHref = (m) => (m.game === "challenge" ? `/practice?mission=${m.id}#challenges` : `${GAME_PAGE[m.game]}?mission=${m.id}`);
// the simulators live in learn.js's code, so their names and what you do in them are written here, in the words of their
// own headings (a new simulator needs an entry, and the test says so)
const ACTIVITIES = {
  robotornot: { name: "Robot or not?", about: "For each machine, decide: does it sense, think and act on its own?" },
  match: { name: "Match the job to the sensor", about: "Pick the best sensor for each job." },
  sonar: { name: "Ultrasonic simulator", about: "Pick a target, set the distance and press Ping. The sound moves in super slow motion so you can watch it. Predict first: will a pillow send back an echo?" },
  lidar: { name: "Lidar mystery room", about: "A robot's spinning laser paints a dot everywhere it hits, and something is hiding in the middle of the room. Move the robot to look from different sides." },
  showdown: { name: "Sensor showdown", about: "Pick a sensor and a target to test it. Find one thing that each sensor can't see." },
  rulebot: { name: "Program a robot vacuum", about: "Every turn, the vacuum checks its rules from the top and does the first one that's true. Fix its rules so it cleans the room." },
  dcsim: { name: "Gearbox simulator", about: "Pick a ramp, a gearbox and a battery, then press Go. Predict first: can the robot climb the steep ramp with no gearbox?" },
  servosim: { name: "Servo simulator", about: "Slide the pulse width to aim the servo's arm and watch the signal the robot's computer sends. Then push the arm and see what the servo does." },
  stepsim: { name: "Stepper simulator", about: "Pick how many steps to send, how fast, and how heavy the load is, and watch the coils switch on in order." },
  motormatch: { name: "Match the job to the motor", about: "Pick the best motor for each job. A motor can be the answer more than once." },
  armsim: { name: "Robot arm simulator", about: "Move the shoulder and elbow sliders to touch the blocks with the gripper." },
  torquesim: { name: "Arm strength simulator", about: "Pick a block, an arm length and a servo, set the arm's angle, then press Hold. Can the shoulder servo hold it up?" },
  budget: { name: "Fit a robot under 75 kg", about: "This robot is too heavy. Swap parts until it fits." },
  thrust: { name: "Can your car lift itself?", about: "Pick a body and add lift nozzles until thrust-to-weight is above 1.0." },
  falling: { name: "How hard will it land?", about: "Drag the height and watch the landing speed." },
  energy: { name: "Watts × hours", about: "Watts go up, hours go across, and the rectangle's area is the watt-hours. Pick a battery and a device, drag the corner to the battery's edge, and answer June's three questions: how long, how fast and how much." },
  units: { name: "Give each reading its unit", about: "Glitch's map needs a unit after every number. Pick the one that fits each reading." },
  loop: { name: "Close the loop", about: "Torque's loop has a broken wire and a switch. Make the loop complete so the lamp lights." },
  strings: { name: "Series or parallel?", about: "Wire three of June's bulbs in series, then in parallel. Crack a bulb each way and watch the others." },
  ohm: { name: "Volts, amps and ohms", about: "Change the battery's push (volts) and the resistor (ohms). Watch the current (amps) on Torque's meter." },
  solar: { name: "Follow the sun", about: "Tilt and turn Torque's test panel, then move the clock from sunrise to sunset. Watch its watts, and the day's total in watt-hours." },
  battery: { name: "Tonight's battery", about: "Pick a battery and switch things on or off. June's log draws the night, from 18:00 to sunrise at 6:00." },
  daylog: { name: "Sun and storage", about: "Pick how many solar panels, which battery and the sky. June's log draws a whole day, from sunrise to the next sunrise, with the power in and out under it." },
};

// ---------------- the data ----------------
function load() {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "content/blog/blog.json"), "utf8"));
  const lessons = readJSON("data/lessons/index.json").map((id) => readJSON(`data/lessons/${id}.json`));
  const glossary = readJSON("data/glossary.json");
  // published blog posts that send readers to a lesson (only their headers: the server never needs the Markdown)
  const blogDir = path.join(ROOT, "content/blog"), posts = [];
  for (const f of fs.readdirSync(blogDir).filter((f) => f.endsWith(".md")).sort()) {
    const m = fs.readFileSync(path.join(blogDir, f), "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
    try { const h = JSON.parse(m[1]); if (h.status === "published") posts.push(h); } catch { /* the blog's own check reports it */ }
  }
  config.latest = posts.map((p) => p.updated).sort().pop(); // the footer's year, like the blog's
  return { config, lessons, glossary, posts, standards: readJSON("data/standards.json").codes };
}
const missionOf = (id) => ({ id, ...readJSON(`data/missions/${id}.json`) });

function check({ lessons, standards = {} }) {
  const problems = [], slugs = new Set();
  for (const L of lessons) {
    const at = `lesson ${L.id}`, p = L.page;
    for (const c of L.standards || []) if (!standards[c]) problems.push(`${at}: its standard "${c}" isn't in public/data/standards.json`);
    if (!p) { problems.push(`${at}: needs a "page" (slug, title, answer, summary) for its page in the lesson library`); continue; }
    for (const k of ["slug", "title", "answer", "summary"]) if (typeof p[k] !== "string" || !p[k].trim()) problems.push(`${at}: page.${k} is missing`);
    if (p.slug && !SLUG.test(p.slug)) problems.push(`${at}: page.slug "${p.slug}" should be lowercase words joined by hyphens`);
    if (slugs.has(p.slug)) problems.push(`${at}: page.slug "${p.slug}" is used twice`); slugs.add(p.slug);
    if (p.title && p.title.length > 70) problems.push(`${at}: page.title is ${p.title.length} characters (up to 70, so search results show it whole)`);
    const aw = words(p.answer); if (p.answer && (aw < 40 || aw > 60)) problems.push(`${at}: page.answer is ${aw} words (40-60)`);
    if (p.summary && p.summary.length > 155) problems.push(`${at}: page.summary is ${p.summary.length} characters (up to 155)`);
    for (const s of L.steps) if (s.type === "interactive" && !ACTIVITIES[s.kind]) problems.push(`${at}: lib/lessonpages.js has no ACTIVITIES entry for the simulator "${s.kind}"`);
    if (L.next.mission) { const g = missionOf(L.next.mission).game; if (g !== "challenge" && !GAME_PAGE[g]) problems.push(`${at}: its mission is a ${g} mission, and GAME_PAGE has no page for that game`); }
  }
  return problems;
}

// ---------------- pieces ----------------
const urlOf = (config, L) => `${config.site}/lessons/${L.page.slug}`;
const forRecruit = (L) => L.steps.filter((s) => !s.only || s.only.includes("recruit"));
const LETTERS = "ABCDEFGH";
// what the lesson's last button opens: its first mission, or a page
function nextOf(L) {
  if (L.next.mission) { const m = missionOf(L.next.mission), r = (m.tiers && m.tiers.recruit) || {}; return { href: missionHref(m), kind: "Mission", name: T(m.title), about: T(r.brief || r.question || "") }; }
  return { href: L.next.href, kind: "Next", name: T(L.next.label), about: "" };
}
const quizzes = (L) => forRecruit(L).filter((s) => s.type === "quiz").map((s) => {
  const options = T(s.options), answer = T(s.answer);
  return { q: T(s.q), options, answer, right: options[answer], explain: T(s.explain) };
});
const termsOf = (data, L) => data.glossary.filter((g) => g.lesson === L.id).map((g) => ({ term: g.term, def: T(g.def) }));
const standardsOf = (data, L) => (L.standards || []).map((code) => ({ code, ...data.standards[code] }));
function cardArt(L) {
  const pics = L.card ? L.card.pics || (L.card.pic ? [L.card.pic] : []) : [];
  if (!pics.length) return "";
  return `<div class="ls-art${pics.length > 1 ? " multi" : ""}${L.card.fit === "cover" ? " cover" : ""}" aria-hidden="true">${pics.map((src) => `<img src="${esc(src)}" alt="" width="320" height="240" decoding="async"${L.card.pos ? ` style="object-position:${esc(L.card.pos)}"` : ""}>`).join("")}</div>`;
}

// ---------------- the pages ----------------
function lessonPage(data, i) {
  const { config, lessons } = data, L = lessons[i], p = L.page, url = urlOf(config, L), track = TRACKS[L.track];
  const play = `/learn#lesson-${L.id}`, steps = forRecruit(L), qs = quizzes(L), terms = termsOf(data, L), next = nextOf(L);
  const acts = steps.filter((s) => s.type === "interactive").map((s) => ACTIVITIES[s.kind]);
  const reads = steps.filter((s) => s.type === "read").map((s) => [].concat(T(s.html)).join("\n"));
  const prev = lessons[i - 1], after = lessons[i + 1];
  const blog = data.posts.filter((b) => [].concat((b.try && b.try.lesson) || []).includes(L.id));
  const stds = standardsOf(data, L);
  const body = `<article class="hp-in bl-post ls">
  <nav class="bl-crumb" aria-label="Breadcrumb"><a href="/lessons/">Lessons</a> <span aria-hidden="true">›</span> <a href="/lessons/#${esc(L.track)}">${esc(track)}</a></nav>
  <div class="ls-head">
    <div class="ls-title"><h1>${esc(p.title)}</h1>
    <p class="bl-by">A free ${L.minutes}-minute lesson · Grades 5 to 8 · ${esc(T(L.title))}${L.core ? "" : " · Side lesson"}</p></div>
    ${cardArt(L)}
  </div>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(p.answer)}</p></div>
  <p class="ls-play"><a class="btn big" href="${play}" data-tip="Opens this lesson with its simulator and quiz. Free, no sign-up.">Start the interactive lesson</a><span>Free · no sign-up · works on Chromebooks</span></p>
  <div class="bl-body ls-body">
${reads.map((h) => `    <section class="ls-card">\n${h}\n    </section>`).join("\n")}
  </div>
${acts.map((a) => `  <section class="ls-act" aria-label="Try it">
    <p class="hp-kicker">Try it in the lesson</p><h2>${esc(a.name)}</h2><p>${esc(a.about)}</p>
    <a class="btn" href="${play}" data-tip="Opens the lesson. &quot;${esc(a.name)}&quot; is one of its steps.">Try it now</a>
  </section>`).join("\n")}
  <section class="ls-quiz" aria-labelledby="quiz-h"><h2 id="quiz-h">Check yourself</h2>
${qs.map((q, k) => `    <div class="ls-q">
      <h3>${k + 1}. ${esc(q.q)}</h3>
      <ol class="ls-opts">${q.options.map((o, j) => `<li><b>${LETTERS[j]}</b> ${esc(o)}</li>`).join("")}</ol>
      <details><summary data-tip="Shows the right answer and why.">Show the answer</summary><p><b>${LETTERS[q.answer]}. ${esc(q.right)}.</b> ${esc(q.explain)}</p></details>
    </div>`).join("\n")}
  </section>
${terms.length ? `  <section class="ls-words" aria-labelledby="words-h"><h2 id="words-h">Key words</h2>
    <dl>${terms.map((t) => `<div><dt>${esc(t.term)}</dt><dd>${esc(t.def)}</dd></div>`).join("")}</dl>
  </section>` : ""}
  <aside class="bl-try" aria-label="Then play"><p class="hp-kicker">Then play</p><div class="bl-tries">
    <a class="bl-tryitem" href="${play}" data-tip="${esc("Lesson: " + T(L.title))}"><span class="k">Lesson</span><b>${esc(T(L.title))}</b><span class="a">${esc(T(L.about))}</span></a>
    <a class="bl-tryitem" href="${esc(next.href)}" data-tip="${esc(next.kind + ": " + next.name)}"><span class="k">${next.kind}</span><b>${esc(next.name)}</b>${next.about ? `<span class="a">${esc(next.about)}</span>` : ""}</a>
  </div></aside>
  <section class="ls-teach" aria-labelledby="teach-h"><h2 id="teach-h">Teaching this lesson</h2>
    <ul>
      <li>About ${L.minutes} minutes, in any browser: Chromebooks, tablets and phones. No accounts or downloads.</li>
      <li>Students can do it on their own, or you can present it live: <a href="/host">host a class</a>, choose Present a lesson, and students answer the quiz on their devices while the board shows how the class answered.</li>
      <li>Every lesson has three reading levels: Cadet (grades 1 to 3), Recruit (4 to 8) and Operative (9 to 12). This page shows the Recruit words.</li>
      <li>${L.next.mission ? `It ends with a mission in the game: students predict what will happen, test it, and the game explains the result.` : `It ends with a link to try the idea in the games.`}</li>
${stds.length ? `      <li>Standards: ${stds.map((s) => `<b>${esc(s.set)} ${esc(s.code)}</b> (${esc(s.text)})`).join("; ")}. <a href="/curriculum#standards">See the standards for every lesson</a>.</li>\n` : ""}      <li>Planning a unit? The <a href="/curriculum">free curriculum page</a> shows every lesson, how a class period runs and what you see as the teacher.</li>
    </ul>
  </section>
  <nav class="ls-pn" aria-label="More lessons">${prev ? `<a href="/lessons/${prev.page.slug}" rel="prev"><span>Previous lesson</span>${esc(prev.page.title)}</a>` : "<span></span>"}${after ? `<a href="/lessons/${after.page.slug}" rel="next"><span>Next lesson</span>${esc(after.page.title)}</a>` : ""}</nav>
${blog.length ? `  <section class="ls-blog" aria-labelledby="blog-h"><h2 id="blog-h">Read more on the blog</h2><ul>${blog.map((b) => `<li><a href="/blog/${esc(b.slug)}">${esc(b.title)}</a></li>`).join("")}</ul></section>` : ""}
</article>`;
  const author = { "@type": "Person", name: config.author.name, url: `${config.site}/#about`, jobTitle: config.author.role };
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "LearningResource", "@id": `${url}#lesson`, name: p.title, alternateName: T(L.title), description: p.summary, abstract: p.answer, url, inLanguage: "en",
      learningResourceType: "Lesson", educationalLevel: "Grades 5 to 8", timeRequired: `PT${L.minutes}M`, isAccessibleForFree: true, about: track,
      teaches: terms.map((t) => t.term), audience: { "@type": "EducationalAudience", educationalRole: "student" },
      ...(stds.length ? { educationalAlignment: stds.map((s) => ({ "@type": "AlignmentObject", alignmentType: "educationalSubject", educationalFramework: s.set, targetName: s.code, targetDescription: s.text })) } : {}),
      author, publisher: { "@id": `${config.site}/#org` }, isPartOf: { "@id": `${config.site}/lessons/#list` },
      hasPart: { "@type": "Quiz", name: `Check yourself: ${T(L.title)}`, hasPart: qs.map((q) => ({ "@type": "Question", eduQuestionType: "Multiple choice", text: q.q,
        suggestedAnswer: q.options.filter((_, j) => j !== q.answer).map((o) => ({ "@type": "Answer", text: o })),
        acceptedAnswer: { "@type": "Answer", text: q.right, answerExplanation: { "@type": "Comment", text: q.explain } } })) } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Lessons", item: `${config.site}/lessons/` },
      { "@type": "ListItem", position: 2, name: p.title, item: url }] },
    org(config)] };
  return page(config, { title: `${p.title} | Circuit Rebels`, ogTitle: p.title, description: p.summary, canonical: url, ogImage: `${config.site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, here: "learn", page: "lessons", css: ["/css/lessons.css"] });
}
const INDEX = {
  title: "Free robotics lessons for middle school",
  answer: (n) => `Circuit Rebels has ${n} free lessons on how robots sense, think and act: sensors, motors and gears, robot arms, forces and flight, if-then rules and more. Each takes about 5 minutes in a browser, has a simulator and a quiz, and ends in a game challenge. No accounts, no downloads, no kits.`,
  summary: "Free 5-minute robotics lessons for grades 5 to 8: sensors, motors, gears, robot arms, forces and if-then rules, each with a simulator, a quiz and a game.",
};
function indexPage(data) {
  const { config, lessons } = data, url = `${config.site}/lessons/`;
  const groups = Object.keys(TRACKS).map((t) => ({ t, list: lessons.filter((L) => L.track === t) })).filter((g) => g.list.length);
  groups.sort((a, b) => lessons.indexOf(a.list[0]) - lessons.indexOf(b.list[0])); // in the order the lessons come
  const body = `<div class="hp-in bl-post ls ls-index">
  <h1>${esc(INDEX.title)}</h1>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(INDEX.answer(lessons.length))}</p></div>
  <p class="ls-play"><a class="btn big" href="/learn" data-tip="Opens the lessons, grouped by the story's chapters, with your progress.">Open the interactive lessons</a><a class="btn big ghost" href="/host" data-tip="Opens the teacher's board with a join code.">Host a class</a></p>
  <p class="ls-teacher">Teachers: the <a href="/curriculum">free curriculum page</a> shows how a class period runs, what you see as the teacher, and the standards each lesson connects to.</p>
${groups.map((g) => `  <section class="ls-group" id="${g.t}" aria-labelledby="h-${g.t}"><h2 class="bl-h" id="h-${g.t}">${esc(TRACKS[g.t])}</h2>
    <div class="ls-list">${g.list.map((L) => `<a class="ls-item" href="/lessons/${L.page.slug}">${cardArt(L)}<span class="k">${esc(T(L.title))} · ${L.minutes} min${L.core ? "" : " · side lesson"}</span><b>${esc(L.page.title)}</b><span class="a">${esc(L.page.summary)}</span></a>`).join("")}</div>
  </section>`).join("\n")}
</div>`;
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": `${url}#page`, name: INDEX.title, description: INDEX.summary, url, inLanguage: "en", publisher: { "@id": `${config.site}/#org` },
      mainEntity: { "@type": "ItemList", "@id": `${url}#list`, numberOfItems: lessons.length,
        itemListElement: lessons.map((L, k) => ({ "@type": "ListItem", position: k + 1, url: urlOf(config, L), name: L.page.title })) } },
    org(config)] };
  return page(config, { title: `${INDEX.title} | Circuit Rebels`, description: INDEX.summary, canonical: url, ogImage: `${config.site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, here: "learn", page: "lessons", css: ["/css/lessons.css"] });
}

// every page, as { "": index, slug: page }, and the list the sitemap and llms.txt use
function render(data = load()) {
  const problems = check(data), pages = {};
  if (!problems.length) {
    pages[""] = indexPage(data);
    data.lessons.forEach((L, i) => { pages[L.page.slug] = lessonPage(data, i); });
  }
  return { pages, problems, config: data.config, list: problems.length ? [] : data.lessons.map((L) => ({ id: L.id, slug: L.page.slug, title: L.page.title, summary: L.page.summary, url: urlOf(data.config, L) })) };
}

// the routes: /lessons -> /lessons/, /lessons/ the list, /lessons/<slug> a lesson; anything else falls through to a 404.
// `keep` holds the pages from start (on Render: the files only change with a deploy); off, every request rereads them.
function mount({ app, stamp = (h) => h, keep = true }) {
  let built = null;
  const get = () => {
    if (keep && built) return built;
    const r = render();
    if (r.problems.length) console.warn("Lesson library problems, so /lessons is off:\n  " + r.problems.join("\n  "));
    const out = {}; for (const [k, v] of Object.entries(r.pages)) out[k] = stamp(v);
    return (built = out);
  };
  if (keep) get();
  // Express matches "/lessons" with or without the last slash, so the path itself picks the page (one address each)
  app.get(["/lessons", "/lessons/:slug"], (req, res, next) => {
    if (req.path === "/lessons") return res.redirect(301, "/lessons/");
    const slug = req.params.slug || "", pages = get(), html = Object.prototype.hasOwnProperty.call(pages, slug) ? pages[slug] : null;
    if (html == null) return next();
    if (slug && req.path.endsWith("/")) return res.redirect(301, `/lessons/${slug}`);
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
}

module.exports = { load, check, render, mount, nextOf, standardsOf, T, ACTIVITIES, TRACKS, INDEX };
