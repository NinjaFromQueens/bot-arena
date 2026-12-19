// The teacher page (SEO-3, docs/seo-content-plan.md): "Free robotics curriculum for middle school (no kits needed)" at
// /curriculum. One page for the teacher searches (free robotics curriculum, robotics lesson plans, robotics for middle
// school, virtual robotics), and the link outreach emails send teachers to. Made on the server like the lesson library:
// the lesson tables, counts and links come from the lesson and episode files, so they're never out of date. The rest is
// teacher copy; every claim in it must stay true to the code, like part tips.
const fs = require("fs");
const path = require("path");
const Lessons = require("./lessonpages.js");
const { esc, org, page } = require("./siteshell.js");

const PUB = path.join(__dirname, "..", "public");
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(PUB, rel), "utf8"));
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
const UPDATED = "2026-12-12"; // change it with the page's words (shown as the month, and in the markup)
const TITLE = "Free robotics curriculum for middle school (no kits needed)";
const SUMMARY = "A free robotics curriculum for grades 5 to 8 with no kits needed: 5-minute lessons, simulators, quizzes and class games that run on Chromebooks.";
const answer = (n) => `Circuit Rebels is a free robotics curriculum for grades 5 to 8 that runs in a web browser, so no robot kits are needed. It has ${n} five-minute lessons on sensors, motors, robot arms, forces, electricity and if-then rules, each with a simulator and a quiz, plus class games where students predict, test and explain what happened.`;

// the board's lobby cards (public/host.html), in its order, with its pictures
const WAYS = [
  { pic: "story", name: "Story mission", about: "Run today's mission: the briefing, the lesson, practice, the mission and the reward. Every student's screen follows yours." },
  { pic: "arena", name: "Robot tournament", about: "Students build robots, and the robots battle on the board one match at a time while the class predicts each winner." },
  { pic: "race", name: "Race Day", about: "A Robot Racer Grand Prix. The whole class races at once on their own devices while the board shows it like TV." },
  { pic: "lab", name: "Flying Car challenge", about: "Everyone designs a flying car for one mission, and you replay the designs on the board, ranked." },
  { pic: "speed", name: "Speed Run", about: "A math race on real Flying Car Lab numbers, with the worked answer after each problem. Wrong answers never cost points." },
  { pic: "lesson", name: "Present a lesson", about: "Teach a lesson on the board. Its quiz questions pop up on every student's device as a class poll." },
];
const FAQ = (n) => [
  { q: "Do I need robot kits?", a: "No. Every robot, sensor and motor is simulated in the browser, so students build and test on Chromebooks, laptops, tablets or phones. If you do have kits, the lessons cover the same sensors and motors students will meet on a real robot." },
  { q: "Is it really free?", a: "Yes. Today's lessons and games are free, with nothing to install and no ads." },
  { q: "What grades is it for?", a: "It's written for grades 5 to 8. Every lesson also has a Cadet level for grades 1 to 3 and an Operative level for grades 9 to 12, and you can set one level for the whole class." },
  { q: "How much class time does it take?", a: `Each of the ${n} lessons takes about 5 minutes. A story mission, with its briefing, lesson, practice, mission and reward, fills one class period.` },
  { q: "Do students need accounts or email addresses?", a: "No. Students join a class game with a code and a first name or nickname. Class accounts are optional, for saving progress, and students sign in with a picture password, not an email." },
  { q: "Can I see how my students are doing?", a: "Yes. During a class game the board shows how many students predicted right on the first try, met each mission's goal and changed one thing at a time. With class accounts you also get a progress table you can download as a spreadsheet." },
];

function load() {
  const data = Lessons.load();
  const ep = readJSON(`data/episodes/${readJSON("data/episodes/index.json")[0]}.json`); // the first episode, ready today
  return { ...data, episode: { title: Lessons.T(ep.title), missions: ep.missions.filter((m) => m.core !== false).length } };
}

