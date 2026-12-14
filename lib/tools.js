// The free calculators (SEO-5, docs/seo-content-plan.md): an LED resistor calculator and a battery life calculator at
// /tools/<slug>, with the list at /tools/. "LED resistor calculator" and "battery life calculator" are searches for tools,
// and power.js already does the math (tested in test/power.test.js and test/tools.test.js). Made on the server like the
// lesson library: the first answer, the worked examples and the charts come from power.js through public/js/calcs.js, so
// the pages read with JavaScript off, and the same calcs.js updates the answer in the browser as people type. The words
// are claims like part tips: keep them true to power.js.
const Power = require("../public/js/power.js");
const Calcs = require("../public/js/calcs.js");
const Lessons = require("./lessonpages.js");
const { esc, org, page } = require("./siteshell.js");

const UPDATED = "2026-12-12"; // change it with the pages' words
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
const { num, sig, ohms, mA, duration, rating } = Calcs;
const v1 = (x) => x.toFixed(1); // forward voltages as the source writes them: 2.0 V, not 2 V
const tip = (s) => ` data-tip="${esc(s)}"`;
const SOURCE_LED = { name: "Electronics Notes, “LED characteristics”", url: "https://www.electronics-notes.com/info/data/semicond/leds-light-emitting-diodes/characteristics.php" };

const INDEX = {
  title: "Free robotics and electronics calculators",
  summary: "Free calculators for robotics and electronics classes: the resistor an LED needs and how long a battery lasts, each with the math worked out and explained.",
};

