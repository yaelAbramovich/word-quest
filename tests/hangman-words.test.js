const {openApp,check,done}=require("./helpers");
// Hangman, round 4 (owner's report): in a long phrase like "take something off" the word `something` was cut and went to the second row. A word is NEVER cut:
// each word of the phrase is its own group of letters (.hwd) on ONE line, the row wraps only between the words, and the letters shrink for a very long word.
const mk=(w,he)=>({w,he,m:"",ex:"x",exs:["x"],custom:1});
const near=(a,b,t)=>Math.abs(a-b)<=t;
const WRONG="QZXJVWBKYPCDGHLMU";
const measure=(p)=>p.evaluate(()=>{
 const r=document.getElementById("hmWord"), rr=r.getBoundingClientRect(), hl=[...r.querySelectorAll(".hl")];
 const groups=[...r.querySelectorAll(".hwd")].map(g=>{ const ls=[...g.querySelectorAll(".hl")], tops=new Set(ls.map(l=>Math.round(l.getBoundingClientRect().top))), b=g.getBoundingClientRect(); return {text:ls.map(l=>l.textContent.trim()||"_").join(""),n:ls.length,oneLine:tops.size===1,l:b.left,r:b.right}; });
 const tops=[...new Set(groups.map(g=>0))];
 const rows=new Set([...r.querySelectorAll(".hwd")].map(g=>Math.round(g.getBoundingClientRect().top)));
 return {groups,rows:rows.size,inside:groups.every(g=>g.l>=rr.left-1&&g.r<=rr.right+1),lw:hl[0].getBoundingClientRect().width,fs:parseFloat(getComputedStyle(hl[0]).fontSize),cls:r.className,width:rr.width,children:[...r.children].map(c=>c.className)};
});
async function scene(word,width,lose){
 const app=await openApp({storage:{wqCustom:[mk(word,"תרגום")],wqGroup:{name:"ק",words:[word]},wqScope_hangman:"group"}}); const p=app.page; p.setDefaultTimeout(8000);
 await p.setViewportSize({width,height:800});
 await p.evaluate(()=>{ window.say=()=>{}; window.speak=()=>{}; });
 await p.click("[data-tab=hangman]"); await p.waitForSelector("#hmWord .hl");
 if(lose){ for(const k of WRONG.split("").filter(k=>!word.toUpperCase().includes(k)).slice(0,6)) await p.click(`#view .key[data-k=${k}]`); await p.waitForTimeout(3600); }
 const m=await measure(p); const errs=app.errors.slice(); await app.close(); return {m,errs};
}
(async()=>{
 for(const lose of [false,true]){
  const tag=lose?"after a loss (the big letters)":"while playing";
  for(const width of [390,320]){
   const a=await scene("take something off",width,lose);
   check(`A. "take something off" ${tag}, ${width} px: three groups TAKE / SOMETHING / OFF, each ONE line, nothing cut and nothing outside the row`,a.m.groups.map(g=>g.n).join()==="4,9,3"&&a.m.groups.every(g=>g.oneLine)&&a.m.inside&&a.errs.length===0,JSON.stringify(a.m.groups)+" "+a.errs.join("|"));
   if(lose) check(`A. ... and the lost word shows the three words: ${width} px`,a.m.groups.map(g=>g.text).join(" ")==="TAKE SOMETHING OFF",JSON.stringify(a.m.groups.map(g=>g.text)));
  }
 }
 const lp=await scene("look forward to something",390,false);
 check("B. a four-word phrase: every word on its own line group, the words only wrap between each other",lp.m.groups.length===4&&lp.m.groups.every(g=>g.oneLine)&&lp.m.inside,JSON.stringify(lp.m.groups));
 const lg=await scene("extraordinarily",390,false), lg2=await scene("extraordinarily",320,true);
 check("C. a single very long word (15 letters) stays on ONE line at 390 px and at 320 px (also the big lost row); its letters shrink but stay readable (at 390 px: letters 16 px or more and a font of 14 px or more; at 320 px with the big lost row: 11 px and 10 px)",lg.m.groups.length===1&&lg.m.groups[0].oneLine&&lg.m.inside&&lg.m.lw>=16&&lg.m.fs>=14&&lg2.m.groups[0].oneLine&&lg2.m.inside&&lg2.m.lw>=11&&lg2.m.fs>=10,JSON.stringify([lg.m.lw,lg.m.fs,lg2.m.lw,lg2.m.fs,lg2.m.groups[0]]));
 const sh=await scene("cat",390,false), sh2=await scene("cat",390,true);
 check("D. a short word is unchanged: 30 px blanks while playing, 44 px when it is shown big after a loss",near(sh.m.lw,30,0.6)&&near(sh2.m.lw,44,0.6)&&near(sh.m.fs,26,0.5)&&near(sh2.m.fs,40,1),JSON.stringify([sh.m.lw,sh.m.fs,sh2.m.lw,sh2.m.fs]));
 done();
})().catch(e=>{ check("the hangman-words test itself crashed",false,String(e&&e.stack||e)); done(); });
