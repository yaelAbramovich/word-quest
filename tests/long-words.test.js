const {openApp,check,done}=require("./helpers");
const {scan}=require("./split-words");
// Very long English words (16 to 21 letters) are never cut in the middle (28 December 2026). Before: in the Words list and the group box the word was limited to
// 55% of the row, on the flashcard (front and back) and in the quiz question it was a fixed 34 or 44 px, so "incomprehensibilities" became "incomprehensibil" / "ities".
// Now: in the Words list the meaning goes under a long word, and a big word (flashcard, quiz) gets smaller letters until it fits. A normal word keeps its size.

const LONG=[
 ["incomprehensibilities","דברים שאי אפשר להבין, מורכבויות, חידות, תעלומות"],["characteristically","באופן אופייני, כצפוי מאדם כזה, כרגיל אצלו"],
 ["misunderstandings","אי הבנות, טעויות בהבנה, מריבות קטנות על לא דבר"],["responsibilities","אחריות, חובות, משימות שמוטלות על אדם מסוים"],
 ["unconstitutional","בניגוד לחוקה, לא חוקי, אסור על פי החוק הבסיסי"],["indistinguishable","בלתי ניתן להבחנה, זהה לגמרי, לא ניתן להפריד"],
 ["internationalization","בינאום, הפיכה לבינלאומי, התאמה לשפות ותרבויות"],["counterproductive","הפוך מהמצופה, מזיק למטרה, גורם לתוצאה הפוכה"],
 ["disproportionately","באופן לא מידתי, יותר מדי, בחוסר פרופורציה"],["uncharacteristically","בניגוד לאופי, באופן יוצא דופן, לא כרגיל"],
];
const mk=([w,he])=>({w,he,m:"",ex:`It was ${w} hard.`,exs:[`It was ${w} hard.`],custom:1});
const GAMES=["quiz","hangman","wordsearch","crossword","cards"];
const groupOnly=(list)=>Object.assign({wqCustom:list.map(mk),wqGroup:{name:"ארוכות",words:list.map((x)=>x[0])}},...GAMES.map((g)=>({["wqScope_"+g]:"group"})));   // every game plays only these words

// the big word on the screen: its box, its size, and if its letters spill out of the box
const bigWord=(p,css)=>p.evaluate((css)=>{ const e=document.querySelector(css); if(!e) return null; const cs=getComputedStyle(e); return {text:e.textContent.trim(),size:parseFloat(cs.fontSize),fits:e.scrollWidth<=e.clientWidth+1,box:Math.round(e.clientWidth)}; },css);

