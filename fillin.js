"use strict";
// "Fill in a word": the sparkles button in each row of the "add new words" form.
// It asks the AI server (functions/, Tel Aviv) for the Hebrew translation, an explanation and 3 simple sentences, and puts them
// into the EMPTY fields of the row. Nothing is saved until the person presses Save. Only on the Firebase addresses (the server only
// accepts calls from there); everywhere else this file does nothing.
// Needs: icons.js (wqIcon), common.js ($, escHtml, toast), account.js (window.wqAccount), addwords.js (window.wqAddRows, which calls rowHtml and wire).
(function(){
 const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
 const T={
  button:"מילוי אוטומטי עם AI",   // the sparkles icon is added in rowHtml
  working:"התשובה בדרך… עוד רגע",   // ... and the hourglass icon
  reasonFill:"כדי למלא מילים עם AI צריך להתחבר. אחרי ההתחברות המילה תמולא אוטומטית.",
  reasonReport:"כדי לשלוח בקשה צריך להתחבר.",
  needSignIn:"כדי למלא עם AI צריך להתחבר. אפשר ללחוץ שוב אחרי ההתחברות.",
  expired:"ההתחברות פגה. צריך להתחבר שוב.",
  offline:"אין חיבור לאינטרנט. אפשר להמשיך להקליד ידנית ולנסות שוב אחר כך.",
  byHand:"בינתיים אפשר למלא ידנית.",
  generic:"משהו השתבש. אפשר לנסות שוב.",
  fromDict:"✓ מולא מהמילון (חינם)",
  report:"יש טעות?",   // with the flag icon
  other:"משמעות נוספת:",
  dymNote:"עוד לא מולא כלום, כדי שלא יהיה כאן תרגום של מילה אחרת.",
  yes:"כן, לתקן ולמלא",
  no:"לא, להשאיר כמו שכתבתי",
  kept:"המילה נשארה כמו שכתבת. אפשר למלא ידנית.",
  rTitle:"יש טעות בתשובה?",
  rText:"המילון לא משתנה מיד. הבקשה נשלחת, ומי שמנהל את המשחק בודק אותה ומתקן אם צריך.",
  rLabel:"מה לא נכון? אפשר לכתוב מה התרגום הנכון",
  needNote:"צריך לכתוב מה לא נכון.",
  send:"שליחה", sending:"רגע…", cancel:"ביטול", close:"סגירה",
  thanks:"תודה! הבקשה נשלחה",
 };
 const fromAi=(u)=>u&&u.limit?`✓ מולא עם AI · נשארו ${Math.max(0,u.limit-u.used)} מתוך ${u.limit} מילים היום`:"✓ מולא עם AI";
 const dymQ=(s)=>`האם התכוונת ל־<bdi dir="ltr">${escHtml(s)}</bdi>?`;
 // the leading ✓ of a status line is a text mark: it gets its own (sage-deep) color, the words stay as they are
 const markText=(m)=>/^✓ /.test(m)?`<span class="mk" aria-hidden="true">✓</span> ${escHtml(m.slice(2))}`:escHtml(m);
 const on=()=>!!(window.wqAccount&&window.wqAccount.available());
 const rows=()=>(window.wqAddRows?window.wqAddRows.rows():[]);

 class AiError extends Error { constructor(msg,soft){ super(msg); this.userMessage=msg; this.soft=!!soft; } }

 // ---- asking the server: sign-in proof from account.js, plain fetch (the same protocol scripts/try-ai.js uses) ----
 async function ask(payload,reason){
  const acct=window.wqAccount;
  if(!acct||!acct.available()) throw new AiError(T.generic);
  let who;
  try{ who=await acct.requireSignIn(reason); }catch(e){ throw new AiError(T.offline); }
  if(!who) throw new AiError(T.needSignIn,true);   // the sign-in window was closed
  let token=null; try{ token=await acct.getIdToken(); }catch(e){}
  if(!token) throw new AiError(T.expired);
  let r;
  try{ r=await fetch(SERVER,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({data:payload})}); }
  catch(e){ throw new AiError(T.offline); }
  let j={}; try{ j=await r.json(); }catch(e){}
  if(!r.ok||j.error){
   const st=(j.error&&j.error.status)||"", m=j.error&&j.error.message;
   if(st==="UNAUTHENTICATED") throw new AiError(T.expired);
   if(st==="RESOURCE_EXHAUSTED") throw new AiError((m||T.generic)+" "+T.byHand);
   throw new AiError(m||T.generic);
  }
  return j.result;
 }

 // ---- redrawing the rows without losing the cursor (the model is in addwords.js; every keystroke is already saved there) ----
 function redraw(){
  const a=document.activeElement;
  const keep=a&&a.closest&&a.closest("#awRows")&&a.dataset&&a.dataset.i!=null?{i:a.dataset.i,f:a.dataset.f,s:a.dataset.s,st:a.selectionStart,en:a.selectionEnd}:null;
  window.wqAddRows.redraw();
  if(keep){
   const sel=keep.s!=null?`.sin[data-i="${keep.i}"][data-s="${keep.s}"]`:`[data-i="${keep.i}"][data-f="${keep.f}"]`;
   const el=document.querySelector("#awRows "+sel);
   if(el){ el.focus(); try{ el.setSelectionRange(keep.st,keep.en); }catch(e){} }
  }
 }

 // ---- what each row shows under its English / translation fields ----
 function rowHtml(i,r){
  if(!on()) return "";
  const a=r.ai||null, has=String(r.en||"").trim()!=="", busy=!!(a&&a.state==="working");
  let h=`<div class="aibox" data-aibox="${i}"><button type="button" class="aibtn" data-ai="${i}"${has?"":" hidden"}${busy?` disabled aria-busy="true"`:""}>${busy?wqIcon("hourglass",20)+T.working:wqIcon("sparkles",20)+T.button}</button>`;
  if(a&&a.state==="filled") h+=`<div class="acmsg ok aistat" role="status"><span>${markText(a.msg)}</span><button type="button" class="aireport" data-aireport="${i}">${wqIcon("flag",20)}${T.report}</button></div>`;
  if(a&&a.state==="dym") h+=`<div class="aidym" role="alert"><div class="aidq">${dymQ(a.suggestion)}</div><div class="aidn">${T.dymNote}</div><div class="aidb"><button type="button" class="aiyes" data-aiyes="${i}">${T.yes}</button><button type="button" class="aino" data-aino="${i}">${T.no}</button></div></div>`;
  if(a&&a.state==="error") h+=`<p class="acmsg err" role="alert">${escHtml(a.msg)}</p>`;
  if(a&&a.state==="info") h+=`<p class="acmsg info" role="status">${escHtml(a.msg)}</p>`;
  return h+`</div>`;
 }

 // ---- filling ----
 const empty=(v)=>!String(v||"").trim();
 function apply(r,res){   // only EMPTY fields are filled: what the person typed is never overwritten
  const a=res.answer;
  if(empty(r.he)) r.he=a.translation_he;
  if(empty(r.m)) r.m=a.explanation_he+(a.other_meaning_he?"\n"+T.other+" "+a.other_meaning_he:"");
  if(!(r.exs||[]).some((s)=>String(s).trim())) r.exs=a.sentences.slice();
  r.ai={state:"filled",word:res.word,msg:res.source==="dictionary"?T.fromDict:fromAi(res.usage)};
  redraw();
 }
 async function fill(i){
  const r=rows()[i]; if(!r) return;
  if(r.ai&&r.ai.state==="working") return;
  const word=String(r.en||"").trim(); if(!word) return;
  r.ai={state:"working"}; redraw();
  let res;
  try{ res=await ask({job:"word",word},T.reasonFill); }
  catch(e){
   if(rows().includes(r)){ r.ai={state:e.soft?"info":"error",msg:e.userMessage||T.generic}; redraw(); }
   return;
  }
  if(!rows().includes(r)) return;   // the row was deleted meanwhile
  const a=res.answer;
  if(a.misspelled&&a.did_you_mean){ r.ai={state:"dym",suggestion:a.did_you_mean,res}; redraw(); return; }
  apply(r,res);
 }
 function yes(i){ const r=rows()[i]; if(!r||!r.ai||r.ai.state!=="dym") return; const {suggestion,res}=r.ai; r.en=suggestion; apply(r,res); }
 function no(i){ const r=rows()[i]; if(!r||!r.ai||r.ai.state!=="dym") return; r.ai={state:"info",msg:T.kept}; redraw(); }

 // ---- "this answer is wrong": only sends a request; the owner decides in the Firebase console ----
 let sheet=null, stopWatch=null;
 function closeReport(){
  if(stopWatch){ stopWatch(); stopWatch=null; }
  if(sheet){ sheet.remove(); sheet=null; }
 }
 function openReport(i){
  const r=rows()[i]; if(!r||!r.ai||r.ai.state!=="filled") return;
  const word=r.ai.word; closeReport();
  const d=sheet=document.createElement("div"); d.className="bksheet aisheet";
  d.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-labelledby="aiRT">
   <div class="achead"><h3 id="aiRT" tabindex="-1">${T.rTitle}</h3><button type="button" class="acx" id="aiRClose" aria-label="${T.close}">✕</button></div>
   <p class="bkin">${T.rText}</p>
   <div class="acform"><label for="aiNote">${T.rLabel}</label>
    <textarea id="aiNote" rows="3" maxlength="200"></textarea>
    <div class="aicount" dir="ltr"><span id="aiCnt">0</span> / 200</div></div>
   <p class="acmsg err" id="aiRErr" role="alert" hidden></p>
   <button type="button" class="primary" id="aiRSend">${T.send}</button>
   <button type="button" id="aiRCancel">${T.cancel}</button></div>`;
  document.body.appendChild(d);
  if(window.wqAccount&&window.wqAccount.watchSheet) stopWatch=window.wqAccount.watchSheet(d);
  const note=$("aiNote"), cnt=$("aiCnt"), err=$("aiRErr"), send=$("aiRSend");
  d.onclick=(e)=>{ if(e.target===d) closeReport(); };
  d.addEventListener("keydown",(e)=>{ if(e.key==="Escape") closeReport(); });
  d.addEventListener("focusin",(e)=>{ if(e.target===note) setTimeout(()=>{ try{ note.scrollIntoView({block:"center"}); }catch(x){} },300); });
  $("aiRClose").onclick=closeReport; $("aiRCancel").onclick=closeReport;
  note.oninput=()=>{ cnt.textContent=note.value.length; };
  send.onclick=async()=>{
   const text=note.value.trim(); err.hidden=true;
   if(!text){ err.textContent=T.needNote; err.hidden=false; return; }
   send.disabled=true; send.textContent=T.sending;
   try{ await ask({job:"report",word,note:text},T.reasonReport); closeReport(); toast(T.thanks); }
   catch(e){ if(sheet!==d) return; err.textContent=e.userMessage||T.generic; err.hidden=false; send.disabled=false; send.textContent=T.send; }
  };
  $("aiRT").focus();   // the title, not the field: the iPhone keyboard must not pop up by itself
 }

 // ---- hooking into the form ----
 function wire(root){
  root.addEventListener("input",(e)=>{
   const t=e.target; if(!t.dataset||t.dataset.f!=="en") return;
   const i=+t.dataset.i, r=rows()[i]; if(!r) return;
   if(r.ai&&r.ai.state!=="working"){ r.ai=null; redraw(); return; }   // another word: the old note under the button no longer applies
   const b=root.querySelector(`.aibtn[data-ai="${i}"]`); if(b) b.hidden=!t.value.trim();
  });
  root.addEventListener("click",(e)=>{
   let b;
   if((b=e.target.closest("[data-ai]"))) return fill(+b.dataset.ai);
   if((b=e.target.closest("[data-aiyes]"))) return yes(+b.dataset.aiyes);
   if((b=e.target.closest("[data-aino]"))) return no(+b.dataset.aino);
   if((b=e.target.closest("[data-aireport]"))) return openReport(+b.dataset.aireport);
  });
 }
 window.wqFill={rowHtml,wire};
})();
