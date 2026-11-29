const G = require('../js/gin.js');
const n=+process.argv[2]||20; const pa=process.argv[3]||'sam', pb=process.argv[4]||'sam';
let wins=[0,0], hands=0, kinds={}, maxMs=0, t0=Date.now();
for (let g=0; g<n; g++) {
  const st=G.newGame('A',pb); st.players[0].human=false; st.players[0].persona=pa;
  let guard=0;
  while(st.phase!=='gameOver' && guard++<20000){
    const p=st.turn, t=Date.now();
    if(st.phase==='offer'){ if(G.aiDraw(st,p)==='discard') G.offerTake(st,p); else G.offerPass(st,p); }
    else if(st.phase==='draw'){ if(G.aiDraw(st,p)==='discard') G.drawDiscard(st,p); else G.drawStock(st,p); }
    else if(st.phase==='discard'){ const d=G.aiDiscard(st,p); if(d.bigGin) G.bigGin(st,p); else G.discard(st,p,d.card,d.knock); }
    else if(st.phase==='handEnd'){ hands++; const r=st.result; const k=r.dead?'dead':r.kind; kinds[k]=(kinds[k]||0)+1; G.nextHand(st); }
    maxMs=Math.max(maxMs,Date.now()-t);
    // conservation check
    const tot=st.hands[0].length+st.hands[1].length+st.stock.length+st.discard.length; if(tot!==52) throw new Error('cards '+tot);
  }
  if(st.phase==='gameOver'){ hands++; kinds[st.result.kind]=(kinds[st.result.kind]||0)+1; wins[st.winner]++; }
}
console.log({pa,pb,wins,hands,kinds,maxMs,ms:Date.now()-t0});
