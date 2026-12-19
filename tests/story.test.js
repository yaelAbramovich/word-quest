const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
// The phone side of the story buttons (Step 5), through the real app: a pretend AI server, the fake sign-in, a flashcards round played to its
// summary, and a group of words in the Words tab. Parts A to L follow docs/superpowers/plans/2026-12-17-firebase-step5-stories.md, Task 1 Step 3.
// The pure helpers and the highlighting are in tests/story-view.test.js. While the feature does not exist every check FAILS on its own line.

const norm=(s)=>String(s==null?"":s).replace(/\s+/g," ").trim();
const J=(x)=>JSON.stringify(x);
const same=(a,b)=>J(a)===J(b);
const until=async(fn,ms=6000)=>{ const t=Date.now(); while(Date.now()-t<ms){ try{ if(await fn()) return true; }catch(e){} await new Promise((r)=>setTimeout(r,50)); } return false; };
const waitFor=async(p,css,ms=8000)=>{ try{ await p.waitForSelector(css,{timeout:ms}); return true; }catch(e){ return false; } };
const gone=async(p,css,ms=5000)=>{ try{ await p.waitForSelector(css,{state:"detached",timeout:ms}); return true; }catch(e){ return false; } };
const clk=(p,css)=>p.click(css,{timeout:4000}).then(()=>true,()=>false);   // never waits the usual 30 seconds for a button that is not there
const textOf=async(p,css)=>{ try{ return await p.evaluate((css)=>{ const e=document.querySelector(css); return e?e.textContent.replace(/\s+/g," ").trim():null; },css); }catch(e){ return null; } };
const section=async(name,fn)=>{
 const apps=[]; const reg=(a)=>{ apps.push(a); return a; };
 try{ await fn(reg); }catch(e){ check(`section "${name}" ran to the end without a crash in the test itself`,false,String(e&&e.stack||e).split("\n").slice(0,3).join(" | ")); }
 for(const a of apps) await a.close().catch(()=>{});
};

// ---- the exact Hebrew texts of the plan ("Texts (exact)") ----
const T={
 label:"סיפור קצר מהמילים:",
 btn1:"סיפור מהמילה שלא ידעתי",
 btnN:(n)=>`סיפור מ־${n} המילים שלא ידעתי`,
 btnMany:(n)=>`סיפורים מ־${n} המילים שלא ידעתי`,
 tip:(L)=>`עד 6 מילים בסיפור. מגבלה יומית: ${L} סיפורים ביום.`,
 note1:(n,k,sizes)=>`${n} מילים = ${k} סיפורים (עד 6 בסיפור): ${sizes}.`,
 note2:(L)=>`מגבלה יומית: ${L} סיפורים ביום.`,
 wait:"הסיפור בדרך… עוד רגע",
 chip1:"סיפור",
 chipN:(i,k)=>`סיפור ${i} מתוך ${k}`,
 count:(m)=>m===1?"מילה אחת":`${m} מילים`,
 hint:"לוחצים על משפט לתרגום.",
 words:"המילים בסיפור:",
 sound:"השמעה", stop:"עצירה", showAll:"הצגת כל התרגום", hideAll:"הסתרת התרגום",
 next:(m)=>`הסיפור הבא · ${m===1?"מילה אחת":m+" מילים"}`,
 back:"חזרה לסיכום", close:"סגירה", retry:"ניסיון נוסף",
 lim:(u,L)=>`סיפורים להיום: ${u} מתוך ${L}`,
 tip2:(L)=>`מגבלה יומית: ${L} סיפורים ביום. הסיפור נכתב על ידי AI וייתכנו בו טעויות.`,
 last:(r)=>`זה הסיפור האחרון. ${r===0?"הגענו למגבלה של היום.":r===1?"נשאר עוד סיפור אחד להיום.":`נשארו עוד ${r} סיפורים להיום.`}`,
 limitMsg:"הגענו למגבלה היומית. אפשר שוב מחר.",
 limitTip:(L)=>`מגבלה יומית: ${L} סיפורים ביום לכל אחד. מחר מתחילים מחדש.`,
 reason:"לסיפור עם AI צריך להתחבר. הוא ייכתב אוטומטית אחרי ההתחברות.",
 closed:"לסיפור עם AI צריך להתחבר. אחרי ההתחברות לוחצים שוב.",
 expired:"ההתחברות פגה. צריך להתחבר שוב.",
 offline:"אין חיבור לאינטרנט. אפשר לנסות שוב.",
 other:"משהו השתבש. אפשר לנסות שוב.",
 skipped:"המילים האלה לא נכנסו לסיפור:",
 grpBtn:"סיפורים מהמילים בקבוצה",
 grpTip:"עד 6 מילים בכל סיפור, לפי סדר הרשימה.",
 grpBatch:(i,m)=>`סיפור ${i} · ${m===1?"מילה אחת":m+" מילים"}`,
 topicLabel:"נושא לסיפור (לא חובה)",
 topicPh:"למשל: יום בגן החיות",
 badTopic:"נושא לא תקין (עד 40 תווים: אותיות וספרות).",
 grpNote:(n,k,L)=>k===1?`${n} מילים = סיפור אחד. מגבלה יומית: ${L} סיפורים ביום.`:`${n} מילים = ${k} סיפורים. מגבלה יומית: ${L} סיפורים ביום.`,
 go:"כתיבת סיפור 1",
 cancel:"ביטול",
 muted:"הקול כבוי",   // the app's own toast for a muted voice is 'הקול כבוי — אפשר להדליק למעלה'
};

// ---- the words of the tests (stored as the person's own words), and a pretend story for any group of them ----
const WORDS=[["anchor","עוגן"],["button","כפתור"],["candle","נר"],["feather","נוצה"],["lantern","פנס"],["pebble","חלוק נחל"],["pillow","כרית"],["quiver","לרעוד"],["ribbon","סרט"],["teapot","קנקן תה"]];   // already in A to Z order
const HEW=Object.fromEntries(WORDS);
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const EN=[
 "Tom woke up early on a sunny day.","He walked to the market with his little dog.","A man sold red apples near the door.","The dog barked and wagged its tail.",
 "The street was full of happy people.","A kind woman gave Tom a warm smile.","The market smelled of bread and soup.","Then the sky became dark and grey.",
 "Big drops of rain began to fall.","Tom ran home as fast as he could.","His mother opened the door with a laugh.","She laughed at the wet little dog.",
 "They dried the dog with a soft towel.","They drank hot soup by the fire.","Tom felt happy and a little sleepy.","What a funny and wonderful day it was!"];
