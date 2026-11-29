/*
 * Read-along (RA-1, browser only, window.ReadAlong): reads page elements aloud with the browser's own voice, one at a
 * time, lighting up the one being read (class "reading") and, where the browser says which word it's on, that word (the
 * CSS highlight "readword"; voices on the device report words, network voices don't). Recorded character voices can
 * take its place later.
 * ReadAlong.supported · read(items, { rate, pitch, onStart, onEnd }) · stop() · speaking
 * items: elements, or { el, prefix } where prefix is said first (a quiz choice's letter).
 */
(function () {
  const synth = window.speechSynthesis, supported = !!(synth && window.SpeechSynthesisUtterance);
  const HL = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";
  let token = 0, voice = null, cur = null, done = null;

  // the most natural-sounding English voice: Edge's and Windows' "Natural" voices, then Google's (Chrome, Chromebooks),
  // then any US English voice. The computer's own offline voices sound robotic; they report each word (for the word
  // lighting) but natural voices matter more to a child listening. US English first: the lessons' spelling.
  function pickVoice() {
    const vs = synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang)), us = (v) => /^en[-_]US/i.test(v.lang);
    return vs.find((v) => us(v) && /natural|neural/i.test(v.name)) || vs.find((v) => /natural|neural/i.test(v.name))
      || vs.find((v) => us(v) && /google/i.test(v.name)) || vs.find((v) => /google/i.test(v.name))
      || vs.find(us) || vs[0] || null;
  }
  if (supported) { voice = pickVoice(); synth.onvoiceschanged = () => { voice = pickVoice(); }; }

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
  function clear() { if (cur) cur.classList.remove("reading"); cur = null; if (HL) CSS.highlights.delete("readword"); }
  function finish() { clear(); const f = done; done = null; if (f) f(); }
  function stop() { token++; if (supported) synth.cancel(); finish(); }

  function read(items, o = {}) {
    stop();
    if (!supported) return false;
    const my = token, list = items.map((it) => (it instanceof Element ? { el: it } : it)).filter((it) => it && it.el && it.el.textContent.trim());
    if (!list.length) return false;
    done = o.onEnd || null;
    let i = 0;
    const next = () => {
      if (my !== token) return;
      clear();
      if (i >= list.length) { finish(); return; }
      const it = list[i++], pre = it.prefix || "", w = words(it.el), u = new SpeechSynthesisUtterance(pre + w.text);
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || "en-US"; u.rate = o.rate || 1; u.pitch = o.pitch || 1;
      u.onstart = () => {
        if (my !== token) return;
        cur = it.el; cur.classList.add("reading");
        const r = cur.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) try { cur.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } catch {}
      };
      u.onboundary = (e) => {
        if (my !== token || (e.name && e.name !== "word")) return;
        const s = e.charIndex - pre.length; if (s < 0) return;
        mark(w, s, e.charLength || (/^\S+/.exec(w.text.slice(s)) || [""])[0].length);
      };
      u.onend = u.onerror = () => { if (my === token) setTimeout(next, 150); };
      synth.speak(u);
    };
    if (o.onStart) o.onStart();
    setTimeout(next, 60); // Chrome can drop a line spoken straight after cancel()
    return true;
  }

  addEventListener("pagehide", stop);
  window.ReadAlong = { supported, read, stop, get speaking() { return !!done; } };
})();
