#!/usr/bin/env node
// Layout guides for Bot Arena's master robot (KIT-0, docs/bot-arena-design-plan.md section 5).
// A kit unit (KU) is 1/100 of the robot's height, ground to the top of Volt's head; y goes up from the ground.
// Writes, per candidate: guide-<id>.png (labeled, for people) and ref-<id>.png (plain shapes, a picture model's layout
// reference). These numbers are starting points: the chosen candidate's measured numbers get frozen in
// public/assets/arena/kit.json. Needs Chrome to turn the SVG into PNG. Never used by the site or the tests.
//   node scripts/kit-guide.js [out dir]   (default ../bot-arena-v2/art-work/arena/kit-0)
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");

const CANDIDATES = {
  1: { name: "Chunky: a big Volt in a short, round tub, bold lines, few details",
    drive: [-38, 38, 26], wheel: 7, hull: [-42, 36, 20, 56, 15], rim: [-22, 14, 54, 58],
    volt: [-4, 78, 18, 22], eye: [8, 82, 7], antenna: [-6, 100, -9, 108, 4],
    sensor: [20, 32, 56, 66], shoulder: [30, 42], elbow: [46, 52], grip: [50, 68], head: [52, 92, 22, 12],
    plate: [-12, 38, 16, 12], flair: [-40, -28, 56, 70], battery: [-50, -42, 28, 48],
    armorFront: [32, 40, 26, 50], armorSide: [-34, 26, 21, 29] },
  2: { name: "Workshop: a smaller Volt in a longer, lower hull, more scrap detail",
    drive: [-46, 46, 24], wheel: 6, hull: [-50, 42, 18, 62, 12], rim: [-22, 12, 60, 64],
    volt: [-6, 82, 15, 18], eye: [4, 86, 6], antenna: [-8, 100, -10, 108, 3.5],
    sensor: [24, 36, 62, 72], shoulder: [36, 50], elbow: [52, 58], grip: [56, 72], head: [58, 94, 22, 12],
    plate: [-16, 42, 16, 12], flair: [-48, -36, 62, 76], battery: [-58, -50, 26, 48],
    armorFront: [38, 46, 24, 56], armorSide: [-42, 32, 19, 27] },
};

const C = { ink: "#26232b", steel: "#a7a198", steelDark: "#57534f", rubber: "#3a3836", paint: "#ff00ff", paintDark: "#b000b0",
  orange: "#f08a2c", teal: "#3f9a96", glass: "#36b6ff", bg: "#f4f2ee" };
const Y = (y) => -y;
const rect = (x0, x1, y0, y1, fill, r = 0, extra = "") =>
  `<rect x="${x0}" y="${Y(y1)}" width="${x1 - x0}" height="${y1 - y0}" rx="${r}" fill="${fill}" ${extra}/>`;

