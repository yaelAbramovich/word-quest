"use strict";
// Word search (תפזורת), round 1 (owner's list, item 7):
//  (a) the clue #wsHint is an icon-only button in the top bar next to "?" (same row, same height as the list); the old text button #wsHintBtn is gone;
//      the two text buttons (מצב רגיל / תפזורת חדשה) stay, in ONE slim row, 40 px high
//  (b) no text `מצאת!` when a word is found (the colored cells and the colored, ticked chip stay), and no line `מוצגות x מתוך y מילים` anywhere
//  (c) the voice button of a found chip sits in the TOP-LEFT corner of the chip (absolute, small, with a real hit area); the word text is centered in the chip and the button does not touch it
//  (d) when ALL words are found, `מצאת את כל המילים` is a soft banner centered on the board (inside #wsGrid's box, not a full cover), not in a chip or a found cell; a new puzzle removes it
//  (e) the letter J is drawn with a clear hook: the @font-face WqJ (the Lexend J file, unicode-range U+004A only) is first in the grid letters' font stack, so ONLY the J changes
// Everything is done in the real app at 390 px, with real mouse drags (the same way a finger drags over the letters).
const {openApp,check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
const ROOT=path.resolve(__dirname,"..");
const near=(a,b,t)=>Math.abs(a-b)<=t;
const hexToRgb=h=>{ const n=parseInt(h.replace("#",""),16); return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; };
const WS=["#C9F2D9","#CFE3FF","#FFD9E6","#FFE9BD","#E2D6FF","#C9F0F2","#E6F0B8"].map(hexToRgb);
const R=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; },sel);
const overlap=(a,b)=>!!a&&!!b&&Math.min(a.r,b.r)-Math.max(a.l,b.l)>0.5&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0.5;

// ---- the grid and the word list (same approach as tests/wordsearch-colors.test.js) ----
async function gridInfo(p){
 return p.evaluate(()=>{
  const cells=[...document.querySelectorAll("#wsGrid .ws")], g=Array.from({length:10},(_,r)=>Array.from({length:10},(_,c)=>cells[r*10+c].textContent.trim()));
  const chips=[...document.querySelectorAll("#wsList .chip")].map(e=>(e.querySelector("[dir=ltr]")||e).textContent.replace(/[^a-z]/gi,"").toUpperCase());
  return {g,chips};
 });
}
const occurrences=(g,L)=>{
 const out=[];
 for(let r=0;r<10;r++)for(let c=0;c<10;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]]){
  let ok=true; for(let i=0;i<L.length&&ok;i++){ const rr=r+dr*i, cc=c+dc*i; if(rr<0||cc<0||rr>9||cc>9||g[rr][cc]!==L[i]) ok=false; }
  if(ok) out.push(Array.from({length:L.length},(_,i)=>[r+dr*i,c+dc*i]));
 }
 return out;
};
const center=(p,r,c)=>p.evaluate(([r,c])=>{ const q=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).getBoundingClientRect(); return {x:q.left+q.width/2,y:q.top+q.height/2}; },[r,c]);
async function drag(p,cells){
 await p.evaluate(()=>document.getElementById("wsGrid").scrollIntoView({block:"center"})); await p.waitForTimeout(100);
 const a=await center(p,...cells[0]), b=await center(p,...cells[cells.length-1]);
 await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(b.x,b.y,{steps:6}); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(300);
}
async function freshPuzzle(p,need){
 for(let t=0;t<8;t++){ const info=await gridInfo(p); if(info.chips.length>=need) return info; await p.click("#wsNew"); await p.waitForTimeout(250); }
 return null;
}
// the geometry of one chip: the chip, its voice button, and the box of its TEXT (the text nodes outside the button, measured with a Range)
const chipGeom=(p,i)=>p.evaluate(i=>{
 const chip=[...document.querySelectorAll("#wsList .chip")].find(e=>+e.dataset.i===i); if(!chip) return null;   // by the word's own number: found chips move down the list (round 3)
 const box=r=>({l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2});
 const btn=chip.querySelector("button"), tw=document.createTreeWalker(chip,NodeFilter.SHOW_TEXT);
 const rects=[]; for(let n=tw.nextNode();n;n=tw.nextNode()){ if(!n.nodeValue.trim()||(btn&&btn.contains(n))) continue; const rg=document.createRange(); rg.selectNodeContents(n); rects.push(...rg.getClientRects()); }
 let text=null; if(rects.length){ const l=Math.min(...rects.map(r=>r.left)), r=Math.max(...rects.map(r=>r.right)), t=Math.min(...rects.map(r=>r.top)), b=Math.max(...rects.map(r=>r.bottom)); text=box({left:l,right:r,top:t,bottom:b,width:r-l,height:b-t}); }
 const cs=btn?getComputedStyle(btn):null;
 return {chip:box(chip.getBoundingClientRect()),btn:btn?box(btn.getBoundingClientRect()):null,text,cls:chip.className,
  btnInfo:btn?{tag:btn.tagName,type:btn.getAttribute("type"),label:btn.getAttribute("aria-label"),title:btn.getAttribute("title"),text:btn.textContent.trim(),svg:!!btn.querySelector("svg.ic"),pos:cs.position,sw:btn.dataset.sw||null}:null,
  chipText:chip.textContent.replace(/\s+/g," ").trim()};
},i);

