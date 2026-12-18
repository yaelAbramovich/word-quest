"use strict";
// Text pass, part 1 (round 1, item 2): the five game screens and their shared parts say less.
// Help windows: one short sentence plus a short line or two; the meaning a first-time player needs is still there; no gendered forms.
// Messages, warnings, empty states and the confirm of the reset line are short and in the neutral/plural form.
const {openApp,check,done}=require("./helpers");
const heWords=t=>String(t).split(/\s+/).filter(x=>/[א-ת]/.test(x)).length;
const GENDERED=/בחרי|לחצי|גלי |הקשיבי|כתבי|מכירה טוב|סימנת|שהסרת|הסרת /;
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const app=await openApp({strong:names.slice(0,3),weak:names.slice(3,10)}); const {page}=app; page.setDefaultTimeout(4000);

 // ---- the help windows: <= 30 Hebrew words without the title (was 36 to 130), at most 3 paragraphs, and the key meaning is kept ----
 const need={
  cards:["הצגת תשובה","כמעט ידעתי","לא ידעתי"],
  quiz:["משמעות","הקשר","שליפה","האזנה"],
  hangman:["6 חיים","רמז"],
  wordsearch:["גוררים","אתגר"],
  crossword:["אופקי","אנכי","רמז"]
 };
 for(const g of Object.keys(need)){
  await page.click(`[data-tab=${g}]`);
  await page.click(".helpbtn"); await page.waitForSelector(".helpsheet");
  const h=await page.evaluate(()=>{ const s=document.querySelector(".helpsheet"); const ps=[...s.querySelectorAll("p")]; return {text:ps.map(p=>p.textContent).join(" "),paras:ps.length,title:s.querySelector("h3").textContent.trim()}; });
  const n=heWords(h.text);
  check(`${g}: the help is short (${n} Hebrew words besides the title, at most 30)`,n>0&&n<=30,h.text);
  check(`${g}: at most 3 short paragraphs`,h.paras>=1&&h.paras<=3,String(h.paras));
  check(`${g}: the help still says what a first-time player needs (${need[g].join(" / ")})`,need[g].every(x=>h.text.includes(x)),h.text);
  check(`${g}: the help is in the neutral/plural form`,!GENDERED.test(h.text),h.text);
  await page.click(".helpclose");
 }

 // ---- the shared choice box and the list ----
 const sel=await page.evaluate(()=>{ const s=document.getElementById("scopeSel"); return s?s.getAttribute("aria-label"):null; });
 check("the word list has a short aria-label",!!sel&&heWords(sel)<=2,String(sel));
 await page.evaluate(()=>{ store.set("wqScopeShared","1"); store.set("wqScopeSharedValue","weak"); });
 await page.click("[data-tab=quiz]");
 const lock=(await page.textContent(".scopelock")).replace(/\s+/g," ").trim();
 check("the shared-choice box: one short name + the current choice + a 3-word pointer to the Words tab",lock.includes("בחירה משותפת")&&lock.includes("חלשות (7)")&&/שינוי: לשונית מילים/.test(lock)&&!/לשינוי/.test(lock),lock);
 await page.evaluate(()=>{ store.set("wqScopeShared","0"); });

 // ---- warnings and empty states: short, no 'in this game you need' sentences ----
 const app2=await openApp({pack:"starter"}); const q=app2.page; q.setDefaultTimeout(4000);   // a new device: every word is new, so "strong" is empty and "missed" has no cards
 await q.evaluate(()=>{ ["wordsearch","crossword","quiz","hangman"].forEach(g=>store.set("wqScope_"+g,"strong")); store.set("wqScope_cards","missed"); });
 const gate=async tab=>{ await q.click(`[data-tab=${tab}]`); return (await q.textContent("#gMsg .gwarn")).trim(); };
 const ws=await gate("wordsearch"), cw=await gate("crossword"), qz=await gate("quiz"), hm=await gate("hangman");
 check("word search with too few words: one short line with the number of words found",/^צריך לפחות 3 מילים \(3–10 אותיות\)\. בבחירה הזו יש 0\.$/.test(ws),ws);
 check("crossword with too few words: one short line (the long advice about 5+ is gone)",/^צריך לפחות 4 מילים \(3–11 אותיות\)\. בבחירה הזו יש 0\.$/.test(cw)&&!cw.includes("כדאי"),cw);
 check("quiz and hangman with no words: the short message",qz==="אין מילים בבחירה הזו"&&hm==="אין מילים בבחירה הזו",qz+" | "+hm);
 await q.click("[data-tab=cards]");
 check("flashcards with nothing in 'לא ידעתי': the short neutral message",(await q.textContent("#cdBody .gwarn")).trim()==="אין כרטיסים ב״לא ידעתי״");
 check("no page errors (new device)",app2.errors.length===0,app2.errors.join("|"));
 await app2.close();

 // ---- the quiz: the feedback after a wrong answer is one short line ----
 await page.click("[data-tab=quiz]"); await page.click(".mode[data-mode=meaning]");
 await page.evaluate(()=>{ const w=words.find(x=>x.w===document.getElementById("wordBtn").dataset.say); [...document.querySelectorAll("#qgame .answer")].find(b=>b.querySelector(".at").textContent.trim()!==w.he).click(); });
 const fb=(await page.textContent("#feedback .fbt")).trim();
 check("a wrong answer says one short line ('לא נורא — ככה לומדים.')",fb==="לא נורא — ככה לומדים.",fb);

 // ---- the shared parts: the known button, the sound toast, the reset confirm ----
 const card=await page.evaluate(()=>wordCard(words[0],"",false));
 check("the word card's 'known' button is in the plural form (not the feminine 'מכירה')",card.includes("✓ מכירים טוב — להסיר מהמשחקים")&&!/מכירה/.test(card),card.slice(0,200));
 await page.evaluate(()=>{ muted=true; say(["x"],true); });
 check("the 'sound is off' toast is just 'הקול כבוי'",(await page.textContent(".toast")).trim()==="הקול כבוי");
 await page.evaluate(()=>{ muted=false; });
 let confirmText=null; page.once("dialog",d=>{ confirmText=d.message(); d.dismiss(); });
 await page.click("#reset");
 check("the reset line's confirm is one short question",confirmText==="לאפס את כל ההתקדמות?",String(confirmText));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
