"use strict";
// Settings: the button next to the profile button, the full-screen sheet with three sections (sound and pronunciation, backup, back to default),
// the Words tab without them, 40 px header icon buttons, and the shared top bar gameBar(game, extras).
const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const fs=require("fs");

const near=(a,b,t=0.5)=>typeof a==="number"&&Math.abs(a-b)<=t;
const box=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,shown:r.width>0&&r.height>0&&cs.visibility!=="hidden"&&cs.display!=="none",bg:cs.backgroundColor,bc:cs.borderTopColor,bw:cs.borderTopWidth,rad:cs.borderTopLeftRadius}; },sel);
// a step that must not stop the whole file when something is missing: the failure is printed as a FAIL line
async function safe(name,fn){ try{ await fn(); }catch(e){ check(name,false,"stopped with: "+String(e&&e.message||e).split("\n")[0]); } }
const SPEECH=`
 window.__spoken=[];
 window.SpeechSynthesisUtterance=function(t){ this.text=t; };
 try{
  speechSynthesis.cancel=()=>{};
  speechSynthesis.speak=u=>{ window.__spoken.push({t:u.text,r:u.rate,v:u.voice&&u.voice.voiceURI||""}); };
  speechSynthesis.getVoices=()=>[{name:"Ava (Enhanced)",voiceURI:"ava-e",lang:"en-US"},{name:"Daniel",voiceURI:"daniel",lang:"en-GB"}];
 }catch(e){}`;
const SECTIONS=["קול והגייה","גיבוי והעברה למכשיר אחר","חזרה לברירת מחדל"];
const openSettings=async p=>{ await p.click("#stgBtn"); await p.waitForSelector(".bksheet.stgsheet > .bkpanel"); };

