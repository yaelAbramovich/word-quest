const {openApp,check,done}=require("./helpers");
// Owner's list, round 3 (2026-12-19). (1 hangman without end sentences: tests/hangman-ux.test.js D1-D3 and C8, hangman-win.test.js A6/A10)
//  2  word search: a word that is found goes DOWN the list (the words not found yet stay on top)
//  3  crossword: air between the top bar and the board (8 px, about 2 mm)
//  4  removed words: line 1 = sentences + explanation (always both; an empty one says (0) and cannot be opened), line 2 = return, delete, sound; both lines and the word + translation are centered
const near=(a,b,t)=>Math.abs(a-b)<=t;
const mk=(w,he,m,exs)=>({w,he,m,ex:exs[0]||"",exs,custom:1});
const occurrences=(g,L)=>{ const out=[]; for(let r=0;r<10;r++)for(let c=0;c<10;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]]){ let ok=true; for(let i=0;i<L.length&&ok;i++){ const rr=r+dr*i, cc=c+dc*i; if(rr<0||cc<0||rr>9||cc>9||g[rr][cc]!==L[i]) ok=false; } if(ok) out.push(Array.from({length:L.length},(_,i)=>[r+dr*i,c+dc*i])); } return out; };
(async()=>{
 // ================= 4: the removed-words card =================
 {
  const custom=[mk("both","שניהם","יש הסבר.",["One.","Two."]),mk("sentonly","משפט","",["Only a sentence."]),mk("explonly","הסבר","רק הסבר.",[]),mk("nothing","ריק","",[]),mk("normalone","רגיל","הסבר רגיל",["A normal sentence."])];
  const app=await openApp({storage:{wqCustom:custom,wqHidden:["both","sentonly","explonly","nothing"]}}); const p=app.page; p.setDefaultTimeout(6000);
  await p.evaluate(()=>{ window.speak=()=>{}; window.say=()=>{}; });
  await p.click("[data-tab=addwords]"); await p.waitForSelector("#awMain .wc");
  // a normal card first (it must be unchanged)
  const norm=await p.evaluate(()=>{ const li=[...document.querySelectorAll("#awMain .wc")].find(x=>x.querySelector("b").textContent==="normalone"); return {togs:[...li.querySelectorAll(".togs button")].map(b=>b.className+"|"+b.textContent.trim().replace(/\s+/g," ")),acts:li.querySelectorAll(".wc-acts button").length,disabled:li.querySelectorAll("button:disabled").length,gone:li.classList.contains("gone")}; });
  check("A0. a normal card is unchanged: the speaker is in the toggle line, four action buttons, no disabled (0) button, not `gone`",norm.togs.length===3&&/wc-say/.test(norm.togs[2])&&norm.acts===4&&norm.disabled===0&&!norm.gone,JSON.stringify(norm));
  await p.click("[data-filter=removed]"); await p.waitForTimeout(150);
  const cards=await p.evaluate(()=>[...document.querySelectorAll("#awMain .wc")].map(li=>{
   const R=e=>{ const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}; };
   const card=R(li), cs=getComputedStyle(li), padL=parseFloat(cs.paddingLeft)+parseFloat(cs.borderLeftWidth), padR=parseFloat(cs.paddingRight)+parseFloat(cs.borderRightWidth);
   const inner={l:card.l+padL,r:card.r-padR}, mid=(inner.l+inner.r)/2;
   const group=els=>{ const b=els.map(R); return {l:Math.min(...b.map(x=>x.l)),r:Math.max(...b.map(x=>x.r)),t:Math.min(...b.map(x=>x.t)),b:Math.max(...b.map(x=>x.b))}; };
   const togs=[...li.querySelectorAll(".togs button")], acts=[...li.querySelectorAll(".wc-acts button")];
   const top=document.createRange(); top.selectNodeContents(li.querySelector(".wc-top")); const tr=top.getBoundingClientRect();
   const tg=group(togs), ag=group(acts);
   return {w:li.querySelector("b").textContent,gone:li.classList.contains("gone"),
    togs:togs.map(b=>({t:b.textContent.trim().replace(/\s+/g," "),dis:b.disabled,aria:b.getAttribute("aria-disabled"),exp:b.getAttribute("aria-expanded"),toggle:b.hasAttribute("data-extoggle")||b.hasAttribute("data-mtoggle")})),
    acts:acts.map(b=>({k:b.hasAttribute("data-restore")?"restore":b.hasAttribute("data-delword")?"delete":b.hasAttribute("data-say")?"say":"?",w:Math.round(b.getBoundingClientRect().width),h:Math.round(b.getBoundingClientRect().height),t:b.textContent.trim()})),
    togsCenter:(tg.l+tg.r)/2-mid,actsCenter:(ag.l+ag.r)/2-mid,topCenter:(tr.left+tr.right)/2-mid,togsAboveActs:tg.b<=ag.t+0.5,oneRowEach:togs.every(b=>Math.abs(b.getBoundingClientRect().top-togs[0].getBoundingClientRect().top)<=1)&&acts.every(b=>Math.abs(b.getBoundingClientRect().top-acts[0].getBoundingClientRect().top)<=1)};
  }));
  const by=n=>cards.find(c=>c.w===n);
  check("A1. four removed words are shown as cards of the new kind (class `gone`)",cards.length===4&&cards.every(c=>c.gone),JSON.stringify(cards.map(c=>[c.w,c.gone])));
  check("A2. line 1 always has BOTH toggles: with content `משפטים (2) ▾` and `הסבר ▾`; an empty one says (0) and is disabled (aria-disabled)",
   by("both").togs.map(t=>t.t).join("|")==="משפטים (2) ▾|הסבר ▾"&&by("both").togs.every(t=>!t.dis&&t.toggle)&&
   by("sentonly").togs.map(t=>t.t).join("|")==="משפטים (1) ▾|הסבר (0)"&&by("sentonly").togs[1].dis&&by("sentonly").togs[1].aria==="true"&&
   by("explonly").togs.map(t=>t.t).join("|")==="משפטים (0)|הסבר ▾"&&by("explonly").togs[0].dis&&
   by("nothing").togs.map(t=>t.t).join("|")==="משפטים (0)|הסבר (0)"&&by("nothing").togs.every(t=>t.dis&&!t.toggle),JSON.stringify(cards.map(c=>[c.w,c.togs.map(t=>t.t+(t.dis?" (disabled)":""))])));
  check("A3. line 2 has three icon buttons in the order return, delete, sound: 36 x 36, no text",cards.every(c=>c.acts.map(a=>a.k).join()==="restore,delete,say"&&c.acts.every(a=>a.w===36&&a.h===36&&a.t==="")),JSON.stringify(cards[0].acts));
  check("A4. the toggle line is above the button line, and each is ONE row",cards.every(c=>c.togsAboveActs&&c.oneRowEach),JSON.stringify(cards.map(c=>[c.togsAboveActs,c.oneRowEach])));
  check("A5. both lines are centered in the card (within 2 px of the middle)",cards.every(c=>Math.abs(c.togsCenter)<=2&&Math.abs(c.actsCenter)<=2),JSON.stringify(cards.map(c=>[c.togsCenter,c.actsCenter])));
  check("A6. the word and its translation are centered in the card (within 2 px of the middle)",cards.every(c=>Math.abs(c.topCenter)<=2),JSON.stringify(cards.map(c=>c.topCenter)));
  // a disabled toggle cannot be opened; a full one opens
  await p.evaluate(()=>{ const li=[...document.querySelectorAll("#awMain .wc")].find(x=>x.querySelector("b").textContent==="nothing"); li.querySelectorAll(".togs button").forEach(b=>b.click()); });
  const none=await p.evaluate(()=>{ const li=[...document.querySelectorAll("#awMain .wc")].find(x=>x.querySelector("b").textContent==="nothing"); return li.querySelectorAll(".ex-line").length; });
  check("A7. pressing a (0) button does nothing: nothing opens",none===0,String(none));
  await p.click('#awMain [data-mtoggle="both"]'); await p.click('#awMain [data-extoggle="both"]');
  const open=await p.evaluate(()=>{ const li=[...document.querySelectorAll("#awMain .wc")].find(x=>x.querySelector("b").textContent==="both"); return {m:li.querySelector(".mtxt")?li.querySelector(".mtxt").textContent.trim():null,sent:[...li.querySelectorAll(".ex-line .sent")].map(e=>e.textContent.trim()).filter(Boolean)}; });
  check("A8. the full toggles still open: the explanation and the two sentences",open.m==="יש הסבר."&&open.sent.includes("One.")&&open.sent.includes("Two."),JSON.stringify(open));
  // return, delete and sound still work
  const said=await p.evaluate(()=>{ window.__said=[]; const orig=window.speak; window.speak=(w)=>{ window.__said.push(w); }; document.querySelector('#awMain [data-say="sentonly"]').click(); window.speak=orig; return window.__said; });
  check("A9. the sound button of the button line speaks the word",said.length===1&&said[0]==="sentonly",JSON.stringify(said));
  await p.click('#awMain [data-restore="sentonly"]'); await p.waitForTimeout(150);
  const back=await p.evaluate(()=>({removed:[...document.querySelectorAll("#awMain .wc b")].map(b=>b.textContent),hidden:JSON.parse(localStorage.getItem("wqHidden")||"[]")}));
  check("A10. `return` brings the word back (it leaves the removed list and the wqHidden list)",!back.removed.includes("sentonly")&&!back.hidden.includes("sentonly")&&back.hidden.length===3,JSON.stringify(back));
  p.once("dialog",d=>d.accept()); await p.click('#awMain [data-delword="nothing"]'); await p.waitForTimeout(200);
  const del=await p.evaluate(()=>({has:allWords.some(w=>w.w==="nothing"),shown:[...document.querySelectorAll("#awMain .wc b")].map(b=>b.textContent)}));
  check("A11. `delete` still asks and deletes the word for good",!del.has&&!del.shown.includes("nothing"),JSON.stringify(del));
  check("A12. no page errors (removed words)",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }

 // ================= 2 and 3: word search and crossword =================
 {
  const app=await openApp(); const p=app.page; p.setDefaultTimeout(8000);
  await p.click("[data-tab=wordsearch]"); await p.waitForSelector("#wsGrid .ws"); await p.waitForTimeout(300);
  const info=()=>p.evaluate(()=>({g:Array.from({length:10},(_,r)=>Array.from({length:10},(_,c)=>document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).textContent.trim())),chips:[...document.querySelectorAll("#wsList .chip")].map(e=>({w:(e.querySelector("[dir=ltr]")||e).textContent.replace(/[^a-z ]/gi,"").trim().toUpperCase(),done:e.classList.contains("done"),cls:e.className}))}));
  let I=await info();
  for(let t=0;t<8&&I.chips.length<5;t++){ await p.click("#wsNew"); await p.waitForTimeout(250); I=await info(); }
  const names0=I.chips.map(c=>c.w);
  const center=(r,c)=>p.evaluate(([r,c])=>{ const q=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`).getBoundingClientRect(); return {x:q.left+q.width/2,y:q.top+q.height/2}; },[r,c]);
  const drag=async(cells)=>{ await p.evaluate(()=>document.getElementById("wsGrid").scrollIntoView({block:"center"})); await p.waitForTimeout(80); const a=await center(...cells[0]), z=await center(...cells[cells.length-1]); await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(z.x,z.y,{steps:6}); await p.waitForTimeout(100); await p.mouse.up(); await p.waitForTimeout(300); };
  const find=async(w)=>{ const o=occurrences(I.g,w.replace(/ /g,""))[0]; if(o) await drag(o); return !!o; };
  // find the 2nd word of the list first, then the 4th: they must go to the bottom in that order
  const w2=names0[1], w4=names0[3];
  const ok=(await find(w2))&&(await find(w4));
  const J1=await info(), order=J1.chips.map(c=>(c.done?"*":"")+c.w);
  const want=[...names0.filter((w,i)=>i!==1&&i!==3),w2,w4].map((w,i,a)=>(i>=a.length-2?"*":"")+w);
  check("B1. a found word goes DOWN the list: the words not found yet keep their order on top, the found ones follow in the order they were found",ok&&J1.chips.length===names0.length&&J(order)===J(want),J([order,want]));
  const doneTop=J1.chips.findIndex(c=>c.done);
  check("B2. no found word sits above a word that is not found yet",doneTop>=0&&J1.chips.slice(doneTop).every(c=>c.done)&&J1.chips.slice(0,doneTop).every(c=>!c.done),J(J1.chips.map(c=>c.done)));
  // the colour of a found chip is the colour of its word's own number: the same as its letters on the board
  const colours=await p.evaluate(()=>{ const out=[]; document.querySelectorAll("#wsList .chip.done").forEach(ch=>{ const k=(ch.className.match(/\bw(\d)\b/)||[])[1]; out.push(k); }); const cell=[...new Set([...document.querySelectorAll("#wsGrid .ws.found")].map(c=>(c.className.match(/\bw(\d)\b/)||[])[1]))]; return {chips:out,cells:cell}; });
  check("B3. every found chip has the colour of letters found on the board (its own colour is kept after the move)",colours.chips.length===2&&colours.chips.every(k=>colours.cells.includes(k)),J(colours));
  await p.click("#wsNew"); await p.waitForTimeout(250);
  const J2=await info();
  check("B4. a new puzzle: nothing is found, all chips are in the list's normal order again",J2.chips.length>=4&&J2.chips.every(c=>!c.done),J(J2.chips.map(c=>c.done)));

  await p.click("[data-tab=crossword]"); await p.waitForSelector("#cwGrid .cx"); await p.waitForTimeout(200);
  const gap=await p.evaluate(()=>{ const a=document.querySelector("#view .gbar").getBoundingClientRect(), b=document.getElementById("cwWrap").getBoundingClientRect(); return Math.round((b.top-a.bottom)*10)/10; });
  check("C1. crossword: there is 8 px (about 2 mm) between the top bar and the board",near(gap,8,1),String(gap));
  check("Z. no page errors (word search, crossword)",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }
 done();
})().catch(e=>{ check("the round-3 test itself crashed",false,String(e&&e.stack||e)); done(); });
function J(x){ return JSON.stringify(x); }
