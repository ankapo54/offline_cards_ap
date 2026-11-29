const X=require('../js/cribbage.js');
const n=+process.argv[2]||50, np=+process.argv[3]||2;
let wins=[0,0,0],hands=0,maxMs=0,t0=Date.now(), tot=0, cnt=0;
for(let g=0;g<n;g++){const st=X.newGame('A',null,np);st.players[0].human=false;st.players[0].persona='walt';
 let guard=0;
 while(st.phase!=='gameOver'&&guard++<5000){const t=Date.now();
  if(st.phase==='discard'){for(let p=0;p<np;p++) X.discardToCrib(st,p,X.aiDiscard(st,p));}
  else if(st.phase==='peg'){X.pegPlay(st,st.turn,X.aiPeg(st,st.turn));}
  else if(st.phase==='show'){while(X.showNext(st));}
  else if(st.phase==='handEnd'){hands++;const h=st.history[st.history.length-1];for(const c of h.counts) if(c.what==='hand'){tot+=c.pts;cnt++;} X.nextHand(st);}
  maxMs=Math.max(maxMs,Date.now()-t);}
 if(st.phase!=='gameOver') throw new Error('stuck'); wins[st.winner]++;}
console.log({np,wins,hands,avgHandsPerGame:(hands/n).toFixed(1),avgHand:(tot/cnt).toFixed(2),maxMs,ms:Date.now()-t0});
