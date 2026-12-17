const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
// The phone side of the story buttons, part 1: the helpers of window.wqStory (plan, the texts of the summary block) and the details of the story screen
// (highlighted words, text that must never become HTML). Part 2 (the whole behavior through the app) is tests/story.test.js.
// Every check goes through the page, so while story.js does not exist each check FAILS on its own line (nothing here crashes the file).

const norm=(s)=>String(s==null?"":s).replace(/\s+/g," ").trim();
const call=(p,fn,arg)=>p.evaluate(fn,arg).then((value)=>({value}),(e)=>({error:norm(String(e&&e.message||e).split("\n")[0])}));   // a missing wqStory becomes {error}, never a crash
const J=(x)=>JSON.stringify(x);
const waitFor=async(p,css,ms=8000)=>{ try{ await p.waitForSelector(css,{timeout:ms}); return true; }catch(e){ return false; } };
const names=(n)=>Array.from({length:n},(_,i)=>String.fromCharCode(97+Math.floor(i/26))+String.fromCharCode(97+i%26));   // aa, ab, ac ... (plain letters, so the server would accept them)
const section=async(name,fn)=>{
 const apps=[]; const reg=(a)=>{ apps.push(a); return a; };
 try{ await fn(reg); }catch(e){ check(`section "${name}" ran to the end without a crash in the test itself`,false,String(e&&e.stack||e).split("\n").slice(0,3).join(" | ")); }
 for(const a of apps) await a.close().catch(()=>{});
};

// ---- the exact Hebrew texts of the plan (docs/superpowers/plans/2026-12-17-firebase-step5-stories.md, "Texts (exact)") ----
const T={
 label:"סיפור קצר מהמילים:",
 btn1:"סיפור מהמילה שלא ידעתי",
 btnN:(n)=>`סיפור מ־${n} המילים שלא ידעתי`,
 btnMany:(n)=>`סיפורים מ־${n} המילים שלא ידעתי`,
 tip:(L)=>`בכל סיפור עד 6 מילים. מגבלה יומית: אפשר לכתוב עד ${L} סיפורים ביום. המילים: אלה שסומנו ״לא ידעתי״ או ״כמעט ידעתי״.`,
 note1:(n,k,sizes)=>`בכל סיפור עד 6 מילים, לכן ${n} מילים = ${k} סיפורים: ${sizes}.`,
 note2:(L)=>`מגבלה יומית: אפשר לכתוב עד ${L} סיפורים ביום.`,
 skipped:"המילים האלה לא נכנסו לסיפור:",
};

// ---- a pretend AI server (the same protocol as tests/fillin.test.js); ctl.handler decides the answer ----
async function pretendServer(p){
 const ctl={calls:[],handler:()=>({status:500,json:{error:{status:"INTERNAL",message:"no pretend answer was set"}}})};
 await p.route(SERVER,async(route)=>{
  const req=route.request();
  if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
  const body=JSON.parse(req.postData()||"{}"), auth=req.headers()["authorization"]||"";
  ctl.calls.push({body,auth,url:req.url(),method:req.method()});
  const out=(await ctl.handler(body.data||{},auth,ctl.calls.length))||{};
  if(out.abort) return route.abort();
  route.fulfill({status:out.status||200,headers:{...CORS,"content-type":"application/json"},body:out.raw!==undefined?out.raw:JSON.stringify(out.json)});
 });
 return ctl;
}
const storyReply=(title,sentences,used=1,limit=5)=>({json:{result:{source:"ai",story:{title,sentences},usage:{kind:"stories",used,limit}}}});

