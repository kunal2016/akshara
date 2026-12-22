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
