// The frame every readable page shares (the blog and the lesson library): the head with its share tags and JSON-LD, the
// home page's navbar, the "Try it with your students" band and the footer. The navbar and footer copy the home page's
// (public/index.html): keep them in step when either changes. No dependencies, so the server can use it too.
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ld = (o) => `<script type="application/ld+json">\n${JSON.stringify(o, null, 2).replace(/</g, "\\u003c")}\n</script>`;

// config is content/blog/blog.json (site, name, facts, author)
function org(config) {
  return { "@type": "Organization", "@id": `${config.site}/#org`, name: "Circuit Rebels", url: `${config.site}/`, logo: `${config.site}/img/logo.svg`, email: "hello@circuitrebels.org", description: config.facts,
    founder: { "@type": "Person", name: config.author.name },
    sameAs: ["https://www.linkedin.com/company/circuit-rebels/", "https://www.facebook.com/circuitrebels1", "https://www.instagram.com/circuitrebels/", "https://www.youtube.com/@CircuitRebels"] };
}
// o: title, description, canonical, ogImage, ogAlt, jsonld, body, and optionally ogType, ogTitle, extraHead, here
// ("blog" or "learn": that navbar link is marked as this page), page (body data-page), css (extra stylesheets), scripts
// (page scripts, loaded at the end of the body), year
function page(config, o) {
  o.year = o.year || (config.latest || "2026").slice(0, 4); // from the newest post, so the output doesn't change with the clock
  const cur = (k) => (o.here === k ? ' aria-current="page"' : "");
  return `<!doctype html>
<html lang="en" class="hp-html">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${o.canonical}">
<meta property="og:type" content="${o.ogType || "website"}">
<meta property="og:site_name" content="Circuit Rebels">
<meta property="og:url" content="${o.canonical}">
<meta property="og:title" content="${esc(o.ogTitle || o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:image" content="${o.ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(o.ogAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#1b1a1e">
${o.extraHead || ""}<link rel="icon" href="/img/logo.svg">
<link rel="alternate" type="application/rss+xml" title="${esc(config.name)}" href="/blog/feed.xml">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;700&family=Barlow+Semi+Condensed:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/home.css">
<link rel="stylesheet" href="/css/blog.css">
${(o.css || []).map((c) => `<link rel="stylesheet" href="${c}">\n`).join("")}${ld(o.jsonld)}
</head>
<body data-page="${o.page || "blog"}" class="hp">
<a class="hp-skip" href="#main">Skip to the page</a>
<header class="hp-nav">
  <div class="hp-in hp-nav-in">
    <a class="hp-brand" href="/"><img src="/img/logo.svg" width="36" height="36" alt="">Circuit Rebels</a>
    <nav class="hp-links" aria-label="Site">
      <a href="/map" data-tip="The Neo Harbor story map: play the story's missions, episode by episode.">Story</a>
      <a href="/learn"${cur("learn")} data-tip="Short lessons you can do on your own. Each one has something to try.">Learn</a>
      <a href="/#games" data-tip="Bot Arena, Robot Racer, the Flying Car Lab and the Power Lab.">Games</a>
      <a href="/#schools" data-tip="For teachers and program leaders: how it runs in class, hosting a game, and the spring pilot.">For Schools</a>
      <a href="/blog/"${cur("blog")} data-tip="Articles for teachers about how robots sense, think and act, and how to teach it.">Blog</a>
      <a href="/#about" data-tip="Who makes Circuit Rebels, and how to reach us.">About</a>
    </nav>
    <a class="btn" href="/#joinform" data-tip="Type the code from your teacher's board to join the class game.">Join a game</a>
  </div>
</header>
<main id="main" class="bl">
${o.body}
</main>
<section class="bl-cta" aria-label="Try Circuit Rebels">
  <div class="hp-in">
    <div><p class="hp-kicker">Free for every class</p><h2>Try it with your students</h2><p class="hp-soft">${esc(config.facts)}</p></div>
    <div class="bl-ctabtns"><a class="btn big" href="/host" data-tip="Opens the teacher's board with a join code.">Host a class</a><a class="btn big ghost" href="/learn" data-tip="Open the free lessons. Each one takes about 5 minutes.">See the lessons</a></div>
  </div>
</section>
<footer class="hp-foot" id="about">
  <div class="hp-in">
    <div class="hp-footcols">
      <div>
        <b>Circuit Rebels</b>
        <p>Circuit Rebels is a free, browser-based robotics program for grades 5 to 8. It is made in New York City by Duron Epps, a CUNY York College alumnus who teaches robotics on Saturdays.</p>
        <p><a href="mailto:hello@circuitrebels.org" data-tip="Opens an email to hello@circuitrebels.org.">hello@circuitrebels.org</a></p>
      </div>
      <div>
        <h3>Play</h3>
        <a href="/#joinform">Join a game</a>
        <a href="/host">Host a game</a>
        <a href="/games/">All games</a>
        <a href="/practice">Bot Arena</a>
        <a href="/race">Robot Racer</a>
        <a href="/lab">Flying Car Lab</a>
        <a href="/power">Power Lab</a>
      </div>
      <div>
        <h3>Learn</h3>
        <a href="/learn">Lessons</a>
        <a href="/lessons/">Lesson library</a>
        <a href="/tools/">Free calculators</a>
        <a href="/blog/">Blog</a>
        <a href="/map">Story map</a>
        <a href="/tour">The trailer</a>
      </div>
      <div>
        <h3>Schools</h3>
        <a href="/#schools">For schools</a>
        <a href="/curriculum">Free curriculum</a>
        <a href="/#pilot">Founding Programs</a>
        <a href="/host">Host on the board</a>
        <a href="/privacy">Privacy policy</a>
      </div>
      <div>
        <h3>Follow</h3>
        <a href="https://www.linkedin.com/company/circuit-rebels/" target="_blank" rel="noopener" data-tip="Follow Circuit Rebels on LinkedIn. Opens in a new tab.">LinkedIn</a>
        <a href="https://www.facebook.com/circuitrebels1" target="_blank" rel="noopener" data-tip="Follow Circuit Rebels on Facebook. Opens in a new tab.">Facebook</a>
        <a href="https://www.instagram.com/circuitrebels/" target="_blank" rel="noopener" data-tip="Follow Circuit Rebels on Instagram. Opens in a new tab.">Instagram</a>
        <a href="https://www.youtube.com/@CircuitRebels" target="_blank" rel="noopener" data-tip="Watch the Circuit Rebels episodes and Shorts on YouTube. Opens in a new tab.">YouTube</a>
        <a href="/blog/feed.xml" data-tip="New posts in your feed reader (RSS).">RSS feed</a>
      </div>
    </div>
    <div class="hp-fine">
      <span>© ${o.year} Circuit Rebels. Made in New York City.</span>
      <span>Story mode and the new labs are in development and may change before launch.</span>
    </div>
  </div>
</footer>
${(o.scripts || []).map((src) => `<script src="${src}"></script>\n`).join("")}<script src="/js/tips.js"></script>
</body>
</html>
`;
}
module.exports = { esc, ld, org, page };
