/* Akshara — side panel: Learn, Speak, Cards, Alphabet, Settings. */
(() => {
  'use strict';
  const K = window.Kannada;
  const S = window.Store;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = (msg) => new Promise((resolve) => chrome.runtime.sendMessage(msg, (r) => resolve(r || { ok: false, error: chrome.runtime.lastError?.message || 'No response' })));

  // ---------- toast ----------
  let toastTimer;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
  }

  // ---------- Kannada voice (only if the computer has one) ----------
  let knVoice = null;
  function pickVoice() {
    knVoice = speechSynthesis.getVoices().find((v) => /^kn/i.test(v.lang)) || null;
    $$('.say').forEach((b) => { b.hidden = !knVoice; });
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function sayAloud(text) {
    if (!knVoice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = knVoice; u.lang = knVoice.lang; u.rate = 0.85;
    speechSynthesis.speak(u);
  }
  const sayBtn = (text) => `<button class="iconbtn say" data-say="${esc(text)}" title="Listen" ${knVoice ? '' : 'hidden'}>🔊</button>`;

  // ---------- header: streak + due badge ----------
  async function refreshHeader() {
    const s = await S.streak();
    $('#streakCount').textContent = s.count;
    $('#xpToday').textContent = `${s.xpToday} XP today`;
    const due = (await S.dueCards()).length;
    const b = $('#dueBadge');
    b.hidden = due === 0;
    b.textContent = due;
  }

  // ---------- tabs ----------
  function moveInk() {
    const active = $('.tabs button.active');
    const ink = $('#ink');
    if (!active) return;
    ink.style.width = `${active.offsetWidth}px`;
    ink.style.transform = `translateX(${active.offsetLeft - 4}px)`;
  }
  function showTab(name) {
    $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('.view').forEach((v) => v.classList.toggle('active', v.dataset.view === name));
    moveInk();
    if (name === 'cards') renderCards();
    if (name === 'alphabet') renderAlphabet();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) showTab(b.dataset.tab);
  });
  window.addEventListener('resize', moveInk);

  // ---------- save helper ----------
  async function saveCard(front, meaning, kind, btn) {
    const a = K.analyze(front);
    const r = await S.addCard({ front, meaning, kind, easy: a.easy, iso: a.iso });
    if (!r) return;
    if (btn) { btn.classList.add('done'); btn.textContent = '✓'; }
    toast(r.isNew ? `Saved ${front} to your deck  +2 XP` : 'Already in your deck');
    refreshHeader();
  }

  // ======================= LEARN =======================
  const EXAMPLES = ['ನಮಸ್ಕಾರ', 'ಬೆಂಗಳೂರು', 'ಊಟ ಆಯ್ತಾ?', 'ಕ್ಷಮಿಸಿ'];
  $('#examples').innerHTML = EXAMPLES.map((x) => `<button class="chip" data-ex="${esc(x)}"><span class="kn">${esc(x)}</span></button>`).join('');
  $('#examples').addEventListener('click', (e) => {
    const c = e.target.closest('[data-ex]');
    if (c) { $('#learnInput').value = c.dataset.ex; learn(c.dataset.ex); }
  });
  $('#breakBtn').addEventListener('click', () => learn($('#learnInput').value));
  $('#learnInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); learn($('#learnInput').value); }
  });
  $('#welcomeTry').addEventListener('click', () => { $('#welcome').hidden = true; $('#learnInput').value = 'ನಮಸ್ಕಾರ'; learn('ನಮಸ್ಕಾರ'); });

  let current = null; // { text, analysis, title }

  function learn(text, title = '') {
    text = (text || '').trim();
    const box = $('#learnResult');
    if (!text) { box.innerHTML = ''; return; }
    if (!K.hasKannada(text)) {
      box.innerHTML = `<div class="error rise">That doesn't look like Kannada. Want it <b>in</b> Kannada instead?<br/><button class="btn small" id="toSpeak">Say it in Kannada →</button></div>`;
      $('#toSpeak').onclick = () => { $('#speakInput').value = text; showTab('speak'); speak(text); };
      return;
    }
    $('#welcome').hidden = true;
    const a = K.analyze(text.slice(0, 400));
    current = { text: a.text, analysis: a, title };
    let n = 0;
    const tiles = a.aksharas.map((ak, i) => {
      if (ak.type === 'other') {
        return /\S/.test(ak.text) ? `<div class="tile space"><div class="g">${esc(ak.text.trim())}</div><div class="t">&nbsp;</div></div>` : '';
      }
      return `<div class="tile" data-i="${i}"><span class="n">${++n}</span><div class="g">${esc(ak.text)}</div><div class="t">${esc(ak.easy)}</div></div>`;
    }).join('');

    box.innerHTML = `
      <div class="glass hero rise">
        <div class="big">${esc(a.text)}</div>
        <div class="easy grad-text">${esc(a.easy)}</div>
        <div class="iso">${esc(a.iso)}</div>
        <div class="meta">${a.kannadaCount} akshara${a.kannadaCount === 1 ? '' : 's'} · tap one to see how it's built</div>
        <div class="actions">
          <button class="btn small" id="explainBtn">✨ Explain with AI</button>
          <button class="btn ghost small" id="saveBtn">＋ Save card</button>
          ${sayBtn(a.text)}
        </div>
      </div>
      <div class="tiles">${tiles}</div>
      <div id="tileDetail"></div>
      <div id="aiBox"></div>`;

    $('#saveBtn').onclick = (e) => saveCard(a.text, current.meaning || '', a.text.includes(' ') ? 'phrase' : 'word', e.currentTarget);
    $('#explainBtn').onclick = () => explain();
    const first = box.querySelector('.tile[data-i]');
    if (first && a.kannadaCount <= 2) selectTile(+first.dataset.i);
    S.addXp(1).then(refreshHeader);
  }

  $('#learnResult').addEventListener('click', (e) => {
    const t = e.target.closest('.tile[data-i]');
    if (t) selectTile(+t.dataset.i);
    const s = e.target.closest('[data-say]');
    if (s) sayAloud(s.dataset.say);
    const w = e.target.closest('[data-learn]');
    if (w) { $('#learnInput').value = w.dataset.learn; learn(w.dataset.learn); }
    const add = e.target.closest('[data-add]');
    if (add) saveCard(add.dataset.add, add.dataset.meaning || '', 'word', add);
  });

  function selectTile(i) {
    $$('.tile').forEach((t) => t.classList.toggle('sel', +t.dataset.i === i));
    const ak = current.analysis.aksharas[i];
    const pieces = ak.parts.filter((p) => p.role !== 'virama-join' && p.role !== 'joiner');
    const eq = pieces.map((p) => {
      const sign = ['vowel-sign', 'virama', 'modifier', 'nukta'].includes(p.role);
      const shown = sign ? `◌${p.ch}` : p.ch;
      return `<span class="p ${sign ? 'sign' : ''}">${esc(shown)}</span>`;
    }).join('<span>+</span>');
    const rows = ak.details.map((d) => `
      <li><span class="pc ${d.role === 'inherent' ? 'inh' : ''}">${d.role === 'inherent' ? 'a' : esc(['vowel-sign', 'virama', 'modifier', 'nukta'].includes(d.role) ? `◌${d.ch}` : d.ch)}</span>
      <span class="pl">${esc(d.label)}</span></li>`).join('');
    $('#tileDetail').innerHTML = `
      <div class="glass detail rise">
        <div class="head">
          <div class="g">${esc(ak.text)}</div>
          <div><div class="easy grad-text" style="font-size:20px;font-weight:800">${esc(ak.easy)}</div><div class="iso dim">${esc(ak.iso)}</div></div>
          <div class="spacer"></div>
          ${sayBtn(ak.text)}
          <button class="iconbtn" data-add="${esc(ak.text)}" title="Save this glyph">＋</button>
        </div>
        <div class="equation">${eq}<span>=</span><span class="p">${esc(ak.text)}</span></div>
        <ul class="parts">${rows}</ul>
      </div>`;
  }

  async function explain() {
    if (!current) return;
    const box = $('#aiBox');
    box.innerHTML = `<div class="glass loading"><span class="spinner"></span> Asking Gemini what this means…</div>`;
    const r = await send({ type: 'explain', text: current.text, title: current.title });
    if (!r.ok) return showError(box, r);
    const d = r.data;
    current.meaning = d.translation || '';
    const words = (d.words || []).map((w) => `
      <div class="word">
        <span class="k" data-learn="${esc(w.kannada)}" title="Break this word down">${esc(w.kannada)}</span>
        <span class="e">${esc(w.easy)}</span>
        <button class="iconbtn add" data-add="${esc(w.kannada)}" data-meaning="${esc(w.meaning)}" title="Save word">＋</button>
        <span class="m">${esc(w.meaning)}${w.note ? ` · <span class="dim">${esc(w.note)}</span>` : ''}</span>
      </div>`).join('');
    box.innerHTML = `
      <div class="glass ai rise">
        <div class="title"><span class="spark">✨ Meaning</span>${d.register ? `<span class="reg">${esc(d.register)}</span>` : ''}</div>
        <div class="translation">${esc(d.translation)}</div>
        ${d.literal ? `<div class="literal">Word by word: ${esc(d.literal)}</div>` : ''}
        ${words ? `<div class="words">${words}</div>` : ''}
        ${d.tip ? `<div class="tip">💡 ${esc(d.tip)}</div>` : ''}
      </div>`;
    S.addXp(2).then(refreshHeader);
  }

  function showError(box, r) {
    const needsKey = ['no_key', 'bad_key', 'model'].includes(r.code);
    box.innerHTML = `<div class="error rise">${esc(r.error)}${needsKey ? '<br/><button class="btn small" data-goto="settings">Open settings</button>' : ''}</div>`;
    const g = box.querySelector('[data-goto]');
    if (g) g.onclick = () => showTab('settings');
  }

  // ======================= SPEAK =======================
  let tone = 'casual';
  $('#tone').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tone]');
    if (!b) return;
    tone = b.dataset.tone;
    $$('#tone button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#speakBtn').addEventListener('click', () => speak($('#speakInput').value));
  $('#speakInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') speak($('#speakInput').value); });

  async function speak(text) {
    text = (text || '').trim();
    const box = $('#speakResult');
    if (!text) return;
    if (K.hasKannada(text)) { $('#learnInput').value = text; showTab('learn'); learn(text); return; }
    box.innerHTML = `<div class="glass loading"><span class="spinner"></span> Finding how people in Bengaluru say it…</div>`;
    const r = await send({ type: 'speak', text, tone });
    if (!r.ok) return showError(box, r);
    const d = r.data;
    const alts = (d.alternatives || []).map((a) => `
      <div class="alt"><div class="k" data-learn="${esc(a.kannada)}">${esc(a.kannada)}</div>
      <div class="e grad-text" style="font-weight:700;font-size:12.5px">${esc(a.easy)}</div>
      <div class="muted small">${esc(a.when)}</div></div>`).join('');
    box.innerHTML = `
      <div class="glass hero rise">
        <div class="label" style="margin-bottom:6px">${esc(text)}</div>
        <div class="big">${esc(d.kannada)}</div>
        <div class="easy grad-text">${esc(d.easy)}</div>
        <div class="iso">${esc(d.iso)}</div>
        ${d.literal ? `<div class="meta">Word by word: ${esc(d.literal)}</div>` : ''}
        <div class="actions">
          <button class="btn small" data-learn="${esc(d.kannada)}">Break it down</button>
          <button class="btn ghost small" data-add="${esc(d.kannada)}" data-meaning="${esc(text)}">＋ Save card</button>
          ${sayBtn(d.kannada)}
        </div>
      </div>
      ${(d.notes || alts || d.reply) ? `<div class="glass ai rise">
        ${d.notes ? `<div class="tip" style="margin-top:0">💡 ${esc(d.notes)}</div>` : ''}
        ${alts ? `<div class="label" style="margin-top:12px">Other ways to say it</div>${alts}` : ''}
        ${d.reply ? `<div class="reply"><div class="label" style="margin-bottom:6px">You may hear back</div>
          <div class="k" data-learn="${esc(d.reply.kannada)}">${esc(d.reply.kannada)}</div>
          <div class="e grad-text" style="font-weight:700;font-size:12.5px">${esc(d.reply.easy)}</div>
          <div class="muted small">${esc(d.reply.meaning)}</div></div>` : ''}
      </div>` : ''}`;
    S.addXp(2).then(refreshHeader);
  }

  $('#speakResult').addEventListener('click', (e) => {
    const w = e.target.closest('[data-learn]');
    if (w) { $('#learnInput').value = w.dataset.learn; showTab('learn'); learn(w.dataset.learn); return; }
    const add = e.target.closest('[data-add]');
    if (add) saveCard(add.dataset.add, add.dataset.meaning || '', 'phrase', add);
    const s = e.target.closest('[data-say]');
    if (s) sayAloud(s.dataset.say);
  });

  function renderPhrasebook() {
    const groups = {};
    for (const p of window.PHRASES) (groups[p.tag] = groups[p.tag] || []).push(p);
    $('#phrasebook').innerHTML = Object.entries(groups).map(([tag, list]) => `
      <div class="glass phrase-group">
        <div class="label">${esc(tag)}</div>
        ${list.map((p) => `<div class="phrase" data-learn="${esc(p.kn)}">
            <span class="k">${esc(p.kn)}</span>
            <span class="e">${esc(K.transliterate(p.kn))}</span>
            <span class="m">${esc(p.en)}</span>
            <button class="iconbtn side" data-add="${esc(p.kn)}" data-meaning="${esc(p.en)}" title="Save">＋</button>
          </div>`).join('')}
      </div>`).join('');
  }
  $('#phrasebook').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); saveCard(add.dataset.add, add.dataset.meaning, 'phrase', add); return; }
    const p = e.target.closest('[data-learn]');
    if (p) {
      const en = window.PHRASES.find((x) => x.kn === p.dataset.learn)?.en || '';
      $('#learnInput').value = p.dataset.learn; showTab('learn'); learn(p.dataset.learn);
      if (current) current.meaning = en;
    }
  });

  // ======================= CARDS =======================
  async function renderCards() {
    const list = await S.cards();
    const due = await S.dueCards();
    const st = await S.streak();
    const mastered = list.filter((c) => c.box >= 5).length;
    $('#stats').innerHTML = `
      <div class="glass stat hot"><b>${due.length}</b><span>Due</span></div>
      <div class="glass stat"><b>${list.length}</b><span>Saved</span></div>
      <div class="glass stat" title="Cards at the top level after several successful reviews"><b>${mastered}</b><span>Cards mastered</span></div>
      <div class="glass stat"><b>${st.best}</b><span>Best 🔥</span></div>`;
    $('#reviewBtn').disabled = due.length === 0;
    $('#reviewBtn').textContent = due.length ? `Review ${due.length} due card${due.length === 1 ? '' : 's'}` : 'Nothing due — nice!';
    $('#deckCount').textContent = list.length ? `${list.length} card${list.length === 1 ? '' : 's'}` : '';
    $('#deck').innerHTML = list.length ? list.map((c) => `
      <div class="glass deck-item">
        <span class="k" data-learn="${esc(c.front)}">${esc(c.front)}</span>
        <span class="boxdots" title="Level ${c.box} of 6">${[1, 2, 3, 4, 5, 6].map((n) => `<i class="${n <= c.box ? 'on' : ''}"></i>`).join('')}</span>
        <button class="iconbtn" data-del="${c.id}" title="Remove">✕</button>
        <span class="e">${esc(c.easy || K.transliterate(c.front))}</span>
        <span class="m">${esc(c.meaning || '')}</span>
      </div>`).join('') : `<div class="glass empty"><span class="kn">ಖಾಲಿ</span>No cards yet. Select Kannada on any page and tap ＋ Save — or try the alphabet drill.</div>`;
  }
  $('#deck').addEventListener('click', async (e) => {
    const d = e.target.closest('[data-del]');
    if (d) { await S.removeCard(d.dataset.del); renderCards(); refreshHeader(); return; }
    const l = e.target.closest('[data-learn]');
    if (l) { $('#learnInput').value = l.dataset.learn; showTab('learn'); learn(l.dataset.learn); }
  });

  // The 22 most common consonants: used for drill forms and answer options, so choices look realistic.
  const COMMON_CONS = K.CURRICULUM.filter((g) => K.CONSONANTS[g]).slice(0, 22);
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let quiz = null;
  async function startQuiz(kind) {
    const deck = await S.cards();
    const starter = K.starterDeck();
    let items;
    if (kind === 'review') {
      items = shuffle(await S.dueCards()).slice(0, 15).map((c) => ({ id: c.id, front: c.front, easy: c.easy || K.transliterate(c.front), meaning: c.meaning }));
    } else {
      // Mix plain letters with random kagunita forms so the drill isn't too easy.
      const forms = shuffle(COMMON_CONS).slice(0, 4).map((c) => shuffle(K.kagunita(c).slice(1, 13))[0]).map((f) => ({ front: f.form, easy: f.easy }));
      items = shuffle(shuffle(starter).slice(0, 6).concat(forms));
    }
    if (!items.length) return;
    const pool = [...new Set(deck.map((c) => c.easy || K.transliterate(c.front)).concat(starter.map((s) => s.easy)).concat(
      COMMON_CONS.flatMap((c) => K.kagunita(c).slice(0, 13).map((f) => f.easy)),
    ))];
    quiz = { kind, items, i: 0, right: 0, pool };
    renderQuestion();
    $('#quiz').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#reviewBtn').addEventListener('click', () => startQuiz('review'));
  $('#drillBtn').addEventListener('click', () => startQuiz('drill'));

  // ======================= TODAY'S 5 MINUTES =======================
  const NEW_PER_DAY = 3;
  const fmt = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const glyphLabel = (g) => (K.SIGNS.includes(g) ? `◌${g}` : g);
  const glyphEasy = (g) => (K.SIGNS.includes(g) ? K.signInfo(g).easy : K.transliterate(g));

  async function etaText() {
    const m = await S.mastery();
    const notMet = K.CURRICULUM.filter((g) => !S.isMet(m, g)).length;
    const days = Math.ceil(notMet / NEW_PER_DAY);
    return notMet === 0 ? "You've met every glyph — now it's all about reading real words."
      : `At ${NEW_PER_DAY} new glyphs a day, you'll have met all ${K.CURRICULUM.length} in about ${days} day${days === 1 ? '' : 's'}.`;
  }

  async function renderDaily() {
    const box = $('#daily');
    const done = await S.practicedToday();
    const st = await S.streak();
    const next = await S.nextNewGlyphs(NEW_PER_DAY);
    const eta = await etaText();
    box.innerHTML = done
      ? `<div class="glass daily done rise"><div class="dl-top"><div><div class="label">Today's 5 minutes</div>
          <div class="dl-title">✓ Done for today${st.count ? ` · 🔥 ${st.count}` : ''}</div></div>
          <button class="btn ghost small" id="dailyBtn">Another round</button></div>
          <div class="muted small">${esc(eta)}</div></div>`
      : `<div class="glass daily rise"><div class="dl-top"><div><div class="label">Today's 5 minutes</div>
          <div class="dl-title">${next.length ? `New today: <span class="kn dl-new">${next.map((g) => esc(glyphLabel(g))).join(' ')}</span>` : 'Review + reading practice'}</div></div>
          <button class="btn" id="dailyBtn">▶ Start</button></div>
          <div class="muted small">${esc(eta)}</div></div>`;
    $('#dailyBtn').onclick = () => startDaily();
  }

  // Only count time you're actually practising: gaps over 2 minutes (panel left open) don't count.
  const IDLE_MS = 2 * 60 * 1000;
  // Practice time grows each tick while your last click was under 2 minutes ago.
  function tickTimer() {
    const now = Date.now();
    if (now - quiz.last < IDLE_MS) quiz.active += now - quiz.tick;
    quiz.tick = now;
  }
  function touchTimer() {
    if (!quiz || quiz.kind !== 'daily') return;
    tickTimer();
    quiz.last = Date.now();
  }

  let timer = null;
  async function startDaily() {
    showTab('cards');
    const m = await S.mastery();
    const newGlyphs = await S.nextNewGlyphs(NEW_PER_DAY);
    const items = [];
    // 1) Meet each new glyph, then read it straight away.
    for (const g of newGlyphs) {
      items.push({ intro: true, glyph: g });
      const ex = K.examplesFor(g);
      const front = K.SIGNS.includes(g) ? ex[Math.floor(Math.random() * ex.length)] : g;
      items.push({ front, easy: K.transliterate(front) });
    }
    // 2) Use them: a form of each new consonant with a vowel sign.
    for (const g of newGlyphs.filter((x) => K.CONSONANTS[x])) {
      const f = shuffle(K.examplesFor(g))[0];
      items.push({ front: f, easy: K.transliterate(f) });
    }
    // 3) Spaced review: due cards, topped up with glyphs you've met but not mastered.
    const due = shuffle(await S.dueCards()).slice(0, 6).map((c) => ({ id: c.id, front: c.front, easy: c.easy || K.transliterate(c.front), meaning: c.meaning }));
    items.push(...due);
    if (due.length < 4) {
      const learning = shuffle(K.CURRICULUM.filter((g) => S.isMet(m, g) && S.level(m, g) < 5 && !newGlyphs.includes(g)));
      for (const g of learning.slice(0, 4 - due.length)) {
        const front = K.SIGNS.includes(g) ? shuffle(K.examplesFor(g))[0] : g;
        items.push({ front, easy: K.transliterate(front) });
      }
    }
    // Top up to at least 8 questions with new consonants wearing other vowel signs.
    const metCons = K.CURRICULUM.filter((g) => K.CONSONANTS[g] && (S.isMet(m, g) || newGlyphs.includes(g)));
    const signs = ['ಾ', 'ಿ', 'ು', 'ೆ', 'ೊ', 'ೀ', 'ೂ'];
    for (let guard = 0; items.filter((x) => !x.intro).length < 7 && metCons.length && guard < 20; guard++) {
      const f = metCons[Math.floor(Math.random() * metCons.length)] + signs[Math.floor(Math.random() * signs.length)];
      if (!items.some((x) => x.front === f)) items.push({ front: f, easy: K.transliterate(f) });
    }
    // 4) Read a real phrase, choosing the one whose glyphs you know best.
    const met = new Set([...K.CURRICULUM.filter((g) => S.isMet(m, g)), ...newGlyphs]);
    const phrase = window.PHRASES
      .map((p) => ({ p, score: K.glyphKeys(p.kn).filter((g) => met.has(g)).length / K.glyphKeys(p.kn).length }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)[Math.floor(Math.random() * 3)].p;
    items.push({ front: phrase.kn, easy: K.transliterate(phrase.kn), meaning: phrase.en, reading: true });

    await S.markIntroduced(newGlyphs);
    const deck = await S.cards();
    const pool = [...new Set(deck.map((c) => c.easy || K.transliterate(c.front))
      .concat(K.starterDeck().map((x) => x.easy))
      .concat(COMMON_CONS.flatMap((c) => K.kagunita(c).slice(0, 13).map((f) => f.easy)))
      .concat(window.PHRASES.map((p) => K.transliterate(p.kn))))];
    quiz = { kind: 'daily', items, i: 0, right: 0, asked: 0, pool, start: Date.now(), active: 0, last: Date.now(), tick: Date.now() };
    clearInterval(timer);
    timer = setInterval(() => {
      const t = $('#timer');
      if (!t || !quiz || quiz.kind !== 'daily') { clearInterval(timer); return; }
      tickTimer();
      if (Date.now() - quiz.last >= IDLE_MS) { t.textContent = '⏸ paused'; t.classList.remove('over'); return; }
      const left = 5 * 60 * 1000 - quiz.active;
      t.textContent = left > 0 ? `${fmt(left)} left` : `+${fmt(-left)} bonus`;
      t.classList.toggle('over', left <= 0);
    }, 500);
    renderQuestion();
    $('#quiz').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderIntro(q) {
    const g = q.glyph;
    const sign = K.SIGNS.includes(g) ? K.signInfo(g) : null;
    const pct = Math.round((quiz.i / quiz.items.length) * 100);
    const ex = K.examplesFor(g);
    $('#quiz').innerHTML = `
      <div class="glass quiz intro rise">
        <div class="progress"><i style="width:${pct}%"></i></div>
        <div class="qhead"><span class="label">New glyph</span><span class="timer" id="timer"></span></div>
        <div class="q">${esc(glyphLabel(g))}</div>
        <div class="intro-easy grad-text">${esc(glyphEasy(g))}</div>
        <div class="muted">${esc(sign ? sign.name : K.soundOf(g))}</div>
        ${ex.length ? `<div class="intro-ex">${ex.map((f) => `<span><b class="kn">${esc(f)}</b> ${esc(K.transliterate(f))}</span>`).join('')}</div>` : ''}
        <div style="margin-top:14px"><button class="btn" id="gotIt">Got it →</button></div>
      </div>`;
  }

  function distractors(correct, pool) {
    // Prefer options of a similar length so the answer isn't obvious.
    const near = shuffle(pool.filter((p) => p !== correct && Math.abs(p.length - correct.length) <= 2));
    const far = shuffle(pool.filter((p) => p !== correct));
    return [...new Set(near.concat(far))].slice(0, 3);
  }

  function renderQuestion() {
    const q = quiz.items[quiz.i];
    if (q.intro) return renderIntro(q);
    const options = shuffle([q.easy, ...distractors(q.easy, quiz.pool)]);
    const pct = Math.round((quiz.i / quiz.items.length) * 100);
    $('#quiz').innerHTML = `
      <div class="glass quiz rise">
        <div class="progress"><i style="width:${pct}%"></i></div>
        <div class="qhead"><span class="label">${quiz.kind === 'review' ? 'Review' : quiz.kind === 'daily' ? "Today's 5 minutes" : 'Alphabet drill'} · ${quiz.i + 1} / ${quiz.items.length}</span>${quiz.kind === 'daily' ? '<span class="timer" id="timer"></span>' : ''}</div>
        <div class="q ${[...q.front].length > 4 ? 'long' : ''}">${esc(q.front)}</div>
        <div class="prompt">${q.reading ? 'Read a real phrase — how does it sound?' : 'How do you read this?'}</div>
        <div class="options">${options.map((o) => `<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div>`;
  }

  $('#quiz').addEventListener('click', async (e) => {
    touchTimer();
    const o = e.target.closest('.opt');
    if (o && !o.disabled) {
      const q = quiz.items[quiz.i];
      const correct = o.dataset.o === q.easy;
      $$('.opt').forEach((b) => { b.disabled = true; if (b.dataset.o === q.easy) b.classList.add('right'); });
      if (!correct) o.classList.add('wrong');
      if (correct) quiz.right++;
      if (q.id) await S.grade(q.id, correct); else await S.addXp(correct ? 3 : 1);
      await S.creditGlyphs(q.front, correct);
      refreshHeader();
      const a = K.analyze(q.front);
      $('#fb').innerHTML = `${correct ? '<b class="ok">Correct!</b>' : `<b class="bad">It's “${esc(q.easy)}”.</b>`} ${q.meaning ? `Means <b>${esc(q.meaning)}</b>. ` : ''}<span class="dim">${esc(a.iso)}</span>
        <div style="margin-top:10px"><button class="btn small" id="nextQ">${quiz.i + 1 < quiz.items.length ? 'Next →' : 'Finish'}</button></div>`;
      $('#nextQ').focus();
      return;
    }
    if (e.target.id === 'gotIt' || e.target.id === 'nextQ') {
      quiz.i++;
      if (quiz.i < quiz.items.length) renderQuestion();
      else if (quiz.kind === 'daily') {
        clearInterval(timer);
        const asked = quiz.items.filter((x) => !x.intro).length;
        await S.markDailyDone();
        await S.addXp(5);
        const p = await S.masteryProgress();
        const st = await S.streak();
        const set = await S.settings();
        $('#quiz').innerHTML = `<div class="glass quiz rise">
          <div class="label">Today's 5 minutes · done in ${fmt(quiz.active)}</div>
          <div class="done-big grad-text">🔥 ${st.count}</div>
          <div class="muted">${quiz.right} of ${asked} right · ${p.mastered}/${p.total} glyphs mastered</div>
          <p class="muted small" style="margin:10px 0 0">${esc(await etaText())}</p>
          <p class="dim small" style="margin:6px 0 0">${set.reminder ? `See you tomorrow — reminder at ${esc(set.reminderTime)}.` : 'See you tomorrow!'}</p>
          <div class="row" style="justify-content:center"><button class="btn ghost small" id="again">Extra drill</button></div></div>`;
        quiz.kind = 'drill';
        renderCards(); renderDaily(); refreshHeader();
      } else {
        const score = Math.round((quiz.right / quiz.items.length) * 100);
        $('#quiz').innerHTML = `<div class="glass quiz rise">
          <div class="label">Session complete</div>
          <div class="done-big grad-text">${score}%</div>
          <div class="muted">${quiz.right} of ${quiz.items.length} right · ${score >= 80 ? 'ಚೆನ್ನಾಗಿದೆ! (Well done!)' : 'ಪರವಾಗಿಲ್ಲ — keep going!'}</div>
          <div class="row" style="justify-content:center"><button class="btn small" id="again">Another round</button></div></div>`;
        renderCards();
      }
    }
    if (e.target.id === 'again') startQuiz(quiz.kind === 'review' && (await S.dueCards()).length ? 'review' : 'drill');
  });

  // ======================= ALPHABET =======================
  let selectedLetter = null;
  function letterCell(ch, m, label) {
    const lvl = S.level(m, ch);
    const shown = K.SIGNS.includes(ch) ? `◌${ch}` : ch;
    const t = label ?? (K.SIGNS.includes(ch) ? K.signInfo(ch).easy : K.transliterate(ch));
    return `<div class="letter lvl-${lvl} ${ch === selectedLetter ? 'sel' : ''}" data-letter="${esc(ch)}" title="Mastery ${lvl}/5">
      <div class="g">${esc(shown)}</div><div class="t">${esc(t)}</div><i class="pip"></i></div>`;
  }
  async function renderAlphabet() {
    const A = K.ALPHABET;
    const m = await S.mastery();
    const p = await S.masteryProgress();
    const pct = Math.round((p.mastered / p.total) * 100);
    const cell = (ch) => letterCell(ch, m);
    $('#alphabet').innerHTML = `
      <div class="glass mastery-head">
        <div class="mh-top"><div><div class="label">Glyph mastery</div>
          <div class="mh-num"><b class="grad-text">${p.mastered}</b> / ${p.total} glyphs you can read unaided</div></div>
          <div class="mh-pct">${pct}%</div></div>
        <div class="mh-bar"><i style="width:${pct}%"></i></div>
        <div class="legend"><span><i class="lvl-0"></i>new</span><span><i class="lvl-1"></i>learning</span><span><i class="lvl-3"></i>mastered</span><span><i class="lvl-5"></i>fluent</span></div>
        <p class="dim small" style="margin:8px 0 0">Mastered glyphs lose their hints in Reading glasses — so the web gets harder as you get better.</p>
      </div>
      <div class="glass abc"><div class="label">Vowels <span class="kn">ಸ್ವರಗಳು</span></div>
        <div class="grid c7">${A.vowels.map(cell).join('')}</div></div>
      <div class="glass abc"><div class="label">Vowel signs <span class="kn">ಗುಣಿತ ಚಿಹ್ನೆಗಳು</span></div>
        <div class="grid c5">${K.SIGNS.map(cell).join('')}</div></div>
      <div class="glass abc"><div class="label">Grouped consonants <span class="kn">ವರ್ಗೀಯ ವ್ಯಂಜನಗಳು</span></div>
        <div class="grid c5">${A.vargeeya.flat().map(cell).join('')}</div>
        <p class="dim small" style="margin:10px 2px 0">Rows go from the back of the mouth (ಕ) to the lips (ಪ). Columns: plain · breathy · voiced · voiced-breathy · nasal.</p></div>
      <div class="glass abc"><div class="label">Other consonants <span class="kn">ಅವರ್ಗೀಯ ವ್ಯಂಜನಗಳು</span></div>
        <div class="grid c5">${A.avargeeya.map(cell).join('')}</div></div>`;
  }

  async function showLetter(ch) {
    selectedLetter = ch;
    $$('#alphabet .letter').forEach((x) => x.classList.toggle('sel', x.dataset.letter === ch));
    const m = await S.mastery();
    const lvl = S.level(m, ch);
    const sign = K.SIGNS.includes(ch) ? K.signInfo(ch) : null;
    const isCons = !!K.CONSONANTS[ch];
    const forms = isCons ? K.kagunita(ch)
      : sign ? ['ಕ', 'ನ', 'ಮ', 'ಸ', 'ರ'].map((c) => ({ form: c + ch, easy: K.transliterate(c + ch) })) : [];
    const known = lvl >= S.MASTERED;
    $('#letterDetail').innerHTML = `
      <div class="glass detail rise">
        <div class="head">
          <div class="g">${esc(sign ? `◌${ch}` : ch)}</div>
          <div><div class="easy grad-text" style="font-size:20px;font-weight:800">${esc(sign ? sign.easy : K.transliterate(ch))}</div>
          <div class="muted small">${esc(sign ? sign.name : K.soundOf(ch))}</div>
          <div class="lvlbar" title="Mastery ${lvl}/5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= lvl ? 'on' : ''}"></i>`).join('')}<span>${known ? 'mastered' : `level ${lvl}/5`}</span></div></div>
          <div class="spacer"></div>
          ${sayBtn(ch)}
          <button class="iconbtn" data-add="${esc(sign ? `ಕ${ch}` : ch)}" title="Save to deck">＋</button>
        </div>
        <button class="btn ghost small" data-known="${esc(ch)}" data-state="${known ? '1' : '0'}">${known ? '↺ Reset — I want to practise this' : '✓ I already know this'}</button>
        ${forms.length ? `<div class="label" style="margin-top:14px">${isCons ? `Kagunita — ${esc(ch)} with every vowel` : 'This sign on different consonants'}</div>
          <div class="kagunita">${forms.map((f) => `<div class="letter" data-form="${esc(f.form)}"><div class="g">${esc(f.form)}</div><div class="t">${esc(f.easy)}</div></div>`).join('')}</div>
          <p class="dim small" style="margin:10px 2px 0">Tap any form to see how it's built.</p>` : ''}
      </div>`;
    $('#letterDetail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  $('#alphabet').addEventListener('click', (e) => {
    const l = e.target.closest('[data-letter]');
    if (l) showLetter(l.dataset.letter);
  });
  $('#letterDetail').addEventListener('click', async (e) => {
    const k = e.target.closest('[data-known]');
    if (k) {
      await S.markKnown(k.dataset.known, k.dataset.state !== '1');
      await renderAlphabet();
      showLetter(k.dataset.known);
      toast(k.dataset.state !== '1' ? 'Marked as mastered — hints fade on the web' : 'Back in practice');
    }
  });
  $('#letterDetail').addEventListener('click', (e) => {
    const f = e.target.closest('[data-form]');
    if (f) { $('#learnInput').value = f.dataset.form; showTab('learn'); learn(f.dataset.form); return; }
    const add = e.target.closest('[data-add]');
    if (add) saveCard(add.dataset.add, K.soundOf(add.dataset.add), 'glyph', add);
    const s = e.target.closest('[data-say]');
    if (s) sayAloud(s.dataset.say);
  });

  // ======================= SETTINGS =======================
  async function loadSettings() {
    const s = await S.settings();
    $('#apiKey').value = s.apiKey;
    $('#model').value = s.model;
    $('#overlay').checked = s.overlay;
    $('#englishBubble').checked = s.englishBubble;
    $('#guessFirst').checked = s.guessFirst;
    $('#reminder').checked = s.reminder;
    $('#reminderTime').value = s.reminderTime;
  }
  $('#guessFirst').onchange = (e) => S.saveSettings({ guessFirst: e.target.checked });
  $('#reminder').onchange = (e) => { S.saveSettings({ reminder: e.target.checked }); toast(e.target.checked ? `Daily reminder on (${$('#reminderTime').value})` : 'Daily reminder off'); };
  $('#reminderTime').onchange = (e) => { S.saveSettings({ reminderTime: e.target.value || '20:00' }); toast(`Reminder set for ${e.target.value}`); };
  $('#showKey').onclick = () => {
    const i = $('#apiKey');
    i.type = i.type === 'password' ? 'text' : 'password';
    $('#showKey').textContent = i.type === 'password' ? 'Show' : 'Hide';
  };
  $('#saveKey').onclick = async () => {
    await S.saveSettings({ apiKey: $('#apiKey').value.trim(), model: $('#model').value });
    $('#keyStatus').innerHTML = '<span class="ok">Saved ✓</span>';
  };
  $('#testKey').onclick = async () => {
    await S.saveSettings({ apiKey: $('#apiKey').value.trim(), model: $('#model').value });
    $('#keyStatus').innerHTML = '<span class="spinner"></span>';
    const r = await send({ type: 'testKey' });
    $('#keyStatus').innerHTML = r.ok ? '<span class="ok">Key works ✓ ನಮಸ್ಕಾರ!</span>' : `<span class="bad">${esc(r.error)}</span>`;
  };
  $('#overlay').onchange = (e) => { S.saveSettings({ overlay: e.target.checked }); toast(e.target.checked ? 'Reading glasses on' : 'Reading glasses off'); };
  $('#englishBubble').onchange = (e) => S.saveSettings({ englishBubble: e.target.checked });
  $('#exportBtn').onclick = async () => {
    const blob = new Blob([JSON.stringify({ cards: await S.cards(), streak: await S.streak() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `akshara-cards-${S.today()}.json`;
    a.click();
  };
  $('#resetBtn').onclick = async () => {
    if (!confirm('Delete all cards, streak and settings?')) return;
    await new Promise((r) => chrome.storage.local.clear(r));
    loadSettings(); renderCards(); refreshHeader(); toast('Everything reset');
  };

  // ======================= hand-off from page / popup =======================
  function handlePending(p) {
    if (!p || Date.now() - p.ts > 120000) return;
    chrome.storage.session.remove('pending');
    if (p.mode === 'welcome') { $('#welcome').hidden = false; showTab('learn'); return; }
    if (p.mode === 'cards') { showTab('cards'); return; }
    if (p.mode === 'drill') { showTab('cards'); startQuiz('drill'); return; }
    if (p.mode === 'daily') { startDaily(); return; }
    if (p.mode === 'speak') { $('#speakInput').value = p.text || ''; showTab('speak'); if (p.text) speak(p.text); return; }
    $('#learnInput').value = p.text || '';
    showTab('learn');
    if (p.text) learn(p.text, p.title);
  }
  chrome.storage.session.get('pending', (r) => handlePending(r.pending));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes.pending?.newValue) handlePending(changes.pending.newValue);
    if (area === 'local' && (changes.cards || changes.streak)) refreshHeader();
    if (area === 'local' && (changes.dailyDone || changes.mastery)) renderDaily();
    if (area === 'local' && changes.mastery && $('[data-view="alphabet"]').classList.contains('active')) renderAlphabet();
  });

  // ---------- boot ----------
  renderPhrasebook();
  renderDaily();
  if (new URLSearchParams(location.search).get('session') === 'daily') startDaily();
  loadSettings();
  refreshHeader();
  requestAnimationFrame(moveInk);
  document.fonts.ready.then(moveInk);
})();
