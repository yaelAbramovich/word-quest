(function(){
const SIZE=10;
const EASY=[[0,1],[1,0],[1,1]];
const HARD=[[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]];
let G, els=[], sel=[], dragging=false, moved=false, down=null, anchor=null, anchorT=0, mode="first";

const CAP=7;
const COLORS=7;   // one color per found word: the classes w0 .. w6 are styled in style.css
const fitWords=()=>poolFor("wordsearch").filter(w=>{const n=letters(w).length;return n>=3&&n<=SIZE;});
function attempt(ws,dirs){
 const grid=Array.from({length:SIZE},()=>Array(SIZE).fill(""));
 const placed=[];
 for(const w of ws){
  const L=letters(w);
  for(let t=0;t<300;t++){
   const [dr,dc]=dirs[Math.floor(Math.random()*dirs.length)];
   const r=Math.floor(Math.random()*SIZE), c=Math.floor(Math.random()*SIZE);
   const er=r+dr*(L.length-1), ec=c+dc*(L.length-1);
   if(er<0||ec<0||er>=SIZE||ec>=SIZE) continue;
   let ok=true;
   for(let i=0;i<L.length&&ok;i++){const x=grid[r+dr*i][c+dc*i]; if(x&&x!==L[i]) ok=false}
   if(!ok) continue;
   for(let i=0;i<L.length;i++) grid[r+dr*i][c+dc*i]=L[i];
   placed.push({w,L,found:false});
   break;
  }
 }
 return {grid,placed};
}
function generate(){
 const hard=store.get("wqHard","0")==="1";
 const dirs=hard?HARD:EASY;
 const pool=poolFor("wordsearch"), fit=fitWords(), sub=fit.length>CAP;
 let best=null;
 for(let t=0;t<(sub?1:12);t++){          // a small pool is retried until every word is placed
  const ws=(sub?pickSet("wordsearch",CAP,w=>fit.includes(w)):fit).slice().sort((a,b)=>letters(b).length-letters(a).length);
  const a=attempt(ws,dirs); a.ws=ws;
  if(!best||a.placed.length>best.placed.length) best=a;
  if(a.placed.length===ws.length) break;
 }
 const {grid,placed,ws}=best;
 const pool2=ws.map(letters).join("")+"ABCDEFGHIJKLMNOPQRSTUVWXYZ";
 for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++) if(!grid[r][c]) grid[r][c]=pool2[Math.floor(Math.random()*pool2.length)];
 // words that did not make it into this grid (or are too short/long for it) are listed, never replaced by other words
 const missed=sub?[]:ws.filter(w=>!placed.some(p=>p.w===w)).concat(pool.filter(w=>!fit.includes(w)));
 return {grid,placed,hard,foundCells:new Set(),colors:new Map(),won:false,hintCell:null,miss:new Set(),missed};
}

// The grid is built once and only its classes change while dragging.
// (Re-creating the cells during a touch drag makes iOS lose the finger.)
function buildGrid(){
 let h="";
 for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++) h+=`<div class="ws" data-r="${r}" data-c="${c}">${G.grid[r][c]}</div>`;
 $("wsGrid").innerHTML=h;
 els=[...$("wsGrid").children];
}
function paint(){
 const selSet=new Set(sel.map(x=>x.join()));
 els.forEach((el,i)=>{
  const r=Math.floor(i/SIZE), c=i%SIZE, k=r+","+c;
  el.className="ws"+(selSet.has(k)?" sel":"")+(G.miss.has(k)?" miss":"")+(G.foundCells.has(k)?" found w"+G.colors.get(k):"")+(G.hintCell===k?" hinted":"");
 });
}
const reduced=()=>{ try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } };
function drawList(){
 // round 3: a found word goes DOWN the list (after the words still to find); round 4: the newest found word is the first of the found ones (it lands there, see fly()).
 // The colour is still the one of the word's own number i (the same as its letters on the board); data-i is that number (the list order is not it).
 const all=G.placed.map((p,i)=>({p,i})), left=all.filter(x=>!x.p.found), got=all.filter(x=>x.p.found).sort((a,b)=>b.p.foundAt-a.p.foundAt);
 const chip=({p,i})=>{
  const found=p.found, landing=found&&G.landing&&G.landing.has(i);
  // round 4: a word not found yet can be HEARD by pressing it (not in the challenge mode: the list is in Hebrew there, and the sound would give the answer away)
  const say=!found&&!G.hard;
  return `<span class="chip${found?" done w"+i%COLORS:""}${landing?" landing":""}" data-i="${i}"${found?` data-sw="${p.w.w}"`:say?` data-say="${p.w.w}" role="button" tabindex="0" aria-label="השמעה: ${p.w.w}"`:""}>${
   found?`<button type="button" class="chipsnd" data-sw="${p.w.w}" aria-label="השמעה" title="השמעה">${wqIcon("sound",20)}</button><span class="chiptxt"><b dir="ltr">${p.w.w}</b> — ${p.w.he}</span>`:G.hard?p.w.he:`<span dir="ltr">${p.w.w}</span>`}</span>`;
 };
 $("wsList").innerHTML=left.map(chip).join("")+(left.length&&got.length?`<span class="chipbr" aria-hidden="true"></span>`:"")+got.map(chip).join("");
 $("wsHard").textContent=G.hard?"מצב אתגר: פעיל":"מצב רגיל";
 $("wsHard").classList.toggle("on",G.hard);   // the active challenge mode looks like an active tab (blush)
 $("wsNote").innerHTML=G.missed.length?`לא נכנסו הפעם: ${G.missed.map(w=>`<b dir="ltr">${w.w}</b>`).join(", ")}`:"";   // (the old "x of y words are shown" line is gone: round 1, item 7)
}

