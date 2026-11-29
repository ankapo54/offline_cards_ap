// UI for Gin Rummy
(function () {
  'use strict';
  const G = window.Gin, A = window.App;
  const H = A.cardHTML;

  function screen(st) {
    const ui = { sel: null, modalShown: false, seen: st.log.length };
    const P = st.players;
    const S = {
      save() { A.Store.set('save.gin', st); },
      leave() { R.stop(); },
      render, act,
      after() {},
    };
    const R = A.makeRunner(S, {
      botTurn: () => ['offer', 'draw', 'discard'].includes(st.phase) && st.turn === 1,
      delay: () => st.phase === 'discard' ? 1000 : 850,
      doBot() {
        if (st.phase === 'offer') { if (G.aiDraw(st, 1) === 'discard') G.offerTake(st, 1); else G.offerPass(st, 1); }
        else if (st.phase === 'draw') { if (G.aiDraw(st, 1) === 'discard') G.drawDiscard(st, 1); else G.drawStock(st, 1); }
        else if (st.phase === 'discard') { const d = G.aiDiscard(st, 1); if (d.bigGin) G.bigGin(st, 1); else G.discard(st, 1, d.card, d.knock); }
      },
      idle() { if ((st.phase === 'handEnd' || st.phase === 'gameOver') && !ui.modalShown) { ui.modalShown = true; endModal(); } },
    });

    function news() {
      const fresh = st.log.slice(ui.seen); ui.seen = st.log.length;
      const fx = A.fx, idx = n => P.findIndex(p => p.name === n);
      const t = fresh.filter(l => /takes|passes|draws|discards/.test(l) && !l.startsWith(P[0].name + ' '));
      if (t.length) A.toast(A.prettyLog(t[t.length - 1]), 1700);
      for (const l of fresh) {
        let m;
        if (/draws|discards|takes/.test(l)) A.sfx('card');
        if ((m = l.match(/^(.+) takes (the upcard )?\S+/)) && idx(m[1]) === 1 && Math.random() < 0.35) fx.react(1, '😏', null);
        if ((m = l.match(/^(.+?) (goes GIN|goes BIG GIN|knocks with \d+)\. (Knock|Gin|Big gin|Undercut): (.+) \+(\d+)/))) {
          const k = idx(m[1]), kind = m[3], w = idx(m[4]);
          if (w === 1) fx.react(1, kind === 'Undercut' ? '😂' : '😎', kind === 'Undercut' ? 'undercut' : kind === 'Knock' ? 'knock' : 'gin', 0.9);
          else fx.react(1, kind === 'Undercut' ? '😤' : '😩', 'lose', 0.8);
          A.sfx(w === 0 ? (kind === 'Knock' ? 'score' : 'big') : 'bad');
        }
        if ((m = l.match(/^(.+) wins the game/))) {
          if (idx(m[1]) === 0) { A.fx.confetti(); A.sfx('win'); fx.react(1, '👏', 'gamelose', 0.9); }
          else fx.react(1, '🥳', 'gamewin', 1);
        }
        if (/^Hand \d+:/.test(l)) A.sfx('deal');
      }
    }

    function bestDiscardInfo() {
      const h = st.hands[0];
      let best = null;
      for (const c of h) { if (c === st.justTook) continue; const d = G.dw(h.filter(x => x !== c)); if (!best || d < best.d) best = { c, d }; }
      return best;
    }

    function render() {
      news();
      const pe = G.PERSONAS.find(x => x.id === P[1].persona);
      const myTurn = st.turn === 0 && ['offer', 'draw', 'discard'].includes(st.phase);
      const top = G.top(st);
      const canDrawPile = myTurn && (st.phase === 'draw' || st.phase === 'offer') && top;
      const canDrawStock = myTurn && st.phase === 'draw';
      // prompt & actions
      let pr = '', acts = '';
      if (st.phase === 'offer') {
        if (st.turn === 0) { pr = `Take the upcard ${A.cname(top)}? ${st.offerStage === 0 ? '' : '(If you pass, ' + A.esc(P[1 - st.dealer].name) + ' draws from the stock.)'}`; acts = `<button class="btn" data-act="take">Take ${A.cname(top)}</button><button class="btn alt" data-act="pass">Pass</button>`; }
        else pr = `${A.esc(P[1].name)} is looking at the upcard…`;
      } else if (st.phase === 'draw') {
        if (st.turn === 0) pr = 'Draw: tap the stock or the discard pile.';
        else pr = `${A.esc(P[1].name)} is drawing…`;
      } else if (st.phase === 'discard') {
        if (st.turn === 0) {
          const b = bestDiscardInfo();
          const sel = ui.sel && st.hands[0].includes(ui.sel) && ui.sel !== st.justTook ? ui.sel : null;
          if (G.canBigGin(st, 0)) acts += `<button class="btn" data-act="biggin">BIG GIN! (+31)</button>`;
          if (sel) {
            const after = G.dw(st.hands[0].filter(x => x !== sel));
            pr = `Discard ${A.cname(sel)}? Deadwood after: ${after}.`;
            acts += `<button class="btn alt" data-act="discard">Discard ${A.cname(sel)}</button>`;
            if (G.canKnockWith(st, 0, sel)) acts += `<button class="btn" data-act="knock">${after === 0 ? 'GIN!' : 'Knock (' + after + ')'}</button>`;
          } else {
            pr = `Tap a card to discard.${st.justTook ? ` (Not the ${A.cname(st.justTook)} you just took.)` : ''}`;
            if (b && b.d <= 10) pr += ` You can knock — lowest deadwood ${b.d}.`;
          }
        } else pr = `${A.esc(P[1].name)} is thinking…`;
      } else if (st.phase === 'handEnd' || st.phase === 'gameOver') {
        pr = st.phase === 'gameOver' ? `${A.esc(P[st.winner].name)} wins the game!` : 'Hand over.';
        acts = `<button class="btn" data-act="showEnd">${st.phase === 'gameOver' ? 'Final result' : 'See hand'}</button>`;
      }
      const sorted = G.sortHand(st.hands[0]);
      let handHTML = '';
      const legalSel = st.phase === 'discard' && st.turn === 0;
      for (const m of sorted.melds) {
        const isSet = m.every(c => G.rn(c) === G.rn(m[0]));
        handHTML += `<div class="grp meld"><span class="glbl">${isSet ? 'Set' : 'Run'}</span>${m.slice().sort((a, b) => G.rn(a) - G.rn(b)).map(c => H(c, { act: 'card', cls: cardCls(c, legalSel) })).join('')}</div>`;
      }
      const dead = sorted.cards.slice(sorted.meldCount);
      if (dead.length) handHTML += `<div class="grp dead"><span class="glbl">Deadwood ${dead.reduce((a, c) => a + G.val(c), 0)}</span>${dead.map(c => H(c, { act: 'card', cls: cardCls(c, legalSel) })).join('')}</div>`;
      const dwNow = st.hands[0].length === 10 ? G.dw(st.hands[0]) : (bestDiscardInfo() || { d: '-' }).d;
      const lead = P[0].score === P[1].score ? -1 : P[0].score > P[1].score ? 0 : 1;
      return `<div class="bar"><button class="btn ghost small" data-act="home">‹ Menu</button><span class="title">Gin Rummy · Hand ${st.hand}</span><span class="spacer"></span>
          <div class="scores">${P.map((p, q) => `<span class="score ${lead === q ? 'lead' : ''}">${A.esc(p.name)}<b>${p.score}</b> <span class="badge bolt">${p.boxes} box${p.boxes === 1 ? '' : 'es'}</span></span>`).join('')}</div>
          <button class="btn ghost small" data-act="history">History</button></div>
        <div class="table">
          <div class="opps"><div class="opp ${st.turn === 1 && ['offer', 'draw', 'discard'].includes(st.phase) ? 'turn' : ''}">
            ${A.fx.avatar(P[1].persona, 1, { thinking: st.turn === 1 && ['offer', 'draw', 'discard'].includes(st.phase) })}
            <div class="meta">
              <div class="nm">${A.esc(P[1].name)}${st.dealer === 1 ? ' <span class="badge">dealer</span>' : ''}</div><div class="st">${pe ? pe.style : ''}</div>
              <div class="backs">${A.backs(st.hands[1].length)}</div>
              <div class="st">${st.oppHas[0].length ? 'Took from the pile: ' + st.oppHas[0].map(A.cname).join(' ') : ''}</div>
            </div>
          </div></div>
          <div class="center">
            <div class="pile ${canDrawStock ? 'tap' : ''}" ${canDrawStock ? 'data-act="stock"' : ''}><div class="lbl">Stock · ${st.stock.length}${st.stock.length <= 4 ? ' (dead at 2!)' : ''}</div>${st.stock.length ? H(null, { back: true }) : '<div class="card slot"></div>'}</div>
            <div class="pile ${canDrawPile ? 'tap' : ''}" ${canDrawPile ? 'data-act="pile"' : ''}><div class="lbl">Discard pile · ${st.discard.length}</div><div class="dpile">${st.discard.slice(-4, -1).map(c => H(c, { cls: 'under' })).join('')}${top ? H(top, { cls: st.lastDiscardBy === 1 && A.animOnce('d' + st.hand + '-' + st.discard.length + '-' + top) ? 'fly1' : '' }) : '<div class="card slot"></div>'}</div></div>
          </div>
          <div class="info">
            <div class="prompt" style="${myTurn ? 'color:var(--gold)' : ''}">${pr}</div>
            <div class="actions">${acts}</div>
            <div class="tagrow"><span class="tag">Deadwood: <b>${dwNow}</b></span>${st.dealer === 0 ? '<span class="tag">You dealt</span>' : ''}</div>
            <div class="log">${st.log.slice(-2).map(A.prettyLog).join('<br>')}</div>
          </div>
          <div class="hand">${handHTML}</div>
        </div>`;
    }
    function cardCls(c, legalSel) {
      let cls = '';
      if (c === ui.sel && legalSel) cls += ' sel';
      if (legalSel && c === st.justTook) cls += ' dim';
      if ((st.phase === 'discard' && st.turn === 0) && (c === st.justTook || (st.lastDrawSource === 'stock' && c === st.lastStockCard))) cls += ' new';
      return cls;
    }

    function act(a, d) {
      if (a === 'history') return historyModal();
      if (a === 'showEnd') { ui.modalShown = true; return endModal(); }
      if (a === 'nextHand') { A.closeModal(); ui.modalShown = false; ui.sel = null; G.nextHand(st); return R.done(); }
      if (a === 'newGame') { A.closeModal(); return A.go(A.Setup('gin')); }
      if (st.turn !== 0) return;
      if (st.phase === 'offer') {
        if (a === 'take' || a === 'pile') { G.offerTake(st, 0); return R.done(); }
        if (a === 'pass') { G.offerPass(st, 0); return R.done(); }
      }
      if (st.phase === 'draw') {
        if (a === 'stock') { G.drawStock(st, 0); ui.sel = null; A.toast(`You drew ${A.cname(st.lastStockCard)}`, 2000); return R.done(); }
        if (a === 'pile') { G.drawDiscard(st, 0); ui.sel = null; return R.done(); }
      }
      if (st.phase === 'discard') {
        if (a === 'card') {
          if (d.c === st.justTook) { A.toast("You can't discard the card you just took."); return; }
          if (ui.sel === d.c) { G.discard(st, 0, d.c, false); ui.sel = null; return R.done(); }
          ui.sel = d.c; return A.render();
        }
        if (a === 'discard' && ui.sel) { G.discard(st, 0, ui.sel, false); ui.sel = null; return R.done(); }
        if (a === 'knock' && ui.sel) { G.discard(st, 0, ui.sel, true); ui.sel = null; return R.done(); }
        if (a === 'biggin') { G.bigGin(st, 0); return R.done(); }
      }
    }

    function meldRow(melds, dead, lay) {
      return `<div class="cardrow">${melds.map(m => `<div class="row cardrow tight">${m.slice().sort((a, b) => G.rn(a) - G.rn(b)).map(c => H(c, { cls: 'mini' })).join('')}</div>`).join('')}
        ${lay && lay.length ? `<div class="row cardrow tight" title="laid off">${lay.map(c => H(c, { cls: 'mini new' })).join('')}</div>` : ''}
        ${dead.length ? `<div class="row cardrow tight" style="opacity:.75">${dead.map(c => H(c, { cls: 'mini dim' })).join('')}</div>` : ''}</div>`;
    }
    function endModal() {
      const r = st.result;
      if (!r) return;
      let body;
      if (r.dead) {
        body = `<div class="notes">The stock ran down to two cards: no score this hand.</div>`;
      } else {
        const k = r.knocker, o = 1 - k;
        body = `<div class="handshow"><div class="who">${A.esc(P[k].name)} — ${r.kind === 'Gin' || r.kind === 'Big gin' ? r.kind.toUpperCase() : 'knocked'} · deadwood ${r.knock.dw}</div>${meldRow(r.knock.melds, r.knock.dead)}</div>
          <div class="handshow"><div class="who">${A.esc(P[o].name)} · deadwood ${r.def.dw}${r.def.layoffs.length ? ' (laid off ' + r.def.layoffs.map(A.cname).join(' ') + ')' : ''}</div>${meldRow(r.def.melds, r.def.dead, r.def.layoffs)}</div>
          <div class="notes"><b>${r.kind}</b>: ${A.esc(P[r.winner].name)} scores <b>${r.pts}</b>${r.kind === 'Undercut' ? ' (difference + 25 undercut bonus)' : r.kind === 'Knock' ? ' (deadwood difference)' : r.kind === 'Gin' ? ' (25 + opponent deadwood)' : ' (31 + opponent deadwood)'}.</div>`;
      }
      const over = st.phase === 'gameOver';
      let fin = '';
      if (over) {
        const f = st.final, w = f.winner, l = 1 - w;
        fin = `<table><tr><th></th><th>${A.esc(P[w].name)}</th><th>${A.esc(P[l].name)}</th></tr>
          <tr><td>Points</td><td>${P[w].score}</td><td>${P[l].score}</td></tr>
          <tr><td>Hands won (25 each)</td><td>${P[w].boxes}</td><td>${P[l].boxes}</td></tr>
          <tr><td>Game bonus</td><td>100</td><td>—</td></tr>
          <tr><td><b>Net win</b></td><td><b>${f.total}</b>${f.shutout ? ' (shutout ×2)' : ''}</td><td></td></tr></table>`;
        if (!st.statsDone) { st.statsDone = true; S.save(); A.recordResult('gin', [P[1].name], w === 0); }
      }
      A.modal(`<h3>${over ? (st.winner === 0 ? 'You win the game! 🎉' : A.esc(P[st.winner].name) + ' wins the game') : 'Hand ' + st.hand}</h3>${body}${fin}
        <div class="notes">Score: ${P.map(p => A.esc(p.name) + ' ' + p.score).join(' · ')} (to ${G.GAME})</div>
        <div class="btns">${over ? `<button class="btn alt" data-act="home">Menu</button><button class="btn" data-act="newGame">New game</button>` : `<button class="btn ghost" data-act="closeModal">Look at table</button><button class="btn" data-act="nextHand">Next hand</button>`}</div>`);
    }
    function historyModal() {
      const rows = st.history.map(h => `<tr><td>${h.hand}</td><td>${h.dead ? 'Dead hand' : h.kind + ' — ' + A.esc(P[h.winner].name) + ' +' + h.pts}</td><td>${h.scores[0]}</td><td>${h.scores[1]}</td></tr>`).join('');
      A.modal(`<h3>Hands</h3><table><tr><th>#</th><th>Result</th><th>${A.esc(P[0].name)}</th><th>${A.esc(P[1].name)}</th></tr>${rows || '<tr><td colspan="4">No hands yet</td></tr>'}</table>
        <div class="notes">Knock with 10 or less deadwood. Gin +25, big gin +31, undercut +25. Game to 100: +100 game bonus, +25 per hand won, shutout doubles.</div>
        <div class="btns"><button class="btn" data-act="closeModal">Close</button></div>`);
    }
    S.start = () => R.next();
    return S;
  }

  A.games.gin = {
    personas: G.PERSONAS,
    rulesNote: 'Classic rules: 10 cards, non-dealer gets first chance at the upcard. Knock at 10 or less; opponent lays off on your melds (not on gin). Gin 25, big gin 31, undercut 25. You may not discard the card you just took from the pile. Hand is dead when 2 cards remain in the stock. Game to 100 with 100 game bonus, 25 per hand won, shutout doubles.',
    start(ids) { const st = G.newGame(A.playerName(), ids[0]); const S = screen(st); A.go(S); S.save(); S.start(); },
    resume(st) { const S = screen(st); A.go(S); S.start(); },
  };
})();