// ---------------- the LED resistor calculator ----------------
function led() {
  const d = Calcs.LED_DEFAULTS, ex = Power.ledResistor({ v: +d.v, vf: +d.vf, ma: +d.ma, n: 1 });
  const red = Calcs.COLORS[0];
  const eye = Power.PARTS.voltEye, eyeR = Power.ledResistor({ v: Power.VOLT_BATTERY, vf: eye.vf, ma: eye.imax * 1000, n: 1 });
  const bench = Power.RESISTORS.map((r) => Power.eye(r)), group = (st) => bench.filter((b) => b.state === st).map((b) => ohms(b.r));
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] || "none");
  const volts = [3.3, 5, 9, 12];
  const three = Power.ledResistor({ v: 12, vf: 2.1, ma: 20, n: 3 });
  const answer = `An LED needs a resistor of (supply volts − LED volts) ÷ current. For one red LED (${num(red.vf)} V, ${d.ma} mA) on ${d.v} V, that's (${d.v} − ${num(red.vf)}) ÷ ${num(+d.ma / 1000, 3)} = ${num(ex.exact)} Ω, so use the next standard size up: ${ohms(ex.r)}, which lets ${mA(ex.i)} through. Round up, never down, so the LED stays under its limit.`;
  const faq = [
    { q: "Why does an LED need a resistor?", a: "Once the voltage across an LED passes its forward voltage, the LED lets almost any current through. With nothing to limit it, the current shoots past the LED's limit and it burns out. The resistor takes the leftover volts and sets the current." },
    { q: "What if the answer isn't a standard resistor size?", a: "Use the next standard size up. A slightly bigger resistor lets slightly less current through, so the LED is a little dimmer and stays safe. Never round down: a smaller resistor pushes the LED past the current you planned." },
    { q: "Can several LEDs share one resistor?", a: "In a row (in series), yes: add up their forward voltages and subtract the total from the supply. The supply has to be bigger than all the drops together. Side by side (in parallel), give each LED its own resistor, because no two LEDs drop exactly the same voltage and one can end up taking most of the current." },
    { q: "What forward voltage should I use?", a: "The one on your LED's datasheet. Without it, the calculator's colors use the low end of each color's range at 20 mA. That gives a slightly bigger resistor, so the LED stays safe even if it drops a little more than the guess." },
    { q: "What wattage resistor do I need?", a: `The resistor turns its share of the power into heat: current × current × resistance. Pick one rated above that. The calculator suggests a rating with room for twice the heat. For one LED at 20 mA on 5 V, a 1/4 W resistor (the common size) is plenty for every color.` },
  ];
  const form = `<form class="tc-form" data-calc="led" autocomplete="off">
      <label>Supply voltage (V)<input name="v" type="number" inputmode="decimal" step="any" min="0.1" max="100" value="${d.v}"${tip("Your battery or power supply's volts. A USB port or an Arduino pin gives 5 V.")}></label>
      <div class="tc-chips" aria-label="Common supplies">${volts.map((v) => `<button type="button" class="tc-chip" data-fill='{"v":"${v}"}'${tip(`Fill in ${v} V.`)}>${v} V</button>`).join("")}</div>
      <label>LED color<select name="color"${tip("Picks a forward voltage for that color: the low end of its usual range, so the resistor comes out on the safe side.")}>${Calcs.COLORS.map((c) => `<option value="${c.id}"${c.id === d.color ? " selected" : ""}>${c.n} (${v1(c.vf)}–${v1(c.hi)} V)</option>`).join("")}<option value="custom">My own (type it below)</option></select></label>
      <label>LED forward voltage (V)<input name="vf" type="number" inputmode="decimal" step="any" min="0.5" max="5" value="${d.vf}"${tip("The volts the LED keeps for itself when it's on. Your LED's datasheet lists it as Vf.")}></label>
      <label>Current you want (mA)<input name="ma" type="number" inputmode="decimal" step="any" min="0.1" max="1000" value="${d.ma}"${tip("Stay at or under your LED's rated current (its datasheet says). Small indicator LEDs usually run at about 20 mA. Less current is dimmer.")}></label>
      <label>LEDs in a row<input name="n" type="number" inputmode="numeric" step="1" min="1" max="20" value="${d.n}"${tip("How many LEDs share this one resistor, one after another (in series). Their forward voltages add up.")}></label>
    </form>`;
  const body = `
  <section class="tc-calc" aria-labelledby="calc-h"><h2 class="bl-h" id="calc-h">Work out your resistor</h2>
    <div class="tc-grid">
    ${form}
    <div class="tc-out" id="calc-out" aria-live="polite">${Calcs.ledHtml(d)}</div>
    </div>
    <noscript><p class="tc-note">The calculator needs JavaScript to update. The example above and the charts below work without it.</p></noscript>
  </section>

  <section class="ls-group bl-body" aria-labelledby="how-h"><h2 class="bl-h" id="how-h">How the LED resistor formula works</h2>
    <p><b>An LED keeps a fixed voltage for itself.</b> That's its forward voltage: about ${v1(red.vf)} to ${v1(red.hi)} V for a red LED. Once the supply pushes past it, the LED lets almost any current through, and too much current burns it out in a moment.</p>
    <p><b>The resistor takes the rest.</b> Whatever the LED doesn't keep, the resistor gets: supply volts − forward voltage. Ohm's law (resistance = volts ÷ current) then gives its size:</p>
    <p class="tc-formula">resistor (Ω) = (supply volts − LED volts) ÷ current (amps)</p>
    <p>Current goes in amps, so 20 mA is 0.02 A. For one red LED on ${d.v} V: (${d.v} − ${num(red.vf)}) ÷ 0.02 = ${num(ex.exact)} Ω.</p>
    <p><b>Round up to a standard size.</b> Resistors come in fixed sizes. The common set is the E12 series: 10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68 and 82, then the same numbers times 10, 100, 1,000 and so on. ${num(ex.exact)} Ω isn't one, so use ${ohms(ex.r)}. It lets ${mA(ex.i)} through, a little under the plan, so the LED is safe.</p>
    <p><b>LEDs in a row add up.</b> With several LEDs in series, subtract all their drops: resistor = (supply − number of LEDs × LED volts) ÷ current. Three yellow LEDs (${num(2.1)} V each) on 12 V: (12 − 3 × ${num(2.1)}) ÷ 0.02 = ${num(three.exact)} Ω, so ${ohms(three.r)}. The supply must be bigger than all the drops together, or nothing lights.</p>
    <p><b>Watch the heat.</b> The resistor turns its share into heat: power = current × current × resistance. For the red LED on ${d.v} V that's ${sig(ex.resW)} W, so a ${rating(ex.rating)} resistor has room to spare.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="chart-h"><h2 class="bl-h" id="chart-h">LED resistor chart: one LED at 20 mA</h2>
    <p>The standard resistor for one LED at 20 mA, worked out with the calculator above.</p>
    <table class="tc-t">
      <thead><tr><th scope="col">LED color (forward voltage used)</th>${volts.map((v) => `<th scope="col">${v} V</th>`).join("")}</tr></thead>
      <tbody>${Calcs.COLORS.map((c) => `<tr><th scope="row">${c.n} (${v1(c.vf)} V)</th>${volts.map((v) => { const r = Power.ledResistor({ v, vf: c.vf, ma: 20, n: 1 }); return `<td>${r.ok ? ohms(r.r) : "won't light"}</td>`; }).join("")}</tr>`).join("")}</tbody>
    </table>
    <p>Each color uses the low end of its forward voltage range. If your LED drops more, the same resistor lets a little less current through: dimmer, and still safe.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="vf-h"><h2 class="bl-h" id="vf-h">LED forward voltage by color</h2>
    <table class="tc-t">
      <thead><tr><th scope="col">Color</th><th scope="col">Forward voltage at 20 mA</th><th scope="col">The calculator uses</th></tr></thead>
      <tbody>${Calcs.COLORS.map((c) => `<tr><th scope="row">${c.n}</th><td>${v1(c.vf)}–${v1(c.hi)} V${c.id === "white" ? " (as blue)" : ""}</td><td>${v1(c.vf)} V</td></tr>`).join("")}</tbody>
    </table>
    <p>Ranges from <a href="${SOURCE_LED.url}" rel="noopener">${esc(SOURCE_LED.name)}</a>, which also notes that indicator LEDs usually run at about 20 mA. Most white LEDs are blue LEDs with a yellow coating, so the calculator gives white blue's range. Green LEDs are made from different materials, which is why green's range is so wide. Your LED's datasheet beats any table.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="volt-h"><h2 class="bl-h" id="volt-h">Try it on Volt's eye</h2>
    <p>In the Circuit Rebels story, Volt the robot has a blue LED for an eye (${num(eye.vf)} V, ${num(eye.imax * 1000)} mA at most) on a ${Power.VOLT_BATTERY} V battery. The formula gives (${Power.VOLT_BATTERY} − ${num(eye.vf)}) ÷ 0.02 = ${num(eyeR.exact)} Ω, which is a standard size.</p>
    <p>In the <a href="/power?mission=pwr-bench-resistor">Power Lab</a>, which runs on the same model as this calculator, students try six resistors on a spare of Volt's eye. ${list(group("burnt"))} let too much current through and burn the LED out. ${list(group("bright"))} keep it safe and bright. ${list(group("dim"))} makes it dim, and ${list(group("tooDim"))} makes it too dim to see. The free lesson <a href="/lessons/volts-amps-ohms">Volts, amps and ohms</a> explains why.</p>
  </section>`;
  return { slug: "led-resistor-calculator", name: "LED resistor calculator", title: "LED resistor calculator: what size resistor does an LED need?",
    summary: "Free LED resistor calculator: enter your supply voltage, LED color and current to get the resistor size and its wattage, with the math worked out.",
    answer, faq, body, script: true, sources: [SOURCE_LED],
    about: "Find the resistor an LED needs from the supply voltage, the LED's color or forward voltage and the current, with the wattage and the math." };
}

