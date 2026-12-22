# Akshara — Kannada Glyph Coach (Chrome extension)

![Akshara: guess-first, fading reading glasses and the glyph mastery map](docs/preview.png)

> **Google Lens reads it for you. Akshara teaches you to read it.**

Translators and transliterators do the reading *for* you, so you depend on them forever.
Akshara does the opposite: it **gives you less help as you improve**, until you can read
Kannada on any page without any help.

It's for two kinds of people:
- **Newcomers to Karnataka** who want to read signs, menus and messages, not just translate them.
- **Kannadigas who speak but can't read or write confidently**, e.g. after English-medium schooling or growing up outside the state.

**The product rule: no crutches.** Every feature has to build skill, not dependence. That's why there is no full-page auto-translate.

Built for **EAG V4 · Session 1 assignment** (Chrome extension + LLM API).

## Why not just use Google Lens?

Lens is great at getting *this one thing* done. It reads the sign or translates the form for you, and tomorrow you need it again. Akshara aims to make you stop needing any tool.

It also matters most exactly where Lens is weakest:
- **You can't check what you can't read.** Translate a form to English, fill it, and convert it back, and you submit Kannada text in your own name that you can't verify.
- **Names and addresses aren't translatable.** Machines get proper nouns wrong: ಸುರೇಶ್ vs ಸುರೆಶ್, ಲ vs ಳ. One wrong letter on an official form can mean a mismatched record.
- **Lens doesn't work everywhere.** It's no help with a handwritten form at an office counter, a conversation with an auto driver, or a bus board going past.

So Akshara deliberately has **no full-page translate**. Every feature gives you less help as you improve.

The finish line is a skill ladder, **Recognise → Read → Speak → Type → Write**, with a real final exam: *fill a Kannada form yourself.*

## FAQ: the hard questions

**"AI can already read and write Kannada. Why coach people at all?"**
- *Checking must be independent* (EAG V4, Session 1). The author of a piece of work shouldn't be its only checker, and as AI writes more Kannada in your name (forms, messages, replies), **you** become the reviewer. You can't review what you can't read. Akshara makes you able to check the AI.
- *Calculators didn't end maths class.* Number sense is how you catch a wrong answer, and script literacy does the same for AI translation.
- *Language is about people, not just transactions.* Holding a phone up mid-conversation is slow and awkward. Being greeted back in Kannada is the real goal.
- *Akshara is an AI tool, used as a coach.* Gemini handles judgment (meaning, natural speech), the offline engine handles accuracy, and every feature is designed to remove itself over time.

**"Why build for individuals instead of selling to companies?"**
It does both. **Individuals are how people find it; companies are who pays.**
- *Free for learners:* a Chrome extension spreads without a sales team, and learners provide the proof (streaks, mastery %, the form exam passed).
- *Paid for teams:* companies relocating staff to Karnataka (an onboarding benefit) and customer-facing teams (delivery, banking, telecom, retail, hospitals).
- *What they pay for:* job-specific phrase packs, a team progress dashboard, and more scripts on the same engine for staff posted to other states.
- *Why a coach beats "just use AI" for companies:* customers can tell whether staff speak a little Kannada or hold up a phone, and speaking it builds trust.

## Features

| | Feature | Needs AI key? |
|---|---|---|
| ಅ | **Glyph breakdown.** Select Kannada on any page and tap the bubble. Each akshara is split into consonant + ottakshara + vowel sign, e.g. ಸ್ಕಾ = ಸ + ಕ + ◌ಾ, with what each part does. | No, offline engine |
| ✨ | **Explain with AI.** Gemini gives a natural translation, a word-by-word gloss, the meaning of each word and a usage tip. | Yes |
| 🗣 | **Speak.** Type English and get everyday spoken Bengaluru Kannada, other ways to say it, and the reply you'll probably hear back. Selecting English on a page works too. | Yes |
| 🎯 | **Guess first.** Select a word and Akshara asks *you* to read it before revealing anything. A good guess raises your mastery of every glyph in it. | No |
| 👓 | **Fading reading glasses.** Hints above Kannada words on any site *fade as you learn*. Mastered syllables dim, and fully known words lose their hint (hover to peek). The web gets harder as you get better. | No |
| 🗺 | **Glyph mastery map.** All 62 glyphs (vowels, vowel signs, consonants) colour-coded new → learning → mastered → fluent. "I already know this" lets native speakers skip ahead. | No |
| ಕಾ | **Varnamale + Kagunita.** The full alphabet laid out by mouth position. Tap a consonant to see all 15 of its vowel forms. | No |
| 🃏 | **Flashcards.** Save any glyph, word or phrase. Leitner spaced repetition (6 levels), a 4-choice quiz, a daily streak and XP. | No |
| 📖 | **Starter phrasebook.** 19 survival phrases (auto, shop, directions) that work offline. | No |

