// Every little game of the street events can be won, and has one right answer: node tests/r21-minigames.mjs
import * as G from '../src/game/minigames.mjs';
import assert from 'node:assert';
const N=400, st={};
for(let l=0;l<3;l++){ const steps=[],solv=[];
 for(let i=0;i<N;i++){ const r=Math.random;
  const lad=G.makeLadders(l,r); assert(lad.length===3&&lad.filter(x=>x.right).length===1&&new Set(lad.map(x=>x.cm)).size===3);
  const c=G.makeChange(l,r); assert(c.change>0&&c.options.length===3&&new Set(c.options).size===3&&c.options.includes(c.change)&&c.cost+c.change===c.paid, JSON.stringify(c));
  const m=G.makeMap(l,r); const n=G.stepsLeft(m,m.start,m.way); assert(n>=2&&n<Infinity); steps.push(n);
  // walk the best way with the three turns
  let at=m.start,w=m.way,k=0; while(at.join()!==m.goal.join()&&k<20){const o=Object.keys(G.TURNS).map(t=>[t,G.go(m,at,w,t)]).filter(e=>e[1]).sort((a,b)=>G.stepsLeft(m,a[1].at,a[1].way)-G.stepsLeft(m,b[1].at,b[1].way))[0][1]; at=o.at;w=o.way;k++;} assert(k===n);
  const q=G.makeClues(l,r); const left=Object.keys(G.PLACES).filter(id=>q.clues.every(c=>G.PLACES[id][c.fact]===c.is)); assert(q.clues.length===3&&left.length===1&&left[0]===q.target); st[l+q.target]=(st[l+q.target]??0)+1;
  const p=G.makePipes(l,r); assert(!G.flow(p).out); // solve: turn each path piece to fit
  const W=[[0,-1],[1,0],[0,1],[-1,0]]; const wt=(a,b)=>W.findIndex(([x,y])=>a[0]+x===b[0]&&a[1]+y===b[1]);
  p.path.forEach((c,k)=>{const need=[k?wt(c,p.path[k-1]):3,k+1<p.path.length?wt(c,p.path[k+1]):1].sort().join(); const cell=p.cells[c[1]*p.w+c[0]]; let z=0; while([...G.openings(cell)].sort().join()!==need&&z<4){cell.turn=(cell.turn+1)%4;z++;} assert(z<4);}); assert(G.flow(p).out); solv.push(p.path.length);
 }
 console.log('level',l,'route steps',Math.min(...steps),Math.max(...steps),(steps.reduce((a,b)=>a+b)/N).toFixed(1),'pipes',Math.min(...solv),Math.max(...solv)); }
console.log(st);
