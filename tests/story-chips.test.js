const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
// The word chips on the story screens (27 December 2026, found on the owner's iPhone): "skim" was written as "ski" on one line and "m" on the next.
// Cause: a chip is a flex row (the English word, then the Hebrew meaning) and it may break a word anywhere (overflow-wrap:anywhere). When the Hebrew meaning
// was long, the row also squeezed the English word, down to one letter. The rule: an English word is never cut in the middle, whatever the Hebrew next to it.
// Both screens are checked: the waiting screen (the AI is still writing) and the story screen (the list "המילים בסיפור"), at four phone widths.

const mk=(w,he)=>({w,he,m:"",ex:`I ${w} it every day.`,exs:[`I ${w} it every day.`],custom:1});
const WORDS=[
 ["triumphantly","בניצחון"],
 ["wags","מְנַעְנֵעַ, בַּדְחָן"],
 ["raving","משוגע לגמרי, מטורף, הזוי"],
 ["skim","לרפרף, להסיר (שכבה עליונה), לגלוש על פני, לדלג בקריאה"],                        // the owner's word, as on the iPhone
 ["take something off","להסיר משהו, להוריד משהו מעליך, לפשוט (בגד), להמריא (מטוס), לצאת לחופשה"],   // a phrase: may wrap, but only between words
 ["incomprehensibilities","דברים שאי אפשר להבין, מורכבויות, חידות, תעלומות, דברים סתומים"],   // a very long single word
];
const NAMES=WORDS.map((x)=>x[0]);
// every English word (letters only) that sits on more than one line, anywhere on the page
const SCAN=`()=>{
 const out=[], seen=new Set(), walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 for(let n;(n=walker.nextNode());){
  const el=n.parentElement; if(!el||el.closest("[hidden],script,style")||!n.nodeValue.trim()) continue;
  const cs=getComputedStyle(el); if(cs.display==="none"||cs.visibility==="hidden") continue;
  const re=/[A-Za-z][A-Za-z'’-]*/g; let m;
  while((m=re.exec(n.nodeValue))){
   const r=document.createRange(); r.setStart(n,m.index); r.setEnd(n,m.index+m[0].length);
   const rs=[...r.getClientRects()].filter((x)=>x.width>0&&x.height>0), lines=new Set(rs.map((x)=>Math.round(x.top/4)));
   if(lines.size>1){ const k=m[0]+"|"+el.className; if(!seen.has(k)){ seen.add(k); out.push(m[0]+" ("+(el.className||el.tagName)+", box "+Math.round(el.getBoundingClientRect().width)+" px)"); } }
  }
 }
 return out;
}`;
const scan=(p)=>p.evaluate("("+SCAN+")()");
const story=(words)=>({title:"The Long Letter",sentences:words.map((w,i)=>({en:`Tom saw a ${w} near the old gate number ${i+1}.`,he:`טום ראה משהו ליד השער הישן מספר ${i+1}.`})).concat([{en:"What a funny and wonderful day it was!",he:"איזה יום מצחיק ונפלא זה היה!"}])});

(async()=>{
 for(const W of [320,360,390,430]){
  const a=await openApp({script:fake("mom@example.com"),storage:{wqCustom:WORDS.map(([w,he])=>mk(w,he)),wqGroup:{name:"מילים של השבוע",words:NAMES},wqScope_cards:"group"}});
  const p=a.page; p.setDefaultTimeout(8000); await p.setViewportSize({width:W,height:800});
  let release; const gate=new Promise((r)=>{ release=r; });
  await p.route(SERVER,async(route)=>{
   const req=route.request(); if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
   await gate;   // the waiting screen stays until the test lets the answer go
   const ws=((JSON.parse(req.postData()||"{}").data)||{}).words||[];
   route.fulfill({status:200,headers:{...CORS,"content-type":"application/json"},body:JSON.stringify({result:{source:"ai",story:story(ws.slice(0,6)),usage:{kind:"stories",used:1,limit:5}}})});
  });
  // the check itself must be able to see a break: a box 22 px wide that cuts "skim"
  await p.evaluate(()=>{ const d=document.createElement("div"); d.id="ctl"; d.style.cssText="width:22px;overflow-wrap:anywhere;font-size:20px"; d.textContent="skim"; document.body.appendChild(d); });
  const ctl=await scan(p); await p.evaluate(()=>document.getElementById("ctl").remove());
  check(`${W} px: the check can see a cut word (a 22 px box cuts "skim")`,ctl.length===1,JSON.stringify(ctl));

  await p.click("[data-tab=cards]"); await p.click("#cdStart");
  for(let i=0;i<40&&!(await p.$(".cdsum"));i++){ await p.click("#cdShow"); await p.click("#cdNo"); }
  await p.click("#stBtn"); await p.waitForSelector(".stwait .stbar");
  const chips=await p.evaluate(()=>[...document.querySelectorAll(".stwords .stword")].map((c)=>({en:c.querySelector("b").textContent,text:c.textContent.replace(/\s+/g," ").trim(),right:Math.round(c.getBoundingClientRect().right),left:Math.round(c.getBoundingClientRect().left)})));
  const box=await p.evaluate(()=>{ const r=document.querySelector(".stwords").getBoundingClientRect(); const e=document.querySelector(".stwords"); return {l:Math.round(r.left),r:Math.round(r.right),over:e.scrollWidth>e.clientWidth+1}; });
  check(`${W} px, waiting screen: all 6 chips are there (the story takes the words in the order the cards came)`,chips.length===6&&chips.map((c)=>c.en).sort().join()===NAMES.slice().sort().join(),JSON.stringify(chips.map((c)=>c.en)));
  const cut1=await scan(p);
  check(`${W} px, waiting screen: no English word is cut in the middle (the owner saw "ski" / "m")`,cut1.length===0,cut1.join(" | "));
  check(`${W} px, waiting screen: every chip stays inside the list and the list does not scroll sideways`,chips.every((c)=>c.left>=box.l-1&&c.right<=box.r+1)&&!box.over,JSON.stringify({box,chips}));

  release();
  await p.waitForSelector(".story .strow",{timeout:8000});
  const cut2=await scan(p);
  check(`${W} px, story screen: no English word is cut in the middle (list "המילים בסיפור", sentences, title)`,cut2.length===0,cut2.join(" | "));
  const box2=await p.evaluate(()=>{ const e=document.querySelector(".story .stwords"); return {over:e.scrollWidth>e.clientWidth+1,chips:document.querySelectorAll(".story .stwords .stword").length}; });
  check(`${W} px, story screen: the list has its 6 chips and does not scroll sideways`,box2.chips===6&&!box2.over,JSON.stringify(box2));
  check(`${W} px: no page errors`,a.errors.length===0,a.errors.join("|"));
  await a.close();
 }
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