(async()=>{
 const app=await openApp(); const p=app.page; p.setDefaultTimeout(8000);
 await p.click("[data-tab=wordsearch]"); await p.waitForSelector("#wsGrid .ws"); await p.waitForTimeout(400);
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });

 // ================= (a) the clue button and the slim row =================
 const bar=await p.evaluate(()=>{ const g=document.querySelector("#view .gbar"); if(!g) return null; const sel=g.querySelector("#scopeSel"), q=g.querySelector(".helpbtn"), h=g.querySelector("#wsHint"); const R=e=>{ const r=e.getBoundingClientRect(); return {t:r.top,h:r.height,w:r.width,l:r.left}; };
  return {has:!!h,sel:R(sel),q:R(q),h:h?R(h):null,text:h?h.textContent.trim():null,svg:h?!!h.querySelector("svg.ic"):false,tag:h?h.tagName:null,cls:h?h.className:null,type:h?h.getAttribute("type"):null,label:h?h.getAttribute("aria-label"):null,title:h?h.getAttribute("title"):null,order:[...g.children].map(e=>e.id||e.className)}; });
 check("A1. #wsHint is in the top bar (.gbar), next to the ? button, as an icon button (.gbtn)",!!bar&&bar.has&&bar.tag==="BUTTON"&&/gbtn/.test(bar.cls)&&bar.order.join()==="scopeSel,helpbtn,wsHint",JSON.stringify(bar));
 check("A2. #wsHint has NO text: only an icon (svg), type=button, aria-label and title `רמז`",!!bar&&bar.text===""&&bar.svg&&bar.type==="button"&&bar.label==="רמז"&&bar.title==="רמז",JSON.stringify(bar&&[bar.text,bar.svg,bar.type,bar.label,bar.title]));
 check("A3. the list, the ? button and #wsHint are on ONE line and exactly the same height (44 px)",!!bar&&bar.h&&near(bar.h.h,bar.sel.h,0.5)&&near(bar.q.h,bar.sel.h,0.5)&&near(bar.sel.h,44,0.5)&&near(bar.h.t,bar.sel.t,0.5)&&near(bar.q.t,bar.sel.t,0.5),JSON.stringify(bar&&[bar.sel,bar.q,bar.h]));
 const old=await p.evaluate(()=>({oldId:!!document.getElementById("wsHintBtn"),textHint:[...document.querySelectorAll("#view button")].filter(b=>/רמז/.test(b.textContent)).map(b=>b.id+":"+b.textContent.trim())}));
 check("A4. the old text button #wsHintBtn is gone: no button with the visible text `רמז`",!old.oldId&&old.textHint.length===0,JSON.stringify(old));
 const row=await p.evaluate(()=>{ const h=document.getElementById("wsHard"), n=document.getElementById("wsNew"); if(!h||!n) return null; const R=e=>{ const r=e.getBoundingClientRect(); return {t:r.top,h:r.height,w:r.width}; }; const rw=h.closest(".tools");
  return {hard:R(h),neu:R(n),hardText:h.textContent.trim(),newText:n.textContent.trim(),same:!!rw&&rw===n.closest(".tools"),kids:rw?rw.children.length:0,rowH:rw?rw.getBoundingClientRect().height:0,rows:document.querySelectorAll("#view .tools").length}; });
 check("A5. `מצב רגיל` and `תפזורת חדשה` keep their text",!!row&&row.hardText==="מצב רגיל"&&/תפזורת חדשה/.test(row.newText),JSON.stringify(row&&[row.hardText,row.newText]));
 check("A6. the two text buttons are in ONE slim row (one .tools row, two buttons, side by side), each exactly 40 px high",!!row&&row.same&&row.kids===2&&row.rows===1&&near(row.hard.h,40,0.5)&&near(row.neu.h,40,0.5)&&near(row.hard.t,row.neu.t,0.5)&&row.rowH<=42,JSON.stringify(row));
 // the clue still works
 const hb=await p.$("#wsHint"); if(hb) await hb.click(); await p.waitForTimeout(150);
 const hinted=await p.evaluate(()=>document.querySelectorAll("#wsGrid .ws.hinted").length);
 check("A7. #wsHint still gives a clue: one cell pulses (class hinted)",hinted===1,String(hinted));

 // ================= (b) found word: no `מצאת!`, no `מוצגות` =================
 const info=await freshPuzzle(p,7);
 check("B0. the puzzle has 7 words to find",!!info&&info.chips.length===7,info?String(info.chips.length):"no puzzle with 7 chips after 8 tries");
 if(!info||info.chips.length<3){ check("the rest could not run (not enough words)",false,"stopped"); await app.close(); return done(); }
 const N=info.chips.length;
 const shown=await p.evaluate(()=>document.body.textContent.includes("מוצגות"));
 check("B1. the text `מוצגות x מתוך y מילים` is nowhere on the page (the pool has more than 7 words, so the old line was shown)",!shown,"found: "+await p.evaluate(()=>{ const t=document.body.textContent, i=t.indexOf("מוצגות"); return i<0?"":t.slice(i,i+30); }));
 check("B2. the page still has #wsNote (the words that did not fit are listed there), it is just empty when all fit",await p.evaluate(()=>!!document.getElementById("wsNote")));

 const first=0, cells0=occurrences(info.g,info.chips[first])[0];
 await drag(p,cells0);
 const texts=[]; for(let k=0;k<3;k++){ texts.push(await p.evaluate(()=>{ const t=document.body.textContent; return {has:t.includes("מצאת!"),els:[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes("מצאת!"))).map(e=>e.className||e.tagName)}; })); await p.waitForTimeout(250); }
 check("B3. after finding a word there is no element and no toast with the text `מצאת!` (checked 3 times in the first 0.7 s)",texts.every(x=>!x.has&&x.els.length===0),JSON.stringify(texts));
 const found=await p.evaluate(([cells,ci])=>{ const out=[]; for(const [r,c] of cells){ const e=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`), cs=getComputedStyle(e); out.push({cls:e.className,bg:cs.backgroundColor}); }
  const chip=[...document.querySelectorAll("#wsList .chip")].find(e=>+e.dataset.i===ci), cs=getComputedStyle(chip), q=getComputedStyle(chip,"::before"); return {cells:out,chip:{cls:chip.className,bg:cs.backgroundColor,tick:(q.content||"").includes("✓")}}; },[cells0,first]);
 check("B4. the found word's cells are still colored (classes found w0, the color of its number)",found.cells.every(c=>/\bfound\b/.test(c.cls)&&/\bw0\b/.test(c.cls)&&c.bg===WS[0]),JSON.stringify(found.cells.slice(0,2)));
 check("B5. the found word's chip is still colored and ticked (done w0, fill of color 0, a ✓ mark)",/\bdone\b/.test(found.chip.cls)&&/\bw0\b/.test(found.chip.cls)&&found.chip.bg===WS[0]&&found.chip.tick,JSON.stringify(found.chip));

 // ================= (c) the voice button of the chip =================
 const g0=await chipGeom(p,first);
 check("C1. the found chip has ONE icon-only voice button: type=button, svg icon, no text, aria-label `השמעה`",!!g0&&!!g0.btnInfo&&g0.btnInfo.tag==="BUTTON"&&g0.btnInfo.type==="button"&&g0.btnInfo.svg&&g0.btnInfo.text===""&&g0.btnInfo.label==="השמעה",JSON.stringify(g0&&g0.btnInfo));
 const vb=await p.$("#wsList .chip.done button"); if(vb) await vb.click(); await p.waitForTimeout(150);
 const said1=await p.evaluate(()=>window.__said.length);
 check("C2. the voice button speaks the word (it reaches the sound code)",said1>=1,String(said1));
 // after all the words are found, every chip is measured
 const order=[...Array(N).keys()].slice(1);
 for(const ci of order){ const occ=occurrences(info.g,info.chips[ci]); if(occ.length) await drag(p,occ[0]); }
 await p.waitForTimeout(700);
 const all=[]; for(let i=0;i<N;i++) all.push(await chipGeom(p,i));
 const bad={corner:[],abs:[],size:[],center:[],touch:[],full:[]};
 all.forEach((g,i)=>{ const w=info.chips[i]; if(!g||!g.btn||!g.text){ const m=w+": no voice button in the chip"; for(const k of Object.keys(bad)) bad[k].push(m); return; }
  const dx=g.btn.l-g.chip.l, dy=g.btn.t-g.chip.t;
  if(!(dx>=-1&&dx<=14&&dy>=-1&&dy<=14)) bad.corner.push(`${w}: button starts ${dx.toFixed(1)} px right and ${dy.toFixed(1)} px below the chip's top-left corner`);
  if(g.btnInfo.pos!=="absolute") bad.abs.push(`${w}: position ${g.btnInfo.pos}`);
  if(g.btn.w<24||g.btn.h<24) bad.size.push(`${w}: button ${g.btn.w.toFixed(1)} x ${g.btn.h.toFixed(1)}`);
  if(!near(g.text.cx,g.chip.cx,3)) bad.center.push(`${w}: text center ${g.text.cx.toFixed(1)}, chip center ${g.chip.cx.toFixed(1)}`);
  if(overlap(g.btn,g.text)) bad.touch.push(`${w}: button ${JSON.stringify([g.btn.l,g.btn.t,g.btn.r,g.btn.b].map(Math.round))} touches text ${JSON.stringify([g.text.l,g.text.t,g.text.r,g.text.b].map(Math.round))}`);
  if(g.text.l<g.chip.l||g.text.r>g.chip.r) bad.full.push(`${w}: text sticks out of the chip`); });
 check(`C3. in all ${N} found chips the voice button is in the TOP-LEFT corner (its corner within 14 px of the chip's corner)`,bad.corner.length===0,bad.corner.join("\n   "));
 check(`C4. the voice button is absolutely placed (it takes no room in the line, so it cannot push the word)`,bad.abs.length===0,bad.abs.join("\n   "));
 check(`C5. the voice button is small but has a real hit area (at least 24 x 24 px)`,bad.size.length===0,bad.size.join("\n   "));
 check(`C6. the word text is centered in the chip (center within 3 px of the chip's center) and stays inside the chip`,bad.center.length===0&&bad.full.length===0,bad.center.concat(bad.full).join("\n   "));
 check(`C7. the voice button's box does not touch the text's box`,bad.touch.length===0,bad.touch.join("\n   "));
 const chipTexts=all.map(g=>g&&g.chipText);
 check("C8. the chip texts are unchanged: `word — translation`",chipTexts.every((t,i)=>t&&t.includes(" — ")&&t.toUpperCase().replace(/[^A-Z]/g,"").startsWith(info.chips[i])),JSON.stringify(chipTexts));

 // ================= (d) all words found: the banner on the board =================
 const win=await p.evaluate(()=>{
  const MSG="מצאת את כל המילים", box=e=>{ const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  const els=[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes(MSG)));
  const g=box(document.getElementById("wsGrid")), b=els[0];
  const cells=[...document.querySelectorAll("#wsGrid .ws")].map(e=>box(e));
  const out={n:els.length,grid:g,old:document.body.textContent.includes("כל המילים נמצאו"),celeMsg:document.querySelectorAll(".cele .msg").length,wsInfoHas:(document.getElementById("wsInfo")||{textContent:""}).textContent.includes("המילים")};
  if(b){ const bb=box(b); Object.assign(out,{b:bb,cls:b.className,role:b.getAttribute("role"),inChip:!!b.closest(".chip"),inCell:!!b.closest(".ws"),inFoundCell:!!b.closest(".ws.found"),inCele:!!b.closest(".cele"),inInfo:!!b.closest("#wsInfo"),
   inGridBox:!!b.closest("#wsGrid")||true,hiddenCells:cells.filter(c=>!(Math.min(c.r,bb.r)-Math.max(c.l,bb.l)>0.5&&Math.min(c.b,bb.b)-Math.max(c.t,bb.t)>0.5)).length,
   chipHit:[...document.querySelectorAll("#wsList .chip")].some(c=>{ const r=box(c); return Math.min(r.r,bb.r)-Math.max(r.l,bb.l)>0.5&&Math.min(r.b,bb.b)-Math.max(r.t,bb.t)>0.5; }),
   opacity:getComputedStyle(b).opacity,vis:getComputedStyle(b).visibility,bg:getComputedStyle(b).backgroundColor}); }
  return out; });
 check("D1. after the last word the message `מצאת את כל המילים` is shown exactly once",win.n===1,"elements with the text: "+win.n);
 check("D2. there is no second finish message: no `כל המילים נמצאו` line under the list and no centered message card (.cele .msg)",!win.old&&win.celeMsg===0,JSON.stringify([win.old,win.celeMsg]));
 const inside=!!win.b&&win.b.l>=win.grid.l-1&&win.b.r<=win.grid.r+1&&win.b.t>=win.grid.t-1&&win.b.b<=win.grid.b+1;
 check("D3. the banner is inside the grid's box (#wsGrid)",inside,JSON.stringify([win.b,win.grid]));
 check("D4. the banner is centered on the grid (center within 3 px in both directions)",!!win.b&&near(win.b.cx,win.grid.cx,3)&&near(win.b.cy,win.grid.cy,3),JSON.stringify([win.b&&[win.b.cx,win.b.cy],[win.grid.cx,win.grid.cy]]));
 check("D5. the banner is NOT in a chip, not in a letter cell (.ws, found or not), not in the word card, not over any chip",!!win.b&&!win.inChip&&!win.inCell&&!win.inFoundCell&&!win.inInfo&&!win.chipHit,JSON.stringify([win.inChip,win.inCell,win.inFoundCell,win.inInfo,win.chipHit]));
 check("D6. the grid stays readable: the banner is a band, not a cover (its height is less than half of the grid's, and at least 60 of the 100 cells are not touched by it)",!!win.b&&win.b.h<win.grid.h/2&&win.hiddenCells>=60,JSON.stringify([win.b&&win.b.h,win.grid.h,win.hiddenCells]));
 check("D7. the banner is visible (opacity 1, visible) and is a status message for screen readers (role=status)",!!win.b&&win.opacity==="1"&&win.vis==="visible"&&win.role==="status",JSON.stringify([win.opacity,win.vis,win.role]));
 const stillColored=await p.evaluate(()=>({found:document.querySelectorAll("#wsGrid .ws.found").length,done:document.querySelectorAll("#wsList .chip.done").length}));
 check("D8. the found words keep their colors under the banner (found cells and done chips are all still there)",stillColored.found>=9&&stillColored.done===N,JSON.stringify(stillColored));
 await p.waitForTimeout(2200);
 const later=await p.evaluate(()=>({n:[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes("מצאת את כל המילים"))).length,cele:document.querySelectorAll(".cele").length}));
 check("D9. after the confetti is gone the banner is still on the board (until a new puzzle)",later.n===1&&later.cele===0,JSON.stringify(later));
 await p.click("#wsNew"); await p.waitForTimeout(400);
 const after=await p.evaluate(()=>({n:[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes("מצאת את כל המילים"))).length,cells:document.querySelectorAll("#wsGrid .ws").length,found:document.querySelectorAll("#wsGrid .ws.found").length,cls:document.querySelectorAll(".wswin,.wsbanner").length}));
 check("D10. a new puzzle removes the banner (no element with the message), and the new grid has 100 plain cells",after.n===0&&after.cells===100&&after.found===0,JSON.stringify(after));

 // ================= (e) the letter J =================
 const face=await p.evaluate(()=>{ const f=[...document.fonts].filter(f=>f.family.replace(/["']/g,"")==="WqJ"); return f.map(x=>({range:x.unicodeRange,weight:x.weight,style:x.style})); });
 const css=fs.readFileSync(path.join(ROOT,"style.css"),"utf8");
 const rule=(css.match(/@font-face\s*\{[^}]*font-family:\s*["']?WqJ["']?[^}]*\}/i)||[""])[0];
 check("E1. style.css has an @font-face WqJ that uses the Lexend J file brand/fonts/lexend-j.woff2 and covers ONLY the letter J (unicode-range:U+004A)",/lexend-j\.woff2/.test(rule)&&/unicode-range:\s*U\+004A\s*(;|\})/i.test(rule),rule||"no @font-face WqJ in style.css");
 check("E2. the browser knows exactly one WqJ face and its range is the letter J only (U+4A)",face.length===1&&/^U\+0*4A$/i.test(face[0].range.trim()),JSON.stringify(face));
 const stack=await p.evaluate(()=>{ const c=getComputedStyle(document.querySelector("#wsGrid .ws")); return {fam:c.fontFamily,weight:c.fontWeight,size:c.fontSize}; });
 check("E3. the grid letters' font stack starts with WqJ and then Rubik (so only the J is taken from the J font)",/^"?WqJ"?,\s*"?Rubik"?/.test(stack.fam),JSON.stringify(stack));
 check("E4. the grid letters keep weight 600 and the size of today (clamp(14px, 4.4vw, 19px) = 17.16 px at 390 px)",stack.weight==="600"&&near(parseFloat(stack.size),17.16,0.1),JSON.stringify(stack));
 const sizes=await p.evaluate(()=>[...document.querySelectorAll("#wsGrid .ws")].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.width*10)/10,Math.round(r.height*10)/10]; }));
 check("E5. all 100 cells are the same square size (the J font did not change a cell size)",sizes.length===100&&sizes.every(s=>near(s[0],sizes[0][0],0.5)&&near(s[1],sizes[0][0],0.5))&&sizes[0][0]>=28,JSON.stringify(sizes[0])+" of "+sizes.length);
 // which font really draws a cell (Chrome's own answer): the J cell is drawn with Lexend, every other letter with Rubik
 await p.evaluate(()=>{ const c=[...document.querySelectorAll("#wsGrid .ws")]; "JHIL".split("").forEach((ch,i)=>{ c[i].textContent=ch; }); });
 await p.evaluate(()=>document.fonts.load("600 20px WqJ","J")); await p.waitForTimeout(300);
 const cdp=await p.context().newCDPSession(p); await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
 const doc=await cdp.send("DOM.getDocument",{depth:-1});
 const fontsOf=async n=>{ const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:doc.root.nodeId,selector:`#wsGrid .ws:nth-child(${n})`}); const r=await cdp.send("CSS.getPlatformFontsForNode",{nodeId}); return r.fonts.map(f=>f.familyName+"/"+(f.isCustomFont?"web":"system")); };
 const fJ=await fontsOf(1), fH=await fontsOf(2), fI=await fontsOf(3), fL=await fontsOf(4);
 check("E6. the letter J is drawn with the Lexend J (the WqJ face), not with Rubik",fJ.length>0&&fJ.every(f=>/lexend/i.test(f)),JSON.stringify(fJ));
 check("E7. the other letters (H, I, L) are still drawn with Rubik only (nothing else changed)",[fH,fI,fL].every(f=>f.length>0&&f.every(x=>/rubik/i.test(x))),JSON.stringify([fH,fI,fL]));
 // how the J looks: a pixel check of the real cell at 3x (a new page, because the page's own pixel ratio is 1)
 const ctx=await p.context().browser().newContext({viewport:{width:390,height:800},deviceScaleFactor:3});
 const q=await ctx.newPage(); await q.addInitScript(()=>{ if(!localStorage.getItem("__s")){ localStorage.setItem("__s","1"); localStorage.setItem("wqPack","legacy"); } });
 await q.goto(p.url()); await q.click("[data-tab=wordsearch]"); await q.waitForSelector("#wsGrid .ws"); await q.waitForTimeout(300);
 await q.evaluate(()=>{ const c=[...document.querySelectorAll("#wsGrid .ws")]; c[0].textContent="J"; c[1].textContent="I"; });
 await q.evaluate(()=>document.fonts.load("600 20px WqJ","J")); await q.evaluate(()=>document.fonts.ready); await q.waitForTimeout(300);
 const metric=async n=>{ const buf=await q.locator(`#wsGrid .ws:nth-child(${n})`).screenshot();
  return q.evaluate(async b64=>{ const img=new Image(); img.src="data:image/png;base64,"+b64; await img.decode(); const c=document.createElement("canvas"); c.width=img.width; c.height=img.height; const x=c.getContext("2d"); x.drawImage(img,0,0);
   const d=x.getImageData(0,0,c.width,c.height).data, W=c.width, H=c.height, ink=(i,j)=>{ const k=(j*W+i)*4; return d[k]<140&&d[k+1]<140&&d[k+2]<150; };
   let y0=H,y1=-1; for(let j=0;j<H;j++)for(let i=0;i<W;i++) if(ink(i,j)){ y0=Math.min(y0,j); y1=Math.max(y1,j); }
   if(y1<0) return null; const gh=y1-y0+1, left=j=>{ for(let i=0;i<W;i++) if(ink(i,j)) return i; return null; };
   const stem=left(Math.round(y0+gh*0.45)); let bl=W; for(let j=Math.round(y0+gh*0.7);j<=y1;j++){ const l=left(j); if(l!==null) bl=Math.min(bl,l); }
   return {W,gh,hook:(stem-bl)/gh}; },buf.toString("base64")); };
 const mJ=await metric(1), mI=await metric(2); await ctx.close();
 check("E8. rendered at 3x, the J has a visible hook (its bottom reaches left of its stem by at least 30% of the letter's height) and the I has none",!!mJ&&!!mI&&mJ.W>=90&&mJ.hook>=0.3&&mI.hook<=0.05,JSON.stringify([mJ,mI]));

 // the J key of the keyboard (hangman and crossword share it) uses the same rule (one line of CSS), so its J has the same clear hook
 await p.click("[data-tab=hangman]"); await p.waitForSelector("#view .key[data-k=J]");
 const keyJ=await p.evaluate(()=>{ const k=document.querySelector("#view .key[data-k=J]"), o=document.querySelector("#view .key[data-k=H]"), c=getComputedStyle(k); return {fam:c.fontFamily,weight:c.fontWeight,size:c.fontSize,w:k.getBoundingClientRect().width,hw:o.getBoundingClientRect().width,famH:getComputedStyle(o).fontFamily}; });
 check("E9. the J key of the hangman keyboard uses the same stack (WqJ, Rubik): the J has the clear hook there too; the key keeps its size and weight",/^"?WqJ"?,\s*"?Rubik"?/.test(keyJ.fam)&&keyJ.fam===keyJ.famH&&near(keyJ.w,keyJ.hw,0.5)&&keyJ.weight==="600",JSON.stringify(keyJ));
 await p.click("[data-tab=crossword]"); await p.waitForSelector("#view .key[data-k=J]");
 const cxKey=await p.evaluate(()=>({fam:getComputedStyle(document.querySelector("#view .key[data-k=J]")).fontFamily,cell:getComputedStyle(document.querySelector("#view .cx:not(.off)")).fontFamily}));
 check("E10. the J key of the crossword keyboard uses the same stack (WqJ, Rubik); round 1 (crossword): the crossword's own grid letters use it too (see tests/crossword-ux.test.js F1 to F3)",/^"?WqJ"?,\s*"?Rubik"?/.test(cxKey.fam)&&/^"?WqJ"?,\s*"?Rubik"?/.test(cxKey.cell),JSON.stringify(cxKey));
 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the word-search UX test itself crashed",false,String(e&&e.stack||e)); done(); });
