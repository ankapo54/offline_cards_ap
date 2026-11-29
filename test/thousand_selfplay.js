const T = require('../js/thousand.js');
const games = +process.argv[2] || 5;
let wins=[0,0,0], rounds=0, t0=Date.now(), made=0, decl=0, conceded=0, maxMove=0;
for (let g=0; g<games; g++) {
  const st = T.newGame('Bot0');
  st.players[0].human=false; st.players[0].persona='misha';
  let guard=0;
  while (st.phase!=='gameOver' && guard++<100000) {
    const p = st.turn;
    if (st.phase==='redeal') T.answerRedeal(st, st.turn, T.aiRedeal(st, st.turn));
    else if (st.phase==='bid') st.bid && T.applyBid(st, st.bid.turn, T.aiBid(st, st.bid.turn));
    else if (st.phase==='talon') { const a=T.aiTalon(st,p); if(a.action==='redeal') T.talonRedeal(st); else if(a.action==='concede') T.concede(st); else T.finishTalon(st,a.contract,a.giveNext,a.givePrev); }
    else if (st.phase==='play') { const t=Date.now(); T.playCard(st,p,T.aiPlay(st,p)); maxMove=Math.max(maxMove,Date.now()-t); }
    else if (st.phase==='roundEnd') { rounds++; const h=st.lastResult; decl++; if(h.made) made++; if(h.conceded) conceded++; T.nextRound(st); }
    if (st.round>300) break;
  }
  if (st.winner!==null) wins[st.winner]++;
  // sanity: card conservation each round checked implicitly
}
console.log({games, wins, rounds, avgRoundsPerGame: rounds/games, madePct: (made/decl*100).toFixed(1), conceded, ms: Date.now()-t0, maxMoveMs:maxMove});