function cellAt(x,y){
 const el=document.elementFromPoint(x,y)?.closest(".ws");
 return el?[+el.dataset.r,+el.dataset.c]:null;
}
// snap the drag to the nearest straight line (8 directions)
function line(a,b){
 const dr=b[0]-a[0], dc=b[1]-a[1];
 if(!dr&&!dc) return [a];
 const k=Math.round(Math.atan2(dr,dc)/(Math.PI/4));
 const sr=Math.round(Math.sin(k*Math.PI/4)), sc=Math.round(Math.cos(k*Math.PI/4));
 const len=Math.max(0,Math.round((dr*sr+dc*sc)/(sr*sr+sc*sc)));
 const out=[];
 for(let i=0;i<=len;i++){
  const r=a[0]+sr*i, c=a[1]+sc*i;
  if(r<0||c<0||r>=SIZE||c>=SIZE) break;
  out.push([r,c]);
 }
 return out;
}

// round 4: a found word POPS OUT over the board (the word, its translation, its colour), stays a moment, then shrinks and flies down to its place in the list.
// The real chip is hidden (class landing) until the copy arrives, then it gives a small bump. With reduced motion nothing of this happens: the chip is simply there.
function fly(p,i){
 const g=G, chip=document.querySelector(`#wsList .chip[data-i="${i}"]`), board=$("wsBoard"); if(!chip||!board) return;
 const el=document.createElement("div"); el.className="wsfly w"+i%COLORS; el.setAttribute("aria-hidden","true");
 el.innerHTML=`<b dir="ltr">${escHtml(p.w.w)}</b><span>${escHtml(p.w.he)}</span>`;
 document.body.appendChild(el);
 let over=false;
 const land=()=>{
  if(over) return; over=true; el.remove();
  if(g.landing) g.landing.delete(i);
  const c=document.querySelector(`#wsList .chip[data-i="${i}"]`);
  if(c&&g===G){ c.classList.remove("landing"); c.classList.add("landed"); }
 };
 const b=board.getBoundingClientRect(), r=el.getBoundingClientRect(), t=chip.getBoundingClientRect();
 const sx=b.left+b.width/2, sy=b.top+b.height/2, dx=t.left+t.width/2-sx, dy=t.top+t.height/2-sy, s=Math.min(1,Math.max(.3,t.width/r.width));
 el.style.left=(sx-r.width/2)+"px"; el.style.top=(sy-r.height/2)+"px";
 try{
  const a=el.animate([
   {transform:"scale(.3)",opacity:0,offset:0,easing:"cubic-bezier(.2,1.6,.4,1)"},
   {transform:"scale(1)",opacity:1,offset:.22},
   {transform:"scale(1)",opacity:1,offset:.6,easing:"ease-in-out"},
   {transform:`translate(${dx}px,${dy}px) scale(${s})`,opacity:1,offset:1}],{duration:1700,fill:"forwards"});
  a.onfinish=land; a.oncancel=land;
 }catch(e){ land(); return; }
 setTimeout(land,3200);   // never leave a chip hidden
}

// the selection may overshoot by a letter or two: accept any unfound word contained in it (longest first)
function finish(){
 const fwd=sel.map(([r,c])=>G.grid[r][c]).join(""), rev=[...fwd].reverse().join("");
 const revCells=[...sel].reverse();
 let hit=null;
 for(const p of G.placed.filter(x=>!x.found).sort((a,b)=>b.L.length-a.L.length)){
  let i=fwd.indexOf(p.L);
  if(i>=0){ hit={p,cells:sel.slice(i,i+p.L.length)}; break; }
  i=rev.indexOf(p.L);
  if(i>=0){ hit={p,cells:revCells.slice(i,i+p.L.length)}; break; }
 }
 if(hit){
  const {p,cells}=hit;
  p.found=true; p.foundAt=G.nFound=(G.nFound||0)+1;   // the order of finding: the list puts the found words after the ones still to find, the newest first
  const idx=G.placed.indexOf(p), animate=!reduced()&&!!document.body.animate;
  if(animate) (G.landing||(G.landing=new Set())).add(idx);   // its chip stays hidden until the copy that pops out lands on it
  const n=idx%COLORS;   // the word's own color: its place in the list (the chip gets the same one); a shared letter keeps the color of the word found last
  cells.forEach(([r,c])=>{ G.foundCells.add(r+","+c); G.colors.set(r+","+c,n); });
  good(p.w); speakWithSentence(p.w);
  $("wsInfo").innerHTML=wordCard(p.w,"",true);   // the word, its meaning and sentence; no "found!" title any more (round 1, item 7)
  if(G.placed.every(x=>x.found)){
   save(); G.won=true;
   celebrate();   // only the confetti: the message is a soft banner on the board (a new puzzle removes it)
   $("wsBoard").insertAdjacentHTML("beforeend",`<div class="wswin" role="status">מצאת את כל המילים!</div>`);
  }
  sel=[]; drawList(); paint();
  if(animate) fly(p,idx);
 } else {
  if(sel.length>1){ // wrong: flash red
   const keys=sel.map(x=>x.join()); keys.forEach(k=>G.miss.add(k));
   const g=G; setTimeout(()=>{keys.forEach(k=>g.miss.delete(k)); if(g===G) paint()},450);
  }
  sel=[]; paint();
 }
}

