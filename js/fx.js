// Faces, reactions, sounds and confetti shared by all games.
(function () {
  'use strict';
  const A = window.App;

  // persona id -> face + colour
  const FACES = {
    boris: { e: '🧔🏻', bg: '#7a4b2a' }, vera: { e: '👩🏼‍🦰', bg: '#7b2f4a' }, misha: { e: '👨🏻‍🦱', bg: '#2f5f7b' },
    galya: { e: '👵🏻', bg: '#6b3f8a' }, lev: { e: '👴🏻', bg: '#4a5a2a' },
    rosa: { e: '👩🏽', bg: '#9a3b3b' }, theo: { e: '👨🏾‍🦲', bg: '#3b4f9a' }, ivy: { e: '👩🏻‍🦳', bg: '#2f7a6a' }, sam: { e: '🧑🏼', bg: '#8a6a2a' },
    max: { e: '🧑🏻‍🦰', bg: '#8a4a2a' }, dora: { e: '👩🏾', bg: '#2f6a8a' }, felix: { e: '👨🏼', bg: '#6a7a2a' }, tanya: { e: '👱🏽‍♀️', bg: '#8a2f5a' },
    walt: { e: '👨🏼‍🦳', bg: '#5a4a3a' }, june: { e: '👱🏻‍♀️', bg: '#a0527a' }, otto: { e: '🧔🏽‍♂️', bg: '#3a6a4a' }, nell: { e: '👩🏾‍🦱', bg: '#5a3a8a' },
  };

  // What each persona tends to say. Kept short and occasional.
  const LINES = {
    win: ['Got it!', 'Mine.', 'Lovely.', 'Yes!', 'Thank you very much.', 'Too easy.'],
    lose: ['Ouch.', 'Bah!', 'Not my day.', 'Hmm…', 'Well played.', 'Grr.'],
    bold: ['Feeling lucky.', 'Let\'s be brave.', 'Higher!', 'Why not?'],
    cautious: ['Careful now…', 'I\'ll pass.', 'Not this one.'],
    marriage: ['Marriage!', 'A royal couple!', 'King and queen!'],
    made: ['Made it!', 'As promised.', 'Told you.'],
    down: ['Ouch!', 'That hurt.', 'Next time…', 'Bad prikup!'],
    concede: ['Not this time.', 'I fold.', 'No thanks.'],
    barrel: ['On the barrel!', 'Here I come!'],
    samosval: ['Noooo!', 'Samosval?!'],
    laugh: ['Ha!', 'Hehe.', 'Oh dear!'],
    gin: ['Gin!', 'Gin, sorry!'],
    knock: ['Knock knock.', 'I\'m knocking.'],
    undercut: ['Undercut!', 'Gotcha!'],
    nice: ['Nice hand!', 'Wow.', 'Not bad!'],
    big: ['Look at that!', 'Beautiful!', 'Count it!'],
    nothing: ['Nineteen…', 'Nothing.', 'Empty.'],
    gamewin: ['Good game!', 'What a game!', 'Victory!'],
    gamelose: ['Well played!', 'Rematch?', 'You got me.'],
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // reactions: player index -> {face, text, until}
  let reactions = {};
  let rerender = null;
  function react(p, face, lineKey, chance) {
    if (p == null || p === 0) return;
    const say = lineKey && Math.random() < (chance == null ? 0.7 : chance) ? (LINES[lineKey] ? pick(LINES[lineKey]) : lineKey) : '';
    reactions[p] = { face, text: say, until: Date.now() + 2600 };
    clearTimeout(rerender);
    rerender = setTimeout(() => { reactions = {}; if (A.screen && A.screen.render) { const b = document.querySelectorAll('.ava-wrap'); if (b.length) A.render(); } }, 2700);
  }
  function clearReactions() { reactions = {}; }

  function avatar(persona, p, opts) {
    const f = FACES[persona] || { e: '🙂', bg: '#555' };
    const r = reactions[p] && reactions[p].until > Date.now() ? reactions[p] : null;
    const thinking = opts && opts.thinking;
    return `<div class="ava-wrap"><div class="ava ${r ? 'bounce' : ''}" style="background:${f.bg}">
        <span class="face">${f.e}</span>
        ${r ? `<span class="mood">${r.face}</span>` : thinking ? '<span class="mood think">🤔</span>' : ''}
      </div>${r && r.text ? `<div class="bubble pop">${A.esc(r.text)}</div>` : ''}</div>`;
  }

  // ---------- sound (synthesised, works offline) ----------
  let ctx = null;
  function ac() {
    if (A.Store.get('sound', 'on') !== 'on') return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { return null; }
    return ctx;
  }
  document.addEventListener('pointerdown', () => { if (A.Store.get('sound', 'on') === 'on') ac(); }, { once: false, passive: true });
  function noise(c, t, dur, freq, vol) {
    const len = Math.floor(c.sampleRate * dur);
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource(); src.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
  }
  function tone(c, t, freq, dur, vol, type) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function sfx(kind) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.01;
    if (kind === 'card') noise(c, t, 0.07, 2400, 0.35);
    else if (kind === 'deal') { for (let i = 0; i < 4; i++) noise(c, t + i * 0.06, 0.05, 2600, 0.22); }
    else if (kind === 'score') { tone(c, t, 880, 0.18, 0.12); tone(c, t + 0.09, 1320, 0.25, 0.1); }
    else if (kind === 'big') { [660, 880, 1100, 1320].forEach((f, i) => tone(c, t + i * 0.08, f, 0.25, 0.1)); }
    else if (kind === 'bad') { tone(c, t, 330, 0.25, 0.12, 'triangle'); tone(c, t + 0.14, 247, 0.35, 0.12, 'triangle'); }
    else if (kind === 'win') { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(c, t + i * 0.12, f, 0.3, 0.12, 'triangle')); }
  }

  // ---------- confetti ----------
  function confetti() {
    const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['#f0c35a', '#ff6b7a', '#7fd3ff', '#8fe3a8', '#fff', '#c39bff'];
    for (let i = 0; i < 90; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + 'vw';
      s.style.background = cols[i % cols.length];
      s.style.animationDelay = (Math.random() * 0.8) + 's';
      s.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
      s.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4800);
  }

  A.fx = { FACES, avatar, react, clearReactions, sfx, confetti, pick, LINES };
  A.sfx = sfx;
})();
