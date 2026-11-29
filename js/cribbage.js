// Cribbage (2 players, 6-card): rules engine + AI. Game to 121.
(function (root) {
  'use strict';
  const C = (typeof module !== 'undefined' && module.exports) ? require('./cards.js') : root.Cards;
  const RN = { A: 1, J: 11, Q: 12, K: 13 };
  const rn = c => { const r = c.slice(0, -1); return RN[r] || +r; };
  const su = c => c.slice(-1);
  const val = c => Math.min(10, rn(c));
  const GOAL = 121;

  const PERSONAS = [
    { id: 'walt', name: 'Walt', style: 'Old-school, plays the odds', cribW: 1.0, pegLook: 1.0, keepLow: 0.4, temp: 0.25 },
    { id: 'june', name: 'June', style: 'Sharp pegger, sets traps', cribW: 0.9, pegLook: 1.3, keepLow: 0.7, temp: 0.4 },
    { id: 'otto', name: 'Otto', style: 'Hand builder, loves big counts', cribW: 0.6, pegLook: 0.7, keepLow: 0.2, temp: 0.6 },
    { id: 'nell', name: 'Nell', style: 'Steady and careful', cribW: 1.2, pegLook: 1.1, keepLow: 0.5, temp: 0.2 },
  ];

  // ---------- hand scoring ----------
  // returns {total, items:[{kind, pts, cards}]}
  function scoreHand(hand4, starter, isCrib) {
    const all = hand4.concat(starter ? [starter] : []);
    const items = [];
    const n = all.length;
    // fifteens
    for (let m = 1; m < (1 << n); m++) {
      let s = 0; const cs = [];
      for (let i = 0; i < n; i++) if (m & (1 << i)) { s += val(all[i]); cs.push(all[i]); }
      if (s === 15) items.push({ kind: 'Fifteen', pts: 2, cards: cs });
    }
    // pairs
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rn(all[i]) === rn(all[j])) items.push({ kind: 'Pair', pts: 2, cards: [all[i], all[j]] });
    // runs
    const cnt = {}; for (const c of all) cnt[rn(c)] = (cnt[rn(c)] || 0) + 1;
    for (let lo = 1; lo <= 13; lo++) {
      if (!cnt[lo] || cnt[lo - 1]) continue;
      let hi = lo; while (cnt[hi + 1]) hi++;
      const len = hi - lo + 1;
      if (len >= 3) {
        // one item per distinct run (double runs are listed separately)
        const pickRun = (r, acc) => {
          if (r > hi) { items.push({ kind: `Run of ${len}`, pts: len, cards: acc.slice() }); return; }
          for (const c of all) if (rn(c) === r) { acc.push(c); pickRun(r + 1, acc); acc.pop(); }
        };
        pickRun(lo, []);
      }
    }
    // flush
    if (hand4.length === 4 && hand4.every(c => su(c) === su(hand4[0]))) {
      if (starter && su(starter) === su(hand4[0])) items.push({ kind: 'Flush', pts: 5, cards: all });
      else if (!isCrib) items.push({ kind: 'Flush', pts: 4, cards: hand4 });
    }
    // nobs
    if (starter) for (const c of hand4) if (c.slice(0, -1) === 'J' && su(c) === su(starter)) items.push({ kind: 'Nobs', pts: 1, cards: [c] });
    return { total: items.reduce((a, b) => a + b.pts, 0), items };
  }
  const handPts = (h, s, crib) => scoreHand(h, s, crib).total;

  // pegging points for playing card c onto sequence seq (cards since last reset), count before
  function pegPoints(seq, c, count) {
    const items = [];
    const nc = count + val(c);
    if (nc === 15) items.push({ kind: 'Fifteen', pts: 2 });
    if (nc === 31) items.push({ kind: 'Thirty-one', pts: 2 });
    const s2 = seq.concat([c]);
    // pairs
    let k = 1; for (let i = s2.length - 2; i >= 0 && rn(s2[i]) === rn(c); i--) k++;
    if (k === 2) items.push({ kind: 'Pair', pts: 2 });
    else if (k === 3) items.push({ kind: 'Pair royal', pts: 6 });
    else if (k === 4) items.push({ kind: 'Double pair royal', pts: 12 });
    // runs: longest tail forming consecutive set
    for (let len = s2.length; len >= 3; len--) {
      const tail = s2.slice(s2.length - len).map(rn).sort((a, b) => a - b);
      let ok = true; for (let i = 1; i < tail.length; i++) if (tail[i] !== tail[i - 1] + 1) { ok = false; break; }
      if (ok) { items.push({ kind: `Run of ${len}`, pts: len }); break; }
    }
    return items;
  }
  const sumPts = items => items.reduce((a, b) => a + b.pts, 0);

  // ---------- state ----------
  // nPlayers: 2 or 3. personaIds: optional list of bot persona ids.
  function newGame(humanName, personaIds, nPlayers) {
    const n = nPlayers === 3 ? 3 : 2;
    const pool = C.shuffle(PERSONAS.slice());
    const ps = (personaIds && personaIds.length >= n - 1) ? personaIds.slice(0, n - 1).map(id => PERSONAS.find(p => p.id === id)) : pool.slice(0, n - 1);
    const players = [{ name: humanName || 'You', human: true, score: 0, prev: 0 }];
    for (const pe of ps) players.push({ name: pe.name, human: false, persona: pe.id, score: 0, prev: 0 });
    const st = {
      kind: 'cribbage', n,
      players, dealer: C.randInt(n), hand: 0, log: [], history: [], winner: null, events: [],
    };
    startHand(st);
    return st;
  }

  function startHand(st) {
    st.hand++;
    const n = st.n || 2;
    st.dealer = (st.dealer + 1) % n;
    const d = C.shuffle(C.fullDeck());
    const per = n === 3 ? 5 : 6;
    st.hands = []; for (let i = 0; i < n; i++) st.hands.push(d.slice(i * per, (i + 1) * per));
    let k = n * per;
    st.crib = []; st.discarded = new Array(n).fill(null); st.starter = null;
    if (n === 3) st.crib.push(d[k++]); // one card from the deck to the crib
    st.rest = d.slice(k);
    st.phase = 'discard'; st.turn = null;
    st.peg = null; st.show = null; st.events = [];
    st.log.push(`Hand ${st.hand}: ${st.players[st.dealer].name} deals (${st.dealer === 0 ? 'your' : 'their'} crib).`);
  }

  function addScore(st, p, pts, why) {
    if (!pts || st.winner !== null) return;
    const pl = st.players[p];
    pl.prev = pl.score; pl.score = Math.min(GOAL, pl.score + pts);
    st.events.push({ p, pts, why });
    st.log.push(`${pl.name}: ${why} (+${pts}) → ${pl.score}`);
    if (pl.score >= GOAL) {
      st.winner = p; st.phase = 'gameOver';
      const o = Math.min(...st.players.filter((_, q) => q !== p).map(x => x.score));
      st.final = { winner: p, skunk: o < 91 ? (o < 61 ? 'double skunk' : 'skunk') : null };
      st.log.push(`${pl.name} wins${st.final.skunk ? ' with a ' + st.final.skunk : ''}!`);
    }
  }

  function discardToCrib(st, p, cards) {
    if (st.phase !== 'discard' || st.discarded[p]) throw new Error('not discard');
    const need = tossCount(st);
    if (cards.length !== need || new Set(cards).size !== need || !cards.every(c => st.hands[p].includes(c))) throw new Error('bad discard');
    for (const c of cards) C.removeCard(st.hands[p], c);
    st.discarded[p] = cards.slice(); st.crib.push(...cards);
    if (st.discarded.every(Boolean)) cut(st);
  }

  function tossCount(st) { return (st.n || 2) === 3 ? 1 : 2; }
  const N = st => st.n || 2;

  function cut(st) {
    st.starter = st.rest[C.randInt(st.rest.length)];
    st.log.push(`Starter: ${st.starter}.`);
    st.phase = 'peg';
    st.peg = { count: 0, seq: [], played: st.hands.map(() => []), hands: st.hands.map(h => h.slice()), last: null, history: [] };
    st.turn = (st.dealer + 1) % N(st);
    if (st.starter.slice(0, -1) === 'J') addScore(st, st.dealer, 2, 'His heels');
  }

  function canPlay(st, p) { return st.peg.hands[p].some(c => st.peg.count + val(c) <= 31); }
  function legalPeg(st, p) { return (st.phase === 'peg' && st.turn === p) ? st.peg.hands[p].filter(c => st.peg.count + val(c) <= 31) : []; }

  function pegPlay(st, p, c) {
    if (!legalPeg(st, p).includes(c)) throw new Error('illegal peg');
    const pg = st.peg;
    const items = pegPoints(pg.seq, c, pg.count);
    C.removeCard(pg.hands[p], c);
    pg.played[p].push(c); pg.seq.push(c); pg.count += val(c); pg.last = p;
    pg.history.push({ p, c, count: pg.count });
    st.lastPeg = { p, c, items };
    const pts = sumPts(items);
    if (pts) addScore(st, p, pts, items.map(i => i.kind).join(' + ') + ` (count ${pg.count})`);
    if (st.winner !== null) return;
    advancePeg(st, p);
  }

  // p just played. Decide who plays next / resets. Players who cannot play are skipped ("go").
  function nextWithCards(st, from) {
    const n = N(st), pg = st.peg;
    for (let i = 1; i <= n; i++) { const q = (from + i) % n; if (pg.hands[q].length) return q; }
    return -1;
  }
  function advancePeg(st, p) {
    const pg = st.peg, n = N(st);
    const empty = pg.hands.every(h => !h.length);
    if (pg.count === 31 || empty) {
      if (pg.count !== 31) addScore(st, pg.last, 1, 'Last card');
      if (st.winner !== null) return;
      resetCount(st);
      if (empty) { startShow(st); return; }
      st.turn = nextWithCards(st, pg.last);
      return;
    }
    for (let i = 1; i <= n; i++) {
      const q = (p + i) % n;
      if (canPlay(st, q)) { st.turn = q; return; }
      if (q !== p && pg.hands[q].length) {
        pg.goSaid = pg.goSaid || {};
        if (!pg.goSaid[q]) { pg.goSaid[q] = true; st.log.push(`${st.players[q].name} says go.`); }
      }
    }
    // nobody can play: go point to last player
    addScore(st, pg.last, 1, 'Go');
    if (st.winner !== null) return;
    resetCount(st);
    st.turn = nextWithCards(st, pg.last);
  }

  function resetCount(st) { const pg = st.peg; pg.count = 0; pg.seq = []; pg.goSaid = {}; pg.resets = (pg.resets || 0) + 1; }

  function startShow(st) {
    st.phase = 'show';
    const n = N(st), d = st.dealer, order = [];
    for (let i = 1; i <= n; i++) { const q = (d + i) % n; order.push({ who: q, what: 'hand', cards: st.hands[q].slice(), res: scoreHand(st.hands[q], st.starter, false) }); }
    order.push({ who: d, what: 'crib', cards: st.crib.slice(), res: scoreHand(st.crib, st.starter, true) });
    st.show = { order, step: 0 };
  }
  // reveal the next count; returns false when done
  function showNext(st) {
    if (st.phase !== 'show') return false;
    const sh = st.show;
    const it = sh.order[sh.step];
    addScore(st, it.who, it.res.total, it.what === 'crib' ? 'Crib' : 'Hand');
    if (it.res.total === 0) st.log.push(`${st.players[it.who].name}: ${it.what} scores nothing.`);
    sh.step++;
    if (st.winner !== null) return false;
    if (sh.step >= sh.order.length) {
      st.phase = 'handEnd';
      st.history.push({ hand: st.hand, dealer: st.dealer, scores: st.players.map(x => x.score), counts: sh.order.map(o => ({ who: o.who, what: o.what, pts: o.res.total })) });
      return false;
    }
    return true;
  }
  function nextHand(st) { if (st.phase === 'handEnd') startHand(st); }

  // ---------- AI ----------
  const persona = (st, p) => PERSONAS.find(x => x.id === st.players[p].persona) || PERSONAS[0];

  function aiDiscard(st, p) {
    const pe = persona(st, p);
    const h = st.hands[p];
    const myCrib = st.dealer === p;
    const n = N(st), k = tossCount(st);
    const deck = C.fullDeck().filter(c => !h.includes(c));
    const combos = [];
    if (k === 2) { for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) combos.push([i, j]); }
    else for (let i = 0; i < h.length; i++) combos.push([i]);
    const opts = [];
    for (const cb of combos) {
      const keep = h.filter((_, x) => !cb.includes(x)), toss = cb.map(x => h[x]);
      let hv = 0; for (const s of deck) hv += handPts(keep, s, false);
      hv /= deck.length;
      // crib estimate: sample the other cards that will join the crib, and the starter
      let cv = 0; const NS = 40, others = 4 - toss.length;
      for (let t = 0; t < NS; t++) {
        const pool = deck.slice(); const add = [];
        for (let a = 0; a < others; a++) add.push(pool.splice(C.randInt(pool.length), 1)[0]);
        const s = pool[C.randInt(pool.length)];
        cv += handPts(toss.concat(add), s, true);
      }
      cv /= NS;
      // the crib's worth to us: 3-player crib belongs to one of two opponents most of the time
      const cribSign = myCrib ? 1 : (n === 3 ? -0.5 : -1);
      const low = keep.filter(c => val(c) <= 4).length * pe.keepLow * 0.3;
      opts.push({ toss, score: hv + cribSign * cv * pe.cribW + low });
    }
    return C.chooseSoft(opts, o => o.score, pe.temp).toss;
  }

  function aiPeg(st, p) {
    const pe = persona(st, p);
    const legal = legalPeg(st, p);
    if (legal.length === 1) return legal[0];
    const pg = st.peg;
    // unseen from p's perspective
    const known = new Set(st.hands[p].concat(st.discarded[p], [st.starter], ...pg.played));
    const unseen = C.fullDeck().filter(c => !known.has(c));
    const oppN = pg.hands[(p + 1) % N(st)].length; // the player who replies next
    const myRest = c => pg.hands[p].filter(x => x !== c);
    const score = c => {
      const mine = sumPts(pegPoints(pg.seq, c, pg.count));
      const seq2 = pg.seq.concat([c]), cnt2 = pg.count + val(c);
      let risk = 0;
      if (oppN && cnt2 < 31) {
        // expected best reply of the opponent
        const byRank = {};
        for (const u of unseen) if (cnt2 + val(u) <= 31) { const r = rn(u); byRank[r] = byRank[r] || { n: 0, pts: sumPts(pegPoints(seq2, u, cnt2)) }; byRank[r].n++; }
        const rs = Object.values(byRank).sort((a, b) => b.pts - a.pts);
        let pNone = 1;
        for (const x of rs) {
          const pHas = 1 - Math.pow(1 - x.n / Math.max(1, unseen.length), oppN);
          risk += x.pts * pHas * pNone;
          pNone *= (1 - pHas);
        }
      }
      let sc = mine - pe.pegLook * risk;
      // leading: avoid 5s, prefer cards under 5 only if we hold matching tens etc.
      if (pg.count === 0 && val(c) === 5) sc -= 1.5;
      // keep low cards for later "go" situations
      if (val(c) <= 3) sc -= pe.keepLow * 0.4;
      // counting tens: having a 5 back is nice if we lead a ten
      if (cnt2 === 31 || cnt2 === 15) sc += 0.2;
      return sc;
    };
    return C.chooseSoft(legal, score, pe.temp);
  }

  const X = {
    PERSONAS, GOAL, tossCount, newGame, nextHand, discardToCrib, legalPeg, pegPlay, canPlay, showNext, scoreHand, pegPoints, aiDiscard, aiPeg, val, rn,
    sortHand(h) { return h.slice().sort((a, b) => rn(a) - rn(b) || su(a).localeCompare(su(b))); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = X;
  else root.Cribbage = X;
})(typeof window !== 'undefined' ? window : globalThis);
