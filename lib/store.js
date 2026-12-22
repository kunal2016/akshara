/*
 * Akshara — storage helpers: settings, flashcards (Leitner spaced repetition)
 * and the daily streak. Everything lives in chrome.storage.local on this device.
 */
(function (root) {
  'use strict';

  const DEFAULT_SETTINGS = {
    apiKey: '',
    model: 'gemini-3.6-flash',
    overlay: false,
    englishBubble: true,
    guessFirst: true,
    reminder: true,
    reminderTime: '20:00',
  };

  // Days until the next review, by Leitner box (1 = new / just missed).
  const INTERVAL_DAYS = [0, 0, 1, 3, 7, 16, 35];
  const MAX_BOX = 6;
  const DAY = 24 * 60 * 60 * 1000;

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const get = (key, fallback) => new Promise((resolve) => {
    chrome.storage.local.get(key, (r) => resolve(r[key] === undefined ? fallback : r[key]));
  });
  const set = (key, value) => new Promise((resolve) => chrome.storage.local.set({ [key]: value }, resolve));

  async function settings() {
    return { ...DEFAULT_SETTINGS, ...(await get('settings', {})) };
  }
  async function saveSettings(patch) {
    const next = { ...(await settings()), ...patch };
    await set('settings', next);
    return next;
  }

  async function cards() {
    return get('cards', []);
  }

  /** Add (or update) a card. Cards are unique by their Kannada text. */
  async function addCard({ front, meaning = '', kind = 'word', easy = '', iso = '' }) {
    front = (front || '').trim().normalize('NFC');
    if (!front) return null;
    const list = await cards();
    const existing = list.find((c) => c.front === front);
    if (existing) {
      if (meaning && !existing.meaning) existing.meaning = meaning;
      await set('cards', list);
      return { card: existing, isNew: false };
    }
    const card = {
      id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      front, meaning, kind, easy, iso,
      box: 1, due: Date.now(), created: Date.now(), right: 0, wrong: 0,
    };
    list.unshift(card);
    await set('cards', list);
    await addXp(2);
    return { card, isNew: true };
  }

  async function removeCard(id) {
    await set('cards', (await cards()).filter((c) => c.id !== id));
  }

  /** Grade a review: right answers move a card up a box, wrong ones send it back to box 1. */
  async function grade(id, correct) {
    const list = await cards();
    const c = list.find((x) => x.id === id);
    if (!c) return null;
    if (correct) { c.box = Math.min(MAX_BOX, c.box + 1); c.right++; } else { c.box = 1; c.wrong++; }
    c.due = Date.now() + INTERVAL_DAYS[c.box] * DAY;
    await set('cards', list);
    await addXp(correct ? 5 : 1);
    return c;
  }

  async function dueCards() {
    const now = Date.now();
    return (await cards()).filter((c) => c.due <= now);
  }

  async function streak() {
    const s = await get('streak', { lastDay: '', count: 0, best: 0, xpToday: 0, xpTotal: 0 });
    // A streak survives until a full day is skipped.
    const yesterday = new Date(Date.now() - DAY);
    const y = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    if (s.lastDay !== today() && s.lastDay !== y) s.count = 0;
    if (s.lastDay !== today()) s.xpToday = 0;
    return s;
  }

  async function addXp(points) {
    const s = await streak();
    if (s.lastDay !== today()) {
      s.count += 1;
      s.lastDay = today();
      s.xpToday = 0;
    }
    s.xpToday += points;
    s.xpTotal += points;
    s.best = Math.max(s.best, s.count);
    await set('streak', s);
    return s;
  }

  // ---------- Glyph mastery: level 0–5 per glyph; 3+ counts as "mastered" ----------
  const MASTERED = 3;
  async function mastery() {
    return get('mastery', {});
  }
  /** Credit (or debit) every glyph used in a piece of text after a quiz/guess. */
  async function creditGlyphs(text, correct) {
    const keys = root.Kannada.glyphKeys(text || '');
    if (!keys.length) return;
    const m = await mastery();
    for (const k of keys) {
      const e = m[k] || { l: 0, r: 0, w: 0 };
      if (correct) { e.l = Math.min(5, e.l + 1); e.r++; } else { e.l = Math.max(0, e.l - 1); e.w++; }
      e.t = Date.now();
      m[k] = e;
    }
    await set('mastery', m);
  }
  /** "I already know this" — for native speakers or quick placement. */
  async function markKnown(glyph, known = true) {
    const m = await mastery();
    const e = m[glyph] || { l: 0, r: 0, w: 0 };
    e.l = known ? Math.max(e.l, MASTERED) : 0;
    e.t = Date.now();
    m[glyph] = e;
    await set('mastery', m);
  }
  const level = (m, g) => (m[g] ? m[g].l : 0);
  const isMastered = (m, g) => level(m, g) >= MASTERED;
  /** A word is "known" when every glyph in it is mastered. */
  const knowsText = (m, text) => {
    const keys = root.Kannada.glyphKeys(text);
    return keys.length > 0 && keys.every((k) => isMastered(m, k));
  };
  /** "Met" = introduced in a daily session, or already mastered some other way. */
  const isMet = (m, g) => !!(m[g] && (m[g].i || m[g].l >= MASTERED));
  /** Mark glyphs as "introduced" in a daily session so they aren't offered as new again. */
  async function markIntroduced(glyphs) {
    const m = await mastery();
    for (const g of glyphs) m[g] = { ...(m[g] || { l: 0, r: 0, w: 0 }), i: 1, t: Date.now() };
    await set('mastery', m);
  }
  /** The next n glyphs in learning order that you haven't met yet. */
  async function nextNewGlyphs(n) {
    const m = await mastery();
    return root.Kannada.CURRICULUM.filter((g) => !isMet(m, g)).slice(0, n);
  }
  /** Done for today = finished the daily session, or earned 20+ XP some other way. */
  async function practicedToday() {
    const st = await streak();
    return (await get('dailyDone', '')) === today() || (st.lastDay === today() && st.xpToday >= 20);
  }
  const markDailyDone = () => set('dailyDone', today());

  async function masteryProgress() {
    const m = await mastery();
    const all = root.Kannada.skillList();
    return { mastered: all.filter((g) => isMastered(m, g)).length, total: all.length };
  }

  root.Store = {
    DEFAULT_SETTINGS, settings, saveSettings, cards, addCard, removeCard, grade, dueCards, streak, addXp, get, set, today,
    MASTERED, mastery, creditGlyphs, markKnown, level, isMastered, knowsText, masteryProgress,
    markIntroduced, nextNewGlyphs, practicedToday, markDailyDone, isMet,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
