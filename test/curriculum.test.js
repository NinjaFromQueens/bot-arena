// The teacher page (lib/curriculum.js, SEO-3): /curriculum lists every lesson with its game, counts from the files, shows
// the standards the lesson files list, keeps its visible questions and answers the same as its FAQ markup, is linked from
// the home page, the shared footer, the lesson library, the sitemap and llms.txt, and has one address.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const express = require("express");
const Cur = require("../lib/curriculum.js");
const Lessons = require("../lib/lessonpages.js");
const { esc } = require("../lib/siteshell.js");
const PUB = path.join(__dirname, "../public");
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((m) => JSON.parse(m[1]));

// 1. the page, from the real files
const data = Cur.load(), r = Cur.render(data), html = r.html;
assert.deepStrictEqual(r.problems, [], "the curriculum page has problems:\n  " + r.problems.join("\n  "));
assert(!/undefined|\[object Object\]|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "nothing undefined on the page");
assert(html.includes(`<h1>${esc(Cur.TITLE)}</h1>`) && html.includes(`<title>${esc(Cur.TITLE)} | Circuit Rebels</title>`), "the title is the heading and the page title");
assert(html.includes('<link rel="canonical" href="https://circuitrebels.org/curriculum">'), "its canonical address");
assert(html.includes(`<meta name="description" content="${esc(Cur.SUMMARY)}">`), "the summary is the description");
const n = data.lessons.length;
assert(html.includes(esc(Cur.answer(n))) && html.indexOf("bl-answer") < html.indexOf("What students learn"), "the quick answer, with the lesson count, comes first");
for (const L of data.lessons) {
  assert(html.includes(`<a href="/lessons/${L.page.slug}">${esc(Lessons.T(L.title))}</a>`), `links lesson ${L.id}'s page`);
  assert(html.includes(`href="${esc(Lessons.nextOf(L).href)}"`), `links lesson ${L.id}'s game`);
}
const core = data.lessons.filter((L) => L.core).length;
assert(html.includes(`${n} lessons of about 5 minutes each: ${core} core lessons and ${n - core} side lessons`), "the counts come from the lesson files");
assert(html.includes(`has ${data.episode.missions} missions ready today`), "the first episode's missions are counted from its file");

// the standards: every code a lesson lists is in the table with its lessons, and in the markup
const used = [...new Set(data.lessons.flatMap((L) => L.standards))];
assert(used.length > 0, "some lessons list standards");
for (const code of used) {
  const s = data.standards[code], row = html.match(new RegExp(`<tr><td><b>${s.set} ${code}</b>[\\s\\S]*?</tr>`));
  assert(row, `the standards table has ${s.set} ${code}`);
  for (const L of data.lessons.filter((L) => L.standards.includes(code))) assert(row[0].includes(`/lessons/${L.page.slug}"`), `${code}'s row links lesson ${L.id}`);
}
const graph = lds(html)[0]["@graph"], course = graph.find((g) => g["@type"] === "Course");
assert(course && course.name === Cur.TITLE && course.isAccessibleForFree === true && course.hasPart.length === n, "Course markup with every lesson");
assert.deepStrictEqual(course.educationalAlignment.map((a) => a.targetName).sort(), used.slice().sort(), "the markup's standards match the table");
// the visible questions and answers match the FAQ markup word for word
const faqLd = graph.find((g) => g["@type"] === "FAQPage").mainEntity, faqSec = html.slice(html.indexOf('class="bl-faq"'), html.indexOf("</section>", html.indexOf('class="bl-faq"')));
const shown = [...faqSec.matchAll(/<h3>([\s\S]*?)<\/h3>\n\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2]]);
assert.deepStrictEqual(shown, faqLd.map((q) => [esc(q.name), esc(q.acceptedAnswer.text)]), "the visible questions and answers match the FAQ markup");
assert(faqLd.length >= 3 && faqLd.length <= 6, "3 to 6 questions");
// the six ways to run a class are the board's lobby cards, with their pictures
const host = fs.readFileSync(path.join(PUB, "host.html"), "utf8");
for (const pic of [...html.matchAll(/src="\/img\/host\/([a-z]+)\.webp"/g)].map((m) => m[1])) assert(host.includes(`data-art="${pic}"`), `the board's lobby has the ${pic} card`);

// 2. the checks catch mistakes
const bad = Cur.load();
bad.lessons[0].standards = ["NO-SUCH-1"];
assert(Cur.check(bad).join("\n").includes('"NO-SUCH-1" isn\'t in public/data/standards.json'), "a lesson's unknown standard is caught");
const none = Cur.load(); none.lessons.forEach((L) => { L.standards = []; });
assert(Cur.check(none).join("\n").includes("standards table would be empty"), "an empty standards table is caught");

// 3. linked from the home page, the shared footer, the lesson library, the sitemap and llms.txt (npm run blog writes it)
const home = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
assert(home.includes('href="/curriculum"') && home.includes('href="/curriculum#standards"'), "the home page links the page and its standards");
assert(html.includes('<a href="/curriculum">Free curriculum</a>'), "the shared footer links it");
const lib = Lessons.render();
assert(lib.pages[""].includes('href="/curriculum"'), "the lesson library's list links it");
for (const L of data.lessons.filter((L) => L.standards.length)) assert(lib.pages[L.page.slug].includes(`${data.standards[L.standards[0]].set} ${L.standards[0]}</b>`), `lesson ${L.id}'s page shows its standards`);
assert(fs.readFileSync(path.join(PUB, "sitemap.xml"), "utf8").includes("<loc>https://circuitrebels.org/curriculum</loc>"), "the sitemap lists it");
assert(fs.readFileSync(path.join(PUB, "llms.txt"), "utf8").includes("](https://circuitrebels.org/curriculum)"), "llms.txt lists it (run npm run blog)");

// 4. the route: one address
(async () => {
  const app = express();
  Cur.mount({ app, stamp: (h) => h.replace(/(\/css\/lessons\.css)/, "$1?v=test"), keep: true });
  app.use((_req, res) => res.status(404).send("no"));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const get = (p) => fetch(base + p, { redirect: "manual" });
    let res = await get("/curriculum");
    assert.strictEqual(res.status, 200, "the page");
    assert(/text\/html/.test(res.headers.get("content-type")) && res.headers.get("cache-control") === "no-cache", "sent as a page, no-cache");
    assert((await res.text()).includes("/css/lessons.css?v=test"), "its stylesheet is stamped with the version");
    res = await get("/curriculum/");
    assert.strictEqual(res.status, 301); assert.strictEqual(new URL(res.headers.get("location"), base).pathname, "/curriculum", "a last slash goes to the one address");
    assert.strictEqual((await get("/curriculum/x")).status, 404, "nothing under it");
  } finally { server.close(); }
  console.log(`Curriculum page tests passed (${n} lessons, ${used.length} standards)`);
})().catch((e) => { console.error(e); process.exit(1); });
