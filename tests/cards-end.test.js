const {openApp,check,done}=require("./helpers");
// flashcards: one pass only (no returning cards), "כמעט ידעתי", and a summary with compact replay buttons
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
(async()=>{
 const names=["zza","zzb","zzc","zzd"], plan=["ok","mid","no","no"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_cards:"group"}}); const p=app.page;
 // play one round; the n-th NEW word gets plan[n]; returns {order, shownCount}
 const play=async kinds=>{
  const order=[]; let shown=0;
  while(!(await p.$(".cdsum"))&&shown<20){
   const w=await p.textContent(".cdcard .word"); shown++; order.push(w);
   const kind=kinds[order.length-1]||"ok";
   await p.click("#cdShow"); await p.click(kind==="ok"?"#cdOk":kind==="mid"?"#cdMid":"#cdNo");
  }
  return {order,shown};
 };
 const nums=()=>p.evaluate(()=>[...document.querySelectorAll(".cdsum b")].map(x=>+x.textContent));
 await p.click("[data-tab=cards]"); await p.click("#cdStart"); await p.click("#cdShow");
 const btn=await p.$$eval("#cdAns button",b=>b.map(x=>x.id+":"+x.textContent.trim()));
 check("three answer buttons: לא ידעתי / כמעט ידעתי / ידעתי",btn.length===3&&btn.some(b=>b.startsWith("cdNo:")&&b.includes("לא ידעתי"))&&btn.some(b=>b.startsWith("cdMid:")&&b.includes("כמעט ידעתי"))&&btn.some(b=>b.startsWith("cdOk:")&&b.includes("ידעתי")),JSON.stringify(btn));
 // answer the card already open as plan[0], then the rest
 const first=await p.textContent(".cdcard .word"); await p.click("#cdOk");
 const r1=await play(plan.slice(1)); const order1=[first,...r1.order]; const kind1=Object.fromEntries(order1.map((w,i)=>[w,plan[i]||"ok"]));
 check("ONE pass only: each of the 4 cards was shown exactly once, even the ones marked ✗",order1.length===4&&new Set(order1).size===4,JSON.stringify(order1));
 check("…and then the summary came right away",!!(await p.$(".cdsum"))&&!(await p.$(".cdcard")));
 check("no 'סבב חוזר' text anywhere",!(await p.textContent("#cdBody")).includes("סבב חוזר"));
 check("counts by answer: 1 knew, 1 almost, 2 didn't know",JSON.stringify(await nums())===JSON.stringify([1,1,2]),JSON.stringify(await nums()));
 check("round 5: the header is only the count line, which says how many of the 4 words were known (no `סיימת את הסבב` sentence)",!(await p.$(".qchip"))&&!(await p.textContent("#cdBody")).includes("סיימת את הסבב")&&/מתוך 4$/.test((await p.textContent(".qtop .qcount")).trim()));
 const alm=Object.keys(kind1).find(w=>kind1[w]==="mid");
 check("an 'almost' word is not 'missed' (d > l) and keeps its level",await p.evaluate(n=>{ const c=S.cards[n]; return c.d>c.l&&c.b===0; },alm));
 // the buttons: compact, with clear labels
 const info=await p.evaluate(()=>({t:[...document.querySelectorAll(".cdrep button,#cdMore")].map(b=>({id:b.id,t:b.textContent.trim(),h:Math.round(b.getBoundingClientRect().height)}))}));
 check("replay buttons: לא ידעתי (2), כמעט ידעתי (1), לא ידעתי + כמעט ידעתי (3), and סבב נוסף",info.t.map(x=>x.id).join()==="cdRepNo,cdRepMid,cdRepBoth,cdMore"&&info.t[0].t.includes("לא ידעתי (2)")&&info.t[1].t.includes("כמעט ידעתי (1)")&&info.t[2].t.includes("לא ידעתי + כמעט ידעתי (3)")&&info.t[3].t.includes("סבב נוסף"),JSON.stringify(info));
 check("the buttons are compact (not taller than 56px, the height of a main button)",info.t.every(x=>x.h<=56),JSON.stringify(info.t.map(x=>x.h)));
 // replay only the 'almost' word
 await p.click("#cdRepMid");
 check("'כמעט ידעתי' replays just that word (the counter x/y is 1/1)",(await p.textContent(".cdleft")).trim()==="1/1"&&(await p.textContent(".cdcard .word"))===alm);
 await p.click("#cdShow"); await p.click("#cdOk");
 check("a one-word replay ends right away with 1 known",JSON.stringify(await nums())===JSON.stringify([1,0,0])&&!(await p.$("#cdRepNo"))&&!(await p.$("#cdRepMid")));
 // play again: replay ✗+≈ together, then ✗ only
 await p.click("#cdMore");
 check("'סבב נוסף' starts a round of all 4 words again (the counter x/y is 1/4)",(await p.textContent(".cdleft")).trim()==="1/4");
 const r2=await play(plan); const kind2=Object.fromEntries(r2.order.map((w,i)=>[w,plan[i]]));
 await p.click("#cdRepBoth");
 const notOk=Object.keys(kind2).filter(w=>kind2[w]!=="ok").sort();
 const got=new Set(); for(let g=0;g<8&&!(await p.$(".cdsum"));g++){ got.add(await p.textContent(".cdcard .word")); await p.click("#cdShow"); await p.click("#cdOk"); }
 check("'לא ידעתי + כמעט ידעתי' replays those 3 words (and only them)",JSON.stringify([...got].sort())===JSON.stringify(notOk),JSON.stringify([[...got],notOk]));
 await p.click("#cdMore"); const r3=await play(plan); const kind3=Object.fromEntries(r3.order.map((w,i)=>[w,plan[i]]));
 await p.click("#cdRepNo");
 const noW=Object.keys(kind3).filter(w=>kind3[w]==="no").sort(); const got2=new Set();
 for(let g=0;g<8&&!(await p.$(".cdsum"));g++){ got2.add(await p.textContent(".cdcard .word")); await p.click("#cdShow"); await p.click("#cdOk"); }
 check("'לא ידעתי' replays only the 2 words I didn't know",JSON.stringify([...got2].sort())===JSON.stringify(noW),JSON.stringify([[...got2],noW]));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