(async()=>{
 // ================= A. the button, without Firebase =================
 {
  const a=await openApp(); const p=a.page; p.setDefaultTimeout(4000);
  await safe("A",async()=>{
   const s=await box(p,"#stgBtn"), m=await box(p,"#mute"), logo=await box(p,"header img.wordmark"), ac=await p.evaluate(()=>{ const b=document.getElementById("acct"); return b?{hidden:b.hidden}:null; });
   check("A1. the settings button #stgBtn exists and is visible even on an address that is not Firebase's",!!s&&s.shown,JSON.stringify(s));
   check("A2. ... while the profile button #acct stays hidden there",!!ac&&ac.hidden===true,JSON.stringify(ac));
   const lbl=await p.evaluate(()=>{ const b=document.getElementById("stgBtn"); return b?{label:b.getAttribute("aria-label"),type:b.tagName,svg:!!b.querySelector("svg.ic"),text:b.textContent.trim(),cls:b.className,title:b.getAttribute("title")}:null; });
   check("A3. it is a button with aria-label הגדרות, an svg icon and no visible text",!!lbl&&lbl.type==="BUTTON"&&lbl.label==="הגדרות"&&lbl.svg&&lbl.text==="",JSON.stringify(lbl));
   check("A4. the settings icon exists in icons.js (wqIcon('settings') draws something, and the name is listed)",await p.evaluate(()=>wqIcon("settings").includes("<svg")&&wqIconNames.includes("settings")));
   check("A5. the settings button is exactly 40 x 40 px, like the sound button and the header logo is 40 high",!!s&&!!m&&!!logo&&near(s.h,40,0.1)&&near(s.w,40,0.1)&&near(m.h,40,0.1)&&near(m.w,40,0.1)&&near(logo.h,40,0.1),JSON.stringify({s,m,logo}));
   check("A6. the buttons and the logo share one center line (the buttons are as high as the game name)",!!s&&!!m&&!!logo&&near((s.t+s.b)/2,(logo.t+logo.b)/2)&&near((m.t+m.b)/2,(logo.t+logo.b)/2)&&near(s.t,logo.t)&&near(m.t,logo.t),JSON.stringify({s,m,logo}));
   check("A7. the settings button looks like the sound button (white, same border, same radius)",!!s&&!!m&&s.bg===m.bg&&s.bc===m.bc&&s.bw===m.bw&&s.rad===m.rad,JSON.stringify({s,m}));
   check("A8. the sound button is on the right of the settings button, both left of the logo",!!s&&!!m&&!!logo&&m.l>=s.r&&s.r<=logo.l&&m.r<=logo.l+0.5,JSON.stringify({s,m,logo}));
   check("A9. the tab bar is unchanged: still 6 tabs, no settings tab",await p.evaluate(()=>[...document.querySelectorAll("#tabs button")].map(b=>b.dataset.tab).join())==="crossword,wordsearch,hangman,quiz,cards,addwords");
  });
  check("A10. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= B. the button, with Firebase (profile button visible) =================
 {
  const a=await openApp({script:fake()}); const p=a.page; p.setDefaultTimeout(4000);
  await safe("B",async()=>{
   await p.evaluate(()=>window.wqAccount.ready());
   const s=await box(p,"#stgBtn"), ac=await box(p,"#acct"), m=await box(p,"#mute"), logo=await box(p,"header img.wordmark");
   check("B1. on a Firebase address the profile button and the settings button are both visible",!!s&&s.shown&&!!ac&&ac.shown,JSON.stringify({s,ac}));
   const adj=await p.evaluate(()=>{ const x=document.getElementById("acct"), y=document.getElementById("stgBtn"); return !!x&&!!y&&(x.nextElementSibling===y||y.nextElementSibling===x)&&x.parentElement===y.parentElement; });
   check("B2. #acct and #stgBtn are neighbours in the same row",adj);
   check("B3. there is an 8 px gap between them",!!s&&!!ac&&(near(Math.abs(ac.l-s.r),8,0.6)||near(Math.abs(s.l-ac.r),8,0.6)),JSON.stringify({s,ac}));
   check("B4. both are exactly 40 x 40 px, like the sound button",!!s&&!!ac&&!!m&&[s,ac,m].every(x=>near(x.w,40,0.1)&&near(x.h,40,0.1)),JSON.stringify({s,ac,m}));
   check("B5. the three buttons sit on the same line as the logo (same top, 40 px)",!!s&&!!ac&&!!m&&!!logo&&[s,ac,m].every(x=>near(x.t,logo.t)&&near(x.b,logo.b)),JSON.stringify({s,ac,m,logo}));
   check("B6. the row of buttons ends at the left page edge (16 px padding) and stays left of the logo",!!s&&!!ac&&!!m&&!!logo&&near(Math.min(s.l,ac.l,m.l),16,1)&&Math.max(s.r,ac.r,m.r)<=logo.l+0.5,JSON.stringify({s,ac,m,logo}));
   check("B7. the profile button looks the same as the settings button",!!s&&!!ac&&s.bg===ac.bg&&s.bw===ac.bw&&s.rad===ac.rad);
   await p.click("#acct");
   check("B8. the profile button still opens the sign-in window",await p.waitForSelector(".acctsheet",{timeout:3000}).then(()=>true,()=>false));
   await p.keyboard.press("Escape");
   await p.click("#stgBtn");
   check("B9. the settings button still works while the profile button is shown",await p.waitForSelector(".stgsheet",{timeout:3000}).then(()=>true,()=>false));
  });
  check("B10. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= C. the settings sheet =================
 {
  const a=await openApp({script:SPEECH}); const p=a.page; p.setDefaultTimeout(4000);
  await safe("C",async()=>{
   check("C0. before the button is pressed there is no settings sheet",(await p.$(".stgsheet"))===null);
   await openSettings(p);
   const d=await p.evaluate(()=>{
    const sh=document.querySelector(".bksheet.stgsheet"), pn=sh.querySelector(":scope > .bkpanel"), r=pn.getBoundingClientRect(), sr=sh.getBoundingClientRect();
    const heads=[...pn.querySelectorAll("h4")].map(h=>h.textContent.trim());
    const t=pn.querySelector("h3");
    return {role:pn.getAttribute("role"),modal:pn.getAttribute("aria-modal"),title:t?t.textContent.trim():null,heads,
     closeBtn:[...pn.querySelectorAll("button")].filter(b=>/סגירה/.test(b.getAttribute("aria-label")||"")).map(b=>({id:b.id,text:b.textContent.trim()})),
     sheet:{w:sr.width,h:sr.height},vw:innerWidth,vh:innerHeight,panelH:r.height,sheetPos:getComputedStyle(sh).position,
     labelled:pn.getAttribute("aria-labelledby")||pn.getAttribute("aria-label")||""};
   });
   check("C1. the sheet is a dialog titled הגדרות",d.role==="dialog"&&d.modal==="true"&&d.title==="הגדרות"&&!!d.labelled,JSON.stringify(d));
   check("C2. it has the three section headings, in this order: קול והגייה / גיבוי והעברה למכשיר אחר / חזרה לברירת מחדל",JSON.stringify(d.heads)===JSON.stringify(SECTIONS),JSON.stringify(d.heads));
   check("C3. it is a full-screen sheet (fixed, as big as the window)",d.sheetPos==="fixed"&&near(d.sheet.w,d.vw,1)&&near(d.sheet.h,d.vh,1)&&near(d.panelH,d.vh,2),JSON.stringify(d));
   check("C4. it has one close button with an aria-label (and no visible word)",d.closeBtn.length===1,JSON.stringify(d.closeBtn));
   // the three sections hold the old boxes, every id kept
   const ids=await p.evaluate(()=>{ const q=s=>document.querySelectorAll(".stgsheet "+s).length; return {vSel:q("#vSel"),vNow:q("#vNow"),vRate:q("#vRate"),rates:q("[data-rate]"),vTry:q("#vTry"),vtip:q(".vbox .tip"),bk:["#bkSave","#bkCopy","#bkFile","#bkPasteBtn","#bkPaste","#bkText","#bkGo"].map(q),bkbox:q(".bkbox"),reset:q(".resetbox"),def:q("#awDefault"),all:document.querySelectorAll("#vSel,#awDefault,#bkSave,#vTry").length}; });
   check("C5. voice section: voice select, current voice, 3 speed buttons, try button and the tip text are inside the sheet",ids.vSel===1&&ids.vNow===1&&ids.vRate===1&&ids.rates===3&&ids.vTry===1&&ids.vtip>=1,JSON.stringify(ids));
   check("C6. backup section: the whole backup box (save, copy, file, paste, go) is inside the sheet",ids.bkbox===1&&ids.bk.every(n=>n===1),JSON.stringify(ids));
   check("C7. reset section: the reset box with #awDefault is inside the sheet",ids.reset===1&&ids.def===1,JSON.stringify(ids));
   check("C8. every id exists exactly once on the page (4 key ids counted: 4)",ids.all===4,JSON.stringify(ids));
   const order=await p.evaluate(()=>{ const f=(a,b)=>!!(document.querySelector(a).compareDocumentPosition(document.querySelector(b))&Node.DOCUMENT_POSITION_FOLLOWING); return f("#vSel",".bkbox")&&f(".bkbox",".resetbox"); });
   check("C9. the order is: voice, backup, reset",order);
   check("C10. the voice section has a tip text (the iPhone voices hint)",(await p.textContent(".stgsheet .vbox .tip")).trim().length>10);
   check("C11. the paste field is hidden until asked",(await p.isVisible("#bkText"))===false);
   const focus=await p.evaluate(()=>document.activeElement&&document.activeElement.closest(".stgsheet")!==null);
   check("C12. focus moves into the sheet when it opens",focus);

   // close button
   await p.click(".stgsheet button[aria-label*='סגירה']");
   check("C13. the close button closes the sheet",(await p.$(".stgsheet"))===null);
   check("C14. focus goes back to the settings button",await p.evaluate(()=>document.activeElement&&document.activeElement.id)==="stgBtn");
   // Escape
   await openSettings(p); await p.keyboard.press("Escape");
   check("C15. Escape closes the sheet",(await p.$(".stgsheet"))===null);
   // opened again and again: never two sheets, state is fresh
   await p.evaluate(()=>{ const b=document.getElementById("stgBtn"); b.click(); b.click(); });
   check("C16. pressing the button twice never gives two sheets",await p.evaluate(()=>document.querySelectorAll(".stgsheet").length)===1);
   await p.keyboard.press("Escape");
   // not a tab
   await p.click("[data-tab=quiz]");
   const before=await p.evaluate(()=>({tab:currentTab,stored:localStorage.getItem("wqTab"),active:document.querySelector("#tabs button.active").dataset.tab}));
   await openSettings(p);
   const during=await p.evaluate(()=>({tab:currentTab,stored:localStorage.getItem("wqTab"),active:document.querySelector("#tabs button.active").dataset.tab,view:document.getElementById("view").textContent.length>0}));
   check("C17. Settings is not a tab: the current game stays the same while it is open",before.tab==="quiz"&&during.tab==="quiz"&&during.stored==="quiz"&&during.active==="quiz"&&during.view,JSON.stringify({before,during}));
   await p.keyboard.press("Escape");
   check("C18. after closing, the quiz is still there",await p.evaluate(()=>currentTab==="quiz"&&!!document.getElementById("qgame")));
  });
  check("C19. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= D. the Words tab has none of it =================
 {
  const a=await openApp({script:SPEECH}); const p=a.page; p.setDefaultTimeout(4000);
  await safe("D",async()=>{
   await p.click("[data-tab=addwords]");
   const gone=await p.evaluate(()=>{ const v=document.getElementById("view"); const sels=[".vbox",".bkbox",".resetbox","#awDefault","#vSel","#vNow","#vRate","#vTry","[data-rate]","#bkSave","#bkCopy","#bkFile","#bkPasteBtn","#bkText","#bkGo"]; return {inView:sels.filter(s=>v.querySelector(s)),inPage:sels.filter(s=>document.querySelector(s)),text:["קול והגייה","גיבוי והעברה","חזרה לברירת מחדל"].filter(t=>v.textContent.includes(t))}; });
   check("D1. the Words tab has no voice box, backup box, reset box or any of their ids",gone.inView.length===0&&gone.inPage.length===0,JSON.stringify(gone));
   check("D2. the Words tab does not even mention the three section names",gone.text.length===0,JSON.stringify(gone));
   const keep=await p.evaluate(()=>({adder:document.querySelectorAll("#view details.adder").length,add:!!document.getElementById("awRow"),list:!!document.getElementById("awList"),file:!!document.getElementById("awFile")}));
   check("D3. the add-words box and the list are still there",keep.adder===1&&keep.add&&keep.list&&keep.file,JSON.stringify(keep));
   // Settings opened from the Words tab: the boxes exist only inside the sheet
   await openSettings(p);
   const inSheet=await p.evaluate(()=>({sheet:document.querySelectorAll(".stgsheet #vSel,.stgsheet #awDefault,.stgsheet #bkSave").length,view:document.getElementById("view").querySelectorAll("#vSel,#awDefault,#bkSave,.vbox,.bkbox,.resetbox").length}));
   check("D4. opened from the Words tab, the boxes are in the sheet only, not twice",inSheet.sheet===3&&inSheet.view===0,JSON.stringify(inSheet));
   await p.keyboard.press("Escape");
   check("D5. after closing, the boxes are gone from the page again",await p.evaluate(()=>document.querySelectorAll("#vSel,#awDefault,#bkSave,.vbox,.bkbox,.resetbox").length)===0);
   // the Words tab can be redrawn (a tab switch) with no leftover handler errors
   await p.click("[data-tab=quiz]"); await p.click("[data-tab=addwords]");
   check("D6. switching tabs back to Words still shows no boxes",await p.evaluate(()=>document.querySelectorAll("#vSel,#awDefault,#bkSave,.vbox,.bkbox,.resetbox").length)===0);
  });
  check("D7. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= E. sound and pronunciation work from inside Settings =================
 {
  const a=await openApp({script:SPEECH}); const p=a.page; p.setDefaultTimeout(4000);
  await safe("E",async()=>{
   await openSettings(p);
   const opts=await p.$$eval("#vSel option",o=>o.map(x=>({v:x.value,t:x.textContent.trim()})));
   check("E1. the voice select lists the automatic choice first, then the voices",opts.length===3&&opts[0].v===""&&opts[0].t.includes("אוטומטי")&&opts[1].v==="ava-e",JSON.stringify(opts));
   check("E2. the current voice line names the chosen voice",(await p.textContent("#vNow")).includes("Ava"),await p.textContent("#vNow"));
   await p.click("[data-rate='1']");
   const r=await p.evaluate(()=>({rate:localStorage.getItem("wqRate"),on:[...document.querySelectorAll("[data-rate]")].filter(b=>b.classList.contains("on")).map(b=>b.dataset.rate),spoken:window.__spoken.slice()}));
   check("E3. a speed button saves the speed, marks itself and speaks a test sentence at that speed",r.rate==="1"&&r.on.join()==="1"&&r.spoken.length===1&&/daisy/.test(r.spoken[0].t)&&r.spoken[0].r===1,JSON.stringify(r));
   await p.selectOption("#vSel","daniel");
   const v=await p.evaluate(()=>({saved:localStorage.getItem("wqVoice"),now:document.getElementById("vNow").textContent,last:window.__spoken[window.__spoken.length-1]}));
   check("E4. choosing a voice saves it, shows it and speaks with it",v.saved==="daniel"&&v.now.includes("Daniel")&&v.last.v==="daniel",JSON.stringify(v));
   const n=await p.evaluate(()=>window.__spoken.length);
   await p.click("#vTry");
   check("E5. 'try the voice' speaks the test sentence",await p.evaluate(n=>window.__spoken.length===n+1&&/daisy/.test(window.__spoken[n].t),n));
   // it is remembered when the sheet is opened again
   await p.keyboard.press("Escape"); await openSettings(p);
   const again=await p.evaluate(()=>({sel:document.getElementById("vSel").value,on:[...document.querySelectorAll("[data-rate].on")].map(b=>b.dataset.rate).join(),now:document.getElementById("vNow").textContent}));
   check("E6. when opened again, the saved voice and speed are shown",again.sel==="daniel"&&again.on==="1"&&again.now.includes("Daniel"),JSON.stringify(again));
  });
  check("E7. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= F. backup works from inside Settings =================
 {
  const custom={w:"zzcustom",he:"בדיקה",m:"הסבר",ex:"A zzcustom test.",exs:["A zzcustom test."],custom:1};
  const src=await openApp({storage:{wqCustom:[custom],wqVoice:"x"}}); const p=src.page; p.setDefaultTimeout(4000);
  let text="";
  await safe("F1",async()=>{
   await openSettings(p);
   await p.evaluate(()=>{ navigator.canShare=undefined; });
   const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#bkSave")]);
   text=fs.readFileSync(await dl.path(),"utf8"); const o=JSON.parse(text);
   check("F1. 'save a backup' in Settings downloads a file with the added word",/^word-quest-backup-/.test(dl.suggestedFilename())&&o.app==="word-quest"&&JSON.parse(o.data.wqCustom)[0].w==="zzcustom");
   await p.evaluate(()=>{ window.__clip=""; Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{ window.__clip=t; }},configurable:true}); });
   await p.click("#bkCopy"); await p.waitForFunction(()=>window.__clip);
   check("F2. 'copy as text' in Settings copies the backup and says so (the message is above the sheet)",JSON.parse(await p.evaluate(()=>window.__clip)).app==="word-quest"&&(await p.textContent(".toast")).includes("הועתק")&&await p.evaluate(()=>{ const t=document.querySelector(".toast"), s=document.querySelector(".stgsheet"); return !!t&&!!s&&+getComputedStyle(t).zIndex>=+getComputedStyle(s).zIndex; }));
  });
  check("F3. no page errors on the source device",src.errors.length===0,src.errors.join("|"));
  await src.close();

  const old={pack:"raw",storage:{wqPack:"starter",wqMuted:"0",wqVoice:"old",wqCustom:[{w:"zzold",he:"ישן",m:"",ex:"A zzold word.",exs:["A zzold word."],custom:1}]}};
  const dst=await openApp(old); const q=dst.page; q.setDefaultTimeout(4000);
  await safe("F4",async()=>{
   await q.evaluate(()=>{ window.__marker=1; });
   await openSettings(q);
   await q.click("#bkPasteBtn");
   check("F4. the paste field opens inside Settings",await q.isVisible("#bkText"));
   await q.fill("#bkText",text); await q.click("#bkGo");
   await q.waitForSelector(".bksheet:not(.stgsheet)");
   const both=await q.evaluate(()=>({ask:document.querySelectorAll(".bksheet:not(.stgsheet)").length,stg:document.querySelectorAll(".stgsheet").length,txt:document.querySelector(".bksheet:not(.stgsheet)").textContent}));
   check("F5. the restore question opens ABOVE Settings (Settings is not thrown away)",both.ask===1&&both.stg===1&&both.txt.includes("לשחזר את הגיבוי")&&both.txt.includes("החלפת הכול"),JSON.stringify({ask:both.ask,stg:both.stg}));
   const above=await q.evaluate(()=>{ const a=document.querySelector(".bksheet:not(.stgsheet)"), s=document.querySelector(".stgsheet"); return !!(s.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING); });
   check("F6. ... and it is later in the page, so it is drawn on top",above);
   await q.keyboard.press("Escape");
   check("F7. Escape closes the question only: Settings stays open and nothing changed",(await q.$(".bksheet:not(.stgsheet)"))===null&&(await q.$(".stgsheet"))!==null&&await q.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"));
   await q.click("#bkGo"); await q.waitForSelector(".bksheet:not(.stgsheet)"); await q.click("#bkNo");
   check("F8. 'cancel' also closes the question only",(await q.$(".bksheet:not(.stgsheet)"))===null&&(await q.$(".stgsheet"))!==null);
   await q.click("#bkGo"); await q.waitForSelector(".bksheet:not(.stgsheet)");
   await Promise.all([q.waitForEvent("load"),q.click("#bkRep")]);
   const st=await q.evaluate(()=>({tab:document.querySelector("#tabs button.active").dataset.tab,list:!!document.getElementById("awList"),custom:allWords.some(w=>w.w==="zzcustom"),old:allWords.some(w=>w.w==="zzold"),sheets:document.querySelectorAll(".bksheet").length,boxes:document.querySelectorAll(".vbox,.bkbox,.resetbox").length,once:sessionStorage.getItem("wqStartOnce")}));
   check("F9. after 'replace everything' the app reloads, opens the Words tab (once), has the backup's data and no sheet or box open",st.tab==="addwords"&&st.list&&st.custom&&!st.old&&st.sheets===0&&st.boxes===0&&st.once===null,JSON.stringify(st));
   await q.reload();
   check("F10. one more reload goes back to the flashcards (the Words tab was a one-time start)",await q.evaluate(()=>document.querySelector("#tabs button.active").dataset.tab)==="cards");
  });
  check("F11. no page errors on the restored device",dst.errors.length===0,dst.errors.join("|"));
  await dst.close();
 }

 // ================= G. back to default works from inside Settings =================
 {
  const custom={w:"zzcustom",he:"בדיקה",m:"",ex:"A zzcustom test.",exs:["A zzcustom test."],custom:1};
  const a=await openApp({storage:{wqCustom:[custom],wqVoice:"x",wqMuted:"1"}}); const p=a.page; p.setDefaultTimeout(4000);
  await safe("G",async()=>{
   await openSettings(p);
   check("G1. the reset button is in Settings",await p.isVisible("#awDefault"));
   await p.evaluate(()=>{ window.__marker=1; });
   let msg=""; p.once("dialog",d=>{ msg=d.message(); d.dismiss(); });
   await p.click("#awDefault");
   check("G2. the question explains what is erased and that it cannot be undone",msg.includes("לחזור לברירת המחדל")&&msg.includes("אי אפשר לבטל")&&msg.includes("10 מילות ברירת המחדל"),msg);
   check("G3. cancel changes nothing, does not reload and keeps Settings open",await p.evaluate(()=>window.__marker===1&&(localStorage.getItem("wqCustom")||"").includes("zzcustom"))&&(await p.$(".stgsheet"))!==null);
   p.once("dialog",d=>d.accept());
   await Promise.all([p.waitForEvent("load"),p.click("#awDefault")]);
   const r=await p.evaluate(()=>({n:words.length,pack:localStorage.getItem("wqPack"),custom:(localStorage.getItem("wqCustom")||""),muted:muted,sheet:document.querySelectorAll(".stgsheet").length}));
   check("G4. accepting erases everything and shows the 10 starter words (the page is fresh, no sheet open)",r.n===10&&r.pack==="starter"&&r.custom===""&&r.muted===false&&r.sheet===0,JSON.stringify(r));
  });
  check("G5. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ================= H. the shared top bar =================
 {
  const a=await openApp(); const p=a.page; p.setDefaultTimeout(4000);
  const rows=(sel)=>p.evaluate(s=>[...document.querySelectorAll(s+" .gbar > *")].map(e=>{ const r=e.getBoundingClientRect(); return {tag:e.tagName,cls:e.className,id:e.id,l:r.left,t:r.top,w:r.width,h:r.height,label:e.getAttribute("aria-label"),title:e.getAttribute("title"),pressed:e.getAttribute("aria-pressed"),text:e.textContent.trim(),svg:!!e.querySelector("svg.ic"),type:e.getAttribute("type"),bg:getComputedStyle(e).backgroundColor}; }),sel);
  const inject=(html)=>p.evaluate(h=>{ const o=document.getElementById("gbTest"); if(o) o.remove(); const d=document.createElement("div"); d.id="gbTest"; d.innerHTML=h; document.getElementById("view").prepend(d); },html);
  await safe("H",async()=>{
   await p.click("[data-tab=addwords]");   // the Words tab draws no game bar, so the test bar is the only one
   await inject(await p.evaluate(()=>gameBar("quiz",[{id:"gx1",icon:"hint",label:"רמז"},{id:"gx2",icon:"eye",label:"הצגת מילה",pressed:true},{id:"gx3",icon:"sound",label:"קול",pressed:false}])));
   const r=await rows("#gbTest");
   check("H1. with 3 extras the row is: list select, ? button, 3 icon buttons",r.length===5&&r[0].tag==="SELECT"&&r[1].cls.includes("helpbtn")&&r.slice(2).map(x=>x.id).join()==="gx1,gx2,gx3"&&r.slice(2).every(x=>x.cls.includes("gbtn")),JSON.stringify(r.map(x=>[x.tag,x.cls,x.id])));
   check("H2. every item of the row is exactly 44 px high (the height of the select)",r.length===5&&r.every(x=>near(x.h,44,0.05)),JSON.stringify(r.map(x=>x.h)));
   check("H3. ... and all are on ONE line (same top)",r.length===5&&r.every(x=>near(x.t,r[0].t,0.05)),JSON.stringify(r.map(x=>x.t)));
   check("H4. the ? button and the icon buttons are 44 x 44 squares",r.length===5&&r.slice(1).every(x=>near(x.w,44,0.05)&&near(x.h,44,0.05)),JSON.stringify(r.map(x=>x.w)));
   check("H5. the icon buttons are real buttons with an aria-label and a title, an svg icon and NO visible text",r.length===5&&r.slice(2).every(x=>x.tag==="BUTTON"&&x.type==="button"&&!!x.label&&x.title===x.label&&x.svg&&x.text===""),JSON.stringify(r.slice(2)));
   check("H6. the labels are the ones given",r.length===5&&r[2].label==="רמז"&&r[3].label==="הצגת מילה"&&r[4].label==="קול",JSON.stringify(r.map(x=>x.label)));
   check("H7. aria-pressed is there only when 'pressed' is given (true / false / absent)",r.length===5&&r[2].pressed===null&&r[3].pressed==="true"&&r[4].pressed==="false",JSON.stringify(r.map(x=>x.pressed)));
   const tok=await p.evaluate(()=>{ const c=n=>{ const e=document.createElement("i"); e.style.background="var("+n+")"; document.body.appendChild(e); const v=getComputedStyle(e).backgroundColor; e.remove(); return v; }; return {active:c("--stw-tab-active"),surface:c("--stw-surface")}; });
   check("H8. a pressed icon button has the filled blush background (--stw-tab-active), the others are white",r.length===5&&r[3].bg===tok.active&&r[2].bg===tok.surface&&r[4].bg===tok.surface,JSON.stringify({bgs:r.map(x=>x.bg),tok}));
   check("H9. the help button keeps data-help and the message slot #gMsg is still under the row",await p.evaluate(()=>document.querySelector("#gbTest .helpbtn").dataset.help==="quiz"&&!!document.querySelector("#gbTest #gMsg")&&document.querySelector("#gbTest .gbar").nextElementSibling.id==="gMsg"));
   check("H10. the select still has its id and label (the old callers need them)",await p.evaluate(()=>{ const s=document.querySelector("#gbTest #scopeSel"); return !!s&&s.classList.contains("scopesel")&&!!s.getAttribute("aria-label"); }));
   // no extras: like before, but equal heights
   await inject(await p.evaluate(()=>gameBar("quiz")));
   const r2=await rows("#gbTest");
   check("H11. without extras the row is just the select and the ? button (like before)",r2.length===2&&r2[0].tag==="SELECT"&&r2[1].cls.includes("helpbtn"),JSON.stringify(r2.map(x=>[x.tag,x.cls])));
   check("H12. ... and they are exactly the same height (44) and on one line",r2.length===2&&near(r2[0].h,r2[1].h,0.05)&&near(r2[0].h,44,0.05)&&near(r2[0].t,r2[1].t,0.05),JSON.stringify(r2.map(x=>[x.h,x.t])));
   check("H13. an empty extras list is the same as none",await p.evaluate(()=>gameBar("cards",[])===gameBar("cards")&&gameBar("cards",undefined)===gameBar("cards")));
   // the label text is escaped
   check("H14. a label with quotes cannot break the markup",await p.evaluate(()=>{ const d=document.createElement("div"); d.innerHTML=gameBar("quiz",[{id:"gq",icon:"hint",label:'a "b" <i>'}]); const b=d.querySelector("#gq"); return !!b&&b.getAttribute("aria-label")==='a "b" <i>'&&!d.querySelector(".gbar i"); }));
   // the real games
   for(const g of ["quiz","crossword","wordsearch","hangman","cards"]){
    await p.click(`[data-tab=${g}]`);
    await p.evaluate(()=>{ const o=document.getElementById("gbTest"); if(o) o.remove(); });
    const x=await rows("body");   // the quiz keeps its bar under the card for now, so the whole page is searched
    check(`H15. ${g}: the real bar has the select and ? at exactly the same height (44) on one line`,x.length>=2&&x[0].tag==="SELECT"&&x[1].cls.includes("helpbtn")&&near(x[0].h,x[1].h,0.05)&&near(x[0].h,44,0.05)&&near(x[0].t,x[1].t,0.05),JSON.stringify(x.map(y=>[y.tag,y.h,y.t])));
   }
  });
  check("H16. no page errors",a.errors.length===0,a.errors.join("|"));
  await a.close();

  // the shared-choice box (one choice for all games) is as high as the rest of the row, with and without extras
  const sh=await openApp({storage:{wqScopeShared:"1",wqScopeSharedValue:"weak"}}); const q=sh.page; q.setDefaultTimeout(4000);
  await safe("H17",async()=>{
   await q.click("[data-tab=addwords]");
   const row=async html=>{ await q.evaluate(h=>{ const o=document.getElementById("gbTest"); if(o) o.remove(); const d=document.createElement("div"); d.id="gbTest"; d.innerHTML=h; document.getElementById("view").prepend(d); },html); return q.evaluate(()=>[...document.querySelectorAll("#gbTest .gbar > *")].map(e=>{ const r=e.getBoundingClientRect(); return {cls:e.className,h:r.height,t:r.top,w:r.width,clipped:e.scrollHeight>e.clientHeight+1}; })); };
   const r1=await row(await q.evaluate(()=>gameBar("quiz")));
   check("H17. shared choice, no extras: the lock box and the ? button are both 44 px high on one line",r1.length===2&&r1[0].cls.includes("scopelock")&&near(r1[0].h,44,0.05)&&near(r1[1].h,44,0.05)&&near(r1[0].t,r1[1].t,0.05),JSON.stringify(r1));
   const r2=await row(await q.evaluate(()=>gameBar("quiz",[{id:"gx1",icon:"hint",label:"רמז"},{id:"gx2",icon:"eye",label:"עין"}])));
   check("H18. shared choice with 2 extras: lock box, ?, 2 icon buttons, all 44 px high on one line, the text of the box is not cut off",r2.length===4&&r2.every(x=>near(x.h,44,0.05)&&near(x.t,r2[0].t,0.05))&&!r2[0].clipped,JSON.stringify(r2));
  });
  check("H19. no page errors (shared choice)",sh.errors.length===0,sh.errors.join("|"));
  await sh.close();
 }
 done();
})();
