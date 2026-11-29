// UI for Cribbage (2 or 3 players)
(function () {
  'use strict';
  const X = window.Cribbage, A = window.App;
  const H = A.cardHTML;
  const COLORS = ['#f0c35a', '#7fd3ff', '#ff8fb1'];

  function screen(st) {
    const n = st.n || 2;
    const ui = { sel: [], modalShown: false, seenEv: 0, lastSeq: null, seen: st.log.length, cnt: null, cntTimer: null };
    const P = st.players;
    const S = {
      save() { A.Store.set('save.cribbage', st); },
      leave() { R.stop(); clearTimeout(ui.cntTimer); },
      render, act,
      after() {},
    };
    function news() {
        if (ui.seenEv > st.events.length) ui.seenEv = 0;
        const ev = st.events.slice(ui.seenEv); ui.seenEv = st.events.length;
        const fresh = st.log.slice(ui.seen); ui.seen = st.log.length;
        const go = fresh.filter(l => / says go\./.test(l));
        // your own scores show as a toast; opponents announce theirs in a speech bubble (one message each)
        const mine = ev.filter(e => e.p === 0);
        if (mine.length && st.phase === 'peg') { const e = mine[mine.length - 1]; A.toast(`${A.esc(e.why.replace(/ \(count \d+\)/, ''))} — you score ${e.pts}`, 2000); }
        for (const l of go) { const q = P.findIndex(p => l.startsWith(p.name + ' says go')); if (q > 0) A.fx.react(q, '🙅', 'Go.', 1); }
        for (const e of ev) {
          if (st.phase !== 'peg' && st.phase !== 'gameOver') continue;
          const kind = e.why.replace(/ \(count \d+\)/, '');
          if (e.p !== 0) {
            const call = { 'Fifteen': 'Fifteen two!', 'Pair': 'Pair!', 'Pair royal': 'Pair royal!', 'Double pair royal': 'Double pair royal!!', 'Thirty-one': 'Thirty-one!', 'Go': 'Go!', 'His heels': 'His heels!' }[kind.split(' + ')[0]] || (/Run/.test(kind) ? kind + '!' : null);
            A.fx.react(e.p, e.pts >= 4 ? '😁' : '😄', (call || kind) + ' +' + e.pts, 1);
          } else A.sfx(e.pts >= 4 ? 'big' : 'score');
        }
        for (const l of fresh) if (/^Hand \d+:/.test(l)) A.sfx('deal');
    }
    const R = A.makeRunner(S, {
      botTurn: () => (st.phase === 'discard' && st.discarded.some((d, q) => q > 0 && !d)) || (st.phase === 'peg' && st.turn !== 0),
      delay: () => st.phase === 'discard' ? 400 : (X.legalPeg(st, st.turn).length === 1 ? 650 : 1050),
      doBot() {
        if (st.phase === 'discard') { for (let q = 1; q < n; q++) if (!st.discarded[q]) X.discardToCrib(st, q, X.aiDiscard(st, q)); }
        else if (st.phase === 'peg') pegAndHold(st.turn, X.aiPeg(st, st.turn));
      },
      release: () => { ui.lastSeq = null; },
      idle() {
        if (st.phase === 'show' && !ui.cnt) startCount();
        if (st.phase === 'gameOver' && !ui.modalShown) { ui.modalShown = true; setTimeout(endModal, 1200); }
      },
    });

    // ----- counting walkthrough -----
    function startCount() {
      ui.cnt = { step: st.show.step, i: 0, done: false };
      A.render();
      tickCount(600);
    }
    function tickCount(ms) {
      clearTimeout(ui.cntTimer);
      ui.cntTimer = setTimeout(() => {
        if (A.screen !== S || !ui.cnt || ui.cnt.done) return;
        const items = st.show.order[ui.cnt.step].res.items;
        if (ui.cnt.i < items.length) { ui.cnt.i++; A.sfx('card'); A.render(); tickCount(1000); return; }
        finishCount();
      }, ms * A.speed());
    }
    function finishCount() {
      clearTimeout(ui.cntTimer);
      ui.cnt.i = st.show.order[ui.cnt.step].res.items.length;
      ui.cnt.done = true;
      const it = st.show.order[ui.cnt.step], tot = it.res.total;
      if (it.who !== 0) { if (tot >= 12) A.fx.react(it.who, '😍', 'big', 0.9); else if (tot === 0) A.fx.react(it.who, '😑', 'nothing', 0.8); }
      else { if (tot > 0) A.sfx(tot >= 12 ? 'big' : 'score'); if (tot >= 12) for (let q = 1; q < n; q++) A.fx.react(q, '😮', 'nice', 0.8); }
      X.showNext(st);
      if (st.phase === 'gameOver') celebrate();
      S.save(); A.render(); R.next();
    }

    function pegAndHold(p, c) {
      const prev = st.peg.seq.concat([c]);
      ui.lastWho = ui.lastWho || [];
      X.pegPlay(st, p, c);
      A.sfx('card');
      if (st.phase !== 'peg' || st.peg.seq.length === 0) { ui.lastSeq = prev; R.hold(1600); }
      if (st.phase === 'gameOver') celebrate();
    }

    function board() {
      const lane = q => {
        const pl = P[q];
        const pos = v => `${(v / 121) * 100}%`;
        return `<div class="lane"><span class="lname">${A.esc(pl.name)}</span>
          <span class="peg back" style="left:${pos(pl.prev)};background:${COLORS[q]}"></span>
          <span class="peg" style="left:${pos(pl.score)};background:${COLORS[q]}"></span>
          <span class="lsc">${pl.score}</span></div>`;
      };
      return `<div class="board">${P.map((_, q) => lane(q)).join('')}</div>`;
    }

    function oppPanel(q) {
      const pl = P[q], pe = X.PERSONAS.find(x => x.id === pl.persona);
      const pg = st.peg;
      const isTurn = st.phase === 'peg' && st.turn === q && !ui.lastSeq;
      const cardsLeft = st.phase === 'peg' ? pg.hands[q].length : (st.phase === 'discard' ? st.hands[q].length : 0);
      const played = st.phase === 'peg' ? pg.played[q] : [];
      return `<div class="opp ${isTurn ? 'turn' : ''}" style="border-top:3px solid ${COLORS[q]}">
        ${A.fx.avatar(pl.persona, q, { thinking: isTurn })}
        <div class="meta">
          <div class="nm">${A.esc(pl.name)}${st.dealer === q ? ' <span class="badge">crib</span>' : ''}</div>
          <div class="st">${pe ? pe.style : ''}</div>
          <div class="backs">${A.backs(cardsLeft)}</div>
          ${played.length ? `<div class="cardrow tight">${played.map(c => H(c)).join('')}</div>` : ''}
        </div>
      </div>`;
    }

    // who played each card of the current pegging sequence
    function seqOwners(seq) {
      const hist = st.peg.history;
      return seq.map(c => { for (let i = hist.length - 1; i >= 0; i--) if (hist[i].c === c) return hist[i].p; return 0; });
    }

    function showPanel() {
      const order = st.show.order;
      let step, i, done;
      if (ui.cnt) ({ step, i, done } = ui.cnt);
      else if (st.phase === 'show') { step = st.show.step; i = 0; done = false; } // about to count: nothing revealed yet
      else { step = Math.max(0, st.show.step - 1); i = order[step].res.items.length; done = true; }
      const it = order[step];
      const items = it.res.items;
      const cur = i > 0 ? items[i - 1] : null;
      const hl = new Set(cur ? cur.cards : []);
      const who = it.who === 0 ? 'Your' : A.esc(P[it.who].name) + "'s";
      const cards = it.cards.map(c => H(c, { cls: hl.has(c) ? 'hl' : '' })).join('');
      const starter = H(st.starter, { cls: hl.has(st.starter) ? 'hl' : '' });
      let run = 0;
      const lines = items.slice(0, i).map((x, k) => { run += x.pts; return `<div class="on ${k === i - 1 ? 'cur' : ''}">${x.kind} <b>+${x.pts}</b> = ${run}</div>`; }).join('');
      const total = done ? `<div class="tot">${it.res.total === 0 ? 'Nothing — 0' : 'Total ' + it.res.total}</div>` : '';
      return `<div class="pile" data-act="skipCount"><div class="lbl" style="font-size:16px">${who} ${it.what}${it.what === 'crib' ? '' : ''} · ${step + 1} of ${order.length}</div>
          <div class="row" style="gap:10px;padding-top:16px">${cards}<div style="width:18px"></div><div class="pile"><div class="lbl">starter</div>${starter}</div></div></div>
        <div class="countlist">${lines || (done ? '' : '<div class="on">Counting…</div>')}${total}</div>`;
    }

    function center() {
      const starter = st.starter ? H(st.starter) : H(null, { back: true });
      const cribLbl = `${st.dealer === 0 ? 'Your' : A.esc(P[st.dealer].name) + "'s"} crib`;
      const left = `<div class="pile"><div class="lbl">Starter</div>${starter}</div>`;
      if (st.phase === 'discard') {
        return `${left}<div class="pile"><div class="lbl">${cribLbl}</div><div class="row cardrow tight">${A.backs(st.crib.length) || '<div class="card slot"></div>'}</div></div>`;
      }
      if (st.phase === 'peg' || (ui.lastSeq && st.peg)) {
        const seq = ui.lastSeq || st.peg.seq;
        const own = seqOwners(seq);
        const cnt = ui.lastSeq ? ui.lastSeq.reduce((a, c) => a + X.val(c), 0) : st.peg.count;
        const seqHTML = seq.map((c, k) => `<div class="pegcard">${H(c, { cls: !ui.lastSeq && k === seq.length - 1 && A.animOnce('p' + st.hand + '-' + c) ? 'fly' + (own[k] === 0 ? 0 : own[k] === 1 ? 1 : 2) : '' })}<div class="peglbl" style="color:${COLORS[own[k]]}">${own[k] === 0 ? 'You' : A.esc(P[own[k]].name)}</div></div>`).join('');
        return `${left}<div class="sidebox"><div class="lbl">Count</div><div class="count">${cnt}</div></div>
          <div class="cardrow tight" ${ui.lastSeq ? 'data-act="skip"' : ''} style="min-width:calc(var(--cw)*2);padding-bottom:18px">${seqHTML || '<div class="card slot"></div>'}</div>`;
      }
      if ((st.phase === 'show' || st.phase === 'handEnd' || st.phase === 'gameOver') && st.show) return showPanel();
      return left;
    }

    function render() {
      news();
      let pr = '', acts = '';
      const k = X.tossCount(st);
      const cribOwner = st.dealer === 0 ? 'your crib' : `${A.esc(P[st.dealer].name)}'s crib`;
      if (st.phase === 'discard') {
        if (!st.discarded[0]) {
          pr = `Choose ${k} card${k > 1 ? 's' : ''} for ${cribOwner}.`;
          acts = `<button class="btn" data-act="toss" ${ui.sel.length === k ? '' : 'disabled'}>Send to crib</button>`;
        } else pr = 'Waiting…';
      } else if (st.phase === 'peg') {
        if (ui.lastSeq) pr = `Count resets. <span style="font-weight:400;color:var(--muted)">(tap the cards to continue)</span>`;
        else if (st.turn === 0) pr = `Your play — keep the count at 31 or under.`;
        else pr = `${A.esc(P[st.turn].name)} to play…`;
      } else if (st.phase === 'show' && ui.lastSeq) {
        pr = 'Last card played — time to count.';
      } else if (st.phase === 'show') {
        if (ui.cnt && ui.cnt.done) { pr = 'Counted.'; acts = `<button class="btn" data-act="showNext">Next hand to count ›</button>`; }
        else { pr = 'Counting… <span style="font-weight:400;color:var(--muted)">(tap the cards to skip)</span>'; }
      } else if (st.phase === 'handEnd') {
        pr = 'All hands counted.'; acts = `<button class="btn" data-act="nextHand">Deal next hand ›</button>`;
      } else if (st.phase === 'gameOver') {
        pr = `${A.esc(P[st.winner].name)} wins!`; acts = `<button class="btn" data-act="showEnd">Result</button>`;
      }
      const myTurn = (st.phase === 'discard' && !st.discarded[0]) || (st.phase === 'peg' && st.turn === 0 && !ui.lastSeq);
      let cards = [];
      if (st.phase === 'discard') cards = st.hands[0];
      else if (st.phase === 'peg') cards = st.peg.hands[0];
      const legal = st.phase === 'peg' && st.turn === 0 && !ui.lastSeq ? X.legalPeg(st, 0) : null;
      const handHTML = X.sortHand(cards).map(c => {
        let cls = '';
        if (st.phase === 'discard' && ui.sel.includes(c)) cls = 'sel';
        if (legal) cls = legal.includes(c) ? 'legal' : 'dim';
        return H(c, { act: 'card', cls });
      }).join('');
      const myPlayed = st.phase === 'peg' && st.peg.played[0].length ? `<span class="tag">You played: ${st.peg.played[0].map(A.cname).join(' ')}</span>` : '';
      const opps = []; for (let q = 1; q < n; q++) opps.push(oppPanel(q));
      return `<div class="bar"><button class="btn ghost small" data-act="home">‹ Menu</button><span class="title">Cribbage · Hand ${st.hand}</span><span class="spacer"></span>
          <div class="scores">${P.map((p, q) => `<span class="score" style="border-left:4px solid ${COLORS[q]}">${A.esc(p.name)}<b>${p.score}</b></span>`).join('')}</div>
          <button class="btn ghost small" data-act="history">History</button></div>
        ${board()}
        <div class="table crib">
          <div class="opps">${opps.join('')}</div>
          <div class="center">${center()}</div>
          <div class="info">
            <div class="prompt" style="${myTurn ? 'color:var(--gold)' : ''}">${pr}</div>
            <div class="actions">${acts}</div>
            <div class="tagrow">${st.dealer === 0 ? '<span class="tag">Your crib</span>' : ''}${myPlayed}</div>
            <div class="log">${st.log.slice(-2).map(A.prettyLog).join('<br>')}</div>
          </div>
          <div class="hand">${handHTML}</div>
        </div>`;
    }

    function act(a, d) {
      if (a === 'history') return historyModal();
      if (a === 'showEnd') return endModal();
      if (a === 'newGame') { A.closeModal(); return A.go(A.Setup('cribbage')); }
      if (a === 'skip') { if (R.holding()) R.release(); return; }
      if (a === 'skipCount' && st.phase === 'show' && ui.cnt && !ui.cnt.done) return finishCount();
      if (a === 'showNext' && st.phase === 'show' && ui.cnt && ui.cnt.done) { return startCount(); }
      if (a === 'nextHand' && st.phase === 'handEnd') { ui.sel = []; ui.seenEv = 0; ui.cnt = null; X.nextHand(st); return R.done(); }
      if (st.phase === 'discard' && !st.discarded[0]) {
        const k = X.tossCount(st);
        if (a === 'card') {
          const i = ui.sel.indexOf(d.c);
          if (i >= 0) ui.sel.splice(i, 1); else { ui.sel.push(d.c); while (ui.sel.length > k) ui.sel.shift(); }
          return A.render();
        }
        if (a === 'toss' && ui.sel.length === k) { X.discardToCrib(st, 0, ui.sel); ui.sel = []; return R.done(); }
      }
      if (st.phase === 'peg' && st.turn === 0 && a === 'card' && !ui.lastSeq) {
        if (!X.legalPeg(st, 0).includes(d.c)) { A.toast('That would take the count over 31.'); return; }
        pegAndHold(0, d.c); return R.done();
      }
    }

    function celebrate() {
      if (st.winner === 0) { A.fx.confetti(); A.sfx('win'); for (let q = 1; q < n; q++) A.fx.react(q, '👏', 'gamelose', 0.9); }
      else A.fx.react(st.winner, '🥳', 'gamewin', 1);
    }
    function endModal() {
      const f = st.final;
      if (!st.statsDone) { st.statsDone = true; S.save(); A.recordResult('cribbage', P.slice(1).map(p => p.name + (n === 3 ? ' (3p)' : '')), st.winner === 0); }
      A.modal(`<h3>${st.winner === 0 ? 'You win! 🎉' : A.esc(P[st.winner].name) + ' wins'}</h3>
        <table><tr><th>Player</th><th>Score</th></tr>${P.map(p => `<tr><td>${A.esc(p.name)}</td><td>${p.score}</td></tr>`).join('')}</table>
        ${f && f.skunk ? `<div class="notes">That's a ${f.skunk}!</div>` : ''}
        <div class="btns"><button class="btn alt" data-act="home">Menu</button><button class="btn" data-act="newGame">New game</button></div>`);
    }
    function historyModal() {
      const rows = st.history.map(h => `<tr><td>${h.hand}</td><td>${A.esc(P[h.dealer].name)}</td><td>${h.counts.map(c => (c.what === 'crib' ? 'crib ' : A.esc(P[c.who].name) + ' ') + c.pts).join(', ')}</td>${h.scores.map(s => `<td>${s}</td>`).join('')}</tr>`).join('');
      A.modal(`<h3>Hands</h3><table><tr><th>#</th><th>Crib</th><th>Counts</th>${P.map(p => `<th>${A.esc(p.name)}</th>`).join('')}</tr>${rows || '<tr><td colspan="6">No hands yet</td></tr>'}</table>
        <div class="notes">Pegging: 15 and 31 for 2, pairs 2/6/12, runs, go 1, last card 1. His heels 2 for the dealer. Hands count 15s, pairs, runs, flush, nobs. First to 121; under 91 is a skunk.</div>
        <div class="btns"><button class="btn" data-act="closeModal">Close</button></div>`);
    }
    S.start = () => R.next();
    return S;
  }

  A.games.cribbage = {
    personas: X.PERSONAS,
    rulesNote: '2 players: 6 cards, 2 to the crib. 3 players: 5 cards, 1 to the crib plus 1 from the deck; the player left of the dealer leads and counts first. Standard scoring to 121.',
    start(ids, n) { const st = X.newGame(A.playerName(), ids, n); const S = screen(st); A.go(S); S.save(); S.start(); },
    resume(st) { const S = screen(st); A.go(S); S.start(); },
  };
})();