const HE=[
 "טום התעורר מוקדם ביום שמשי.","הוא הלך לשוק עם הכלב הקטן שלו.","איש מכר תפוחים אדומים ליד הדלת.","הכלב נבח והניף את הזנב.",
 "הרחוב היה מלא באנשים שמחים.","אישה טובה חייכה אל טום.","בשוק הדיף ריח של לחם ומרק.","אז השמיים נהיו כהים ואפורים.",
 "טיפות גדולות של גשם התחילו לרדת.","טום רץ הביתה מהר ככל שיכול.","אמא שלו פתחה את הדלת בצחוק.","היא צחקה על הכלב הקטן והרטוב.",
 "הם ייבשו את הכלב במגבת רכה.","הם שתו מרק חם ליד האש.","טום הרגיש שמח ומעט ישנוני.","איזה יום מצחיק ונפלא זה היה!"];
const SLOTS=[2,4,6,8,10,12], BENT={quiver:"quivered"}, formOf=(w)=>BENT[w]||w;   // a sentence for each of the first 6 words; the AI "bends" quiver into quivered
function storyFor(words){
 const sentences=EN.map((en,i)=>{ const k=SLOTS.indexOf(i); return {en:k>=0&&k<words.length?`Tom saw a ${formOf(words[k])} near the old gate.`:en,he:HE[i]}; });
 return {title:"Tom and the Wet Dog",sentences,forms:words.map(formOf)};
}
const storyAnswer=(words,used,limit=5)=>{ const s=storyFor(words); return {json:{result:{source:"ai",story:{title:s.title,sentences:s.sentences},usage:{kind:"stories",used,limit}}}}; };
const fail=(status,code,message,details)=>({status,json:{error:{status:code,message,...(details?{details}:{})}}});

// ---- a pretend AI server (the same protocol as tests/fillin.test.js): every call is written down, ctl.handler decides the answer, ctl.gate makes it wait ----
async function pretendServer(p){
 const ctl={calls:[],gate:null,used:0,limit:5};
 ctl.handler=(d)=>storyAnswer(d.words||[],++ctl.used,ctl.limit);
 await p.route(SERVER,async(route)=>{
  const req=route.request();
  if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
  const body=JSON.parse(req.postData()||"{}"), auth=req.headers()["authorization"]||"";
  ctl.calls.push({body,auth,url:req.url(),method:req.method(),ct:req.headers()["content-type"]||""});
  if(ctl.gate) await ctl.gate;
  const out=(await ctl.handler(body.data||{},auth,ctl.calls.length))||{};
  if(out.abort) return route.abort();
  route.fulfill({status:out.status||200,headers:{...CORS,"content-type":"application/json"},body:out.raw!==undefined?out.raw:JSON.stringify(out.json)});
 });
 return ctl;
}
// a pretend voice (speechSynthesis): it writes down what is spoken and keeps "speaking" until a test ends or cancels it (window.__hold), otherwise a card's word ends by itself
const SPEECH=`(function(){
 window.__said=[]; window.__cancels=0; window.__hold=false;
 class U extends EventTarget{ constructor(t){ super(); this.text=String(t); this.lang=""; this.rate=1; this.pitch=1; this.volume=1; this.voice=null; this.onstart=null; this.onend=null; this.onerror=null; } }
 const fire=(u,type)=>{ const f=u["on"+type]; if(typeof f==="function"){ try{ f.call(u,new Event(type)); }catch(e){} } try{ u.dispatchEvent(new Event(type)); }catch(e){} };
 const ss={speaking:false,pending:false,paused:false,_u:null,
  getVoices(){ return []; },
  speak(u){ this._u=u; this.speaking=true; window.__said.push(u.text); setTimeout(()=>fire(u,"start"),0);
   if(!window.__hold) setTimeout(()=>{ if(this._u===u){ this._u=null; this.speaking=false; fire(u,"end"); } },30); },
  cancel(){ const u=this._u; if(!u) return; this._u=null; this.speaking=false; window.__cancels++; setTimeout(()=>fire(u,"end"),0); },
  pause(){}, resume(){}
 };
 window.__finish=()=>{ const u=ss._u; if(u){ ss._u=null; ss.speaking=false; fire(u,"end"); } };
 try{ Object.defineProperty(window,"speechSynthesis",{value:ss,configurable:true}); }catch(e){ window.speechSynthesis=ss; }
 window.SpeechSynthesisUtterance=U;
})();`;

// an app with the given words stored, a group of them chosen, the flashcards (or the Words tab) open, the pretend server ready
async function flash(reg,opts={}){
 const list=opts.words||WORDS, names=opts.names||list.map((x)=>x[0]);
 const storage=Object.assign({wqCustom:list.map(([w,he])=>mk(w,he)),wqGroup:{name:"מילים של השבוע",words:names},wqScope_cards:"group"},opts.storage||{});
 const a=reg(await openApp({script:(opts.speech?SPEECH:"")+(opts.plain?"":fake(opts.user===undefined?"mom@example.com":opts.user)),storage}));
 const p=a.page, ctl=await pretendServer(p);
 await p.evaluate(()=>{ window.__cele=0; const o=window.celebrate; window.celebrate=(m)=>{ window.__cele++; return o(m); }; });   // counts the celebrations
 await p.click(opts.tab==="words"?"[data-tab=addwords]":"[data-tab=cards]");
 return {a,p,ctl};
}
// plays one flashcards round to its summary. kinds: word -> "no" | "mid" | "ok" (default ok). Returns the words in the order the cards came.
async function round(p,kinds,starter){
 await p.click(starter,{timeout:8000});
 const order=[];
 for(let g=0;g<80&&!(await p.$(".cdsum"));g++){
  const w=norm(await p.textContent(".cdcard .word")); order.push(w);
  const k=kinds[w]||"ok";
  await p.click("#cdShow"); await p.click(k==="no"?"#cdNo":k==="mid"?"#cdMid":"#cdOk");
 }
 return order;
}
// what the story button must ask for: the words marked 'לא ידעתי' first, then 'כמעט ידעתי', each in the order the cards were answered
const missed=(order,kinds)=>[...order.filter((w)=>kinds[w]==="no"),...order.filter((w)=>kinds[w]==="mid")];
const marks=(names,no,mid)=>Object.assign(Object.fromEntries(names.slice(0,no).map((w)=>[w,"no"])),Object.fromEntries(names.slice(no,no+mid).map((w)=>[w,"mid"])));
const snap=(p)=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map((k)=>[k,localStorage.getItem(k)])));   // everything the app saved on the device

