// The privacy policy (PRIV-1) at /privacy: what Circuit Rebels collects, where it goes and how long it stays, in plain words
// for teachers, parents and school privacy officers, with a short version for students. Every sentence is a claim about the
// code, like part tips: test/privacy.test.js checks the saved progress list against accounts.js's KEYS, the account tables
// against db.js, the sign-in cookie and its lengths, how long a class game lasts, and that every outside service a page loads
// is named here. Change the words, and change UPDATED. Made on the server in the shared frame, like the curriculum page.
const Lessons = require("./lessonpages.js");
const { esc, org, page } = require("./siteshell.js");

const UPDATED = "2026-12-20"; // the effective date, shown at the top and in the markup
const TITLE = "Privacy policy";
const SUMMARY = "How Circuit Rebels handles student and teacher information: no ads, no tracking, no student emails, and names saved only with optional class accounts.";
const MAIL = `<a href="mailto:hello@circuitrebels.org" data-tip="Opens an email to hello@circuitrebels.org.">hello@circuitrebels.org</a>`;

// what a class account saves for each student, in plain words; keys are accounts.js's KEYS (the test keeps them in step)
const SAVED = [
  { keys: ["learn-progress"], what: "the lessons they finished and their quiz scores" },
  { keys: ["fcl-stars", "fcl-design", "fcl-mission"], what: "their Flying Car Lab stars, their current flying car design and mission" },
  { keys: ["rba-challenges", "rba-ch-rules"], what: "their Brain Challenge results and the if-then rules they wrote for them" },
  { keys: ["race-bests"], what: "their best Robot Racer lap on each track, with the car's setup and the keys pressed during the lap, so the time can be checked" },
  { keys: ["race-look", "race-setup", "race-track"], what: "their race car's paint, setup and last track" },
  { keys: ["ba-bot", "rba-bot", "ba-bot-new", "rba-bot-new"], what: "the robots they built for class games and Practice mode" },
  { keys: ["cr-record"], what: "the story mission steps and rewards they reached, and when" },
  { keys: ["cr-missions"], what: "for each game mission: how many tries, whether their first prediction was right, and whether they met the goal" },
  { keys: ["cr-tier"], what: "their reading level" },
  { keys: ["cr-sprint"], what: "their Speed Run best times" },
];

// outside services the site's pages load or run on; hosts are what the test looks for in the pages
const SERVICES = [
  { name: "Render", hosts: [], what: "runs our server, where class games live in memory, and stores the class accounts database." },
  { name: "Cloudflare", hosts: [], what: "sits in front of the site to make it fast and protect it. Every visit passes through it, including the visitor's IP address." },
  { name: "Google sign-in", hosts: ["accounts.google.com"], what: "lets teachers sign in with their Google account. It loads only on the teacher page. Students never sign in with Google." },
  { name: "Google Forms", hosts: ["docs.google.com"], what: "runs our interest form for schools and programs. It's linked from the home page and shown inside the preview page (/v2) and the trailer (/tour). What you type there goes to Google and to us." },
  { name: "YouTube", hosts: ["www.youtube-nocookie.com"], what: "plays Episode 0 on the home page, in YouTube's privacy-enhanced player, only after someone presses play. Nothing loads from YouTube before that. Student pages link to our videos; they never embed them." },
];

// the pages students use: the services page says these load nothing from Google or YouTube (the test checks them and their scripts)
const STUDENT_PAGES = ["play", "learn", "lab", "race", "practice", "map", "mission", "power", "repair", "archive", "echo", "login"];

