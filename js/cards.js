// Shared card utilities: fair RNG, decks, helpers. Works in browser and Node.
(function (root) {
  'use strict';

  // ---- Fair randomness: crypto-backed uniform integers (no modulo bias) ----
  const cryptoObj = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto
    : (typeof require !== 'undefined' ? require('crypto').webcrypto : null);
  const buf = new Uint32Array(256);
  let bufPos = 256;
  function rand32() {
    if (bufPos >= 256) { cryptoObj.getRandomValues(buf); bufPos = 0; }
    return buf[bufPos++];
  }
  // uniform integer in [0, n)
  function randInt(n) {
    if (n <= 1) return 0;
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do { x = rand32(); } while (x >= limit);
    return x % n;
  }
  function random() { return rand32() / 0x100000000; }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pick(a) { return a[randInt(a.length)]; }

  // Cards are strings: rank + suit, e.g. "AS", "10H", "9C". Suits: S H D C.
  const SUITS = ['S', 'C', 'D', 'H'];
  const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RED = { H: true, D: true };
  function rank(c) { return c.slice(0, -1); }
  function suit(c) { return c.slice(-1); }

  function fullDeck() {
    const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const d = [];
    for (const s of SUITS) for (const r of ranks) d.push(r + s);
    return d;
  }

  // Softmax-style choice among scored options: higher score more likely.
  // temperature 0 => always best. Used to give bots human-like variety
  // only between moves that are nearly equally good.
  function chooseSoft(options, scoreOf, temperature) {
    if (!options.length) return undefined;
    let best = -Infinity;
    const scores = options.map(o => { const s = scoreOf(o); if (s > best) best = s; return s; });
    if (!temperature || temperature <= 0) return options[scores.indexOf(best)];
    const w = scores.map(s => Math.exp((s - best) / temperature));
    let tot = 0; for (const x of w) tot += x;
    let r = random() * tot;
    for (let i = 0; i < options.length; i++) { r -= w[i]; if (r <= 0) return options[i]; }
    return options[options.length - 1];
  }

  function removeCard(arr, c) {
    const i = arr.indexOf(c);
    if (i >= 0) arr.splice(i, 1);
    return i >= 0;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  const Cards = { randInt, random, shuffle, pick, SUITS, SUIT_SYM, RED, rank, suit, fullDeck, chooseSoft, removeCard, clone };
  if (typeof module !== 'undefined' && module.exports) module.exports = Cards;
  else root.Cards = Cards;
})(typeof window !== 'undefined' ? window : globalThis);
