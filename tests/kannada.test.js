const assert = require('assert');
const K = require('../lib/kannada.js');

const cases = [
  ['ಕನ್ನಡ', 'kannaDa', 'kannaḍa', 3],
  ['ನಮಸ್ಕಾರ', 'namaskaara', 'namaskāra', 4],
  ['ಬೆಂಗಳೂರು', 'bengaLooru', 'beṁgaḷūru', 4],
  ['ಕ್ಷಮಿಸಿ', 'kShamisi', 'kṣamisi', 3],
  ['ಧನ್ಯವಾದ', 'dhanyavaada', 'dhanyavāda', 4],
  ['ಹೇಗಿದ್ದೀರಾ', 'hegiddeeraa', 'hēgiddīrā', 4],
  ['ಊಟ ಆಯ್ತಾ?', 'ooTa aaytaa?', 'ūṭa āytā?', 4],
  ['ಸ್ತ್ರೀ', 'stree', 'strī', 1],
  ['ಕಂಬ', 'kamba', 'kaṁba', 2],
  ['ಮನೆ ೨', 'mane 2', 'mane 2', 2],
  ['ದುಃಖ', 'duhakha', 'duḥkha', 2],
  ['ಅಂಗಡಿ', 'angaDi', 'aṁgaḍi', 3],
];

for (const [kn, easy, iso, count] of cases) {
  const a = K.analyze(kn);
  assert.strictEqual(a.easy, easy, `${kn} easy: got ${a.easy}`);
  assert.strictEqual(a.iso, iso, `${kn} iso: got ${a.iso}`);
  assert.strictEqual(a.kannadaCount, count, `${kn} count: got ${a.kannadaCount}`);
  assert.strictEqual(a.aksharas.map((x) => x.text).join(''), kn.normalize('NFC'), `${kn} round-trip`);
}

// Dead consonant at end of word
assert.strictEqual(K.analyze('ಬಸ್').easy, 'bas');
assert.strictEqual(K.analyze('ಆಟೋ').easy, 'aaTo');
// Breakdown of ಕ್ಷಮಿ has consonant + ottakshara + nothing else
const ks = K.analyze('ಕ್ಷ').aksharas[0];
assert.deepStrictEqual(ks.details.map((d) => d.role), ['consonant', 'conjunct', 'inherent']);
// Kagunita has 15 forms
assert.strictEqual(K.kagunita('ಕ').length, 15);
assert.deepStrictEqual(K.kagunita('ಕ').map((k) => k.easy).slice(0, 6), ['ka', 'kaa', 'ki', 'kee', 'ku', 'koo']);
assert.ok(K.hasKannada('hello ಕ'));
assert.ok(!K.hasKannada('hello'));
assert.strictEqual(K.starterDeck().length, 13 + 25 + 9);
assert.deepStrictEqual(K.glyphKeys('ಸ್ಕಾ'), ['ಸ', 'ಕ', 'ಾ']);
assert.deepStrictEqual(K.glyphKeys('ಬಸ್'), ['ಬ', 'ಸ', '್']);
assert.deepStrictEqual(K.glyphKeys('ಅಂಗಡಿ'), ['ಅ', 'ಂ', 'ಗ', 'ಡ', 'ಿ']);
assert.strictEqual(K.skillList().length, 13 + 25 + 9 + 15);
console.log('All Kannada engine tests passed ✔');