function bind(grid){
 grid.addEventListener("pointerdown",e=>{
  const c=cellAt(e.clientX,e.clientY); if(!c||G.won||$("gBody").hidden) return;
  try{ grid.setPointerCapture(e.pointerId); }catch(x){}
  G.hintCell=null; dragging=true; moved=false; down=c;
  mode=(anchor&&Date.now()-anchorT<6000)?"second":"first";
  sel=[c]; paint();
 });
 grid.addEventListener("pointermove",e=>{
  if(!dragging) return;
  const c=cellAt(e.clientX,e.clientY); if(!c) return;
  if(c[0]!==down[0]||c[1]!==down[1]){ moved=true; mode="first"; anchor=null; }
  if(moved){ sel=line(down,c); paint(); }
 });
 const up=()=>{
  if(!dragging) return;
  dragging=false;
  if(moved){ anchor=null; finish(); return; }          // dragged across letters
  if(mode==="second"){ sel=line(anchor,down); anchor=null; finish(); return; }  // second tap
  anchor=down; anchorT=Date.now(); sel=[down]; paint(); // first tap: wait for the second one
 };
 grid.addEventListener("pointerup",up);
 grid.addEventListener("pointercancel",up);   // iOS sometimes ends a drag with "cancel"
}

function newGame(){
 const n=fitWords().length;
 if(!gateGame(n>=3?"":`צריך לפחות 3 מילים (3–10 אותיות). בבחירה הזו יש ${n}.`)) return;
 document.querySelectorAll(".wsfly").forEach(x=>x.remove());
 G=generate(); sel=[]; dragging=false; moved=false; anchor=null;
 $("wsInfo").innerHTML=""; $("wsBoard").querySelectorAll(".wswin").forEach(x=>x.remove()); buildGrid(); drawList(); paint();
}
function hint(){
 if(!G||$("gBody").hidden) return;
 const left=G.placed.filter(p=>!p.found); if(!left.length) return;
 const p=left[Math.floor(Math.random()*left.length)];
 // find where the word's first letter sits by scanning the grid for the word
 for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++)for(const [dr,dc] of HARD){
  let ok=true;
  for(let i=0;i<p.L.length&&ok;i++){const rr=r+dr*i,cc=c+dc*i; if(rr<0||cc<0||rr>=SIZE||cc>=SIZE||G.grid[rr][cc]!==p.L[i]) ok=false}
  if(ok){ G.hintCell=r+","+c; paint(); return; }
 }
}

HELP.wordsearch=`<h3>${wqIcon("search",22)}תפזורת</h3><p>גוררים על האותיות כדי לסמן מילה (או לוחצים על הראשונה ועל האחרונה).</p><p>מצב אתגר: רשימה בעברית, וכיוונים הפוכים ואלכסוניים.</p>`;
games.wordsearch={render(c){
 c.innerHTML=gameBar("wordsearch",[{id:"wsHint",icon:"hint",label:"רמז"}])+`<div id="gBody">
 <div class="tools top"><button id="wsHard"></button><button id="wsNew">${wqIcon("refresh",20)}תפזורת חדשה</button></div>
 <div class="wsboard" id="wsBoard"><div class="wsgrid" id="wsGrid" dir="ltr"></div></div>
 <div class="chips" id="wsList"></div>
 <div class="gnote" id="wsNote"></div>
 <div id="wsInfo"></div></div>`;
 document.querySelectorAll(".wsfly").forEach(x=>x.remove());
 bind($("wsGrid"));
 $("wsList").addEventListener("keydown",e=>{ const c=e.target.closest&&e.target.closest(".chip[data-say]"); if(c&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); speak(c.dataset.say,true); } });
 $("wsNew").onclick=newGame; $("wsHint").onclick=hint;
 $("wsHard").onclick=()=>{store.set("wqHard",store.get("wqHard","0")==="1"?"0":"1"); newGame()};
 newGame();
}};
})();
