// UI for 1000 (Тысяча)
(function () {
  'use strict';
  const T = window.Thousand, A = window.App;
  const H = A.cardHTML, SYM = A.SYM;

  function screen(st) {
    const ui = { bidVal: null, gift: [null, null], contract: null, confirmConcede: false, showLast: false, seen: st.log.length, modalShown: false };
    const P = st.players;
    const S = {
      save() { A.Store.set('save.thousand', st); },
      leave() { R.stop(); },
      render,
      act,
      after() { const r = document.querySelector('.sheet .rows'); if (r) r.scrollTop = r.scrollHeight; },
    };
    const R = A.makeRunner(S, {
      botTurn: () => (st.phase === 'redeal' && st.turn !== 0) || (st.phase === 'bid' && st.bid.turn !== 0) || (st.phase === 'talon' && st.declarer !== 0) || (st.phase === 'play' && st.turn !== 0),
      delay: () => st.phase === 'redeal' ? 700 : st.phase === 'talon' ? 1700 : st.phase === 'bid' ? 950 : (T.legalPlays(st, st.turn).length === 1 ? 550 : 1000),
      doBot,
      release: () => { ui.showLast = false; },
      idle,
    });

    function doBot() {
      if (st.phase === 'redeal') { T.answerRedeal(st, st.turn, T.aiRedeal(st, st.turn)); }
      else if (st.phase === 'bid') { const p = st.bid.turn; T.applyBid(st, p, T.aiBid(st, p)); }
      else if (st.phase === 'talon') {
        const a = T.aiTalon(st, st.declarer);
        if (a.action === 'redeal') T.talonRedeal(st); else if (a.action === 'concede') T.concede(st); else T.finishTalon(st, a.contract, a.giveNext, a.givePrev);
      } else if (st.phase === 'play') { playAndHold(st.turn, T.aiPlay(st, st.turn)); }
    }
    function playAndHold(p, c) {
      T.playCard(st, p, c);
      A.sfx('card');
      if (!st.trick.length) {
        ui.showLast = true; R.hold(st.phase === 'play' ? 1500 : 1800);
        const w = st.lastTrick.winner, tp = st.lastTrick.cards.reduce((a, t) => a + T.pts(t.c), 0);
        if (w !== 0 && tp >= 21) A.fx.react(w, '😄', 'win', 0.3);
        else if (w === 0 && tp >= 21) A.fx.react(1 + Math.floor(Math.random() * 2), '😬', null);
      }
    }

    function idle() {
      if ((st.phase === 'roundEnd' || st.phase === 'gameOver') && !ui.modalShown) { ui.modalShown = true; roundModal(); }
    }

    function flashNews() {
      const fresh = st.log.slice(ui.seen); ui.seen = st.log.length;
      react(fresh);
      const big = fresh.filter(l => /declares|barrel|Samosval|raises|reshuffle/i.test(l));
      if (big.length) A.toast(A.prettyLog(big[big.length - 1]), 2200);
    }

    function react(lines) {
      const fx = A.fx, idx = n => P.findIndex(p => p.name === n);
      for (const l of lines) {
        let m;
        if ((m = l.match(/^(.+) bids (\d+)\.$/)) && +m[2] >= 125) fx.react(idx(m[1]), '😏', 'bold', 0.55);
        else if ((m = l.match(/^(.+) passes\.$/))) fx.react(idx(m[1]), '😌', 'cautious', 0.2);
        else if ((m = l.match(/^(.+) wins the auction at/))) { fx.react(idx(m[1]), '😎', 'win', 0.45); }
        else if ((m = l.match(/^(.+) declares the/))) { fx.react(idx(m[1]), '😏', null); A.sfx('score'); }
        else if ((m = l.match(/^(.+) concedes/))) fx.react(idx(m[1]), '🤷', 'concede', 0.8);
        else if ((m = l.match(/^(.+) scored \d+ — contract \d+ (made|FAILED)/))) {
          const p = idx(m[1]), made = m[2] === 'made';
          if (made) { fx.react(p, '😎', 'made', 0.8); A.sfx(p === 0 ? 'big' : 'card'); }
          else { fx.react(p, '😩', 'down', 0.9); for (const q of [1, 2]) if (q !== p && Math.random() < 0.5) fx.react(q, '😏', 'laugh', 0.5); A.sfx(p === 0 ? 'bad' : 'score'); }
        }
        else if ((m = l.match(/^(.+) climbs onto the barrel/))) fx.react(idx(m[1]), '😅', null);
        else if ((m = l.match(/^Samosval! (.+) hit/))) { const p = idx(m[1]); fx.react(p, '😱', null); for (const q of [1, 2]) if (q !== p) fx.react(q, '😂', 'laugh', 0.6); }
        else if ((m = l.match(/^(.+) gets a bolt/))) fx.react(idx(m[1]), '😑', null);
        else if ((m = l.match(/^(.+) is knocked off the barrel/))) fx.react(idx(m[1]), '😤', 'lose', 0.8);
        else if ((m = l.match(/^(.+) reaches 1000 and wins/))) {
          const p = idx(m[1]);
          if (p === 0) { A.fx.confetti(); A.sfx('win'); for (const q of [1, 2]) fx.react(q, '👏', 'gamelose', 0.8); }
          else { fx.react(p, '🥳', 'gamewin', 1); A.sfx('bad'); }
        }
        else if ((m = l.match(/^(.+) asks for a reshuffle/))) fx.react(idx(m[1]), '🙄', null);
        else if (/^Round \d+\.|deals again/.test(l)) A.sfx('deal');
      }
    }

    // ---------- render ----------
    function scoreBar() {
      const best = Math.max(...P.map(p => p.score));
      return P.map(p => `<span class="score ${p.score === best && best > 0 ? 'lead' : ''}">${A.esc(p.name)}<b>${p.score}</b>${p.barrel ? `<span class="badge">barrel ${p.barrelTries}/3</span>` : ''}${p.bolts ? `<span class="badge bolt">bolt×${p.bolts}</span>` : ''}</span>`).join('');
    }
    function oppPanel(q) {
      const pl = P[q], pe = T.PERSONAS.find(x => x.id === pl.persona);
      let say = '';
      if (st.phase === 'bid') {
        const last = st.bid.history.filter(h => h.p === q).pop();
        if (last) say = last.v === 'pass' ? 'Pass' : String(last.v);
      }
      const isTurn = (st.phase === 'bid' && st.bid.turn === q) || ((st.phase === 'play' || st.phase === 'talon') && st.turn === q && !ui.showLast);
      const extra = st.phase === 'play' || st.phase === 'roundEnd' ? `Tricks: ${st.tricks[q]}${st.marriages[q].length ? ' · ' + st.marriages[q].map(s => SYM[s]).join('') + ' marriage' : ''}` : '';
      const role = st.declarer === q ? `<span class="badge" style="background:#3a6ea5">Declarer ${st.contract}</span>` : '';
      return `<div class="opp ${isTurn ? 'turn' : ''}">
        ${A.fx.avatar(pl.persona, q, { thinking: isTurn && st.phase !== 'roundEnd' })}
        <div class="meta">
          <div class="nm">${A.esc(pl.name)} ${role}</div>
          <div class="st">${pe ? pe.style : ''}</div>
          <div class="backs">${A.backs(st.hands[q].length)}</div>
          <div class="st">${extra}</div>
        </div>
        ${say ? `<div class="say pop">${say}</div>` : ''}
      </div>`;
    }
    function trumpBox() {
      if (!st.trump) return `<div class="sidebox"><div class="lbl">Trump</div><div class="trumpbox">—</div></div>`;
      return `<div class="sidebox"><div class="lbl">Trump</div><div class="trumpbox ${st.trump === 'H' || st.trump === 'D' ? 'red' : ''}">${SYM[st.trump]}</div></div>`;
    }
    function center() {
      if (st.phase === 'bid' || st.phase === 'redeal') {
        const holder = st.bid.holder;
        return `<div class="pile"><div class="lbl">Prikup</div><div class="row">${A.backs(3)}</div></div>
          <div class="sidebox"><div class="lbl">High bid</div><div class="count">${st.bid.high}</div><div class="lbl">${A.esc(P[holder].name)}</div></div>`;
      }
      if (st.phase === 'talon') {
        if (st.declarer !== 0) return `<div class="pile"><div class="lbl">${A.esc(P[st.declarer].name)} takes the prikup</div><div class="row">${st.prikup.map(c => H(c)).join('')}</div></div>`;
        const slot = (i, q) => `<div class="pile"><div class="lbl">Card for ${A.esc(P[q].name)}</div>${ui.gift[i] ? H(ui.gift[i], { act: 'ungift', cls: 'pop' }) : '<div class="card slot"></div>'}</div>`;
        return `${slot(0, 1)}<div class="pile"><div class="lbl">Prikup was</div><div class="row cardrow tight">${st.prikup.map(c => H(c, { cls: 'mini' })).join('')}</div></div>${slot(1, 2)}`;
      }
      // play / roundEnd
      const show = ui.showLast && st.lastTrick ? st.lastTrick.cards : st.trick;
      const winner = ui.showLast && st.lastTrick ? st.lastTrick.winner : null;
      const cards = show.map((t, i) => H(t.c, { cls: `s${t.p} ${winner === t.p ? 'win' : ''} ${!ui.showLast && i === show.length - 1 && A.animOnce('t' + st.round + '-' + st.done + '-' + t.c) ? 'fly' + t.p : ''}` })).join('');
      const dName = st.declarer != null ? A.esc(P[st.declarer].name) : '';
      return `<div class="sidebox"><div class="lbl">Contract</div><div class="count" style="font-size:34px">${st.contract}</div><div class="lbl">${dName}</div></div>
        <div class="trick" ${ui.showLast ? 'data-act="skip"' : ''}>${cards}</div>
        ${trumpBox()}
        ${st.phase === 'play' && st.lastTrick && !ui.showLast ? '<button class="btn ghost small lastbtn" data-act="lastTrick">Last trick</button>' : ''}`;
    }
    function prompt() {
      if (st.phase === 'redeal') {
        if (st.turn !== 0) return ['Checking hands…', ''];
        return [`Your hand can be reshuffled (${T.redealReasons(st.hands[0]).join(', ')}). Ask for a new deal?`,
          `<button class="btn" data-act="redealYes">Reshuffle</button><button class="btn alt" data-act="redealNo">Keep my hand</button>`];
      }
      if (st.phase === 'bid') {
        if (st.bid.turn !== 0) return [`${A.esc(P[st.bid.turn].name)} is thinking…`, ''];
        const opts = T.legalBids(st, 0);
        if (ui.bidVal == null || !opts.includes(ui.bidVal)) ui.bidVal = opts[0];
        const max = T.maxBidFor(st.hands[0]);
        const hint = `You can bid up to ${max}${max === 120 ? ' (you need a marriage to go higher)' : ''}.`;
        const acts = opts.length ? `<div class="stepper"><button data-act="bidm">−</button><span class="v">${ui.bidVal}</span><button data-act="bidp">+</button></div>
            <button class="btn" data-act="bid">Bid ${ui.bidVal}</button><button class="btn alt" data-act="pass">Pass</button>`
          : `<button class="btn alt" data-act="pass">Pass</button>`;
        return [`Your bid. ${hint}`, acts];
      }
      if (st.phase === 'talon') {
        if (st.declarer !== 0) return [`${A.esc(P[st.declarer].name)} is deciding what to give…`, ''];
        const opts = T.raiseOptions(st);
        if (ui.contract == null || !opts.includes(ui.contract)) ui.contract = st.contract;
        const ready = ui.gift[0] && ui.gift[1];
        const need = !ui.gift[0] ? `Tap a card to give ${A.esc(P[1].name)}.` : !ui.gift[1] ? `Now a card for ${A.esc(P[2].name)}.` : 'Set your contract and play.';
        const rd = T.canRedealTalon(st) ? `<button class="btn alt" data-act="talonRedeal">Reshuffle (${T.prikupNines(st)} nines in prikup)</button>` : '';
        return [(rd ? 'The prikup has ' + T.prikupNines(st) + ' nines — you may ask for a reshuffle, free. Or: ' : '') + need, `${rd}<div class="stepper"><button data-act="cm">−</button><span class="v">${ui.contract}</span><button data-act="cp">+</button></div>
          <button class="btn" data-act="playfor" ${ready ? '' : 'disabled'}>Play for ${ui.contract}</button>
          <button class="btn danger" data-act="concede">${concedeLabel()}</button>`];
      }
      if (st.phase === 'play') {
        if (ui.showLast) { const w = st.lastTrick.winner; return [`${w === 0 ? 'You take' : A.esc(P[w].name) + ' takes'} the trick. <span style="font-weight:400;color:var(--muted)">(tap the cards to continue)</span>`, '']; }
        if (st.turn !== 0) return [`${A.esc(P[st.turn].name)} to play…`, ''];
        let m = 'Your turn — tap a card.';
        const decl = st.hands[0].filter(c => T.willDeclare(st, 0, c));
        if (decl.length) m += ' Leading a K or Q of your marriage declares it.';
        else if (!st.trick.length && st.done === 0) m += ' (Marriages can\'t be declared on the first trick.)';
        return [m, ''];
      }
      if (st.phase === 'roundEnd') return ['Round over.', `<button class="btn" data-act="showResult">See scores</button>`];
      if (st.phase === 'gameOver') return [`${A.esc(P[st.winner].name)} wins!`, `<button class="btn" data-act="showResult">Final scores</button>`];
      return ['', ''];
    }
    function concedeLabel() {
      const free = T.freeLeft(st, 0);
      if (ui.confirmConcede) return free > 0 ? `Tap again: concede free (${free - 1} left after)` : `Tap again: concede −${st.contract}`;
      return free > 0 ? `Concede free (${free} left)` : `Concede (−${st.contract})`;
    }
    function sheet() {
      const short = n => A.esc(n.length > 7 ? n.slice(0, 7) : n);
      const sign = v => v > 0 ? '+' + v : String(v);
      let rows = '';
      for (const h of st.history) {
        const res = h.conceded ? (h.free ? 'free concede' : 'conceded') : h.made ? '✓ made' : '✗ down';
        rows += `<tr class="lbl"><td colspan="3">R${h.round} · ${short(P[h.declarer].name)} ${h.contract} ${res}</td></tr>
          <tr>${h.scores.map((sc, q) => `<td><b>${sc}</b><small class="${h.delta[q] > 0 ? 'pos' : h.delta[q] < 0 ? 'neg' : ''}">${sign(h.delta[q])}</small></td>`).join('')}</tr>`;
      }
      if (st.phase === 'bid' || st.phase === 'talon' || st.phase === 'play') {
        const lbl = st.phase === 'bid' ? `bidding · ${st.bid.high}` : `${short(P[st.declarer].name)} ${st.declarer === 0 && P[0].name === 'You' ? 'play' : 'plays'} ${st.contract}${st.trump ? ' · trump ' + SYM[st.trump] : ''}`;
        rows += `<tr class="lbl now"><td colspan="3">R${st.round} now · ${lbl}</td></tr>
          <tr class="now">${P.map((_, q) => `<td>${st.phase === 'play' ? st.pts[q] : '—'}<small>${st.phase === 'play' ? 'taken' : ''}</small></td>`).join('')}</tr>`;
      }
      const foot = P.map(p => `${A.esc(p.name)}: free concedes ${p.freeConcedes == null ? T.FREE_CONCEDES : p.freeConcedes}${p.bolts ? ` · bolts ${p.bolts}` : ''}${p.barrel ? ` · barrel ${p.barrelTries}/3` : ''}`).join('<br>');
      return `<aside class="sheet"><h4>Score sheet</h4><div class="rows"><table><tr>${P.map(p => `<th>${short(p.name)}</th>`).join('')}</tr>${rows}</table></div><div class="foot">${foot}</div></aside>`;
    }
    function hand() {
      const h = T.sortHand(st.hands[0]);
      const legal = st.phase === 'play' && st.turn === 0 && !ui.showLast ? T.legalPlays(st, 0) : null;
      return h.map(c => {
        let cls = '';
        if (legal) cls = legal.includes(c) ? 'legal' : 'dim';
        if (st.phase === 'talon' && st.declarer === 0) { if (ui.gift.includes(c)) cls = 'dim'; if (st.prikup.includes(c)) cls += ' new'; }
        if (st.trump && c.slice(-1) === st.trump) cls += ' trumpglow';
        return H(c, { act: 'card', cls });
      }).join('');
    }
    function render() {
      flashNews();
      const [pr, acts] = prompt();
      const yourTurn = (st.phase === 'redeal' && st.turn === 0) || (st.phase === 'bid' && st.bid.turn === 0) || (st.phase === 'play' && st.turn === 0 && !ui.showLast) || (st.phase === 'talon' && st.declarer === 0);
      const yourBid = st.phase === 'bid' ? st.bid.history.filter(h => h.p === 0).pop() : null;
      const myInfo = (st.phase === 'play' || st.phase === 'roundEnd') ? `<span class="tag">Your points: <b>${st.pts[0]}</b></span><span class="tag">Tricks: <b>${st.tricks[0]}</b></span>` : (yourBid ? `<span class="tag">You: <b>${yourBid.v === 'pass' ? 'Pass' : yourBid.v}</b></span>` : '');
      const logLines = st.log.slice(-2).map(A.prettyLog).join('<br>');
      return `<div class="bar"><button class="btn ghost small" data-act="home">‹ Menu</button><span class="title">1000 · Round ${st.round}</span><span class="spacer"></span>
          <div class="scores">${scoreBar()}</div><button class="btn ghost small" data-act="history">History</button></div>
        <div class="tablewrap"><div class="table">
          <div class="opps">${oppPanel(1)}${oppPanel(2)}</div>
          <div class="center">${center()}</div>
          <div class="info">
            <div class="prompt" style="${yourTurn ? 'color:var(--gold)' : ''}">${pr}</div>
            <div class="actions">${acts}</div>
            <div class="tagrow">${myInfo}</div>
            <div class="log">${logLines}</div>
          </div>
          <div class="hand">${hand()}</div>
        </div>${sheet()}</div>`;
    }

    // ---------- actions ----------
    function act(a, d) {
      if (a === 'history') return historyModal();
      if (a === 'skip') { if (R.holding()) R.release(); return; }
      if (a === 'lastTrick' && st.lastTrick) {
        return A.modal(`<h3>Last trick</h3><div class="cardrow">${st.lastTrick.cards.map(t => `<div style="text-align:center">${H(t.c)}<div class="notes">${A.esc(P[t.p].name)}${t.p === st.lastTrick.winner ? ' ★' : ''}</div></div>`).join('')}</div>
          <div class="btns"><button class="btn" data-act="closeModal">Close</button></div>`);
      }
      if (a === 'showResult') { ui.modalShown = true; return roundModal(); }
      if (a === 'nextRound') { A.closeModal(); ui.modalShown = false; ui.gift = [null, null]; ui.contract = null; ui.bidVal = null; T.nextRound(st); return R.done(); }
      if (a === 'newGame') { A.closeModal(); return A.go(A.Setup('thousand')); }
      if (st.phase === 'redeal' && st.turn === 0 && (a === 'redealYes' || a === 'redealNo')) { T.answerRedeal(st, 0, a === 'redealYes'); return R.done(); }
      if (st.phase === 'talon' && st.declarer === 0 && a === 'talonRedeal' && T.canRedealTalon(st)) { ui.gift = [null, null]; ui.contract = null; ui.confirmConcede = false; T.talonRedeal(st); return R.done(); }
      if (st.phase === 'bid' && st.bid.turn === 0) {
        const opts = T.legalBids(st, 0);
        if (a === 'bidp') { const i = opts.indexOf(ui.bidVal); ui.bidVal = opts[Math.min(opts.length - 1, i + 1)]; return A.render(); }
        if (a === 'bidm') { const i = opts.indexOf(ui.bidVal); ui.bidVal = opts[Math.max(0, i - 1)]; return A.render(); }
        if (a === 'bid') { T.applyBid(st, 0, ui.bidVal); ui.bidVal = null; return R.done(); }
        if (a === 'pass') { T.applyBid(st, 0, 'pass'); return R.done(); }
      }
      if (st.phase === 'talon' && st.declarer === 0) {
        const opts = T.raiseOptions(st);
        if (a === 'card') {
          const c = d.c; const i = ui.gift.indexOf(c);
          if (i >= 0) ui.gift[i] = null; else { const e = ui.gift.indexOf(null); if (e >= 0) ui.gift[e] = c; }
          ui.confirmConcede = false; return A.render();
        }
        if (a === 'ungift') { const i = ui.gift.indexOf(d.c); if (i >= 0) ui.gift[i] = null; return A.render(); }
        if (a === 'cp') { const i = opts.indexOf(ui.contract); ui.contract = opts[Math.min(opts.length - 1, i + 1)]; return A.render(); }
        if (a === 'cm') { const i = opts.indexOf(ui.contract); ui.contract = opts[Math.max(0, i - 1)]; return A.render(); }
        if (a === 'playfor' && ui.gift[0] && ui.gift[1]) { T.finishTalon(st, ui.contract, ui.gift[0], ui.gift[1]); ui.gift = [null, null]; ui.contract = null; return R.done(); }
        if (a === 'concede') {
          if (!ui.confirmConcede) { ui.confirmConcede = true; return A.render(); }
          ui.confirmConcede = false; T.concede(st); return R.done();
        }
      }
      if (st.phase === 'play' && st.turn === 0 && a === 'card' && !ui.showLast) {
        if (!T.legalPlays(st, 0).includes(d.c)) { A.toast(st.trick.length ? 'Follow suit — or trump if you have none.' : 'Not playable.'); return; }
        playAndHold(0, d.c); return R.done();
      }
    }

    function roundModal() {
      const res = st.lastResult;
      if (!res) return;
      const d = res.declarer;
      const rows = P.map((p, q) => `<tr><td>${A.esc(p.name)}${q === d ? ' <span class="badge" style="background:#3a6ea5">declarer</span>' : ''}</td>
          <td>${res.conceded ? '—' : res.pts[q]}</td><td class="${res.delta[q] > 0 ? 'pos' : res.delta[q] < 0 ? 'neg' : ''}">${res.delta[q] > 0 ? '+' : ''}${res.delta[q]}</td><td><b>${res.scores[q]}</b></td></tr>`).join('');
      const head = res.conceded ? `${A.esc(P[d].name)} conceded ${res.contract}.` : `${A.esc(P[d].name)} played for ${res.contract}: ${res.made ? 'made it' : 'went down'} with ${res.pts[d]}.`;
      const over = st.phase === 'gameOver';
      if (over && !st.statsDone) {
        st.statsDone = true; S.save();
        A.recordResult('thousand', [P[1].name, P[2].name], st.winner === 0);
      }
      A.modal(`<h3>${over ? (st.winner === 0 ? 'You win! 🎉' : A.esc(P[st.winner].name) + ' wins') : 'Round ' + res.round}</h3>
        <div class="notes">${head}</div>
        <table><tr><th>Player</th><th>Points</th><th>Change</th><th>Total</th></tr>${rows}</table>
        ${res.notes.length ? `<div class="notes">${res.notes.map(A.prettyLog).join('<br>')}</div>` : ''}
        <div class="btns">${over ? `<button class="btn alt" data-act="home">Menu</button><button class="btn" data-act="newGame">New game</button>` : `<button class="btn ghost" data-act="closeModal">Look at table</button><button class="btn" data-act="nextRound">Next round</button>`}</div>`);
    }
    function historyModal() {
      const rows = st.history.map(h => `<tr><td>${h.round}</td><td>${A.esc(P[h.declarer].name)} ${h.contract}${h.conceded ? ' (conceded)' : h.made ? ' ✓' : ' ✗'}</td>${h.scores.map(s => `<td>${s}</td>`).join('')}</tr>`).join('');
      A.modal(`<h3>Score history</h3><table><tr><th>#</th><th>Contract</th>${P.map(p => `<th>${A.esc(p.name)}</th>`).join('')}</tr>${rows || '<tr><td colspan="5">No rounds yet</td></tr>'}</table>
        <div class="notes">Marriages: ♠40 ♣60 ♦80 ♥100. Barrel at 880: win by making a contract within 3 rounds, or −120. Three bolts −120. Hitting exactly 555 drops you to 0.</div>
        <div class="btns"><button class="btn" data-act="closeModal">Close</button></div>`);
    }

    S.start = () => R.next();
    return S;
  }

  A.games.thousand = {
    personas: T.PERSONAS,
    rulesNote: 'Russian rules: obligatory 100 for the player after the dealer, bids step 5, over 120 only with a marriage in hand. After the prikup the declarer may raise, gives one card to each opponent, or concedes (−bid, opponents +60). Follow suit, else trump. Marriages on your lead after the first trick. Whist points rounded to 5. Barrel at 880 (3 tries, then −120; a newcomer knocks you off −120), three bolts −120, samosval at 555, reshuffle on request: four nines, a weak hand (under 14 points or no aces/tens), or 2+ nines in the prikup.',
    start(ids) { const st = T.newGame(A.playerName(), ids); const S = screen(st); A.go(S); S.save(); S.start(); },
    resume(st) { const S = screen(st); A.go(S); S.start(); },
  };
})();
