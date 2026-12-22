/* Akshara — background service worker: context menu, side panel, AI calls. */
importScripts('lib/kannada.js', 'lib/store.js', 'lib/gemini.js');

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'akshara-learn', title: 'Break down “%s” with Akshara', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'akshara-speak', title: 'Say “%s” in Kannada', contexts: ['selection'] });
  });
  if (details.reason === 'install') {
    chrome.storage.session.set({ pending: { mode: 'welcome', ts: Date.now() } });
  }
});

// Hand text to the side panel. The panel listens for this key changing.
function queueForPanel(payload) {
  return chrome.storage.session.set({ pending: { ...payload, ts: Date.now() } });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = (info.selectionText || '').trim();
  // sidePanel.open must run synchronously inside the user gesture.
  chrome.sidePanel.open({ windowId: tab.windowId });
  const mode = info.menuItemId === 'akshara-speak' || !self.Kannada.hasKannada(text) ? 'speak' : 'learn';
  queueForPanel({ mode, text, title: tab.title || '' });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-panel' && tab) chrome.sidePanel.open({ windowId: tab.windowId });
});

const asError = (e) => ({ ok: false, error: e.message || String(e), code: e.code || 'unknown' });

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'openPanel') {
    // Called from the in-page bubble's click, so the user gesture is still active.
    const open = sender.tab
      ? chrome.sidePanel.open({ tabId: sender.tab.id })
      : Promise.reject(new Error('no tab'));
    queueForPanel({ mode: msg.mode || 'learn', text: msg.text || '', title: sender.tab?.title || '' });
    open.then(() => sendResponse({ ok: true })).catch((e) => sendResponse(asError(e)));
    return true;
  }
  if (msg.type === 'explain') {
    self.Gemini.explain(msg.text, msg.title).then((data) => sendResponse({ ok: true, data })).catch((e) => sendResponse(asError(e)));
    return true;
  }
  if (msg.type === 'speak') {
    self.Gemini.speak(msg.text, msg.tone).then((data) => sendResponse({ ok: true, data })).catch((e) => sendResponse(asError(e)));
    return true;
  }
  if (msg.type === 'testKey') {
    self.Gemini.testKey().then((ok) => sendResponse({ ok })).catch((e) => sendResponse(asError(e)));
    return true;
  }
  return false;
});

// ---------- Daily reminder: a nudge at your chosen time, quiet if you've already practised ----------
const ALARM = 'akshara-daily';

function nextOccurrence(hhmm) {
  const [h, m] = (hhmm || '20:00').split(':').map(Number);
  const t = new Date();
  t.setHours(h, m, 0, 0);
  if (t.getTime() <= Date.now() + 1000) t.setDate(t.getDate() + 1);
  return t.getTime();
}

async function scheduleReminder() {
  const s = await self.Store.settings();
  await chrome.alarms.clear(ALARM);
  if (s.reminder) chrome.alarms.create(ALARM, { when: nextOccurrence(s.reminderTime), periodInMinutes: 24 * 60 });
}

async function refreshBadge() {
  const done = await self.Store.practicedToday();
  const s = await self.Store.settings();
  // A small dot on the toolbar icon until today's practice is done (only after the reminder time).
  const [h, m] = (s.reminderTime || '20:00').split(':').map(Number);
  const todayAt = new Date();
  todayAt.setHours(h, m, 0, 0);
  const due = s.reminder && !done && Date.now() >= todayAt.getTime();
  chrome.action.setBadgeBackgroundColor({ color: '#e0245e' });
  chrome.action.setBadgeText({ text: due ? '•' : '' });
}

function openDailySession() {
  chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel/index.html?session=daily') });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM) return;
  if (await self.Store.practicedToday()) return; // already did today's practice: stay quiet
  const st = await self.Store.streak();
  const p = await self.Store.masteryProgress();
  chrome.notifications.create('akshara-daily', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: st.count > 0 ? `🔥 Keep your ${st.count}-day streak` : 'ಅ  5 minutes of Kannada?',
    message: `Today's 5 minutes: 3 new glyphs + a quick review. You can read ${p.mastered} of ${p.total} glyphs so far.`,
    buttons: [{ title: 'Start now' }, { title: 'Later' }],
    priority: 1,
  });
  refreshBadge();
});

chrome.notifications.onClicked.addListener((id) => {
  if (id === 'akshara-daily') { chrome.notifications.clear(id); openDailySession(); }
});
chrome.notifications.onButtonClicked.addListener((id, button) => {
  if (id !== 'akshara-daily') return;
  chrome.notifications.clear(id);
  if (button === 0) openDailySession();
});

chrome.runtime.onStartup.addListener(() => { scheduleReminder(); refreshBadge(); });
chrome.runtime.onInstalled.addListener(() => { scheduleReminder(); refreshBadge(); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) {
    const a = changes.settings.oldValue || {};
    const b = changes.settings.newValue || {};
    if (a.reminder !== b.reminder || a.reminderTime !== b.reminderTime) scheduleReminder();
  }
  if (changes.streak || changes.settings || changes.dailyDone) refreshBadge();
});
