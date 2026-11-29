const T = require('../js/thousand.js');
const C = require('../js/cards.js');
// compare heuristic-rollout estimate (mean) at talon vs actual result when played by PIMC bots
let est=0, act=0, n=0, diffs=[];
for (let g=0; g<200; g++) {
  const st = T.newGame('B'); st.players[0].human=false; st.players[0].persona='misha';
  while (st.phase==='bid') T.applyBid(st, st.bid.turn, T.aiBid(st, st.bid.turn));
  const p=st.declarer; const a=T.aiTalon(st,p);
  if (a.action==='concede') { a.contract=st.contract; a.giveNext=null; }
  // force play with chosen/cheapest gifts
  const hand=st.hands[p];
  const give = a.giveNext? [a.giveNext,a.givePrev] : hand.slice().sort((x,y)=>T.pts(x)-T.pts(y)).slice(0,2);
  T.finishTalon(st, st.contract, give[0], give[1]);
  // estimate with perfect-info heuristic rollouts on the TRUE deal (no sampling) vs real
  while (st.phase==='play') T.playCard(st, st.turn, T.aiPlay(st, st.turn));
  const real = st.lastResult.pts[p];
  act+=real; n++;
}
console.log('avg real declarer pts', (act/n).toFixed(1));
