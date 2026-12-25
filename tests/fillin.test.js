const {openApp,check,done}=require("./helpers");
const {fake,keyboard}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};

// ---- a pretend AI server: every call is written down, and ctl.handler decides the answer (ctl.gate makes it wait) ----
const answer=(w,change)=>({input_word:w,misspelled:false,did_you_mean:"",translation_he:"לרעוד",explanation_he:"לזוז קצת במהירות, בגלל פחד או קור.",other_meaning_he:"",
 sentences:[`I can see the ${w} in the room now.`,`She said the ${w} was very nice today.`,`We talked about the ${w} for a long time.`],...(change||{})});
const ok=(w,over,change)=>({json:{result:{source:"ai",word:w,answer:answer(w,change),usage:{kind:"words",used:1,limit:30},...(over||{})}}});
const fail=(status,code,message)=>({status,json:{error:{status:code,message}}});
async function pretendServer(p){
 const ctl={calls:[],handler:(d)=>ok(String(d.word||"")),gate:null};
 await p.route(SERVER,async(route)=>{
  const req=route.request();
  if(req.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
  const body=JSON.parse(req.postData()||"{}"), auth=req.headers()["authorization"]||"";
  ctl.calls.push({body,auth,url:req.url(),method:req.method()});
  if(ctl.gate) await ctl.gate;
  const out=(await ctl.handler(body.data||{},auth,ctl.calls.length))||{};
  if(out.abort) return route.abort();
  route.fulfill({status:out.status||200,headers:{...CORS,"content-type":"application/json"},body:out.raw!==undefined?out.raw:JSON.stringify(out.json)});
 });
 return ctl;
}
// an app on the Words tab with the "add words" section open and `rows` empty rows
async function setup(opts={}){
 const a=await openApp({script:(opts.keyboard?keyboard:"")+(opts.plain?"":fake(opts.user===undefined?"mom@example.com":opts.user))});
 const p=a.page, ctl=await pretendServer(p);
 await p.click("[data-tab=addwords]"); await p.click("details.adder:not(.vbox) > summary");
 for(let i=0;i<(opts.rows||1);i++) await p.click("#awRow");
 return {a,p,ctl};
}
const sel=(i,f)=>`#awRows input[data-i="${i}"][data-f="${f}"]`;
const mSel=(i)=>`#awRows textarea[data-i="${i}"][data-f="m"]`;
const sSel=(i,s)=>`#awRows textarea.sin[data-i="${i}"][data-s="${s}"]`;
const btnSel=(i)=>`#awRows .aibtn[data-ai="${i}"]`;
const vals=(p,i=0)=>p.evaluate((i)=>({en:document.querySelector(`#awRows input[data-i="${i}"][data-f="en"]`).value,he:document.querySelector(`#awRows input[data-i="${i}"][data-f="he"]`).value,
 m:document.querySelector(`#awRows textarea[data-i="${i}"][data-f="m"]`).value,exs:[...document.querySelectorAll(`#awRows textarea.sin[data-i="${i}"]`)].map((t)=>t.value)}),i);
const btn=(p,i=0)=>p.evaluate((i)=>{ const b=document.querySelector(`#awRows .aibtn[data-ai="${i}"]`); return {has:!!b,hidden:b?b.hidden:null,disabled:b?b.disabled:null,busy:b?b.getAttribute("aria-busy"):null,text:b?b.textContent:""}; },i);
const text=(p,css)=>p.evaluate((css)=>{ const e=document.querySelector(css); return e?e.textContent.replace(/\s+/g," ").trim():null; },css);
const waitFor=async(p,css)=>{ try{ await p.waitForSelector(css,{timeout:8000}); return true; }catch(e){ return false; } };
const gone=async(p,css)=>{ try{ await p.waitForSelector(css,{state:"detached",timeout:8000}); return true; }catch(e){ return false; } };
const press=async(p,w,i=0)=>{ await p.fill(sel(i,"en"),w); await p.click(btnSel(i)); };

(async()=>{
 // ---- A. not on a Firebase address: no button at all, nothing sent ----
 {
  const a=await openApp(); const p=a.page, reqs=[]; p.on("request",(r)=>reqs.push(r.url()));
  await p.click("[data-tab=addwords]"); await p.click("details.adder:not(.vbox) > summary"); await p.click("#awRow"); await p.fill(sel(0,"en"),"quiver");
  check("on an address that is not Firebase's (the old GitHub address) the row has no AI button at all",await p.evaluate(()=>document.querySelectorAll("#awRows .aibox,#awRows .aibtn").length)===0);
  check("... and nothing is sent to the AI server",!reqs.some((u)=>u.includes("cloudfunctions.net")));
  check("no page errors (not on a Firebase address)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- B. the button, the request, the filling ----
 {
  const {a,p,ctl}=await setup();
  let b=await btn(p);
  const seen=()=>p.evaluate(()=>{ const x=document.querySelector("#awRows .aibtn"); if(!x) return null; const r=x.getBoundingClientRect(), s=getComputedStyle(x); return {w:Math.round(r.width),h:Math.round(r.height),display:s.display,visibility:s.visibility}; });
  check("on a Firebase address the row shows the AI button from the start (visible, with its Hebrew label), but locked while the English field is empty",b.has&&b.hidden===false&&b.disabled===true&&b.busy===null&&b.text==="מילוי עם AI",JSON.stringify(b));
  let sn=await seen();
  check("... and it really is on screen: it takes room in the row (full width, at least 44 px tall), not hidden by the style sheet",!!sn&&sn.display!=="none"&&sn.visibility==="visible"&&sn.w>150&&sn.h>=44,JSON.stringify(sn));
  await p.click(btnSel(0),{force:true}).catch(()=>{}); await p.waitForTimeout(300);
  check("pressing the locked button does nothing: no request, no sign-in window",ctl.calls.length===0&&!(await p.$(".acctsheet")),String(ctl.calls.length));
  await p.fill(sel(0,"en"),"   "); b=await btn(p);
  check("spaces alone do not unlock it",b.hidden===false&&b.disabled===true,JSON.stringify(b));
  await p.fill(sel(0,"en"),"quiver"); b=await btn(p);
  check("it unlocks as soon as an English word is typed (same button, same Hebrew label)",b.hidden===false&&b.text==="מילוי עם AI"&&b.disabled===false,JSON.stringify(b));
  await p.fill(sel(0,"en"),""); b=await btn(p);
  check("... and locks again (still visible) when the word is cleared",b.hidden===false&&b.disabled===true,JSON.stringify(b));
  await p.click("#awRow"); b=await btn(p,1);
  check("a second row added with + has its own visible, locked button, and the first row's button is not affected",b.has&&b.hidden===false&&b.disabled===true&&(await btn(p,0)).disabled===true,JSON.stringify(b));
  await p.fill(sel(1,"en"),"swirl");
  check("typing in the second row unlocks only the second row's button",(await btn(p,1)).disabled===false&&(await btn(p,0)).disabled===true);
  await p.click(`#awRows [data-del="1"]`); await p.fill(sel(0,"en"),"quiver");
  let release; ctl.gate=new Promise((r)=>{ release=r; });
  await p.click(btnSel(0)); await p.waitForFunction(()=>document.querySelector("#awRows .aibtn")&&document.querySelector("#awRows .aibtn").disabled,null,{timeout:6000});
  b=await btn(p);
  check("while it works the button is locked and says the answer is on its way",b.disabled===true&&b.busy==="true"&&b.text==="התשובה בדרך… עוד רגע",JSON.stringify(b));
  await p.evaluate(()=>{ const x=document.querySelector("#awRows .aibtn"); x.disabled=false; x.click(); x.disabled=true; });   // a second press while waiting
  await p.waitForTimeout(300);
  check("a second press while it works sends nothing more (one request)",ctl.calls.length===1,String(ctl.calls.length));
  release(); ctl.gate=null;
  check("the answer arrives: the status line says it was filled by the AI and how many are left today",await waitFor(p,"#awRows .aistat")&&await text(p,"#awRows .aistat span")==="✓ מולא עם AI · נשארו 29 מתוך 30 מילים היום",await text(p,"#awRows .aistat"));
  const v=await vals(p);
  check("the empty fields are filled: translation, explanation and the 3 sentences; the English word is untouched",v.en==="quiver"&&v.he==="לרעוד"&&v.m==="לזוז קצת במהירות, בגלל פחד או קור."&&v.exs.length===3&&v.exs.every((s)=>s.includes("quiver")),JSON.stringify(v));
  const c=ctl.calls[0];
  check("the request goes to the Tel Aviv server, as a POST, with the person's sign-in proof, asking for this one word",c.url===SERVER&&c.method==="POST"&&c.auth==="Bearer tok-mom@example.com"&&JSON.stringify(c.body)==='{"data":{"job":"word","word":"quiver"}}',JSON.stringify(c));
  check("the 'wrong answer' button appears next to the status",await p.evaluate(()=>!!document.querySelector("#awRows .aistat .aireport"))&&await text(p,"#awRows .aireport")==="יש טעות?");
  await p.fill(sel(0,"en"),"quivering");
  check("typing a different word removes the old status (it no longer applies), and the button is back",await gone(p,"#awRows .aistat")&&(await btn(p)).hidden===false&&(await btn(p)).disabled===false&&(await btn(p)).text==="מילוי עם AI");
  check("no page errors (the button)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- C. what the person typed is never overwritten; the second meaning goes into the explanation ----
 {
  const {a,p,ctl}=await setup({rows:2});
  ctl.handler=(d)=>ok(d.word,{},{other_meaning_he:"נרתיק לחיצים."});
  await p.fill(sel(0,"he"),"משהו שכתבתי"); await p.fill(sSel(0,0),"My own sentence.");
  await press(p,"quiver",0); await waitFor(p,"#awRows .aistat");
  const v=await vals(p,0);
  check("typed translation and typed sentence stay exactly as they were; only the empty explanation is filled",v.he==="משהו שכתבתי"&&v.exs.length===1&&v.exs[0]==="My own sentence."&&v.m.length>0,JSON.stringify(v));
  check("a second meaning is added to the explanation as its own line 'משמעות נוספת:'",v.m==="לזוז קצת במהירות, בגלל פחד או קור.\nמשמעות נוספת: נרתיק לחיצים.",JSON.stringify(v.m));
  await p.fill(mSel(1),"ההסבר שלי"); await press(p,"bark",1); await p.waitForFunction(()=>document.querySelectorAll("#awRows .aistat").length===2,null,{timeout:8000});
  const w=await vals(p,1);
  check("a typed explanation stays; the empty translation and sentences are filled",w.m==="ההסבר שלי"&&w.he==="לרעוד"&&w.exs.length===3,JSON.stringify(w));
  check("no page errors (never overwriting)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- D. a word that is already in the shared dictionary ----
 {
  const {a,p,ctl}=await setup();
  ctl.handler=(d)=>({json:{result:{source:"dictionary",word:d.word,answer:answer(d.word)}}});
  await press(p,"quiver"); await waitFor(p,"#awRows .aistat");
  const t=await text(p,"#awRows .aistat span");
  check("an answer from the dictionary says so, and that it was free: no 'how many are left'",t==="✓ מולא מהמילון (חינם)"&&!t.includes("נשארו"),t);
  check("no page errors (dictionary)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- E. a misspelled word: 'did you mean', and nothing is filled until the person says yes ----
 {
  const typo=(d)=>ok(d.word,{},{input_word:d.word,misspelled:true,did_you_mean:"tittered",translation_he:"צחקק בשקט",sentences:["She tittered when the teacher fell off her chair.","The children tittered quietly behind their books today.","He tittered at the funny joke, but he tried to hide it."]});
  const {a,p,ctl}=await setup(); ctl.handler=typo;
  await press(p,"tittred"); await waitFor(p,"#awRows .aidym");
  const q=await text(p,"#awRows .aidq"), v=await vals(p);
  check("a misspelled word asks 'האם התכוונת ל־tittered?' and fills nothing",q==="האם התכוונת ל־tittered?"&&v.he===""&&v.m===""&&v.exs.every((s)=>s===""),JSON.stringify([q,v]));
  check("... the English field still holds what was typed",v.en==="tittred");
  await p.click("#awRows .aiyes");
  const w=await vals(p);
  check("'yes' corrects the spelling in the English field and fills the row from the answer",await waitFor(p,"#awRows .aistat")&&w.en==="tittered"&&w.he==="צחקק בשקט"&&w.exs.length===3&&w.exs.every((s)=>s.includes("tittered")),JSON.stringify(w));
  await a.close();
  const n=await setup(); n.ctl.handler=typo;
  await press(n.p,"tittred"); await waitFor(n.p,"#awRows .aidym"); await n.p.click("#awRows .aino");
  const x=await vals(n.p);
  check("'no' keeps the word as typed, fills nothing and says so",x.en==="tittred"&&x.he===""&&x.m===""&&await text(n.p,"#awRows .acmsg.info")==="המילה נשארה כפי שהיא. אפשר למלא ידנית."&&!(await n.p.evaluate(()=>!!document.querySelector("#awRows .aidym"))),JSON.stringify(x));
  check("no page errors (did you mean)",a.errors.length===0&&n.a.errors.length===0,a.errors.concat(n.a.errors).join("|")); await n.a.close();
 }

 // ---- F. not signed in: the sign-in window asks first, then the word is filled by itself ----
 {
  const {a,p,ctl}=await setup({user:""});
  await press(p,"quiver"); await p.waitForSelector(".acctsheet[data-view=in]",{timeout:8000});
  check("not signed in: the sign-in window opens with the reason, and nothing is sent yet",(await text(p,".acctsheet .acreason"))==="למילוי עם AI צריך להתחבר. המילה תמולא אחרי ההתחברות."&&ctl.calls.length===0);
  await p.fill("#acEmail","mom@example.com"); await p.fill("#acPw","secret"); await p.click("#acGo");
  check("after signing in the window closes by itself and the word is filled, with that person's proof",await waitFor(p,"#awRows .aistat")&&await gone(p,".acctsheet")&&ctl.calls.length===1&&ctl.calls[0].auth==="Bearer tok-mom@example.com"&&(await vals(p)).he==="לרעוד");
  await a.close();
  const b=await setup({user:""});
  await press(b.p,"quiver"); await b.p.waitForSelector(".acctsheet[data-view=in]",{timeout:8000}); await b.p.click("#acClose");
  check("closing the sign-in window without signing in sends nothing and says to press again after signing in",await waitFor(b.p,"#awRows .acmsg.info")&&await text(b.p,"#awRows .acmsg.info")==="למילוי עם AI צריך להתחבר. אחרי ההתחברות לוחצים שוב."&&b.ctl.calls.length===0&&(await vals(b.p)).he==="");
  check("... and the button works again (pressing it asks to sign in again)",(await btn(b.p)).disabled===false&&await (async()=>{ await b.p.click(btnSel(0)); return waitFor(b.p,".acctsheet[data-view=in]"); })());
  check("no page errors (not signed in)",a.errors.length===0&&b.a.errors.length===0,a.errors.concat(b.a.errors).join("|")); await b.a.close();
 }

 // ---- G. when something goes wrong: a short Hebrew message, and what was typed stays ----
 {
  const {a,p,ctl}=await setup();
  await p.fill(sel(0,"he"),"תרגום שכתבתי"); await p.fill(sel(0,"en"),"quiver");
  const table=[
   ["the daily limit",()=>fail(429,"RESOURCE_EXHAUSTED","הגעת למגבלה היומית של מילים עם AI. אפשר שוב מחר."),"הגעת למגבלה היומית של מילים עם AI. אפשר שוב מחר. בינתיים אפשר למלא ידנית."],
   ["the AI could not make a good answer",()=>fail(503,"UNAVAILABLE","לא הצלחנו להכין תשובה טובה. אפשר לנסות שוב."),"לא הצלחנו להכין תשובה טובה. אפשר לנסות שוב."],
   ["a word the server refuses",()=>fail(400,"INVALID_ARGUMENT","המילה לא תקינה. אפשר להקליד מילה או ביטוי קצר באנגלית, עד 40 תווים."),"המילה לא תקינה. אפשר להקליד מילה או ביטוי קצר באנגלית, עד 40 תווים."],
   ["an expired sign-in",()=>fail(401,"UNAUTHENTICATED","x"),"ההתחברות פגה. צריך להתחבר שוב."],
   ["no internet",()=>({abort:true}),"אין חיבור לאינטרנט. אפשר להמשיך ידנית."],
   ["a broken answer",()=>({status:500,raw:"<html>oops</html>"}),"משהו השתבש. אפשר לנסות שוב."],
  ];
  const bad=[];
  for(const [name,h,expected] of table){
   ctl.handler=h; await p.click(btnSel(0));
   const shown=await waitFor(p,"#awRows .acmsg.err")?await text(p,"#awRows .acmsg.err"):null;
   const v=await vals(p), b=await btn(p);
   if(shown!==expected||v.he!=="תרגום שכתבתי"||v.en.trim()!=="quiver"||b.disabled!==false||v.m!==""||v.exs.some((s)=>s)) bad.push(`${name}: shown=${shown} vals=${JSON.stringify(v)} disabled=${b.disabled}`);
   await p.fill(sel(0,"en"),"quiver ");   // typing clears the message; the next case starts clean
  }
  check("every problem shows its own short Hebrew message, leaves everything typed alone, and the button works again",bad.length===0,bad.join(" || "));
  check("no page errors (problems)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- H. reporting a wrong answer ----
 {
  const {a,p,ctl}=await setup();
  await press(p,"quiver"); await waitFor(p,"#awRows .aistat"); ctl.calls.length=0;
  await p.click("#awRows .aireport");
  check("the report window opens, says the dictionary is changed only after the owner checks it, and starts with focus on its title",await waitFor(p,".aisheet .bkpanel")&&(await text(p,".aisheet .bkin")).includes("המילון לא משתנה מיד")&&await p.evaluate(()=>document.activeElement.id)==="aiRT");
  await p.click("#aiRSend");
  check("sending an empty note is refused in the window, and nothing is sent",(await text(p,"#aiRErr"))==="צריך לכתוב מה לא נכון."&&ctl.calls.length===0);
  await p.fill("#aiNote","התרגום הנכון הוא: לרעוד מפחד");
  check("a character counter follows the note",(await text(p,"#aiCnt"))==="25"||(await text(p,"#aiCnt"))===String("התרגום הנכון הוא: לרעוד מפחד".length));
  ctl.handler=()=>fail(409,"ALREADY_EXISTS","כבר שלחת בקשה על המילה הזו. היא תיבדק.");
  await p.click("#aiRSend");
  check("a refusal from the server is shown inside the window, which stays open with the note kept and the button usable again",await waitFor(p,"#aiRErr:not([hidden])")&&(await text(p,"#aiRErr"))==="כבר שלחת בקשה על המילה הזו. היא תיבדק."&&(await p.inputValue("#aiNote")).length>0&&await p.evaluate(()=>!document.getElementById("aiRSend").disabled));
  ctl.handler=()=>({json:{result:{ok:true}}}); ctl.calls.length=0;
  await p.click("#aiRSend");
  check("a successful send closes the window and says thanks",await gone(p,".aisheet")&&await p.evaluate(()=>[...document.querySelectorAll(".toast")].some((x)=>x.textContent==="תודה! הבקשה נשלחה")));
  const c=ctl.calls[0];
  check("the request names the word and carries the note and the sign-in proof",!!c&&c.auth==="Bearer tok-mom@example.com"&&JSON.stringify(c.body)==='{"data":{"job":"report","word":"quiver","note":"התרגום הנכון הוא: לרעוד מפחד"}}',JSON.stringify(c));
  await p.click("#awRows .aireport"); await p.keyboard.press("Escape");
  check("Escape closes the window without sending anything more",await gone(p,".aisheet")&&ctl.calls.length===1);
  await p.click("#awRows .aireport"); await p.click("#aiRCancel");
  check("Cancel closes it too",await gone(p,".aisheet")&&ctl.calls.length===1);
  check("no page errors (report)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- I. the report window stays above the phone's keyboard ----
 {
  const {a,p}=await setup({keyboard:true});
  await press(p,"quiver"); await waitFor(p,"#awRows .aistat"); await p.click("#awRows .aireport"); await waitFor(p,".aisheet .bkpanel");
  await p.evaluate(()=>window.__kb(300));
  const g=await p.evaluate(()=>{ const s=document.querySelector(".aisheet"), q=s.querySelector(".bkpanel").getBoundingClientRect(), x=document.getElementById("aiRSend").getBoundingClientRect(); return {bottom:getComputedStyle(s).bottom,panelTop:Math.round(q.top),panelBottom:Math.round(q.bottom),sendBottom:Math.round(x.bottom),inner:window.innerHeight,kb:s.classList.contains("kb")}; });
  check("with a 300px keyboard the report window ends right above it and its send button stays visible",g.bottom==="300px"&&g.panelTop>=0&&g.panelBottom<=g.inner-300+1&&g.sendBottom<=g.inner-300+1&&g.kb===true,JSON.stringify(g));
  await p.keyboard.press("Escape"); await p.evaluate(()=>window.__kb(100));
  check("after the window is closed, keyboard changes are ignored (no errors)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- J. the filled row is an ordinary row: it saves like one, and no AI state leaks into saved words or backups ----
 {
  const {a,p}=await setup();
  await press(p,"quiver"); await waitFor(p,"#awRows .aistat"); await p.click("#awSave");
  const s=await p.evaluate(()=>{ const w=allWords.find((x)=>x.w==="quiver"); return {w:w&&{he:w.he,m:w.m,n:w.exs.length,custom:w.custom},backup:JSON.stringify(buildBackup().data.wqCustom||""),rows:window.wqAddRows.rows().length}; });
  check("pressing Save adds the word to the game with the filled translation, explanation and 3 sentences",!!s.w&&s.w.he==="לרעוד"&&s.w.n===3&&s.w.custom===1&&s.w.m.length>0&&s.rows===0,JSON.stringify(s));
  check("the saved word and the backup hold no AI state (no 'ai', 'state', 'msg' or sign-in data)",!/"ai"|"state"|"msg"|tok-|mom@/.test(s.backup),s.backup.slice(0,160));
  check("no page errors (saving)",a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- K. other things keep working while the answer is on its way ----
 {
  const {a,p,ctl}=await setup({rows:2});
  await p.fill(sel(0,"en"),"quiver"); await p.fill(sel(1,"en"),"bark");
  let release; ctl.gate=new Promise((r)=>{ release=r; });
  await p.click(btnSel(0)); await p.waitForFunction(()=>document.querySelector("#awRows .aibtn").disabled,null,{timeout:6000});
  await p.click(sel(1,"he")); await p.keyboard.type("abc");
  release(); ctl.gate=null; await waitFor(p,"#awRows .aistat");
  const f=await p.evaluate(()=>({i:document.activeElement.dataset&&document.activeElement.dataset.i,f:document.activeElement.dataset&&document.activeElement.dataset.f,v:document.activeElement.value}));
  check("typing in another row while the answer is on its way is kept, and the cursor is still there when the answer arrives",(await vals(p,1)).he==="abc"&&f.i==="1"&&f.f==="he"&&f.v==="abc"&&(await vals(p,0)).he==="לרעוד",JSON.stringify(f));
  check("no page errors (another row)",a.errors.length===0,a.errors.join("|")); await a.close();
 }
 {
  const {a,p,ctl}=await setup();
  await p.fill(sel(0,"en"),"quiver"); let release; ctl.gate=new Promise((r)=>{ release=r; });
  await p.click(btnSel(0)); await p.waitForFunction(()=>document.querySelector("#awRows .aibtn").disabled,null,{timeout:6000});
  await p.click('#awRows button[data-del="0"]'); release(); ctl.gate=null; await p.waitForTimeout(400);
  check("deleting the row while the answer is on its way is harmless: no row comes back, no errors",await p.evaluate(()=>window.wqAddRows.rows().length)===0&&await p.evaluate(()=>document.querySelectorAll("#awRows .wr").length)===0&&a.errors.length===0,a.errors.join("|")); await a.close();
 }

 // ---- L. the files ----
 {
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"), js=fs.readFileSync(path.join(root,"fillin.js"),"utf8"), aw=fs.readFileSync(path.join(root,"addwords.js"),"utf8");
  const order=[...html.matchAll(/<script src="([^"?]+)/g)].map((m)=>m[1]);
  check("index.html loads fillin.js after common.js and before addwords.js (addwords.js draws the rows with it)",order.indexOf("fillin.js")>order.indexOf("common.js")&&order.indexOf("fillin.js")<order.indexOf("addwords.js"),order.join());
  const vs=new Set([...html.matchAll(/(?:src|href)="[^"]+\?v=(\d+)"/g)].map((m)=>m[1]));
  check("every file of index.html carries the same ?v= number",vs.size===1,[...vs].join());
  check("fillin.js talks to exactly one address: the Tel Aviv server",(js.match(/https?:\/\/[^"'`\s)]+/g)||[]).join()===SERVER);
  check("fillin.js holds no key, token or password",!/AIza|sk-ant|ya29\.|-----BEGIN|apiKey/.test(js));
  check("addwords.js has just the three hooks (the shared row list, the row HTML, the wiring)",/window\.wqAddRows=/.test(aw)&&/window\.wqFill\?window\.wqFill\.rowHtml\(i,r\)/.test(aw)&&/window\.wqFill\.wire\(\$\("awRows"\)\)/.test(aw));
  const {referencedFiles}=require("../scripts/stage-site");
  check("the staging script publishes fillin.js",referencedFiles(root).includes("fillin.js"));
 }
 done();
})();