// the summary block as it is on screen
const blockInfo=(p)=>p.evaluate(()=>{
 const b=document.querySelector(".stbox[data-story-summary]"); if(!b) return null;
 const n=(s)=>{ const e=b.querySelector(s); return e?e.textContent.replace(/\s+/g," ").trim():null; };
 const lines=(s)=>{ const e=b.querySelector(s); return e?e.innerText.split(/\n+/).map((x)=>x.replace(/\s+/g," ").trim()).filter(Boolean):null; };
 const more=document.getElementById("cdMore"), rep=document.querySelector(".cdrep"), btn=b.querySelector("#stBtn");
 return {text:b.textContent.replace(/\s+/g," ").trim(),btn:n("#stBtn"),btnTag:btn?btn.tagName:null,tip:n(".sttip"),note:lines(".stnote"),skip:n(".stskip"),
  beforeMore:more?!!(b.compareDocumentPosition(more)&Node.DOCUMENT_POSITION_FOLLOWING):null,afterRep:rep?(!rep.contains(b)&&!!(rep.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)):null};
});
// the story screen as it is on screen (rootSel: "#cdBody" for the flashcards, ".stsheet" for a group)
const screen=(p,rootSel)=>p.evaluate((rootSel)=>{
 const R=document.querySelector(rootSel); if(!R) return null;
 const q=(s)=>R.querySelector(s), qa=(s)=>[...R.querySelectorAll(s)], t=(e)=>e?e.textContent.replace(/\s+/g," ").trim():null;
 const rows=qa(".stlist .strow"), bold=(e)=>e?e.querySelector("b"):null;
 return {story:!!q(".story"),title:t(q(".sttitle")),hint:t(q(".sthint")),chip:t(q(".qtop .qchip.stchip")),count:t(q(".qtop .stcount")),
  idx:rows.map((r)=>r.dataset.i),en:rows.map((r)=>t(r.querySelector(".sten"))),open:rows.map((r)=>r.querySelector(".sthe")?t(r.querySelector(".sthe")):null),
  marks:qa(".stlist mark").map((m)=>m.textContent),toggle:t(q("#stToggle")),sound:t(q("#stSound")),back:t(q("#stBack")),next:t(q("#stNext")),retry:t(q("#stRetry")),
  wt:t(q(".stwt")),chips:qa(".stword").map((c)=>({b:bold(c)?bold(c).textContent:null,dir:bold(c)?bold(c).getAttribute("dir"):null,text:t(c)})),
  lim:t(q(".stlim-t")),dots:qa(".stlim .stdot").length,used:qa(".stlim .stdot.used").length,last:t(q(".stlast")),tip2:t(q(".sttip2")),wait:t(q(".stwait")),
  msg:t(q(".stmsg")),msgErr:!!(q(".stmsg")&&q(".stmsg").classList.contains("err")),msgRole:q(".stmsg")?q(".stmsg").getAttribute("role"):null,all:t(R),
  sum:!!document.querySelector(".cdsum"),card:!!document.querySelector(".cdcard")};
},rootSel);
// presses the summary button and waits for the story (or a message) to be drawn
async function openStory(p,ms=8000){
 const pressed=await clk(p,"#stBtn");
 const shown=pressed&&await waitFor(p,"#cdBody .story .strow",ms);
 return {pressed,shown};
}
const storyNo=(p,i,k,root="#cdBody")=>until(async()=>(await textOf(p,root+" .stchip"))===T.chipN(i,k)&&!!(await p.$(root+" .story .strow")),8000);   // the chip may already be there while the waiting screen is shown
const reqWords=(ctl,i)=>ctl.calls[i]?ctl.calls[i].body.data.words:null;

