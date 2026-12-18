"use strict";
// Crossword (תשבץ), round 1 (owner's list, item 8):
//  (a) the clue #cwHint and the show-the-word button #cwReveal are ICON-ONLY buttons in the top bar (.gbar) next to "?", the same height as the list (44 px),
//      #cwReveal right next to #cwHint; both keep the old words in aria-label; the old text buttons are gone; the one text button `תשבץ חדש` is in ONE slim row (40 px)
//  (b) the line `מוצגות x מתוך y מילים` is nowhere on the page
//  (c) when ALL words are filled, `מצאת את כל המילים` is a soft banner centered on the board (inside the grid's box, smaller than the grid), not in the clue list
//      and not in the result line; a new puzzle removes it
//  (d) the grid letters use the same J font rule as the word search: font stack WqJ, Rubik (only the J changes)
//  the two buttons still work: the clue reveals a letter; the reveal button fills the whole selected word with the right letters and counts as "not known"
// Everything is done in the real app at 390 px.
const {openApp,check,done}=require("./helpers");
const near=(a,b,t)=>typeof a==="number"&&Math.abs(a-b)<=t;

const MSG="מצאת את כל המילים";
// every element whose OWN text contains the message
const msgCount=p=>p.evaluate(m=>[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes(m))).length,MSG);
// the word that is selected now (English text, its letters), and its cells in the order of the word (a word runs right or down, so sorting by row then column is the word's order)
const selected=p=>p.evaluate(()=>{
 const li=document.querySelector("#cwLists li.cur"); if(!li) return null;
 const own=e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").trim();
 const cells=[...document.querySelectorAll("#cwGrid .cx.in")].map(e=>({r:+e.dataset.r,c:+e.dataset.c,t:own(e),cls:e.className})).sort((a,b)=>a.r-b.r||a.c-b.c);
 const w=allWords.find(x=>x.w===li.dataset.en);
 return {en:li.dataset.en,L:[...letters(w)],cells,solvedLis:document.querySelectorAll("#cwLists li.done").length,total:document.querySelectorAll("#cwLists li").length};
});
const cellState=(p,cells)=>p.evaluate(cs=>cs.map(({r,c})=>{ const e=document.querySelector(`#cwGrid .cx[data-r="${r}"][data-c="${c}"]`); return {t:[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").trim(),cls:e.className}; }),cells);
const stats=(p,en)=>p.evaluate(en=>({stats:JSON.stringify(S.stats[en]||[]),h:(S.totals[en]||{h:0}).h,s:(S.totals[en]||{s:0}).s,m:(S.totals[en]||{m:0}).m,mist:S.mistakes[en]||0,learned:S.learned.has(en)}),en);

(async()=>{
 const app=await openApp(); const p=app.page; p.setDefaultTimeout(8000);
 await p.click("[data-tab=crossword]"); await p.waitForSelector("#cwGrid .cx:not(.off)"); await p.waitForTimeout(300);

 // ================= (a) the top bar and the slim row =================
 const bar=await p.evaluate(()=>{
  const g=document.querySelector("#view .gbar"); if(!g) return null;
  const R=e=>{ const r=e.getBoundingClientRect(); return {t:r.top,b:r.bottom,h:r.height,w:r.width,l:r.left,r:r.right}; };
  const sel=g.querySelector("#scopeSel"), q=g.querySelector(".helpbtn"), h=g.querySelector("#cwHint"), v=g.querySelector("#cwReveal"), nw=g.querySelector("#cwNew");
  const info=e=>e?{tag:e.tagName,cls:e.className,type:e.getAttribute("type"),label:e.getAttribute("aria-label"),title:e.getAttribute("title"),text:e.textContent.trim(),svg:!!e.querySelector("svg.ic"),box:R(e)}:null;
  return {sel:R(sel),q:R(q),hint:info(h),reveal:info(v),neu:info(nw),newAfterReveal:!!v&&!!nw&&v.nextElementSibling===nw,order:[...g.children].map(e=>e.id||e.className),
   adjacent:!!h&&!!v&&(h.nextElementSibling===v),oldIds:["cwHintBtn","cwRevealBtn"].filter(i=>document.getElementById(i)).length};
 });
 check("A1. #cwHint, #cwReveal and #cwNew are in the top bar (.gbar) as icon buttons (.gbtn): the row is the list, ?, #cwHint, #cwReveal, #cwNew (round 2: the new-puzzle button joined the others)",!!bar&&!!bar.hint&&!!bar.reveal&&!!bar.neu&&bar.hint.tag==="BUTTON"&&bar.reveal.tag==="BUTTON"&&bar.neu.tag==="BUTTON"&&/gbtn/.test(bar.hint.cls)&&/gbtn/.test(bar.reveal.cls)&&/gbtn/.test(bar.neu.cls)&&bar.order.join()==="scopeSel,helpbtn,cwHint,cwReveal,cwNew",JSON.stringify(bar&&[bar.order,bar.hint&&bar.hint.cls,bar.reveal&&bar.reveal.cls,bar.neu&&bar.neu.cls]));
 check("A2. all three have NO visible text: only an svg icon, type=button, and the words in aria-label and title (`רמז`, `חשיפת מילה`, `תשבץ חדש`)",!!bar&&!!bar.hint&&!!bar.reveal&&!!bar.neu&&[bar.hint,bar.reveal,bar.neu].every(b=>b.text===""&&b.svg&&b.type==="button")&&bar.hint.label==="רמז"&&bar.hint.title==="רמז"&&bar.reveal.label==="חשיפת מילה"&&bar.reveal.title==="חשיפת מילה"&&bar.neu.label==="תשבץ חדש"&&bar.neu.title==="תשבץ חדש",JSON.stringify(bar&&[bar.hint,bar.reveal,bar.neu]));
 check("A3. the list, ?, #cwHint, #cwReveal and #cwNew are on ONE line and exactly the same height (44 px)",!!bar&&!!bar.hint&&!!bar.reveal&&!!bar.neu&&[bar.q,bar.hint.box,bar.reveal.box,bar.neu.box].every(b=>near(b.h,bar.sel.h,0.5)&&near(b.t,bar.sel.t,0.5))&&near(bar.sel.h,44,0.5),JSON.stringify(bar&&[bar.sel,bar.q,bar.hint&&bar.hint.box,bar.reveal&&bar.reveal.box,bar.neu&&bar.neu.box]));
 check("A4. #cwReveal is right next to #cwHint and #cwNew is right next to #cwReveal: each the next element in the row, with the 8 px gap and no other item between",!!bar&&bar.adjacent&&bar.newAfterReveal&&near(Math.abs(bar.hint.box.l-bar.reveal.box.r),8,0.6)&&near(Math.abs(bar.reveal.box.l-bar.neu.box.r),8,0.6)&&near(bar.hint.box.w,44,0.5)&&near(bar.reveal.box.w,44,0.5)&&near(bar.neu.box.w,44,0.5),JSON.stringify(bar&&[bar.adjacent,bar.newAfterReveal,bar.hint&&bar.hint.box,bar.reveal&&bar.reveal.box,bar.neu&&bar.neu.box]));
 check("A5. #cwHint, #cwReveal and #cwNew stay on the screen at 390 px (nothing cut off on either side) and the list keeps at least 100 px",!!bar&&!!bar.hint&&!!bar.reveal&&!!bar.neu&&[bar.hint.box,bar.reveal.box,bar.neu.box,bar.sel].every(b=>b.l>=0&&b.r<=390)&&bar.sel.w>=100,JSON.stringify(bar&&[bar.sel,bar.hint&&bar.hint.box,bar.reveal&&bar.reveal.box,bar.neu&&bar.neu.box]));
 const txt=await p.evaluate(()=>({btns:[...document.querySelectorAll("#view button")].filter(b=>/רמז|גלי מילה|חשיפת מילה/.test(b.textContent)).map(b=>b.id+":"+b.textContent.trim()),
  tools:document.querySelectorAll("#view .tools").length,oldIds:["cwHintBtn","cwRevealBtn"].filter(i=>document.getElementById(i))}));
 check("A6. the old text buttons `רמז` and `גלי מילה` (and their new names) are gone: no button in the screen has that visible text",txt.btns.length===0&&txt.oldIds.length===0,JSON.stringify(txt));
 const row=await p.evaluate(()=>({tools:document.querySelectorAll("#view .tools").length,newInBar:!!document.querySelector("#view .gbar #cwNew"),newText:(document.getElementById("cwNew")||{textContent:"?"}).textContent.trim()}));
 check("A7. round 2: `תשבץ חדש` has no text any more (icon only) and sits in the top bar",row.newInBar&&row.newText==="",JSON.stringify(row));
 check("A8. round 2: the old slim row of the new-puzzle button is gone (no .tools row in the crossword screen)",row.tools===0,JSON.stringify(row));

 // ================= (b) no `מוצגות x מתוך y מילים` =================
 const pool=await p.evaluate(()=>({n:poolFor("crossword").length,li:document.querySelectorAll("#cwLists li").length}));
 check("B0. the pool is bigger than one puzzle (more than 9 words), so the old line would be shown",pool.n>9&&pool.li<=9,JSON.stringify(pool));
 let shown=await p.evaluate(()=>document.body.textContent.includes("מוצגות"));
 check("B1. the text `מוצגות x מתוך y מילים` is nowhere on the page",!shown,"found: "+await p.evaluate(()=>{ const t=document.body.textContent, i=t.indexOf("מוצגות"); return i<0?"":t.slice(i,i+30); }));
 await p.click("#cwNew"); await p.waitForTimeout(150);
 shown=await p.evaluate(()=>document.body.textContent.includes("מוצגות"));
 check("B2. ... also after a new puzzle",!shown);
 check("B3. the page still has #cwNote (the words that did not fit are listed there); with a big pool it holds no `מתוך` line",await p.evaluate(()=>{ const n=document.getElementById("cwNote"); return !!n&&!/מתוך/.test(n.textContent); }));

 // ================= the clue still works =================
 await p.click("#cwNew"); await p.waitForTimeout(150);
 const s0=await selected(p), st0=await stats(p,s0.en);
 await p.click("#cwHint"); await p.waitForTimeout(150);
 const afterHint=await cellState(p,s0.cells);
 const hinted=afterHint.map((c,i)=>({i,c})).filter(x=>/hintd|ok/.test(x.c.cls));
 check("C1. #cwHint reveals ONE letter of the selected word: one more cell is filled, with the right letter, and it looks like a hinted cell",s0.cells.every(c=>c.t==="")&&hinted.length===1&&hinted[0].i===0&&afterHint[0].t===s0.L[0],JSON.stringify({before:s0.cells.map(c=>c.t),after:afterHint.map(c=>c.t+":"+c.cls),L:s0.L}));
 const st1=await stats(p,s0.en);
 check("C2. one clue alone records nothing yet in the word's statistics (it counts when the word is completed)",st1.stats===st0.stats&&st1.h===st0.h&&st1.mist===st0.mist,JSON.stringify([st0,st1]));
 await p.click("#cwHint"); await p.waitForTimeout(100);
 const afterHint2=await cellState(p,s0.cells);
 check("C3. a second press reveals the next letter",afterHint2.filter(c=>c.t!=="").length===2&&afterHint2[1].t===s0.L[1],JSON.stringify(afterHint2.map(c=>c.t)));

 // ================= the reveal button =================
 await p.click("#cwNew"); await p.waitForTimeout(150);
 const r0=await selected(p), rs0=await stats(p,r0.en);
 await p.click("#cwReveal"); await p.waitForTimeout(250);
 const rAfter=await cellState(p,r0.cells), rs1=await stats(p,r0.en);
 const liDone=await p.evaluate(en=>{ const li=document.querySelector(`#cwLists li[data-en="${en}"]`); return {cls:li.className,text:li.textContent}; },r0.en);
 check("D1. #cwReveal fills the WHOLE selected word with the right letters (every cell of the word has its letter and is locked: class ok)",rAfter.length===r0.L.length&&rAfter.every((c,i)=>c.t===r0.L[i]&&/\bok\b/.test(c.cls)),JSON.stringify({L:r0.L,after:rAfter.map(c=>c.t+":"+c.cls)}));
 check("D2. the word is marked done in the list (class done, the English word shown)",/\bdone\b/.test(liDone.cls)&&liDone.text.includes(r0.en),JSON.stringify(liDone));
 check("D3. it counts as NOT known, exactly like the old button: one more `help` in the totals, one wrong entry [0, today] in the stats, one more mistake, and the word is not marked learned",rs1.h===rs0.h+1&&rs1.s===rs0.s&&rs1.m===rs0.m&&rs1.mist===rs0.mist+1&&rs1.learned===rs0.learned&&JSON.parse(rs1.stats).length===JSON.parse(rs0.stats).length+1&&JSON.parse(rs1.stats).slice(-1)[0][0]===0,JSON.stringify([rs0,rs1]));
 const nextSel=await selected(p);
 check("D4. after the reveal the selection moves on to another, unsolved word",!!nextSel&&nextSel.en!==r0.en&&nextSel.solvedLis===1,JSON.stringify(nextSel&&[nextSel.en,nextSel.solvedLis]));

 // ================= (c) all words filled: the banner on the board =================
 await p.click("#cwNew"); await p.waitForTimeout(150);
 const total=(await selected(p)).total;
 check("E0. no finish message while the puzzle is not finished",(await msgCount(p))===0);
 for(let i=0;i<total+2;i++){ const done_=await p.evaluate(()=>document.querySelectorAll("#cwLists li:not(.done)").length===0); if(done_) break; await p.click("#cwReveal"); await p.waitForTimeout(120); }
 await p.waitForTimeout(500);
 const win=await p.evaluate(m=>{
  const box=e=>{ const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  const els=[...document.querySelectorAll("body *")].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes(m)));
  const g=box(document.getElementById("cwGrid")), b=els[0];
  const cells=[...document.querySelectorAll("#cwGrid .cx:not(.off)")].map(e=>box(e));
  const out={n:els.length,grid:g,rows:+document.getElementById("cwGrid").style.getPropertyValue("--n")||0,
   oldMsg:/התשבץ הושלם|פתרת את כל התשבץ/.test(document.body.textContent),celeMsg:document.querySelectorAll(".cele .msg").length,rain:document.querySelectorAll(".cele .rain").length,
   unsolved:document.querySelectorAll("#cwLists li:not(.done)").length,lis:document.querySelectorAll("#cwLists li").length,
   hiddenLetters:[...document.querySelectorAll("#cwGrid .cx:not(.off)")].filter(e=>/[A-Z]/.test(e.textContent)).length,cellsN:cells.length};
  if(b){ const bb=box(b); Object.assign(out,{b:bb,cls:b.className,role:b.getAttribute("role"),
   inList:!!b.closest("#cwLists"),inLi:!!b.closest("li"),inInfo:!!b.closest("#cwInfo"),inRes:!!b.closest(".cwres,.cwdet"),inClue:!!b.closest("#cwClue"),inCele:!!b.closest(".cele"),inCell:!!b.closest(".cx"),
   inWrap:!!b.closest(".cwwrap"),
   covered:cells.filter(c=>Math.min(c.r,bb.r)-Math.max(c.l,bb.l)>0.5&&Math.min(c.b,bb.b)-Math.max(c.t,bb.t)>0.5).length,
   liHit:[...document.querySelectorAll("#cwLists li")].some(c=>{ const r=box(c); return Math.min(r.r,bb.r)-Math.max(r.l,bb.l)>0.5&&Math.min(r.b,bb.b)-Math.max(r.t,bb.t)>0.5; }),
   opacity:getComputedStyle(b).opacity,vis:getComputedStyle(b).visibility}); }
  return out; },MSG);
 check("E1. every word is filled (the list has no open word)",win.unsolved===0&&win.lis>=4,JSON.stringify([win.unsolved,win.lis]));
 check("E2. the message `מצאת את כל המילים` is shown exactly once",win.n===1,"elements with the text: "+win.n);
 check("E3. there is no second finish message: no `התשבץ הושלם` line, no `פתרת את כל התשבץ` and no centered message card (.cele .msg); the confetti rain is still drawn",!win.oldMsg&&win.celeMsg===0&&win.rain===1,JSON.stringify([win.oldMsg,win.celeMsg,win.rain]));
 const inside=!!win.b&&win.b.l>=win.grid.l-1&&win.b.r<=win.grid.r+1&&win.b.t>=win.grid.t-1&&win.b.b<=win.grid.b+1;
 check("E4. the banner is inside the grid's box (#cwGrid)",inside,JSON.stringify([win.b,win.grid]));
 check("E5. the banner is centered on the board (center within 3 px in both directions)",!!win.b&&near(win.b.cx,win.grid.cx,3)&&near(win.b.cy,win.grid.cy,3),JSON.stringify([win.b&&[win.b.cx,win.b.cy],[win.grid.cx,win.grid.cy]]));
 check("E6. the banner is NOT in the clue list (#cwLists, a list row), not in the result line, not in the clue line, not in a grid cell, and not over any list row",!!win.b&&!win.inList&&!win.inLi&&!win.inInfo&&!win.inRes&&!win.inClue&&!win.inCell&&!win.liHit,JSON.stringify([win.inList,win.inLi,win.inInfo,win.inRes,win.inClue,win.inCell,win.liHit]));
 check("E7. the banner is smaller than the grid and the grid stays readable (its height is less than half of the grid's; most letter cells are not touched by it)",!!win.b&&win.b.h<win.grid.h/2&&win.covered<win.cellsN/2&&win.b.w<=win.grid.w,JSON.stringify([win.b&&[win.b.h,win.b.w],win.grid&&[win.grid.h,win.grid.w],win.covered,win.cellsN]));
 check("E8. the banner is visible (opacity 1, visible) and is a status message for screen readers (role=status)",!!win.b&&win.opacity==="1"&&win.vis==="visible"&&win.role==="status",JSON.stringify([win.opacity,win.vis,win.role]));
 check("E9. the letters of the solved board are all still there under and around the banner",win.hiddenLetters===win.cellsN&&win.cellsN>=8,JSON.stringify([win.hiddenLetters,win.cellsN]));
 await p.waitForTimeout(2200);
 const later=await p.evaluate(()=>({cele:document.querySelectorAll(".cele").length}));
 check("E10. after the confetti is gone the banner is still on the board (until a new puzzle)",(await msgCount(p))===1&&later.cele===0,JSON.stringify(later));
 // typing after the end does nothing and does not remove the banner
 await p.keyboard.press("A"); await p.waitForTimeout(100);
 check("E11. typing after the end keeps the banner",(await msgCount(p))===1);
 await p.click("#cwNew"); await p.waitForTimeout(300);
 const after=await p.evaluate(()=>({done:document.querySelectorAll("#cwLists li.done").length,li:document.querySelectorAll("#cwLists li").length,cls:document.querySelectorAll(".cwwin").length,filled:[...document.querySelectorAll("#cwGrid .cx:not(.off)")].filter(e=>/[A-Z]/.test(e.textContent)).length}));
 check("E12. a new puzzle removes the banner (no element with the message), and the new board is empty and unsolved",(await msgCount(p))===0&&after.cls===0&&after.done===0&&after.li>=4&&after.filled===0,JSON.stringify(after));
 // a second finish after a new puzzle shows the banner again, exactly once
 for(let i=0;i<20;i++){ if(await p.evaluate(()=>document.querySelectorAll("#cwLists li:not(.done)").length===0)) break; await p.click("#cwReveal"); await p.waitForTimeout(100); }
 await p.waitForTimeout(300);
 check("E13. finishing the next puzzle shows the banner again, exactly once",(await msgCount(p))===1);

 // ================= (d) the letter J: the same font stack as the word search =================
 await p.click("#cwNew"); await p.waitForTimeout(200);
 const stack=await p.evaluate(()=>{ const grid=document.getElementById("cwGrid"), c=getComputedStyle(grid.querySelector(".cx:not(.off)")), cols=getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  return {fam:c.fontFamily,weight:c.fontWeight,size:parseFloat(c.fontSize),cols}; });
 check("F1. the grid letters' font stack starts with WqJ and then Rubik (so only the J is taken from the J font)",/^"?WqJ"?,\s*"?Rubik"?/.test(stack.fam),JSON.stringify(stack));
 const want=Math.min(20,Math.max(10,Math.min(390-64,420)/stack.cols*0.55));
 check("F2. the grid letters keep weight 600 and the size of today (min(100vw - 64px, 420px) / columns * .55, between 10 and 20 px)",stack.weight==="600"&&near(stack.size,want,0.1),JSON.stringify([stack,want]));
 await p.evaluate(()=>document.fonts.load("600 20px WqJ","J")); await p.waitForTimeout(300);
 await p.evaluate(()=>{ const c=[...document.querySelectorAll("#cwGrid .cx:not(.off)")]; "JH".split("").forEach((ch,i)=>{ c[i].textContent=ch; }); });
 const cdp=await p.context().newCDPSession(p); await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
 const doc=await cdp.send("DOM.getDocument",{depth:-1});
 const fontsOf=async i=>{ const idx=await p.evaluate(i=>{ const c=[...document.querySelectorAll("#cwGrid .cx")]; const e=[...document.querySelectorAll("#cwGrid .cx:not(.off)")][i]; return c.indexOf(e)+1; },i);
  const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:doc.root.nodeId,selector:`#cwGrid .cx:nth-child(${idx})`}); const r=await cdp.send("CSS.getPlatformFontsForNode",{nodeId}); return r.fonts.map(f=>f.familyName+"/"+(f.isCustomFont?"web":"system")); };
 const fJ=await fontsOf(0), fH=await fontsOf(1);
 check("F3. a J in a crossword cell is drawn with the Lexend J (the WqJ face); another letter (H) is still drawn with Rubik",fJ.length>0&&fJ.every(f=>/lexend/i.test(f))&&fH.length>0&&fH.every(f=>/rubik/i.test(f)),JSON.stringify([fJ,fH]));

 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the crossword UX test itself crashed",false,String(e&&e.stack||e)); done(); });