function check(data) {
  const problems = [...Lessons.check(data)]; // includes every lesson's standards being in standards.json
  if (TITLE.length > 70) problems.push(`the curriculum page's title is ${TITLE.length} characters (up to 70)`);
  if (SUMMARY.length > 155) problems.push(`the curriculum page's summary is ${SUMMARY.length} characters (up to 155)`);
  const aw = words(answer(data.lessons.length)); if (aw < 40 || aw > 60) problems.push(`the curriculum page's quick answer is ${aw} words (40-60)`);
  if (!data.lessons.some((L) => (L.standards || []).length)) problems.push("no lesson lists a standard, so the curriculum page's standards table would be empty");
  for (const w of WAYS) if (!fs.existsSync(path.join(PUB, `img/host/${w.pic}.webp`))) problems.push(`the curriculum page's picture img/host/${w.pic}.webp is missing`);
  return problems;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function render(data = load()) {
  const problems = check(data);
  if (problems.length) return { html: null, problems };
  const { config, lessons, episode } = data, url = `${config.site}/curriculum`, n = lessons.length, faq = FAQ(n);
  const core = lessons.filter((L) => L.core).length;
  // one row per standard some lesson lists, in standards.json's order, with the lessons that list it
  const stds = Object.entries(data.standards).map(([code, s]) => ({ code, ...s, lessons: lessons.filter((L) => (L.standards || []).includes(code)) })).filter((s) => s.lessons.length);
  const groups = Object.keys(Lessons.TRACKS).map((t) => ({ t, list: lessons.filter((L) => L.track === t) })).filter((g) => g.list.length);
  groups.sort((a, b) => lessons.indexOf(a.list[0]) - lessons.indexOf(b.list[0])); // in the order the lessons come, like /lessons/
  const lessonLink = (L) => `<a href="/lessons/${L.page.slug}">${esc(Lessons.T(L.title))}</a>`;
  const updated = `${MONTHS[+UPDATED.slice(5, 7) - 1]} ${UPDATED.slice(0, 4)}`;
  const body = `<article class="hp-in bl-post ls cu">
  <nav class="bl-crumb" aria-label="Breadcrumb"><a href="/#schools">For schools</a> <span aria-hidden="true">›</span> Curriculum</nav>
  <h1>${esc(TITLE)}</h1>
  <p class="bl-by">For teachers and program leaders · Grades 5 to 8 · Updated ${updated}</p>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(answer(n))}</p></div>
  <p class="ls-play"><a class="btn big" href="/lessons/" data-tip="Every lesson as a page you can read: the words, the quiz with its answers and the key words.">See every lesson</a><a class="btn big ghost" href="/host" data-tip="Opens the teacher's board with a join code.">Host a class</a></p>

  <section class="ls-group ls-words" aria-labelledby="glance-h"><h2 class="bl-h" id="glance-h">At a glance</h2>
    <dl>
      <div><dt>Grades</dt><dd>5 to 8, with easier and harder reading levels for grades 1 to 3 and 9 to 12.</dd></div>
      <div><dt>Cost</dt><dd>Free. Nothing to install, and no ads.</dd></div>
      <div><dt>What you need</dt><dd>Chromebooks, laptops, tablets or phones, and a projector or board. No robot kits.</dd></div>
      <div><dt>Lessons</dt><dd>${n} lessons of about 5 minutes each: ${core} core lessons and ${n - core} side lessons.</dd></div>
      <div><dt>Topics</dt><dd>${esc(groups.map((g) => Lessons.TRACKS[g.t]).join(", "))}.</dd></div>
      <div><dt>Class time</dt><dd>One story mission per class period, or a class game for part of one.</dd></div>
      <div><dt>Student accounts</dt><dd>Not needed. Optional class accounts save progress between classes.</dd></div>
      <div><dt>What you see</dt><dd>Who predicted right on the first try, who met the goal, and who changed one thing at a time.</dd></div>
    </dl>
  </section>

  <section class="ls-group" aria-labelledby="learn-h"><h2 class="bl-h" id="learn-h">What students learn</h2>
    <p>Each lesson teaches one idea in about 5 minutes, with a simulator to try it and a short quiz. Then students use the idea in a game. Every lesson below has its own page with the full text and the quiz answers.</p>
${groups.map((g) => `    <h3 id="${g.t}">${esc(Lessons.TRACKS[g.t])}</h3>
    <div class="bl-body"><table class="cu-t3">
      <thead><tr><th scope="col">Lesson</th><th scope="col">What it teaches</th><th scope="col">Then students play</th></tr></thead>
      <tbody>${g.list.map((L) => { const nx = Lessons.nextOf(L); return `<tr><td>${lessonLink(L)}${L.core ? "" : " <small>(side lesson)</small>"}</td><td>${esc(Lessons.T(L.about))}</td><td><a href="${esc(nx.href)}">${esc(nx.name)}</a></td></tr>`; }).join("")}</tbody>
    </table></div>`).join("\n")}
  </section>

  <section class="ls-group bl-body" aria-labelledby="period-h"><h2 class="bl-h" id="period-h">How a class period runs</h2>
    <p>The lessons and games are tied together by a story. Students are new recruits in Neo Harbor, and each class period is one mission with five steps:</p>
    <ol>
      <li><b>Briefing.</b> A short story scene on the board sets up the problem.</li>
      <li><b>Discover.</b> A 5-minute lesson. Present it on the board, and its quiz questions pop up on every student's device.</li>
      <li><b>Build.</b> Students design on their own devices: which sensors, which gears, how many nozzles.</li>
      <li><b>Mission.</b> Students predict what will happen, run the test, and the game explains why it worked or didn't.</li>
      <li><b>Reward.</b> The class finishes the mission together, and the story moves on.</li>
    </ol>
    <p>You move the whole class from step to step from the board, and every student's screen follows. Episode 1, ${esc(episode.title)}, has ${episode.missions} missions ready today, and more episodes are coming. Students can also play the story on their own from the <a href="/map">story map</a>.</p>
    <p class="cu-note">Story mode includes a Christian faith thread: a sealed church, memories of Christmas and Easter, and one character's search for why people believed. Today's lessons and games don't include it. <a href="mailto:hello@circuitrebels.org">Ask us anything</a>.</p>
  </section>

  <section class="ls-group" aria-labelledby="ways-h"><h2 class="bl-h" id="ways-h">Six ways to run a class</h2>
    <p>Open the <a href="/host">teacher's board</a> on the projector. Students go to circuitrebels.org and type the code on the screen. Then pick what the class does today:</p>
    <div class="ls-list">${WAYS.map((w) => `<div class="ls-item"><div class="ls-art cover" aria-hidden="true"><img src="/img/host/${w.pic}.webp" alt="" width="640" height="360" loading="lazy" decoding="async"></div><b>${esc(w.name)}</b><span class="a">${esc(w.about)}</span></div>`).join("")}</div>
  </section>

  <section class="ls-group bl-body" aria-labelledby="loop-h"><h2 class="bl-h" id="loop-h">The learning loop: predict, test, explain, improve</h2>
    <p>Every mission works the same way, so students learn the habit along with the science:</p>
    <ol>
      <li><b>Predict.</b> Students commit to an answer before they test. Will this gear make it up the hill? Will the car clear the gap?</li>
      <li><b>Test.</b> The game runs it. Results come from tested physics models, so they're the same every time.</li>
      <li><b>Explain.</b> The game shows why it happened: what it found, a graph where it helps, and the key words.</li>
      <li><b>Improve.</b> Students get one tip to try next, and the game notices when they change one thing at a time.</li>
    </ol>
    <p>During a class game, the board adds up the class: how many predicted right on the first try, met the goal and changed one thing at a time. Names stay hidden until you choose Show names, so you can project it safely. With optional class accounts, you sign in with Google, add students by first name or nickname, print picture-password login cards, and see each student's progress in a table you can download as a spreadsheet.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="levels-h"><h2 class="bl-h" id="levels-h">Three reading levels, and read-along</h2>
    <p>Every lesson comes in three reading levels: Cadet (grades 1 to 3), Recruit (grades 4 to 8) and Operative (grades 9 to 12). Set one level for the whole class from the board, or let students choose their own. Read-along reads each lesson aloud, and you can switch it on for the whole class.</p>
  </section>

  <section class="ls-group" id="standards" aria-labelledby="std-h"><h2 class="bl-h" id="std-h">Where it fits in your standards</h2>
    <p>These lessons connect to the middle school NGSS and CSTA standards. Each lesson's own page lists its standards too.</p>
    <div class="bl-body"><table class="cu-t2">
      <thead><tr><th scope="col">Standard</th><th scope="col">Lessons</th></tr></thead>
      <tbody>${stds.map((s) => `<tr><td><b>${esc(s.set)} ${esc(s.code)}</b><small>${esc(s.text)}</small></td><td>${s.lessons.map(lessonLink).join(", ")}</td></tr>`).join("")}</tbody>
    </table></div>
  </section>

  <section class="ls-group bl-body" aria-labelledby="need-h"><h2 class="bl-h" id="need-h">What you need, and student privacy</h2>
    <ul>
      <li>Any device with a modern web browser: Chromebooks, laptops, tablets or phones. Nothing to install.</li>
      <li>A projector or board for the teacher's screen, if you run class games.</li>
      <li>No robot kits, no student emails and no photo uploads.</li>
    </ul>
    <p>Students join a class game with a code and a first name or nickname. In a class game, names are kept only in the game's memory and are gone when the game ends. If you turn on class accounts, the first names or nicknames you add are saved with each student's progress, so you can see it next time. Student data is never sold or shared, and there are no ads. <a href="/privacy">Read the privacy policy</a>.</p>
  </section>

  <section class="bl-faq" aria-labelledby="faq-h"><h2 id="faq-h">Questions and answers</h2>
${faq.map((x) => `    <h3>${esc(x.q)}</h3>\n    <p>${esc(x.a)}</p>`).join("\n")}
  </section>

  <aside class="bl-author" id="author"><img src="/img/logo.svg" width="56" height="56" alt=""><div><b>${esc(config.author.name)}</b><span>${esc(config.author.role)}</span><p>${esc(config.author.bio)}</p></div></aside>
</article>`;
  const author = { "@type": "Person", name: config.author.name, url: `${config.site}/#about`, jobTitle: config.author.role };
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Course", "@id": `${url}#course`, name: TITLE, description: SUMMARY, abstract: answer(n), url, inLanguage: "en", dateModified: UPDATED,
      educationalLevel: "Grades 5 to 8", isAccessibleForFree: true, audience: { "@type": "EducationalAudience", educationalRole: "teacher" },
      teaches: groups.map((g) => Lessons.TRACKS[g.t]), author, provider: { "@id": `${config.site}/#org` }, publisher: { "@id": `${config.site}/#org` },
      offers: [{ "@type": "Offer", category: "Free", price: 0, priceCurrency: "USD" }],
      hasCourseInstance: [{ "@type": "CourseInstance", courseMode: "Online", courseWorkload: `PT${lessons.reduce((m, L) => m + L.minutes, 0)}M` }],
      educationalAlignment: stds.map((s) => ({ "@type": "AlignmentObject", alignmentType: "educationalSubject", educationalFramework: s.set, targetName: s.code, targetDescription: s.text })),
      hasPart: lessons.map((L) => ({ "@type": "LearningResource", name: L.page.title, url: `${config.site}/lessons/${L.page.slug}`, timeRequired: `PT${L.minutes}M` })) },
    { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
    org(config)] };
  const html = page(config, { title: `${TITLE} | Circuit Rebels`, ogTitle: TITLE, description: SUMMARY, canonical: url, ogImage: `${config.site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "curriculum", css: ["/css/lessons.css"] });
  return { html, problems, faq, url };
}

// /curriculum is the one address (/curriculum/ goes there). keep: built once at start (on Render); off: every request rereads.
function mount({ app, stamp = (h) => h, keep = true }) {
  let built = null;
  const get = () => {
    if (keep && built !== null) return built;
    const r = render();
    if (r.problems.length) console.warn("Curriculum page problems, so /curriculum is off:\n  " + r.problems.join("\n  "));
    return (built = r.html ? stamp(r.html) : "");
  };
  if (keep) get();
  app.get("/curriculum", (req, res, next) => {
    if (req.path !== "/curriculum") return res.redirect(301, "/curriculum");
    const html = get();
    if (!html) return next();
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
}

module.exports = { load, check, render, mount, TITLE, SUMMARY, answer, UPDATED };
