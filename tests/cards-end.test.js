const {openApp,check,done}=require("./helpers");
// flashcards: "כמעט ידעתי" button + end-of-round summary with replay buttons
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
(async()=>{
 const names=["zza","zzb","zzc","zzd"], plan=["ok","mid","no","no"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_cards:"group"}}); const p=app.page;
 await p.click("[data-tab=cards]"); await p.click("#cdStart");
 await p.click("#cdShow");
 const btn=await p.$$eval("#cdAns button",b=>b.map(x=>x.id+":"+x.textContent.trim()));
 check("three answer buttons: לא ידעתי / כמעט ידעתי / ידעתי",btn.length===3&&btn.some(b=>b.startsWith("cdNo:")&&b.includes("לא ידעתי"))&&btn.some(b=>b.startsWith("cdMid:")&&b.includes("כמעט ידעתי"))&&btn.some(b=>b.startsWith("cdOk:")&&b.includes("ידעתי")),JSON.stringify(btn));
 // play a full round: the first answer of each new word follows the plan, any retry is answered ✓
 const seen=new Map(); let almostWord=null, guard=0;
 while(!(await p.$(".cdsum"))&&guard++<40){
  const w=await p.textContent(".cdcard .word"); const kind=seen.has(w)?"ok":plan[seen.size]; if(!seen.has(w)) seen.set(w,kind);
  if(await p.isVisible("#cdShow")) await p.click("#cdShow");
  await p.click(kind==="ok"?"#cdOk":kind==="mid"?"#cdMid":"#cdNo");
  if(kind==="mid"&&!almostWord){ almostWord=w; check("an 'almost' word is not 'missed' (d > l) and keeps its level",await p.evaluate(n=>{ const c=S.cards[n]; return c.d>c.l&&c.b===0; },w)); }
 }
 const sum=await p.evaluate(()=>({n:[...document.querySelectorAll(".cdsum b")].map(x=>+x.textContent),head:document.querySelector(".win").textContent,btns:[...document.querySelectorAll("#cdBody button.next")].map(b=>b.textContent.trim())}));
 check("summary counts words by their first answer: 1 knew, 1 almost, 2 didn't know",JSON.stringify(sum.n)===JSON.stringify([1,1,2]),JSON.stringify(sum));
 check("summary header says how many words",sum.head.includes("סיימת סבב של 4 מילים"),sum.head);
 check("replay buttons: only ✗, ✗+≈, and a new round",sum.btns.length===3&&sum.btns[0].includes("לתרגל שוב את 2 שלא ידעתי")&&sum.btns[1].includes("לתרגל שוב גם את 1 שכמעט ידעתי")&&sum.btns[1].includes("3 יחד")&&sum.btns[2].includes("סבב נוסף"),JSON.stringify(sum.btns));
 // replay the words that were not known
 const noWords=[...seen].filter(([w,k])=>k==="no").map(([w])=>w).sort();
 await p.click("#cdRepNo");
 check("the replay round has exactly the 2 words I didn't know",(await p.textContent(".cdleft")).includes("נשארו 2 כרטיסים"));
 const got=new Set();
 for(let g=0;g<12&&!(await p.$(".cdsum"));g++){ got.add(await p.textContent(".cdcard .word")); if(await p.isVisible("#cdShow")) await p.click("#cdShow"); await p.click("#cdOk"); }
 check("…and they are those words",JSON.stringify([...got].sort())===JSON.stringify(noWords),JSON.stringify([[...got],noWords]));
 check("the new summary says all 2 were known, with no replay-of-unknown button",await p.evaluate(()=>JSON.stringify([...document.querySelectorAll(".cdsum b")].map(x=>+x.textContent)))===JSON.stringify([2,0,0])&&!(await p.$("#cdRepNo"))&&!(await p.$("#cdRepMid")));
 await p.click("#cdMore");
 check("'סבב נוסף' starts a round of all 4 words again",(await p.textContent(".cdleft")).includes("נשארו 4 כרטיסים"));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
