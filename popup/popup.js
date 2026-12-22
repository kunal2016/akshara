/* Akshara — toolbar popup */
(async () => {
  'use strict';
  const K = window.Kannada;
  const S = window.Store;
  const $ = (s) => document.querySelector(s);

  // Grab the window id now so the click handler can open the panel synchronously.
  let windowId = null;
  chrome.windows.getCurrent((w) => { windowId = w.id; });

  function openPanel(pending) {
    if (windowId !== null) chrome.sidePanel.open({ windowId });
    if (pending) chrome.storage.session.set({ pending: { ...pending, ts: Date.now() } });
    setTimeout(() => window.close(), 150);
  }

  const st = await S.streak();
  const due = (await S.dueCards()).length;
  const total = (await S.cards()).length;
  $('#streak').textContent = st.count;
  $('#due').textContent = due;
  $('#total').textContent = total;
  $('#xp').textContent = st.xpToday;
  const mp = await S.masteryProgress();
  $('#glyphs').textContent = mp.mastered;
  $('#glyphsOf').textContent = `of ${mp.total} glyphs mastered`;
  // Ring fills toward a 50-XP daily goal.
  const pct = Math.min(1, st.xpToday / 50);
  requestAnimationFrame(() => { $('#bar').style.strokeDashoffset = String(169.6 * (1 - pct)); });

  // Same phrase all day, a new one tomorrow.
  const dayNo = Math.floor(Date.now() / 86400000);
  const p = window.PHRASES[dayNo % window.PHRASES.length];
  $('#wk').textContent = p.kn;
  $('#we').textContent = K.transliterate(p.kn);
  $('#wm').textContent = p.en;
  $('#wotd').onclick = () => openPanel({ mode: 'learn', text: p.kn });

  // The main button starts today's session until it's done, then just opens the panel.
  const done = await S.practicedToday();
  $('#open').textContent = done ? 'Open study panel' : "▶ Today's 5 minutes";
  $('#open').onclick = () => openPanel(done ? null : { mode: 'daily' });
  $('#review').textContent = due ? `Review ${due} due` : 'Review cards';
  $('#review').onclick = () => openPanel({ mode: 'cards' });
  $('#drill').onclick = () => openPanel({ mode: 'drill' });

  const s = await S.settings();
  $('#overlay').checked = s.overlay;
  $('#overlay').onchange = (e) => S.saveSettings({ overlay: e.target.checked });
})();
