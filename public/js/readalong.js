/*
 * Read-along (RA-1, RA-2; window.ReadAlong in the browser, { key, src } in Node): reads page elements aloud one at a
 * time, lighting up the one being read (class "reading") and the word being said (the CSS highlight "readword").
 * Each item names who says it: a story line its character, everything else the chapter's guide. A line plays that
 * speaker's recording when the manifest (/assets/readalong/index.json) has one for its exact words; otherwise the
 * browser's own voice reads it (saying the speaker's name first, so a listener still knows who talks).
 * ReadAlong.supported · read(items, { rate, onStart, onEnd }) · stop() · speaking · key(text)
 * items: elements, or { el, prefix, who, name }: prefix is said first (a quiz choice's letter) and is part of the words
 * recorded; name is only said by the browser's voice.
 */
(function () {
  // the recording's name: a hash of the exact words said, so a line whose words change never plays an old recording
  function key(text) {
    const s = String(text).replace(/\s+/g, " ").trim();
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  // the manifest's entry is 1 for the usual place, or a path (a story line recorded already)
  const src = (who, k, v) => (typeof v === "string" ? v : `/assets/readalong/${who}/${k}.mp3`);
  if (typeof window === "undefined") { module.exports = { key, src }; return; }

  const synth = window.speechSynthesis, tts = !!(synth && window.SpeechSynthesisUtterance);
  const rec = typeof Audio === "function" && location.protocol !== "file:";
  const supported = tts || rec;
  const HL = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";
  // the browser's voice can't sound like the cast, but each speaker gets their own pitch so two in a row differ
  const PITCH = { rivet: 0.95, glitch: 1.12, torque: 1.05, sparrow: 1.08, ezra: 1, june: 1.22 };
  let token = 0, voice = null, cur = null, done = null, audio = null, raf = 0, manifest = null, loading = null;

  // the most natural-sounding English voice: Edge's and Windows' "Natural" voices, then Google's (Chrome, Chromebooks),
  // then any US English voice. US English first: the lessons' spelling.
  function pickVoice() {
    const vs = synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang)), us = (v) => /^en[-_]US/i.test(v.lang);
    return vs.find((v) => us(v) && /natural|neural/i.test(v.name)) || vs.find((v) => /natural|neural/i.test(v.name))
      || vs.find((v) => us(v) && /google/i.test(v.name)) || vs.find((v) => /google/i.test(v.name))
      || vs.find(us) || vs[0] || null;
  }
  if (tts) { voice = pickVoice(); synth.onvoiceschanged = () => { voice = pickVoice(); }; }

  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (!rec) return Promise.resolve((manifest = {}));
    return loading || (loading = fetch("/assets/readalong/index.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((m) => (manifest = m.voices || {})));
  }
  const recording = (who, said) => {
    const k = key(said), v = manifest && who && manifest[who] && manifest[who][k];
    return v && !window.__raNoRec ? src(who, k, v) : null;
  };

  // what an element says, and where each of its text pieces starts in that. Two blocks side by side with no space
  // between them (a card's title and its text) get ". " so the voice pauses instead of running the words together.
  function words(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), parts = [];
    const block = (e) => e && e !== el && getComputedStyle(e).display !== "inline";
    let n, text = "", prev = null;
    while ((n = walk.nextNode())) {
      if (!n.nodeValue) continue;
      if (prev && prev.parentElement !== n.parentElement && /[^\s.,:;!?]$/.test(text) && /^\S/.test(n.nodeValue) && (block(prev.parentElement) || block(n.parentElement))) text += ". ";
      parts.push({ n, at: text.length }); text += n.nodeValue; prev = n;
    }
    return { text, parts };
  }
  // a range over characters start..start+len of what an element says
  function rangeAt(w, start, len) {
    const end = start + len;
    let r = null, last = null;
    for (const { n, at } of w.parts) {
      const L = n.nodeValue.length;
      if (r && end <= at) { r.setEnd(last, last.nodeValue.length); return r; } // it ends inside a pause we added
      if (!r && start >= at && start < at + L) { r = document.createRange(); r.setStart(n, start - at); }
      if (r && end <= at + L) { r.setEnd(n, end - at); return r; }
      last = n;
    }
    if (r) r.setEnd(last, last.nodeValue.length);
    return r;
  }
  function mark(w, start, len) {
    if (!HL) return;
    const r = len > 0 && rangeAt(w, start, len);
    if (r) CSS.highlights.set("readword", new Highlight(r)); else CSS.highlights.delete("readword");
  }
  function clear() {
    cancelAnimationFrame(raf);
    if (audio) { audio.onended = audio.onerror = null; audio.pause(); audio.removeAttribute("src"); audio = null; }
    if (cur) cur.classList.remove("reading"); cur = null; if (HL) CSS.highlights.delete("readword");
  }
  function finish() { clear(); const f = done; done = null; if (f) f(); }
  function stop() { token++; if (tts) synth.cancel(); finish(); }

  function lightUp(el) {
    cur = el; cur.classList.add("reading");
    const r = cur.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) try { cur.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } catch {}
  }

  function read(items, o = {}) {
    stop();
    if (!supported) return false;
    const my = token, list = items.map((it) => (it instanceof Element ? { el: it } : it)).filter((it) => it && it.el && it.el.textContent.trim());
    if (!list.length) return false;
    done = o.onEnd || null;
    let i = 0;
    const next = () => { if (my === token) setTimeout(step, 150); };
    // the browser's voice: it reports each word it starts, where the device's voice can
    const speak = (it, w, pre) => {
      if (!tts) { next(); return; }
      const name = it.name ? it.name + ". " : "", u = new SpeechSynthesisUtterance(name + pre + w.text);
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || "en-US"; u.rate = o.rate || 1; u.pitch = PITCH[it.who] || 1;
      u.onstart = () => { if (my === token) lightUp(it.el); };
      u.onboundary = (e) => {
        if (my !== token || (e.name && e.name !== "word")) return;
        const s = e.charIndex - name.length - pre.length; if (s < 0) return;
        mark(w, s, e.charLength || (/^\S+/.exec(w.text.slice(s)) || [""])[0].length);
      };
      u.onend = u.onerror = next;
      synth.speak(u);
    };
    // a recording: it doesn't report words, so each word lights up at its share of the line's length
    const play = (it, w, pre, url) => {
      const a = (audio = new Audio(url)), spans = [...w.text.matchAll(/\S+/g)].map((m) => [m.index, m[0].length]);
      const total = pre.length + w.text.length;
      const tick = () => {
        if (my !== token || audio !== a) return;
        if (a.duration > 0) {
          const at = (a.currentTime / a.duration) * total - pre.length, sp = spans.find(([s, n]) => at < s + n);
          if (sp && at >= 0) mark(w, sp[0], sp[1]);
        }
        raf = requestAnimationFrame(tick);
      };
      let fell = false;
      const fallBack = () => { if (fell || my !== token || audio !== a) return; fell = true; clear(); speak(it, w, pre); };
      a.onended = () => { if (my === token && audio === a) { clear(); next(); } };
      a.onerror = fallBack;
      lightUp(it.el);
      const p = a.play();
      if (p && p.then) p.then(() => { if (my === token && audio === a) tick(); }, fallBack); else tick();
    };
    function step() {
      if (my !== token) return;
      clear();
      if (i >= list.length) { finish(); return; }
      const it = list[i++], pre = it.prefix || "", w = words(it.el), said = pre + w.text;
      if (window.__raSaid) window.__raSaid.push({ who: it.who || "", said: said.replace(/\s+/g, " ").trim(), key: key(said) });
      const url = recording(it.who, said);
      if (url) play(it, w, pre, url); else speak(it, w, pre);
    }
    if (o.onStart) o.onStart();
    // Chrome can drop a line spoken straight after cancel(); the manifest gets a moment to arrive the first time
    const wait = new Promise((r) => setTimeout(r, 1500));
    Promise.race([loadManifest(), wait]).then(() => setTimeout(() => { if (my === token) step(); }, 60));
    return true;
  }

  addEventListener("pagehide", stop);
  window.ReadAlong = { supported, read, stop, key, get speaking() { return !!done; } };
})();