function robot(c, lw) {
  const s = (w) => `stroke="${C.ink}" stroke-width="${w}" stroke-linejoin="round"`;
  const [dx0, dx1, dh] = c.drive, [hx0, hx1, hy0, hy1, hr] = c.hull, out = [];
  out.push(rect(dx0, dx1, 0, dh, C.rubber, dh / 2, s(lw)));
  const n = Math.round((dx1 - dx0) / (c.wheel * 2.6));
  for (let i = 0; i < n; i++) {
    const x = dx0 + dh / 2 + i * ((dx1 - dx0 - dh) / (n - 1));
    out.push(`<circle cx="${x}" cy="${Y(dh / 2)}" r="${c.wheel}" fill="${C.steel}" ${s(lw * 0.6)}/>`);
  }
  const [bx, by, brx, bry] = c.volt, [ax0, ay0, ax1, ay1, br] = c.antenna;
  out.push(`<line x1="${ax0}" y1="${Y(ay0)}" x2="${ax1}" y2="${Y(ay1)}" stroke="${C.steelDark}" stroke-width="2.4"/>`);
  out.push(`<circle cx="${ax1}" cy="${Y(ay1 + br - 1)}" r="${br}" fill="${C.glass}" ${s(lw * 0.6)}/>`);
  out.push(`<ellipse cx="${bx}" cy="${Y(by)}" rx="${brx}" ry="${bry}" fill="${C.orange}" ${s(lw)}/>`);
  out.push(`<path d="M${bx - brx * 0.95} ${Y(by - 4)} Q${bx - brx * 0.3} ${Y(by + 2)} ${bx - brx * 0.1} ${Y(by - bry * 0.7)} L${bx - brx * 0.8} ${Y(by - bry * 0.6)} Z" fill="${C.teal}"/>`);
  const [ex, ey, er] = c.eye;
  out.push(`<circle cx="${ex}" cy="${Y(ey)}" r="${er + 1.6}" fill="${C.steelDark}" ${s(lw * 0.6)}/><circle cx="${ex}" cy="${Y(ey)}" r="${er}" fill="${C.glass}"/>`);
  out.push(rect(hx0, hx1, hy0, hy1, C.steel, hr, s(lw)));
  const mid = (hy0 + hy1) / 2 - 2;
  out.push(`<clipPath id="hc${c.id}">${rect(hx0, hx1, hy0, hy1, "#000", hr)}</clipPath>`);
  out.push(`<g clip-path="url(#hc${c.id})">${rect(hx0, hx1, mid, hy1 - 3, C.paint)}${rect(hx1 - 10, hx1, hy0, hy1, C.paint)}${rect(hx0, hx1, mid, mid + 3, C.paintDark)}</g>`);
  const [rx0, rx1, ry0, ry1] = c.rim;
  out.push(rect(rx0, rx1, ry0, ry1, C.steelDark, 2, s(lw * 0.7)));
  const [sx0, sx1, sy0, sy1] = c.sensor;
  out.push(rect(sx0, sx1, sy0, sy1, C.steelDark, 2, s(lw * 0.7)));
  out.push(`<circle cx="${sx1 - 1}" cy="${Y((sy0 + sy1) / 2)}" r="${(sy1 - sy0) * 0.3}" fill="${C.glass}" ${s(lw * 0.5)}/>`);
  const [shx, shy] = c.shoulder, [elx, ely] = c.elbow, [gx, gy] = c.grip, [hx, hy, hw, hh] = c.head;
  const arm = `M${shx} ${Y(shy)} L${elx} ${Y(ely)} L${gx} ${Y(gy)}`;
  out.push(`<path d="${arm}" fill="none" stroke="${C.ink}" stroke-width="${7 + lw * 2}" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<path d="${arm}" fill="none" stroke="${C.steel}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<line x1="${gx}" y1="${Y(gy)}" x2="${hx - 2}" y2="${Y(hy - hh / 2)}" stroke="${C.ink}" stroke-width="${4 + lw * 2}" stroke-linecap="round"/>`);
  out.push(`<line x1="${gx}" y1="${Y(gy)}" x2="${hx - 2}" y2="${Y(hy - hh / 2)}" stroke="${C.steelDark}" stroke-width="4" stroke-linecap="round"/>`);
  out.push(rect(hx - hw / 2, hx + hw / 2, hy - hh / 2, hy + hh / 2, C.steelDark, 2, s(lw)));
  for (const [x, y] of [c.shoulder, c.elbow, c.grip]) out.push(`<circle cx="${x}" cy="${Y(y)}" r="4" fill="${C.steelDark}" ${s(lw * 0.6)}/>`);
  return out.join("\n");
}

