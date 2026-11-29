const T = require('../js/thousand.js');
let byC={}, games=+process.argv[2]||10;
for (let g=0; g<games; g++) {
  const st = T.newGame('Bot0'); st.players[0].human=false; st.players[0].persona='misha';
  while (st.phase!=='gameOver' && st.round<300) {
    const p = st.turn;
    if (st.phase==='redeal') T.answerRedeal(st, st.turn, T.aiRedeal(st, st.turn));
    else if (st.phase==='bid') T.applyBid(st, st.bid.turn, T.aiBid(st, st.bid.turn));
    else if (st.phase==='talon') { const a=T.aiTalon(st,p); if(a.action==='redeal') T.talonRedeal(st); else if(a.action==='concede') T.concede(st); else T.finishTalon(st,a.contract,a.giveNext,a.givePrev); }
    else if (st.phase==='play') T.playCard(st,p,T.aiPlay(st,p));
    else if (st.phase==='roundEnd') { const h=st.lastResult; const k=h.contract; byC[k]=byC[k]||{n:0,made:0,conc:0,pts:0}; byC[k].n++; if(h.made)byC[k].made++; if(h.conceded)byC[k].conc++; else byC[k].pts+=h.pts[h.declarer]; T.nextRound(st);}
  }
}
for (const k of Object.keys(byC).sort((a,b)=>a-b)) { const v=byC[k]; console.log(k, 'n',v.n,'made%',(100*v.made/v.n).toFixed(0),'conc',v.conc,'avgPts',(v.pts/Math.max(1,v.n-v.conc)).toFixed(0)); }