### Engineering highlights (for the video)
- **Own Kannada engine** (`lib/kannada.js`): a Unicode-level akshara segmenter that handles conjuncts (ಕ್ಷ, ಸ್ತ್ರೀ), halant, sonne (ಂ), visarga and the ZWJ/ZWNJ joiners. Transliteration is rule-based, so it is **instant, free, offline and never hallucinated**. It has unit tests (`node tests/kannada.test.js`).
- **The LLM only does what needs an LLM** (meaning, natural speech). The engine adds its own transliteration to every Kannada string Gemini returns, so the romanisation stays consistent.
- **Built for more scripts.** Kannada, Telugu, Devanagari (Marathi/Hindi) and other Brahmic scripts share one structure. Adding a language is mostly a new data table plus a few rules (e.g. Marathi drops the final "a").
- **Manifest V3.** Service worker, side panel, a shadow-DOM bubble so page CSS can't break it, bundled fonts (Noto Sans Kannada + Inter).
- **Privacy.** The key, cards and streak live in `chrome.storage.local`. Text goes to Google only when you press Explain or Say.

## Install (2 minutes)
1. Unzip `akshara-extension.zip`.
2. Open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked**, and pick the `akshara` folder.
3. Pin the ಅ icon (puzzle-piece menu → pin).
4. Get a free Gemini key at https://aistudio.google.com/apikey, then open the panel → ⚙ → paste it → **Test key**.
5. Visit a Kannada site (e.g. https://kn.wikipedia.org or any Kannada news site), select a sentence, and tap **ಅ Break it down**.

Shortcuts: **Alt+K** opens the study panel. You can also right-click a selection → *Break down with Akshara* or *Say in Kannada*.

If the AI returns a "model not available" or "limit reached" error, switch the model in ⚙ Settings. Flash-Lite has the most free quota.

## Demo video script (≈ 2½ minutes)
1. **Hook (15 s):** "I live in Karnataka. Google Lens can read any sign *for* me, but a year later I still can't read it myself. Every tool is a crutch. So I built the opposite: **Akshara gives you less help as you get better.**"
   - **Answer the objections early (30 s):** *(Lens)* "Why not just use Lens? Lens reads it *for* you, so tomorrow you need it again. And when it fills a form in Kannada, you can't even check that it spelled your name right. Akshara is built the other way: every feature gives you less help as you improve, until you don't need any tool at all." *(AI)* "And whoever generates something shouldn't be its only checker, as this course taught. If AI writes Kannada in my name, I need to be able to check it."
2. **Guess first (25 s):** On a Kannada news page, select ಬೆಂಗಳೂರು. Akshara asks *me* to read it first. Type "bengaluru", get 🎯 Perfect, then see the syllable tiles.
3. **Glyph breakdown (25 s):** Select a longer sentence and tap ಸ್ಕಾ to show ಸ + ಕ (ottakshara) + ◌ಾ. "This runs offline on my own Kannada engine, so it never hallucinates."
4. **The signature moment: fading glasses (30 s):** Turn on Reading glasses. Words I've mastered have *no* hint, partly known words show only the syllables I'm still learning, and the rest are fully hinted. Then run one alphabet drill and come back: the hints have faded further. "The web gets harder as I get better."
5. **Mastery map (15 s):** The alphabet tab shows 62 glyphs, colour-coded with my % mastered. "I already know this" lets native speakers skip ahead.
6. **AI where it helps (20 s):** ✨ Explain gives the meaning plus the tip that people *say* ಇವತ್ತು but *write* ಇಂದು. Speak gives the auto fare question in everyday Bengaluru Kannada, and the reply I'll hear back.
7. **Roadmap + close (20 s):** "Free for learners, with paid phrase packs and team dashboards for companies that relocate staff here. Next is the Type step: a spelling trainer and a mock Kannada form as the final exam. No full-page translate, on purpose. And the engine fits every Indian script: Marathi, Hindi and Telugu are next."

## Files
```
manifest.json          MV3 manifest
background.js          context menus, side panel, Gemini calls
lib/kannada.js         offline Kannada engine (segment, explain, transliterate, alphabet)
lib/gemini.js          Gemini client (JSON prompts, friendly errors)
lib/store.js           settings, Leitner flashcards, streak/XP
lib/phrases.js         offline starter phrasebook
lib/theme.css          shared glossy theme + bundled fonts
sidepanel/             main study app (Learn · Speak · Cards · Alphabet · Settings)
popup/                 toolbar popup (streak ring, phrase of the day, toggles)
content/               in-page bubble (shadow DOM) + reading-glasses overlay
tests/                 engine unit tests
```
