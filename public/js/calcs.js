/*
 * The free calculators (SEO-5, /tools): the LED resistor and battery life tools' answers, as HTML. The server writes the
 * first answer into the page (so it reads with JavaScript off) and the browser rewrites it as people type, with the same
 * code. The math is power.js's (ledResistor, batteryLife), tested in test/tools.test.js. Every input is a number or a
 * choice from a fixed list, cleaned here before use.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./power.js"));
  else root.Calcs = factory(root.Power);
})(typeof self !== "undefined" ? self : this, function (Power) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const numOf = (s) => { const x = parseFloat(String(s == null ? "" : s).replace(/,/g, "")); return Number.isFinite(x) ? x : NaN; };
  // numbers as people write them: up to d decimals, no trailing zeros, commas from 1,000 up
  const num = (x, d = 2) => { const s = String(Number(x.toFixed(d))); const [a, b] = s.split("."); return (Math.abs(x) >= 1000 ? a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : a) + (b ? "." + b : ""); };
  const sig = (x, n = 3) => (x === 0 ? "0" : num(Number(x.toPrecision(n)), 6));
  const ohms = (r) => (r >= 1e6 ? `${num(r / 1e6)} MΩ` : r >= 1000 ? `${num(r / 1000)} kΩ` : `${num(r)} Ω`);
  const mA = (i) => `${num(i * 1000, 1)} mA`;
  const RATING_WORD = { 0.125: "1/8 W", 0.25: "1/4 W", 0.5: "1/2 W" };
  const rating = (w) => RATING_WORD[w] || `${w} W`;
  const plural = (n, w) => `${num(n, 0)} ${w}${Math.round(n) === 1 ? "" : "s"}`;
  function duration(h) {
    if (!Number.isFinite(h)) return "forever";
    const m = Math.round(h * 60);
    if (m < 60) return plural(m, "minute");
    if (h < 48) { const hh = Math.floor(m / 60), mm = m % 60; return plural(hh, "hour") + (mm ? ` ${plural(mm, "minute")}` : ""); }
    const H = Math.round(h), dd = Math.floor(H / 24), rest = H % 24;
    return plural(dd, "day") + (rest ? ` ${plural(rest, "hour")}` : "");
  }
  const fail = (text) => `<p class="tc-err" role="status">${esc(text)}</p>`;
  const row = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;

  // ---------------- LED resistor ----------------
  // The low end of each color's forward voltage range at 20 mA (Electronics Notes, "LED characteristics"), so the resistor
  // comes out a little bigger and the LED stays safe whatever its exact drop. White LEDs are blue ones with a coating.
  const COLORS = [
    { id: "red", n: "Red", vf: 1.6, hi: 2.0, fill: "#ff4d4d" },
    { id: "orange", n: "Orange", vf: 2.0, hi: 2.1, fill: "#ff9a3d" },
    { id: "yellow", n: "Yellow", vf: 2.1, hi: 2.2, fill: "#ffd84d" },
    { id: "green", n: "Green", vf: 1.9, hi: 4.0, fill: "#4ddc7a" },
    { id: "blue", n: "Blue", vf: 2.5, hi: 3.7, fill: "#4d8dff" },
    { id: "white", n: "White", vf: 2.5, hi: 3.7, fill: "#f4f1ff" },
  ];
  const LED_DEFAULTS = { v: "5", color: "red", vf: "1.6", ma: "20", n: "1" };
  const LIMITS = { v: [0.1, 100], vf: [0.5, 5], ma: [0.1, 1000], n: [1, 20] };
  function ledClean(raw) {
    const o = { ...LED_DEFAULTS, ...raw }, v = numOf(o.v), vf = numOf(o.vf), ma = numOf(o.ma), n = numOf(o.n);
    const color = COLORS.find((c) => c.id === o.color) || null;
    const bad = [["v", v, "the supply's volts"], ["vf", vf, "the LED's forward voltage"], ["ma", ma, "the current"], ["n", n, "how many LEDs"]]
      .find(([k, x]) => !(x >= LIMITS[k][0] && x <= LIMITS[k][1]) || (k === "n" && x !== Math.floor(x)));
    if (bad) {
      const [k, , what] = bad, [lo, hi] = LIMITS[k];
      return { error: k === "n" ? `Enter how many LEDs as a whole number from ${lo} to ${hi}.` : `Enter ${what} as a number from ${lo} to ${hi}.` };
    }
    return { v, vf, ma, n, color };
  }
  // the loop: the battery on the left, the resistor on top, the LED(s) on the right, the current coming back along the bottom
  function ledPicture(c, r) {
    const fill = (c.color || { fill: "#ff9a3d" }).fill, lit = r.ok;
    // the resistor: 12 px leads either side of a 72 px zigzag, from 120 to 216
    const zig = "M120 30 h12 l6 -9 l12 18 l12 -18 l12 18 l12 -18 l12 18 l6 -9 h12";
    return `<svg class="tc-pic" viewBox="-40 0 400 170" role="img" aria-label="${esc(`A loop: a ${num(c.v)} volt supply, ${r.ok ? `a ${ohms(r.r)} resistor` : "a resistor"} and ${c.n === 1 ? "an LED" : `${c.n} LEDs in a row`}${r.ok ? `, with ${mA(r.i)} flowing` : ""}.`)}">
  <g fill="none" stroke="#cfc8d6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M40 72 V30 H120 M216 30 H320 V64 M320 104 V140 H40 V98"/>
    <path d="${zig}" stroke="#ff9a3d"/>
  </g>
  <g stroke="#cfc8d6" stroke-width="3" stroke-linecap="round"><path d="M24 74 H56"/><path d="M32 96 H48" stroke-width="5"/></g>
  <text x="62" y="78" class="tc-pl">+</text>
  <text x="16" y="91" class="tc-pv" text-anchor="end">${esc(num(c.v))} V</text>
  <polygon points="306,68 334,68 320,96" fill="${lit ? fill : "#3a3540"}" stroke="#cfc8d6" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M304 100 H336" stroke="#cfc8d6" stroke-width="3" stroke-linecap="round"/>
  ${lit ? `<g stroke="${fill}" stroke-width="2.5" stroke-linecap="round"><path d="M342 70 l12 -10 M346 84 l12 -10"/></g>` : ""}
  ${c.n > 1 ? `<text x="276" y="88" class="tc-pv" text-anchor="end">× ${c.n}</text>` : ""}
  <text x="168" y="62" class="tc-pv" text-anchor="middle">${r.ok ? esc(ohms(r.r)) : "?"}</text>
  ${r.ok ? `<text x="180" y="162" class="tc-pi" text-anchor="middle">${esc(mA(r.i))}</text><path d="M214 140 h-26 m8 -6 l-8 6 l8 6" fill="none" stroke="#8fe3a8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
</svg>`;
  }
  function ledHtml(raw) {
    const c = ledClean(raw);
    if (c.error) return fail(c.error);
    const r = Power.ledResistor(c), leds = c.n === 1 ? "the LED" : `${c.n} LEDs in a row`;
    if (!r.ok) return `${ledPicture(c, r)}${fail(`${c.n === 1 ? `The LED drops ${num(c.vf)} V` : `${c.n} LEDs in a row drop ${num(r.drop)} V`}, and the supply's ${num(c.v)} V can't push past that, so nothing lights. Use a higher voltage${c.n > 1 ? " or fewer LEDs in a row" : ""}.`)}`;
    const drop = c.n === 1 ? `${num(c.vf)} V` : `${c.n} × ${num(c.vf)} V`;
    const heat = r.rating ? `${sig(r.resW)} W, so a ${rating(r.rating)} resistor has room to spare` : `${sig(r.resW)} W: a lot of heat for one resistor. Use a lower voltage, or a constant-current LED driver`;
    const dim = r.state !== "bright" ? `<p class="tc-note">That's a small current, so many LEDs will look dim. A lower resistor would be brighter, as long as it stays at or under your LED's rated current.</p>` : "";
    return `<p class="tc-big"><span>Use a</span> <b>${esc(ohms(r.r))}</b> <span>resistor</span></p>
${ledPicture(c, r)}
<dl class="tc-dl">
  ${row("Exact value", `${esc(ohms(r.exact))} = (${num(c.v)} V − ${drop}) ÷ ${num(c.ma, 1)} mA`)}
  ${row("Next standard size up", `${esc(ohms(r.r))}${r.r !== r.exact ? "" : " (an exact match)"}`)}
  ${row(`Current with ${esc(ohms(r.r))}`, `${esc(mA(r.i))}, at or under the ${num(c.ma, 1)} mA you asked for`)}
  ${row("Heat in the resistor", heat)}
  ${row("Power from the supply", `${sig(r.totalW)} W, of which ${leds} use${c.n === 1 ? "s" : ""} ${sig(r.ledW * c.n)} W`)}
</dl>${dim}`;
  }

  // ---------------- battery life ----------------
  const CAP_UNITS = ["mAh", "Ah", "Wh"], LOAD_UNITS = ["mA", "A", "W"];
  const BAT_DEFAULTS = { cap: "7", capUnit: "Ah", v: "12", load: "3", loadUnit: "W", usable: "100" };
  function batteryClean(raw) {
    const o = { ...BAT_DEFAULTS, ...raw }, cap = numOf(o.cap), v = numOf(o.v), load = numOf(o.load), usable = numOf(o.usable);
    const capUnit = CAP_UNITS.includes(o.capUnit) ? o.capUnit : "Ah", loadUnit = LOAD_UNITS.includes(o.loadUnit) ? o.loadUnit : "W";
    if (!(cap > 0 && cap <= 1e7)) return { error: "Enter the battery's capacity as a number above 0." };
    if (!(v > 0 && v <= 1000)) return { error: "Enter the battery's voltage as a number above 0." };
    if (!(load > 0 && load <= 1e7)) return { error: "Enter how much the device uses as a number above 0." };
    if (!(usable > 0 && usable <= 100)) return { error: "Enter the share you can use as a percent from 1 to 100." };
    return { cap, capUnit, v, load, loadUnit, usable };
  }
  function batteryHtml(raw) {
    const c = batteryClean(raw);
    if (c.error) return fail(c.error);
    const r = Power.batteryLife(c), amps = c.capUnit !== "Wh" && c.loadUnit !== "W";
    const energy = c.capUnit === "Wh" ? `${sig(r.wh)} Wh` : `${sig(r.wh)} Wh = ${num(c.v)} V × ${num(c.cap)} ${c.capUnit}`;
    const watts = c.loadUnit === "W" ? `${sig(r.watts)} W` : `${sig(r.watts)} W = ${num(c.v)} V × ${num(c.load)} ${c.loadUnit}`;
    const counted = c.usable < 100 ? row("Counted on", `${sig(r.usableWh)} Wh (${num(c.usable, 1)}% of ${sig(r.wh)} Wh)`) : "";
    // amps: amp-hours ÷ amps in matching units (Ah and A as typed, otherwise both in milli-)
    const big = c.capUnit === "Ah" && c.loadUnit === "A", k = (x, unit) => (big || unit.startsWith("m") ? x : x * 1000);
    const sum = amps ? `${num(k(c.cap, c.capUnit) * (c.usable / 100))} ${big ? "Ah" : "mAh"} ÷ ${num(k(c.load, c.loadUnit))} ${big ? "A" : "mA"} = ${sig(r.hours, 4)} hours`
      : `${sig(r.usableWh)} Wh ÷ ${sig(r.watts)} W = ${sig(r.hours, 4)} hours`;
    return `<p class="tc-big"><span>About</span> <b>${esc(duration(r.hours))}</b></p>
<dl class="tc-dl">
  ${row("Energy in the battery", energy)}${counted}
  ${row("The device uses", watts)}
  ${row("Battery life", sum)}
</dl>`;
  }

  // ---------------- the page (browser only) ----------------
  function mount() {
    const form = document.querySelector("form[data-calc]"), out = document.getElementById("calc-out");
    if (!form || !out) return;
    const html = form.dataset.calc === "led" ? ledHtml : batteryHtml, el = form.elements;
    const update = () => { out.innerHTML = html(Object.fromEntries(new FormData(form))); };
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", (e) => { e.preventDefault(); update(); });
    if (el.color) {
      el.color.addEventListener("change", () => { const c = COLORS.find((k) => k.id === el.color.value); if (c) el.vf.value = c.vf; update(); });
      el.vf.addEventListener("input", () => { const c = COLORS.find((k) => k.id === el.color.value); if (c && numOf(el.vf.value) !== c.vf) el.color.value = "custom"; });
    }
    for (const b of (form.closest(".tc-calc") || form).querySelectorAll("[data-fill]")) b.addEventListener("click", () => {
      for (const [k, v] of Object.entries(JSON.parse(b.dataset.fill))) if (el[k]) el[k].value = v;
      update();
    });
    update();
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount(); }

  return { COLORS, LED_DEFAULTS, BAT_DEFAULTS, CAP_UNITS, LOAD_UNITS, ledClean, ledHtml, batteryClean, batteryHtml, duration, ohms, mA, num, sig, rating };
});
