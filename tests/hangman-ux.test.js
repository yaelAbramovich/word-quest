const {openApp,check,done}=require("./helpers");
// Hangman (איש תלוי), round 1 (owner's list, item 6):
//  (a) the clue #hmHint is an icon-only button in the top bar next to "?" (same row, same height as the list); the old text-button row (.tools.top) is gone
//  (b) the voice button #hmHear is icon-only, in the same row as the translation line, on its left
//  (c) LOSING: a short, funny, gentle fall (CSS only): the board .hm gets .fell, the figure group .man has a CSS animation of 1 to 3 s, a cushion, dizzy stars, the bubble "אופס!";
//      then the missed word is BIG and centered on a soft blush backdrop, the letters the player did NOT guess pop in one by one (stagger) in rose-deep, the guessed ones stay ink;
//      with prefers-reduced-motion there is no animation and everything is shown at once
//  (d) WINNING: "יפה מאוד!" is shown ON the hanging-man drawing (.hm), not on the found word, the word row or the keyboard; the found word stays readable
const mk=(w,he)=>({w,he,m:"הסבר קצר",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const near=(a,b,t)=>Math.abs(a-b)<=t;
const ROSE_DEEP="rgb(164, 82, 77)", INK="rgb(58, 53, 72)", BLUSH_SOFT="rgb(250, 237, 234)";
const R=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; },sel);
// the lowest screen y of the figure's lines (the end points of every line, through the CSS transforms; a bounding box of a turned line is not tight)
const LOW=`(g=>{ let m=-1e9; g.querySelectorAll("line").forEach(l=>{ const M=l.getScreenCTM(); [[l.x1.baseVal.value,l.y1.baseVal.value],[l.x2.baseVal.value,l.y2.baseVal.value]].forEach(([x,y])=>{ m=Math.max(m,new DOMPoint(x,y).matrixTransform(M).y); }); }); return m; })`;
const overlap=(a,b)=>!!a&&!!b&&Math.min(a.r,b.r)-Math.max(a.l,b.l)>0.5&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0.5;
const inside=(a,b,t=1)=>!!a&&!!b&&a.l>=b.l-t&&a.r<=b.r+t&&a.t>=b.t-t&&a.b<=b.b+t;
(async()=>{
 // five words made of the letters A to G only, so Q W R T Y U are always wrong letters
 const names=["facade","decaf","bagged","faded","caged"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_hangman:"group"}}); const p=app.page; p.setDefaultTimeout(5000);
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });
 await p.click("[data-tab=hangman]");
 const cur=async()=>{ const he=(await p.textContent("#hmClue")).replace("התרגום:","").trim(); return names[+he.replace("תרגום","")]; };
 const letterOf=w=>[...new Set(w.toUpperCase())];
 const press=async(ks)=>{ for(const k of ks) await p.click(`#view .key[data-k=${k}]`); };
 const lives=()=>p.evaluate(()=>document.querySelectorAll("#hmLives .life:not(.lost)").length);

 // ================= (a) the clue button =================
 const bar=await p.evaluate(()=>{ const g=document.querySelector("#view .gbar"); if(!g) return null; const sel=g.querySelector("#scopeSel"), q=g.querySelector(".helpbtn"), h=g.querySelector("#hmHint"); const R=e=>{ const r=e.getBoundingClientRect(); return {t:r.top,h:r.height,w:r.width,l:r.left}; };
  return {has:!!h,sel:R(sel),q:R(q),h:h?R(h):null,text:h?h.textContent.trim():null,svg:h?!!h.querySelector("svg.ic"):false,tag:h?h.tagName:null,cls:h?h.className:null,type:h?h.getAttribute("type"):null,label:h?h.getAttribute("aria-label"):null,title:h?h.getAttribute("title"):null,order:[...g.children].map(c=>c.id||c.className)}; });
 check("A1. #hmHint is in the top bar (.gbar), next to the ? button, as an icon button (.gbtn)",!!bar&&bar.has&&bar.tag==="BUTTON"&&/gbtn/.test(bar.cls)&&bar.order.join()==="scopeSel,helpbtn,hmHint",JSON.stringify(bar));
 check("A2. #hmHint has NO text: only an icon (svg), type=button, aria-label and title keep the words `רמז (עולה חיים)`",!!bar&&bar.text===""&&bar.svg&&bar.type==="button"&&bar.label==="רמז (עולה חיים)"&&bar.title===bar.label,JSON.stringify(bar&&[bar.text,bar.svg,bar.type,bar.label,bar.title]));
 check("A3. the list, the ? button and #hmHint are on ONE line and exactly the same height (44 px)",!!bar&&bar.h&&near(bar.h.h,bar.sel.h,0.5)&&near(bar.q.h,bar.sel.h,0.5)&&near(bar.sel.h,44,0.5)&&near(bar.h.t,bar.sel.t,0.5)&&near(bar.q.t,bar.sel.t,0.5),JSON.stringify(bar&&[bar.sel,bar.q,bar.h]));
 const old=await p.evaluate(()=>({tools:document.querySelectorAll("#view .tools").length,toolsTop:document.querySelectorAll("#view .tools.top").length,
  textButtons:[...document.querySelectorAll("#view button")].filter(b=>/השמעה|רמז/.test(b.textContent)).map(b=>b.id+":"+b.textContent.trim())}));
 check("A4. the old text-button row is gone: no .tools row, no button with the visible text `השמעה` or `רמז`",old.tools===0&&old.toolsTop===0&&old.textButtons.length===0,JSON.stringify(old));

 // the hint still costs a life and reveals one letter
 const L0=await lives();
 await p.click("#hmHint");
 const afterHint=await p.evaluate(()=>({lives:document.querySelectorAll("#hmLives .life:not(.lost)").length,shown:[...document.querySelectorAll("#hmWord .hl")].filter(h=>h.textContent.trim()).length,done:!document.getElementById("hmNext").disabled}));
 check("A5. the clue still costs one life (6 -> 5) and shows letters of the word",L0===6&&afterHint.lives===5&&afterHint.shown>=1&&!afterHint.done,JSON.stringify([L0,afterHint]));
 // play down to ONE life, then the clue does nothing
 await press("QWRT");
 const one=await lives();
 const shownBefore=await p.evaluate(()=>[...document.querySelectorAll("#hmWord .hl")].filter(h=>h.textContent.trim()).length);
 await p.click("#hmHint");
 const noHint=await p.evaluate(()=>({lives:document.querySelectorAll("#hmLives .life:not(.lost)").length,shown:[...document.querySelectorAll("#hmWord .hl")].filter(h=>h.textContent.trim()).length,done:!document.getElementById("hmNext").disabled}));
 check("A6. with one life left the clue does nothing (still one life, no new letter, game not over)",one===1&&noHint.lives===1&&noHint.shown===shownBefore&&!noHint.done,JSON.stringify([one,shownBefore,noHint]));
 await p.click("#view .key[data-k=Y]");   // the 6th wrong letter ends this game
 await p.waitForTimeout(3600);
 await p.click("#hmNext");

 // ================= (b) the voice button =================
 const hear=await p.evaluate(()=>{ const b=document.getElementById("hmHear"), c=document.getElementById("hmClue"); if(!b||!c) return null; const R=e=>{ const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  return {b:R(b),c:R(c),text:b.textContent.trim(),svg:!!b.querySelector("svg.ic"),tag:b.tagName,type:b.getAttribute("type"),label:b.getAttribute("aria-label"),clueText:c.textContent.replace(/\s+/g," ").trim(),sameParent:b.parentElement===c.parentElement,inBody:!!b.closest("#gBody")}; });
 check("B1. #hmHear is an icon-only button: no text, an svg icon, aria-label `השמעה`, type=button",!!hear&&hear.tag==="BUTTON"&&hear.text===""&&hear.svg&&hear.label==="השמעה"&&hear.type==="button",JSON.stringify(hear&&[hear.tag,hear.text,hear.svg,hear.label,hear.type]));
 check("B2. #hmHear is in the SAME ROW as the translation line (#hmClue, `התרגום: ...`): centers on one line, and on its LEFT (no overlap)",!!hear&&/^התרגום:/.test(hear.clueText)&&near(hear.b.cy,hear.c.cy,2)&&hear.b.cx<hear.c.cx&&hear.b.r<=hear.c.l+1&&hear.sameParent,JSON.stringify(hear));
 check("B3. #hmHear is a 44 x 44 square (same size as the other icon buttons)",!!hear&&near(hear.b.w,44,0.5)&&near(hear.b.h,44,0.5),JSON.stringify(hear&&hear.b));
 const w0=await cur();
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#hmHear");
 const said=await p.evaluate(()=>window.__said.flat().filter(Boolean));
 check("B4. a click on #hmHear says the word",said.length===1&&said[0]===w0,JSON.stringify([w0,said]));

 // ================= (c) LOSING =================
 // play: one right letter first (so one letter stays ink), then the six wrong ones
 let word=await cur(), first=word[0].toUpperCase();
 const base=await p.evaluate(()=>{ const h=document.querySelector("#hmWord .hl"), w=document.getElementById("hmWord"); const ls=[...w.querySelectorAll(".hl")]; const a=ls[0].getBoundingClientRect(), z=ls[ls.length-1].getBoundingClientRect(); const v=document.getElementById("view").getBoundingClientRect();
  return {fs:parseFloat(getComputedStyle(h).fontSize),extent:z.right-a.left,hbox:w.getBoundingClientRect().height,cls:document.querySelector(".hm")?document.querySelector(".hm").className:null,say:document.getElementById("hmSay")?document.getElementById("hmSay").textContent.trim():null,cush:document.querySelectorAll("#hmSvg .cush").length}; });
 await press([first]);
 await press("QWRTY");
 const before6=await p.evaluate(()=>({cls:document.querySelector(".hm").className,cush:document.querySelectorAll("#hmSvg .cush").length,say:document.getElementById("hmSay")?document.getElementById("hmSay").textContent.trim():null,reveal:document.getElementById("hmWord").classList.contains("reveal")}));
 check("C0. before the last wrong letter: no .fell, no cushion, no bubble, the word row is the normal one",!/fell/.test(before6.cls)&&before6.cush===0&&!before6.say&&!before6.reveal,JSON.stringify(before6));
 await p.click("#view .key[data-k=U]");   // the 6th wrong letter
 const t0=await p.evaluate(()=>{
  const man=document.querySelector("#hmSvg .man"), cs=man?getComputedStyle(man):null;
  const running=document.getAnimations().filter(a=>a.playState==="running"&&a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest(".hm,#hmWord"));
  return {cls:document.querySelector(".hm").className,name:cs?cs.animationName:null,dur:cs?cs.animationDuration:null,running:running.length,
   say:(document.getElementById("hmSay")||{textContent:""}).textContent.trim(),sayOp:document.getElementById("hmSay")?getComputedStyle(document.getElementById("hmSay")).opacity:null};
 });
 check("C1. after the 6th wrong letter the board gets the class `fell`",/\bfell\b/.test(t0.cls),JSON.stringify(t0));
 const durS=(t0.dur||"").split(",").map(x=>parseFloat(x));
 check("C2. the figure group (.man) has a CSS animation (name not none) of 1 to 3 seconds",!!t0.name&&t0.name!=="none"&&durS.length===1&&durS[0]>=1&&durS[0]<=3,JSON.stringify([t0.name,t0.dur]));
 check("C3. the fall is a real animation: several CSS animations are running on the board and the word right after the last letter",t0.running>=4,JSON.stringify(t0));
 // the figure really falls: its head is lower at the end than at the start of the animation
 const fall=await p.evaluate(()=>{ const hd=document.querySelector("#hmSvg .man circle"); const A=document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest(".hm,#hmWord")); A.forEach(a=>{ a.pause(); a.currentTime=0; }); const y0=hd.getBoundingClientRect().top;
  A.forEach(a=>{ a.currentTime=9000; }); const y1=hd.getBoundingClientRect().top; A.forEach(a=>{ a.finish(); }); return {y0,y1}; });
 check("C4. the figure falls: its head ends at least 25 px lower than where it starts (the hanging place)",fall.y1-fall.y0>=25,JSON.stringify(fall));
 await p.waitForTimeout(3600);   // the whole show is over
 const end=await p.evaluate((LOW)=>{
  const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
  const R=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  const hl=qa("#hmWord .hl"), w=q("#hmWord"), wcs=getComputedStyle(w), view=R(q("#view")), man=q("#hmSvg .man"), cush=q("#hmSvg .cush"), say=q("#hmSay");
  const ext=(()=>{ const a=hl[0].getBoundingClientRect(), z=hl[hl.length-1].getBoundingClientRect(); return {l:a.left,r:z.right}; })();
  return {word:hl.map(h=>h.textContent.trim()).join(""),letters:hl.map(h=>({t:h.textContent.trim(),color:getComputedStyle(h).color,fs:parseFloat(getComputedStyle(h).fontSize),op:getComputedStyle(h).opacity,delay:getComputedStyle(h).animationDelay,name:getComputedStyle(h).animationName,cls:h.className,w:h.getBoundingClientRect().width})),
   box:R(q(".hm")),svg:R(q("#hmSvg")),man:R(man),manLow:eval(LOW)(man),head:R(q("#hmSvg .man circle")),cush:R(cush),cushCount:qa("#hmSvg .cush").length,dizzy:qa("#hmSvg .dizzy > *").length,rope:q("#hmSvg .rope")?getComputedStyle(q("#hmSvg .rope")).animationName:null,
   say:say?say.textContent.trim():null,sayR:R(say),sayOp:say?getComputedStyle(say).opacity:null,sayVis:say?getComputedStyle(say).visibility:null,sayFs:say?parseFloat(getComputedStyle(say).fontSize):null,
   wordBox:R(w),wordCls:w.className,wordBg:wcs.backgroundColor,wordRadius:parseFloat(wcs.borderTopLeftRadius),ext,viewBox:view,
   info:{h:R(q("#hmInfo")).h,text:q("#hmInfo").textContent.replace(/\s+/g," ").trim(),display:getComputedStyle(q("#hmInfo")).display,hidden:q("#hmInfo").hidden},
   keys:{allDisabled:qa("#view .key").every(k=>k.disabled)},next:!q("#hmNext").disabled};
 },LOW);
 const missing=end.letters.filter(l=>l.cls.includes("lost")), kept=end.letters.filter(l=>!l.cls.includes("lost"));
 check("C5. the word is shown in full (all letters visible), the missed word is the one in play",end.word===word.toUpperCase(),JSON.stringify([end.word,word]));
 check("C6. a cushion (one element .cush) is drawn under the figure: the figure's feet end on the cushion, the cushion is under the head and wider than a leg",end.cushCount===1&&!!end.cush&&!!end.man&&end.cush.w>20&&end.cush.cy>end.head.cy&&end.manLow<=end.cush.b+2&&end.manLow>=end.cush.t&&near(end.cush.cx,end.head.cx,6),JSON.stringify([end.cush,end.man,end.head]));
 check("C7. dizzy stars or swirls (at least 3 shapes in .dizzy) are around the head",end.dizzy>=3,String(end.dizzy));
 check("C8. the speech bubble #hmSay says `אופס!`, is visible, inside the board, at least 14 px, and does not cover the figure's head",end.say==="אופס!"&&end.sayOp==="1"&&end.sayVis==="visible"&&end.sayR.w>20&&inside(end.sayR,end.box,2)&&end.sayFs>=14&&!overlap(end.sayR,end.head),JSON.stringify([end.say,end.sayOp,end.sayR,end.box,end.head,end.sayFs]));
 check("C9. the word row is BIG: letters at least 36 px (was 26) and the row of letters is wider than before",end.letters[0].fs>=36&&base.fs===26&&end.ext.r-end.ext.l>base.extent+10,JSON.stringify([base,end.letters[0].fs,end.ext]));
 check("C10. the word row is centered on the board and has a soft blush backdrop (blush-soft, rounded)",/\breveal\b/.test(end.wordCls)&&near((end.ext.l+end.ext.r)/2,end.viewBox.cx,4)&&end.wordBg===BLUSH_SOFT&&end.wordRadius>=14,JSON.stringify([end.wordCls,end.ext,end.viewBox,end.wordBg,end.wordRadius]));
 check("C11. the letters the player did NOT guess are rose-deep (rgb(164, 82, 77)), visible, and there are several",missing.length>=3&&missing.every(l=>l.color===ROSE_DEEP&&l.op==="1"),JSON.stringify(missing));
 check("C12. the letter the player DID guess stays ink",kept.length>=1&&kept.every(l=>l.color===INK&&l.t===first),JSON.stringify(kept));
 const delays=missing.map(l=>parseFloat(l.delay));
 check("C13. the missed letters pop in one by one: a CSS animation on each, with different, growing delays (a stagger), starting after the fall has begun",missing.every(l=>l.name!=="none")&&new Set(delays).size===missing.length&&delays.every((d,i)=>i===0||d>delays[i-1])&&delays[0]>=0.8,JSON.stringify(delays));
 check("C14. the rope has its own animation (it lets go)",!!end.rope&&end.rope!=="none",String(end.rope));
 check("C15. the info box is shown under the animation (not hidden): `הפעם לא הצלחנו`, with the word",end.info.h>20&&/הפעם לא הצלחנו/.test(end.info.text)&&end.info.text.includes(word)&&end.info.display!=="none"&&!end.info.hidden,JSON.stringify(end.info));
 check("C16. all keys are off and `למילה הבאה` is on after a loss",end.keys.allDisabled&&end.next,JSON.stringify([end.keys,end.next]));
 // no scary things: nothing red, no text like X eyes in the drawing
 const scary=await p.evaluate(()=>({txt:document.getElementById("hmSvg").textContent.trim(),emoji:/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(document.querySelector(".hm").textContent),said:window.__said.length}));
 check("C17. the drawing has no text or emoji in it",scary.txt===""&&!scary.emoji,JSON.stringify(scary));

 // the next word starts clean
 await p.click("#hmNext");
 const clean=await p.evaluate(()=>({cls:document.querySelector(".hm").className,cush:document.querySelectorAll("#hmSvg .cush").length,say:(document.getElementById("hmSay")||{textContent:""}).textContent.trim(),reveal:document.getElementById("hmWord").classList.contains("reveal"),lost:document.querySelectorAll("#hmWord .lost").length,win:document.querySelectorAll(".hm .hmwin").length}));
 check("C18. the next word starts clean: no .fell, no cushion, no bubble, normal word row",!/fell|won/.test(clean.cls)&&clean.cush===0&&clean.say===""&&!clean.reveal&&clean.lost===0&&clean.win===0,JSON.stringify(clean));

 // ---- reduced motion: no motion, everything at once ----
 await p.emulateMedia({reducedMotion:"reduce"});
 word=await cur(); first=word[0].toUpperCase();
 await press([first]); await press("QWRTYU");
 const rm=await p.evaluate((LOW)=>{
  const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
  const R=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  const anim=qa(".hm *, #hmWord *").concat([q(".hm"),q("#hmWord")]).filter(e=>getComputedStyle(e).animationName!=="none").map(e=>e.tagName+"."+(e.getAttribute("class")||""));
  const lost=qa("#hmWord .hl.lost"), say=q("#hmSay")||document.createElement("i"), man=q("#hmSvg .man"), cush=q("#hmSvg .cush"), head=q("#hmSvg .man circle");
  return {cls:q(".hm").className,anim,running:document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest(".hm,#hmWord")).length,
   manName:getComputedStyle(man).animationName,say:say.textContent.trim(),sayOp:getComputedStyle(say).opacity,sayR:R(say),
   lost:lost.map(h=>({color:getComputedStyle(h).color,op:getComputedStyle(h).opacity,t:getComputedStyle(h).transform})),
   word:qa("#hmWord .hl").map(h=>h.textContent.trim()).join(""),fs:parseFloat(getComputedStyle(q("#hmWord .hl")).fontSize),
   man:R(man),manLow:eval(LOW)(man),cush:R(cush),head:R(head),dizzy:qa("#hmSvg .dizzy > *").length,dizzyOp:q("#hmSvg .dizzy")?getComputedStyle(q("#hmSvg .dizzy")).opacity:null};
 },LOW);
 check("R1. with reduced motion the board is `fell` but no element of the board or the word has a CSS animation",/\bfell\b/.test(rm.cls)&&rm.manName==="none"&&rm.anim.length===0&&rm.running===0,JSON.stringify([rm.cls,rm.manName,rm.anim,rm.running]));
 check("R2. with reduced motion the figure already sits on the cushion at once (feet on the cushion, head over it), with the stars shown",!!rm.cush&&rm.manLow<=rm.cush.b+2&&rm.manLow>=rm.cush.t&&near(rm.cush.cx,rm.head.cx,6)&&rm.dizzy>=3&&rm.dizzyOp==="1",JSON.stringify([rm.cush,rm.man,rm.head,rm.dizzy,rm.dizzyOp]));
 check("R3. with reduced motion the bubble `אופס!` is visible at once",rm.say==="אופס!"&&rm.sayOp==="1"&&rm.sayR.w>20,JSON.stringify([rm.say,rm.sayOp,rm.sayR]));
 check("R4. with reduced motion the whole word is shown at once, big, the missed letters rose-deep and fully visible (no scale)",rm.word===word.toUpperCase()&&rm.fs>=36&&rm.lost.length>=3&&rm.lost.every(l=>l.color===ROSE_DEEP&&l.op==="1"&&(l.t==="none"||l.t==="matrix(1, 0, 0, 1, 0, 0)")),JSON.stringify([rm.word,rm.fs,rm.lost]));
 await p.emulateMedia({reducedMotion:"no-preference"});
 await p.click("#hmNext");

 // ================= (d) WINNING =================
 word=await cur();
 await press(letterOf(word).slice(0,-1));
 const mid=await p.evaluate(()=>({win:document.querySelectorAll(".hm .hmwin").length,txt:document.body.innerText.includes("יפה מאוד")}));
 check("D0. before the last right letter no `יפה מאוד` is shown anywhere",mid.win===0&&!mid.txt,JSON.stringify(mid));
 await press(letterOf(word).slice(-1));
 const win=await p.evaluate(()=>{
  const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
  const R=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
  const cands=qa("body *").filter(e=>e.children.length===0&&/יפה מאוד/.test(e.textContent)&&!e.closest("script,style"));
  const b=cands[0], hl=qa("#hmWord .hl");
  const hit=hl.map(h=>{ const r=h.getBoundingClientRect(), e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return !!e&&(e===h||h.contains(e)||q("#hmWord").contains(e)); });
  return {n:cands.length,text:b?b.textContent.trim():null,inHm:b?!!b.closest(".hm"):false,inWordRow:b?!!b.closest("#hmWord"):false,inKb:b?!!b.closest(".kb"):false,box:R(b),hm:R(q(".hm")),svg:R(q("#hmSvg")),word:R(q("#hmWord")),kb:R(q(".kb")),info:R(q("#hmInfo")),
   wordText:hl.map(h=>h.textContent.trim()).join(""),colors:hl.map(h=>getComputedStyle(h).color),fs:hl.map(h=>parseFloat(getComputedStyle(h).fontSize)),ops:hl.map(h=>getComputedStyle(h).opacity),hit,
   cls:q(".hm").className,celeMsg:qa(".cele .msg").length,cele:qa(".cele").length,cnt:(document.body.innerText.match(/יפה מאוד/g)||[]).length,
   bg:b?getComputedStyle(b).backgroundColor:null,fsBanner:b?parseFloat(getComputedStyle(b).fontSize):null,wordCls:q("#hmWord").className};
 });
 check("D1. `יפה מאוד!` is shown exactly once, inside the hanging-man board (.hm)",win.n===1&&win.text==="יפה מאוד!"&&win.inHm&&win.cnt===1,JSON.stringify([win.n,win.text,win.inHm,win.cnt]));
 check("D2. the banner box is inside the board (.hm) box, and over the drawing area (it overlaps the drawing)",inside(win.box,win.hm,1)&&overlap(win.box,win.svg),JSON.stringify([win.box,win.hm,win.svg]));
 check("D3. the banner does NOT overlap the word row, the keyboard or the info box, and is not inside them",!overlap(win.box,win.word)&&!overlap(win.box,win.kb)&&!overlap(win.box,win.info)&&!win.inWordRow&&!win.inKb,JSON.stringify([win.box,win.word,win.kb,win.info]));
 check("D4. the old message in the middle of the screen (.cele .msg) is not drawn for hangman",win.celeMsg===0,String(win.celeMsg));
 check("D5. the found word stays readable: the full word, ink, 26 px, fully visible, nothing on top of any letter",win.wordText===word.toUpperCase()&&win.colors.every(c=>c===INK)&&win.fs.every(f=>f>=26)&&win.ops.every(o=>o==="1")&&win.hit.every(Boolean)&&!/reveal/.test(win.wordCls),JSON.stringify([win.wordText,win.colors,win.fs,win.ops,win.hit,win.wordCls]));
 check("D6. the board has the class `won`",/\bwon\b/.test(win.cls)&&!/fell/.test(win.cls),win.cls);
 check("D7. the confetti rain is still there (celebrate draws it)",win.cele===1,String(win.cele));
 await p.waitForTimeout(2300);
 const later=await p.evaluate(()=>({win:document.querySelectorAll(".hm .hmwin").length,vis:document.querySelector(".hm .hmwin")?getComputedStyle(document.querySelector(".hm .hmwin")).opacity:null,cele:document.querySelectorAll(".cele").length}));
 check("D8. after the confetti is gone the banner is still on the drawing (until the next word)",later.win===1&&later.vis==="1"&&later.cele===0,JSON.stringify(later));
 await p.click("#hmNext");
 const afterWin=await p.evaluate(()=>({win:document.querySelectorAll(".hm .hmwin").length,cls:document.querySelector(".hm").className}));
 check("D9. the next word removes the banner",afterWin.win===0&&!/won|fell/.test(afterWin.cls),JSON.stringify(afterWin));

 // celebrate() is shared with the other games: with a message it still draws the message in the middle of the screen
 const other=await p.evaluate(()=>{ celebrate("בדיקה"); const m=document.querySelector(".cele .msg"); const o={n:document.querySelectorAll(".cele .msg").length,t:m?m.textContent:null,rain:document.querySelectorAll(".cele .rain span").length}; document.querySelectorAll(".cele").forEach(x=>x.remove()); return o; });
 check("E1. celebrate(message) is unchanged for the other games: the message and the rain",other.n===1&&other.t==="בדיקה"&&other.rain===14,JSON.stringify(other));

 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ console.log("FAIL test crashed -> "+(e&&e.stack||e)); process.exit(1); });