const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
function check() {
  const problems = [];
  if (SUMMARY.length > 155) problems.push(`the privacy page's summary is ${SUMMARY.length} characters (up to 155)`);
  for (const s of SAVED) if (words(s.what) < 3) problems.push(`the privacy page says too little about ${s.keys.join(", ")}`);
  return problems;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function render() {
  const problems = check();
  if (problems.length) return { html: null, problems };
  const config = Lessons.load().config, url = `${config.site}/privacy`;
  const date = `${MONTHS[+UPDATED.slice(5, 7) - 1]} ${+UPDATED.slice(8, 10)}, ${UPDATED.slice(0, 4)}`;
  const toc = [["short", "The short version"], ["students", "For students"], ["collect", "What we collect, and when"], ["cookies", "Cookies and browser storage"],
    ["services", "Services we use"], ["use", "How we use information"], ["keep", "How long we keep it"], ["coppa", "Students under 13 (COPPA)"],
    ["schools", "Schools: FERPA and New York"], ["security", "Keeping it safe"], ["choices", "Your choices"], ["changes", "Changes to this policy"], ["contact", "Contact us"]];
  const sec = (id, body) => `  <section class="ls-group bl-body" aria-labelledby="${id}-h"><h2 class="bl-h" id="${id}-h">${esc(toc.find((t) => t[0] === id)[1])}</h2>\n${body}\n  </section>`;
  const body = `<article class="hp-in bl-post ls pv">
  <nav class="bl-crumb" aria-label="Breadcrumb"><a href="/#schools">For schools</a> <span aria-hidden="true">›</span> Privacy</nav>
  <h1>${esc(TITLE)}</h1>
  <p class="bl-by">For teachers, parents and schools · Effective ${date}</p>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>Circuit Rebels has no ads and no tracking. Students never need an email address. In a class game, a student's first name or nickname stays only in the game's memory. Names and progress are saved only when a teacher turns on class accounts, and we never sell or share them.</p></div>

  <nav class="bl-body pv-toc" aria-label="On this page"><p><b>On this page</b></p><ul>
${toc.map(([id, t]) => `    <li><a href="#${id}-h">${esc(t)}</a></li>`).join("\n")}
  </ul></nav>

${sec("short", `    <ul>
      <li>No ads, and no analytics or tracking scripts on any page.</li>
      <li>Students never need an email address, a phone number or a password they type.</li>
      <li>Anyone can play without an account. Progress saves in the browser on the device being used.</li>
      <li>In a class game, a student types a first name or a nickname. It stays only in the game's memory on our server and is never written to a database.</li>
      <li>If a teacher turns on class accounts, we save the student names the teacher adds and each student's progress, so it follows them to any device and the teacher can see it.</li>
      <li>We never sell student information, never use it for ads or marketing, and never use it to train AI.</li>
      <li>Teachers can remove a student, a class or their whole account at any time, and that deletes the saved progress with it.</li>
    </ul>`)}

${sec("students", `    <ul>
      <li>You never need an email to play.</li>
      <li>Use your first name or a nickname. Don't type your last name, address, phone number or school into a name box.</li>
      <li>Chat in class games is ready-made messages only. Nobody can type messages to you, and you can't type messages to them.</li>
      <li>Your progress saves on the computer you're using. If your teacher made you a class account, it saves there too, and your teacher can see it.</li>
      <li>Your recruit picture and call sign never leave your device.</li>
      <li>We never show you ads.</li>
    </ul>`)}

${sec("collect", `    <h3>Playing on your own</h3>
    <p>Lessons, games and the story work without an account. Progress, robots, cars, settings, your recruit picture and call sign are saved in the browser's own storage on that device. They aren't sent to us, and we can't see them.</p>
    <p>While a page is open, it tells our server which page it is and a number (for example, which lesson), so the home page can show how many people are playing. That's page names and numbers only, never anything typed.</p>

    <h3>Class games</h3>
    <p>A teacher opens a class game on the board, and students join with its code and a first name or nickname. While the game runs, our server keeps in memory each student's name and color, the robot or car they build, their predictions, quiz answers, race laps and mission tries, their points, and which page of the site they're on, so the teacher's board can show it. Names show on the board, and with points and lap times on students' devices, during the game. Chat is ready-made messages only, and reactions are anonymous.</p>
    <p>None of this is written to a database. A game is cleared from memory after 6 hours with nothing happening, and whenever our server restarts. The student's device keeps a game pass in its browser, so they can rejoin after a refresh.</p>

    <h3>Class accounts (optional)</h3>
    <p>Teachers who want progress saved between classes can turn on class accounts at <a href="/teacher">the teacher page</a>.</p>
    <ul>
      <li><b>Teachers</b> sign in with Google. We keep the teacher's name, email address and Google account ID. We don't get the Google password, and we don't keep the profile picture.</li>
      <li><b>Classes:</b> the class name the teacher types and its class code.</li>
      <li><b>Students:</b> the name the teacher adds (we ask for a first name and last initial, like Maya R.), a picture password (three pictures, which the teacher can see and print on login cards), and the day the student last signed in.</li>
      <li><b>Progress</b>, saved when a signed-in student plays: ${SAVED.map((s) => esc(s.what)).join("; ")}.</li>
    </ul>
    <p>On the site, only the student's own teacher can see a class: on the teacher page, and in a spreadsheet the teacher can download. Students can't see each other's saved progress, and the class list a student sees when signing in shows names, never pictures. We look at stored information only to run and fix the site, or when a school or teacher asks us to.</p>

    <h3>Emails and forms</h3>
    <p>If you email us, we keep your email so we can answer it. Our interest form is a Google Form for adults at schools and programs (see Services we use). The site itself never sends email.</p>`)}

${sec("cookies", `    <p>We set one cookie, <b>ba_sid</b>, and only when a teacher or student signs in to class accounts. It holds a random sign-in code; our server keeps only a scrambled copy (a hash) of it. Page scripts can't read it. It lasts 14 days for teachers and 12 hours for students (one school day), and signing out ends it.</p>
    <p>We don't use advertising or tracking cookies, and there are no analytics on the site. Pages also save progress and settings in the browser's own storage on the device, as described above. Google's sign-in on the teacher page may set Google's own cookies.</p>`)}

${sec("services", `    <p>These companies help run the site. They receive technical information such as IP addresses because that's how a web page reaches you, and they handle it under their own privacy policies. We don't give any of them student names or progress, except Render, which stores the class accounts database for us.</p>
    <ul>
${SERVICES.map((s) => `      <li><b>${esc(s.name)}</b> ${esc(s.what)}</li>`).join("\n")}
    </ul>
    <p>The pages students use (class games, lessons, the story, the labs and the student sign-in) load nothing from Google or YouTube. Our fonts come from our own site.</p>
    <p>Read-along uses the browser's own voices. Some browsers send the words to their maker's servers to speak them; read-along only ever reads our lessons and stories, never anything a student types.</p>
    <p>We don't use ad networks, analytics services, social media trackers, or AI services that receive student information.</p>`)}

${sec("use", `    <p>We use information only to run the lessons, games and class games, to show teachers their own students' progress, to keep the site working and safe (for example, slowing down someone guessing class codes), and to answer emails.</p>
    <p>We never sell or rent it, never use it for ads or marketing, never build profiles of students for anything outside school, and never use it to train AI.</p>`)}

${sec("keep", `    <ul>
      <li><b>Class games:</b> in memory only, until the game is cleared (after 6 hours with nothing happening) or our server restarts.</li>
      <li><b>Sign-ins:</b> 14 days for teachers and 12 hours for students, or until they sign out.</li>
      <li><b>Class accounts:</b> until the teacher removes the student, deletes the class or deletes their account.</li>
      <li><b>Wrong tries:</b> counts of wrong class codes and wrong picture passwords, kept in memory for a few minutes to stop guessing. They include the IP address, and they're never written to a database.</li>
      <li><b>On a device:</b> until the browser's data for the site is cleared. Signing out of a class account clears its progress from that device.</li>
      <li><b>Emails:</b> as long as we need them to help you.</li>
    </ul>`)}

${sec("coppa", `    <p>Circuit Rebels is made for students, and many of them are under 13. The U.S. Children's Online Privacy Protection Act (COPPA) protects their personal information.</p>
    <ul>
      <li>Without class accounts, we don't ask students for personal information. A class game asks for a first name or nickname, keeps it only in memory, and drops it when the game is cleared. Chat is ready-made messages only, so students can't type personal information to each other.</li>
      <li>Class accounts are set up by teachers, for school. When a school uses class accounts with students under 13, the school gives consent on the parents' behalf, as the Federal Trade Commission's COPPA guidance allows when the information is used only for school. We use it only to give that school Circuit Rebels, and for nothing else.</li>
      <li>Parents can ask their child's teacher or school to see the information, delete it, or stop it being collected. Parents can also email us at ${MAIL}; we'll check the request with the school.</li>
    </ul>`)}

${sec("schools", `    <ul>
      <li>Student information in class accounts belongs to the school or program. We handle it as the school's service provider: under the school's control, only to provide Circuit Rebels, and never shared with anyone except the services above that run the site for us.</li>
      <li>We never sell student information or use it for marketing or advertising.</li>
      <li><b>Schools in New York:</b> before your students use class accounts, we'll sign your school's or district's data privacy agreement, including its Parents' Bill of Rights for Data Privacy and Security under Education Law 2-d. Email ${MAIL} to start.</li>
    </ul>`)}

${sec("security", `    <ul>
      <li>The whole site uses HTTPS.</li>
      <li>Sign-in codes are random, kept in a cookie page scripts can't read, and stored on our server only as a hash.</li>
      <li>A teacher can see only their own classes.</li>
      <li>Wrong class codes and wrong picture passwords are limited, to stop guessing.</li>
      <li>Picture passwords are stored so teachers can see and print them. They keep classmates from signing in as each other; they aren't strong security, which is one reason class accounts hold only a name and progress.</li>
      <li>If we learn that someone got into student information without permission, we'll tell the affected schools and teachers as soon as we can, and as the law requires.</li>
    </ul>`)}

${sec("choices", `    <ul>
      <li><b>Play without an account.</b> Everything works without one.</li>
      <li><b>Teachers:</b> on the teacher page you can remove a student (their progress is deleted with them), delete a class (its students and progress are deleted with it), give a student new pictures (which signs them out everywhere), or press Delete my account under your classes, which deletes your account, every class, every student and all their progress, and signs your students out.</li>
      <li><b>On a device:</b> clearing the browser's data for circuitrebels.org removes the progress saved there.</li>
      <li><b>Anyone</b> can email ${MAIL} to ask what we have about them or their child, to correct it, or to delete it.</li>
    </ul>`)}

${sec("changes", `    <p>When we change this policy, we'll update this page and the date at the top. If a change affects how we use student information, we'll email teachers who have class accounts before it takes effect.</p>`)}

${sec("contact", `    <p>Questions, requests or concerns: ${MAIL}. Circuit Rebels is made in New York City by Duron Epps.</p>`)}
</article>`;
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", "@id": `${url}#page`, name: `${TITLE}: Circuit Rebels`, description: SUMMARY, url, inLanguage: "en", datePublished: UPDATED, dateModified: UPDATED,
      about: { "@id": `${config.site}/#org` }, publisher: { "@id": `${config.site}/#org` },
      breadcrumb: { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "For schools", item: `${config.site}/#schools` },
        { "@type": "ListItem", position: 2, name: "Privacy", item: url }] } },
    org(config)] };
  const html = page(config, { title: `${TITLE} | Circuit Rebels`, ogTitle: `Circuit Rebels ${TITLE.toLowerCase()}`, description: SUMMARY, canonical: url, ogImage: `${config.site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "privacy", css: ["/css/lessons.css"] });
  return { html, problems, url };
}

// /privacy is the one address (/privacy/ goes there). keep: built once at start (on Render); off: every request rereads.
function mount({ app, stamp = (h) => h, keep = true }) {
  let built = null;
  const get = () => {
    if (keep && built !== null) return built;
    const r = render();
    if (r.problems.length) console.warn("Privacy page problems, so /privacy is off:\n  " + r.problems.join("\n  "));
    return (built = r.html ? stamp(r.html) : "");
  };
  if (keep) get();
  app.get("/privacy", (req, res, next) => {
    if (req.path !== "/privacy") return res.redirect(301, "/privacy");
    const html = get();
    if (!html) return next();
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
}

module.exports = { render, mount, check, SAVED, SERVICES, STUDENT_PAGES, UPDATED, TITLE, SUMMARY };