(async()=>{
 // the check itself must see a break: a 22 px box cuts "skim"
 {
  const a=await openApp(); const p=a.page;
  await p.evaluate(()=>{ const d=document.createElement("div"); d.style.cssText="width:22px;overflow-wrap:anywhere;font-size:20px"; d.textContent="skim"; document.body.appendChild(d); });
  check("0. the check can see a cut word (a 22 px box cuts \"skim\")",(await scan(p)).length===1,"");
  await a.close();
 }
 for(const W of [320,360,390,430]){
  const a=await openApp({storage:groupOnly(LONG)}); const p=a.page; p.setDefaultTimeout(5000);
  await p.setViewportSize({width:W,height:800});
  const tag=`${W} px`;

  // A. the Words tab and the group box
  await p.click("[data-tab=addwords]"); await p.waitForTimeout(150);
  const wl=await scan(p);
  check(`${tag}, Words tab: no long word is cut in the middle`,wl.length===0,wl.join(" | "));
  await p.click("#grpBox > summary"); await p.waitForTimeout(150);
  const gb=await scan(p);
  check(`${tag}, group box: no long word is cut in the middle`,gb.length===0,gb.join(" | "));
  const rows=await p.evaluate(()=>{ const r=[...document.querySelectorAll("li.wc")].filter((x)=>/incomprehensibilities/.test(x.textContent)); return r.map((x)=>({he:!!x.querySelector(".wc-he")&&x.querySelector(".wc-he").textContent.trim().length>5,over:x.scrollWidth>x.clientWidth+1})); });
  check(`${tag}, Words tab: the row of the longest word still shows its Hebrew meaning and does not spill out`,rows.length>=1&&rows.every((r)=>r.he&&!r.over),JSON.stringify(rows));

  // B. flashcards: the front and the back of every card (all ten are long words)
  await p.click("[data-tab=cards]"); await p.click("#cdStart");
  const cut=[], sizes=[], spill=[];
  for(let i=0;i<10&&!(await p.$(".cdsum"));i++){
   for(const s of (await scan(p))) cut.push("front: "+s);
   const f=await bigWord(p,".cdcard .word"); if(f){ sizes.push(f.size); if(!f.fits) spill.push(f.text); }
   await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])");
   for(const s of (await scan(p))) cut.push("back: "+s);
   await p.click("#cdNo");
  }
  check(`${tag}, flashcards: no long word is cut, on the front or on the back (10 cards)`,cut.length===0&&sizes.length===10,cut.slice(0,4).join(" | ")+" cards:"+sizes.length);
  check(`${tag}, flashcards: the letters are never bigger than 34 px or smaller than 14 px, they stay inside the card, and on the narrowest phone every long word needed smaller letters`,sizes.every((s)=>s<=34&&s>=14)&&spill.length===0&&(W>320||sizes.every((s)=>s<34)),JSON.stringify(sizes)+" "+spill.join());

  // C. quiz, "meaning": the English word is the question
  await p.click("[data-tab=quiz]"); await p.waitForTimeout(200);
  { const m=await p.$("[data-mode=meaning]"); if(m) await m.click(); await p.waitForTimeout(150); }
  const qcut=[], qsize=[];
  for(let i=0;i<6;i++){
   for(const s of (await scan(p))) qcut.push("question: "+s);
   const q=await bigWord(p,"#wordBtn"); if(q){ qsize.push(q.size); if(!q.fits) qcut.push("spills: "+q.text); }
   const ans=await p.$(".answer"); if(!ans) break; await ans.click(); await p.waitForTimeout(80);
   for(const s of (await scan(p))) qcut.push("after the answer: "+s);
   const nx=await p.$("#next:not([disabled])"); if(nx) await nx.click(); await p.waitForTimeout(80);
  }
  check(`${tag}, quiz question: no long word is cut (6 questions, before and after the answer)`,qcut.length===0&&qsize.length===6,qcut.slice(0,4).join(" | ")+" questions:"+qsize.length);
  check(`${tag}, quiz question: the letters are never bigger than 44 px or smaller than 14 px, and on the narrowest phone every long word needed smaller letters`,qsize.every((s)=>s<=44&&s>=14)&&(W>320||qsize.every((s)=>s<44)),JSON.stringify(qsize));
  check(`${tag}: no page errors`,a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // D. a normal word keeps its size: 44 px in the quiz, 44 px on a card (34 px for a word over 10 letters); nothing shrinks for a short word
 {
  const a=await openApp({storage:groupOnly([["anchor","עוגן"],["candle","נר"],["pebble","חלוק נחל"],["quiver","לרעוד"],["ribbon","סרט"],["button","כפתור"],["pillow","כרית"],["teapot","קנקן תה"],["feather","נוצה"],["lantern","פנס"]])});
  const p=a.page; p.setDefaultTimeout(5000);
  await p.click("[data-tab=cards]"); await p.click("#cdStart"); await p.waitForSelector(".cdcard .word");
  const c=await bigWord(p,".cdcard .word");
  check("D1. a short word on a flashcard keeps its 44 px letters",!!c&&c.size===44&&c.fits,JSON.stringify(c));
  await p.click("[data-tab=quiz]"); await p.waitForTimeout(200); { const m=await p.$("[data-mode=meaning]"); if(m) await m.click(); await p.waitForTimeout(150); }
  const q=await bigWord(p,"#wordBtn");
  check("D2. a short word in the quiz question keeps its 44 px letters",!!q&&q.size===44&&q.fits,JSON.stringify(q));
  check("D3. no page errors (short words)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }
 // E. a phrase with spaces may wrap, but only between its words; an even longer word (28 letters) never spills out of its card
 {
  const a=await openApp({storage:groupOnly([["take something off","להסיר משהו"],["antidisestablishmentarianism","התנגדות להפרדת הכנסייה מהמדינה"],...LONG.slice(0,8)])});
  const p=a.page; p.setDefaultTimeout(5000); await p.setViewportSize({width:320,height:800});
  await p.click("[data-tab=cards]"); await p.click("#cdStart");
  const cut=[], spill=[]; let seen28=false, seenPhrase=false;
  for(let i=0;i<10&&!(await p.$(".cdsum"));i++){
   const f=await bigWord(p,".cdcard .word"); if(f){ if(f.text==="antidisestablishmentarianism") seen28=true; if(f.text==="take something off") seenPhrase=true; if(!f.fits) spill.push(f.text); }
   if(f&&f.text==="take something off") for(const s of (await scan(p))) cut.push(s);
   await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])"); await p.click("#cdNo");
  }
  check("E1. at 320 px the 28-letter word and the phrase were both on a card (the test saw them)",seen28&&seenPhrase,JSON.stringify({seen28,seenPhrase}));
  check("E2. at 320 px nothing spills out of its box, and the phrase \"take something off\" is cut only between words",spill.length===0&&cut.length===0,spill.join()+" | "+cut.join());
  await a.close();
 }
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
