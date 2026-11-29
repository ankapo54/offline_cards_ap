// Rummy 500 (2 or 3 players): rules engine + AI.
// 2 players: 13 cards each; 3 players: 7 each. Draw from the stock, or take any card from the
// discard pile together with every card above it (the deepest card taken must be melded that turn).
// Melds: sets of 3-4 of a rank, runs of 3+ in a suit (ace low A-2-3 or high Q-K-A, not round the corner).
// Lay off on any meld on the table. Points: A 15 (1 in a low run), 10/J/Q/K 10, others pip value.
// Hand ends when someone goes out or the stock runs out. Score melded points minus cards left in hand. Game to 500.
(function (root) {
  'use strict';
  const C = (typeof module !== 'undefined' && module.exports) ? require('./cards.js') : root.Cards;
  const RN = { A: 1, J: 11, Q: 12, K: 13 };
  const rn = c => { const r = c.slice(0, -1); return RN[r] || +r; };
  const su = c => c.slice(-1);
  const val = c => { const r = rn(c); return r === 1 ? 15 : r >= 10 ? 10 : r; };
  const GOAL = 500;

  const PERSONAS = [
    { id: 'max', name: 'Max', style: 'Grabs big piles, plays for points', risk: 0.55, pile: 1.4, danger: 0.6, temp: 0.8 },
    { id: 'dora', name: 'Dora', style: 'Careful, gets rid of high cards', risk: 1.1, pile: 0.7, danger: 1.4, temp: 0.4 },
    { id: 'felix', name: 'Felix', style: 'Quick to go out', risk: 1.4, pile: 0.9, danger: 1.0, temp: 0.5 },
    { id: 'tanya', name: 'Tanya', style: 'Watches what you collect', risk: 0.9, pile: 1.0, danger: 1.8, temp: 0.3 },
  ];

  // ---------- melds ----------
  // returns meld descriptor {type, cards(sorted), lo, hi} or null
  function checkMeld(cards) {
    if (cards.length < 3 || new Set(cards).size !== cards.length) return null;
    const r0 = rn(cards[0]);
    if (cards.every(c => rn(c) === r0)) {
      if (cards.length > 4) return null;
      return { type: 'set', cards: cards.slice().sort((a, b) => su(a).localeCompare(su(b))), lo: r0, hi: r0 };
    }
    const s0 = su(cards[0]);
    if (!cards.every(c => su(c) === s0)) return null;
    for (const aceHigh of [false, true]) {
      const rs = cards.map(c => (rn(c) === 1 && aceHigh) ? 14 : rn(c)).sort((a, b) => a - b);
      let ok = true;
      for (let i = 1; i < rs.length; i++) if (rs[i] !== rs[i - 1] + 1) { ok = false; break; }
      if (ok) {
        const sorted = cards.slice().sort((a, b) => ((rn(a) === 1 && aceHigh) ? 14 : rn(a)) - ((rn(b) === 1 && aceHigh) ? 14 : rn(b)));
        return { type: 'run', cards: sorted, lo: rs[0], hi: rs[rs.length - 1] };
      }
    }
    return null;
  }
  // value of a card as placed in a meld
  function placedVal(c, m) { return (rn(c) === 1 && m.type === 'run' && m.lo === 1) ? 1 : val(c); }

  // can card c extend meld m? returns 'lo' | 'hi' | 'set' | null
  function layoffSpot(m, c) {
    if (m.type === 'set') return (rn(c) === m.lo && m.cards.length < 4 && !m.cards.includes(c)) ? 'set' : null;
    if (su(c) !== su(m.cards[0])) return null;
    const r = rn(c);
    if (r === 1) { if (m.lo === 2) return 'lo'; if (m.hi === 13) return 'hi'; return null; }
    if (r === m.lo - 1 && m.lo > 1) return 'lo';
    if (r === m.hi + 1 && m.hi < 14) return 'hi';
    return null;
  }
  function extend(m, c) {
    const spot = layoffSpot(m, c);
    if (spot === 'set') m.cards.push(c);
    else if (spot === 'lo') { m.cards.unshift(c); m.lo = rn(c); }
    else if (spot === 'hi') { m.cards.push(c); m.hi = rn(c) === 1 ? 14 : rn(c); }
    return spot;
  }

  // all candidate melds within a hand
  function meldsIn(hand) {
    const out = [];
    const byRank = {};
    for (const c of hand) (byRank[rn(c)] = byRank[rn(c)] || []).push(c);
    for (const k in byRank) {
      const g = byRank[k];
      if (g.length >= 3) {
        if (g.length === 4) { out.push(g.slice()); for (let i = 0; i < 4; i++) out.push(g.filter((_, j) => j !== i)); }
        else out.push(g.slice());
      }
    }
    for (const s of ['S', 'H', 'D', 'C']) {
      const has = {};
      for (const c of hand) if (su(c) === s) { has[rn(c)] = c; if (rn(c) === 1) has[14] = c; }
      for (let a = 1; a <= 12; a++) {
        if (!has[a]) continue;
        const seq = [has[a]];
        for (let b = a + 1; b <= 14 && has[b]; b++) {
          if (has[b] === seq[0]) break; // ace used twice
          seq.push(has[b]);
          if (seq.length >= 3) out.push(seq.slice());
        }
      }
    }
    return out;
  }

  // best arrangement of a hand: maximise melded value. Returns {melds:[[cards]], dead:[cards]}
  function arrange(hand) {
    const cards = hand.slice().sort();
    const melds = meldsIn(cards);
    const memo = new Map();
    function f(rest) {
      if (!rest.length) return { v: 0, pick: [] };
      const key = rest.join(',');
      if (memo.has(key)) return memo.get(key);
      const first = rest[0];
      let best = f(rest.slice(1)); best = { v: best.v, pick: best.pick };
      for (const m of melds) {
        if (!m.includes(first) || !m.every(c => rest.includes(c))) continue;
        const sub = f(rest.filter(c => !m.includes(c)));
        const d = checkMeld(m);
        const v = sub.v + m.reduce((a, c) => a + placedVal(c, d), 0) + 0.01;
        if (v > best.v) best = { v, pick: [m].concat(sub.pick) };
      }
      memo.set(key, best);
      return best;
    }
    const r = cards.length > 24 ? greedy(cards, melds) : f(cards);
    const used = new Set(r.pick.flat());
    return { melds: r.pick, dead: cards.filter(c => !used.has(c)), v: r.v };
  }
  function greedy(cards, melds) {
    const pick = []; const used = new Set();
    for (const m of melds.slice().sort((a, b) => b.length - a.length)) if (m.every(c => !used.has(c))) { pick.push(m); m.forEach(c => used.add(c)); }
    return { v: pick.flat().reduce((a, c) => a + val(c), 0), pick };
  }

  // full plan for a hand given table melds: melds to lay down + layoffs (onto table or own new melds)
  function plan(hand, table, mustUse) {
    let arr = arrange(hand);
    if (mustUse && !arr.melds.some(m => m.includes(mustUse))) {
      // try forcing a meld that contains mustUse
      let best = null;
      for (const m of meldsIn(hand)) if (m.includes(mustUse)) {
        const sub = arrange(hand.filter(c => !m.includes(c)));
        const v = sub.v + m.reduce((a, c) => a + val(c), 0);
        if (!best || v > best.v) best = { melds: [m].concat(sub.melds), dead: sub.dead, v };
      }
      if (best) arr = best;
    }
    const tbl = table.map(m => ({ type: m.type, cards: m.cards.slice(), lo: m.lo, hi: m.hi, id: m.id }));
    const newM = arr.melds.map(cs => Object.assign({ id: null }, checkMeld(cs)));
    const lay = [];
    let dead = arr.dead.slice(), changed = true;
    while (changed) {
      changed = false;
      for (const c of dead.slice().sort((a, b) => val(b) - val(a))) {
        const t = tbl.find(m => layoffSpot(m, c)) || newM.find(m => layoffSpot(m, c));
        if (t) { extend(t, c); lay.push({ c, id: t.id, own: t.id == null ? newM.indexOf(t) : -1 }); dead.splice(dead.indexOf(c), 1); changed = true; }
      }
    }
    const meldV = arr.melds.reduce((a, m) => { const d = checkMeld(m); return a + m.reduce((x, c) => x + placedVal(c, d), 0); }, 0) + lay.reduce((a, l) => a + val(l.c), 0);
    const usesMust = !mustUse || arr.melds.some(m => m.includes(mustUse)) || lay.some(l => l.c === mustUse);
    return { melds: arr.melds, lay, dead, meldV, deadV: dead.reduce((a, c) => a + val(c), 0), usesMust };
  }

  // ---------- state ----------
  function newGame(humanName, personaIds, nPlayers) {
    const n = nPlayers === 3 ? 3 : 2;
    const pool = C.shuffle(PERSONAS.slice());
    const ps = (personaIds && personaIds.length >= n - 1) ? personaIds.slice(0, n - 1).map(id => PERSONAS.find(p => p.id === id)) : pool.slice(0, n - 1);
    const players = [{ name: humanName || 'You', human: true, score: 0 }];
    for (const pe of ps) players.push({ name: pe.name, human: false, persona: pe.id, score: 0 });
    const st = { kind: 'rummy', n, players, dealer: C.randInt(n), hand: 0, history: [], log: [], winner: null, nextId: 1 };
    startHand(st);
    return st;
  }

  function startHand(st) {
    const n = st.n;
    st.hand++;
    st.dealer = (st.dealer + 1) % n;
    const d = C.shuffle(C.fullDeck());
    const per = n === 2 ? 13 : 7;
    st.hands = []; for (let i = 0; i < n; i++) st.hands.push(d.slice(i * per, (i + 1) * per));
    st.discard = [d[n * per]];
    st.stock = d.slice(n * per + 1);
    st.melds = [];
    st.handPts = new Array(n).fill(0);
    st.picked = st.hands.map(() => []); // cards each player took from the pile (public knowledge)
    st.turn = (st.dealer + 1) % n;
    st.phase = 'draw'; st.mustUse = null; st.tookTop = null; st.result = null;
    st.log.push(`Hand ${st.hand}: ${st.players[st.dealer].name} deals. Upcard ${st.discard[0]}.`);
  }

  // can card c (deep pile card) be melded with the hand (+ the other taken cards) or laid off?
  function canUse(hand, table, c) {
    if (table.some(m => layoffSpot(m, c))) return true;
    return meldsIn(hand.concat([c])).some(m => m.includes(c));
  }

  function drawStock(st, p) {
    if (st.phase !== 'draw' || st.turn !== p || !st.stock.length) throw new Error('cannot draw');
    const c = st.stock.pop();
    st.hands[p].push(c); st.lastDraw = c; st.tookTop = null; st.mustUse = null;
    st.phase = 'play';
    st.log.push(`${st.players[p].name} draws from the stock.`);
  }

  function canTake(st, p, i) {
    if (st.phase !== 'draw' || st.turn !== p || i < 0 || i >= st.discard.length) return false;
    if (i === st.discard.length - 1) return true;
    const taken = st.discard.slice(i);
    return canUse(st.hands[p].concat(taken.slice(1)), st.melds, taken[0]);
  }

  function takePile(st, p, i) {
    if (!canTake(st, p, i)) throw new Error('cannot take');
    const taken = st.discard.splice(i);
    st.hands[p].push(...taken);
    st.picked[p].push(...taken);
    st.lastTaken = taken.slice();
    st.mustUse = taken.length > 1 ? taken[0] : null;
    st.tookTop = taken.length === 1 ? taken[0] : null;
    st.phase = 'play';
    st.log.push(taken.length === 1 ? `${st.players[p].name} takes ${taken[0]} from the pile.` : `${st.players[p].name} takes ${taken.length} cards from the pile (down to ${taken[0]}).`);
  }

  function layMeld(st, p, cards) {
    if (st.phase !== 'play' || st.turn !== p) throw new Error('not your turn');
    if (!cards.every(c => st.hands[p].includes(c))) throw new Error('not in hand');
    const d = checkMeld(cards);
    if (!d) throw new Error('not a meld');
    const m = { id: st.nextId++, type: d.type, cards: d.cards, lo: d.lo, hi: d.hi, owners: {} };
    for (const c of cards) { C.removeCard(st.hands[p], c); m.owners[c] = p; C.removeCard(st.picked[p], c); }
    const pts = m.cards.reduce((a, c) => a + placedVal(c, m), 0);
    st.handPts[p] += pts;
    st.melds.push(m);
    if (cards.includes(st.mustUse)) st.mustUse = null;
    st.lastMeld = m.id;
    st.log.push(`${st.players[p].name} melds ${m.cards.join(' ')} (+${pts}).`);
    checkOut(st, p);
    return m;
  }

  function layOff(st, p, c, id) {
    if (st.phase !== 'play' || st.turn !== p || !st.hands[p].includes(c)) throw new Error('cannot lay off');
    const m = st.melds.find(x => x.id === id);
    if (!m || !layoffSpot(m, c)) throw new Error('does not fit');
    extend(m, c); m.owners[c] = p;
    C.removeCard(st.hands[p], c); C.removeCard(st.picked[p], c);
    const pts = placedVal(c, m);
    st.handPts[p] += pts;
    if (c === st.mustUse) st.mustUse = null;
    st.lastMeld = m.id;
    st.log.push(`${st.players[p].name} lays off ${c} (+${pts}).`);
    checkOut(st, p);
  }

  function canDiscard(st, p, c) {
    return st.phase === 'play' && st.turn === p && st.hands[p].includes(c) && !st.mustUse && c !== st.tookTop;
  }
  function discard(st, p, c) {
    if (!canDiscard(st, p, c)) throw new Error(st.mustUse ? 'meld the card you took from the pile first' : 'cannot discard');
    C.removeCard(st.hands[p], c); C.removeCard(st.picked[p], c);
    st.discard.push(c);
    st.lastDiscardBy = p;
    st.log.push(`${st.players[p].name} discards ${c}.`);
    if (!st.hands[p].length) { endHand(st, p); return; }
    if (!st.stock.length) { endHand(st, null); return; } // stock exhausted: hand over
    st.turn = (p + 1) % st.n; st.phase = 'draw'; st.tookTop = null;
  }

  function checkOut(st, p) { if (!st.hands[p].length && st.phase === 'play') endHand(st, p); }

  // stock empty and the player doesn't want the pile
  function endByStock(st) { if (st.phase === 'draw' && !st.stock.length) endHand(st, null); }

  function endHand(st, out) {
    const P = st.players;
    const rows = P.map((pl, q) => {
      const left = st.hands[q].reduce((a, c) => a + val(c), 0);
      const delta = st.handPts[q] - left;
      pl.score += delta;
      return { melded: st.handPts[q], left, delta, cards: st.hands[q].slice(), score: pl.score };
    });
    st.result = { out, rows };
    st.history.push({ hand: st.hand, out, deltas: rows.map(r => r.delta), scores: P.map(p => p.score) });
    st.log.push(out != null ? `${P[out].name} goes out!` : 'The stock is empty: hand over.');
    const top = Math.max(...P.map(p => p.score));
    if (top >= GOAL) {
      st.winner = P.findIndex(p => p.score === top);
      st.phase = 'gameOver';
      st.log.push(`${P[st.winner].name} wins the game with ${top}!`);
    } else st.phase = 'handEnd';
  }
  function nextHand(st) { if (st.phase === 'handEnd') startHand(st); }

  // ---------- AI ----------
  const persona = (st, p) => PERSONAS.find(x => x.id === st.players[p].persona) || PERSONAS[2];

  function potential(c, hand) {
    let k = 0;
    for (const x of hand) if (x !== c) {
      if (rn(x) === rn(c)) k += 1;
      else if (su(x) === su(c) && Math.abs(rn(x) - rn(c)) <= 2) k += Math.abs(rn(x) - rn(c)) === 1 ? 0.9 : 0.5;
    }
    return k;
  }

  function riskFactor(st, p, pe) {
    let minCards = 99;
    for (let q = 0; q < st.n; q++) if (q !== p) minCards = Math.min(minCards, st.hands[q].length);
    let r = pe.risk;
    if (minCards <= 2) r += 0.9; else if (minCards <= 4) r += 0.4;
    if (st.stock.length < 8) r += 0.4;
    return r;
  }

  function evalHand(hand, table, mustUse, st, p, pe) {
    const pl = plan(hand, table, mustUse);
    if (!pl.usesMust) return -1e9;
    const pot = pl.dead.reduce((a, c) => a + Math.min(2, potential(c, pl.dead)), 0);
    return pl.meldV - riskFactor(st, p, pe) * pl.deadV + pot * 2.2;
  }

  // returns {action:'stock'} | {action:'pile', index} | {action:'end'}
  function aiDraw(st, p) {
    const pe = persona(st, p);
    const hand = st.hands[p];
    const opts = [];
    const base = evalHand(hand, st.melds, null, st, p, pe);
    if (st.stock.length) opts.push({ action: 'stock', v: base + 3 });
    const L = st.discard.length;
    for (let i = L - 1; i >= Math.max(0, L - 14); i--) {
      if (!canTake(st, p, i)) continue;
      const taken = st.discard.slice(i);
      const v = evalHand(hand.concat(taken), st.melds, taken.length > 1 ? taken[0] : null, st, p, pe);
      const greed = (taken.length - 1) * (pe.pile - 1) * 2;
      opts.push({ action: 'pile', index: i, v: v + greed });
    }
    if (!opts.length) return { action: 'end' };
    const best = C.chooseSoft(opts, o => o.v, pe.temp);
    return best.action === 'pile' ? { action: 'pile', index: best.index } : { action: 'stock' };
  }

  function danger(st, p, c) {
    let d = 0;
    if (st.melds.some(m => layoffSpot(m, c))) d += 10;
    for (let q = 0; q < st.n; q++) if (q !== p) for (const x of st.picked[q]) {
      if (rn(x) === rn(c)) d += 4;
      else if (su(x) === su(c) && Math.abs(rn(x) - rn(c)) <= 2) d += 3;
    }
    return d;
  }

  // next step of the bot's turn after drawing: {action:'meld', cards} | {action:'layoff', c, id} | {action:'discard', c}
  function aiStep(st, p) {
    const pe = persona(st, p);
    const hand = st.hands[p];
    const pl = plan(hand, st.melds, st.mustUse);
    // melding everything would leave no card to discard: fine, that is going out
    if (pl.melds.length) {
      // lay down the meld containing the must-use card first
      const m = pl.melds.find(x => x.includes(st.mustUse)) || pl.melds[0];
      return { action: 'meld', cards: m };
    }
    const lay = pl.lay.find(l => l.id != null);
    if (lay) return { action: 'layoff', c: lay.c, id: lay.id };
    // discard
    const cands = hand.filter(c => c !== st.tookTop);
    if (!cands.length) return { action: 'discard', c: hand[0] };
    const c = C.chooseSoft(cands, x => val(x) * (potential(x, hand) ? 0.6 : 1.2) - potential(x, hand) * 4 - pe.danger * danger(st, p, x) + (st.picked[p].includes(x) ? -3 : 0), pe.temp);
    return { action: 'discard', c };
  }

  const R5 = {
    PERSONAS, GOAL, newGame, nextHand, drawStock, canTake, takePile, layMeld, layOff, canDiscard, discard, endByStock,
    checkMeld, layoffSpot, val, rn, plan, aiDraw, aiStep,
    sortHand(h, byRank) {
      const order = ['S', 'H', 'C', 'D'];
      return h.slice().sort(byRank ? (a, b) => rn(a) - rn(b) || order.indexOf(su(a)) - order.indexOf(su(b)) : (a, b) => order.indexOf(su(a)) - order.indexOf(su(b)) || rn(a) - rn(b));
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = R5;
  else root.Rummy = R5;
})(typeof window !== 'undefined' ? window : globalThis);
