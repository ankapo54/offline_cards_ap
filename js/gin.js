// Classic Gin Rummy (2 players): rules engine + AI.
// 10 cards each, upcard offer (non-dealer, then dealer), knock at <=10 deadwood,
// gin +25, big gin +31, undercut +25, layoffs (not on gin), game to 100,
// game bonus 100, box bonus 25 per hand won, shutout doubles. Stock down to 2 = dead hand.
(function (root) {
  'use strict';
  const C = (typeof module !== 'undefined' && module.exports) ? require('./cards.js') : root.Cards;

  const RN = { A: 1, J: 11, Q: 12, K: 13 };
  const rn = c => { const r = c.slice(0, -1); return RN[r] || +r; };
  const su = c => c.slice(-1);
  const val = c => Math.min(10, rn(c));
  const GAME = 100;

  const PERSONAS = [
    { id: 'rosa', name: 'Rosa', style: 'Knocks fast, keeps you on your toes', knock: 'fast', pot: 0.8, danger: 0.6, take: 0.5, temp: 0.6 },
    { id: 'theo', name: 'Theo', style: 'Gin hunter, plays for the big score', knock: 'gin', pot: 1.3, danger: 0.8, take: 0.0, temp: 0.5 },
    { id: 'ivy', name: 'Ivy', style: 'Defensive, never feeds you', knock: 'balanced', pot: 1.0, danger: 1.6, take: 0.8, temp: 0.4 },
    { id: 'sam', name: 'Sam', style: 'Balanced and sharp', knock: 'balanced', pot: 1.0, danger: 1.0, take: 0.3, temp: 0.3 },
  ];

  // ---------- meld search ----------
  function meldsOf(hand) {
    const out = [];
    const byRank = {};
    hand.forEach((c, i) => { (byRank[rn(c)] = byRank[rn(c)] || []).push(i); });
    for (const k in byRank) {
      const ix = byRank[k];
      if (ix.length >= 3) {
        if (ix.length === 4) {
          out.push(ix.reduce((m, i) => m | (1 << i), 0));
          for (let skip = 0; skip < 4; skip++) out.push(ix.filter((_, j) => j !== skip).reduce((m, i) => m | (1 << i), 0));
        } else out.push(ix.reduce((m, i) => m | (1 << i), 0));
      }
    }
    for (const s of ['S', 'H', 'D', 'C']) {
      const ix = hand.map((c, i) => [c, i]).filter(([c]) => su(c) === s).sort((a, b) => rn(a[0]) - rn(b[0]));
      for (let a = 0; a < ix.length; a++) {
        let m = 1 << ix[a][1], len = 1;
        for (let b = a + 1; b < ix.length && rn(ix[b][0]) === rn(ix[b - 1][0]) + 1; b++) {
          m |= 1 << ix[b][1]; len++;
          if (len >= 3) out.push(m);
        }
      }
    }
    return out;
  }

  const cache = new Map();
  // returns {dw, melds:[[cards]], dead:[cards]}
  function analyze(hand) {
    const key = hand.slice().sort().join(',');
    const hit = cache.get(key);
    if (hit) return hit;
    const h = key ? key.split(',') : [];
    const melds = meldsOf(h);
    const memo = new Map();
    const full = (1 << h.length) - 1;
    function f(mask) {
      if (!mask) return 0;
      if (memo.has(mask)) return memo.get(mask);
      const low = mask & -mask, i = 31 - Math.clz32(low);
      let best = val(h[i]) + f(mask & ~low);
      for (const m of melds) if ((m & low) && (m & mask) === m) { const v = f(mask & ~m); if (v < best) best = v; }
      memo.set(mask, best);
      return best;
    }
    const dw = f(full);
    // reconstruct
    const res = { dw, melds: [], dead: [] };
    let mask = full;
    while (mask) {
      const low = mask & -mask, i = 31 - Math.clz32(low);
      const target = f(mask);
      if (val(h[i]) + f(mask & ~low) === target) { res.dead.push(h[i]); mask &= ~low; continue; }
      for (const m of melds) if ((m & low) && (m & mask) === m && f(mask & ~m) === target) {
        res.melds.push(h.filter((_, j) => m & (1 << j))); mask &= ~m; break;
      }
    }
    if (cache.size > 200000) cache.clear();
    cache.set(key, res);
    return res;
  }
  const dw = hand => analyze(hand).dw;

  // all non-overlapping meld collections (for layoff search)
  function meldCollections(hand) {
    const melds = meldsOf(hand);
    const out = [];
    function rec(start, used, chosen) {
      out.push(chosen.slice());
      for (let k = start; k < melds.length; k++) if (!(melds[k] & used)) { chosen.push(melds[k]); rec(k + 1, used | melds[k], chosen); chosen.pop(); }
    }
    rec(0, 0, []);
    return out.map(col => {
      const used = col.reduce((a, m) => a | m, 0);
      return { melds: col.map(m => hand.filter((_, j) => m & (1 << j))), rest: hand.filter((_, j) => !(used & (1 << j))) };
    });
  }

  function canLayOn(meld, c) {
    const isSet = meld.every(x => rn(x) === rn(meld[0]));
    if (isSet) return meld.length < 4 && rn(c) === rn(meld[0]);
    if (su(c) !== su(meld[0])) return false;
    const rs = meld.map(rn); const lo = Math.min(...rs), hi = Math.max(...rs);
    return rn(c) === lo - 1 || rn(c) === hi + 1;
  }

  // defender's best result vs knocker melds: {dw, melds, dead, layoffs}
  function bestDefense(hand, knockMelds) {
    let best = null;
    for (const col of meldCollections(hand)) {
      const km = knockMelds.map(m => m.slice());
      let rest = col.rest.slice(); const lay = [];
      let changed = true;
      while (changed) {
        changed = false;
        for (const c of rest.slice().sort((a, b) => val(b) - val(a))) {
          const m = km.find(m => canLayOn(m, c));
          if (m) { m.push(c); lay.push(c); rest.splice(rest.indexOf(c), 1); changed = true; }
        }
      }
      const d = rest.reduce((a, c) => a + val(c), 0);
      if (!best || d < best.dw) best = { dw: d, melds: col.melds, dead: rest, layoffs: lay };
    }
    return best;
  }

  // ---------- state ----------
  function newGame(humanName, personaId) {
    const pe = personaId ? PERSONAS.find(p => p.id === personaId) : C.pick(PERSONAS);
    const st = {
      kind: 'gin',
      players: [{ name: humanName || 'You', human: true, score: 0, boxes: 0 }, { name: pe.name, human: false, persona: pe.id, score: 0, boxes: 0 }],
      dealer: C.randInt(2), hand: 0, history: [], log: [], winner: null,
    };
    startHand(st);
    return st;
  }

  function startHand(st) {
    st.hand++;
    st.dealer = 1 - st.dealer;
    const d = C.shuffle(C.fullDeck());
    st.hands = [d.slice(0, 10), d.slice(10, 20)];
    st.discard = [d[20]];
    st.stock = d.slice(21);
    const nd = 1 - st.dealer;
    st.phase = 'offer'; st.offerStage = 0; st.turn = nd;
    st.justTook = null; st.lastDrawSource = null;
    st.oppHas = [[], []];   // oppHas[p] = cards that p knows the OTHER player holds
    st.refused = [[], []];  // refused[p] = cards the other player declined from the discard pile
    st.result = null;
    st.log.push(`Hand ${st.hand}: ${st.players[st.dealer].name} deals. Upcard ${st.discard[0]}.`);
  }

  function top(st) { return st.discard[st.discard.length - 1]; }

  // ----- offer phase (first upcard) -----
  function offerTake(st, p) {
    if (st.phase !== 'offer' || st.turn !== p) throw new Error('not offer');
    const c = st.discard.pop();
    st.hands[p].push(c); st.justTook = c; st.oppHas[1 - p].push(c);
    st.phase = 'discard'; st.lastDrawSource = 'discard';
    st.log.push(`${st.players[p].name} takes the upcard ${c}.`);
  }
  function offerPass(st, p) {
    if (st.phase !== 'offer' || st.turn !== p) throw new Error('not offer');
    st.refused[1 - p].push(top(st));
    st.log.push(`${st.players[p].name} passes the upcard.`);
    if (st.offerStage === 0) { st.offerStage = 1; st.turn = 1 - p; }
    else { st.phase = 'draw'; st.turn = 1 - st.dealer; }
  }

  function drawStock(st, p) {
    if (st.phase === 'offer' && st.offerStage === 1) throw new Error('must take or pass');
    if (st.phase !== 'draw' || st.turn !== p) throw new Error('not draw');
    if (st.discard.length) st.refused[1 - p].push(top(st));
    const c = st.stock.pop();
    st.hands[p].push(c); st.justTook = null; st.lastDrawSource = 'stock'; st.lastStockCard = c;
    st.phase = 'discard';
    st.log.push(`${st.players[p].name} draws from the stock.`);
  }
  function drawDiscard(st, p) {
    if (st.phase !== 'draw' || st.turn !== p || !st.discard.length) throw new Error('not draw');
    const c = st.discard.pop();
    st.hands[p].push(c); st.justTook = c; st.oppHas[1 - p].push(c); st.lastDrawSource = 'discard';
    st.phase = 'discard';
    st.log.push(`${st.players[p].name} takes ${c} from the discard pile.`);
  }

  function canKnockWith(st, p, c) {
    if (st.phase !== 'discard' || st.turn !== p || c === st.justTook) return false;
    const h = st.hands[p].filter(x => x !== c);
    return dw(h) <= 10;
  }
  function canBigGin(st, p) { return st.phase === 'discard' && st.turn === p && dw(st.hands[p]) === 0; }

  function discard(st, p, c, knock) {
    if (st.phase !== 'discard' || st.turn !== p) throw new Error('not discard');
    if (c === st.justTook) throw new Error("can't discard the card you just took");
    if (!st.hands[p].includes(c)) throw new Error('no such card');
    if (knock && !canKnockWith(st, p, c)) throw new Error('cannot knock');
    C.removeCard(st.hands[p], c);
    st.discard.push(c);
    C.removeCard(st.oppHas[1 - p], c);
    st.justTook = null;
    st.lastDiscardBy = p;
    if (!knock) st.log.push(`${st.players[p].name} discards ${c}.`);
    if (knock) { endHand(st, p, false); return; }
    if (st.stock.length <= 2) {
      st.log.push('Only two cards left in the stock: the hand is dead.');
      st.result = { dead: true, hands: st.hands.map(h => h.slice()) };
      st.history.push({ hand: st.hand, dead: true, scores: st.players.map(x => x.score) });
      st.dealer = 1 - st.dealer; // same dealer redeals after startHand toggles
      st.phase = 'handEnd';
      return;
    }
    st.turn = 1 - p; st.phase = 'draw';
  }

  function bigGin(st, p) { if (!canBigGin(st, p)) throw new Error('no big gin'); endHand(st, p, true); }

  function endHand(st, k, big) {
    const P = st.players, o = 1 - k;
    const ka = analyze(st.hands[k]);
    const gin = ka.dw === 0;
    let def;
    if (gin) { const oa = analyze(st.hands[o]); def = { dw: oa.dw, melds: oa.melds, dead: oa.dead, layoffs: [] }; }
    else def = bestDefense(st.hands[o], ka.melds);
    let winner, pts, kind;
    if (gin) { winner = k; pts = (big ? 31 : 25) + def.dw; kind = big ? 'Big gin' : 'Gin'; }
    else if (def.dw > ka.dw) { winner = k; pts = def.dw - ka.dw; kind = 'Knock'; }
    else { winner = o; pts = ka.dw - def.dw + 25; kind = 'Undercut'; }
    P[winner].score += pts; P[winner].boxes++;
    st.result = { knocker: k, kind, winner, pts, knock: { melds: ka.melds, dead: ka.dead, dw: ka.dw }, def };
    st.log.push(`${P[k].name} ${gin ? (big ? 'goes BIG GIN' : 'goes GIN') : 'knocks with ' + ka.dw}. ${kind}: ${P[winner].name} +${pts}.`);
    st.history.push({ hand: st.hand, kind, winner, pts, scores: P.map(x => x.score) });
    if (P[winner].score >= GAME) {
      const loser = 1 - winner;
      let total = P[winner].score - P[loser].score + 100 + 25 * (P[winner].boxes - P[loser].boxes);
      const shutout = P[loser].score === 0;
      if (shutout) total *= 2;
      st.final = { winner, total, shutout, breakdown: { gameBonus: 100, boxes: [P[0].boxes, P[1].boxes] } };
      st.winner = winner; st.phase = 'gameOver';
      st.log.push(`${P[winner].name} wins the game! Net ${total} points${shutout ? ' (shutout, doubled)' : ''}.`);
    } else st.phase = 'handEnd';
    // winner of the hand deals next (startHand toggles)
    st.dealer = 1 - winner;
  }

  function nextHand(st) { if (st.phase === 'handEnd') startHand(st); }

  // ---------- AI ----------
  const persona = (st, p) => PERSONAS.find(x => x.id === st.players[p].persona) || PERSONAS[3];

  function unseenFor(st, p) {
    const known = new Set(st.hands[p].concat(st.discard, st.oppHas[p]));
    return C.fullDeck().filter(c => !known.has(c));
  }

  // expected deadwood reduction when drawing a random unseen card (then best discard)
  function expImprove(h10, unseen) {
    const base = dw(h10);
    let tot = 0;
    for (const u of unseen) {
      const h11 = h10.concat([u]);
      let best = base;
      for (let i = 0; i < 11; i++) { const v = dw(h11.filter((_, j) => j !== i)); if (v < best) best = v; }
      tot += base - best;
    }
    return unseen.length ? tot / unseen.length : 0;
  }

  // how likely the opponent can use card c
  function danger(st, p, c) {
    const opp = st.oppHas[p];
    const disc = st.discard;
    let d = 0;
    for (const x of opp) {
      if (rn(x) === rn(c)) d += 4;
      else if (su(x) === su(c) && Math.abs(rn(x) - rn(c)) <= 2) d += 3 - Math.abs(rn(x) - rn(c)) + 1;
    }
    // generic combinability with unseen cards
    const unseen = new Set(unseenFor(st, p));
    let combos = 0;
    for (const s of ['S', 'H', 'D', 'C']) if (s !== su(c)) { const k = (RNinv(rn(c))) + s; if (unseen.has(k)) combos++; }
    for (const dd of [-2, -1, 1, 2]) { const r = rn(c) + dd; if (r >= 1 && r <= 13 && unseen.has(RNinv(r) + su(c))) combos += Math.abs(dd) === 1 ? 1 : 0.5; }
    d += combos * 0.5;
    // opponent refused this rank/neighbours => safer
    for (const x of st.refused[p]) if (rn(x) === rn(c) || (su(x) === su(c) && Math.abs(rn(x) - rn(c)) === 1)) d -= 1.5;
    if (disc.some(x => rn(x) === rn(c))) d -= 0.5;
    return Math.max(0, d) * (val(c) >= 8 ? 1 : 0.8);
  }
  function RNinv(n) { return n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : String(n); }

  function evalDiscard(st, p, h11, c, unseen, pe) {
    const h10 = h11.filter(x => x !== c);
    return dw(h10) - pe.pot * expImprove(h10, unseen) + pe.danger * danger(st, p, c) * 0.6;
  }

  // decision while holding 11 cards: {card, knock, bigGin}
  function aiDiscard(st, p) {
    const pe = persona(st, p);
    const h = st.hands[p];
    if (dw(h) === 0) return { bigGin: true };
    const unseen = unseenFor(st, p);
    const cands = h.filter(c => c !== st.justTook);
    // gin available?
    const gins = cands.filter(c => dw(h.filter(x => x !== c)) === 0);
    if (gins.length) return { card: gins[0], knock: true };
    const card = C.chooseSoft(cands, c => -evalDiscard(st, p, h, c, unseen, pe), pe.temp);
    const d = dw(h.filter(x => x !== card));
    let knock = false;
    // knocking: compare with best knock-capable discard
    const knockable = cands.filter(c => dw(h.filter(x => x !== c)) <= 10);
    if (knockable.length) {
      const kc = knockable.reduce((a, b) => dw(h.filter(x => x !== a)) <= dw(h.filter(x => x !== b)) ? a : b);
      const kd = dw(h.filter(x => x !== kc));
      const stockLeft = st.stock.length;
      const oppTook = st.oppHas[p].length;
      let thr;
      if (pe.knock === 'fast') thr = 10;
      else if (pe.knock === 'gin') thr = stockLeft > 14 ? 2 : stockLeft > 8 ? 5 : 10;
      else thr = stockLeft > 22 ? 8 : stockLeft > 12 ? 6 : 10;
      if (oppTook >= 3) thr = Math.min(10, thr + 2); // opponent is building: get out
      if (kd <= thr) return { card: kc, knock: true };
    }
    return { card, knock };
  }

  // draw decision: 'discard' or 'stock' (also for the upcard offer: 'take'/'pass')
  function aiDraw(st, p) {
    const pe = persona(st, p);
    const h = st.hands[p], u = top(st);
    if (!u) return 'stock';
    const unseen = unseenFor(st, p);
    const cur = dw(h);
    const h11 = h.concat([u]);
    let bestAfter = Infinity;
    for (const c of h) { const v = dw(h11.filter(x => x !== c)); if (v < bestAfter) bestAfter = v; }
    const gain = cur - bestAfter;
    const stockGain = expImprove(h, unseen);
    // forms a meld with u? (u not in deadwood of best arrangement)
    let inMeld = false;
    for (const c of h) { const h10 = h11.filter(x => x !== c); if (dw(h10) === bestAfter) { inMeld = !analyze(h10).dead.includes(u); break; } }
    if (inMeld && gain > 0) return 'discard';
    if (gain > stockGain + 2 + pe.take * 2) return 'discard';
    return 'stock';
  }

  const G = {
    PERSONAS, GAME, newGame, nextHand, offerTake, offerPass, drawStock, drawDiscard, discard, bigGin, canKnockWith, canBigGin,
    analyze, dw, val, rn, top, aiDraw, aiDiscard, bestDefense,
    sortHand(hand) {
      const a = analyze(hand);
      const m = a.melds.flatMap(x => x.slice().sort((p, q) => rn(p) - rn(q)));
      const order = ['S', 'H', 'C', 'D'];
      const rest = a.dead.slice().sort((p, q) => order.indexOf(su(p)) - order.indexOf(su(q)) || rn(p) - rn(q));
      return { cards: m.concat(rest), meldCount: m.length, melds: a.melds };
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
  else root.Gin = G;
})(typeof window !== 'undefined' ? window : globalThis);