// ---- words the page knows (custom words are stored on the device), and a way to draw the flashcards summary block without cards.js ----
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const CUSTOM=[mk("tittered","צחקק"),mk("quiver","לרעוד"),mk("cat","חתול")];
const SPY="window.__alerts=0; window.alert=function(){ window.__alerts++; };";   // an injected onerror=alert(1) would be counted here
async function openFake(){
 const a=await openApp({script:SPY+fake("mom@example.com"),storage:{wqCustom:CUSTOM}});
 const ctl=await pretendServer(a.page);
 await a.page.click("[data-tab=cards]");   // makes #cdBody, the place cards.js draws the summary in
 return {a,p:a.page,ctl};
}
// the same two calls cards.js will make: the HTML into #cdBody, then the clicks wired inside it (on a fresh #cdBody, so no old listener is left)
const drawSummary=(p,words)=>call(p,(w)=>{
 const old=document.getElementById("cdBody"), fresh=old.cloneNode(false); old.replaceWith(fresh);
 fresh.innerHTML=wqStory.summaryHtml(w); window.__back=0;
 wqStory.wireSummary(fresh,w,()=>{ window.__back++; });
 return fresh.innerHTML.length;
},words);
const block=(p)=>p.evaluate(()=>{
 const b=document.querySelector("#cdBody .stbox[data-story-summary]"); if(!b) return null;
 const n=(s)=>{ const e=b.querySelector(s); return e?e.textContent.replace(/\s+/g," ").trim():null; };
 const lines=(s)=>{ const e=b.querySelector(s); return e?e.innerText.split(/\n+/).map((x)=>x.replace(/\s+/g," ").trim()).filter(Boolean):null; };
 return {text:b.textContent.replace(/\s+/g," ").trim(),btn:n("#stBtn"),btnTag:b.querySelector("#stBtn")?b.querySelector("#stBtn").tagName:null,tip:n(".sttip"),note:lines(".stnote"),skip:n(".stskip")};
});

