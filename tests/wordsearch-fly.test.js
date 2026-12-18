const {openApp,check,done}=require("./helpers");
// Word search, round 4 (owner's list):
//  (a) a word NOT found yet can be heard: pressing its chip (or Enter/Space on it) speaks the word; not in the challenge mode (the list is in Hebrew there)
//  (b) a found word POPS OUT over the board (the word, its translation, its colour), stays a moment, then flies down to its place in the list: the first of the found words
//  (c) the found words come after the ones still to find, the newest first, and two short found words share a row; reduced motion: no flight at all
const near=(a,b,t)=>Math.abs(a-b)<=t;
const mk=(w,he)=>({w,he,m:"",ex:`A ${w}.`,exs:[`A ${w}.`],custom:1});
const occurrences=(g,L)=>{ const out=[]; for(let r=0;r<10;r++)for(let c=0;c<10;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]]){ let ok=true; for(let i=0;i<L.length&&ok;i++){ const rr=r+dr*i, cc=c+dc*i; if(rr<0||cc<0||rr>9||cc>9||g[rr][cc]!==L[i]) ok=false; } if(ok) out.push(Array.from({length:L.length},(_,i)=>[r+dr*i,c+dc*i])); } return out; };
const WS=["rgb(201, 242, 217)","rgb(207, 227, 255)","rgb(255, 217, 230)","rgb(255, 233, 189)","rgb(226, 214, 255)","rgb(201, 240, 242)","rgb(230, 240, 184)"];
(async()=>{
 const names=["sun","hat","cat","dog","pen"], he=["שמש","כובע","חתול","כלב","עט"];
 const custom=names.map((n,i)=>mk(n,he[i]));
 const app=await openApp({storage:{wqCustom:custom,wqGroup:{name:"קבוצה",words:names},wqScope_wordsearch:"group"}}); const p=app.page; p.setDefaultTimeout(8000);
 await p.evaluate(()=>{ window.__said=[]; window.say=(t,n)=>{ window.__said.push(t.slice()); }; });
 await p.click("[data-tab=wordsearch]"); await p.waitForSelector("#wsGrid .ws"); await p.waitForTimeout(300);
 const info=()=>p.evaluate(()=>({g:Array.from({length:10},(_,r)=>Array.from({length:10},(_,c)=>document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).textContent.trim())),chips:[...document.querySelectorAll("#wsList .chip")].map(e=>({w:(e.querySelector("[dir=ltr]")||e).textContent.replace(/[^a-z ]/gi,"").trim().toUpperCase(),i:+e.dataset.i,done:e.classList.contains("done"),say:e.dataset.say||null}))}));
 const I=await info();
 // ---- (a) hearing a word that is not found yet ----
 const first=I.chips[0];
 check("A1. every chip of a word not found yet has the word to speak (data-say), is a button for a screen reader and can be reached with the keyboard",I.chips.length===5&&I.chips.every(c=>c.say&&c.say.toUpperCase()===c.w),JSON.stringify(I.chips));
 const aria=await p.evaluate(()=>{ const c=document.querySelector("#wsList .chip"); return {role:c.getAttribute("role"),tab:c.getAttribute("tabindex"),label:c.getAttribute("aria-label")}; });
 check("A2. role=button, tabindex=0 and a label that says `השמעה: word`",aria.role==="button"&&aria.tab==="0"&&/^השמעה: /.test(aria.label),JSON.stringify(aria));
 await p.evaluate(()=>{ window.__said=[]; }); await p.click("#wsList .chip");
 const said=await p.evaluate(()=>window.__said);
 check("A3. pressing the chip speaks the word (only the word, not a sentence)",said.length===1&&said[0].length===1&&said[0][0].toUpperCase()===first.w,JSON.stringify(said));
 await p.evaluate(()=>{ window.__said=[]; document.querySelector("#wsList .chip").focus(); }); await p.keyboard.press("Enter");
 const saidKey=await p.evaluate(()=>window.__said);
 check("A4. Enter on the focused chip speaks it too",saidKey.length===1&&saidKey[0][0].toUpperCase()===first.w,JSON.stringify(saidKey));
 await p.evaluate(()=>{ store.set("wqHard","1"); }); await p.click("#wsNew"); await p.waitForTimeout(300);
 const hard=await p.evaluate(()=>[...document.querySelectorAll("#wsList .chip")].map(c=>({say:c.hasAttribute("data-say"),role:c.getAttribute("role"),text:c.textContent.trim()})));
 check("A5. in the challenge mode the list is in Hebrew and a chip makes NO sound (it would give the answer away)",hard.length>=3&&hard.every(c=>!c.say&&!c.role&&/[א-ת]/.test(c.text)),JSON.stringify(hard));
 await p.evaluate(()=>{ store.set("wqHard","0"); }); await p.click("#wsNew"); await p.waitForTimeout(300);

 // ---- (b) the pop-out and the flight ----
 let J=await info();
 const center=(r,c)=>p.evaluate(([r,c])=>{ const q=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).getBoundingClientRect(); return {x:q.left+q.width/2,y:q.top+q.height/2}; },[r,c]);
 const drag=async(w)=>{ const o=occurrences(J.g,w)[0]; if(!o) return false; await p.evaluate(()=>document.getElementById("wsGrid").scrollIntoView({block:"start"})); await p.waitForTimeout(80); const a=await center(...o[0]), z=await center(...o[o.length-1]); await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(z.x,z.y,{steps:6}); await p.waitForTimeout(80); await p.mouse.up(); return true; };
 const w1=J.chips[1]; const ok1=await drag(w1.w);
 await p.waitForSelector(".wsfly",{timeout:2000}).catch(()=>{});
 const mid=await p.evaluate(()=>{ const f=document.querySelector(".wsfly"), chip=document.querySelector("#wsList .chip.done"), b=document.getElementById("wsBoard").getBoundingClientRect(), r=f?f.getBoundingClientRect():null; return {has:!!f,cls:f?f.className:"",text:f?f.textContent:"",bg:f?getComputedStyle(f).backgroundColor:"",ink:f?getComputedStyle(f).color:"",pos:f?getComputedStyle(f).position:"",chipHidden:chip?getComputedStyle(chip).visibility:"",chipCls:chip?chip.className:"",board:{l:b.left,r:b.right,t:b.top,b:b.bottom},fly:r&&{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width}}; });
 const idx=w1.i;
 check("B1. when a word is found a copy of it pops out: it holds the word and its translation, and wears the colour of its number",ok1&&mid.has&&mid.text.toUpperCase().includes(w1.w)&&mid.text.includes(he[names.findIndex(n=>n.toUpperCase()===w1.w)])&&mid.cls.includes("w"+idx%7)&&mid.bg===WS[idx%7],JSON.stringify([mid.text,mid.cls,mid.bg]));
 check("B2. it is on top of everything (fixed), centered on the board at the start, and the real chip waits hidden (landing) until it arrives",mid.pos==="fixed"&&mid.fly.l>=mid.board.l-1&&mid.fly.r<=mid.board.r+1&&mid.chipHidden==="hidden"&&/landing/.test(mid.chipCls),JSON.stringify([mid.pos,mid.fly,mid.board,mid.chipHidden,mid.chipCls]));
 // the end of the flight: all animations at their end time -> the copy sits on its chip
 await p.evaluate(()=>document.getAnimations().forEach(a=>{ if(a.effect&&a.effect.target&&a.effect.target.classList&&a.effect.target.classList.contains("wsfly")){ a.pause(); a.currentTime=1699; } }));
 await p.waitForTimeout(80);
 const endPos=await p.evaluate(()=>{ const f=document.querySelector(".wsfly"), c=document.querySelector("#wsList .chip.done"); if(!f||!c) return null; const a=f.getBoundingClientRect(), b=c.getBoundingClientRect(); return {fx:(a.left+a.right)/2,fy:(a.top+a.bottom)/2,cx:(b.left+b.right)/2,cy:(b.top+b.bottom)/2}; });
 check("B3. at the end of the flight the copy is on its chip (centers within 3 px)",!!endPos&&near(endPos.fx,endPos.cx,3)&&near(endPos.fy,endPos.cy,3),JSON.stringify(endPos));
 await p.evaluate(()=>document.getAnimations().forEach(a=>{ if(a.effect&&a.effect.target&&a.effect.target.classList&&a.effect.target.classList.contains("wsfly")) a.finish(); }));
 await p.waitForTimeout(150);
 const after=await p.evaluate(()=>({fly:document.querySelectorAll(".wsfly").length,chip:(()=>{ const c=document.querySelector("#wsList .chip.done"); return {vis:getComputedStyle(c).visibility,cls:c.className}; })()}));
 check("B4. then the copy is gone and the chip is shown (a small bump: `landed`)",after.fly===0&&after.chip.vis==="visible"&&!/landing/.test(after.chip.cls)&&/landed/.test(after.chip.cls),JSON.stringify(after));

 // ---- (c) the order and two in a row ----
 J=await info(); const w2=J.chips.find(c=>!c.done);
 await drag(w2.w); await p.waitForTimeout(100);
 await p.evaluate(()=>document.getAnimations().forEach(a=>{ if(a.effect&&a.effect.target&&a.effect.target.classList&&a.effect.target.classList.contains("wsfly")) a.finish(); })); await p.waitForTimeout(200);
 const L=await p.evaluate(()=>{ const cs=[...document.querySelectorAll("#wsList .chip")], list=document.getElementById("wsList"); return {order:cs.map(c=>(c.classList.contains("done")?"*":"")+(c.dataset.i)),tops:cs.filter(c=>c.classList.contains("done")).map(c=>Math.round(c.getBoundingClientRect().top)),br:list.querySelectorAll(".chipbr").length,brBefore:(()=>{ const b=list.querySelector(".chipbr"); return b?[...list.children].indexOf(b):-1; })(),width:list.getBoundingClientRect().width,chipW:cs.filter(c=>c.classList.contains("done")).map(c=>Math.round(c.getBoundingClientRect().width))}; });
 const doneOrder=L.order.filter(x=>x[0]==="*").map(x=>+x.slice(1));
 check("C1. the found words come after the ones still to find, with a line break between, and the NEWEST found word is the first of the found ones",L.br===1&&L.brBefore===3&&doneOrder.length===2&&doneOrder[0]===w2.i&&doneOrder[1]===w1.i,JSON.stringify([L.order,L.br,L.brBefore,w2.i,w1.i]));
 check("C2. two found words with short translations share ONE row (the same top, within the 3 px of the landing bump), side by side",L.tops.length===2&&near(L.tops[0],L.tops[1],3)&&L.chipW[0]+L.chipW[1]+8<=L.width,JSON.stringify([L.tops,L.chipW,L.width]));
 // a new puzzle in the middle of a flight removes the copy
 J=await info(); const w3=J.chips.find(c=>!c.done); await drag(w3.w); await p.waitForSelector(".wsfly",{timeout:2000}).catch(()=>{});
 await p.click("#wsNew"); await p.waitForTimeout(250);
 const gone=await p.evaluate(()=>({fly:document.querySelectorAll(".wsfly").length,landing:document.querySelectorAll("#wsList .chip.landing").length,done:document.querySelectorAll("#wsList .chip.done").length}));
 check("C3. a new puzzle in the middle of a flight leaves nothing behind: no copy, no hidden chip, nothing found",gone.fly===0&&gone.landing===0&&gone.done===0,JSON.stringify(gone));

 // ---- reduced motion: no flight, the chip is simply there ----
 await p.emulateMedia({reducedMotion:"reduce"});
 await p.click("#wsNew"); await p.waitForTimeout(250); J=await info(); const w4=J.chips[0];
 await drag(w4.w); await p.waitForTimeout(200);
 const rm=await p.evaluate(()=>({fly:document.querySelectorAll(".wsfly").length,landing:document.querySelectorAll("#wsList .chip.landing").length,done:[...document.querySelectorAll("#wsList .chip.done")].map(c=>getComputedStyle(c).visibility)}));
 check("D1. with reduced motion there is no copy and no hidden chip: the found chip is shown at once",rm.fly===0&&rm.landing===0&&rm.done.length===1&&rm.done[0]==="visible",JSON.stringify(rm));
 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the wordsearch-fly test itself crashed",false,String(e&&e.stack||e)); done(); });
