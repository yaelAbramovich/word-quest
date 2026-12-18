const {openApp,check,done,wordNames}=require("./helpers");
const {fake}=require("./fake-firebase");
// Owner's list, round 2 (2026-12-18). One test for the small layout items that have no test file of their own:
//  1  the story title is centered
//  2  the direction button (אנגלית ← עברית) is not shown inside a story opened from the cards summary
//  3  the letter J: a full-height J with a top bar, standing on the same line as the other letters (the files and fonts are in wordsearch-ux E1-E10)
//  4  the finished line of the cards round (סיימת את הסבב / ידעת x מתוך y) is centered
//  7  (the count line of the cards start screen is gone: tests/cards-ux.test.js C0)
//  8  hangman: air between the top bar and "למילה הבאה"
//  9  word search: the word chips are centered
//  10 words tab: the buttons of a word card are centered
//  (5 the removed-words card: tests/words-polish.test.js; 6 the crossword's new-puzzle button: tests/crossword-ux.test.js A1-A8)
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const SENT=[["Bo is a happy dog.","בו הוא כלב שמח."],["Bo runs in, and his tail wags and wags.","בו נכנס בריצה, והזנב שלו מכשכש."],["The cat sits on a bank.","החתולה יושבת על גדה."],["Bo sees the cat and barks.","בו רואה את החתולה ונובח."],["The cat jumps into the hedge.","החתולה קופצת אל הגדר החיה."],["Bo stops and smiles.","בו עוצר ומחייך."]];
const answer=()=>({result:{source:"ai",story:{title:"Bo and the Cat",sentences:SENT.map(([en,he])=>({en,he}))},usage:{kind:"stories",used:1,limit:5}}});
const center=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const g=document.createRange(); g.selectNodeContents(e); const r=g.getBoundingClientRect(), b=e.getBoundingClientRect(); return {text:(r.left+r.right)/2,box:(b.left+b.right)/2,align:getComputedStyle(e).textAlign}; },sel);