(async()=>{
 // ---- A. plan(): the splitting of words into stories of at most 6 (pure, so a plain address is fine) ----
 await section("plan",async(reg)=>{
  const a=reg(await openApp()), p=a.page;
  const api=await call(p,()=>["available","plan","summaryHtml","wireSummary","groupHtml","wireGroup","show"].map((k)=>typeof window.wqStory==="object"&&window.wqStory?typeof window.wqStory[k]:"missing"));
  check("window.wqStory exists and has the 7 functions of the plan: available, plan, summaryHtml, wireSummary, groupHtml, wireGroup, show",!!api.value&&api.value.every((t)=>t==="function"),api.error||J(api.value));
  const av=await call(p,()=>wqStory.available());
  check("on an address that is not Firebase's wqStory.available() is false",av.value===false,av.error||J(av.value));
  const plan=(w)=>call(p,(w)=>wqStory.plan(w),w);
  const sizes=(r)=>r.value&&Array.isArray(r.value.batches)?J(r.value.batches.map((b)=>b.length)):(r.error||"no batches: "+J(r.value));
  for(const [n,want] of [[0,[]],[4,[4]],[6,[6]],[7,[6,1]],[9,[6,3]],[12,[6,6]],[13,[6,6,1]],[30,[6,6,6,6,6]]]){
   const r=await plan(names(n));
   check(`plan: ${n} words are split into stories of ${J(want)} (a 6 + rest split, not a balanced one), nothing skipped`,sizes(r)===J(want)&&Array.isArray(r.value.skipped)&&r.value.skipped.length===0,sizes(r)+" "+(r.value?J(r.value.skipped):""));
  }
  const in13=names(13), r13=await plan(in13);
  check("plan: the order of the words is kept (story 1 is words 1-6, story 2 is words 7-12, story 3 is word 13)",!!r13.value&&J(r13.value.batches)===J([in13.slice(0,6),in13.slice(6,12),in13.slice(12)]),r13.error||J(r13.value));
  const dup=await plan(["aa","bb","aa","cc","bb"]);
  check("plan: a word given twice is planned once (the first place counts)",!!dup.value&&J(dup.value.batches)===J([["aa","bb","cc"]])&&dup.value.skipped.length===0,dup.error||J(dup.value));
  const six=names(6), dup2=await plan(six.concat([six[0]]));
  check("plan: 6 different words and a repeat of the first are one story of 6 (duplicates are removed before splitting)",sizes(dup2)===J([6]),sizes(dup2));
  const good=names(5), long41="x".repeat(41);
  const mix=await plan([good[0],"route66",good[1],"שלום",good[2],good[3],long41,good[4]]);
  check("plan: a word with a digit, a word with Hebrew letters and a 41-letter word are skipped, and the rest are still planned in order",!!mix.value&&J(mix.value.batches)===J([good])&&J([...mix.value.skipped].sort())===J(["route66","שלום",long41].sort()),mix.error||J(mix.value));
  const okShapes=["ice cream","o'clock","well-known","x".repeat(40),"Cat"], shapes=await plan(okShapes);
  check("plan: a phrase with a space, an apostrophe or a hyphen, a 40-letter word and a capital letter are accepted (the server's rule)",!!shapes.value&&J(shapes.value.batches)===J([okShapes])&&shapes.value.skipped.length===0,shapes.error||J(shapes.value));
  check("no page errors (plan)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- B. the texts of the summary block: the button, the 1-story tip, the 2-or-more-stories note with the sizes ----
 await section("summary texts",async(reg)=>{
  const fx=await openFake(); reg(fx.a); const {a,p}=fx;
  const av=await call(p,()=>wqStory.available());
  check("on a Firebase address (the fake sign-in switch) wqStory.available() is true",av.value===true,av.error||J(av.value));
  const none=await call(p,()=>wqStory.summaryHtml([]));
  check("summaryHtml: with no words there is nothing to show (an empty string)",none.value==="",none.error||J(none.value));
  let why="", b;
  const draw=async(w)=>{ const d=await drawSummary(p,w); why=d.error||""; b=await block(p); return d; };
  await draw(["aa"]);
  check("summaryHtml, 1 word: the block has the root .stbox[data-story-summary], the label above the button, and the button #stBtn",!!b&&b.btnTag==="BUTTON"&&b.text.includes(T.label)&&b.text.indexOf(T.label)<b.text.indexOf(T.btn1),why||J(b));
  check("summaryHtml, 1 word: the button says 'סיפור מהמילה שלא ידעתי'",!!b&&b.btn===T.btn1,why||J(b&&b.btn));
  check("summaryHtml, 1 word: the tip (.sttip) holds the 6-word rule, the daily limit of 5 and which words count; there is no note",!!b&&b.tip===T.tip(5)&&b.note===null,why||J(b));
  await draw(names(2));
  check("summaryHtml, 2 words: the button says 'סיפור מ־2 המילים שלא ידעתי' (one story)",!!b&&b.btn===T.btnN(2)&&b.tip===T.tip(5),why||J(b));
  await draw(names(6));
  check("summaryHtml, 6 words (the biggest single story): 'סיפור מ־6 המילים שלא ידעתי' with the tip, no note",!!b&&b.btn===T.btnN(6)&&b.tip===T.tip(5)&&b.note===null,why||J(b));
  await draw(names(7));
  check("summaryHtml, 7 words (two stories): the button is in the plural, 'סיפורים מ־7 המילים שלא ידעתי', and the note (.stnote) replaces the tip",!!b&&b.btn===T.btnMany(7)&&b.note!==null&&b.tip===null,why||J(b));
  // the note: two lines. n words, k stories, and how the words are shared out
  const L2=T.note2(5);
  for(const [n,k,sizes] of [
   [7,2,"6 מילים בראשון ומילה אחת בשני"],
   [8,2,"6 מילים בראשון ו־2 בשני"],
   [9,2,"6 מילים בראשון ו־3 בשני"],
   [13,3,"6 מילים בכל אחד מ־2 הסיפורים הראשונים ומילה אחת באחרון"],
   [15,3,"6 מילים בכל אחד מ־2 הסיפורים הראשונים ו־3 באחרון"],
   [18,3,"6 מילים בכל סיפור"],
   [20,4,"6 מילים בכל אחד מ־3 הסיפורים הראשונים ו־2 באחרון"],
   [30,5,"6 מילים בכל סיפור"],
  ]){
   await draw(names(n));
   check(`the note for ${n} words: '${T.note1(n,k,sizes)}' and, on a second line, the daily limit`,!!b&&!!b.note&&b.note[0]===T.note1(n,k,sizes)&&b.note[1]===L2&&b.note.length===2,why||J(b&&b.note));
  }
  await draw(names(12));
  check("the note for 12 words starts 'בכל סיפור עד 6 מילים, לכן 12 מילים = 2 סיפורים:' and ends with the daily limit line",!!b&&!!b.note&&b.note[0].startsWith("בכל סיפור עד 6 מילים, לכן 12 מילים = 2 סיפורים:")&&b.note[b.note.length-1]===L2,why||J(b&&b.note));
  await draw(["aa","route66","bb","cc"]);
  check("a word the server would refuse is named in the .stskip line: 'המילים האלה לא נכנסו לסיפור: route66.'",!!b&&!!b.skip&&b.skip.startsWith(T.skipped)&&b.skip.includes("route66")&&!b.skip.includes("aa")&&b.skip.endsWith("."),why||J(b&&b.skip));
  check("no page errors (summary texts)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- C. the story screen: highlighted words and text that must never become HTML ----
 await section("story screen",async(reg)=>{
  const fx=await openFake(); reg(fx.a); const {a,p,ctl}=fx;
  const words=["tittered","quiver","daisy chain","cat"];
  const en=[
   "The class tittered when the teacher sat down.",
   "With a quivering hand, Tom opened the box.",
   "Her lip quivered for a moment.",
   "She made a Daisy Chain for her friend.",
   "The CAT sat on the scatter rug.",
   "He read <img src=x onerror=alert(1)> out loud.",
   "Tom & Jerry &lt;b&gt; had fun.",
   "It was a fun day.",
  ];
  const he=["הכיתה צחקקה כשהמורה התיישבה.","ביד רועדת טום פתח את הקופסה.","השפה שלה רעדה לרגע.","היא הכינה שרשרת חרציות לחברה שלה.","החתול ישב על השטיח.","הוא קרא <b>בקול</b> רם.","טום &amp; ג׳רי נהנו.","זה היה יום כיף."];
  const title="<b>Big</b> Day";
  ctl.handler=()=>storyReply(title,en.map((x,i)=>({en:x,he:he[i]})));
  const drawn=await drawSummary(p,words);
  const pressed=!drawn.error&&await p.click("#stBtn",{timeout:4000}).then(()=>true,()=>false);
  const shown=pressed&&await waitFor(p,"#cdBody .story .strow",8000);
  await p.waitForTimeout(300);   // an injected image would run its onerror about now
  const rows=shown?await p.evaluate(()=>[...document.querySelectorAll("#cdBody .stlist .strow")].map((r)=>{ const e=r.querySelector(".sten"); return {i:r.dataset.i,text:e?e.textContent:null,marks:[...r.querySelectorAll(".sten mark")].map((m)=>m.textContent),injected:r.querySelectorAll(".sten img,.sten script,.sten b,.sten i").length}; })):[];
  const why=drawn.error||(pressed?(shown?"":"the story screen did not appear"):"#stBtn could not be pressed");
  const row=(i)=>rows[i]||{marks:null,text:null,injected:null};
  check("the story screen is drawn with one .strow[data-i] for each of the 8 sentences, and each .sten shows the English sentence unchanged",shown&&rows.length===8&&rows.every((r,i)=>r.i===String(i)&&r.text===en[i]),why||J(rows.map((r)=>r.text)));
  check("highlight: the exact word 'tittered' is marked (case and all)",shown&&J(row(0).marks)===J(["tittered"]),why||J(row(0).marks));
  check("highlight: a bent word is marked: 'quivering' for the word 'quiver'",shown&&J(row(1).marks)===J(["quivering"]),why||J(row(1).marks));
  check("highlight: a bent word is marked: 'quivered' for the word 'quiver'",shown&&J(row(2).marks)===J(["quivered"]),why||J(row(2).marks));
  check("highlight: a phrase is marked ('Daisy Chain' for 'daisy chain'), and capital letters do not matter",shown&&!!row(3).marks&&row(3).marks.length>0&&row(3).marks.join(" ").toLowerCase()==="daisy chain",why||J(row(3).marks));
  check("highlight: 'CAT' in capitals is marked for the word 'cat', and the 'cat' inside 'scatter' is not",shown&&J(row(4).marks)===J(["CAT"]),why||J(row(4).marks));
  check("highlight: a sentence without any of the words has no mark",shown&&J(row(7).marks)===J([]),why||J(row(7).marks));
  const mark=shown?await p.evaluate(()=>{ const m=document.querySelector("#cdBody .stlist mark"); if(!m) return null; const s=getComputedStyle(m); return {bg:s.backgroundColor,w:parseInt(s.fontWeight,10),color:s.color}; }):null;
  const css=fs.readFileSync(path.join(root,"brand/tokens/colors.css"),"utf8"), hex=(css.match(/--stw-blush:\s*#([0-9a-fA-F]{6})/)||[])[1];
  const blush=hex?`rgb(${parseInt(hex.slice(0,2),16)}, ${parseInt(hex.slice(2,4),16)}, ${parseInt(hex.slice(4,6),16)})`:"?";
  check("a highlighted word is bold on the blush color of the brand kit (not the browser's yellow)",!!mark&&mark.bg===blush&&mark.w>=600,why||J([mark,blush]));
  check("text from the story is never HTML: an <img onerror> inside an English sentence is shown as the letters, nothing is injected, nothing runs",shown&&row(5).text===en[5]&&row(5).injected===0&&await p.evaluate(()=>window.__alerts)===0&&await p.evaluate(()=>document.querySelectorAll("#cdBody .story img").length)===0,why||J(row(5)));
  check("... also with an ampersand and an entity (they come out exactly as written), and the sentence with an injected tag still has no marks",shown&&row(6).text===en[6]&&row(6).injected===0&&J(row(5).marks)===J([]),why||J(row(6)));
  const ti=shown?await p.evaluate(()=>{ const t=document.querySelector("#cdBody .story .sttitle"); return t?{text:t.textContent,tags:t.querySelectorAll("*").length}:null; }):null;
  check("the title is shown as text too ('<b>Big</b> Day' with its angle brackets, no <b> element)",!!ti&&ti.text===title&&ti.tags===0,why||J(ti));
  if(shown){ await p.click('#cdBody .strow[data-i="5"]',{timeout:4000}).catch(()=>{}); await p.click('#cdBody .strow[data-i="6"]',{timeout:4000}).catch(()=>{}); }
  const heShown=shown?await p.evaluate(()=>[5,6].map((i)=>{ const h=document.querySelector(`#cdBody .strow[data-i="${i}"] .sthe`); return h?{text:h.textContent,tags:h.querySelectorAll("*").length}:null; })):[null,null];
  check("the Hebrew of a sentence is text too: '<b>' and '&amp;' come out as written, no element is made",shown&&!!heShown[0]&&heShown[0].text===he[5]&&heShown[0].tags===0&&!!heShown[1]&&heShown[1].text===he[6]&&heShown[1].tags===0,why||J(heShown));
  check("nothing ran while the story was drawn (no alert from an injected tag)",shown&&await p.evaluate(()=>window.__alerts)===0,why||"");
  check("no page errors (story screen)",a.errors.length===0,a.errors.join("|"));
 });

 // ---- D. the files ----
 {
  const file=path.join(root,"story.js"), has=fs.existsSync(file), js=has?fs.readFileSync(file,"utf8"):"";
  check("story.js exists",has,"the file is not in the repo yet");
  check("story.js talks to exactly one address: the Tel Aviv server",has&&(js.match(/https?:\/\/[^"'`\s)]+/g)||[]).join()===SERVER,has?(js.match(/https?:\/\/[^"'`\s)]+/g)||[]).join():"no file");
  check("story.js holds no key, token or password",has&&!/AIza|sk-ant|ya29\.|-----BEGIN|apiKey/.test(js),has?"":"no file");
  check("story.js saves nothing on the device (no localStorage, sessionStorage, IndexedDB or store.set): stories are never saved",has&&!/localStorage|sessionStorage|indexedDB|store\.set/.test(js),has?"":"no file");
 }
 done();
})();
