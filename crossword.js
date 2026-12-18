(function(){
let P; // current puzzle
const CAP=9;
const fitWords=()=>poolFor("crossword").filter(w=>{const n=letters(w).length;return n>=3&&n<=11;});

function build(ws){
 const N=31, g=Array.from({length:N},()=>Array(N).fill(null)), ent=[];
 const inb=(r,c)=>r>=0&&c>=0&&r<N&&c<N;
 // returns -1 if the word cannot go here, otherwise the number of crossings
 function test(L,r,c,d){
  const dr=d?1:0, dc=d?0:1;
  if(inb(r-dr,c-dc)&&g[r-dr][c-dc]) return -1;
  if(inb(r+dr*L.length,c+dc*L.length)&&g[r+dr*L.length][c+dc*L.length]) return -1;
  let cross=0;
  for(let i=0;i<L.length;i++){
   const rr=r+dr*i, cc=c+dc*i;
   if(!inb(rr,cc)) return -1;
   const cell=g[rr][cc];
   if(cell){ if(cell.ch!==L[i]||cell.dirs[d]) return -1; cross++; }
   else if((inb(rr+dc,cc+dr)&&g[rr+dc][cc+dr])||(inb(rr-dc,cc-dr)&&g[rr-dc][cc-dr])) return -1;
  }
  return cross;
 }
 function put(w,L,r,c,d){
  for(let i=0;i<L.length;i++){
   const rr=r+(d?i:0), cc=c+(d?0:i);
   const cell=g[rr][cc]||(g[rr][cc]={ch:L[i],dirs:[0,0]});
   cell.dirs[d]=1;
  }
  ent.push({w,L,r,c,d});
 }
 for(const w of [...ws].sort((a,b)=>letters(b).length-letters(a).length)){
  const L=letters(w);
  if(!ent.length){ put(w,L,15,15-(L.length>>1),0); continue; }
  const cand=[];
  for(const e of ent){
   const d=1-e.d;
   for(let i=0;i<e.L.length;i++)for(let j=0;j<L.length;j++){
    if(e.L[i]!==L[j]) continue;
    const r=e.d===0?e.r-j:e.r+i, c=e.d===0?e.c+i:e.c-j;
    if(test(L,r,c,d)>0) cand.push({r,c,d});
   }
  }
  if(cand.length){ const p=cand[Math.floor(Math.random()*cand.length)]; put(w,L,p.r,p.c,p.d); }
 }
 return ent;
}

const MAXB=11;   // the board is never bigger than 11x11, so it always fits the screen
// builds a board from these words; null when the result is bigger than the board allows
function layout(ws){
 const ent=build(ws);
 if(!ent.length) return null;
 const r0=Math.min(...ent.map(e=>e.r)), c0=Math.min(...ent.map(e=>e.c));
 const r1=Math.max(...ent.map(e=>e.r+(e.d?e.L.length-1:0))), c1=Math.max(...ent.map(e=>e.c+(e.d?0:e.L.length-1)));
 const H=r1-r0+1, W=c1-c0+1;
 if(W>MAXB||H>MAXB) return null;
 return {ent,r0,c0,W,H,ws,score:ent.length*10-W*H/4};
}
function generate(){
 const pool=poolFor("crossword"), fit=fitWords(), sub=fit.length>CAP;
 let best=null;
 // aim for as many words as the pool allows; long words may not fit the board, so aim lower step by step (never below 4)
 for(let target=Math.min(CAP,fit.length); target>=Math.min(4,fit.length); target--){
  const all=target===fit.length;           // the whole pool is tried many times; otherwise a random subset of `target` words
  for(let t=0;t<(all?250:60);t++){
   const ws=all?fit:pickSet("crossword",target,w=>fit.includes(w));
   const L=layout(ws); if(!L) continue;
   if(!best||L.ent.length>best.ent.length||(L.ent.length===best.ent.length&&L.score>best.score)) best=L;
   if(L.ent.length>=ws.length) break;
  }
  if(best&&best.ent.length>=target) break;  // every word of this try fits: done
 }
 if(!best) best=layout([fit[0]]);           // cannot happen with 4+ usable words; keeps the game from crashing
 const {ent,r0,c0,W,H}=best;
 // words that did not make it into the board (or do not fit a crossword) are listed, never replaced by other words
 const placed=new Set(ent.map(e=>e.w));
 const left=sub?[]:pool.filter(w=>!placed.has(w));
 const note={left};   // round 1: the line `מוצגות x מתוך y מילים` is gone; only the words that did not make it are still listed
 const cells=Array.from({length:H},()=>Array(W).fill(null));
 const entries=ent.map(e=>({w:e.w,L:e.L,d:e.d,r:e.r-r0,c:e.c-c0,solved:false,hinted:false,missed:false,cells:[]}));
 entries.forEach((e,i)=>{
  for(let k=0;k<e.L.length;k++){
   const r=e.r+(e.d?k:0), c=e.c+(e.d?0:k);
   const cell=cells[r][c]||(cells[r][c]={ch:e.L[k],val:"",hint:false,locked:false,num:0,ents:[-1,-1]});
   cell.ents[e.d]=i; e.cells.push([r,c]);
  }
 });
 let n=0;
 for(let r=0;r<H;r++)for(let c=0;c<W;c++){
  const starts=entries.filter(e=>e.r===r&&e.c===c);
  if(starts.length){ n++; starts.forEach(e=>e.num=n); cells[r][c].num=n; }
 }
 const first=entries.findIndex(e=>e.d===0);
 return {W,H,cells,entries,ei:first<0?0:first,ci:0,bad:new Set(),won:false,note};
}

const cur=()=>P.entries[P.ei];
const activeCell=()=>cur().cells[P.ci];

function draw(){
 const e=cur(), [ar,ac]=activeCell();
 const inCur=new Set(e.cells.map(x=>x.join()));
 let h="";
 for(let r=0;r<P.H;r++)for(let c=0;c<P.W;c++){
  const cell=P.cells[r][c];
  if(!cell){h+=`<div class="cx off"></div>`;continue}
  const k=r+","+c;
  h+=`<div class="cx${inCur.has(k)?" in":""}${r===ar&&c===ac?" act":""}${cell.locked?" ok":cell.hint?" hintd":""}${P.bad.has(k)?" bad":""}" data-r="${r}" data-c="${c}">${cell.num?`<i>${cell.num}</i>`:""}${cell.val}</div>`;
 }
 $("cwGrid").style.gridTemplateColumns=`repeat(${P.W},minmax(0,1fr))`;
 $("cwGrid").style.setProperty("--n",P.W);   // the letter size follows the number of columns
 $("cwGrid").innerHTML=h;
 $("cwClue").innerHTML=`<b>${e.num} ${e.d?"אנכי":"אופקי"}${wqIcon(e.d?"arrow-down":"arrow-right",20)}</b> · ${e.w.he} <small>(${e.L.length} אותיות)</small>`;
 const list=d=>P.entries.map((x,i)=>x.d===d?`<li data-e="${i}" data-en="${x.w.w}" class="${x.solved?"done":""}${i===P.ei?" cur":""}">${x.num}. ${x.solved?`<b dir="ltr">${x.w.w}</b> — `:""}${x.w.he}</li>`:"").join("");
 $("cwLists").innerHTML=`<h4>${wqIcon("arrow-right",20)}אופקי</h4><ul>${list(0)}</ul><h4>${wqIcon("arrow-down",20)}אנכי</h4><ul>${list(1)}</ul>`;
 const n=P.note;
 $("cwNote").innerHTML=n.left.length?`לא נכנסו הפעם: ${n.left.map(w=>`<b dir="ltr">${w.w}</b>`).join(", ")}`:"";
}

function select(ei,ci){
 P.ei=ei;
 if(ci==null){ ci=cur().cells.findIndex(([r,c])=>!P.cells[r][c].val); if(ci<0)ci=0; }
 P.ci=ci; draw();
}
function onCell(r,c){
 if(!P) return;
 const cell=P.cells[r][c], [a,d]=cell.ents;
 const [ar,ac]=activeCell();
 let ei;
 if(ar===r&&ac===c&&a>=0&&d>=0) ei=P.ei===a?d:a;        // tap the active cell again: switch direction
 else if(P.ei===a||P.ei===d) ei=P.ei;                     // keep direction if the cell belongs to it
 else ei=a>=0?a:d;
 select(ei,P.entries[ei].cells.findIndex(([x,y])=>x===r&&y===c));
}

function check(ei){
 const e=P.entries[ei];
 if(e.solved||!e.cells.every(([r,c])=>P.cells[r][c].val)) return;
 if(e.cells.every(([r,c])=>P.cells[r][c].val===P.cells[r][c].ch)) solve(e,true);
 else{
  e.missed=true;
  const keys=e.cells.map(x=>x.join());
  keys.forEach(k=>P.bad.add(k)); draw();
  setTimeout(()=>{keys.forEach(k=>P.bad.delete(k)); if(P===P0)draw()},700);
 }
}
let P0;
// one compact line under the clue, so the grid and the keyboard stay in view; the meaning and the sentence open on demand
function resultHTML(w,mark){
 return `<div class="cwres"><button class="sound sm" data-sw="${w.w}" aria-label="השמעה">${wqIcon("sound",22)}</button>
  <span class="cwtxt">${mark?`<span class="mk" aria-hidden="true">${mark}</span> `:""}<b class="en" dir="ltr">${w.w}</b> — ${w.he}</span>
  <button class="cwmore" aria-expanded="false">פרטים ▾</button></div>
  <div class="cwdet" hidden>${w.he}${w.m?`<div class="mean">${w.m}</div>`:""}${w.ex?exBlock(w):""}
  <button class="known" data-known="${w.w}">✓ מכירה טוב — להסיר מהמשחקים</button></div>`;
}
function solve(e,earned){
 e.solved=true;
 e.cells.forEach(([r,c])=>{const x=P.cells[r][c];x.locked=true;x.val=x.ch});
 if(earned){ good(e.w); record(e.w,e.hinted?"help":e.missed?"miss":"ok"); }
 speakWithSentence(e.w);
 $("cwInfo").innerHTML=resultHTML(e.w,earned?"✓":"");
 if(P.entries.every(x=>x.solved)){
  P.won=true; save();
  celebrate();   // only the confetti: the message is a soft banner on the board (a new puzzle removes it)
  $("cwWrap").insertAdjacentHTML("beforeend",`<div class="cwwin" role="status">מצאת את כל המילים!</div>`);
  draw(); return;
 }
 const nxt=P.entries.findIndex((x,i)=>i!==P.ei&&!x.solved&&x.d===e.d&&i>P.ei);
 const any=nxt>=0?nxt:P.entries.findIndex(x=>!x.solved);
 select(any);
}

function key(k){
 if(!P) return;
 if(P.won) return;
 const e=cur(), [r,c]=activeCell(), cell=P.cells[r][c];
 if(k==="⌫"){
  if(!cell.locked&&cell.val) cell.val="";
  else if(P.ci>0){ P.ci--; const [pr,pc]=activeCell(); if(!P.cells[pr][pc].locked) P.cells[pr][pc].val=""; }
  draw(); return;
 }
 if(!cell.locked) cell.val=k;
 const ents=cell.ents.filter(i=>i>=0);
 const wasSolved=P.entries.filter(x=>x.solved).length;
 ents.forEach(check);
 if(P.entries.filter(x=>x.solved).length!==wasSolved) return; // solve() already moved the selection
 if(P.ci<e.cells.length-1) P.ci++;
 draw();
}

function hint(){
 if(!P) return;
 if(P.won) return;
 if(cur().solved){ const n=P.entries.findIndex(x=>!x.solved); if(n<0) return; select(n); }
 const e=cur();
 // reveal the first letter of this word that is still empty or wrong
 const ci=e.cells.findIndex(([r,c])=>{const x=P.cells[r][c]; return !x.locked&&x.val!==x.ch});
 if(ci<0) return;
 const [r,c]=e.cells[ci], cell=P.cells[r][c];
 cell.val=cell.ch; cell.hint=true;
 cell.ents.filter(i=>i>=0).forEach(i=>P.entries[i].hinted=true);
 P.ci=ci;
 const before=P.entries.filter(x=>x.solved).length;
 cell.ents.filter(i=>i>=0).forEach(check);
 if(P.entries.filter(x=>x.solved).length===before){
  const nx=e.cells.findIndex(([rr,cc])=>{const x=P.cells[rr][cc]; return !x.locked&&x.val!==x.ch});
  if(nx>=0) P.ci=nx;
  draw();
 }
}
function reveal(){
 if(!P) return;
 if(P.won||cur().solved) return;
 const e=cur(); bad(e.w); record(e.w,"help"); solve(e,false);
}

function newPuzzle(){
 const n=fitWords().length;
 if(!gateGame(n>=4?"":`בתשבץ צריך לפחות 4 מילים באורך 3–11 אותיות (בבחירה הזו יש ${n}). כדאי 5 ומעלה, כדי שיהיו יותר חיבורים בין המילים.`)){ P=P0=null; return; }
 P=P0=generate();
 $("cwInfo").innerHTML="";
 $("cwWrap").querySelectorAll(".cwwin").forEach(x=>x.remove());
 draw();
}

HELP.crossword=`<h3>${wqIcon("crossword",22)}תשבץ</h3><p>בוחרים משבצת ומקלידים באנגלית. לחיצה נוספת על אותה משבצת מחליפה בין אופקי לאנכי. כשמילה נכונה — שומעים אותה ורואים את התרגום (״פרטים״ מציג הסבר ומשפט).</p><p>${wqIcon("hint",20)} רמז חושף אות. ${wqIcon("eye",20)} גלי מילה חושף את כל המילה. רשימת ההגדרות נמצאת מתחת למקלדת.</p><p>בתשבץ צריך לפחות 4 מילים (באורך 3–11 אותיות); כדאי 5 ומעלה. למעלה בוחרים אילו מילים לשחק. מילים שלא נכנסו ללוח מופיעות מתחתיו.</p>`;
games.crossword={render(c){
 c.innerHTML=gameBar("crossword",[{id:"cwHint",icon:"hint",label:"רמז"},{id:"cwReveal",icon:"eye",label:"גלי מילה"}])+`<div id="gBody">
 <div class="tools top"><button id="cwNew">${wqIcon("refresh",20)}תשבץ חדש</button></div>
 <div class="cwwrap" id="cwWrap"><div class="cw" id="cwGrid" dir="ltr"></div></div>
 <div class="clue" id="cwClue"></div>
 <div id="cwInfo"></div>
 <div class="gnote" id="cwNote"></div>
 ${keyboardHTML(true)}
 <div class="lists" id="cwLists"></div></div>`;
 bindKeyboard(c,key);
 $("cwGrid").addEventListener("click",ev=>{
  const x=ev.target.closest(".cx[data-r]"); if(x) onCell(+x.dataset.r,+x.dataset.c);
 });
 $("cwInfo").addEventListener("click",ev=>{
  const m=ev.target.closest(".cwmore"); if(!m) return;
  const d=$("cwInfo").querySelector(".cwdet"), open=d.hidden;
  d.hidden=!open; m.setAttribute("aria-expanded",open); m.textContent=open?"פרטים ▴":"פרטים ▾";
 });
 $("cwClue").onclick=()=>$("cwClue").classList.toggle("open");
 $("cwLists").addEventListener("click",ev=>{const li=ev.target.closest("li[data-e]"); if(li) select(+li.dataset.e)});
 $("cwHint").onclick=hint; $("cwReveal").onclick=reveal; $("cwNew").onclick=newPuzzle;
 newPuzzle();
}};
})();
