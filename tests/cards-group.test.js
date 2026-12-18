const {openApp,check,done,wordNames}=require("./helpers");
// Flashcards, round 4 (owner's idea): at the end of a round a button makes a GROUP from the words that were not known / almost known, to play with them in the games.
//  - 4 words or more (the minimum of a group): "יצירת קבוצה מ־n המילים"; fewer: no button. The group is named by the day; the list at the top of every game has it at once.
//  - with a group already: the new words are ADDED to it (name and old words stay); nothing is replaced. Removed (done) words never go in.
const J=JSON.stringify;
const sameSet=(a,b)=>a.length===b.length&&[...a].sort().join("|")===[...b].sort().join("|");
(async()=>{
 const names=wordNames();   // the 19 words of the old pack
 async function play(p,no,mid){
  await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart"); await p.click("#cdStart");
  for(let i=0;i<60;i++){ if(await p.$(".cdsum")) break; if(!(await p.$("#cdShow"))) break;
   const w=(await p.textContent("#cdBody .word")).trim(); await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])");
   await p.click(no.includes(w)?"#cdNo":mid.includes(w)?"#cdMid":"#cdOk"); await p.waitForTimeout(25); }
  await p.waitForSelector(".cdsum");
 }
 const grpState=(p)=>p.evaluate(()=>({g:JSON.parse(localStorage.getItem("wqGroup")||"null"),btn:(document.getElementById("cdGrp")||{textContent:null}).textContent&&document.getElementById("cdGrp").textContent.trim(),ok:(document.querySelector(".cdgrpok")||{textContent:null}).textContent,opt:(()=>{ const o=document.querySelector('#scopeSel option[value="group"]'); return o?o.textContent:null; })()}));

 // ---- A. no group yet: 5 not known + 2 almost = 7 words ----
 {
  const app=await openApp(); const p=app.page; p.setDefaultTimeout(6000);
  const no=names.slice(0,5), mid=names.slice(5,7);
  await play(p,no,mid);
  let s=await grpState(p);
  check("A1. at the end of the round there is the button `יצירת קבוצה מ־7 המילים` (not known + almost known), and no group yet",s.btn==="יצירת קבוצה מ־7 המילים"&&s.g===null&&s.opt===null,J(s));
  await p.click("#cdGrp"); s=await grpState(p);
  check("A2. pressing it makes the group: named by the day (`לא ידעתי · d.m`), holding exactly the 7 words",!!s.g&&/^לא ידעתי · \d{1,2}\.\d{1,2}$/.test(s.g.name)&&sameSet(s.g.words,[...no,...mid]),J(s.g));
  check("A3. the button is replaced by a confirmation that says the group was made and how to use it (the list at the top of every game)",s.btn===null&&/נוצרה קבוצה/.test(s.ok)&&s.ok.includes("(7 מילים)")&&/ברשימה שבראש כל משחק/.test(s.ok),J(s.ok));
  check("A4. the list at the top of this game has the group at once (name and 7), without leaving the summary",!!s.opt&&s.opt.includes(s.g.name)&&s.opt.includes("(7)"),J(s.opt));
  // play with the group in the same game and in another game
  await p.selectOption("#scopeSel","group"); await p.waitForSelector("#cdStart");
  await p.click("#cdStart"); await p.waitForSelector("#cdShow");
  const counter=(await p.textContent(".qcount.cdleft")).trim();
  check("A5. choosing the group in the list: the next round has exactly its 7 cards (1/7)",counter==="1/7",counter);
  await p.click("[data-tab=hangman]"); await p.waitForSelector("#scopeSel");
  const hm=await p.evaluate(()=>({opts:[...document.querySelectorAll("#scopeSel option")].map(o=>o.value),cur:document.getElementById("scopeSel").value}));
  check("A6. the other games list the group too, and it is NOT chosen for you (you choose)",hm.opts.includes("group")&&hm.cur!=="group",J(hm));
  check("A7. no page errors",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }
 // ---- B. 3 words only: no button ----
 {
  const app=await openApp(); const p=app.page; p.setDefaultTimeout(6000);
  await play(p,names.slice(0,2),names.slice(2,3));
  const s=await grpState(p);
  check("B1. with only 3 words not known (less than the 4 a group needs) there is no group button",s.btn===null&&s.g===null,J(s));
  await app.close();
 }
 // ---- C. a group exists: the words are ADDED, the name and the old words stay ----
 {
  const old=names.slice(10,14);
  const app=await openApp({storage:{wqGroup:{name:"קבוצה שלי",words:old}}}); const p=app.page; p.setDefaultTimeout(6000);
  const no=[names[0],names[1],names[2],old[0]], mid=[names[3]];   // one of the five is already in the group
  await play(p,no,mid);
  let s=await grpState(p);
  check("C1. with a group the button says `הוספה לקבוצה ״קבוצה שלי״ (4 מילים)`: only the words that are not in it yet are counted",s.btn==="הוספה לקבוצה ״קבוצה שלי״ (4 מילים)",J(s.btn));
  await p.click("#cdGrp"); s=await grpState(p);
  check("C2. the 4 new words are added after the old ones; the name and the old words stay; no word twice",s.g.name==="קבוצה שלי"&&sameSet(s.g.words,[...old,names[0],names[1],names[2],names[3]])&&new Set(s.g.words).size===s.g.words.length,J(s.g));
  check("C3. the confirmation says 4 words were added to the group",/נוספו 4 מילים לקבוצה ״קבוצה שלי״/.test(s.ok)&&s.btn===null,J(s.ok));
  check("C4. no page errors",app.errors.length===0,app.errors.join("|"));
  await app.close();
 }
 // ---- D. every missed word is in the group already: no button; removed words never go in ----
 {
  const grp=names.slice(0,5);
  const app=await openApp({removed:[names[8]],storage:{wqGroup:{name:"כולן",words:grp}}}); const p=app.page; p.setDefaultTimeout(6000);
  await play(p,grp,[]);
  let s=await grpState(p);
  check("D1. when all the missed words are in the group already there is no button",s.btn===null,J(s.btn));
  await app.close();
  const app2=await openApp({removed:[names[8]]}); const q=app2.page; q.setDefaultTimeout(6000);
  await play(q,[names[8],names[0],names[1],names[2],names[3]],[]);   // the removed word is among the not known ones
  s=await grpState(q);
  check("D2. a removed (done) word that was marked not known is NOT put in the group: 4 words, not 5",s.btn==="יצירת קבוצה מ־4 המילים",J(s.btn));
  await q.click("#cdGrp"); s=await grpState(q);
  check("D3. ... the group holds the 4 active words",!!s.g&&sameSet(s.g.words,[names[0],names[1],names[2],names[3]]),J(s.g));
  await app2.close();
 }
 done();
})().catch(e=>{ check("the cards-group test itself crashed",false,String(e&&e.stack||e)); done(); });