(async()=>{
 // ---- A. not on a Firebase address (like the old GitHub address): no story block, no story button, no request ----
 await section("A",async(reg)=>{
  const {a,p}=await flash(reg,{plain:true}); const reqs=[]; p.on("request",(r)=>reqs.push(r.url()));
  await round(p,{anchor:"no",button:"mid"},"#cdStart");
  const s=await p.evaluate(()=>({sum:!!document.querySelector(".cdsum"),more:!!document.getElementById("cdMore"),rep:!!document.querySelector(".cdrep"),extra:document.querySelectorAll(".stbox,[data-story-summary],#stBtn,.sttip,.stnote,.stmsg").length,
   api:typeof window.wqStory==="object"&&window.wqStory?window.wqStory.available():"wqStory does not exist"}));
  check("A. on an address that is not Firebase's, wqStory exists and says it is not available",s.api===false,J(s.api));
  check("A. the summary of a round with missed words is the usual one (counts, practice-again buttons, 'סבב נוסף') and has no story block and no story button",s.sum&&s.more&&s.rep&&s.extra===0,J(s));
  await clk(p,"[data-tab=addwords]"); await clk(p,"#grpBox > summary");
  const g=await p.evaluate(()=>({box:!!document.querySelector("#grpBox[open] [data-grpedit]"),extra:document.querySelectorAll("#stGrpBtn,[data-grpstory],#stForm,.stbatch,#grpBox .stmsg").length}));
  check("A. the group box has its usual buttons and no story button and no story form",g.box&&g.extra===0,J(g));
  check("A. nothing is sent to the AI server",!reqs.some((u)=>u.includes("cloudfunctions.net")),reqs.filter((u)=>u.includes("cloudfunctions")).join());
  check("no page errors (not on a Firebase address)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- B to I: one app on a Firebase address, signed in, a group of 10 words as the flashcards pool ----
 await section("B-I",async(reg)=>{
  const {a,p,ctl}=await flash(reg,{speech:true});
  const names=WORDS.map((x)=>x[0]);

  // B. the summary block
  let order=await round(p,{},"#cdStart");
  const avail=await p.evaluate(()=>typeof window.wqStory==="object"&&!!window.wqStory&&window.wqStory.available());
  check("B. after a round where every word was known there is no story block (although the story feature is on here)",avail===true&&!!(await p.$(".cdsum"))&&!(await p.$(".stbox"))&&!(await p.$("[data-story-summary]"))&&!(await p.$("#stBtn")),"available="+avail);
  const k4={anchor:"no",candle:"no",quiver:"no",feather:"mid"};   // 3 'לא ידעתי' and 1 'כמעט'
  order=await round(p,k4,"#cdMore"); const want=missed(order,k4);
  const b=await blockInfo(p);
  check("B. with 3 'לא ידעתי' and 1 'כמעט' the block has the label, and the button 'סיפור מ־4 המילים שלא ידעתי'",!!b&&b.btnTag==="BUTTON"&&b.btn===T.btnN(4)&&b.text.includes(T.label)&&b.text.indexOf(T.label)<b.text.indexOf(T.btnN(4)),J(b));
  check("B. ... and the tip holds '5 סיפורים ביום' (the whole tip, as in the plan) and there is no note for several stories",!!b&&b.tip===T.tip(5)&&b.tip.includes("5 סיפורים ביום")&&b.note===null,J(b&&[b.tip,b.note]));
  check("B. the block sits after the practice-again buttons and before 'סבב נוסף'",!!b&&b.afterRep===true&&b.beforeMore===true,J(b&&[b.afterRep,b.beforeMore]));
  const sumNums=await p.evaluate(()=>[...document.querySelectorAll(".cdsum b")].map((x)=>+x.textContent));

  // D. the request (and a quick double press), with the waiting screen in between
  const before=await snap(p);
  ctl.used=0; let release; ctl.gate=new Promise((r)=>{ release=r; });
  const dbl=await p.evaluate(()=>{ const x=document.getElementById("stBtn"); if(!x) return false; x.click(); x.click(); return true; });
  await until(()=>ctl.calls.length>=1,6000); await p.waitForTimeout(500);
  check("D. a quick double press sends one request, not two",dbl&&ctl.calls.length===1,`pressed=${dbl} calls=${ctl.calls.length}`);
  check("D. while the story is on its way the waiting text 'הסיפור בדרך… עוד רגע' is shown",await waitFor(p,"#cdBody .stwait",3000)&&(await textOf(p,"#cdBody .stwait")).includes(T.wait),String(await textOf(p,"#cdBody .stwait")));
  release(); ctl.gate=null;
  const shown=await waitFor(p,"#cdBody .story .strow",8000);
  const c=ctl.calls[0];
  check("D. the request goes to the Tel Aviv server as a POST with a JSON body and the person's sign-in proof",!!c&&c.url===SERVER&&c.method==="POST"&&/application\/json/.test(c.ct)&&c.auth==="Bearer tok-mom@example.com"&&same(Object.keys(c.body),["data"]),J(c));
  check("D. it asks for job 'story' with the missed words first, then the 'almost' words, and no topic",!!c&&c.body.data.job==="story"&&same(c.body.data.words,want)&&same(Object.keys(c.body.data).sort(),["job","words"]),J(c&&c.body)+" wanted "+J(want));
  check("D. ... and that is the only request for this press",ctl.calls.length===1,String(ctl.calls.length));

  // E. the story screen (16 sentences)
  const story=storyFor(want);
  let s=await screen(p,"#cdBody");
  check("E. the story screen replaces the summary in the card area (a .story inside #cdBody, no summary, no card)",shown&&!!s&&s.story&&!s.sum&&!s.card,J(s&&[s.story,s.sum,s.card]));
  check("E. round 5: the header of a single story has NO chip `סיפור`, only the count '4 מילים' (and the back button in the corner)",!!s&&s.chip===null&&s.count===T.count(4),J(s&&[s.chip,s.count]));
  check("E. the title is shown",!!s&&s.title===story.title,J(s&&s.title));
  check("E. there is one row (.strow[data-i]) for each of the 16 sentences, in order, each with its English",!!s&&same(s.idx,Array.from({length:16},(_,i)=>String(i)))&&same(s.en,story.sentences.map((x)=>x.en)),J(s&&s.en));
  check("E. the 4 words are highlighted in the English (4 marks; the bent word 'quivered' for 'quiver' too)",!!s&&same([...s.marks].map((x)=>x.toLowerCase()).sort(),[...story.forms].sort())&&s.marks.length===4,J(s&&s.marks)+" wanted "+J(story.forms));
  check("E. the Hebrew starts closed (no .sthe) and the tap hint is shown; the button offers 'הצגת כל התרגום'",!!s&&s.open.every((x)=>x===null)&&s.hint===T.hint&&s.toggle===T.showAll,J(s&&[s.hint,s.toggle]));
  await clk(p,'#cdBody .strow[data-i="3"]'); s=await screen(p,"#cdBody");
  check("E. tapping a sentence opens its Hebrew, and only that one",!!s&&s.open[3]===HE[3]&&s.open.filter((x)=>x!==null).length===1,J(s&&s.open));
  await clk(p,'#cdBody .strow[data-i="3"]'); s=await screen(p,"#cdBody");
  check("E. tapping it again closes it",!!s&&s.open.length===16&&s.open.every((x)=>x===null),J(s&&s.open));
  await clk(p,"#stToggle"); s=await screen(p,"#cdBody");
  check("E. 'הצגת כל התרגום' opens all 16 Hebrew lines (each under its English) and the button becomes 'הסתרת התרגום'",!!s&&same(s.open,HE)&&s.toggle===T.hideAll,J(s&&[s.open.length,s.toggle]));
  await clk(p,"#stToggle"); s=await screen(p,"#cdBody");
  check("E. 'הסתרת התרגום' closes them all again",!!s&&s.open.every((x)=>x===null)&&s.toggle===T.showAll,J(s&&[s.open.filter(Boolean).length,s.toggle]));
  const wantChips=want.map((w)=>({b:w,he:HEW[w]}));
  check("E. under the story: 'המילים בסיפור:' and a chip for each word, the word in <b dir=ltr> and its Hebrew meaning",!!s&&s.wt===T.words&&s.chips.length===4&&wantChips.every((x)=>s.chips.some((c)=>c.b===x.b&&c.dir==="ltr"&&c.text.includes(x.he))),J(s&&s.chips));
  check("E. the limit line says 'סיפורים להיום: 1 מתוך 5' with 5 dots, the first one filled",!!s&&s.lim===T.lim(1,5)&&s.dots===5&&s.used===1,J(s&&[s.lim,s.dots,s.used]));
  check("E. the story tip says it is a daily limit of 5, that tomorrow starts again, and that the AI can make mistakes",!!s&&s.tip2===T.tip2(5),J(s&&s.tip2));
  check("E. this was the only story of the run, so it says it was the last, with 4 stories left today",!!s&&s.last===T.last(4),J(s&&s.last));
  check("E. the buttons: 'השמעה', 'חזרה לסיכום', and no 'next story' button",!!s&&s.sound===T.sound&&s.back===T.back&&s.next===null,J(s&&[s.sound,s.back,s.next]));
  const after=await snap(p);
  const noKept=(s)=>J(JSON.parse(s).filter(([k])=>k!=="wqStories")), kept=JSON.parse(after).find(([k])=>k==="wqStories");
  check("E. round 2: the only thing saved on the device is the 24-hour story list (wqStories, one story); no other key, not even the choice 'show all the Hebrew'",shown&&noKept(before)===noKept(after)&&!!kept&&JSON.parse(kept[1]).length===1,shown?(noKept(before)===noKept(after)?"the list is missing or has the wrong size":"another saved key changed"):"the story screen did not appear");

  // I. reading aloud (a pretend voice)
  await p.evaluate(()=>{ window.__hold=true; window.__said=[]; window.__cancels=0; });
  const label=()=>textOf(p,"#stSound");
  await clk(p,"#stSound"); await until(async()=>(await label())===T.stop,3000);
  const said=await p.evaluate(()=>window.__said.join(" | "));
  check("I. one press speaks the title and the English sentences (and no Hebrew)",said.includes(story.title)&&story.sentences.every((x)=>said.includes(x.en))&&!/[֐-׿]/.test(said),said.slice(0,120));
  check("I. while it speaks the button says 'עצירה'",(await label())===T.stop,String(await label()));
  const n1=await p.evaluate(()=>window.__said.length);
  await clk(p,"#stSound"); await until(async()=>(await label())===T.sound,3000);
  const st2=await p.evaluate(()=>({speaking:window.speechSynthesis.speaking,cancels:window.__cancels,said:window.__said.length}));
  check("I. a second press stops the voice (cancel), speaks nothing new, and the button says 'השמעה' again",!st2.speaking&&st2.cancels>=1&&st2.said===n1&&(await label())===T.sound,J(st2)+" "+await label());
  await clk(p,"#stSound"); await until(async()=>(await label())===T.stop,3000);
  await p.evaluate(()=>window.__finish());
  check("I. when the voice ends by itself the button goes back to 'השמעה'",await until(async()=>(await label())===T.sound,3000),String(await label()));
  await p.evaluate(()=>{ window.__hold=false; });

  // H. back to the summary: the same numbers, the story block, and no second celebration
  const cele1=await p.evaluate(()=>window.__cele);
  await p.evaluate(()=>document.querySelectorAll(".cele").forEach((x)=>x.remove()));
  const backed=await clk(p,"#stBack"); await p.waitForTimeout(300);
  const h=await p.evaluate(()=>({nums:[...document.querySelectorAll(".cdsum b")].map((x)=>+x.textContent),cele:window.__cele,celeEl:document.querySelectorAll(".cele").length,box:!!document.querySelector(".stbox[data-story-summary] #stBtn"),btn:(document.getElementById("stBtn")||{}).textContent,more:!!document.getElementById("cdMore"),story:!!document.querySelector(".story")}));
  check("H. 'חזרה לסיכום' brings the summary back with the same numbers and the story block (and the story screen is gone)",backed&&same(h.nums,sumNums)&&h.box&&norm(h.btn)===T.btnN(4)&&h.more&&!h.story,J(h));
  check("H. ... without a second celebration",backed&&h.cele===cele1&&h.celeEl===0,J([cele1,h.cele,h.celeEl]));

  // G. problems (the story screen shows the message; 'חזרה לסיכום' returns to the summary where the button works again)
  const back=[];
  const press=async(handler)=>{ ctl.handler=handler; const n=ctl.calls.length; await p.evaluate(()=>localStorage.removeItem("wqStories"));   // round 2: a story already saved for these words would be shown without asking the server, so every scenario starts with nothing saved
   const r=await clk(p,"#stBtn"); await waitFor(p,"#cdBody .stmsg, #cdBody .story .strow",8000); return {r,n}; };
  const goBack=async()=>{ const x=await clk(p,"#stBack"); back.push(x&&await waitFor(p,"#stBtn",3000)); };
  ctl.used=0;
  await press(()=>fail(429,"RESOURCE_EXHAUSTED",T.limitMsg,{kind:"stories",why:"person",limit:5}));
  s=await screen(p,"#cdBody");
  check("G. when the daily limit is reached the server's own message is shown as an alert",!!s&&s.msg===T.limitMsg&&s.msgErr&&(s.msgRole==="alert"||s.msgRole==="status"),J(s&&[s.msg,s.msgErr,s.msgRole]));
  check("G. ... with all the dots filled ('סיפורים להיום: 5 מתוך 5'), the limit tip, and the back button",!!s&&s.lim===T.lim(5,5)&&s.dots===5&&s.used===5&&s.all.includes(T.limitTip(5))&&s.back===T.back,J(s&&[s.lim,s.dots,s.used,s.back]));
  await goBack();
  await press(()=>({abort:true})); s=await screen(p,"#cdBody"); const offlineWords=reqWords(ctl,ctl.calls.length-1);
  check("G. with no internet it says 'אין חיבור לאינטרנט. אפשר לנסות שוב.' and offers 'ניסיון נוסף'",!!s&&s.msg===T.offline&&s.msgErr&&s.retry===T.retry,J(s&&[s.msg,s.msgErr,s.retry]));
  ctl.handler=(d)=>storyAnswer(d.words||[],++ctl.used,ctl.limit); const n0=ctl.calls.length;
  await clk(p,"#stRetry"); const okAgain=await waitFor(p,"#cdBody .story .strow",8000);
  check("G. 'ניסיון נוסף' asks again for the same words, and the story comes",ctl.calls.length===n0+1&&same(reqWords(ctl,n0),offlineWords)&&same(offlineWords,want)&&okAgain,J([n0,ctl.calls.length,offlineWords]));
  await goBack();
  await press(()=>({status:500,raw:"<html>oops</html>"})); s=await screen(p,"#cdBody");
  check("G. an answer that is not understood says 'משהו השתבש. אפשר לנסות שוב.'",!!s&&s.msg===T.other&&s.msgErr,J(s&&[s.msg,s.msgErr]));
  await goBack();
  await press(()=>fail(503,"UNAVAILABLE","לא הצלחנו להכין תשובה טובה. אפשר לנסות שוב.")); s=await screen(p,"#cdBody");
  check("G. a Hebrew message that the server sends is shown as it comes",!!s&&s.msg==="לא הצלחנו להכין תשובה טובה. אפשר לנסות שוב.",J(s&&s.msg));
  await goBack();
  await press(()=>fail(401,"UNAUTHENTICATED","x")); s=await screen(p,"#cdBody");
  check("G. an expired sign-in says 'ההתחברות פגה. צריך להתחבר שוב.'",!!s&&s.msg===T.expired&&s.msgErr,J(s&&[s.msg,s.msgErr]));
  await goBack();
  check("G. after every problem 'חזרה לסיכום' returns to the summary and the story button is there again",back.length===5&&back.every((x)=>x===true),J(back));

  // F (part). the last-story text and the limit follow the server's numbers
  const nothingSaved=()=>p.evaluate(()=>localStorage.removeItem("wqStories"));   // round 2: a saved story is shown without asking the server
  await nothingSaved(); ctl.handler=(d)=>storyAnswer(d.words||[],4,5); await openStory(p); s=await screen(p,"#cdBody");
  check("F. used 4 of 5: the last-story text says one story is left ('נשאר עוד סיפור אחד להיום.') and 4 dots are filled",!!s&&s.last===T.last(1)&&s.used===4&&s.lim===T.lim(4,5),J(s&&[s.last,s.used,s.lim]));
  await clk(p,"#stBack");
  await nothingSaved(); ctl.handler=(d)=>storyAnswer(d.words||[],5,5); await openStory(p); s=await screen(p,"#cdBody");
  check("F. used 5 of 5: the last-story text says 'הגענו למגבלה של היום.' and all 5 dots are filled",!!s&&s.last===T.last(0)&&s.used===5&&s.dots===5,J(s&&[s.last,s.used,s.dots]));
  await clk(p,"#stBack");
  await nothingSaved(); ctl.handler=(d)=>storyAnswer(d.words||[],1,3); await openStory(p); s=await screen(p,"#cdBody");
  check("F. the limit comes from the server: a limit of 3 gives 'סיפורים להיום: 1 מתוך 3', 3 dots and a tip that says 3",!!s&&s.lim===T.lim(1,3)&&s.dots===3&&s.used===1&&s.tip2===T.tip2(3),J(s&&[s.lim,s.dots,s.tip2]));
  await clk(p,"#stBack");
  ctl.handler=(d)=>storyAnswer(d.words||[],++ctl.used,ctl.limit);

  // B (part). one missed word
  const k1={teapot:"no"};
  order=await round(p,k1,"#cdMore"); const b1=await blockInfo(p);
  check("B. with 1 missed word the button says 'סיפור מהמילה שלא ידעתי' and the tip is shown",!!b1&&b1.btn===T.btn1&&b1.tip===T.tip(5),J(b1&&[b1.btn,b1.tip]));

  // B and F. 9 missed words: 2 stories (6 + 3)
  const k9=marks(names,6,3);   // 6 'לא ידעתי', 3 'כמעט ידעתי', 1 known
  order=await round(p,k9,"#cdMore"); const want9=missed(order,k9);
  const b9=await blockInfo(p);
  check("B. with 9 missed words the button is in the plural: 'סיפורים מ־9 המילים שלא ידעתי'",!!b9&&b9.btn===T.btnMany(9),J(b9&&b9.btn));
  check("B. ... and the note says '2 סיפורים' with the sizes (6 in the first, 3 in the second), then the daily limit on a second line; no 1-story tip",!!b9&&!!b9.note&&b9.note[0]===T.note1(9,2,"6 בראשון ו־3 בשני")&&b9.note[1]===T.note2(5)&&b9.tip===null,J(b9&&[b9.note,b9.tip]));
  ctl.used=0; ctl.calls.length=0;
  await openStory(p); s=await screen(p,"#cdBody");
  check("F. two stories: the header says 'סיפור 1 מתוך 2' and '6 מילים', and the first request has the first 6 words (the 'לא ידעתי' ones)",!!s&&s.chip===T.chipN(1,2)&&s.count===T.count(6)&&same(reqWords(ctl,0),want9.slice(0,6)),J(s&&[s.chip,s.count])+" "+J(reqWords(ctl,0)));
  check("F. story 1 has the button 'הסיפור הבא · 3 מילים' and no last-story text",!!s&&s.next===T.next(3)&&s.last===null,J(s&&[s.next,s.last]));
  await clk(p,"#stToggle");   // all the Hebrew open in story 1
  await clk(p,"#stNext"); const second=await storyNo(p,2,2);
  s=await screen(p,"#cdBody");
  check("F. 'הסיפור הבא' asks for words 7 and up only (the 3 'כמעט ידעתי' words), once",second&&ctl.calls.length===2&&same(reqWords(ctl,1),want9.slice(6)),J(ctl.calls.map((x)=>x.body.data.words)));
  check("F. story 2: the header says 'סיפור 2 מתוך 2' and '3 מילים', and there is no next button",!!s&&s.chip===T.chipN(2,2)&&s.count===T.count(3)&&s.next===null,J(s&&[s.chip,s.count,s.next]));
  check("F. story 2 ends the run: 'זה הסיפור האחרון. נשארו עוד 3 סיפורים להיום.' and 2 dots are filled ('סיפורים להיום: 2 מתוך 5')",!!s&&s.last===T.last(3)&&s.used===2&&s.lim===T.lim(2,5),J(s&&[s.last,s.used,s.lim]));
  check("F. every story starts with the Hebrew closed, even after 'show all' in the story before",!!s&&s.open.every((x)=>x===null)&&s.toggle===T.showAll,J(s&&[s.open.filter(Boolean).length,s.toggle]));
  await clk(p,"#stBack"); await waitFor(p,"#stBtn",3000);
  const nB=ctl.calls.length; await openStory(p); s=await screen(p,"#cdBody");
  check("F. closing the story screen ends the run: pressing the button again starts from story 1 ('סיפור 1 מתוך 2'); round 2: story 1 was saved, so it comes from the phone with no new call",ctl.calls.length===nB&&!!s&&s.chip===T.chipN(1,2),J([nB,ctl.calls.length,s&&s.chip]));
  await clk(p,"#stBack");

  // F (7 words: the next button says 'מילה אחת')
  const k7=marks(names,7,0);
  order=await round(p,k7,"#cdMore"); const want7=missed(order,k7);
  const b7=await blockInfo(p);
  check("B. with 7 missed words the note says how they are shared: '6 בראשון ומילה אחת בשני'",!!b7&&!!b7.note&&b7.note[0]===T.note1(7,2,"6 בראשון ומילה אחת בשני"),J(b7&&b7.note));
  ctl.calls.length=0; ctl.used=0; await nothingSaved();   // round 2b: a story saved for the same first six words (a random order) would be shown without a call
  await openStory(p); s=await screen(p,"#cdBody");
  check("F. with 7 words the next button says 'הסיפור הבא · מילה אחת'",!!s&&s.next===T.next(1),J(s&&s.next));
  await clk(p,"#stNext"); await storyNo(p,2,2); s=await screen(p,"#cdBody");
  check("F. the second story has one word: '1 מילה אחת' in the header, and the request has word 7 only",!!s&&s.count===T.count(1)&&ctl.calls.length===2&&same(reqWords(ctl,1),want7.slice(6)),J(s&&s.count)+" "+J(ctl.calls.map((x)=>x.body.data.words)));
  check("no page errors (summary, story screen, problems)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- I. a muted app: a toast says so, and nothing is spoken ----
 await section("I-muted",async(reg)=>{
  const {a,p}=await flash(reg,{speech:true,storage:{wqMuted:"1"}});
  await round(p,{anchor:"no",button:"no"},"#cdStart"); await openStory(p);
  await p.evaluate(()=>{ window.__said=[]; });
  await clk(p,"#stSound");
  const toast=await until(async()=>(await textOf(p,".toast"))!==null,3000), said=await p.evaluate(()=>window.__said.length);
  check("I. when the app's sound is muted, pressing 'השמעה' shows a toast that says the sound is off, and nothing is spoken",toast&&(await textOf(p,".toast")).includes(T.muted)&&said===0,String(await textOf(p,".toast"))+" said="+said);
  check("no page errors (muted)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- C. signed out: the sign-in window opens first, then the story is requested by itself ----
 await section("C-signin",async(reg)=>{
  const {a,p,ctl}=await flash(reg,{user:""});
  const k={anchor:"no",button:"mid"}; const order=await round(p,k,"#cdStart"), want=missed(order,k);
  const pressed=await clk(p,"#stBtn"), opened=pressed&&await waitFor(p,".acctsheet[data-view=in]",6000);
  check("C. not signed in: pressing the story button opens the sign-in window, with the reason 'כדי לכתוב סיפור עם AI צריך להתחבר. אחרי ההתחברות הסיפור ייכתב אוטומטית.'",opened&&(await textOf(p,".acctsheet .acreason"))===T.reason,String(await textOf(p,".acctsheet .acreason")));
  check("C. ... and nothing is requested yet",opened&&ctl.calls.length===0,String(ctl.calls.length));
  if(opened){ await p.fill("#acEmail","mom@example.com",{timeout:4000}); await p.fill("#acPw","secret",{timeout:4000}); await p.click("#acGo",{timeout:4000}); }
  const got=opened&&await waitFor(p,"#cdBody .story .strow",8000);
  check("C. after signing in the window closes by itself and the story is requested by itself, with that person's proof and the words",got&&await gone(p,".acctsheet")&&ctl.calls.length===1&&ctl.calls[0].auth==="Bearer tok-mom@example.com"&&same(reqWords(ctl,0),want),J(ctl.calls.map((x)=>[x.auth,x.body.data.words])));
  check("no page errors (sign-in then story)",a.errors.length===0,a.errors.join("|"));
 });
 await section("C-closed",async(reg)=>{
  const {a,p,ctl}=await flash(reg,{user:""});
  await round(p,{anchor:"no",button:"mid"},"#cdStart");
  const pressed=await clk(p,"#stBtn"), opened=pressed&&await waitFor(p,".acctsheet[data-view=in]",6000);
  if(opened) await clk(p,"#acClose");
  const shown=opened&&await waitFor(p,"#cdBody .stmsg",5000);
  check("C. closing the sign-in window without signing in shows 'כדי לכתוב סיפור עם AI צריך להתחבר. אפשר ללחוץ שוב אחרי ההתחברות.' and requests nothing",shown&&(await textOf(p,"#cdBody .stmsg"))===T.closed&&ctl.calls.length===0,String(await textOf(p,"#cdBody .stmsg"))+" calls="+ctl.calls.length);
  const again=await clk(p,"#stBtn");
  check("C. ... and the story button still works (pressing it asks to sign in again)",again&&await waitFor(p,".acctsheet[data-view=in]",6000),"");
  check("no page errors (sign-in window closed)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- K. words the server would refuse are left out and named ----
 await section("K",async(reg)=>{
  const LONG="wordy".repeat(8)+"w";   // 41 letters
  const list=[["anchor","עוגן"],["top10","מקום עשירי"],["button","כפתור"],[LONG,"ארוך מאוד"],["ice cream","גלידה"],["candle","נר"],["lantern","פנס"]];
  const {a,p,ctl}=await flash(reg,{words:list});
  const k=Object.fromEntries(list.map(([w])=>[w,"no"])); const order=await round(p,k,"#cdStart");
  const planned=order.filter((w)=>w!=="top10"&&w!==LONG), bk=await blockInfo(p);
  check("K. a word with a digit and a 41-letter word are named in the 'המילים האלה לא נכנסו לסיפור:' line, and no good word is",!!bk&&!!bk.skip&&bk.skip.startsWith(T.skipped)&&bk.skip.includes("top10")&&bk.skip.includes(LONG)&&!/anchor|button|candle|lantern|ice cream/.test(bk.skip),J(bk&&bk.skip));
  check("K. the button counts only the 5 words that go into stories ('סיפור מ־5 המילים שלא ידעתי')",!!bk&&bk.btn===T.btnN(5)&&bk.tip===T.tip(5),J(bk&&[bk.btn,bk.tip]));
  await openStory(p);
  check("K. the request holds only the 5 good words, in order (a phrase with a space, 'ice cream', is a good word)",ctl.calls.length===1&&same(reqWords(ctl,0),planned)&&planned.includes("ice cream")&&planned.length===5,J(ctl.calls.map((x)=>x.body.data.words)));
  check("no page errors (words the server refuses)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- J. the group box ----
 await section("J",async(reg)=>{
  const names=["teapot","anchor","pillow","button","ribbon","candle","feather","lantern"], sorted=[...names].sort();   // 8 words, stored out of order
  const {a,p,ctl}=await flash(reg,{names,tab:"words"});
  await clk(p,"#grpBox > summary");
  const tools=await p.evaluate(()=>{ const t=document.querySelector("#grpBox .tools"), f=t?t.firstElementChild:null; return {has:!!t,id:f?f.id:null,attr:f?f.hasAttribute("data-grpstory"):false,text:f?f.textContent.replace(/\s+/g," ").trim():null,edit:!!(t&&t.querySelector("[data-grpedit]")),end:!!(t&&t.querySelector("[data-grpend]")),form:!!document.getElementById("stForm")}; });
  check("J. the story button is the FIRST button of the group's tool row: #stGrpBtn with data-grpstory, 'סיפורים מהמילים בקבוצה', before 'עריכת הקבוצה' and 'סיום קבוצה'",tools.has&&tools.id==="stGrpBtn"&&tools.attr&&tools.text===T.grpBtn&&tools.edit&&tools.end,J(tools));
  check("J. the form is not open yet (only the button is), and nothing is requested",tools.id==="stGrpBtn"&&!tools.form&&ctl.calls.length===0,J([tools.id,tools.form,ctl.calls.length]));
  await clk(p,"#stGrpBtn"); const open=await waitFor(p,"#stForm",3000);
  const f=open?await p.evaluate(()=>{
   const F=document.getElementById("stForm"), tl=document.querySelector("#grpBox .tools"), t=(e)=>e?e.textContent.replace(/\s+/g," ").trim():null, inp=F.querySelector("#stTopic");
   return {inBox:document.getElementById("grpBox").contains(F),afterTools:!!tl&&!!(tl.compareDocumentPosition(F)&Node.DOCUMENT_POSITION_FOLLOWING),text:t(F),tip:t(F.querySelector(".sttip")),note:t(F.querySelector(".stnote")),go:t(F.querySelector("#stGo")),cancel:t(F.querySelector("#stCancel")),
    batches:[...F.querySelectorAll(".stbatch")].map((b)=>({hasN:b.hasAttribute("data-n"),h:t(b.querySelector(".stbatch-h")),chips:[...b.querySelectorAll(".stw")].map((c)=>c.textContent.replace(/[^A-Za-z '-]/g,"").trim())})),
    topic:inp?{max:inp.getAttribute("maxlength"),ph:inp.getAttribute("placeholder"),tag:inp.tagName}:null};
  }):null;
  check("J. pressing it opens the inline form #stForm inside the group box, after the tool row",open&&!!f&&f.inBox&&f.afterTools&&ctl.calls.length===0,J(f&&[f.inBox,f.afterTools]));
  check("J. the form has the title 'סיפורים מהמילים בקבוצה' and the tip 'המילים לפי סדר הרשימה...'",!!f&&f.text.includes(T.grpBtn)&&f.tip===T.grpTip,J(f&&f.tip));
  check("J. 8 words are shown as 2 stories in A to Z order: 'סיפור 1 · 6 מילים' with the first 6 words, 'סיפור 2 · 2 מילים' with the last 2, each word in a chip",!!f&&f.batches.length===2&&f.batches.every((b)=>b.hasN)&&f.batches[0].h===T.grpBatch(1,6)&&f.batches[1].h===T.grpBatch(2,2)&&same(f.batches[0].chips,sorted.slice(0,6))&&same(f.batches[1].chips,sorted.slice(6)),J(f&&f.batches));
  check("J. the note says '8 מילים = 2 סיפורים. מגבלה יומית: 5 סיפורים ביום.'",!!f&&f.note===T.grpNote(8,2,5),J(f&&f.note));
  check("J. the topic field (#stTopic, an input) holds at most 40 characters, has the label 'נושא לסיפור (לא חובה)' and the placeholder 'למשל: יום בגן החיות'",!!f&&!!f.topic&&f.topic.tag==="INPUT"&&f.topic.max==="40"&&f.topic.ph===T.topicPh&&f.text.includes(T.topicLabel),J(f&&f.topic));
  check("J. the buttons are 'כתיבת סיפור 1' (#stGo) and 'ביטול' (#stCancel)",!!f&&f.go===T.go&&f.cancel===T.cancel,J(f&&[f.go,f.cancel]));
  // a bad topic
  await p.fill("#stTopic",'say "hi"',{timeout:3000}).catch(()=>{}); await clk(p,"#stGo"); await p.waitForTimeout(500);
  check("J. a topic with a double quote shows 'הנושא לא תקין. עד 40 תווים: אותיות, ספרות ורווחים.' and sends nothing",(await textOf(p,"#stForm .stmsg"))===T.badTopic&&ctl.calls.length===0,String(await textOf(p,"#stForm .stmsg"))+" calls="+ctl.calls.length);
  await p.evaluate(()=>{ const i=document.getElementById("stTopic"); if(i){ i.value="a".repeat(41); i.dispatchEvent(new Event("input",{bubbles:true})); } });   // typing stops at 40, so the 41 letters are put in by the test
  await clk(p,"#stGo"); await p.waitForTimeout(500);
  check("J. a topic of 41 characters (put in by the test, as typing stops at 40) is refused too, and nothing is sent",(await textOf(p,"#stForm .stmsg"))===T.badTopic&&ctl.calls.length===0,String(await textOf(p,"#stForm .stmsg"))+" calls="+ctl.calls.length);
  // the form survives a redraw of the Words tab
  const topic="יום בגן החיות";
  await p.fill("#stTopic",topic,{timeout:3000}).catch(()=>{});
  await clk(p,'#grpBox [data-extoggle="anchor"]'); await p.waitForTimeout(300);
  const surv=await p.evaluate(()=>{ const t=document.querySelector("#grpBox .tools"), i=document.getElementById("stTopic"); return {redrawn:!!document.querySelector('#grpBox .ex-line'),form:!!document.getElementById("stForm"),topic:i?i.value:null,first:t&&t.firstElementChild?t.firstElementChild.id:null,open:document.getElementById("grpBox").open}; });
  check("J. the form and the typed topic survive a redraw of the Words tab (opening a word's sentences), and the button stays first",surv.redrawn&&surv.form&&surv.topic===topic&&surv.first==="stGrpBtn"&&surv.open,J(surv));
  // writing the stories, in a full-screen sheet
  ctl.used=0; await clk(p,"#stGo"); const sheet=await waitFor(p,".stsheet .bkpanel .story .strow",8000);
  const sh=sheet?await p.evaluate(()=>{ const S=document.querySelector(".stsheet"), r=S.getBoundingClientRect(); return {cls:S.className,direct:!!S.querySelector(":scope > .bkpanel"),full:r.width>=window.innerWidth-1&&r.height>=window.innerHeight-1}; }):null;
  let s=await screen(p,".stsheet");
  check("J. 'כתיבת סיפור 1' opens the story in a full-screen sheet (div.bksheet.stsheet > .bkpanel)",sheet&&!!sh&&/\bbksheet\b/.test(sh.cls)&&sh.direct&&sh.full,J(sh));
  check("J. the first request asks for the first 6 words in A to Z order, with the topic",ctl.calls.length===1&&same(reqWords(ctl,0),sorted.slice(0,6))&&ctl.calls[0].body.data.job==="story"&&ctl.calls[0].body.data.topic===topic&&ctl.calls[0].auth==="Bearer tok-mom@example.com",J(ctl.calls.map((x)=>x.body)));
  check("J. the sheet shows 'סיפור 1 מתוך 2', the button 'הסיפור הבא · 2 מילים' and a close button 'סגירה' instead of 'חזרה לסיכום'",!!s&&s.chip===T.chipN(1,2)&&s.next===T.next(2)&&s.back===T.close&&s.lim===T.lim(1,5),J(s&&[s.chip,s.next,s.back,s.lim]));
  await clk(p,".stsheet #stNext"); const second=await storyNo(p,2,2,".stsheet");
  check("J. the next story asks for words 7 and 8 only, with the same topic",second&&ctl.calls.length===2&&same(reqWords(ctl,1),sorted.slice(6))&&ctl.calls[1].body.data.topic===topic,J(ctl.calls.map((x)=>x.body.data)));
  await clk(p,".stsheet #stBack");
  check("J. 'סגירה' closes the sheet",sheet&&await gone(p,".stsheet",4000),sheet?"":"the sheet never opened");
  if(!(await p.$("#stForm"))) await clk(p,"#stGrpBtn");
  await clk(p,"#stCancel");
  check("J. 'ביטול' closes the form (the story button stays)",await gone(p,"#stForm",3000)&&!!(await p.$("#stGrpBtn")),"");
  check("no page errors (group stories)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- L. the files ----
 {
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const vers=[...html.matchAll(/(?:src|href)="[^"]+\?v=(\d+)"/g)].map((m)=>m[1]);
  check("L. index.html carries ?v=71 on all 15 files (the stylesheet, 13 scripts and the new story.js), and no other number",vers.length===15&&vers.every((v)=>v==="71"),vers.join());
  const order=[...html.matchAll(/<script src="([^"?]+)/g)].map((m)=>m[1]);
  check("L. story.js is loaded after fillin.js and before addwords.js",order.includes("story.js")&&order.indexOf("story.js")>order.indexOf("fillin.js")&&order.indexOf("story.js")<order.indexOf("addwords.js"),order.join());
  check("L. the story.js script line says ?v=71",/<script src="story\.js\?v=71"><\/script>/.test(html),"");
  const {referencedFiles}=require("../scripts/stage-site");
  check("L. the staging script publishes story.js",referencedFiles(root).includes("story.js"),"");
 }
 done();
})();
