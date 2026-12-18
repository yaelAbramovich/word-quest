"use strict";
// Word search: every found word has its own color (the owner's decision of 2026-12-17).
// The 7 colors are the pastel colors of the old app's word search. They are NOT kit colors; they are allowed for this one game only.
// A word's number N is its place in the chip list (N % 7). A found cell and the chip of that word wear color N:
//   0 #C9F2D9 green, 1 #CFE3FF blue, 2 #FFD9E6 pink, 3 #FFE9BD yellow, 4 #E2D6FF lavender, 5 #C9F0F2 aqua, 6 #E6F0B8 lime.
// Everything is done in the real app with real mouse drags (the same way a finger drags over the letters).
//   1. All 7 words are found in a scrambled order: each word's cells and chip get the color of their number, all 7 are different,
//      ink text is readable on every color (at least 4.5:1), the chip's ✓ mark is readable (at least 3:1).
//   2. A found cell that is dragged over again still shows the selection (blush + rose border), and a miss (blush-soft + wrong-border).
//   3. Two words that share letters (daisy / daisy chain): a shared letter takes the color of the word found LAST, in both orders.
//   4. A new puzzle starts with no colors at all.
// Plain Node + Playwright through helpers.js. Every check name says in plain English what is proved.
const {openApp,check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
const ROOT=path.resolve(__dirname,"..");

// ---- the colors (hex is fine in a test; only the app's sources are scanned) ----
const WS_HEX=["#C9F2D9","#CFE3FF","#FFD9E6","#FFE9BD","#E2D6FF","#C9F0F2","#E6F0B8"];
const WS_NAME=["green","blue","pink","yellow","lavender","aqua","lime"];
const hexToRgb=h=>{ const n=parseInt(h.replace("#",""),16); return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; };
const WS=WS_HEX.map(hexToRgb);
const KIT={};   // the kit colors, read from the kit's token file: "ink" -> "#3A3548"
for(const m of fs.readFileSync(path.join(ROOT,"brand/tokens/colors.css"),"utf8").replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/--stw-([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) KIT[m[1]]=m[2].toUpperCase();
const K=name=>hexToRgb(KIT[name]);
const INK=K("ink"), BLUSH=K("blush"), ROSE=K("rose"), BLUSH_SOFT=K("blush-soft"), WRONG_BORDER=K("wrong-border"), SAGE_DEEP=K("sage-deep"), CREAM=K("cream"), WHITE=K("white"), LINE=K("line");
const lum=rgb=>{ const [r,g,b]=rgb.match(/\d+/g).map(Number).map(v=>{ v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
const ratio=(a,b)=>{ const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); };
const r2=x=>Math.round(x*100)/100;
const nameOf=c=>{ const i=WS.indexOf(c); return i>=0?`${WS_NAME[i]} (--stw-ws-${i}) ${c}`:c; };

// ---- in the page ----
const snapPage=p=>p.evaluate(()=>{
 const four=cs=>[cs.borderTopColor,cs.borderRightColor,cs.borderBottomColor,cs.borderLeftColor];
 const cells=[...document.querySelectorAll("#wsGrid .ws")].map(e=>{ const cs=getComputedStyle(e); return {cls:e.className,bg:cs.backgroundColor,bc:four(cs),color:cs.color,weight:cs.fontWeight}; });
 const chips=[...document.querySelectorAll("#wsList .chip")].sort((a,b)=>+a.dataset.i-+b.dataset.i).map(e=>{   // in the word's own number order (round 3: found chips move down the list)
  const cs=getComputedStyle(e), q=getComputedStyle(e,"::before"), b=e.querySelector("b");
  return {cls:e.className,bg:cs.backgroundColor,bc:four(cs),color:cs.color,boldColor:b?getComputedStyle(b).color:null,mark:q.content&&q.content.includes("✓")?q.color:null,
   letters:(e.querySelector("[dir=ltr]")||e).textContent.replace(/[^a-z]/gi,"").toUpperCase()};
 });
 return {cells,chips};
});
const hasClass=(cls,c)=>cls.split(/\s+/).includes(c);
const wClass=cls=>(cls.split(/\s+/).filter(c=>/^w[0-6]$/.test(c)));
const cellKey=(r,c)=>r*10+c;

async function gridInfo(p){   // letters of the grid and of the chips
 return p.evaluate(()=>{
  const cells=[...document.querySelectorAll("#wsGrid .ws")], g=Array.from({length:10},(_,r)=>Array.from({length:10},(_,c)=>cells[r*10+c].textContent.trim()));
  const chips=[...document.querySelectorAll("#wsList .chip")].map(e=>(e.querySelector("[dir=ltr]")||e).textContent.replace(/[^a-z]/gi,"").toUpperCase());
  return {g,chips};
 });
}
// every straight line of the grid that spells `L` (all 8 directions): [[r,c],...]
const occurrences=(g,L)=>{
 const out=[];
 for(let r=0;r<10;r++)for(let c=0;c<10;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]]){
  let ok=true; for(let i=0;i<L.length&&ok;i++){ const rr=r+dr*i, cc=c+dc*i; if(rr<0||cc<0||rr>9||cc>9||g[rr][cc]!==L[i]) ok=false; }
  if(ok) out.push(Array.from({length:L.length},(_,i)=>[r+dr*i,c+dc*i]));
 }
 return out;
};
const center=(p,r,c)=>p.evaluate(([r,c])=>{ const q=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).getBoundingClientRect(); return {x:q.left+q.width/2,y:q.top+q.height/2}; },[r,c]);
async function press(p,from,to){   // finger down on `from`, move to `to`, and stay there (the finger is not lifted)
 await p.evaluate(()=>document.getElementById("wsGrid").scrollIntoView({block:"center"})); await p.waitForTimeout(100);
 const a=await center(p,...from), b=await center(p,...to);
 await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(b.x,b.y,{steps:6}); await p.waitForTimeout(120);
}
async function drag(p,cells){ await press(p,cells[0],cells[cells.length-1]); await p.mouse.up(); await p.waitForTimeout(300); }

// a new puzzle until it has at least `need` chips (a word may not fit); returns the grid info
async function freshPuzzle(p,need){
 for(let t=0;t<8;t++){ const info=await gridInfo(p); if(info.chips.length>=need) return info; await p.click("#wsNew"); await p.waitForTimeout(250); }
 return null;
}

// ---- the hex-level checks (no browser) ----
(async()=>{
 WS_HEX.forEach((h,i)=>{
  check(`word-search color ${i} ${h} (${WS_NAME[i]}): ink text on it is at least 4.5:1 (it is ${r2(ratio(INK,WS[i]))}:1)`,ratio(INK,WS[i])>=4.5,"ink "+INK+" on "+WS[i]);
  check(`word-search color ${i} ${h} (${WS_NAME[i]}): the ✓ mark in sage-deep on it is at least 3:1 (it is ${r2(ratio(SAGE_DEEP,WS[i]))}:1)`,ratio(SAGE_DEEP,WS[i])>=3,"sage-deep "+SAGE_DEEP+" on "+WS[i]);
 });
 check("the 7 word-search colors are 7 different colors",new Set(WS_HEX.map(h=>h.toUpperCase())).size===7,WS_HEX.join(" "));

 // =============================================================================================================
 // 1 + 2 + 4. The default puzzle: 7 words found one by one, in a scrambled order
 // =============================================================================================================
 const app=await openApp(); const p=app.page; p.setDefaultTimeout(10000);
 try{
  await p.click("[data-tab=wordsearch]"); await p.waitForSelector("#wsGrid .ws"); await p.waitForTimeout(300);
  let info=await freshPuzzle(p,7);
  check("the word search has 7 words to find (a new puzzle was started until all 7 fit)",!!info&&info.chips.length===7,info?String(info.chips.length):"no puzzle with 7 chips after 8 tries");
  if(!info||info.chips.length<3) throw new Error("not enough words to go on");
  const N=info.chips.length;

  // ---- before anything is found: no colors at all ----
  let s=await snapPage(p);
  const colored0=s.cells.filter(c=>hasClass(c.cls,"found")||wClass(c.cls).length).length+s.chips.filter(c=>hasClass(c.cls,"done")||wClass(c.cls).length).length;
  check("a new puzzle starts with no colors: no cell is found, no chip is done, no w0..w6 class on any cell or chip",colored0===0,colored0+" colored things");
  check("before any word is found every cell is cream and every chip is white with a line border (no word-search color anywhere)",s.cells.every(c=>c.bg===CREAM)&&s.chips.every(c=>c.bg===WHITE&&c.bc.every(x=>x===LINE)),JSON.stringify([...new Set(s.cells.map(c=>c.bg)),...new Set(s.chips.map(c=>c.bg))]));

  // ---- find the words in a scrambled order; expected[key] = the number of the word found LAST on that cell ----
  const order=[3,0,5,1,6,2,4].filter(n=>n<N).concat([...Array(N).keys()].filter(n=>n>=7));
  const expected=new Map(), foundChips=new Set(), cellsOf={};
  let sawSelection=false;
  for(const [step,ci] of order.entries()){
   const occ=occurrences(info.g,info.chips[ci]);
   if(!occ.length){ check(`word ${ci+1} of ${N} (${info.chips[ci]}): it is in the grid`,false,"the letters were not found in any line of the grid"); continue; }
   const cells=occ[0];
   await drag(p,cells);
   foundChips.add(ci); for(const [r,c] of cells) expected.set(cellKey(r,c),ci%7);
   s=await snapPage(p);
   const chip=s.chips[ci], mine=cells.map(([r,c])=>s.cells[cellKey(r,c)]);
   const want=WS[ci%7], fine=[];
   if(!hasClass(chip.cls,"done")) fine.push("its chip is not done (the drag did not find the word)");
   if(!hasClass(chip.cls,"w"+(ci%7))) fine.push(`its chip has the class "${chip.cls}" (wanted done w${ci%7})`);
   if(chip.bg!==want) fine.push(`chip fill ${nameOf(chip.bg)}, wanted ${nameOf(want)}`);
   if(!chip.bc.every(x=>x===want)) fine.push(`chip border colors ${chip.bc.map(nameOf).join(" / ")}, wanted all ${nameOf(want)}`);
   if(chip.color!==INK||(chip.boldColor&&chip.boldColor!==INK)) fine.push(`chip text color ${chip.color} / ${chip.boldColor}, wanted ink ${INK}`);
   const badCells=mine.map((c,i)=>({c,i})).filter(({c,i})=>{ const own=expected.get(cellKey(...cells[i]))===ci%7; return own&&(c.bg!==want||!c.bc.every(x=>x===want)||!hasClass(c.cls,"found")||!hasClass(c.cls,"w"+(ci%7))||c.color!==INK); });
   if(badCells.length) fine.push("cells that are wrong: "+badCells.map(({c,i})=>`(${cells[i]}) class "${c.cls}" fill ${nameOf(c.bg)} border ${c.bc.map(nameOf).join("/")} text ${c.color}`).join("; "));
   check(`word ${ci+1} of ${N} (${info.chips[ci]}, found ${step+1}${step===0?"st":step===1?"nd":step===2?"rd":"th"}): its cells and its chip have color ${ci%7} ${WS_NAME[ci%7]} (${WS_HEX[ci%7]}), flat (fill = border), ink text, classes found w${ci%7} / done w${ci%7}`,fine.length===0,fine.join("\n   "));
   // the other chips stay plain
   const others=s.chips.map((c,i)=>({c,i})).filter(({i})=>!foundChips.has(i)&&(hasClass(s.chips[i].cls,"done")||wClass(s.chips[i].cls).length||s.chips[i].bg!==WHITE));
   check(`after word ${ci+1} the words that are not found yet still have plain white chips`,others.length===0,others.map(({c,i})=>`chip ${i+1} "${c.cls}" fill ${c.bg}`).join("; "));

   // ---- right after the first word: a found cell that is dragged over again still shows the selection ----
   if(step===0){
    const f=cells[0], nb=[[f[0],f[1]+1],[f[0],f[1]-1],[f[0]+1,f[1]],[f[0]-1,f[1]]].find(([r,c])=>r>=0&&c>=0&&r<10&&c<10);
    await press(p,f,nb);
    const t=await snapPage(p), a=t.cells[cellKey(...f)], b=t.cells[cellKey(...nb)];
    const detail=[];
    for(const [label,c] of [["the found cell the finger started on",a],["the cell next to it",b]]){
     if(!hasClass(c.cls,"sel")) detail.push(`${label}: class "${c.cls}" has no sel`);
     if(c.bg!==BLUSH) detail.push(`${label}: fill ${nameOf(c.bg)}, wanted blush ${BLUSH}`);
     if(!c.bc.every(x=>x===ROSE)) detail.push(`${label}: border colors ${c.bc.map(nameOf).join(" / ")}, wanted rose ${ROSE}`);
    }
    if(!hasClass(a.cls,"found")||!hasClass(a.cls,"w"+(ci%7))) detail.push(`the found cell lost its found w${ci%7} class while selected ("${a.cls}")`);
    check("a found cell that is dragged over again shows the selection on top of its word color (blush fill, rose border), and keeps its found class",detail.length===0,detail.join("\n   "));
    sawSelection=true;
    await p.mouse.up(); await p.waitForTimeout(900);   // two letters are never a word: a miss flashes for 450 ms and goes away
    const u=await snapPage(p), a2=u.cells[cellKey(...f)];
    check("after the wrong guess is over the found cell shows its word color again (no selection, no miss left on it)",a2.bg===want&&a2.bc.every(x=>x===want)&&!hasClass(a2.cls,"sel")&&!hasClass(a2.cls,"miss"),`class "${a2.cls}" fill ${nameOf(a2.bg)} border ${a2.bc.map(nameOf).join("/")}`);
    // the miss look, forced on the found cell (a real miss lasts only 450 ms): it must also stay on top of the word color
    const missLook=await p.evaluate(([r,c])=>{ const e=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`); e.classList.add("miss"); const cs=getComputedStyle(e), o={cls:e.className,bg:cs.backgroundColor,bc:[cs.borderTopColor,cs.borderRightColor,cs.borderBottomColor,cs.borderLeftColor]}; e.classList.remove("miss"); return o; },f);
    check("a wrong-guess flash on a found cell shows the miss look on top of its word color (blush-soft fill, wrong-border border)",hasClass(missLook.cls,"found")&&missLook.bg===BLUSH_SOFT&&missLook.bc.every(x=>x===WRONG_BORDER),`class "${missLook.cls}" fill ${nameOf(missLook.bg)} border ${missLook.bc.map(nameOf).join("/")}`);
   }
  }

  // ---- all words found: the whole picture ----
  s=await snapPage(p);
  const cellProblems=[];
  s.cells.forEach((c,k)=>{
   const e=expected.get(k);
   if(e===undefined){ if(hasClass(c.cls,"found")||wClass(c.cls).length||c.bg!==CREAM) cellProblems.push(`cell ${Math.floor(k/10)},${k%10} is not in a found word but has class "${c.cls}" and fill ${nameOf(c.bg)}`); }
   else if(!hasClass(c.cls,"found")||!hasClass(c.cls,"w"+e)||c.bg!==WS[e]||!c.bc.every(x=>x===WS[e])||c.color!==INK) cellProblems.push(`cell ${Math.floor(k/10)},${k%10} should be color ${e} but has class "${c.cls}" fill ${nameOf(c.bg)} border ${c.bc.map(nameOf).join("/")} text ${c.color}`);
  });
  check(`when all ${N} words are found, every cell of a found word has the color of the word found last on it (ink text), and every other cell is still plain cream`,cellProblems.length===0&&expected.size>=9,cellProblems.slice(0,12).join("\n   ")+(cellProblems.length>12?`\n   ... and ${cellProblems.length-12} more`:""));
  const chipFills=s.chips.map(c=>c.bg);
  check(`the ${N} chips of the found words have ${N} different fills, chip number n in color n (green, blue, pink, yellow, lavender, aqua, lime)`,new Set(chipFills).size===N&&chipFills.every((f,i)=>f===WS[i%7]),chipFills.map((f,i)=>`${i+1}: ${nameOf(f)}`).join(", "));
  const seenOnCells=new Set(s.cells.filter(c=>hasClass(c.cls,"found")).map(c=>c.bg)), wantSeen=new Set([...expected.values()].map(n=>WS[n]));
  check("the colors seen on the grid are exactly the colors of the words (each word shows its own color wherever it was not covered by a later word)",seenOnCells.size===wantSeen.size&&[...seenOnCells].every(x=>wantSeen.has(x)),[...seenOnCells].map(nameOf).join(", "));
  // text and marks: real contrast of the real computed colors
  const bad=[], tickBad=[];
  s.cells.filter(c=>hasClass(c.cls,"found")).forEach((c,i)=>{ if(ratio(c.color,c.bg)<4.5) bad.push(`a cell: ${c.color} on ${nameOf(c.bg)} is ${r2(ratio(c.color,c.bg))}:1`); });
  s.chips.forEach((c,i)=>{ if(ratio(c.color,c.bg)<4.5) bad.push(`chip ${i+1}: ${c.color} on ${nameOf(c.bg)} is ${r2(ratio(c.color,c.bg))}:1`); if(!c.mark) tickBad.push(`chip ${i+1} has no ✓ mark`); else if(c.mark!==SAGE_DEEP||ratio(c.mark,c.bg)<3) tickBad.push(`chip ${i+1}: mark ${c.mark} on ${nameOf(c.bg)} is ${r2(ratio(c.mark,c.bg))}:1 (sage-deep ${SAGE_DEEP}, at least 3:1)`); });
  check("the text of every found cell and every found chip is readable on its color (computed colors, at least 4.5:1)",bad.length===0,bad.join("\n   "));
  check("every found chip has a ✓ mark in sage-deep that is readable on its color (at least 3:1)",tickBad.length===0,tickBad.join("\n   "));
  check("a found word's hint pulse and selection classes are not left behind: no cell still has sel or miss at the end",s.cells.every(c=>!hasClass(c.cls,"sel")&&!hasClass(c.cls,"miss")),s.cells.filter(c=>hasClass(c.cls,"sel")||hasClass(c.cls,"miss")).map(c=>c.cls).join("; "));
  check("(the selection check really ran)",sawSelection,"the drag-over of a found cell was never tried");

  // ---- 4. a new puzzle: all colors are gone; the number of a word is its place in the list, not the order it was found in ----
  await p.click("#wsNew"); await p.waitForTimeout(400);
  info=await freshPuzzle(p,4);
  s=await snapPage(p);
  const colored1=s.cells.filter(c=>hasClass(c.cls,"found")||wClass(c.cls).length||c.bg!==CREAM).length+s.chips.filter(c=>hasClass(c.cls,"done")||wClass(c.cls).length||c.bg!==WHITE).length;
  check("a NEW puzzle (after a whole puzzle was colored) starts with no colors: no found cell, no done chip, no w0..w6 class, all cells cream, all chips white",colored1===0,colored1+" colored things; first class names: "+s.cells.filter(c=>hasClass(c.cls,"found")||wClass(c.cls).length).slice(0,3).map(c=>c.cls).join(" | "));
  if(info&&info.chips.length>=3){
   const ci=2, cells=occurrences(info.g,info.chips[ci])[0];
   await drag(p,cells); s=await snapPage(p);
   const keys=new Set(cells.map(([r,c])=>cellKey(r,c)));
   const leaks=s.cells.map((c,k)=>({c,k})).filter(({c,k})=>!keys.has(k)&&(hasClass(c.cls,"found")||wClass(c.cls).length||c.bg!==CREAM)).length;
   const mine=cells.map(([r,c])=>s.cells[cellKey(r,c)]);
   check("in the new puzzle the third word found alone gets color 2 (pink): the color is its place in the list, and no cell of the old puzzle keeps a color",mine.every(c=>c.bg===WS[2]&&hasClass(c.cls,"w2"))&&s.chips[ci].bg===WS[2]&&leaks===0&&s.chips.filter((c,i)=>i!==ci&&c.bg!==WHITE).length===0,`cells ${mine.map(c=>nameOf(c.bg)).join(", ")}; chip ${nameOf(s.chips[ci].bg)}; ${leaks} colored cells outside the word`);
  }
  check("no page errors in the default puzzle part",app.errors.length===0,app.errors.join("|"));
 }catch(e){
  check("the default puzzle part ran without crashing",false,String(e&&e.stack||e));
 }finally{ await app.close(); }

 // =============================================================================================================
 // 3. Shared letters: daisy is the first five letters of daisy chain
 // =============================================================================================================
 const names=["daisy","daisy chain","bank"];
 const app2=await openApp({weak:names,storage:{wqScopeShared:"1",wqScopeSharedValue:"weak"}}); const q=app2.page; q.setDefaultTimeout(10000);
 try{
  await q.click("[data-tab=wordsearch]"); await q.waitForSelector("#wsGrid .ws"); await q.waitForTimeout(300);
  for(const [title,first,second] of [["daisy first, then daisy chain over it","DAISY","DAISYCHAIN"],["daisy chain first, then daisy over its first five letters","DAISYCHAIN","DAISY"]]){
   const info=await freshPuzzle(q,3);
   if(!info||!info.chips.includes("DAISY")||!info.chips.includes("DAISYCHAIN")){ check(`shared letters (${title}): the puzzle has daisy and daisy chain`,false,JSON.stringify(info&&info.chips)); continue; }
   const line=occurrences(info.g,"DAISYCHAIN")[0];
   if(!line){ check(`shared letters (${title}): daisy chain is in the grid`,false,"not found in any line"); continue; }
   const idx={DAISY:info.chips.indexOf("DAISY"),DAISYCHAIN:info.chips.indexOf("DAISYCHAIN")};
   const part=w=>w==="DAISY"?line.slice(0,5):line;
   await drag(q,part(first)); let s=await snapPage(q);
   const shared=line.slice(0,5), rest=line.slice(5);
   const colorOf=(s,[r,c])=>s.cells[cellKey(r,c)];
   const firstN=idx[first]%7, secondN=idx[second]%7;
   const afterFirst=(first==="DAISY"?shared:line).every(x=>colorOf(s,x).bg===WS[firstN]&&hasClass(colorOf(s,x).cls,"w"+firstN));
   check(`shared letters (${title}): the first word found (${first.toLowerCase()}) colors its cells with color ${firstN}`,afterFirst&&hasClass(s.chips[idx[first]].cls,"done"),(first==="DAISY"?shared:line).map(x=>colorOf(s,x).cls+" "+nameOf(colorOf(s,x).bg)).join(" | "));
   await drag(q,part(second)); s=await snapPage(q);
   const sharedOk=shared.every(x=>colorOf(s,x).bg===WS[secondN]&&hasClass(colorOf(s,x).cls,"w"+secondN)&&!hasClass(colorOf(s,x).cls,"w"+firstN));
   const restOk=second==="DAISYCHAIN"?rest.every(x=>colorOf(s,x).bg===WS[secondN]):rest.every(x=>colorOf(s,x).bg===WS[firstN]);
   check(`shared letters (${title}): the five shared letters take the color of the word found LAST (${second.toLowerCase()}, color ${secondN}), and the other letters keep their own`,sharedOk&&restOk,line.map(x=>colorOf(s,x).cls+" "+nameOf(colorOf(s,x).bg)).join(" | "));
   check(`shared letters (${title}): each chip keeps the color of its own word (daisy ${idx.DAISY%7}, daisy chain ${idx.DAISYCHAIN%7})`,s.chips[idx.DAISY].bg===WS[idx.DAISY%7]&&s.chips[idx.DAISYCHAIN].bg===WS[idx.DAISYCHAIN%7]&&hasClass(s.chips[idx.DAISY].cls,"done")&&hasClass(s.chips[idx.DAISYCHAIN].cls,"done"),s.chips.map((c,i)=>`${i}: ${c.cls} ${nameOf(c.bg)}`).join(" | "));
   await q.click("#wsNew"); await q.waitForTimeout(400);
  }
  check("no page errors in the shared-letters part",app2.errors.length===0,app2.errors.join("|"));
 }catch(e){
  check("the shared-letters part ran without crashing",false,String(e&&e.stack||e));
 }finally{ await app2.close(); }
 done();
})().catch(e=>{ check("the word-search colors test itself crashed",false,String(e&&e.stack||e)); done(); });
