const R=require('../js/rummy.js');
const games=+process.argv[2]||10, np=+process.argv[3]||2;
let wins=[0,0,0], hands=0, outs=0, maxMs=0, t0=Date.now(), turns=0, bigPile=0;
for(let g=0;g<games;g++){
  const st=R.newGame('A',null,np); st.players[0].human=false; st.players[0].persona='felix';
  let guard=0;
  while(st.phase!=='gameOver' && guard++<200000){
    const p=st.turn, t=Date.now();
    if(st.phase==='draw'){ const d=R.aiDraw(st,p); turns++;
      if(d.action==='stock') R.drawStock(st,p); else if(d.action==='pile'){ if(st.discard.length-d.index>3) bigPile++; R.takePile(st,p,d.index);} else R.endByStock(st); }
    else if(st.phase==='play'){ let k=0; while(st.phase==='play' && st.turn===p && k++<60){ const s=R.aiStep(st,p);
        if(s.action==='meld') R.layMeld(st,p,s.cards); else if(s.action==='layoff') R.layOff(st,p,s.c,s.id); else { R.discard(st,p,s.c); break; } }
      if(k>=60) throw new Error('step loop'); }
    else if(st.phase==='handEnd'){ hands++; if(st.result.out!=null) outs++; R.nextHand(st); }
    maxMs=Math.max(maxMs,Date.now()-t);
    if(st.phase==='draw'||st.phase==='play'){ const tot=st.hands.reduce((a,h)=>a+h.length,0)+st.stock.length+st.discard.length+st.melds.reduce((a,m)=>a+m.cards.length,0); if(tot!==52) throw new Error('cards '+tot); }
  }
  if(st.phase!=='gameOver') throw new Error('stuck');
  hands++; wins[st.winner]++;
}
console.log({np,wins,hands,avgHands:(hands/games).toFixed(1),outPct:(100*outs/hands).toFixed(0),turnsPerHand:(turns/hands).toFixed(1),bigPile,maxMs,ms:Date.now()-t0});