(async()=>{
 const names=wordNames();

 // ================= 1, 2, 4: the cards round, its summary and a story =================
 {
  const app=await openApp({weak:[],script:fake("mom@example.com"),before:async(pg)=>{
   await pg.route(SERVER,async(route)=>{ const r=route.request(); if(r.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
    route.fulfill({status:200,headers:{...CORS,"content-type":"application/json"},body:JSON.stringify(answer())}); }); }});
  const p=app.page; p.setDefaultTimeout(6000);
  await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart");
  await p.click("#cdStart");
  for(let i=0;i<60;i++){ if(await p.$(".cdsum")) break; if(!(await p.$("#cdShow"))) break; await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])"); await p.click(i<3?"#cdNo":i<5?"#cdMid":"#cdOk"); await p.waitForTimeout(20); }
  await p.waitForSelector(".cdsum");
  // 4: the finished line
  const mid=await p.evaluate(()=>{ const b=document.getElementById("cdBody").getBoundingClientRect(), mid=(b.left+b.right)/2, c=s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return (r.left+r.right)/2; };
   return {body:mid,chip:c("#cdBody .qchip.win"),count:c("#cdBody .cdtop .qcount"),chipText:(document.querySelector("#cdBody .qchip.win")||{textContent:""}).textContent.trim(),countText:(document.querySelector("#cdBody .cdtop .qcount")||{textContent:""}).textContent.trim()}; });
  check("4. the finished line of the cards round: `סיימת את הסבב` and `ידעת x מתוך y` are both centered in the middle of the card",mid.chip!==null&&mid.count!==null&&near(mid.chip,mid.body,1.5)&&near(mid.count,mid.body,1.5)&&mid.chipText==="סיימת את הסבב"&&/^ידעת \d+ מתוך \d+$/.test(mid.countText),JSON.stringify(mid));
  // 2: the direction button
  const row=()=>p.evaluate(()=>{ const d=document.getElementById("cdDir"), r=d&&d.closest(".tools"); return {display:r?getComputedStyle(r).display:null,h:d?Math.round(d.getBoundingClientRect().height):null}; });
  const s0=await row();
  check("2. in the summary the direction button (עברית ← אנגלית) is still shown, one slim row",s0.display!=="none"&&s0.h===40,JSON.stringify(s0));
  await p.click("#stBtn"); await p.waitForSelector(".story .strow");
  const s1=await row();
  check("2. inside the story the direction button is gone (its row is not displayed and has no height)",s1.display==="none"&&s1.h===0,JSON.stringify(s1));
  // 1: the title
  const t=await center(p,".story .sttitle");
  check("1. the story title is centered: text-align center, and the text sits in the middle of the story",!!t&&t.align==="center"&&near(t.text,t.box,1.5),JSON.stringify(t));
  const inner=await p.evaluate(()=>({toggle:!!document.getElementById("stToggle"),sound:!!document.getElementById("stSound")}));
  check("2. the story itself is untouched (read aloud and show-all buttons are there)",inner.toggle&&inner.sound,JSON.stringify(inner));
  await p.click("#stBack"); await p.waitForSelector("#stBtn");
  const s2=await row();
  check("2. back in the summary the direction button is shown again",s2.display!=="none"&&s2.h===40,JSON.stringify(s2));
  check("1-4. no page errors (cards, summary, story)",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }

 // ================= 8: hangman, 9: word search chips, 3: the J =================
 {
  const app=await openApp({}); const p=app.page; p.setDefaultTimeout(6000);
  await p.click("[data-tab=hangman]"); await p.waitForSelector("#hmNext");
  const g=await p.evaluate(()=>{ const a=document.querySelector("#view .gbar").getBoundingClientRect(), b=document.getElementById("hmNext").getBoundingClientRect(); return {gap:Math.round((b.top-a.bottom)*10)/10}; });
  check("8. hangman: there is 12 px of air between the top bar and `למילה הבאה`",near(g.gap,12,1),JSON.stringify(g));

  await p.click("[data-tab=wordsearch]"); await p.waitForSelector("#wsList .chip");
  const rows=await p.evaluate(()=>{ const box=document.getElementById("wsList").getBoundingClientRect(), by={};
   [...document.querySelectorAll("#wsList .chip")].forEach(c=>{ const r=c.getBoundingClientRect(), k=Math.round(r.top); (by[k]=by[k]||[]).push(r); });
   return {n:document.querySelectorAll("#wsList .chip").length,jc:getComputedStyle(document.getElementById("wsList")).justifyContent,rows:Object.values(by).map(r=>({k:r.length,left:Math.min(...r.map(x=>x.left))-box.left,right:box.right-Math.max(...r.map(x=>x.right))}))}; });
  check("9. word search: the word chips are centered: every row has the same room on its left and right",rows.n>=4&&rows.jc==="center"&&rows.rows.length>=1&&rows.rows.every(r=>near(r.left,r.right,2)),JSON.stringify(rows));
  check("9. ... and the chips use more than one row (so the test sees a short last row)",rows.rows.length>=2,JSON.stringify(rows));

  // 3: the J, drawn at 3x in the real grid cell, next to an H and an I
  const ctx=await p.context().browser().newContext({viewport:{width:390,height:800},deviceScaleFactor:3});
  const q=await ctx.newPage(); await q.addInitScript(()=>{ if(!localStorage.getItem("__s")){ localStorage.setItem("__s","1"); localStorage.setItem("wqPack","legacy"); } });
  await q.goto(p.url()); await q.click("[data-tab=wordsearch]"); await q.waitForSelector("#wsGrid .ws"); await q.waitForTimeout(300);
  await q.evaluate(()=>{ const c=[...document.querySelectorAll("#wsGrid .ws")]; c[0].textContent="J"; c[1].textContent="H"; });
  await q.evaluate(()=>document.fonts.load("600 20px WqJ","J")); await q.evaluate(()=>document.fonts.ready); await q.waitForTimeout(300);
  const metric=async n=>{ const buf=await q.locator(`#wsGrid .ws:nth-child(${n})`).screenshot();
   return q.evaluate(async b64=>{ const img=new Image(); img.src="data:image/png;base64,"+b64; await img.decode(); const c=document.createElement("canvas"); c.width=img.width; c.height=img.height; const x=c.getContext("2d"); x.drawImage(img,0,0);
    const d=x.getImageData(0,0,c.width,c.height).data, W=c.width, H=c.height, ink=(i,j)=>{ const k=(j*W+i)*4; return d[k]<140&&d[k+1]<140&&d[k+2]<150; };
    let y0=H,y1=-1,x0=W,x1=-1; for(let j=0;j<H;j++)for(let i=0;i<W;i++) if(ink(i,j)){ y0=Math.min(y0,j); y1=Math.max(y1,j); x0=Math.min(x0,i); x1=Math.max(x1,i); }
    if(y1<0) return null; const gh=y1-y0+1, gw=x1-x0+1, span=j=>{ let a=-1,z=-1; for(let i=0;i<W;i++) if(ink(i,j)){ if(a<0)a=i; z=i; } return a<0?0:z-a+1; };
    return {W,y0,y1,gh,gw,top:span(y0+Math.round(gh*0.06))/gw}; },buf.toString("base64")); };
  const mJ=await metric(1), mH=await metric(2); await ctx.close();
  check("3. the J is as tall as the other capitals and stands on the same line (top and bottom within 1 pixel at 3x)",!!mJ&&!!mH&&mJ.W>=90&&Math.abs(mJ.y0-mH.y0)<=1&&Math.abs(mJ.y1-mH.y1)<=1,JSON.stringify([mJ,mH]));
  check("3. the J has a top bar: at its very top the ink covers more than half of the letter's width (the old Fredoka J had no bar: 29%)",!!mJ&&mJ.top>=0.5,JSON.stringify(mJ));
  check("3. no page errors (hangman, word search)",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }

 // ================= 10: the buttons of a word card are centered =================
 {
  const app=await openApp({removed:names.slice(0,2)}); const p=app.page; p.setDefaultTimeout(6000);
  await p.click("[data-tab=addwords]"); await p.waitForSelector("#awMain .wc");
  const measure=()=>p.evaluate(()=>[...document.querySelectorAll("#awMain .wc")].slice(0,4).map(li=>{ const a=li.querySelector(".wc-acts"), b=a.getBoundingClientRect(), bs=[...a.querySelectorAll("button")].map(x=>x.getBoundingClientRect()), l=Math.min(...bs.map(x=>x.left)), r=Math.max(...bs.map(x=>x.right));
   return {jc:getComputedStyle(a).justifyContent,n:bs.length,left:l-b.left,right:b.right-r}; }));
  const m=await measure();
  check("10. the action buttons of every word card are centered (same room on the left and the right)",m.length>=3&&m.every(x=>x.jc==="center"&&x.n===4&&near(x.left,x.right,2)),JSON.stringify(m));
  await p.click("[data-filter=removed]"); await p.waitForTimeout(150);
  const r=await measure();
  check("10. the buttons of a removed word (round 3: return, delete, sound) are centered too",r.length===2&&r.every(x=>x.n===3&&near(x.left,x.right,2)),JSON.stringify(r));
  check("10. no page errors (words tab)",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }
 done();
})().catch(e=>{ check("the round-2 test itself crashed",false,String(e&&e.stack||e)); done(); });