// ---------------- the battery life calculator ----------------
function battery() {
  const d = Calcs.BAT_DEFAULTS, B = Power.BATTERIES, D = Power.DEVICES, small = B[0], bank = B[1];
  const ex = Power.batteryLife({ cap: +d.cap, capUnit: d.capUnit, v: +d.v, load: +d.load, loadUnit: d.loadUnit });
  const aa = Power.batteryLife({ cap: 2000, capUnit: "mAh", v: 1.5, load: 100, loadUnit: "mA" });
  const pack = Power.batteryLife({ cap: 10000, capUnit: "mAh", v: 3.7, load: 1, loadUnit: "W" });
  const two = Power.loadWatts({ lamp: 1, charger: 1 }), twoH = Power.runtime(Power.wh(bank), two);
  const T = Lessons.T;
  const answer = `Battery life in hours is the battery's watt-hours divided by the device's watts. Watt-hours are volts × amp-hours, so a ${small.v} V, ${small.ah} Ah battery holds ${num(ex.wh)} Wh and runs a ${num(+d.load)} W lamp for ${num(ex.hours)} hours. With both in amps, divide: 2,000 mAh ÷ 100 mA = ${num(aa.hours)} hours.`;
  const faq = [
    { q: "How do I work out how long a battery will last?", a: "Divide the battery's watt-hours by the device's watts. If the battery is rated in amp-hours, multiply by its volts first. If both the battery and the device are given in amps (mAh and mA), you can divide those directly." },
    { q: "What's the difference between mAh and Wh?", a: `Milliamp-hours count charge; watt-hours count energy, which is volts × amp-hours. Compare batteries with different voltages in watt-hours: a 10,000 mAh power bank at 3.7 V holds ${num(pack.wh)} Wh, less than a ${small.v} V, ${small.ah} Ah battery's ${num(ex.wh)} Wh, even though its number looks bigger.` },
    { q: "Why does my battery run out sooner than the calculator says?", a: "The math counts every last bit of the battery. Real batteries give less when they're cold, old or drained fast, and changing voltage (like a power bank turning its cells' 3.7 V into USB's 5 V) wastes some energy too. Lower the share you can count on to plan with a margin." },
    { q: "How do I work out battery life for several devices?", a: `Add up the watts of everything that's on at the same time, then divide the watt-hours by the total. A ${num(Power.wh(bank))} Wh battery running a ${D[0].w} W lamp and a ${D[2].w} W charger (${two} W) lasts about ${duration(twoH)}.` },
    { q: "Does a bigger battery always last longer?", a: `For the same device, more watt-hours last longer. But bigger batteries are heavier: in the Circuit Rebels Workshop, the ${num(Power.wh(B[0]))} Wh battery weighs ${B[0].kg} kg and the ${num(Power.wh(B[2]))} Wh pair weighs ${B[2].kg} kg, so a robot or a vehicle has to carry the difference.` },
  ];
  const fill = (o) => esc(JSON.stringify(o));
  // quick fills sit after the answer on a phone, so a tap shows its result right away (tools.css's grid places them)
  const fills = `<div class="tc-fills"><p>Try the Workshop's 12 V batteries and devices from the Circuit Rebels story:</p>
        <div class="tc-chips">${B.map((b) => `<button type="button" class="tc-chip" data-fill="${fill({ cap: b.ah, capUnit: "Ah", v: b.v })}"${tip(`Fill in ${T(b.n)}: ${b.v} V, ${b.ah} Ah.`)}>${esc(T(b.n))}</button>`).join("")}</div>
        <div class="tc-chips">${D.map((x) => `<button type="button" class="tc-chip" data-fill="${fill({ load: x.w, loadUnit: "W" })}"${tip(`Fill in the ${T(x.n).toLowerCase()}: ${x.w} W.`)}>${esc(T(x.n))} (${x.w} W)</button>`).join("")}</div>
      </div>`;
  const form = `<form class="tc-form" data-calc="battery" autocomplete="off">
      <label>Battery capacity<span class="tc-pair"><input name="cap" type="number" inputmode="decimal" step="any" min="0" value="${d.cap}"${tip("How much the battery holds. It's printed on the battery or its box, in mAh, Ah or Wh.")}><select name="capUnit" aria-label="Capacity unit"${tip("The unit printed on the battery: milliamp-hours, amp-hours or watt-hours.")}>${Calcs.CAP_UNITS.map((u) => `<option${u === d.capUnit ? " selected" : ""}>${u}</option>`).join("")}</select></span></label>
      <label>Battery voltage (V)<input name="v" type="number" inputmode="decimal" step="any" min="0" value="${d.v}"${tip("The battery's volts. It turns amps into watts, so it matters when the battery and the device use different units.")}></label>
      <label>The device uses<span class="tc-pair"><input name="load" type="number" inputmode="decimal" step="any" min="0" value="${d.load}"${tip("How much power the device draws, from its label or charger: milliamps, amps or watts. For several devices, add them up.")}><select name="loadUnit" aria-label="Load unit"${tip("The unit on the device's label: milliamps, amps or watts.")}>${Calcs.LOAD_UNITS.map((u) => `<option${u === d.loadUnit ? " selected" : ""}>${u}</option>`).join("")}</select></span></label>
      <label>Share you can count on (%)<input name="usable" type="number" inputmode="decimal" step="any" min="1" max="100" value="${d.usable}"${tip("100% counts every last bit of the battery. Set it lower to plan with a safety margin.")}></label>
    </form>`;
  const body = `
  <section class="tc-calc" aria-labelledby="calc-h"><h2 class="bl-h" id="calc-h">Work out your battery life</h2>
    <div class="tc-grid">
    ${form}
    <div class="tc-out" id="calc-out" aria-live="polite">${Calcs.batteryHtml(d)}</div>
    ${fills}
    </div>
    <noscript><p class="tc-note">The calculator needs JavaScript to update. The examples and the chart below work without it.</p></noscript>
  </section>

  <section class="ls-group bl-body" aria-labelledby="how-h"><h2 class="bl-h" id="how-h">How to work out battery life</h2>
    <p><b>Step 1: the energy in the battery.</b> Watt-hours (Wh) measure energy. If the battery shows amp-hours (Ah) or milliamp-hours (mAh), multiply by its volts: ${small.v} V × ${small.ah} Ah = ${num(ex.wh)} Wh. (1,000 mAh is 1 Ah.)</p>
    <p><b>Step 2: the power the device uses.</b> Watts (W) measure how fast it uses energy. If the label shows amps, multiply by the volts: 12 V × 0.25 A = 3 W.</p>
    <p><b>Step 3: divide.</b></p>
    <p class="tc-formula">battery life (hours) = watt-hours ÷ watts</p>
    <p>${num(ex.wh)} Wh ÷ ${num(+d.load)} W = ${num(ex.hours)} hours. <b>The shortcut:</b> if the battery is in mAh and the device in mA at the battery's voltage, the volts cancel, so 2,000 mAh ÷ 100 mA = ${num(aa.hours)} hours.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="mah-h"><h2 class="bl-h" id="mah-h">mAh or Wh: which number to compare?</h2>
    <p>A milliamp-hour number only means something next to its voltage. A 10,000 mAh power bank at 3.7 V holds 3.7 V × 10 Ah = ${num(pack.wh)} Wh. A ${small.v} V, ${small.ah} Ah battery (${num(small.ah * 1000)} mAh) holds ${num(ex.wh)} Wh. The power bank's number is bigger, but the ${small.v} V battery holds more than twice the energy. Compare batteries in watt-hours.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="real-h"><h2 class="bl-h" id="real-h">Why real batteries run out sooner</h2>
    <p>The math counts every last bit of the battery. Real ones give less:</p>
    <ul>
      <li><b>Cold.</b> Batteries give less in the cold.</li>
      <li><b>Age.</b> A battery holds less after many charges.</li>
      <li><b>Draining fast.</b> A big load gets less out of the same battery than a small one.</li>
      <li><b>Changing voltage.</b> A power bank turning its cells' 3.7 V into USB's 5 V wastes some energy as heat.</li>
    </ul>
    <p>To plan with a margin, lower the share you can count on in the calculator.</p>
  </section>

  <section class="ls-group bl-body" aria-labelledby="chart-h"><h2 class="bl-h" id="chart-h">How long the Workshop's batteries last</h2>
    <p>In the Circuit Rebels story, the rebels' Workshop runs on 12 V batteries. The <a href="/power?mission=pwr-bench-battery">Power Lab's battery bench</a> runs on the same model as this calculator and uses these numbers. The free lessons on <a href="/lessons/how-long-will-a-battery-last">batteries</a> and <a href="/lessons/watts-vs-watt-hours">watts vs watt-hours</a> teach the math.</p>
    <table class="tc-t">
      <thead><tr><th scope="col">Device</th>${B.map((b) => `<th scope="col">${esc(T(b.n))} (${num(Power.wh(b))}&nbsp;Wh, ${b.kg}&nbsp;kg)</th>`).join("")}</tr></thead>
      <tbody>${D.map((x) => `<tr><th scope="row">${esc(T(x.n))} (${x.w}&nbsp;W)</th>${B.map((b) => `<td>${duration(Power.runtime(Power.wh(b), x.w))}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  </section>`;
  return { slug: "battery-life-calculator", name: "Battery life calculator", title: "Battery life calculator: how long will a battery last?",
    summary: "Free battery life calculator: enter a battery in mAh, Ah or Wh and a device in mA, A or W to see how many hours it lasts, with the math shown.",
    answer, faq, body, script: true, sources: [],
    about: "How many hours a battery lasts, from its capacity in mAh, Ah or Wh and the device's draw in mA, A or W, with the math." };
}

const TOOLS = () => [led(), battery()];

function check(tools = TOOLS()) {
  const problems = [];
  for (const t of tools) {
    if (t.title.length > 70) problems.push(`${t.slug}: the title is ${t.title.length} characters (70 at most)`);
    if (t.summary.length > 155) problems.push(`${t.slug}: the summary is ${t.summary.length} characters (155 at most)`);
    const n = words(t.answer);
    if (n < 40 || n > 60) problems.push(`${t.slug}: the answer is ${n} words (40 to 60)`);
    if (t.faq.length < 3 || t.faq.length > 6) problems.push(`${t.slug}: ${t.faq.length} questions (3 to 6)`);
  }
  if (INDEX.summary.length > 155) problems.push(`the list's summary is over 155 characters`);
  return problems;
}

function render() {
  const { config } = Lessons.load(), tools = TOOLS(), problems = check(tools), site = config.site, base = `${site}/tools/`;
  const updated = `${MONTHS[+UPDATED.slice(5, 7) - 1]} ${UPDATED.slice(0, 4)}`;
  const author = { "@type": "Person", name: config.author.name, url: `${site}/#about`, jobTitle: config.author.role };
  const pages = {}, list = [];
  const authorBox = `<aside class="bl-author" id="author"><img src="/img/logo.svg" width="56" height="56" alt=""><div><b>${esc(config.author.name)}</b><span>${esc(config.author.role)}</span><p>${esc(config.author.bio)}</p></div></aside>`;
  for (const t of tools) {
    const url = base + t.slug, others = tools.filter((o) => o !== t);
    const body = `<article class="hp-in bl-post ls tc">
  <nav class="bl-crumb" aria-label="Breadcrumb"><a href="/tools/">Free calculators</a> <span aria-hidden="true">›</span> ${esc(t.name)}</nav>
  <h1>${esc(t.title)}</h1>
  <p class="bl-by">By ${esc(config.author.name)} · Updated ${updated}</p>
  <div class="bl-answer"><p class="hp-kicker">Quick answer</p><p>${esc(t.answer)}</p></div>
${t.body}

  <section class="bl-faq" aria-labelledby="faq-h"><h2 id="faq-h">Questions and answers</h2>
${t.faq.map((x) => `    <h3>${esc(x.q)}</h3>\n    <p>${esc(x.a)}</p>`).join("\n")}
  </section>

  <aside class="bl-try" aria-labelledby="try-h"><h2 id="try-h">Teach it with your class</h2>
    <div class="bl-trylist">
      <a class="bl-tryitem" href="/curriculum"${tip("The free robotics curriculum for grades 5 to 8: every lesson and its game.")}><span class="k">For teachers</span><b>The free curriculum</b><span class="a">Lessons, simulators and class games for grades 5 to 8. No kits needed.</span></a>
      <a class="bl-tryitem" href="/lessons/"${tip("Every lesson as a page you can read.")}><span class="k">Lessons</span><b>The lesson library</b><span class="a">Sensors, motors, robot arms, forces, electricity and if-then rules, about 5 minutes each.</span></a>
${others.map((o) => `      <a class="bl-tryitem" href="/tools/${o.slug}"${tip(o.about)}><span class="k">Free tool</span><b>${esc(o.name)}</b><span class="a">${esc(o.about)}</span></a>`).join("\n")}
    </div>
  </aside>
  ${authorBox}
</article>`;
    const jsonld = { "@context": "https://schema.org", "@graph": [
      { "@type": "WebApplication", "@id": `${url}#tool`, name: t.name, headline: t.title, description: t.summary, abstract: t.answer, url, inLanguage: "en", dateModified: UPDATED,
        applicationCategory: "EducationalApplication", operatingSystem: "Any (runs in a web browser)", isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD" }, author, publisher: { "@id": `${site}/#org` }, isPartOf: { "@id": `${base}#list` },
        ...(t.sources.length ? { citation: t.sources.map((s) => ({ "@type": "CreativeWork", name: s.name, url: s.url })) } : {}) },
      { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: t.faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Free calculators", item: base },
        { "@type": "ListItem", position: 2, name: t.name, item: url }] },
      org(config)] };
    pages[t.slug] = page(config, { title: `${t.title} | Circuit Rebels`, ogTitle: t.title, description: t.summary, canonical: url, ogImage: `${site}/img/home/share.jpg`,
      ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "tools", css: ["/css/lessons.css", "/css/tools.css"],
      scripts: t.script ? ["/js/power.js", "/js/calcs.js"] : [] });
    list.push({ slug: t.slug, title: t.title, name: t.name, url, summary: t.summary, faq: t.faq, answer: t.answer });
  }
  const body = `<article class="hp-in bl-post ls tc">
  <h1>${esc(INDEX.title)}</h1>
  <p class="bl-by">By ${esc(config.author.name)} · Updated ${updated}</p>
  <div class="bl-answer"><p class="hp-kicker">About these tools</p><p>${esc(INDEX.summary)} They run on the same tested model as the Circuit Rebels <a href="/power">Power Lab</a>, and they're free, with no sign-up.</p></div>
  <div class="ls-list">
${tools.map((t) => `    <a class="ls-item" href="/tools/${t.slug}"${tip(t.about)}><span class="k">Free tool</span><b>${esc(t.name)}</b><span class="a">${esc(t.about)}</span></a>`).join("\n")}
  </div>
  ${authorBox}
</article>`;
  const jsonld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": `${base}#list`, name: INDEX.title, description: INDEX.summary, url: base, inLanguage: "en", publisher: { "@id": `${site}/#org` },
      mainEntity: { "@type": "ItemList", itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: base + t.slug })) } },
    org(config)] };
  pages[""] = page(config, { title: `${INDEX.title} | Circuit Rebels`, ogTitle: INDEX.title, description: INDEX.summary, canonical: base, ogImage: `${site}/img/home/share.jpg`,
    ogAlt: "Neo Harbor at sunset: a white tower glows on an island in the bay.", jsonld, body, page: "tools", css: ["/css/lessons.css", "/css/tools.css"] });
  return { pages, list, problems };
}

// one address each: /tools/ for the list, /tools/<slug> for a tool. keep: built once at start (on Render); off: every request
function mount({ app, stamp = (h) => h, keep = true }) {
  let built = null;
  const get = () => {
    if (keep && built) return built;
    const r = render();
    if (r.problems.length) console.warn("Free calculator problems:\n  " + r.problems.join("\n  "));
    const out = {}; for (const [k, v] of Object.entries(r.pages)) out[k] = stamp(v);
    return (built = out);
  };
  if (keep) get();
  app.get(["/tools", "/tools/:slug"], (req, res, next) => {
    if (req.path === "/tools") return res.redirect(301, "/tools/");
    const slug = req.params.slug || "", pages = get(), html = Object.prototype.hasOwnProperty.call(pages, slug) ? pages[slug] : null;
    if (html == null) return next();
    if (slug && req.path.endsWith("/")) return res.redirect(301, `/tools/${slug}`);
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
}

module.exports = { render, check, mount, INDEX, UPDATED };
