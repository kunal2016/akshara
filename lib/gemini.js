/*
 * Akshara — Gemini client (runs in the background service worker only).
 * The API key never leaves chrome.storage.local except in the request header to Google.
 */
(function (root) {
  'use strict';

  const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

  class GeminiError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  function parseJson(text) {
    const cleaned = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(cleaned); } catch (_) { /* fall through */ }
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new GeminiError('bad_json', 'Gemini replied in an unexpected format. Try again.');
  }

  async function call(prompt) {
    const { apiKey, model } = await root.Store.settings();
    if (!apiKey) throw new GeminiError('no_key', 'Add your free Gemini API key in Settings to use AI explanations.');

    let res;
    try {
      res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
    } catch (e) {
      throw new GeminiError('network', 'Could not reach Gemini. Check your internet connection.');
    }

    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error?.message || ''; } catch (_) { /* ignore */ }
      if (res.status === 400 && /api key/i.test(detail)) throw new GeminiError('bad_key', 'Gemini rejected the API key. Check it in Settings.');
      if (res.status === 403) throw new GeminiError('bad_key', 'This API key is not allowed to use Gemini. Create one at aistudio.google.com.');
      if (res.status === 404) throw new GeminiError('model', `Model "${model}" is not available for your key. Pick another model in Settings.`);
      if (res.status === 429) throw new GeminiError('rate', 'Free-tier limit reached for now. Wait a minute, or switch to Flash-Lite in Settings.');
      throw new GeminiError('http', `Gemini error ${res.status}${detail ? `: ${detail}` : ''}`);
    }

    const data = await res.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('');
    if (!text) throw new GeminiError('empty', 'Gemini returned no answer (it may have been blocked). Try different text.');
    return parseJson(text);
  }

  // Add our own reliable transliteration to every Kannada string Gemini returns.
  function withTranslit(kn) {
    const a = root.Kannada.analyze(kn || '');
    return { kannada: a.text, easy: a.easy, iso: a.iso };
  }

  async function explain(text, pageTitle = '') {
    const clipped = text.slice(0, 600);
    const out = await call(`You are a warm, practical Kannada tutor for an English-speaking adult learner living in Karnataka.
Explain this Kannada text${pageTitle ? ` (seen on a web page titled "${pageTitle.slice(0, 120)}")` : ''}:
«${clipped}»

Reply with JSON only, exactly this shape:
{
  "translation": "natural English meaning",
  "literal": "word-by-word English gloss in Kannada word order",
  "register": "formal | neutral | casual | literary",
  "words": [ { "kannada": "word exactly as written", "meaning": "short English meaning", "note": "root or grammar hint, max 12 words" } ],
  "tip": "one practical tip for using or recognising this, max 30 words"
}
List at most 12 words, in the order they appear. Do not include transliteration.`);
    return {
      ...out,
      words: (Array.isArray(out.words) ? out.words : []).slice(0, 12).map((w) => ({ ...w, ...withTranslit(w.kannada) })),
    };
  }

  async function speak(english, tone = 'casual') {
    const out = await call(`You are a Kannada tutor helping an English speaker talk to people in Bengaluru.
Give natural SPOKEN Kannada (how people really talk, not bookish) for:
«${english.slice(0, 300)}»
Tone: ${tone === 'polite' ? 'polite / respectful (use ನೀವು forms)' : 'friendly everyday (still respectful to strangers)'}.

Reply with JSON only, exactly this shape:
{
  "kannada": "the sentence in Kannada script",
  "literal": "word-by-word English gloss",
  "notes": "when and how to say it, max 30 words",
  "alternatives": [ { "kannada": "another way to say it", "when": "max 10 words" } ],
  "reply": { "kannada": "a reply you are likely to hear back", "meaning": "its English meaning" }
}
At most 2 alternatives. Kannada script only in kannada fields, no transliteration.`);
    return {
      ...out,
      ...withTranslit(out.kannada),
      alternatives: (Array.isArray(out.alternatives) ? out.alternatives : []).slice(0, 2).map((a) => ({ ...a, ...withTranslit(a.kannada) })),
      reply: out.reply && out.reply.kannada ? { ...out.reply, ...withTranslit(out.reply.kannada) } : null,
    };
  }

  async function testKey() {
    const out = await call('Reply with JSON only: {"ok": true, "kannada": "ನಮಸ್ಕಾರ"}');
    return !!out.ok;
  }

  root.Gemini = { explain, speak, testKey, GeminiError };
})(typeof globalThis !== 'undefined' ? globalThis : this);
