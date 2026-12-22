/*
 * Akshara — offline Kannada engine.
 * Splits Kannada text into aksharas (written syllables), explains every glyph
 * part, and transliterates to ISO 15919 and an easy-to-read English form.
 * No network needed. Works in content scripts, extension pages and Node.
 */
(function (root) {
  'use strict';

  const VIRAMA = '\u0CCD';
  const NUKTA = '\u0CBC';
  const ZWJ = '\u200D';
  const ZWNJ = '\u200C';

  // Independent vowels (ಸ್ವರಗಳು)
  const VOWELS = {
    'ಅ': { iso: 'a', easy: 'a', sound: 'a as in "about"' },
    'ಆ': { iso: 'ā', easy: 'aa', sound: 'a as in "father"' },
    'ಇ': { iso: 'i', easy: 'i', sound: 'i as in "sit"' },
    'ಈ': { iso: 'ī', easy: 'ee', sound: 'ee as in "see"' },
    'ಉ': { iso: 'u', easy: 'u', sound: 'u as in "put"' },
    'ಊ': { iso: 'ū', easy: 'oo', sound: 'oo as in "moon"' },
    'ಋ': { iso: 'r̥', easy: 'ru', sound: 'ru as in "rhythm" (short)' },
    'ೠ': { iso: 'r̥̄', easy: 'roo', sound: 'long ru' },
    'ಌ': { iso: 'l̥', easy: 'lu', sound: 'vocalic l (rare)' },
    'ೡ': { iso: 'l̥̄', easy: 'loo', sound: 'long vocalic l (rare)' },
    'ಎ': { iso: 'e', easy: 'e', sound: 'e as in "bet"' },
    'ಏ': { iso: 'ē', easy: 'e', sound: 'a as in "cake" (long e)' },
    'ಐ': { iso: 'ai', easy: 'ai', sound: 'ai as in "aisle"' },
    'ಒ': { iso: 'o', easy: 'o', sound: 'o as in "obey" (short)' },
    'ಓ': { iso: 'ō', easy: 'o', sound: 'o as in "go" (long)' },
    'ಔ': { iso: 'au', easy: 'au', sound: 'ou as in "loud"' },
  };

  // Vowel signs (ಗುಣಿತ ಚಿಹ್ನೆಗಳು) → the vowel they stand for
  const VOWEL_SIGNS = {
    'ಾ': { vowel: 'ಆ', name: 'deergha (ದೀರ್ಘ)' },
    'ಿ': { vowel: 'ಇ', name: 'gudisu (ಗುಡಿಸು)' },
    'ೀ': { vowel: 'ಈ', name: 'gudisu-deergha' },
    'ು': { vowel: 'ಉ', name: 'kombu (ಕೊಂಬು)' },
    'ೂ': { vowel: 'ಊ', name: 'kombu-deergha' },
    'ೃ': { vowel: 'ಋ', name: 'vatrasuli (ವಟ್ರಸುಳಿ)' },
    'ೄ': { vowel: 'ೠ', name: 'long vatrasuli' },
    'ೢ': { vowel: 'ಌ', name: 'vocalic l sign' },
    'ೣ': { vowel: 'ೡ', name: 'long vocalic l sign' },
    'ೆ': { vowel: 'ಎ', name: 'etva (ಎತ್ವ)' },
    'ೇ': { vowel: 'ಏ', name: 'ētva (ಏತ್ವ)' },
    'ೈ': { vowel: 'ಐ', name: 'aitva (ಐತ್ವ)' },
    'ೊ': { vowel: 'ಒ', name: 'otva (ಒತ್ವ)' },
    'ೋ': { vowel: 'ಓ', name: 'ōtva (ಓತ್ವ)' },
    'ೌ': { vowel: 'ಔ', name: 'autva (ಔತ್ವ)' },
  };

  // Consonants (ವ್ಯಂಜನಗಳು). iso/easy are WITHOUT the inherent vowel.
  const C = (iso, easy, group, sound) => ({ iso, easy, group, sound });
  const CONSONANTS = {
    'ಕ': C('k', 'k', 'velar', 'k as in "skin"'),
    'ಖ': C('kh', 'kh', 'velar', 'k with a puff of air'),
    'ಗ': C('g', 'g', 'velar', 'g as in "go"'),
    'ಘ': C('gh', 'gh', 'velar', 'g with a puff of air'),
    'ಙ': C('ṅ', 'ng', 'velar', 'ng as in "sing"'),
    'ಚ': C('c', 'ch', 'palatal', 'ch as in "church" (no puff)'),
    'ಛ': C('ch', 'chh', 'palatal', 'ch with a puff of air'),
    'ಜ': C('j', 'j', 'palatal', 'j as in "jam"'),
    'ಝ': C('jh', 'jh', 'palatal', 'j with a puff of air'),
    'ಞ': C('ñ', 'ny', 'palatal', 'ny as in "canyon"'),
    'ಟ': C('ṭ', 'T', 'retroflex', 't with tongue curled back'),
    'ಠ': C('ṭh', 'Th', 'retroflex', 'curled-back t with a puff'),
    'ಡ': C('ḍ', 'D', 'retroflex', 'd with tongue curled back'),
    'ಢ': C('ḍh', 'Dh', 'retroflex', 'curled-back d with a puff'),
    'ಣ': C('ṇ', 'N', 'retroflex', 'n with tongue curled back'),
    'ತ': C('t', 't', 'dental', 'soft t, tongue on teeth'),
    'ಥ': C('th', 'th', 'dental', 'soft t with a puff (not "thin")'),
    'ದ': C('d', 'd', 'dental', 'soft d, tongue on teeth'),
    'ಧ': C('dh', 'dh', 'dental', 'soft d with a puff'),
    'ನ': C('n', 'n', 'dental', 'n as in "no"'),
    'ಪ': C('p', 'p', 'labial', 'p as in "spin"'),
    'ಫ': C('ph', 'ph', 'labial', 'p with a puff (not "f")'),
    'ಬ': C('b', 'b', 'labial', 'b as in "bat"'),
    'ಭ': C('bh', 'bh', 'labial', 'b with a puff of air'),
    'ಮ': C('m', 'm', 'labial', 'm as in "map"'),
    'ಯ': C('y', 'y', 'approximant', 'y as in "yes"'),
    'ರ': C('r', 'r', 'approximant', 'tapped r'),
    'ಱ': C('ṟ', 'rr', 'approximant', 'archaic hard r'),
    'ಲ': C('l', 'l', 'approximant', 'l as in "love"'),
    'ವ': C('v', 'v', 'approximant', 'between v and w'),
    'ಶ': C('ś', 'sh', 'sibilant', 'sh as in "shine"'),
    'ಷ': C('ṣ', 'Sh', 'sibilant', 'sh with tongue curled back'),
    'ಸ': C('s', 's', 'sibilant', 's as in "sun"'),
    'ಹ': C('h', 'h', 'sibilant', 'h as in "hat"'),
    'ಳ': C('ḷ', 'L', 'approximant', 'l with tongue curled back'),
    'ೞ': C('ḻ', 'zh', 'approximant', 'archaic ḻ (rare)'),
  };

  const MODIFIERS = {
    'ಂ': { iso: 'ṁ', name: 'anusvara — sonne (ಸೊನ್ನೆ)', sound: 'nasal m/n' },
    'ಃ': { iso: 'ḥ', easy: 'ha', name: 'visarga (ವಿಸರ್ಗ)', sound: 'soft breathy h' },
    'ಁ': { iso: 'm̐', easy: 'n', name: 'candrabindu', sound: 'nasalised vowel' },
  };

  const DIGITS = '೦೧೨೩೪೫೬೭೮೯';

  const isConsonant = (ch) => Object.prototype.hasOwnProperty.call(CONSONANTS, ch);
  const isVowel = (ch) => Object.prototype.hasOwnProperty.call(VOWELS, ch);
  const isVowelSign = (ch) => Object.prototype.hasOwnProperty.call(VOWEL_SIGNS, ch);
  const isModifier = (ch) => Object.prototype.hasOwnProperty.call(MODIFIERS, ch);
  const isKannadaChar = (ch) => {
    const cp = ch.codePointAt(0);
    return cp >= 0x0C80 && cp <= 0x0CFF;
  };
  const hasKannada = (s) => /[\u0C80-\u0CFF]/.test(s || '');

  // The nasal an anusvara stands for depends on the next consonant.
  function anusvaraEasy(nextConsonant) {
    const c = nextConsonant && CONSONANTS[nextConsonant];
    if (!c) return 'm';
    if (c.group === 'labial') return 'm';
    // Before velars ("ng" + g) and other stops, a plain "n" reads naturally in English.
    if (c.group === 'velar' || c.group === 'palatal' || c.group === 'retroflex' || c.group === 'dental') return 'n';
    return 'm';
  }

  /**
   * Split text into aksharas. Non-Kannada runs are kept as 'other' tokens so
   * the original text can be rebuilt by joining every token's text.
   */
  function segment(input) {
    const text = (input || '').normalize('NFC');
    const chars = Array.from(text);
    const out = [];
    let i = 0;
    while (i < chars.length) {
      const ch = chars[i];
      if (isConsonant(ch)) {
        const parts = [{ ch, role: 'consonant' }];
        i++;
        if (chars[i] === NUKTA) { parts.push({ ch: NUKTA, role: 'nukta' }); i++; }
        // Conjuncts: C + ್ + (ZWJ/ZWNJ)? + C ...
        while (chars[i] === VIRAMA) {
          let j = i + 1;
          const joiner = chars[j] === ZWJ || chars[j] === ZWNJ ? chars[j] : null;
          if (joiner) j++;
          if (isConsonant(chars[j]) && joiner !== ZWNJ) {
            parts.push({ ch: VIRAMA, role: 'virama-join' });
            if (joiner) parts.push({ ch: joiner, role: 'joiner' });
            parts.push({ ch: chars[j], role: 'conjunct' });
            i = j + 1;
            if (chars[i] === NUKTA) { parts.push({ ch: NUKTA, role: 'nukta' }); i++; }
          } else {
            parts.push({ ch: VIRAMA, role: 'virama' });
            i++;
            if (joiner) { parts.push({ ch: joiner, role: 'joiner' }); i++; }
            break;
          }
        }
        if (parts[parts.length - 1].role !== 'virama' && isVowelSign(chars[i])) {
          parts.push({ ch: chars[i], role: 'vowel-sign' });
          i++;
          // Length marks occasionally follow a sign in non-normalised text.
          if (chars[i] === '\u0CD5' || chars[i] === '\u0CD6') { parts.push({ ch: chars[i], role: 'length' }); i++; }
        }
        while (isModifier(chars[i])) { parts.push({ ch: chars[i], role: 'modifier' }); i++; }
        out.push({ type: 'consonant', parts });
      } else if (isVowel(ch)) {
        const parts = [{ ch, role: 'vowel' }];
        i++;
        while (isModifier(chars[i])) { parts.push({ ch: chars[i], role: 'modifier' }); i++; }
        out.push({ type: 'vowel', parts });
      } else if (DIGITS.includes(ch)) {
        out.push({ type: 'digit', parts: [{ ch, role: 'digit' }] });
        i++;
      } else {
        // Group any run of non-Kannada characters together.
        let run = '';
        while (i < chars.length && !isConsonant(chars[i]) && !isVowel(chars[i]) && !DIGITS.includes(chars[i])) {
          run += chars[i];
          i++;
        }
        out.push({ type: 'other', parts: [{ ch: run, role: 'other' }] });
      }
    }
    for (const a of out) a.text = a.parts.map((p) => p.ch).join('');
    return out;
  }

  // Find the first consonant of the akshara that follows index k (for anusvara).
  function nextConsonantAfter(aksharas, k) {
    const nx = aksharas[k + 1];
    return nx && nx.type === 'consonant' ? nx.parts[0].ch : null;
  }

  /** Describe one akshara: its parts in plain words + transliterations. */
  function describe(aks, aksharas, k) {
    const details = [];
    let iso = '';
    let easy = '';
    if (aks.type === 'other') return { ...aks, iso: aks.text, easy: aks.text, details };
    if (aks.type === 'digit') {
      const n = DIGITS.indexOf(aks.text);
      return { ...aks, iso: String(n), easy: String(n), details: [{ ch: aks.text, label: `Kannada digit ${n}` }] };
    }

    const nextC = aksharas ? nextConsonantAfter(aksharas, k) : null;
    let vowelDone = false;
    let pendingConsonants = [];

    const flushInherent = () => {
      if (pendingConsonants.length && !vowelDone) {
        iso += 'a';
        easy += 'a';
        details.push({ ch: '', label: 'Inherent "a" — every consonant carries it unless another vowel sign or ್ is added', role: 'inherent' });
      }
    };

    for (const p of aks.parts) {
      if (p.role === 'vowel') {
        const v = VOWELS[p.ch];
        iso += v.iso; easy += v.easy;
        details.push({ ch: p.ch, label: `Vowel “${v.easy}” — ${v.sound}`, role: 'vowel' });
        vowelDone = true;
      } else if (p.role === 'consonant' || p.role === 'conjunct') {
        const c = CONSONANTS[p.ch];
        iso += c.iso; easy += c.easy;
        pendingConsonants.push(p.ch);
        details.push({
          ch: p.ch,
          label: p.role === 'conjunct'
            ? `Ottakshara (ಒತ್ತಕ್ಷರ) — “${c.easy}” written small below, joins the sound before it`
            : `Consonant “${c.easy}a” — ${c.sound} (${c.group})`,
          role: p.role,
        });
      } else if (p.role === 'virama-join') {
        // Silent joiner between consonants; the ottakshara row explains it.
      } else if (p.role === 'virama') {
        vowelDone = true;
        details.push({ ch: VIRAMA, label: 'Halant (ಹಲಂತ್) — kills the inherent "a", consonant ends with no vowel', role: 'virama' });
      } else if (p.role === 'vowel-sign') {
        const s = VOWEL_SIGNS[p.ch];
        const v = VOWELS[s.vowel];
        iso += v.iso; easy += v.easy;
        vowelDone = true;
        details.push({ ch: p.ch, label: `Vowel sign ${s.name} — turns “a” into “${v.easy}” (${s.vowel})`, role: 'vowel-sign' });
      } else if (p.role === 'modifier') {
        if (!vowelDone) { flushInherent(); vowelDone = true; }
        const m = MODIFIERS[p.ch];
        if (p.ch === 'ಂ') {
          const e = anusvaraEasy(nextC);
          iso += m.iso; easy += e;
          details.push({ ch: p.ch, label: `Sonne (ಸೊನ್ನೆ) — adds a nasal “${e}” sound`, role: 'modifier' });
        } else {
          iso += m.iso; easy += m.easy;
          details.push({ ch: p.ch, label: `${m.name} — ${m.sound}`, role: 'modifier' });
        }
      } else if (p.role === 'nukta') {
        details.push({ ch: p.ch, label: 'Nukta — marks a borrowed sound (e.g. ಫ಼ = f, ಜ಼ = z)', role: 'nukta' });
      }
    }
    if (!vowelDone) flushInherent();
    return { ...aks, iso, easy, details };
  }

  /** Full analysis of a string: aksharas with details + whole-text transliteration. */
  function analyze(input) {
    const aks = segment(input);
    const described = aks.map((a, k) => describe(a, aks, k));
    return {
      text: (input || '').normalize('NFC'),
      aksharas: described,
      iso: described.map((a) => a.iso).join(''),
      easy: described.map((a) => a.easy).join(''),
      kannadaCount: described.filter((a) => a.type === 'consonant' || a.type === 'vowel').length,
    };
  }

  const transliterate = (s, scheme = 'easy') => analyze(s)[scheme];

  // ---------- Alphabet data for the Varnamale & Kagunita views ----------
  const ALPHABET = {
    vowels: ['ಅ', 'ಆ', 'ಇ', 'ಈ', 'ಉ', 'ಊ', 'ಋ', 'ಎ', 'ಏ', 'ಐ', 'ಒ', 'ಓ', 'ಔ'],
    yogavaha: ['ಅಂ', 'ಅಃ'],
    vargeeya: [
      ['ಕ', 'ಖ', 'ಗ', 'ಘ', 'ಙ'],
      ['ಚ', 'ಛ', 'ಜ', 'ಝ', 'ಞ'],
      ['ಟ', 'ಠ', 'ಡ', 'ಢ', 'ಣ'],
      ['ತ', 'ಥ', 'ದ', 'ಧ', 'ನ'],
      ['ಪ', 'ಫ', 'ಬ', 'ಭ', 'ಮ'],
    ],
    avargeeya: ['ಯ', 'ರ', 'ಲ', 'ವ', 'ಶ', 'ಷ', 'ಸ', 'ಹ', 'ಳ'],
  };

  const KAGUNITA_SIGNS = ['', 'ಾ', 'ಿ', 'ೀ', 'ು', 'ೂ', 'ೃ', 'ೆ', 'ೇ', 'ೈ', 'ೊ', 'ೋ', 'ೌ', 'ಂ', 'ಃ'];

  /** All 15 kagunita (consonant + vowel) forms of a consonant, e.g. ಕ ಕಾ ಕಿ … */
  function kagunita(consonant) {
    return KAGUNITA_SIGNS.map((s) => {
      const form = consonant + s;
      return { form, easy: transliterate(form), iso: transliterate(form, 'iso') };
    });
  }

  /** Every basic glyph as a starter deck for quizzes (works with no saved cards). */
  function starterDeck() {
    const letters = [...ALPHABET.vowels, ...ALPHABET.vargeeya.flat(), ...ALPHABET.avargeeya];
    return letters.map((ch) => ({ front: ch, easy: transliterate(ch), iso: transliterate(ch, 'iso') }));
  }

  /** Short sound hint for a single basic letter (used in the alphabet view). */
  function soundOf(ch) {
    if (VOWELS[ch]) return VOWELS[ch].sound;
    if (CONSONANTS[ch]) return CONSONANTS[ch].sound;
    return '';
  }

  // ---------- Glyph skills: the building blocks a learner masters ----------
  const SIGNS = ['ಾ', 'ಿ', 'ೀ', 'ು', 'ೂ', 'ೃ', 'ೆ', 'ೇ', 'ೈ', 'ೊ', 'ೋ', 'ೌ', 'ಂ', 'ಃ', VIRAMA];
  const SKILL_ROLES = new Set(['consonant', 'conjunct', 'vowel', 'vowel-sign', 'virama', 'modifier']);

  /** Every glyph skill tracked by the mastery map (vowels, consonants, signs). */
  function skillList() {
    return [...ALPHABET.vowels, ...ALPHABET.vargeeya.flat(), ...ALPHABET.avargeeya, ...SIGNS];
  }

  /** The glyph skills a piece of text uses, e.g. ಸ್ಕಾ → [ಸ, ಕ, ಾ]. */
  function glyphKeys(text) {
    const keys = new Set();
    for (const a of segment(text)) {
      for (const p of a.parts) {
        if (!SKILL_ROLES.has(p.role)) continue;
        keys.add(p.role === 'virama' ? VIRAMA : p.ch);
      }
    }
    return [...keys];
  }

  /** Name + transliteration for a vowel sign / modifier skill. */
  function signInfo(sign) {
    if (VOWEL_SIGNS[sign]) { const v = VOWELS[VOWEL_SIGNS[sign].vowel]; return { easy: v.easy, name: VOWEL_SIGNS[sign].name, vowel: VOWEL_SIGNS[sign].vowel }; }
    if (sign === 'ಂ') return { easy: 'm/n', name: 'sonne (ಸೊನ್ನೆ) — nasal' };
    if (sign === 'ಃ') return { easy: 'h', name: 'visarga — breathy h' };
    if (sign === VIRAMA) return { easy: '—', name: 'halant (ಹಲಂತ್) — no vowel' };
    return null;
  }

  /**
   * Learning order for the daily session: the most common glyphs first, so useful
   * words become readable early (vowel signs come in as soon as there are consonants to wear them).
   */
  const CURRICULUM = [
    'ಅ', 'ನ', 'ಮ', 'ಕ', 'ಾ', 'ರ', 'ಲ', 'ಿ', 'ವ', 'ಸ', 'ು', 'ದ', 'ತ', 'ೆ', 'ಗ', 'ಂ', 'ಪ', 'ಬ',
    'ಇ', 'ಆ', 'ಯ', '್', 'ೂ', 'ಡ', 'ಟ', 'ೀ', 'ಳ', 'ೊ', 'ಎ', 'ಉ', 'ಹ', 'ಣ', 'ಚ', 'ಜ', 'ೇ', 'ೋ',
    'ಶ', 'ಒ', 'ಈ', 'ಊ', 'ಏ', 'ಓ', 'ಷ', 'ಧ', 'ಥ', 'ಖ', 'ಭ', 'ಫ', 'ಘ', 'ಛ', 'ಠ', 'ಢ', 'ಝ',
    'ೈ', 'ೌ', 'ಐ', 'ಔ', 'ಋ', 'ೃ', 'ಃ', 'ಙ', 'ಞ',
  ];

  /** A few example forms that show a glyph in use (for consonants: with common vowel signs). */
  function examplesFor(g) {
    if (CONSONANTS[g]) return ['ಾ', 'ಿ', 'ು'].map((sgn) => g + sgn);
    if (VOWEL_SIGNS[g] || g === 'ಂ' || g === 'ಃ' || g === VIRAMA) return ['ಕ', 'ನ', 'ಮ'].map((c) => c + g);
    return [];
  }

  const api = {
    CURRICULUM, examplesFor,
    segment, analyze, transliterate, hasKannada, isKannadaChar, kagunita, starterDeck, soundOf,
    skillList, glyphKeys, signInfo, SIGNS,
    ALPHABET, VOWELS, CONSONANTS, VOWEL_SIGNS,
  };
  root.Kannada = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
