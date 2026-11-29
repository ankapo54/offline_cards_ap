// UI for Rummy 500 (2 or 3 players)
(function () {
  'use strict';
  const R5 = window.Rummy, A = window.App;
  const H = A.cardHTML;
  const COLORS = ['#f0c35a', '#7fd3ff', '#ff8fb1'];

  function screen(st) {
    const n = st.n;
    const P = st.players;
    const ui = { sel: [], take: null, arr: A.Store.get('rummyArr', 'melds'), modalShown: false, seen: st.log.length };
    const S = {
      save() { A.Store.set('save.rummy', st); },
      leave() { RN.stop(); },
      render, act, after() { },
    };
    const RN = A.makeRunner(S, {
      botTurn: () => (st.phase === 'draw' || st.phase === 'play') && st.turn !== 0,
      delay: () => st.phase === 'draw' ? 900 : 950,
      doBot() {
        const p = st.turn;
        if (st.phase === 'draw') {
          const d = R5.aiDraw(st, p);
          if (d.action === 'stock') R5.drawStock(st, p);
          else if (d.action === 'pile') R5.takePile(st, p, d.index);
          else R5.endByStock(st);
        } else {
          const s = R5.aiStep(st, p);
          if (s.action === 'meld') R5.layMeld(st, p, s.cards);
          else if (s.action === 'layoff') R5.layOff(st, p, s.c, s.id);
          else R5.discard(st, p, s.c);
        }
      },
      idle() {
        if ((st.phase === 'handEnd' || st.phase === 'gameOver') && !ui.modalShown) { ui.modalShown = true; setTimeout(endModal, 900); }
      },
    });

    function news() {
      const fresh = st.log.slice(ui.seen); ui.seen = st.log.length;
      const fx = A.fx, idx = nm => P.findIndex(p => p.name === nm);
      for (const l of fresh) {
        let m;
        if (/draws|takes|discards|melds|lays off/.test(l)) A.sfx('card');
        if ((m = l.match(/^(.+) takes (\d+) cards from the pile/))) { const p = idx(m[1]); if (p > 0) fx.react(p, '😏', +m[2] >= 4 ? 'Thank you!' : null, 0.8); else A.sfx('score'); }
        else if ((m = l.match(/^(.+) melds .* \(\+(\d+)\)/))) { const p = idx(m[1]); if (p > 0 && +m[2] >= 25) fx.react(p, '😄', 'Look at that!', 0.6); if (p === 0) A.sfx('score'); }
        else if ((m = l.match(/^(.+) lays off .* \(\+(\d+)\)/)) && idx(m[1]) === 0) A.sfx('score');
        else if ((m = l.match(/^(.+) goes out!/))) {
          const p = idx(m[1]);
          if (p > 0) { fx.react(p, '😎', 'Out!', 1); for (let q = 1; q < n; q++) if (q !== p) fx.react(q, '😩', null); }
          else { A.sfx('big'); for (let q = 1; q < n; q++) fx.react(q, '😩', 'lose', 0.7); }
        }
        else if ((m = l.match(/^(.+) wins the game/))) {
          const p = idx(m[1]);
          if (p === 0) { fx.confetti(); A.sfx('win'); for (let q = 1; q < n; q++) fx.react(q, '👏', 'gamelose', 0.9); }
          else fx.react(p, '🥳', 'gamewin', 1);
        }
        else if (/^Hand \d+:/.test(l)) A.sfx('deal');
      }
      // pile pickups worth a toast so you see what an opponent collected
      const t = fresh.filter(l => /takes .* from the pile|takes \d+ cards/.test(l) && !l.startsWith(P[0].name + ' '));
      if (t.length) A.toast(A.prettyLog(t[t.length - 1]), 1900);
    }

    // ---------- helpers ----------
    const myTurn = () => st.turn === 0 && (st.phase === 'draw' || st.phase === 'play');
    const selMeld = () => ui.sel.length >= 3 ? R5.checkMeld(ui.sel) : null;
    const fitsOn = c => st.melds.filter(m => R5.layoffSpot(m, c)).map(m => m.id);

    function oppPanel(q) {
      const pl = P[q], pe = R5.PERSONAS.find(x => x.id === pl.persona);
      const isTurn = st.turn === q && (st.phase === 'draw' || st.phase === 'play');
      return `<div class="opp ${isTurn ? 'turn' : ''}" style="border-top:3px solid ${COLORS[q]}">
        ${A.fx.avatar(pl.persona, q, { thinking: isTurn })}
        <div class="meta">
          <div class="nm">${A.esc(pl.name)}${st.dealer === q ? ' <span class="badge">dealer</span>' : ''}</div>
          <div class="st">${pe ? pe.style : ''}</div>
          <div class="backs">${A.backs(st.hands[q].length)}</div>
          <div class="st">${st.hands[q].length} cards · melded ${st.handPts[q]}</div>
        </div>
      </div>`;
    }

    function pileHTML() {
      const L = st.discard.length;
      const canPick = myTurn() && st.phase === 'draw';
      return st.discard.map((c, i) => {
        let cls = 'mini';
        if (ui.take != null && i >= ui.take) cls += ' hl';
        if (i === L - 1 && st.lastDiscardBy > 0 && A.animOnce('rd' + st.hand + '-' + L + '-' + c)) cls += ' fly1';
        return H(c, { cls, act: canPick ? 'pile' : null, style: canPick ? '' : '' }).replace('class="card', `data-i="${i}" class="card`);
      }).join('') || '<div class="card slot mini"></div>';
    }

    function meldsHTML() {
      if (!st.melds.length) return '<div class="lbl" style="color:var(--muted)">No melds on the table yet.</div>';
      const one = ui.sel.length === 1 && st.phase === 'play' && st.turn === 0 ? fitsOn(ui.sel[0]) : [];
      return st.melds.map(m => {
        const fit = one.includes(m.id);
        const owners = [...new Set(Object.values(m.owners))];
        const fresh = m.id === st.lastMeld && A.animOnce('m' + st.hand + '-' + m.id + '-' + m.cards.length);
        return `<div class="meldbox ${fit ? 'fit' : ''} ${fresh ? 'pop' : ''}" ${fit ? `data-act="layoff" data-id="${m.id}"` : ''}>
          <div class="mcards">${m.cards.map(c => H(c, { cls: 'mini', style: `box-shadow: inset 0 -4px 0 ${COLORS[m.owners[c]]}, 0 2px 4px rgba(0,0,0,.35)` })).join('')}</div>
          <div class="mown">${owners.map(o => `<i style="background:${COLORS[o]}"></i>`).join('')}${fit ? ' tap to lay off' : ''}</div>
        </div>`;
      }).join('');
    }

    // Hand grouped for melding: ready melds, cards that lay off on the table, near-melds, the rest.
    function groups() {
      const hand = st.hands[0];
      const pl = R5.plan(hand, st.melds, st.mustUse);
      const out = pl.melds.map(m => m.slice());
      const lays = [];
      for (const l of pl.lay) { if (l.id == null && l.own >= 0) out[l.own].push(l.c); else lays.push(l.c); }
      const ordered = cs => { const m = R5.checkMeld(cs); return m && m.type === 'run' ? R5.sortHand(cs, true).sort((a, b) => R5.rn(a) - R5.rn(b)) : R5.sortHand(cs, true); };
      const res = out.map(cs => { const m = R5.checkMeld(cs); return { kind: 'meld', cards: ordered(cs), label: `${m ? (m.type === 'set' ? 'Set' : 'Run') : 'Meld'} · ${cs.reduce((a, c) => a + R5.val(c), 0)}` }; });
      if (lays.length) res.push({ kind: 'lay', cards: R5.sortHand(lays), label: 'Lays off' });
      // near-melds among the rest: pairs of a rank, then two of a suit within 2 ranks
      let rest = pl.dead.slice();
      const near = [];
      const byR = {};
      for (const c of rest) (byR[R5.rn(c)] = byR[R5.rn(c)] || []).push(c);
      for (const k in byR) if (byR[k].length >= 2) near.push(byR[k]);
      rest = rest.filter(c => !near.flat().includes(c));
      const bySuit = R5.sortHand(rest);
      for (let i = 0; i < bySuit.length - 1; i++) {
        const a = bySuit[i], b = bySuit[i + 1];
        if (a.slice(-1) === b.slice(-1) && R5.rn(b) - R5.rn(a) <= 2) { near.push([a, b]); i++; }
      }
      rest = rest.filter(c => !near.flat().includes(c));
      for (const g of near) res.push({ kind: 'near', cards: g, label: 'Almost' });
      if (rest.length) res.push({ kind: 'dead', cards: R5.sortHand(rest), label: 'Others' });
      return res;
    }
    function groupsHTML(cardH) {
      const canSel = myTurn() && st.phase === 'play';
      return groups().map(g => `<div class="grp ${g.kind === 'meld' ? 'meld' : g.kind === 'lay' ? 'lay' : g.kind === 'near' ? 'near' : 'dead'}">
          <span class="glbl" ${canSel && g.kind === 'meld' ? `data-act="selgrp" data-cards="${g.cards.join(',')}"` : ''}>${g.label}${canSel && g.kind === 'meld' ? ' · tap' : ''}</span>${g.cards.map(cardH).join('')}</div>`).join('');
    }

    function render() {
      news();
      let pr = '', acts = '';
      const meld = selMeld();
      if (st.phase === 'draw') {
        if (st.turn === 0) {
          if (ui.take != null) {
            const k = st.discard.length - ui.take;
            pr = k === 1 ? `Take ${A.cname(st.discard[ui.take])}?` : `Take ${k} cards? You must meld the ${A.cname(st.discard[ui.take])} this turn.`;
            acts = `<button class="btn" data-act="takeGo">Take ${k === 1 ? 'it' : k + ' cards'}</button><button class="btn alt" data-act="takeCancel">Cancel</button>`;
          } else pr = 'Draw from the stock, or tap a card in the discard pile to take it and everything above it.';
        } else pr = `${A.esc(P[st.turn].name)} is drawing…`;
      } else if (st.phase === 'play') {
        if (st.turn === 0) {
          if (st.mustUse) pr = `You must meld the ${A.cname(st.mustUse)} before you discard.`;
          else if (ui.sel.length === 1) pr = fitsOn(ui.sel[0]).length ? 'Tap a glowing meld to lay this card off — or discard it.' : 'Discard this card, or pick more cards to make a meld.';
          else if (ui.sel.length >= 2) pr = meld ? `That's a ${meld.type} — lay it down?` : 'Not a meld yet: sets of 3–4 of a rank, or runs of 3+ in one suit.';
          else pr = 'Select cards to meld, one card to lay off, or one card to discard.';
          if (meld) acts += `<button class="btn" data-act="meld">Meld (${meld.cards.reduce((a, c) => a + (R5.rn(c) === 1 && meld.type === 'run' && meld.lo === 1 ? 1 : R5.val(c)), 0)} pts)</button>`;
          if (ui.sel.length === 1) acts += `<button class="btn alt" data-act="discard" ${R5.canDiscard(st, 0, ui.sel[0]) ? '' : 'disabled'}>Discard ${A.cname(ui.sel[0])}</button>`;
          if (ui.sel.length) acts += `<button class="btn ghost small" data-act="clear">Clear</button>`;
        } else pr = `${A.esc(P[st.turn].name)} is playing…`;
      } else if (st.phase === 'handEnd') { pr = 'Hand over.'; acts = '<button class="btn" data-act="showEnd">Scores</button>'; }
      else if (st.phase === 'gameOver') { pr = `${A.esc(P[st.winner].name)} wins!`; acts = '<button class="btn" data-act="showEnd">Result</button>'; }

      const isNew = c => st.turn === 0 && st.phase === 'play' && (c === st.lastDraw || (st.lastTaken && st.lastTaken.includes(c))) && st.lastMover === 0;
      const cardH = c => {
        let cls = '';
        if (ui.sel.includes(c)) cls += ' sel';
        if (isNew(c)) cls += ' new';
        if (c === st.mustUse) cls += ' must';
        return H(c, { act: 'card', cls });
      };
      const handHTML = ui.arr === 'melds' ? groupsHTML(cardH) : R5.sortHand(st.hands[0], ui.arr === 'rank').map(cardH).join('');
      const canStock = myTurn() && st.phase === 'draw' && st.stock.length;
      return `<div class="bar"><button class="btn ghost small" data-act="home">‹ Menu</button><span class="title">Rummy 500 · Hand ${st.hand}</span><span class="spacer"></span>
          <div class="scores">${P.map((p, q) => `<span class="score" style="border-left:4px solid ${COLORS[q]}">${A.esc(p.name)}<b>${p.score}</b></span>`).join('')}</div>
          <button class="btn ghost small" data-act="history">History</button></div>
        <div class="table rummy">
          <div class="opps">${P.slice(1).map((_, i) => oppPanel(i + 1)).join('')}</div>
          <div class="rtable">
            <div class="row" style="gap:16px;align-items:flex-end">
              <div class="pile stockpile ${canStock ? 'tap' : ''}" ${canStock ? 'data-act="stock"' : ''}><div class="lbl">Stock · ${st.stock.length}</div>${st.stock.length ? H(null, { back: true, cls: 'mini' }) : '<div class="card slot mini"></div>'}</div>
              <div class="pile" style="min-width:0;flex:1"><div class="lbl">Discard pile · ${st.discard.length}${myTurn() && st.phase === 'draw' ? ' — tap any card' : ''}</div><div class="rpile">${pileHTML()}</div></div>
            </div>
            <div class="melds">${meldsHTML()}</div>
          </div>
          <div class="info">
            <div class="prompt" style="${myTurn() ? 'color:var(--gold)' : ''}">${pr}</div>
            <div class="actions">${acts}</div>
            <div class="tagrow"><span class="tag">This hand: <b>${st.handPts[0]}</b> melded</span><span class="tag">In hand: <b>−${st.hands[0].reduce((a, c) => a + R5.val(c), 0)}</b></span>
              <span class="seg small">${[['melds', 'Melds'], ['suit', 'Suit'], ['rank', 'Rank']].map(([k, t]) => `<button class="${ui.arr === k ? 'on' : ''}" data-act="arr" data-k="${k}">${t}</button>`).join('')}</span></div>
            <div class="log">${st.log.slice(-2).map(A.prettyLog).join('<br>')}</div>
          </div>
          <div class="hand">${handHTML}</div>
        </div>`;
    }

    function act(a, d, el) {
      if (a === 'history') return historyModal();
      if (a === 'showEnd') return endModal();
      if (a === 'nextHand') { A.closeModal(); ui.modalShown = false; ui.sel = []; R5.nextHand(st); return RN.done(); }
      if (a === 'newGame') { A.closeModal(); return A.go(A.Setup('rummy')); }
      if (a === 'arr') { ui.arr = d.k; A.Store.set('rummyArr', ui.arr); return A.render(); }
      if (!myTurn()) return;
      if (st.phase === 'draw') {
        if (a === 'stock') { R5.drawStock(st, 0); st.lastMover = 0; ui.take = null; A.toast(`You drew ${A.cname(st.lastDraw)}`, 1800); return RN.done(); }
        if (a === 'pile') {
          const i = +el.dataset.i;
          if (!R5.canTake(st, 0, i)) { A.toast(`You can only take ${A.cname(st.discard[i])} if you can meld it (or lay it off) this turn.`, 2600); return; }
          ui.take = ui.take === i ? null : i; return A.render();
        }
        if (a === 'takeCancel') { ui.take = null; return A.render(); }
        if (a === 'takeGo' && ui.take != null) { st.lastDraw = null; R5.takePile(st, 0, ui.take); st.lastMover = 0; ui.take = null; ui.sel = st.mustUse ? [st.mustUse] : []; return RN.done(); }
      }
      if (st.phase === 'play') {
        if (a === 'card') { const i = ui.sel.indexOf(d.c); if (i >= 0) ui.sel.splice(i, 1); else ui.sel.push(d.c); return A.render(); }
        if (a === 'selgrp') { ui.sel = d.cards.split(','); return A.render(); }
        if (a === 'clear') { ui.sel = []; return A.render(); }
        if (a === 'meld' && selMeld()) { R5.layMeld(st, 0, ui.sel.slice()); ui.sel = []; return RN.done(); }
        if (a === 'layoff' && ui.sel.length === 1) { R5.layOff(st, 0, ui.sel[0], +d.id); ui.sel = []; return RN.done(); }
        if (a === 'discard' && ui.sel.length === 1) {
          if (!R5.canDiscard(st, 0, ui.sel[0])) { A.toast(st.mustUse ? 'Meld the card you took from the pile first.' : "You can't discard the card you just took."); return; }
          R5.discard(st, 0, ui.sel[0]); ui.sel = []; st.lastMover = null; return RN.done();
        }
      }
    }

    function endModal() {
      const r = st.result; if (!r) return;
      const over = st.phase === 'gameOver';
      if (over && !st.statsDone) { st.statsDone = true; S.save(); A.recordResult('rummy', P.slice(1).map(p => p.name + (n === 3 ? ' (3p)' : '')), st.winner === 0); }
      const rows = P.map((p, q) => { const x = r.rows[q]; return `<tr><td>${A.esc(p.name)}${r.out === q ? ' <span class="badge" style="background:#3a6ea5">out</span>' : ''}</td><td class="pos">+${x.melded}</td><td class="neg">−${x.left}</td><td class="${x.delta >= 0 ? 'pos' : 'neg'}">${x.delta >= 0 ? '+' : ''}${x.delta}</td><td><b>${x.score}</b></td></tr>`; }).join('');
      const left = P.map((p, q) => r.rows[q].cards.length ? `<div class="handshow"><div class="who">${A.esc(p.name)} was left holding</div><div class="cardrow">${r.rows[q].cards.map(c => H(c, { cls: 'mini' })).join('')}</div></div>` : '').join('');
      A.modal(`<h3>${over ? (st.winner === 0 ? 'You win! 🎉' : A.esc(P[st.winner].name) + ' wins') : 'Hand ' + st.hand}</h3>
        <div class="notes">${r.out != null ? A.esc(P[r.out].name) + ' went out.' : 'The stock ran out.'}</div>
        <table><tr><th>Player</th><th>Melded</th><th>In hand</th><th>Hand</th><th>Total</th></tr>${rows}</table>${left}
        <div class="notes">First to ${R5.GOAL} wins.</div>
        <div class="btns">${over ? `<button class="btn alt" data-act="home">Menu</button><button class="btn" data-act="newGame">New game</button>` : `<button class="btn ghost" data-act="closeModal">Look at table</button><button class="btn" data-act="nextHand">Next hand</button>`}</div>`);
    }
    function historyModal() {
      const rows = st.history.map(h => `<tr><td>${h.hand}</td>${h.deltas.map((d, q) => `<td>${h.scores[q]} <small class="${d >= 0 ? 'pos' : 'neg'}">(${d >= 0 ? '+' : ''}${d})</small></td>`).join('')}</tr>`).join('');
      A.modal(`<h3>Hands</h3><table><tr><th>#</th>${P.map(p => `<th>${A.esc(p.name)}</th>`).join('')}</tr>${rows || '<tr><td colspan="4">No hands yet</td></tr>'}</table>
        <div class="notes">Take any card from the pile with everything above it, but you must meld that card the same turn. Ace 15 (1 in A-2-3), 10/J/Q/K 10, others face value. Melds score for you, cards left in hand count against you. First to 500.</div>
        <div class="btns"><button class="btn" data-act="closeModal">Close</button></div>`);
    }
    S.start = () => RN.next();
    return S;
  }

  A.games.rummy = {
    personas: R5.PERSONAS,
    rulesNote: '2 players: 13 cards each. 3 players: 7 cards each. Take any card from the discard pile with everything above it, as long as you meld that card the same turn. Lay off on anyone\'s melds. The hand ends when someone goes out or the stock runs out. Melded points count for you, cards left in hand against you. First to 500.',
    start(ids, n) { const st = R5.newGame(A.playerName(), ids, n); const S = screen(st); A.go(S); S.save(); S.start(); },
    resume(st) { const S = screen(st); A.go(S); S.start(); },
  };
})();
