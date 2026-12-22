/* Akshara — in-page bubble (select text → glyph card) and "reading glasses" overlay. */
(() => {
  'use strict';
  if (window.__akshara) return;
  window.__akshara = true;
  const K = window.Kannada;
  const S = window.Store;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = (msg) => new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => resolve(r || { ok: false, error: chrome.runtime.lastError?.message || 'No response' }));
    } catch (e) {
      resolve({ ok: false, error: 'Akshara was updated. Reload this page to keep using it.' });
    }
  });

  // ---------- fonts (loaded from the extension, so pages without Kannada fonts still look right) ----------
  try {
    const url = (f) => `url(${chrome.runtime.getURL(`fonts/${f}`)}) format('woff2')`;
    [
      ['AksharaKn', 'noto-sans-kannada-kannada-600-normal.woff2', '600'],
      ['AksharaKn', 'noto-sans-kannada-kannada-400-normal.woff2', '400'],
      ['AksharaInter', 'inter-latin-500-normal.woff2', '500'],
      ['AksharaInter', 'inter-latin-700-normal.woff2', '700'],
    ].forEach(([family, file, weight]) => {
      const face = new FontFace(family, url(file), { weight });
      document.fonts.add(face);
      face.load().catch(() => {});
    });
  } catch (_) { /* fonts are a nice-to-have */ }

  // ---------- shadow-DOM host so page CSS can't break our UI ----------
  const host = document.createElement('akshara-root');
  host.style.cssText = 'all: initial; position: fixed; inset: 0 auto auto 0; z-index: 2147483647; pointer-events: none;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    :host { all: initial; }
    * { box-sizing: border-box; }
    .ui { font-family: 'AksharaInter', system-ui, -apple-system, 'Segoe UI', sans-serif; color: #f5f2ff; -webkit-font-smoothing: antialiased; }
    .kn { font-family: 'AksharaKn', 'Noto Sans Kannada', 'Tunga', 'Kannada Sangam MN', sans-serif; }
    .pill {
      position: fixed; pointer-events: auto; cursor: pointer;
      display: flex; align-items: center; gap: 7px; padding: 6px 12px 6px 6px; border-radius: 999px;
      background: rgba(18, 13, 36, 0.92); border: 1px solid rgba(255,255,255,.16);
      box-shadow: 0 10px 28px rgba(0,0,0,.35), 0 0 0 1px rgba(255,122,69,.15);
      backdrop-filter: blur(14px); font-size: 12.5px; font-weight: 700; letter-spacing: .01em;
      animation: pop .22s cubic-bezier(.3,1.5,.5,1) both; user-select: none;
    }
    .pill:hover { transform: translateY(-1px); border-color: rgba(255,201,60,.55); }
    .pill .b { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 14px; color: #1b0b10;
      background: linear-gradient(135deg,#ffc93c,#ff7a45 50%,#e0245e); box-shadow: inset 0 1px 0 rgba(255,255,255,.5); }
    .card {
      position: fixed; pointer-events: auto; width: 348px; max-height: min(520px, 80vh); overflow: auto;
      border-radius: 20px; padding: 14px;
      background:
        radial-gradient(300px 160px at 0% 0%, rgba(255,201,60,.18), transparent 70%),
        radial-gradient(300px 200px at 100% 0%, rgba(224,36,94,.22), transparent 70%),
        rgba(14, 10, 30, 0.96);
      border: 1px solid rgba(255,255,255,.14);
      box-shadow: 0 24px 60px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.08);
      backdrop-filter: blur(20px) saturate(140%);
      animation: pop .25s cubic-bezier(.3,1.4,.5,1) both; font-size: 13px; line-height: 1.45;
    }
    @keyframes pop { from { opacity: 0; transform: translateY(6px) scale(.96); } to { opacity: 1; transform: none; } }
    .head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .logo { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-size: 15px; font-weight: 600; color: #1b0b10;
      background: linear-gradient(135deg,#ffc93c,#ff7a45 50%,#e0245e); }
    .name { font-weight: 700; font-size: 13px; }
    .sp { flex: 1; }
    .x { all: unset; cursor: pointer; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; color: #a8a1c9; font-size: 15px; }
    .x:hover { background: rgba(255,255,255,.08); color: #fff; }
    .big { font-size: 27px; font-weight: 600; line-height: 1.35; word-break: break-word; }
    .big.long { font-size: 18px; }
    .easy { font-weight: 700; font-size: 15px; background: linear-gradient(135deg,#ffc93c,#ff7a45 50%,#e0245e); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .iso { color: #6f6894; font-size: 11.5px; font-style: italic; }
    .tiles { display: flex; gap: 6px; overflow-x: auto; padding: 10px 0 4px; scrollbar-width: thin; }
    .tile { flex: none; min-width: 52px; text-align: center; padding: 6px 6px 4px; border-radius: 12px; cursor: pointer;
      background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.11); transition: border-color .15s, transform .15s; }
    .tile:hover { transform: translateY(-2px); border-color: rgba(255,201,60,.5); }
    .tile.sel { border-color: #ffc93c; background: rgba(255,201,60,.12); }
    .tile .g { font-size: 22px; font-weight: 600; line-height: 1.3; }
    .tile .t { font-size: 10.5px; font-weight: 700; color: #ffc93c; }
    .detail { margin-top: 6px; padding: 10px; border-radius: 12px; background: rgba(0,0,0,.25); border: 1px solid rgba(255,255,255,.08); }
    .detail .row { display: flex; gap: 8px; align-items: flex-start; padding: 4px 0; color: #c9c3e6; font-size: 12px; }
    .detail .c { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-size: 16px; background: rgba(255,255,255,.08); color: #fff; }
    .btns { display: flex; gap: 6px; margin-top: 12px; flex-wrap: wrap; }
    .btn { all: unset; cursor: pointer; padding: 8px 11px; border-radius: 10px; font-weight: 700; font-size: 12px; color: #1b0b10;
      background: linear-gradient(135deg,#ffc93c,#ff7a45 50%,#e0245e); box-shadow: 0 6px 16px rgba(255,122,69,.3), inset 0 1px 0 rgba(255,255,255,.45); }
    .btn.g { color: #f5f2ff; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.13); box-shadow: none; }
    .btn:hover { filter: brightness(1.08); }
    .btn.done { background: rgba(62,224,161,.16); color: #3ee0a1; border-color: rgba(62,224,161,.45); }
    .ai { margin-top: 12px; padding: 11px 12px; border-radius: 13px; background: rgba(255,201,60,.07); border: 1px solid rgba(255,201,60,.22); }
    .ai .tr { font-size: 14px; font-weight: 700; }
    .ai .lit { color: #a8a1c9; font-size: 12px; margin-top: 3px; }
    .err { margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(224,36,94,.14); border: 1px solid rgba(224,36,94,.35); color: #ffd3df; font-size: 12px; }
    .load { display: flex; gap: 8px; align-items: center; color: #a8a1c9; margin-top: 12px; }
    .spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255,255,255,.2); border-top-color: #ffc93c; animation: s .8s linear infinite; }
    @keyframes s { to { transform: rotate(360deg); } }
    .label { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #a8a1c9; font-weight: 700; }
    .tile.mute { cursor: default; }
    .tile.mute .t { color: #6f6894; }
    .guess { display: flex; gap: 6px; margin-top: 10px; }
    .guess input { all: unset; flex: 1; padding: 9px 12px; border-radius: 11px; font: 600 14px 'AksharaInter', system-ui, sans-serif; color: #fff;
      background: rgba(0,0,0,.35); border: 1px solid rgba(255,255,255,.14); }
    .guess input:focus { border-color: rgba(255,201,60,.7); box-shadow: 0 0 0 3px rgba(255,201,60,.14); }
    .guess input::placeholder { color: #6f6894; }
    .verdict { padding: 9px 12px; border-radius: 12px; margin-bottom: 10px; font-weight: 700; font-size: 13px; animation: pop .3s both; }
    .verdict span { display: block; font-weight: 500; font-size: 11.5px; opacity: .8; margin-top: 2px; }
    .verdict.ok { background: rgba(62,224,161,.15); border: 1px solid rgba(62,224,161,.45); color: #bfffe5; }
    .verdict.mid { background: rgba(255,201,60,.12); border: 1px solid rgba(255,201,60,.45); color: #ffe7a6; }
    .verdict.bad { background: rgba(224,36,94,.14); border: 1px solid rgba(224,36,94,.4); color: #ffd3df; }
  </style><div class="ui" id="ui"></div>`;
  const ui = shadow.getElementById('ui');
  const mount = () => { if (!host.isConnected) document.documentElement.appendChild(host); };

  let settings = { ...S.DEFAULT_SETTINGS };
  S.settings().then((s) => { settings = s; if (s.overlay) overlay(true); });

  let selText = '';
  let selRect = null;

  function clear() { ui.innerHTML = ''; }

  function place(el, rect, w, h) {
    const pad = 10;
    let left = Math.min(Math.max(pad, rect.left), window.innerWidth - w - pad);
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - pad) top = Math.max(pad, rect.top - h - 8);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function showPill(text, rect) {
    mount();
    const kn = K.hasKannada(text);
    ui.innerHTML = `<div class="pill" id="pill"><span class="b kn">${kn ? 'ಅ' : 'ಕ'}</span>${kn ? 'Break it down' : 'Say in <span class="kn">&nbsp;ಕನ್ನಡ</span>'}</div>`;
    const pill = shadow.getElementById('pill');
    const r = { left: rect.right - 60, right: rect.right, top: rect.top, bottom: rect.bottom };
    place(pill, r, 150, 36);
    pill.addEventListener('mousedown', (e) => e.preventDefault()); // keep the page selection
    pill.addEventListener('click', () => {
      if (!kn) return showEnglishCard(text, rect);
      // Guess first for short words/phrases; long passages go straight to the breakdown.
      const short = text.trim().split(/\s+/).length <= 3 && K.analyze(text).kannadaCount <= 16;
      return settings.guessFirst && short ? showGuessCard(text, rect) : showKannadaCard(text, rect);
    });
  }

  function cardShell(inner) {
    return `<div class="card" id="card">
      <div class="head"><div class="logo kn">ಅ</div><div class="name">Akshara</div><div class="sp"></div>
        <button class="x" id="x" title="Close (Esc)">✕</button></div>${inner}</div>`;
  }

  function wireCommon(card) {
    shadow.getElementById('x').onclick = clear;
    card.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  // ---------- guess first: read it yourself before Akshara tells you ----------
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/aa/g, 'a').replace(/ee|ii/g, 'i').replace(/oo|uu/g, 'u').replace(/ae/g, 'e')
    .replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  function similarity(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return 0;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
  }

  function showGuessCard(text, rect) {
    const a = K.analyze(text.slice(0, 120));
    const list = a.aksharas.filter((x) => x.type !== 'other');
    ui.innerHTML = cardShell(`
      <div class="label">Your turn — how do you read it?</div>
      <div class="big kn" style="margin:4px 0 2px">${esc(a.text)}</div>
      <div class="tiles">${list.map((x) => `<div class="tile mute"><div class="g kn">${esc(x.text)}</div><div class="t">?</div></div>`).join('')}</div>
      <div class="guess"><input id="guess" placeholder="Type it in English letters…" autocomplete="off" spellcheck="false" />
        <button class="btn" id="check">Check</button></div>
      <div class="btns" style="margin-top:8px"><button class="btn g" id="hint">Hint: first syllable</button><button class="btn g" id="show">Show me</button></div>`);
    const card = shadow.getElementById('card');
    place(card, rect, 348, 260);
    wireCommon(card);
    const input = shadow.getElementById('guess');
    setTimeout(() => input.focus(), 50);
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') check(); if (e.key === 'Escape') clear(); });
    let hinted = false;
    shadow.getElementById('hint').onclick = (e) => {
      hinted = true;
      const t = card.querySelector('.tile .t');
      if (t) t.textContent = list[0].easy;
      e.target.remove();
      input.focus();
    };
    shadow.getElementById('show').onclick = () => showKannadaCard(text, rect, { verdict: 'skipped' });
    function check() {
      const guess = input.value.trim();
      if (!guess) { input.focus(); return; }
      const score = similarity(guess, a.easy);
      const verdict = score === 1 && !hinted ? 'perfect' : score >= 0.8 ? 'right' : score >= 0.55 ? 'close' : 'wrong';
      S.creditGlyphs(a.text, verdict === 'perfect' || verdict === 'right');
      S.addXp(verdict === 'perfect' ? 5 : verdict === 'right' ? 4 : 1);
      showKannadaCard(text, rect, { verdict, guess });
    }
    shadow.getElementById('check').onclick = check;
  }

  const VERDICTS = {
    perfect: ['ok', '🎯 Perfect — you read it yourself!'],
    right: ['ok', '✓ Right! Small spelling differences are fine.'],
    close: ['mid', '◐ Close — compare with the answer below.'],
    wrong: ['bad', '✗ Not yet — tap the tiles to see how it is built.'],
  };

  function showKannadaCard(text, rect, opts = {}) {
    const a = K.analyze(text.slice(0, 200));
    const v = VERDICTS[opts.verdict];
    const banner = v ? `<div class="verdict ${v[0]}">${v[1]}${opts.guess ? `<span>You said “${esc(opts.guess)}”</span>` : ''}</div>` : '';
    const tiles = a.aksharas.filter((x) => x.type !== 'other').slice(0, 40)
      .map((x, i) => `<div class="tile" data-i="${i}"><div class="g kn">${esc(x.text)}</div><div class="t">${esc(x.easy)}</div></div>`).join('');
    const list = a.aksharas.filter((x) => x.type !== 'other');
    ui.innerHTML = cardShell(`${banner}
      <div class="big kn ${a.text.length > 40 ? 'long' : ''}">${esc(a.text)}</div>
      <div class="easy">${esc(a.easy)}</div>
      <div class="iso">${esc(a.iso)}</div>
      <div class="tiles">${tiles}</div>
      <div id="detail"></div>
      <div class="btns">
        <button class="btn" id="explain">✨ Explain</button>
        <button class="btn g" id="save">＋ Save</button>
        <button class="btn g" id="panel">Open panel</button>
      </div>
      <div id="ai"></div>`);
    const card = shadow.getElementById('card');
    place(card, rect, 348, Math.min(card.offsetHeight, 520));
    wireCommon(card);
    let meaning = '';

    card.querySelector('.tiles').addEventListener('click', (e) => {
      const t = e.target.closest('.tile');
      if (!t) return;
      card.querySelectorAll('.tile').forEach((x) => x.classList.toggle('sel', x === t));
      const ak = list[+t.dataset.i];
      shadow.getElementById('detail').innerHTML = `<div class="detail">${ak.details.map((d) => `
        <div class="row"><span class="c kn">${d.role === 'inherent' ? '<span style="font:600 11px system-ui">a</span>' : esc(['vowel-sign', 'virama', 'modifier', 'nukta'].includes(d.role) ? `◌${d.ch}` : d.ch)}</span><span>${esc(d.label)}</span></div>`).join('')}</div>`;
    });
    shadow.getElementById('save').onclick = async (e) => {
      const r = await S.addCard({ front: a.text, meaning, kind: a.text.includes(' ') ? 'phrase' : 'word', easy: a.easy, iso: a.iso });
      e.target.classList.add('done');
      e.target.textContent = r && r.isNew ? '✓ Saved' : '✓ In deck';
    };
    shadow.getElementById('panel').onclick = () => { send({ type: 'openPanel', mode: 'learn', text: a.text }); clear(); };
    shadow.getElementById('explain').onclick = async () => {
      const box = shadow.getElementById('ai');
      box.innerHTML = '<div class="load"><span class="spin"></span>Asking Gemini…</div>';
      const r = await send({ type: 'explain', text: a.text, title: document.title });
      if (!r.ok) { box.innerHTML = `<div class="err">${esc(r.error)}</div>`; return; }
      meaning = r.data.translation || '';
      box.innerHTML = `<div class="ai"><div class="label">Meaning</div><div class="tr">${esc(r.data.translation)}</div>
        ${r.data.literal ? `<div class="lit">Word by word: ${esc(r.data.literal)}</div>` : ''}
        ${r.data.tip ? `<div class="lit">💡 ${esc(r.data.tip)}</div>` : ''}</div>`;
    };
  }

  function showEnglishCard(text, rect) {
    ui.innerHTML = cardShell(`<div class="label">You selected</div><div style="margin:4px 0 2px;font-weight:600">${esc(text.slice(0, 160))}</div>
      <div id="out"><div class="load"><span class="spin"></span>Finding the everyday Kannada…</div></div>`);
    const card = shadow.getElementById('card');
    place(card, rect, 348, 220);
    wireCommon(card);
    send({ type: 'speak', text: text.slice(0, 300), tone: 'casual' }).then((r) => {
      const out = shadow.getElementById('out');
      if (!out) return;
      if (!r.ok) { out.innerHTML = `<div class="err">${esc(r.error)}</div>`; return; }
      const d = r.data;
      out.innerHTML = `<div style="margin-top:10px" class="big kn ${d.kannada.length > 40 ? 'long' : ''}">${esc(d.kannada)}</div>
        <div class="easy">${esc(d.easy)}</div><div class="iso">${esc(d.iso)}</div>
        ${d.literal ? `<div class="lit" style="color:#a8a1c9;font-size:12px;margin-top:4px">Word by word: ${esc(d.literal)}</div>` : ''}
        <div class="btns"><button class="btn g" id="save">＋ Save</button><button class="btn g" id="panel">Break it down</button></div>`;
      shadow.getElementById('save').onclick = async (e) => {
        await S.addCard({ front: d.kannada, meaning: text.slice(0, 160), kind: 'phrase', easy: d.easy, iso: d.iso });
        e.target.classList.add('done'); e.target.textContent = '✓ Saved';
      };
      shadow.getElementById('panel').onclick = () => { send({ type: 'openPanel', mode: 'learn', text: d.kannada }); clear(); };
    });
  }

  // ---------- selection watcher ----------
  document.addEventListener('mouseup', (e) => {
    if (e.composedPath().includes(host)) return;
    setTimeout(() => {
      const sel = window.getSelection();
      const text = (sel && sel.toString() || '').trim();
      if (!text || text.length > 400 || !sel.rangeCount) { if (!shadow.getElementById('card')) clear(); return; }
      const inField = e.target.closest && e.target.closest('input, textarea, [contenteditable=""], [contenteditable="true"]');
      if (inField) return;
      const isKn = K.hasKannada(text);
      const isEnglish = /[a-z]{2,}/i.test(text) && text.length <= 200;
      if (!isKn && !(isEnglish && settings.englishBubble)) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      selText = text; selRect = rect;
      showPill(selText, selRect);
    }, 10);
  });
  document.addEventListener('mousedown', (e) => { if (!e.composedPath().includes(host)) clear(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') clear(); });
  window.addEventListener('scroll', () => { if (shadow.getElementById('pill')) clear(); }, { passive: true });

  // ---------- reading glasses: <ruby> transliteration over Kannada words ----------
  const WORD = /[\u0C80-\u0CFF\u200C\u200D]+/g;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'RT', 'RUBY', 'CODE', 'PRE', 'SELECT', 'OPTION']);
  let observer = null;
  let mastery = {};
  S.mastery().then((m) => { mastery = m; });

  /**
   * Fading hints: a fully-mastered word gets no hint (hover to peek);
   * otherwise mastered syllables fade and only the ones you're learning stay bright.
   */
  function renderWord(word) {
    const a = K.analyze(word);
    if (S.knowsText(mastery, word)) {
      const span = document.createElement('span');
      span.className = 'akshara-known';
      span.dataset.akshara = word;
      span.title = `${a.easy} · you know this one`;
      span.textContent = word;
      return span;
    }
    const ruby = document.createElement('ruby');
    ruby.className = 'akshara-ruby';
    ruby.dataset.akshara = word;
    ruby.appendChild(document.createTextNode(word));
    const rt = document.createElement('rt');
    for (const ak of a.aksharas) {
      const s = document.createElement('span');
      s.textContent = ak.easy;
      if (ak.type !== 'other' && S.knowsText(mastery, ak.text)) s.className = 'akshara-faded';
      rt.appendChild(s);
    }
    ruby.appendChild(rt);
    return ruby;
  }

  function annotate(rootNode) {
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || SKIP.has(p.tagName) || p.isContentEditable || p.closest('akshara-root, [data-akshara]')) return NodeFilter.FILTER_REJECT;
        return K.hasKannada(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    const nodes = [];
    while (walker.nextNode() && nodes.length < 4000) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0;
      text.replace(WORD, (word, idx) => {
        if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)));
        frag.appendChild(renderWord(word));
        last = idx + word.length;
        return word;
      });
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
  }

  function overlay(on) {
    if (on) {
      annotate(document.body);
      if (!observer) {
        let pending = [];
        let timer = null;
        observer = new MutationObserver((muts) => {
          for (const m of muts) m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.tagName !== 'AKSHARA-ROOT' && !n.dataset?.akshara) pending.push(n); });
          clearTimeout(timer);
          timer = setTimeout(() => { const batch = pending; pending = []; batch.forEach((n) => n.isConnected && annotate(n)); }, 400);
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    } else {
      if (observer) { observer.disconnect(); observer = null; }
      document.querySelectorAll('[data-akshara]').forEach((r) => r.replaceWith(document.createTextNode(r.dataset.akshara)));
      document.body.normalize();
    }
  }

  // Re-draw the hints when mastery changes, so progress shows up on the page you're reading.
  let redrawTimer = null;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.mastery) return;
    mastery = changes.mastery.newValue || {};
    if (!settings.overlay) return;
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => {
      document.querySelectorAll('[data-akshara]').forEach((r) => r.replaceWith(document.createTextNode(r.dataset.akshara)));
      document.body.normalize();
      annotate(document.body);
    }, 300);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const next = { ...S.DEFAULT_SETTINGS, ...changes.settings.newValue };
    if (next.overlay !== settings.overlay) overlay(next.overlay);
    settings = next;
  });
})();
