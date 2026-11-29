// App shell: screens, storage, shared rendering helpers.
(function () {
  'use strict';
  const PREFIX = 'cg1.';
  const Store = {
    get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(PREFIX + k); } catch (e) { } },
  };

  const SYM = { S: '♠\uFE0E', H: '♥\uFE0E', D: '♦\uFE0E', C: '♣\uFE0E' };
  function esc(s) { return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }

  function cardHTML(c, o) {
    o = o || {};
    const attrs = (o.act ? ` data-act="${o.act}" data-c="${c}"` : '') + (o.style ? ` style="${o.style}"` : '');
    if (o.back || !c) return `<div class="card back ${o.cls || ''}"${attrs}></div>`;
    const r = c.slice(0, -1), s = c.slice(-1);
    const sym = SYM[s];
    let body;
    if (r === 'J' || r === 'Q' || r === 'K') {
      body = `<div class="fr"><i class="tl">${sym}</i><span class="who">${COURT[r]}</span><i class="br">${sym}</i></div>`;
    } else if (r === 'A') {
      body = `<span class="pip ace" style="left:50%;top:50%">${sym}</span>`;
    } else {
      body = PIPS[r].map(([x, y, f]) => `<span class="pip${f ? ' f' : ''}" style="left:${x}%;top:${y}%">${sym}</span>`).join('');
    }
    const idx = `<b>${r}</b><i>${sym}</i>`;
    return `<div class="card s${s} r${r} ${o.cls || ''}"${attrs}><span class="cr">${idx}</span>${body}<span class="cb">${idx}</span></div>`;
  }
  // classic pip layouts: [x%, y%, flipped]
  const L = 35.5, M = 50, R = 64.5, T = 23, B = 77, Y = y => T + (B - T) * y;
  const PIPS = {
    2: [[M, T], [M, B, 1]],
    3: [[M, T], [M, 50], [M, B, 1]],
    4: [[L, T], [R, T], [L, B, 1], [R, B, 1]],
    5: [[L, T], [R, T], [M, 50], [L, B, 1], [R, B, 1]],
    6: [[L, T], [R, T], [L, 50], [R, 50], [L, B, 1], [R, B, 1]],
    7: [[L, T], [R, T], [M, Y(.25)], [L, 50], [R, 50], [L, B, 1], [R, B, 1]],
    8: [[L, T], [R, T], [M, Y(.25)], [L, 50], [R, 50], [M, Y(.75), 1], [L, B, 1], [R, B, 1]],
    9: [[L, T], [R, T], [L, Y(1 / 3)], [R, Y(1 / 3)], [M, 50], [L, Y(2 / 3), 1], [R, Y(2 / 3), 1], [L, B, 1], [R, B, 1]],
    10: [[L, T], [R, T], [M, Y(1 / 6)], [L, Y(1 / 3)], [R, Y(1 / 3)], [L, Y(2 / 3), 1], [R, Y(2 / 3), 1], [M, Y(5 / 6), 1], [L, B, 1], [R, B, 1]],
  };
  const COURT = { K: '🤴', Q: '👸', J: '💂' };

  function backs(n, cls) { let h = ''; for (let i = 0; i < n; i++) h += `<div class="card back ${cls || ''}"></div>`; return h; }
  function cname(c) { return c ? `<b class="sym-${c.slice(-1)}">${c.slice(0, -1)}${SYM[c.slice(-1)]}</b>` : ''; }
  const YOU_VERBS = { wins: 'win', gives: 'give', takes: 'take', passes: 'pass', bids: 'bid', declares: 'declare', raises: 'raise', concedes: 'concede', has: 'have', falls: 'fall', says: 'say', is: 'are', gets: 'get', climbs: 'climb', reaches: 'reach', goes: 'go', knocks: 'knock', opens: 'open', deals: 'deal', scores: 'score', draws: 'draw', discards: 'discard', plays: 'play', uses: 'use', asks: 'ask', shuffles: 'shuffle' };
  function youGrammar(s) { return String(s).replace(/(\bYou\b[^.]*?\band) (takes|plays|gives|raises|deals)\b/g, (m, a, v) => a + ' ' + v.slice(0, -1).replace(/e$/, 'e')).replace(/\bYou (wins|gives|takes|passes|bids|declares|raises|concedes|has|falls|says|is|gets|climbs|reaches|goes|knocks|opens|deals|scores|draws|discards|plays|uses|asks|shuffles)\b/g, (m, v) => 'You ' + YOU_VERBS[v]).replace(/\bYou failed\b/g, 'You failed'); }
  function prettyLog(s) {
    return esc(youGrammar(s)).replace(/\b(10|[2-9AJQK])([SHDC])\b/g, (m, r, su) => `<b class="sym-${su}">${r}${SYM[su]}</b>`)
      .replace(/([♠♥♦♣])(?![^<]*<\/b>)/g, ch => `<b class="sym-${{ '♠': 'S', '♥': 'H', '♦': 'D', '♣': 'C' }[ch]}">${ch}</b>`);
  }

  let toastTimer = null;
  function toast(msg, ms) {
    let el = document.querySelector('.toast');
    if (el) el.remove();
    el = document.createElement('div'); el.className = 'toast'; el.innerHTML = msg;
    document.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), ms || 1600);
  }

  function modal(html) {
    closeModal();
    const w = document.createElement('div'); w.className = 'modal-wrap'; w.id = 'modal';
    w.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(w);
  }
  function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); }

  // ----- stats -----
  function recordResult(game, opponents, won, extra) {
    const stats = Store.get('stats', {});
    const g = stats[game] = stats[game] || { played: 0, won: 0, vs: {} };
    g.played++; if (won) g.won++;
    for (const o of opponents) { const v = g.vs[o] = g.vs[o] || { played: 0, won: 0 }; v.played++; if (won) v.won++; }
    if (extra) Object.assign(g, extra(g));
    Store.set('stats', stats);
  }

  // ----- app router -----
  const App = {
    Store, cardHTML, backs, cname, esc, toast, modal, closeModal, prettyLog, recordResult, SYM,
    screen: null,
    games: {},
    go(screen) {
      if (this.screen && this.screen.leave) this.screen.leave();
      closeModal();
      this.screen = screen; this.render();
    },
    render() {
      const root = document.getElementById('app');
      root.innerHTML = this.screen.render();
      fitHands(root);
      if (this.screen.after) this.screen.after(root);
    },
    playerName() { return Store.get('name', 'You') || 'You'; },
    home() { this.go(Home); },
  };
  window.App = App;

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'home') { App.home(); return; }
    if (act === 'closeModal') { closeModal(); return; }
    if (App.screen && App.screen.act) App.screen.act(act, el.dataset, el, e);
  });

  // ----- home -----
  const GAMES = [
    { id: 'thousand', title: '1000', desc: 'Russian Тысяча for three: bidding, prikup, marriages, the barrel, bolts and samosval.', fan: ['AH', 'KH', 'QH', '10S'] },
    { id: 'rummy', title: 'Rummy 500', desc: 'Take from deep in the discard pile, meld and lay off on anyone. First to 500, against one or two opponents.', fan: ['7D', '8D', '9D', 'KC'] },
    { id: 'cribbage', title: 'Cribbage', desc: 'Pegging and counting to 121, against one or two opponents.', fan: ['5H', '5S', 'JD', '10C'] },
  ];

  const Home = {
    render() {
      const stats = Store.get('stats', {});
      const tiles = GAMES.map(g => {
        const save = Store.get('save.' + g.id, null);
        const s = stats[g.id];
        const fan = g.fan.map((c, i) => cardHTML(c, { style: `left:${i * 30}px;transform:rotate(${(i - 1.5) * 7}deg)` })).join('');
        return `<div class="tile">
          <h2>${g.title}</h2>
          <div class="fan">${fan}</div>
          <div class="desc">${g.desc}</div>
          <div class="stat">${s ? `Games: ${s.played} · You won ${s.won} (${Math.round(100 * s.won / Math.max(1, s.played))}%)` : 'No games yet'}</div>
          <div class="row">
            ${save && save.winner == null ? `<button class="btn" data-act="cont" data-g="${g.id}">Continue</button>` : ''}
            <button class="btn ${save && save.winner == null ? 'alt' : ''}" data-act="new" data-g="${g.id}">New game</button>
            ${s ? `<button class="btn ghost small" data-act="stats" data-g="${g.id}">Stats</button>` : ''}
          </div>
        </div>`;
      }).join('');
      return `<div class="home">
        <h1>Card Table</h1>
        <div class="sub">Works offline. Every shuffle is truly random, and opponents only see their own cards.</div>
        <div class="tiles">${tiles}</div>
        <div class="settings">
          <label>Your name <input id="nm" value="${esc(App.playerName())}" maxlength="14"></label>
          <label>Game pace <select id="spd">
            ${[['relaxed', 'Relaxed'], ['normal', 'Normal'], ['fast', 'Fast']].map(([v, l]) => `<option value="${v}" ${Store.get('speed3', 'normal') === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
          <label>Card colours <select id="deck">
            <option value="classic" ${Store.get('deck2', 'classic') === 'classic' ? 'selected' : ''}>Classic red / black</option>
            <option value="four" ${Store.get('deck2', 'classic') === 'four' ? 'selected' : ''}>Four colours</option>
          </select></label>
          <label>Sound <select id="snd">
            <option value="on" ${Store.get('sound', 'on') === 'on' ? 'selected' : ''}>On</option>
            <option value="off" ${Store.get('sound', 'on') === 'off' ? 'selected' : ''}>Off</option>
          </select></label>
        </div>
        <div class="fine">Bots never peek: they reason only from cards that have been played, discarded or shown, the same as you do. Each opponent has their own style, and close decisions vary a little, so no two games play out the same.</div>
      </div>`;
    },
    after(root) {
      const nm = root.querySelector('#nm');
      nm.addEventListener('change', () => Store.set('name', nm.value.trim() || 'You'));
      const sp = root.querySelector('#spd');
      sp.addEventListener('change', () => Store.set('speed3', sp.value));
      const dk = root.querySelector('#deck');
      dk.addEventListener('change', () => { Store.set('deck2', dk.value); applyDeck(); App.render(); });
      const sn = root.querySelector('#snd');
      sn.addEventListener('change', () => { Store.set('sound', sn.value); if (sn.value === 'on') App.sfx('score'); });
    },
    act(a, d) {
      if (a === 'new') App.go(Setup(d.g));
      if (a === 'cont') App.games[d.g].resume(Store.get('save.' + d.g));
      if (a === 'stats') showStats(d.g);
    },
  };

  function showStats(g) {
    const s = Store.get('stats', {})[g];
    if (!s) return;
    const rows = Object.entries(s.vs).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.played}</td><td>${v.won}</td><td>${Math.round(100 * v.won / Math.max(1, v.played))}%</td></tr>`).join('');
    modal(`<h3>${GAMES.find(x => x.id === g).title}: your record</h3>
      <table><tr><th>Opponent</th><th>Games</th><th>You won</th><th>%</th></tr>${rows}</table>
      <div class="notes">Total: ${s.played} games, ${s.won} won.</div>
      <div class="btns"><button class="btn danger small" data-act="resetStats" data-g="${g}">Reset</button><button class="btn" data-act="closeModal">Close</button></div>`);
    const btn = document.querySelector('[data-act="resetStats"]');
    btn.addEventListener('click', ev => { ev.stopPropagation(); const all = Store.get('stats', {}); delete all[g]; Store.set('stats', all); closeModal(); App.render(); });
  }

  // ----- setup -----
  function Setup(gid) {
    const mod = App.games[gid];
    const multi = gid === 'cribbage' || gid === 'rummy';
    const cfg = { opp: [], n: gid === 'thousand' ? 3 : multi ? Store.get(gid + 'N', 2) : 2 };
    const need = () => (gid === 'thousand' ? 2 : gid === 'gin' ? 1 : cfg.n - 1);
    return {
      render() {
        const P = mod.personas;
        const opts = P.map(p => `<button class="opt ${cfg.opp.includes(p.id) ? 'on' : ''}" data-act="pick" data-id="${p.id}"><b>${p.name}</b><span>${p.style}</span></button>`).join('');
        const seg = multi ? `<div class="seg"><button class="${cfg.n === 2 ? 'on' : ''}" data-act="n" data-n="2">2 players</button><button class="${cfg.n === 3 ? 'on' : ''}" data-act="n" data-n="3">3 players</button></div>` : '';
        const k = need();
        return `<div class="bar"><button class="btn ghost small" data-act="home">‹ Back</button><span class="title">${GAMES.find(x => x.id === gid).title}</span></div>
          <div class="setup">
            <h2>Choose ${k === 1 ? 'your opponent' : k + ' opponents'}</h2>
            ${seg}
            <div class="fine">Leave the choice empty for a random table.</div>
            <div class="opts">${opts}</div>
            <div class="row">
              <button class="btn" data-act="start">${cfg.opp.length ? 'Start' : 'Start with random opponents'}</button>
            </div>
            <div class="fine">${mod.rulesNote}</div>
          </div>`;
      },
      act(a, d) {
        const k = need();
        if (a === 'pick') {
          const i = cfg.opp.indexOf(d.id);
          if (i >= 0) cfg.opp.splice(i, 1);
          else { cfg.opp.push(d.id); while (cfg.opp.length > k) cfg.opp.shift(); }
          App.render();
        }
        if (a === 'n') { cfg.n = +d.n; Store.set(gid + 'N', cfg.n); while (cfg.opp.length > cfg.n - 1) cfg.opp.shift(); App.render(); }
        if (a === 'start') {
          let ids = cfg.opp.slice();
          if (ids.length < k) {
            const rest = mod.personas.map(p => p.id).filter(x => !ids.includes(x));
            for (let i = rest.length - 1; i > 0; i--) { const j = Cards.randInt(i + 1);[rest[i], rest[j]] = [rest[j], rest[i]]; }
            ids = ids.concat(rest.slice(0, k - ids.length));
          }
          mod.start(ids, cfg.n);
        }
      },
    };
  }

  // ----- shared game-screen helpers -----
  App.speed = () => ({ relaxed: 1.45, normal: 1, fast: 0.6 }[Store.get('speed3', 'normal')] || 1);
  // human-like jitter around a base delay
  App.jitter = ms => ms * (0.75 + Math.random() * 0.5);
  App.Setup = Setup;

  // Runner: drives bot turns with delays, holds (e.g. showing a finished trick) and idle hooks.
  // hooks: botTurn() -> bool, doBot(), delay() -> ms, idle()
  App.makeRunner = function (S, hooks) {
    let timer = null;
    const r = {
      holdMs: 0,
      next() {
        clearTimeout(timer); timer = null;
        if (App.screen !== S) return;
        if (r.holdMs) {
          const ms = r.holdMs;
          timer = setTimeout(r.release, ms * App.speed());
          return;
        }
        if (hooks.botTurn()) {
          timer = setTimeout(() => {
            timer = null;
            if (App.screen !== S) return;
            try { hooks.doBot(); } catch (e) { console.error(e); App.toast('Oops: ' + e.message); return; }
            r.done();
          }, App.jitter(hooks.delay ? hooks.delay() : 700) * App.speed());
          return;
        }
        if (hooks.idle) hooks.idle();
      },
      done() { S.save(); App.render(); r.next(); },
      hold(ms) { r.holdMs = ms; },
      holding() { return r.holdMs > 0; },
      release() { clearTimeout(timer); timer = null; r.holdMs = 0; if (hooks.release) hooks.release(); if (App.screen !== S) return; App.render(); r.next(); },
      stop() { clearTimeout(timer); timer = null; },
    };
    return r;
  };

  function applyDeck() { document.body.classList.toggle('classic', Store.get('deck2', 'classic') === 'classic'); }

  // Fit the player's hand to the screen width. Cards overlap only as much as needed;
  // groups (gin melds) keep their own spacing; if even tight overlap won't fit, cards shrink.
  function fitHands(root) {
    for (const h of root.querySelectorAll('.hand')) {
      h.style.removeProperty('--cw');
      const all = [...h.querySelectorAll('.card')];
      if (!all.length) continue;
      const grpEls = [...h.querySelectorAll('.grp')];
      const groups = grpEls.length ? grpEls : [h];
      const n = all.length, g = groups.length;
      let w = all[0].getBoundingClientRect().width;
      const extra = grpEls.length ? g * 22 : 0;
      const avail = h.clientWidth - 24 - extra;
      const minS = 0.34;
      if (g * w + (n - g) * w * minS > avail) { w = Math.floor(avail / (g + (n - g) * minS)); h.style.setProperty('--cw', w + 'px'); }
      const strip = n > g ? Math.max(w * minS, Math.min(w * 0.8, (avail - g * w) / (n - g))) : w;
      for (const grp of groups) [...grp.querySelectorAll('.card')].forEach((c, i) => { c.style.marginLeft = i === 0 ? '0' : (strip - w) + 'px'; });
    }
  }
  // play an entrance animation only the first time a given card appears
  const animated = new Set();
  App.animOnce = key => { if (animated.has(key)) return false; if (animated.size > 400) animated.clear(); animated.add(key); return true; };
  App.fitHands = fitHands;

  window.addEventListener('resize', () => fitHands(document));
  window.addEventListener('load', () => {
    applyDeck();
    App.home();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  });
})();