function guide(id, labeled) {
  const c = { ...CANDIDATES[id], id }, out = [];
  const px = labeled ? 1536 : 1024;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="-75 -128 155 155" font-family="Arial, sans-serif">`);
  out.push(`<rect x="-75" y="-128" width="155" height="155" fill="${labeled ? "#ffffff" : C.bg}"/>`);
  if (labeled) {
    out.push(`<text x="-72" y="-120" font-size="4.2" font-weight="700" fill="${C.ink}">Candidate ${id} · ${c.name.split(":")[0]}</text>`);
    out.push(`<text x="-72" y="-114.5" font-size="2.8" fill="#555">${c.name.split(": ")[1]}. 1 KU = 1/100 of the robot's height (ground to the top of Volt's head).</text>`);
    for (let y = 0; y <= 100; y += 10) {
      out.push(`<line x1="-68" y1="${Y(y)}" x2="${y % 50 ? -65.5 : -64}" y2="${Y(y)}" stroke="${C.ink}" stroke-width="0.4"/>`);
      out.push(`<text x="-69" y="${Y(y) + 1}" font-size="2.6" text-anchor="end" fill="${C.ink}">${y}</text>`);
      if (y) out.push(`<line x1="-62" y1="${Y(y)}" x2="78" y2="${Y(y)}" stroke="#e3e0da" stroke-width="0.25"/>`);
    }
    out.push(`<line x1="-68" y1="0" x2="-68" y2="${Y(100)}" stroke="${C.ink}" stroke-width="0.5"/>`);
    out.push(`<g transform="translate(-58 -104)"><line x1="0" y1="0" x2="9" y2="9" stroke="#e0a000" stroke-width="1.2"/><path d="M9 9 L4.5 7.5 L7.5 4.5 Z" fill="#e0a000"/><text x="0" y="-2" font-size="2.6" fill="#a07000">light from the upper left (K7)</text></g>`);
  }
  out.push(`<line x1="-74" y1="0" x2="79" y2="0" stroke="${C.ink}" stroke-width="${labeled ? 0.6 : 0.8}"/>`);
  out.push(robot(c, labeled ? 0.9 : 1.1));
  if (labeled) {
    const zone = (b, color, label, lx, ly) => {
      out.push(rect(b[0], b[1], b[2], b[3], "none", 1.5, `stroke="${color}" stroke-width="0.6" stroke-dasharray="1.6 1"`));
      out.push(`<text x="${lx}" y="${Y(ly)}" font-size="2.5" fill="${color}">${label}</text>`);
    };
    const [px0, py0, pw, ph] = c.plate;
    zone([px0 - pw / 2, px0 + pw / 2, py0 - ph / 2, py0 + ph / 2], "#2a6fd6", "plate: decal + number", px0 - pw / 2, py0 + ph / 2 + 1.2);
    zone(c.flair, "#7a4bd1", "flair", c.flair[0], c.flair[3] + 1.2);
    zone([c.battery[0], c.battery[1], c.battery[2], c.battery[3]], "#d14b2a", "battery pack (new, room only)", -73, c.battery[2] - 3.4);
    zone(c.armorFront, "#118a5a", "armor plate: front", c.armorFront[1] + 1, c.armorFront[2] + 2);
    zone(c.armorSide, "#118a5a", "armor plate: side (new, room only)", c.armorSide[0], c.armorSide[2] - 3.4);
    const cross = (x, y, color, label, dx = 3, dy = 1) => {
      out.push(`<g stroke="${color}" stroke-width="0.6"><line x1="${x - 3}" y1="${Y(y)}" x2="${x + 3}" y2="${Y(y)}"/><line x1="${x}" y1="${Y(y) - 3}" x2="${x}" y2="${Y(y) + 3}"/></g><circle cx="${x}" cy="${Y(y)}" r="1.2" fill="none" stroke="${color}" stroke-width="0.5"/>`);
      out.push(`<text x="${x + dx}" y="${Y(y) - dy}" font-size="2.5" font-weight="700" fill="${color}">${label}</text>`);
    };
    cross(0, c.drive[2] - 2, "#c43b8a", "drive_mount", 3, -2.6);
    cross(c.shoulder[0], c.shoulder[1], "#c43b8a", "shoulder", 3, -2.6);
    cross(c.grip[0], c.grip[1], "#c43b8a", "grip", 3, 0);
    cross(c.volt[0], c.rim[2] + 2, "#c43b8a", "seat", -12, 2);
    cross((c.sensor[0] + c.sensor[1]) / 2, c.sensor[2], "#c43b8a", "sensor_mount", -4, 9.5);
    cross(c.eye[0], c.eye[1], "#c43b8a", "eye", 6, 0);
    out.push(`<text x="${c.hull[0] + 5}" y="${Y(c.hull[3] - 6.5)}" font-size="2.5" font-weight="700" fill="#fff">paint panels: flat magenta, 25–40% of the robot (K12)</text>`);
        const shows = Math.round(100 - c.rim[3]);
    out.push(`<text x="-72" y="8" font-size="2.6" fill="#555">Volt shows from the rim to the top: ${shows} KU, ${shows}% of the height (at least 35%).</text>`);
    out.push(`<text x="-72" y="12" font-size="2.6" fill="#555">The hull overlaps the drive by ${c.drive[2] - c.hull[2]} KU (at least 5). The hammer sticks out of the outline (K13).</text>`);
    out.push(`<text x="-72" y="16" font-size="2.6" fill="#555">A dark steel cockpit rim always separates Volt from the hull (K12). Dashed boxes are room left empty, not drawn.</text>`);
  }
  out.push("</svg>");
  return { svg: out.join("\n"), px };
}

function chrome() {
  for (const p of ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]) if (fs.existsSync(p)) return p;
  throw new Error("Chrome not found");
}

const outDir = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "bot-arena-v2", "art-work", "arena", "kit-0"));
fs.mkdirSync(outDir, { recursive: true });
const profile = path.join(outDir, ".chrome-profile");
for (const id of Object.keys(CANDIDATES)) {
  for (const labeled of [true, false]) {
    const { svg, px } = guide(id, labeled), base = path.join(outDir, `${labeled ? "guide" : "ref"}-${id}`);
    fs.writeFileSync(base + ".svg", svg);
    execFileSync(chrome(), ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${profile}`,
      `--window-size=${px},${px}`, `--screenshot=${base}.png`, "file:///" + (base + ".svg").replace(/\\/g, "/")], { stdio: "ignore" });
    console.log("wrote", base + ".png");
  }
}
fs.rmSync(profile, { recursive: true, force: true });
