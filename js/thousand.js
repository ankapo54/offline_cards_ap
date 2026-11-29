// Russian "1000" (Тысяча) for 3 players: rules engine + AI.
// Rules: 24-card deck (9..A), 7 cards each + 3 prikup. Obligatory 100 for the
// player left of the dealer, bids step 5, >120 only with a marriage in hand.
// Declarer takes the prikup (shown to all), may raise, gives one card to each
// opponent, or concedes. Must follow suit, else must trump. Marriages
// (♠40 ♣60 ♦80 ♥100) declared by leading K or Q, not on the first trick; they
// set trump. Barrel at 880 (3 tries, then -120; knocked off by a newcomer -120),
// bolts (3 zero rounds = -120), "samosval" (exactly 555 -> 0), reshuffle on request: four nines, weak hand, or 2+ nines in the prikup.
(function (root) {
  'use strict';
  const C = (typeof module !== 'undefined' && module.exports) ? require('./cards.js') : root.Cards;

  const RANKS = ['9', 'J', 'Q', 'K', '10', 'A'];
  const ORD = { '9': 0, 'J': 1, 'Q': 2, 'K': 3, '10': 4, 'A': 5 };
  const PTS = { '9': 0, 'J': 2, 'Q': 3, 'K': 4, '10': 10, 'A': 11 };
  const MARR = { S: 40, C: 60, D: 80, H: 100 };
  const SUITS = ['S', 'C', 'D', 'H'];
  const BARREL = 880, WIN = 1000, FREE_CONCEDES = 2;

  const r = c => c.slice(0, -1);
  const s = c => c.slice(-1);
  const pts = c => PTS[r(c)];
  const ord = c => ORD[r(c)];

  function deck() { const d = []; for (const su of SUITS) for (const ra of RANKS) d.push(ra + su); return d; }

  function marriagesIn(hand) {
    const out = [];
    for (const su of SUITS) if (hand.includes('K' + su) && hand.includes('Q' + su)) out.push(su);
    return out;
  }
  function maxBidFor(hand) { return 120 + marriagesIn(hand).reduce((a, su) => a + MARR[su], 0); }

  const PERSONAS = [
    { id: 'boris', name: 'Boris', style: 'Bold bidder, loves a gamble', bidThr: 0.40, bias: 0, samples: 50, temp: 3, coop: 0.6, raise: 0.42 },
    { id: 'vera', name: 'Vera', style: 'Careful, ruthless defender', bidThr: 0.62, bias: -5, samples: 80, temp: 1, coop: 1.0, raise: 0.65 },
    { id: 'misha', name: 'Misha', style: 'Solid all-rounder', bidThr: 0.52, bias: 0, samples: 70, temp: 1.5, coop: 0.8, raise: 0.55 },
    { id: 'galya', name: 'Galya', style: 'Unpredictable, pushes after prikup', bidThr: 0.48, bias: 5, samples: 60, temp: 4, coop: 0.7, raise: 0.45 },
    { id: 'lev', name: 'Lev', style: 'Patient, waits for a big hand', bidThr: 0.68, bias: -5, samples: 90, temp: 0.8, coop: 0.9, raise: 0.6 },
  ];

  // ---------------- Fast simulation core ----------------
  function beats(c, best, led, trump) {
    const cs = s(c), bs = s(best);
    if (cs === bs) return ord(c) > ord(best);
    if (trump && cs === trump && bs !== trump) return true;
    return false;
  }
  function trickWinner(trick, trump) {
    let w = trick[0];
    for (let i = 1; i < trick.length; i++) if (beats(trick[i].c, w.c, s(trick[0].c), trump)) w = trick[i];
    return w.p;
  }
  function legalIn(hand, trick, trump) {
    if (!trick.length) return hand.slice();
    const led = s(trick[0].c);
    const f = hand.filter(c => s(c) === led);
    if (f.length) return f;
    if (trump) { const t = hand.filter(c => s(c) === trump); if (t.length) return t; }
    return hand.slice();
  }
  function canDeclare(hand, c, trick, tricksDone) {
    if (trick.length || tricksDone === 0) return false;
    const ra = r(c), su = s(c);
    if (ra !== 'K' && ra !== 'Q') return false;
    return hand.includes((ra === 'K' ? 'Q' : 'K') + su);
  }

  // sim: {hands, trump, trick, turn, pts, tricks, done, declarer, contract}
  function simPlay(sim, c) {
    const p = sim.turn, h = sim.hands[p];
    if (canDeclare(h, c, sim.trick, sim.done)) { sim.trump = s(c); sim.pts[p] += MARR[s(c)]; }
    h.splice(h.indexOf(c), 1);
    sim.trick.push({ p, c });
    if (sim.trick.length === 3) {
      const w = trickWinner(sim.trick, sim.trump);
      for (const t of sim.trick) sim.pts[w] += pts(t.c);
      sim.tricks[w]++; sim.done++; sim.trick = []; sim.turn = w;
    } else sim.turn = (p + 1) % 3;
  }

  // Cheap heuristic policy used inside rollouts (perfect information).
  function policy(sim) {
    const p = sim.turn, h = sim.hands[p], trump = sim.trump, d = sim.declarer;
    const legal = legalIn(h, sim.trick, trump);
    if (legal.length === 1) return legal[0];
    const mate = q => (p === d) ? q === p : q !== d;
    if (!sim.trick.length) {
      // declare biggest marriage
      let bestM = null;
      for (const su of marriagesIn(h)) if (sim.done > 0 && (!bestM || MARR[su] > MARR[bestM])) bestM = su;
      if (bestM) return 'K' + bestM;
      // master cards: highest remaining of a suit
      let lead = null, leadScore = -1;
      for (const c of legal) {
        const su = s(c);
        let master = true;
        for (let q = 0; q < 3 && master; q++) if (q !== p) for (const o of sim.hands[q]) if (s(o) === su && ord(o) > ord(c)) { master = false; break; }
        if (master) {
          // skip leading marriage pieces we want to keep
          if ((r(c) === 'K' || r(c) === 'Q') && h.includes((r(c) === 'K' ? 'Q' : 'K') + su)) continue;
          let sc = pts(c) + (su === trump ? (p === d ? 3 : -8) : 0);
          if (sc > leadScore) { leadScore = sc; lead = c; }
        }
      }
      if (lead) return lead;
      // otherwise lowest card from a non-marriage suit, preferring non-trump
      let low = null, lowScore = 1e9;
      for (const c of legal) {
        const su = s(c);
        let sc = pts(c) * 2 + ord(c) + (su === trump ? 15 : 0);
        if ((r(c) === 'K' || r(c) === 'Q') && h.includes((r(c) === 'K' ? 'Q' : 'K') + su)) sc += 30;
        if (sc < lowScore) { lowScore = sc; low = c; }
      }
      return low;
    }
    const tr = sim.trick;
    const curW = trickWinner(tr, trump);
    let curBest = tr[0].c; for (const t of tr) if (t.p === curW) curBest = t.c;
    const last = tr.length === 2;
    const winners = legal.filter(c => beats(c, curBest, s(tr[0].c), trump));
    const trickPts = tr.reduce((a, t) => a + pts(t.c), 0);
    const lowest = arr => arr.reduce((a, b) => (pts(a) * 3 + ord(a) <= pts(b) * 3 + ord(b) ? a : b));
    const highestPts = arr => arr.reduce((a, b) => (pts(a) >= pts(b) ? a : b));
    if (mate(curW)) {
      if (last) {
        const noBreak = legal.filter(c => !((r(c) === 'K' || r(c) === 'Q') && h.includes((r(c) === 'K' ? 'Q' : 'K') + s(c))));
        return highestPts(noBreak.length ? noBreak : legal);
      }
      // second seat, partner leads: if partner's card is master, smear points
      const nxt = (p + 1) % 3;
      const nextCanBeat = sim.hands[nxt].some(o => beats(o, curBest, s(tr[0].c), trump));
      if (!nextCanBeat) return highestPts(legal);
      return lowest(legal);
    }
    if (winners.length) {
      if (last) return lowest(winners);
      const nxt = (p + 1) % 3;
      // play the lowest winner that the next player cannot beat, if any
      const safe = winners.filter(c => !sim.hands[nxt].some(o => beats(o, c, s(tr[0].c), trump)));
      if (safe.length) return lowest(safe);
      if (trickPts >= 10) return lowest(winners);
    }
    return lowest(legal);
  }

  function rollout(sim) {
    while (sim.hands[0].length || sim.hands[1].length || sim.hands[2].length) simPlay(sim, policy(sim));
    return sim;
  }

  function cloneSim(sim) {
    return { hands: sim.hands.map(h => h.slice()), trump: sim.trump, trick: sim.trick.map(t => ({ p: t.p, c: t.c })), turn: sim.turn, pts: sim.pts.slice(), tricks: sim.tricks.slice(), done: sim.done, declarer: sim.declarer, contract: sim.contract };
  }

  // ---------------- Game state ----------------
  function newGame(humanName, personaIds) {
    const pool = C.shuffle(PERSONAS.slice());
    const ps = personaIds ? personaIds.map(id => PERSONAS.find(x => x.id === id)) : pool.slice(0, 2);
    const st = {
      kind: 'thousand',
      players: [
        { name: humanName || 'You', human: true },
        { name: ps[0].name, human: false, persona: ps[0].id },
        { name: ps[1].name, human: false, persona: ps[1].id },
      ].map(pl => Object.assign(pl, { score: 0, bolts: 0, barrel: false, barrelTries: 0, freeConcedes: FREE_CONCEDES })),
      dealer: C.randInt(3), round: 0, history: [], log: [], winner: null,
    };
    startRound(st);
    return st;
  }

  function startRound(st) {
    st.round++;
    st.dealer = (st.dealer + 1) % 3;
    deal(st, false);
  }

  // Reshuffle rules (all optional — the player is asked):
  //  * four nines in hand, * a weak hand (under 14 card points, or no aces and no tens),
  //  * the declarer finds two or more nines in the prikup.
  function redealReasons(hand) {
    const out = [];
    if (hand.filter(c => r(c) === '9').length === 4) out.push('four nines');
    const pts = hand.reduce((a, c) => a + PTS[r(c)], 0);
    if (pts < 14) out.push(`only ${pts} points`);
    else if (!hand.some(c => r(c) === 'A' || r(c) === '10')) out.push('no aces or tens');
    return out;
  }

  function deal(st, again) {
    const d = C.shuffle(deck());
    st.hands = [d.slice(0, 7), d.slice(7, 14), d.slice(14, 21)];
    st.prikup = d.slice(21); st.prikupShown = false;
    const opener = (st.dealer + 1) % 3;
    st.bid = { high: 100, holder: opener, passed: [false, false, false], turn: (opener + 1) % 3, history: [{ p: opener, v: 100 }] };
    st.declarer = null; st.contract = 0; st.trump = null; st.trick = []; st.lastTrick = null;
    st.done = 0; st.pts = [0, 0, 0]; st.tricks = [0, 0, 0]; st.marriages = [[], [], []];
    st.played = []; st.voids = [{}, {}, {}]; st.publicOwn = {}; st.gifts = {}; st.giftPrikupLikely = {};
    st.log.push(again ? `${st.players[st.dealer].name} shuffles and deals again. ${st.players[opener].name} opens with the obligatory 100.`
      : `Round ${st.round}. ${st.players[st.dealer].name} deals. ${st.players[opener].name} opens with the obligatory 100.`);
    st.redealQ = [opener, (opener + 1) % 3, (opener + 2) % 3].filter(p => redealReasons(st.hands[p]).length);
    if (st.redealQ.length) { st.phase = 'redeal'; st.turn = st.redealQ[0]; }
    else { st.phase = 'bid'; st.turn = st.bid.turn; }
  }

  function answerRedeal(st, p, yes) {
    if (st.phase !== 'redeal' || st.redealQ[0] !== p) throw new Error('not your call');
    if (yes) { st.log.push(`${st.players[p].name} asks for a reshuffle: ${redealReasons(st.hands[p]).join(', ')}.`); deal(st, true); return; }
    st.redealQ.shift();
    if (st.redealQ.length) st.turn = st.redealQ[0];
    else { st.phase = 'bid'; st.turn = st.bid.turn; }
  }

  function prikupNines(st) { return st.prikup.filter(c => r(c) === '9').length; }
  function canRedealTalon(st) { return st.phase === 'talon' && prikupNines(st) >= 2; }
  function talonRedeal(st) {
    if (!canRedealTalon(st)) throw new Error('no reshuffle');
    st.log.push(`${st.players[st.declarer].name} asks for a reshuffle: ${prikupNines(st)} nines in the prikup.`);
    deal(st, true);
  }

  function aiRedeal(st, p) {
    const h = st.hands[p], why = redealReasons(h);
    if (!why.length || marriagesIn(h).length) return false;
    if (why.includes('four nines') && h.filter(c => r(c) === 'A').length >= 2) return false;
    return C.random() < 0.9;
  }

  function legalBids(st, p) {
    const max = maxBidFor(st.hands[p]);
    const out = [];
    for (let v = st.bid.high + 5; v <= max; v += 5) out.push(v);
    return out;
  }

  function nextActive(st, from) {
    for (let i = 1; i <= 3; i++) { const q = (from + i) % 3; if (!st.bid.passed[q]) return q; }
    return from;
  }

  function applyBid(st, p, v) {
    if (st.phase !== 'bid' || st.bid.turn !== p) throw new Error('not your bid');
    if (v === 'pass') { st.bid.passed[p] = true; st.bid.history.push({ p, v: 'pass' }); st.log.push(`${st.players[p].name} passes.`); }
    else {
      if (!legalBids(st, p).includes(v)) throw new Error('illegal bid');
      st.bid.high = v; st.bid.holder = p; st.bid.history.push({ p, v }); st.log.push(`${st.players[p].name} bids ${v}.`);
    }
    const active = [0, 1, 2].filter(q => !st.bid.passed[q]);
    if (active.length === 1) { endAuction(st); return; }
    const n = nextActive(st, p);
    st.bid.turn = n; st.turn = n;
  }

  function endAuction(st) {
    const d = st.bid.holder;
    st.declarer = d; st.contract = st.bid.high;
    st.hands[d] = st.hands[d].concat(st.prikup);
    st.prikupShown = true;
    st.log.push(`${st.players[d].name} wins the auction at ${st.contract} and takes the prikup: ${st.prikup.join(' ')}.`);
    st.phase = 'talon'; st.turn = d;
  }

  function raiseOptions(st) {
    const max = maxBidFor(st.hands[st.declarer]);
    const out = [st.contract];
    for (let v = st.contract + 5; v <= max; v += 5) out.push(v);
    return out;
  }

  // gifts: {toNext: card, toPrev: card}
  function finishTalon(st, contract, giveNext, givePrev) {
    const d = st.declarer, h = st.hands[d];
    if (!raiseOptions(st).includes(contract)) throw new Error('bad contract');
    if (giveNext === givePrev || !h.includes(giveNext) || !h.includes(givePrev)) throw new Error('bad gifts');
    if (contract !== st.contract) st.log.push(`${st.players[d].name} raises to ${contract}.`);
    st.contract = contract;
    const nx = (d + 1) % 3, pv = (d + 2) % 3;
    C.removeCard(h, giveNext); C.removeCard(h, givePrev);
    st.hands[nx].push(giveNext); st.hands[pv].push(givePrev);
    st.gifts[nx] = giveNext; st.gifts[pv] = givePrev;
    st.phase = 'play'; st.turn = d;
    st.log.push(`${st.players[d].name} gives one card to each opponent and plays for ${contract}.`);
  }

  function freeLeft(st, p) { const pl = st.players[p]; return pl.freeConcedes == null ? FREE_CONCEDES : pl.freeConcedes; }
  function concede(st) {
    const d = st.declarer, pl = st.players[d];
    const free = freeLeft(st, d) > 0;
    if (free) pl.freeConcedes = freeLeft(st, d) - 1;
    st.log.push(free ? `${pl.name} concedes for free (${pl.freeConcedes} free concede${pl.freeConcedes === 1 ? '' : 's'} left).` : `${pl.name} concedes the hand (−${st.contract}).`);
    scoreRound(st, true, free);
  }

  function legalPlays(st, p) {
    if (st.phase !== 'play' || st.turn !== p) return [];
    return legalIn(st.hands[p], st.trick, st.trump);
  }

  function playCard(st, p, c) {
    if (!legalPlays(st, p).includes(c)) throw new Error('illegal play');
    const h = st.hands[p];
    // knowledge updates (voids)
    if (st.trick.length) {
      const led = s(st.trick[0].c);
      if (s(c) !== led) {
        st.voids[p][led] = true;
        if (st.trump && s(c) !== st.trump) st.voids[p][st.trump] = true;
      }
    }
    if (canDeclare(h, c, st.trick, st.done)) {
      const su = s(c);
      st.trump = su; st.pts[p] += MARR[su]; st.marriages[p].push(su);
      st.publicOwn[(r(c) === 'K' ? 'Q' : 'K') + su] = p;
      st.log.push(`${st.players[p].name} declares the ${C.SUIT_SYM[su]} marriage (+${MARR[su]}). Trump is now ${C.SUIT_SYM[su]}.`);
    }
    C.removeCard(h, c);
    st.played.push(c);
    st.trick.push({ p, c });
    if (st.trick.length === 3) {
      const w = trickWinner(st.trick, st.trump);
      const tp = st.trick.reduce((a, t) => a + pts(t.c), 0);
      st.pts[w] += tp; st.tricks[w]++; st.done++;
      st.lastTrick = { cards: st.trick.slice(), winner: w };
      st.trick = []; st.turn = w;
      if (st.done === 8) scoreRound(st, false);
    } else st.turn = (p + 1) % 3;
  }

  function round5(x) { return Math.round(x / 5) * 5; }

  function scoreRound(st, conceded, free) {
    const d = st.declarer, c = st.contract, P = st.players;
    const before = P.map(p => p.score);
    const delta = [0, 0, 0];
    const notes = [];
    const made = !conceded && st.pts[d] >= c;
    const wasBarrel = P.map(p => p.barrel);
    let winner = null;
    for (let q = 0; q < 3; q++) {
      const pl = P[q];
      if (q === d) {
        if (made) {
          if (pl.barrel) {
            if (pl.score + c >= WIN) { delta[q] = c; winner = q; }
            else { notes.push(`${pl.name} made ${c} on the barrel but it is not enough to reach 1000.`); }
          } else delta[q] = c;
        } else if (free) {
          delta[q] = 0;
          notes.push(`${pl.name} used a free concede: no penalty.`);
        } else {
          delta[q] = -c;
          if (pl.barrel) { pl.barrel = false; pl.barrelTries = 0; notes.push(`${pl.name} falls off the barrel.`); }
        }
      } else {
        if (pl.barrel) { notes.push(`${pl.name} is on the barrel: whist points don't count.`); continue; }
        const got = conceded ? 60 : round5(st.pts[q]);
        delta[q] = got;
        if (!conceded && st.pts[q] === 0) {
          pl.bolts++;
          notes.push(`${pl.name} gets a bolt (${pl.bolts}/3).`);
          if (pl.bolts >= 3) { delta[q] -= 120; pl.bolts = 0; notes.push(`Three bolts: ${pl.name} −120.`); }
        }
      }
    }
    // apply, barrel capping
    const boarding = [];
    for (let q = 0; q < 3; q++) {
      const pl = P[q];
      let ns = pl.score + delta[q];
      if (winner === q) { ns = Math.max(WIN, ns); }
      else if (pl.barrel) { ns = BARREL; }
      else if (ns >= BARREL) { ns = BARREL; boarding.push(q); }
      pl.score = ns;
    }
    // only one player can board per round: declarer first, else the highest real score
    if (boarding.length > 1) {
      boarding.sort((a, b) => (b === d) - (a === d) || (before[b] + delta[b]) - (before[a] + delta[a]));
      for (const q of boarding.slice(1)) { P[q].score = Math.min(before[q], BARREL - 5); notes.push(`${P[q].name} can't board the barrel this round.`); }
      boarding.length = 1;
    }
    if (boarding.length) {
      const q = boarding[0];
      for (let o = 0; o < 3; o++) if (o !== q && P[o].barrel) {
        P[o].barrel = false; P[o].barrelTries = 0; P[o].score -= 120;
        notes.push(`${P[o].name} is knocked off the barrel by ${P[q].name} (−120).`);
      }
      P[q].barrel = true; P[q].barrelTries = 0;
      notes.push(`${P[q].name} climbs onto the barrel (880).`);
    }
    // barrel tries for those who were already on it
    for (let q = 0; q < 3; q++) {
      const pl = P[q];
      if (wasBarrel[q] && pl.barrel && winner !== q) {
        pl.barrelTries++;
        if (pl.barrelTries >= 3) {
          pl.barrel = false; pl.barrelTries = 0; pl.score -= 120;
          notes.push(`${pl.name} failed 3 times on the barrel (−120).`);
        } else notes.push(`${pl.name}: barrel attempt ${pl.barrelTries}/3 used.`);
      }
    }
    // samosval
    for (const pl of P) if (pl.score === 555) { pl.score = 0; notes.push(`Samosval! ${pl.name} hit exactly 555 and drops to 0.`); }
    const rec = {
      round: st.round, declarer: d, contract: c, made, conceded, free: !!free, pts: st.pts.slice(),
      delta: P.map((p, q) => p.score - before[q]), scores: P.map(p => p.score), notes,
    };
    st.history.push(rec);
    st.lastResult = rec;
    st.log.push(conceded ? `Hand conceded${free ? ' (free)' : ''}.` : `${P[d].name} scored ${st.pts[d]} — contract ${c} ${made ? 'made' : 'FAILED'}.`);
    for (const n of notes) st.log.push(n);
    if (winner !== null) { st.winner = winner; st.phase = 'gameOver'; st.log.push(`${P[winner].name} reaches 1000 and wins!`); }
    else st.phase = 'roundEnd';
  }

  function nextRound(st) { if (st.phase === 'roundEnd') startRound(st); }

  // ---------------- AI ----------------
  function persona(st, p) { return PERSONAS.find(x => x.id === st.players[p].persona) || PERSONAS[2]; }

  // Assign unknown cards to other players, respecting known facts (voids, public cards, gifts).
  function determinize(st, p) {
    const hands = [[], [], []];
    hands[p] = st.hands[p].slice();
    const need = st.hands.map(h => h.length); need[p] = 0;
    const known = new Set(hands[p].concat(st.played, st.trick.map(t => t.c)));
    let pool = deck().filter(c => !known.has(c));
    const fix = (c, q) => { if (q !== p && pool.includes(c) && need[q] > 0) { hands[q].push(c); need[q]--; pool.splice(pool.indexOf(c), 1); } };
    for (const c in st.publicOwn) fix(c, st.publicOwn[c]);
    const d = st.declarer;
    if (st.phase === 'play' || st.phase === 'roundEnd') {
      if (p === d) { for (const q in st.gifts) fix(st.gifts[q], +q); }
      else if (d !== null) {
        // prikup cards I don't hold: with declarer, except maybe one gifted to the other whister
        const other = 3 - p - d;
        const rest = C.shuffle(st.prikup.filter(c => pool.includes(c)));
        if (rest.length && C.random() < 0.25 * rest.length) fix(rest.pop(), other);
        for (const c of rest) fix(c, d);
      }
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      const hs = hands.map(h => h.slice()), nd = need.slice();
      const pl = C.shuffle(pool.slice());
      const elig = c => [0, 1, 2].filter(q => nd[q] > 0 && !st.voids[q][s(c)]);
      pl.sort((a, b) => elig(a).length - elig(b).length);
      let ok = true;
      for (const c of pl) {
        const e = elig(c);
        if (!e.length) { ok = false; break; }
        // weight by remaining need
        let tot = 0; for (const q of e) tot += nd[q];
        let x = C.random() * tot, q = e[0];
        for (const qq of e) { x -= nd[qq]; if (x <= 0) { q = qq; break; } }
        hs[q].push(c); nd[q]--;
      }
      if (ok) return hs;
    }
    // fallback ignoring voids
    const hs = hands.map(h => h.slice()), nd = need.slice();
    for (const c of C.shuffle(pool.slice())) { const q = [0, 1, 2].find(q => nd[q] > 0); hs[q].push(c); nd[q]--; }
    return hs;
  }

  function utility(sim, p, pe) {
    const d = sim.declarer, c = sim.contract, dp = sim.pts[d];
    const made = dp >= c;
    if (p === d) return (made ? c : -c) + dp * 0.1;
    return sim.pts[p] + (made ? 0 : c * pe.coop) - sim.pts[3 - p - d] * 0.1;
  }

  function aiPlay(st, p) {
    const legal = legalPlays(st, p);
    if (legal.length === 1) return legal[0];
    const pe = persona(st, p);
    const N = pe.samples;
    const score = {}; for (const c of legal) score[c] = 0;
    for (let i = 0; i < N; i++) {
      const hands = determinize(st, p);
      const base = { hands, trump: st.trump, trick: st.trick.map(t => ({ p: t.p, c: t.c })), turn: p, pts: st.pts.slice(), tricks: st.tricks.slice(), done: st.done, declarer: st.declarer, contract: st.contract };
      for (const c of legal) {
        const sim = cloneSim(base);
        simPlay(sim, c);
        rollout(sim);
        score[c] += utility(sim, p, pe);
      }
    }
    return C.chooseSoft(legal, c => score[c] / N, pe.temp);
  }

  // cost of giving a card away: low = good to give
  function giftCost(hand, c, trump) {
    const su = s(c);
    let cost = pts(c) * 3 + ord(c);
    if ((r(c) === 'K' || r(c) === 'Q') && hand.includes((r(c) === 'K' ? 'Q' : 'K') + su)) cost += 200;
    const len = hand.filter(x => s(x) === su).length;
    if (r(c) === '10' && !hand.includes('A' + su)) cost -= 4; // unguarded ten is a liability
    if (len === 1) cost -= 3; // creating a void is useful
    if (r(c) === 'A') cost += 50;
    return cost;
  }
  function cheapestGifts(hand, k) {
    return hand.slice().sort((a, b) => giftCost(hand, a) - giftCost(hand, b)).slice(0, k);
  }

  // Monte Carlo: distribution of declarer points for p holding `hand10` (after prikup) and giving gifts
  function sampleDeclarer(hand10, unknownPool, p, give, n, contract) {
    const res = [];
    for (let i = 0; i < n; i++) {
      const pool = C.shuffle(unknownPool.slice());
      const nx = (p + 1) % 3, pv = (p + 2) % 3;
      const hands = [[], [], []];
      hands[p] = hand10.filter(c => c !== give[0] && c !== give[1]);
      hands[nx] = pool.slice(0, 7).concat([give[0]]);
      hands[pv] = pool.slice(7, 14).concat([give[1]]);
      const sim = { hands, trump: null, trick: [], turn: p, pts: [0, 0, 0], tricks: [0, 0, 0], done: 0, declarer: p, contract: contract || 120 };
      rollout(sim);
      res.push(sim.pts[p]);
    }
    return res;
  }
  // perfect-information rollouts are optimistic; correct downward
  const PIMC_OPTIMISM = 3;

  function probAtLeast(dist, b, bias) { let k = 0; for (const x of dist) if (x + bias - PIMC_OPTIMISM >= b) k++; return k / dist.length; }

  function aiBid(st, p) {
    const pe = persona(st, p);
    const options = legalBids(st, p);
    if (!options.length) return 'pass';
    const hand = st.hands[p];
    const unknown = deck().filter(c => !hand.includes(c));
    const dist = [];
    const n = Math.round(pe.samples * 1.2);
    for (let i = 0; i < n; i++) {
      const pool = C.shuffle(unknown.slice());
      const prik = pool.slice(0, 3);
      const h10 = hand.concat(prik);
      const give = cheapestGifts(h10, 2);
      const rest = pool.slice(3);
      dist.push(sampleDeclarer(h10, rest, p, give, 1, 120)[0]);
    }
    let thr = pe.bidThr;
    // someone else on the barrel holding the bid? fight harder to stop them
    const holder = st.bid.holder;
    if (holder !== p && st.players[holder].barrel) thr -= 0.12;
    if (st.players[p].barrel) thr -= 0.05;
    const next = options[0];
    // also consider max allowed with marriages that may come in prikup: limited to current hand rule
    if (probAtLeast(dist, next, pe.bias) >= thr) {
      // occasionally jump straight to a stronger bid like humans do
      let best = next;
      for (const v of options) if (probAtLeast(dist, v, pe.bias) >= Math.min(0.85, thr + 0.2)) best = v;
      if (best > next && C.random() < 0.35) return best;
      return next;
    }
    return 'pass';
  }

  // returns {action:'concede'} or {action:'play', contract, giveNext, givePrev}
  function aiTalon(st, p) {
    const pe = persona(st, p);
    const hand = st.hands[p];
    const unknown = deck().filter(c => !hand.includes(c));
    const cands = cheapestGifts(hand, 5);
    const pairs = [];
    for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) { pairs.push([cands[i], cands[j]]); pairs.push([cands[j], cands[i]]); }
    const n = Math.max(16, Math.round(pe.samples / 3));
    let best = null;
    for (const g of pairs) {
      const dist = sampleDeclarer(hand, unknown, p, g, n, st.contract);
      const mean = dist.reduce((a, b) => a + b, 0) / dist.length;
      const pMake = probAtLeast(dist, st.contract, pe.bias);
      const sc = pMake * 1000 + mean;
      if (!best || sc > best.sc) best = { g, dist, sc, pMake };
    }
    // more samples on the chosen gift for the raise decision
    const dist = best.dist.concat(sampleDeclarer(hand, unknown, p, best.g, n * 2, st.contract));
    const pMake = probAtLeast(dist, st.contract, pe.bias);
    const barrelMust = st.players[p].barrel && st.contract < 120;
    if (canRedealTalon(st) && pMake < 0.55) return { action: 'redeal' };
    if (pMake < (freeLeft(st, p) > 0 ? 0.3 : 0.15) && !barrelMust) return { action: 'concede' };
    let contract = st.contract;
    const opts = raiseOptions(st);
    for (const v of opts) {
      const pr = probAtLeast(dist, v, pe.bias);
      // expected value of contract v: pr*v - (1-pr)*v
      if (pr >= pe.raise && (2 * pr - 1) * v > (2 * probAtLeast(dist, contract, pe.bias) - 1) * contract) contract = v;
    }
    if (st.players[p].barrel && contract < 120 && opts.includes(120) && probAtLeast(dist, 120, pe.bias) > 0.3) contract = 120;
    return { action: 'play', contract, giveNext: best.g[0], givePrev: best.g[1] };
  }

  // Helper for the human: suggestion of max bid from current hand rules
  const T = {
    PERSONAS, MARR, PTS, FREE_CONCEDES, freeLeft, SUITS, RANKS, BARREL, WIN, newGame, startRound, nextRound, legalBids, applyBid, raiseOptions,
    finishTalon, concede, redealReasons, answerRedeal, aiRedeal, prikupNines, canRedealTalon, talonRedeal, legalPlays, playCard, canDeclare, marriagesIn, maxBidFor, aiBid, aiTalon, aiPlay, trickWinner,
    _sampleDeclarer: sampleDeclarer, _cheapestGifts: cheapestGifts, _deck: deck,
    pts, ord, sortHand(hand, trump) {
      const order = ['S', 'H', 'C', 'D'];
      return hand.slice().sort((a, b) => order.indexOf(s(a)) - order.indexOf(s(b)) || ord(b) - ord(a));
    },
    willDeclare(st, p, c) { return st.phase === 'play' && st.turn === p && canDeclare(st.hands[p], c, st.trick, st.done); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  else root.Thousand = T;
})(typeof window !== 'undefined' ? window : globalThis);
