// The lesson library (lib/lessonpages.js): every lesson has a readable page with its words, quiz answers, key words and
// links into the lesson and its game; the list links them all; the sitemap lists them; the checks catch bad page data;
// and the server's routes give each page one address.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const express = require("express");
const Tier = require("../public/js/tiers.js");
const Lessons = require("../lib/lessonpages.js");
const Blog = require("../scripts/build-blog.js");
const { esc } = require("../lib/siteshell.js");
const PUB = path.join(__dirname, "../public");
const T = (v) => Tier.text(v, "recruit");
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((m) => JSON.parse(m[1]));

// 1. the real lessons: no problems, and a page for each
const data = Lessons.load(), r = Lessons.render(data);
assert.deepStrictEqual(r.problems, [], "the lesson pages have problems:\n  " + r.problems.join("\n  "));
assert.strictEqual(Object.keys(r.pages).length, data.lessons.length + 1, "a page per lesson, plus the list");
for (const L of data.lessons) {
  const p = L.page, html = r.pages[p.slug], at = `lesson ${L.id}`;
  assert(html, `${at} has a page`);
  assert(!/undefined|\[object Object\]|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), `${at}: nothing undefined on the page`);
  assert(html.includes(`<h1>${esc(p.title)}</h1>`) && html.includes(`<title>${esc(p.title)} | Circuit Rebels</title>`), `${at}: the title is the heading and the page title`);
  assert(html.includes(`<link rel="canonical" href="https://circuitrebels.org/lessons/${p.slug}">`), `${at}: its canonical address`);
  assert(html.includes(`<meta name="description" content="${esc(p.summary)}">`), `${at}: the summary is the description`);
  assert(html.indexOf("bl-answer") > 0 && html.indexOf("bl-answer") < html.indexOf("ls-body"), `${at}: the quick answer comes before the lesson`);
  assert(html.includes(esc(p.answer)), `${at}: the quick answer is on the page`);
  assert(html.includes(`href="/learn#lesson-${L.id}"`), `${at}: links into the interactive lesson`);
  const steps = L.steps.filter((s) => !s.only || s.only.includes("recruit"));
  for (const s of steps.filter((s) => s.type === "read")) assert(html.includes([].concat(T(s.html)).join("\n")), `${at}: every read card's words are on the page`);
  const quiz = steps.filter((s) => s.type === "quiz");
  for (const s of quiz) {
    const opts = T(s.options), right = opts[T(s.answer)];
    assert(html.includes(esc(T(s.q))), `${at}: the quiz question "${T(s.q)}" is on the page`);
    assert(html.includes(`. ${esc(right)}.</b> ${esc(T(s.explain))}`), `${at}: its answer and why are on the page`);
  }
  for (const g of data.glossary.filter((g) => g.lesson === L.id)) assert(html.includes(`<dt>${esc(g.term)}</dt><dd>${esc(T(g.def))}</dd>`), `${at}: the key word ${g.term} with its definition`);
  if (L.next.mission) {
    const m = JSON.parse(fs.readFileSync(path.join(PUB, `data/missions/${L.next.mission}.json`), "utf8"));
    assert(new RegExp(`href="/[a-z]+\\?mission=${L.next.mission}(#challenges)?"`).test(html), `${at}: links to its mission ${L.next.mission}`);
    assert(html.includes(esc(T(m.title))), `${at}: names its mission`);
  } else assert(html.includes(`href="${esc(L.next.href)}"`), `${at}: links to its next page`);
  const graph = lds(html)[0]["@graph"], lr = graph.find((g) => g["@type"] === "LearningResource");
  assert(lr && lr.name === p.title && lr.url === `https://circuitrebels.org/lessons/${p.slug}` && lr.isAccessibleForFree === true, `${at}: LearningResource markup`);
  assert.strictEqual(lr.hasPart.hasPart.length, quiz.length, `${at}: the quiz markup has every question`);
  assert(lr.hasPart.hasPart.every((q) => q.acceptedAnswer && q.acceptedAnswer.text), `${at}: every question's markup has its answer`);
  assert(graph.find((g) => g["@type"] === "BreadcrumbList"), `${at}: breadcrumb markup`);
}
// the list links every lesson, grouped by track
const list = r.pages[""];
assert(list.includes(`<h1>${esc(Lessons.INDEX.title)}</h1>`) && list.includes('<link rel="canonical" href="https://circuitrebels.org/lessons/">'), "the list has its heading and address");
for (const L of data.lessons) assert(list.includes(`href="/lessons/${L.page.slug}"`), `the list links ${L.id}`);
assert(list.includes(`has ${data.lessons.length} free lessons`), "the list counts the lessons from the files");
assert.strictEqual(lds(list)[0]["@graph"][0].mainEntity.itemListElement.length, data.lessons.length, "the list's markup has every lesson");

// 2. the sitemap and llms.txt list them (npm run blog writes both)
const sitemap = fs.readFileSync(path.join(PUB, "sitemap.xml"), "utf8").replace(/\r\n/g, "\n");
assert.strictEqual(sitemap, Blog.lessonsSitemapWith(r.config, r.list, sitemap), "sitemap.xml's lessons section is out of date: run npm run blog");
const llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
for (const l of r.list) assert(sitemap.includes(`<loc>${l.url}</loc>`) && llms.includes(`](${l.url})`), `the sitemap and llms.txt list ${l.slug}`);

// 3. the checks catch mistakes
const bad = Lessons.load(), [a, b, c] = bad.lessons;
Object.assign(a.page, { slug: "Not A Slug", title: "x".repeat(80), answer: "Too short.", summary: "y".repeat(200) });
b.page = { ...b.page, slug: c.page.slug };
delete bad.lessons[3].page;
bad.lessons[4].steps.push({ type: "interactive", kind: "nosuchsim" });
const found = Lessons.check(bad).join("\n");
for (const want of ["should be lowercase words", "page.title is 80 characters", "page.answer is 2 words", "page.summary is 200 characters", "is used twice", 'needs a "page"', '"nosuchsim"'])
  assert(found.includes(want), `the checks catch: ${want}`);

// 4. the routes: one address per page
(async () => {
  const app = express();
  Lessons.mount({ app, stamp: (h) => h.replace(/(\/css\/lessons\.css)/, "$1?v=test"), keep: true });
  app.use((_req, res) => res.status(404).send("no"));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const get = (p) => fetch(base + p, { redirect: "manual" });
    let res = await get("/lessons");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/lessons/", "/lessons goes to /lessons/");
    res = await get("/lessons/");
    assert.strictEqual(res.status, 200, "the list"); assert(/text\/html/.test(res.headers.get("content-type")) && res.headers.get("cache-control") === "no-cache", "sent as a page, no-cache");
    const slug = data.lessons[1].page.slug;
    res = await get(`/lessons/${slug}`);
    assert.strictEqual(res.status, 200, "a lesson"); assert((await res.text()).includes("/css/lessons.css?v=test"), "its stylesheet is stamped with the version");
    res = await get(`/lessons/${slug}/`);
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, `/lessons/${slug}`, "a last slash goes to the one address");
    for (const p of ["/lessons/no-such-lesson", "/lessons/constructor", "/lessons/__proto__"]) assert.strictEqual((await get(p)).status, 404, `${p} is a 404`);
  } finally { server.close(); }
  console.log(`Lesson library tests passed (${data.lessons.length} lesson pages and the list)`);
})().catch((e) => { console.error(e); process.exit(1); });
