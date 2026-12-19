"use strict";
// "Stories": a short English story (with the Hebrew under every sentence) from the words the person did not know.
// Two entry points: the flashcards summary (cards.js draws summaryHtml and wires it) and the group box of the Words tab (addwords.js draws
// groupHtml and wires it). A story uses at most 6 words; more words mean more stories, taken in the given order. Only on the Firebase
// addresses (the AI server only accepts calls from there); everywhere else this file draws nothing and asks for nothing.
// Round 2: the phone keeps every finished story for 24 hours (the key wqStories, never on a server): the flashcards start screen lists them, and asking for the same words
// again inside the 24 hours shows the saved story without calling the AI (so it costs no daily story). "סיפור חדש" writes a new one in its place. Nothing else is stored.
// Needs: icons.js (wqIcon), common.js ($, escHtml, toast, say, muted, getRate, pickVoice, allWords), account.js (window.wqAccount).
// The only global it adds is window.wqStory.
(function(){
 const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
 const MAX=6, TOPIC_MAX=40, DEF_LIMIT=5;
 const WORD_OK=/^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/;            // the rule of the server for a word or a short phrase (functions/src/validate.js)
 const TOPIC_OK=/^[֐-׿ A-Za-z0-9',.-]*$/;         // ... and for the optional topic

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
  last:(r)=>`זה הסיפור האחרון. ${r<=0?"הגענו למגבלה של היום.":r===1?"נשאר עוד סיפור אחד להיום.":`נשארו עוד ${r} סיפורים להיום.`}`,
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
  grpBatch:(i)=>`סיפור ${i}`,
  topicLabel:"נושא לסיפור (לא חובה)",
  topicPh:"למשל: יום בגן החיות",
  badTopic:"נושא לא תקין (עד 40 תווים: אותיות וספרות).",
  grpNote:(n,k,L)=>k===1?`${n} מילים = סיפור אחד. מגבלה יומית: ${L} סיפורים ביום.`:`${n} מילים = ${k} סיפורים. מגבלה יומית: ${L} סיפורים ביום.`,
  go:"כתיבת סיפור 1",
  cancel:"ביטול",
  // saved stories (round 2)
  saved:"הסיפור נשמר במכשיר ל־24 שעות. אפשר לחזור אליו ממסך הכרטיסיות.",
  keptTip:(left)=>`הסיפור שמור במכשיר, ${left}. נכתב על ידי AI וייתכנו בו טעויות.`,
  fresh:"סיפור חדש", freshTitle:"כתיבת סיפור חדש במקומו (נספר כסיפור יומי)",
  listLabel:"סיפורים שנשמרו ל־24 שעות:",
  left:(ms)=>ms<3600000?"פחות משעה":ms<7200000?"עוד שעה":`עוד ${Math.round(ms/3600000)} שעות`,   // rounded to the nearest hour: a story saved a moment ago says 24
  backList:"חזרה",
 };

 const on=()=>!!(window.wqAccount&&window.wqAccount.available());
 const heOf=(w)=>{ const x=(typeof allWords!=="undefined"?allWords:[]).find((y)=>y.w===w); return x&&x.he?String(x.he):""; };

 // ---- splitting the words into stories ----
 // words: an array of English words. Duplicates are dropped (the first place counts), words the server would refuse are set aside,
 // the rest are cut into stories of at most 6, in the given order (6 + the rest, not a balanced split).
 function plan(words){
  const seen=new Set(), good=[], skipped=[];
  for(const x of Array.isArray(words)?words:[]){
   const w=String(x==null?"":x).normalize("NFC").trim().replace(/\s+/g," "); if(!w) continue;
   const key=w.toLowerCase(); if(seen.has(key)) continue;
   seen.add(key);
   (w.length<=40&&WORD_OK.test(w)?good:skipped).push(w);
  }
  const batches=[]; for(let i=0;i<good.length;i+=MAX) batches.push(good.slice(i,i+MAX));
  return {batches,skipped};
 }
 const total=(batches)=>batches.reduce((s,b)=>s+b.length,0);
 // how the words are shared out, for 2 or more stories: "6 בראשון ו־3 בשני", "6 בכל סיפור ומילה אחת באחרון"
 function sizesText(sizes){
  const k=sizes.length, b=sizes[k-1], rest=b===1?"ומילה אחת":"ו־"+b;
  if(k===2) return `${MAX} בראשון ${rest} בשני`;
  if(b===MAX) return `${MAX} בכל סיפור`;
  return `${MAX} בכל סיפור ${rest} באחרון`;
 }
 // a plain text with some parts in bold (the parts are found in the given order; everything is escaped)
 function boldHtml(text,subs){
  let out="", rest=text;
  for(const s of subs){ const i=rest.indexOf(s); if(i<0) continue; out+=escHtml(rest.slice(0,i))+"<b>"+escHtml(s)+"</b>"; rest=rest.slice(i+s.length); }
  return out+escHtml(rest);
 }
 const skippedHtml=(list)=>list.length?`<p class="tip stskip">${escHtml(T.skipped+" "+list.join(", ")+".")}</p>`:"";
 const slotHtml=`<div class="stmsgslot"></div>`;
 // a problem or an info line in the place of an entry point (the summary block or the group form)
 function slotMsg(box,text,kind){
  const s=box&&box.querySelector(".stmsgslot"); if(!s) return;
  s.innerHTML=text?`<p class="stmsg ${kind==="info"?"info":"err"}" role="${kind==="info"?"status":"alert"}">${escHtml(text)}</p>`:"";
 }
 // the optional topic: the cleaned text, "" when empty, or null when the server would refuse it
 function cleanTopic(v){
  const t=String(v==null?"":v).normalize("NFC").replace(/[\u0000-\u001f\u007f]/g," ").trim().replace(/\s+/g," ");
  return t.length<=TOPIC_MAX&&TOPIC_OK.test(t)?t:null;
 }

 // ---- highlighting the person's words in the English sentences (also bent: quiver, quivered, quivering; whole words only) ----
 const escRe=(s)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const SUF="(?:e|es|ed|d|s|er|ers|est|ing|ings|ly|y|ies|ied|ier|iest|ily|ying)?";
 // a stand-in inside a phrase ("take something off", "look for someone"): a real thing or person takes its place in the story, so it matches 1 to 4 words (as functions/src/checks.js does)
 const STANDIN=/^(?:something|someone|somebody|somewhere|sth|sb|one's|oneself)$/i;
 const WILD="[A-Za-z][A-Za-z'’-]*(?:\\s+[A-Za-z][A-Za-z'’-]*){0,3}?";
 function wordPattern(w){
  const parts=w.trim().toLowerCase().split(/\s+/), last=parts[parts.length-1];
  const head=parts.slice(0,-1).map((x)=>{ if(STANDIN.test(x)) return WILD; const s=x.match(/^(.{3,}?)(?:ed|ey|e|y)$/); return s?escRe(s[1])+"[A-Za-z]*":escRe(x); }).join("\\s+");   // every word of a phrase may bend (take -> takes), as the server check allows
  if(STANDIN.test(last)) return (head?head+"\\s+":"")+WILD;
  const m=last.match(/^(.{3,}?)(?:ed|e|y)$/), stem=m?m[1]:last;   // the word without its ending, as functions/src/checks.js looseRe does
  const dbl=/[a-z]$/.test(stem)?"(?:"+escRe(stem.slice(-1))+")?":"";   // stop -> stopped
  return (head?head+"\\s+":"")+"(?:"+escRe(last)+"|"+escRe(stem)+dbl+SUF+")";
 }
 function marker(words){
  const list=[...new Set(words.map((w)=>String(w).trim()).filter(Boolean))].sort((a,b)=>b.length-a.length);
  if(!list.length) return null;
  return new RegExp("(^|[^A-Za-z])("+list.map(wordPattern).join("|")+")(?![A-Za-z])","gi");
 }
 // text -> HTML: everything is escaped, the only tag built is <mark>
 function markHtml(text,re){
  text=String(text);
  if(!re) return escHtml(text);
  re.lastIndex=0;
  let out="", pos=0, m;
  while((m=re.exec(text))){
   const s=m.index+m[1].length, e=s+m[2].length;
   out+=escHtml(text.slice(pos,s))+"<mark>"+escHtml(text.slice(s,e))+"</mark>"; pos=e;
   if(!m[0].length) re.lastIndex++;
  }
  return out+escHtml(text.slice(pos));
 }

 // ---- asking the server: sign-in proof from account.js, plain fetch (the same protocol as fillin.js and scripts/try-ai.js) ----
 class StError extends Error{ constructor(msg,kind,extra){ super(msg); this.userMessage=msg; this.kind=kind||"err"; if(extra) Object.assign(this,extra); } }
 // resolves with the sign-in proof. onWait() is called as soon as the person is signed in (the waiting screen is drawn then, not before:
 // while the sign-in window is open the summary stays as it is)
 async function authorize(onWait){
  const acct=window.wqAccount;
  if(!acct||!acct.available()) throw new StError(T.other);
  let who=acct.user?acct.user():null;
  if(!who){
   try{ who=await acct.requireSignIn(T.reason); }catch(e){ throw new StError(T.offline); }
   if(!who) throw new StError(T.closed,"info");   // the sign-in window was closed
  }
  onWait();
  let token=null; try{ token=await acct.getIdToken(); }catch(e){}
  if(!token) throw new StError(T.expired);
  return token;
 }
 async function request(token,payload){
  let r;
  try{ r=await fetch(SERVER,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({data:payload})}); }
  catch(e){ throw new StError(T.offline); }
  let j={}; try{ j=await r.json(); }catch(e){}
  if(!j||typeof j!=="object") j={};
  if(!r.ok||j.error){
   const er=j.error&&typeof j.error==="object"?j.error:{}, st=er.status||"", m=typeof er.message==="string"?er.message:"", hebrew=/[֐-׿]/.test(m);
   if(st==="UNAUTHENTICATED") throw new StError(T.expired);
   if(st==="RESOURCE_EXHAUSTED"){
    const d=er.details&&typeof er.details==="object"?er.details:{};
    throw new StError(hebrew?m:T.limitMsg,"err",{limit:true,why:d.why,max:Number.isInteger(d.limit)&&d.limit>0?d.limit:0});
   }
   throw new StError(hebrew?m:T.other);
  }
  return j.result;
 }
 function cleanStory(s){
  if(!s||typeof s!=="object"||typeof s.title!=="string"||!Array.isArray(s.sentences)||!s.sentences.length) return null;
  const sentences=[];
  for(const x of s.sentences){ if(!x||typeof x.en!=="string"||typeof x.he!=="string") return null; sentences.push({en:x.en,he:x.he}); }
  return {title:s.title,sentences};
 }

 // ---- the saved stories (round 2): a story is kept on this phone for 24 hours, then it is dropped ----
 const KEEP_KEY="wqStories", KEEP_MS=24*60*60*1000, KEEP_MAX=12;
 const keepKey=(words,topic)=>[...new Set((words||[]).map((w)=>String(w).trim().toLowerCase()))].sort().join("|")+(topic?"#"+String(topic).toLowerCase():"");
 function keepWrite(list){ try{ store.set(KEEP_KEY,JSON.stringify(list)); }catch(e){} }
 // the stories still inside their 24 hours, newest first; whatever is expired or broken is dropped from the phone on the way
 function keptAll(){
  let raw=[]; try{ raw=JSON.parse(store.get(KEEP_KEY,"[]")); }catch(e){}
  if(!Array.isArray(raw)) raw=[];
  const now=Date.now(), ok=[];
  for(const x of raw){
   if(!x||typeof x!=="object"||!Number.isFinite(x.at)||x.at>now+60000||now-x.at>=KEEP_MS||!Array.isArray(x.words)||!x.words.length||!x.words.every((w)=>typeof w==="string")) continue;
   const story=cleanStory(x.story); if(!story) continue;
   ok.push({k:keepKey(x.words,x.topic),at:x.at,words:x.words.slice(0,MAX),topic:typeof x.topic==="string"?x.topic:"",story});
  }
  ok.sort((a,b)=>b.at-a.at);
  if(raw.length&&ok.length!==raw.length) keepWrite(ok);
  return ok;
 }
 const findKept=(words,topic)=>keptAll().find((x)=>x.k===keepKey(words,topic))||null;
 function keep(words,topic,story){
  const k=keepKey(words,topic), list=keptAll().filter((x)=>x.k!==k);
  list.unshift({k,at:Date.now(),words:words.slice(0,MAX),topic:topic||"",story});
  keepWrite(list.slice(0,KEEP_MAX));
 }
 const leftMs=(x)=>Math.max(0,x.at+KEEP_MS-Date.now());

 // ---- one run = the stories of one press ----
 // entry (set by the entry point): alive(), mount(run), release(), message(text,kind), close()
 const newRun=(o)=>Object.assign({batches:[],i:0,topic:"",mode:"card",state:"wait",story:null,err:null,open:new Set(),used:null,limit:DEF_LIMIT,box:null,
  mounted:false,closed:false,busy:false,seq:0,entry:null,kept:null,fresh:false,backText:""},o);
 const live=(run)=>!run.closed&&(run.box?run.box.isConnected:run.entry.alive());

 async function load(run){
  const seq=++run.seq, words=run.batches[run.i];
  run.busy=true; run.story=null; run.err=null; run.open=new Set(); stopVoice(); run.kept=null;
  // the same words (and topic) inside the 24 hours: show the saved story, no sign-in and no AI call (unless "סיפור חדש" was pressed: run.fresh)
  const kept=run.fresh?null:findKept(words,run.topic);
  if(kept){
   if(!run.entry.alive()){ run.closed=true; run.entry.release(); return; }
   run.entry.mount(run); run.mounted=true;
   run.kept=kept; run.story=kept.story; run.state="story"; run.busy=false; draw(run); return;
  }
  const payload={job:"story",words}; if(run.topic) payload.topic=run.topic;
  let res;
  try{
   const token=await authorize(()=>{
    if(!run.entry.alive()){ run.closed=true; throw new StError("","quiet"); }   // the screen was left while the sign-in window was open
    run.entry.mount(run); run.mounted=true; run.state="wait"; draw(run);
   });
   if(!live(run)||seq!==run.seq) return;
   res=await request(token,payload);
  }catch(e){
   if(e&&e.kind==="quiet"){ run.entry.release(); return; }
   if(!live(run)||seq!==run.seq) return;
   fail(run,e); return;
  }
  const story=cleanStory(res&&res.story);
  if(story&&(!live(run)||seq!==run.seq)) keep(words,run.topic,story);   // the person left (the back button) while it was being written: the story was paid for, so it waits in the saved list
  if(!live(run)||seq!==run.seq) return;
  if(!story){ fail(run,new StError(T.other)); return; }
  const u=res.usage;
  if(u&&Number.isInteger(u.used)&&Number.isInteger(u.limit)&&u.limit>0){ run.limit=u.limit; run.used=Math.max(0,Math.min(u.used,u.limit)); }
  run.story=story; run.state="story"; run.busy=false; run.fresh=false; run.kept=null;
  keep(words,run.topic,story);
  draw(run);
 }
 function fail(run,e){
  const err=e instanceof StError?e:new StError(T.other);
  run.busy=false;
  if(!run.mounted){ run.closed=true; run.entry.release(); run.entry.message(err.userMessage,err.kind); return; }   // nothing was drawn yet: the problem shows where the person pressed
  if(err.limit&&err.why!=="all"){ if(err.max) run.limit=err.max; run.used=run.limit; }   // the person's own limit is used up (a limit of everybody together says nothing about their count)
  run.err=err; run.state="error"; draw(run);
 }
 function end(run){
  run.closed=true; run.seq++; run.busy=false; stopVoice();
  run.entry.close(run);
 }

 // ---- the story screen ----
 const chipsHtml=(words)=>words.map((w)=>`<span class="stword"><b dir="ltr">${escHtml(w)}</b>${heOf(w)?" "+escHtml(heOf(w)):""}</span>`).join("");
 // round 5: no label `סיפור` on a single story (the number of words is enough; "סיפור 2 מתוך 3" stays, it says where you are), and a BACK button in the top left corner,
 // always there (also while waiting and after an error), so the story screen can always be left, however long the story is.
 function headHtml(run){
  const k=run.batches.length, m=(run.batches[run.i]||[]).length, ct=closeText(run);
  return `<div class="qtop sthead">${k>1?`<span class="qchip stchip">${escHtml(T.chipN(run.i+1,k))}</span>`:""}<span class="qcount stcount">${escHtml(T.count(m))}</span><button type="button" class="stbacktop" id="stBackTop" aria-label="${escHtml(ct)}" title="${escHtml(ct)}">${wqIcon("arrow-left",20)}</button></div>`;
 }
 function limHtml(run){
  if(run.used==null) return "";
  const L=run.limit, u=Math.min(run.used,L), n=Math.min(L,20);
  return `<div class="stlim"><span class="stlim-t">${escHtml(T.lim(u,L))}</span><span class="stdots" aria-hidden="true">${Array.from({length:n},(_,i)=>`<i class="stdot${i<u?" used":""}"></i>`).join("")}</span></div>`;
 }
 const closeText=(run)=>run.mode==="sheet"?T.close:(run.backText||T.back);
 function draw(run){
  const box=run.box; if(!box||!box.isConnected) return;
  const words=run.batches[run.i]||[], k=run.batches.length, last=run.i>=k-1;
  let body="";
  if(run.state==="wait"){
   body=`<div class="stwords">${chipsHtml(words)}</div>
    <div class="stwait" role="status"><div class="stwait-t">${wqIcon("hourglass",20)}${escHtml(T.wait)}</div><i class="stbar"></i><i class="stbar"></i><i class="stbar"></i><i class="stbar"></i></div>
    ${run.mode==="sheet"?`<div class="stbtns"><button type="button" class="stsec" id="stBack">${escHtml(T.close)}</button></div>`:""}`;
  }else if(run.state==="error"){
   const e=run.err||new StError(T.other), canRetry=!e.limit;
   body=`${limHtml(run)}<p class="stmsg err" role="alert">${escHtml(e.userMessage)}</p>
    ${e.limit&&e.why!=="all"?`<p class="tip sttip2 stlimtip">${escHtml(T.limitTip(run.limit))}</p>`:""}
    <div class="stbtns">${canRetry?`<button type="button" class="stmain" id="stRetry">${wqIcon("refresh",20)}${escHtml(T.retry)}</button>`:""}<button type="button" class="${canRetry?"stsec":"stmain"}" id="stBack">${escHtml(closeText(run))}</button></div>`;
  }else if(run.story){
   const re=marker(words), s=run.story, remaining=Math.max(0,run.limit-(run.used==null?0:run.used));
   body=`<h3 class="sttitle" dir="ltr">${escHtml(s.title)}</h3>
    <p class="sthint">${escHtml(T.hint)}</p>
    <div class="stlist">${s.sentences.map((x,i)=>`<div class="strow" data-i="${i}" role="button" tabindex="0" aria-expanded="false"><div class="sten" dir="ltr">${markHtml(x.en,re)}</div></div>`).join("")}</div>
    <div class="stwt">${escHtml(T.words)}</div>
    <div class="stwords">${chipsHtml(words)}</div>
    <div class="tools"><button type="button" id="stSound">${wqIcon("sound",20)}${escHtml(T.sound)}</button><button type="button" id="stToggle">${wqIcon("eye",20)}${escHtml(T.showAll)}</button>${run.kept?`<button type="button" id="stFresh" title="${escHtml(T.freshTitle)}">${wqIcon("refresh",20)}${escHtml(T.fresh)}</button>`:""}</div>
    <div class="stbtns">${last?"":`<button type="button" class="stmain" id="stNext">${wqIcon("refresh",20)}${escHtml(T.next(run.batches[run.i+1].length))}</button>`}<button type="button" class="${last?"stmain":"stsec"}" id="stBack">${escHtml(closeText(run))}</button></div>
    ${run.kept?`<p class="tip sttip2 stkept">${escHtml(T.keptTip(T.left(leftMs(run.kept))))}</p>`
     :`${limHtml(run)}${last?`<div class="stlast">${escHtml(T.last(remaining))}</div>`:""}<p class="tip sttip2">${escHtml(T.tip2(run.limit))}</p><p class="tip stsavednote">${escHtml(T.saved)}</p>`}`;
  }
  box.innerHTML=`<div class="story" data-state="${run.state}">${headHtml(run)}${body}</div>`;
  if(run.state==="wait"){
   if(run.mode==="sheet") box.scrollTop=0;
   else { const st=box.querySelector(".story"); try{ if(st) st.scrollIntoView({block:"nearest"}); }catch(e){} }
  }
 }
 // the Hebrew lines and the "show all" button follow run.open (rows are changed where they are: no redraw, so the scroll place and the focus stay)
 function syncRows(run){
  const box=run.box; if(!box||!run.story) return;
  box.querySelectorAll(".strow").forEach((r)=>{
   const i=+r.dataset.i, open=run.open.has(i), he=r.querySelector(".sthe");
   r.setAttribute("aria-expanded",open?"true":"false");
   if(open&&!he){ const d=document.createElement("div"); d.className="sthe"; d.textContent=run.story.sentences[i].he; r.appendChild(d); }
   if(!open&&he) he.remove();
  });
  const t=box.querySelector("#stToggle"), all=run.open.size===run.story.sentences.length;
  if(t) t.innerHTML=wqIcon("eye",20)+escHtml(all?T.hideAll:T.showAll);
 }
 function toggleRow(run,i){ if(!run.story||i<0||i>=run.story.sentences.length) return; run.open.has(i)?run.open.delete(i):run.open.add(i); syncRows(run); }
 function toggleAll(run){
  if(!run.story) return;
  const n=run.story.sentences.length;
  run.open=run.open.size===n?new Set():new Set(Array.from({length:n},(_,i)=>i));
  syncRows(run);
 }

 // ---- reading aloud: the title and the English sentences, in one go, with the voice the app already uses (the Hebrew is never read) ----
 let voice=null;
 function paintSound(){ const b=document.getElementById("stSound"); if(b) b.innerHTML=wqIcon(voice?"x":"sound",20)+escHtml(voice?T.stop:T.sound); }
 function stopVoice(){
  if(!voice) return;
  voice=null;
  try{ speechSynthesis.cancel(); }catch(e){}
  paintSound();
 }
 function speakStory(run){
  if(voice){ stopVoice(); return; }
  const s=run.story; if(!s) return;
  if(muted){ say([s.title],true); return; }   // the app's own toast for a muted voice
  if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance==="undefined") return;
  try{
   const u=new SpeechSynthesisUtterance([s.title,s.sentences.map((x)=>x.en).join(" ")].join(". ... ")), mine={};
   u.lang="en-US"; u.rate=getRate();
   const v=pickVoice(); if(v){ u.voice=v; u.lang=v.lang; }
   const over=()=>{ if(voice===mine){ voice=null; paintSound(); } };
   u.onend=over; u.onerror=over;
   speechSynthesis.cancel();
   voice=mine; speechSynthesis.speak(u); paintSound();
   const watch=setInterval(()=>{ if(!voice){ clearInterval(watch); return; } if(!document.getElementById("stSound")){ clearInterval(watch); stopVoice(); } },500);   // the story screen was left (another tab): stop reading
  }catch(e){ voice=null; paintSound(); }
 }

 // ---- clicks on the story screen (the same for the card area and the group sheet) ----
 function storyClick(run,e){
  const t=e.target.closest&&e.target.closest("button,.strow"); if(!t||!run.box||!run.box.contains(t)) return;
  if(t.classList.contains("strow")){ toggleRow(run,+t.dataset.i); return; }
  if(t.id==="stToggle") toggleAll(run);
  else if(t.id==="stSound") speakStory(run);
  else if(t.id==="stBack"||t.id==="stBackTop") end(run);
  else if(t.id==="stNext"&&!run.busy&&run.state==="story"&&run.i<run.batches.length-1){ run.i++; load(run); }
  else if(t.id==="stRetry"&&!run.busy&&run.state==="error"){ load(run); }
  else if(t.id==="stFresh"&&!run.busy&&run.state==="story"&&run.kept){ run.fresh=true; load(run); }
 }
 function storyKey(run,e){
  const r=e.target.classList&&e.target.classList.contains("strow")?e.target:null;
  if(!r||(e.key!=="Enter"&&e.key!==" ")) return;
  e.preventDefault(); toggleRow(run,+r.dataset.i);
 }
 // one listener of a kind for each element, however many times the entry point is wired again (the summary is redrawn often)
 const bound=new WeakMap();
 function swap(el,type,fn){
  const m=bound.get(el)||{}; if(m[type]) el.removeEventListener(type,m[type]);
  m[type]=fn; bound.set(el,m); el.addEventListener(type,fn);
 }

 // ---- entry point 1: the flashcards summary ----
 function summaryHtml(words){
  if(!on()) return "";
  const {batches,skipped}=plan(words); if(!batches.length) return "";
  const n=total(batches), k=batches.length;
  const btn=k>1?T.btnMany(n):n===1?T.btn1:T.btnN(n);
  const info=k>1
   ?`<div class="stnote">${boldHtml(T.note1(n,k,sizesText(batches.map((b)=>b.length))),[`${k} סיפורים`])}<br>${boldHtml(T.note2(DEF_LIMIT),[`${DEF_LIMIT} סיפורים ביום`])}</div>`
   :`<p class="tip sttip">${boldHtml(T.tip(DEF_LIMIT),[`${DEF_LIMIT} סיפורים ביום`])}</p>`;
  return `<div class="stbox" data-story-summary><div class="sub cdcap">${escHtml(T.label)}</div><button type="button" class="stbtn" id="stBtn">${wqIcon("book",20)}${escHtml(btn)}</button>${info}${skippedHtml(skipped)}${slotHtml}</div>`;
 }
 function wireSummary(root,words,back){
  if(!root) return;
  const ctx={root,words:Array.isArray(words)?words.slice():[],back:typeof back==="function"?back:()=>{},run:null,pending:false};
  const box=()=>root.querySelector(".stbox");
  function press(){
   if(ctx.pending||ctx.run) return;
   if(!plan(ctx.words).batches.length) return;
   ctx.pending=true;
   const b=root.querySelector("#stBtn"); if(b){ b.disabled=true; b.setAttribute("aria-busy","true"); }
   slotMsg(box(),"");
   load(newRun({batches:plan(ctx.words).batches,mode:"card",entry:{
    alive:()=>root.isConnected,
    mount:(r)=>{ r.box=root; ctx.run=r; },
    release:()=>{ ctx.pending=false; ctx.run=null; const x=root.querySelector("#stBtn"); if(x){ x.disabled=false; x.removeAttribute("aria-busy"); } },
    message:(text,kind)=>slotMsg(box(),text,kind),
    close:()=>{ ctx.run=null; ctx.pending=false; ctx.back(); },
   }}));
  }
  swap(root,"click",(e)=>{
   const t=e.target.closest&&e.target.closest("button,.strow"); if(!t||!root.contains(t)) return;
   if(ctx.run) return storyClick(ctx.run,e);
   if(t.id==="stBtn") press();
  });
  swap(root,"keydown",(e)=>{ if(ctx.run) storyKey(ctx.run,e); });
 }

 // ---- entry point 3 (round 2): the saved stories, listed on the flashcards start screen ----
 function savedHtml(){
  const list=keptAll(); if(!list.length) return "";
  return `<div class="stsaved" data-story-saved><div class="sub cdcap">${escHtml(T.listLabel)}</div><ul class="stsl">${list.map((x)=>`<li><button type="button" class="stsv" data-k="${escHtml(x.k)}"><span class="stsv-t" dir="ltr">${escHtml(x.story.title)}</span><span class="stsv-m"><span class="stsv-w" dir="ltr">${escHtml(x.words.join(", "))}</span><span class="stsv-l">${escHtml(T.left(leftMs(x)))}</span></span></button></li>`).join("")}</ul></div>`;
 }
 function wireSaved(root,back){
  if(!root) return;
  const ctx={run:null}, again=typeof back==="function"?back:()=>{};
  swap(root,"click",(e)=>{
   const t=e.target.closest&&e.target.closest("button,.strow"); if(!t||!root.contains(t)) return;
   if(ctx.run) return storyClick(ctx.run,e);
   if(!t.classList.contains("stsv")||ctx.pending) return;
   const x=keptAll().find((y)=>y.k===t.dataset.k);
   if(!x){ again(); return; }   // it just ran out: draw the list again
   ctx.pending=true;
   load(newRun({batches:[x.words],topic:x.topic,mode:"card",backText:T.backList,entry:{
    alive:()=>root.isConnected,
    mount:(r)=>{ r.box=root; ctx.run=r; },
    release:()=>{ ctx.pending=false; ctx.run=null; },
    message:()=>{},
    close:()=>{ ctx.run=null; ctx.pending=false; again(); },
   }}));
  });
  swap(root,"keydown",(e)=>{ if(ctx.run) storyKey(ctx.run,e); });
 }

 // ---- entry point 2: the group box of the Words tab (a button, and an inline form under the tool row) ----
 // The form lives only in memory: it is drawn again after every redraw of the Words tab, so its state (open or closed, the typed topic) is kept here.
 const grp={open:false,topic:"",pending:false};
 function groupHtml(words){
  const none={button:"",form:""};
  if(!on()) return none;
  const {batches,skipped}=plan(words); if(!batches.length) return none;
  const n=total(batches), k=batches.length;
  const button=`<button type="button" class="stgrpbtn" id="stGrpBtn" data-grpstory aria-expanded="${grp.open?"true":"false"}">${wqIcon("book",20)}${escHtml(T.grpBtn)}</button>`;
  if(!grp.open) return {button,form:""};
  const form=`<div class="stform" id="stForm">
   <div class="stformt">${wqIcon("book",20)}${escHtml(T.grpBtn)}</div>
   <p class="tip sttip">${escHtml(T.grpTip)}</p>
   ${batches.map((b,i)=>`<div class="stbatch" data-n="${i+1}"><div class="stbatch-h"><b>${escHtml(T.grpBatch(i+1))}</b> · ${escHtml(T.count(b.length))}</div><div class="stwords">${b.map((w)=>`<span class="stw" dir="ltr">${escHtml(w)}</span>`).join("")}</div></div>`).join("")}
   ${skippedHtml(skipped)}
   <label for="stTopic">${escHtml(T.topicLabel)}</label>
   <input id="stTopic" type="text" maxlength="${TOPIC_MAX}" autocomplete="off" placeholder="${escHtml(T.topicPh)}" value="${escHtml(grp.topic)}">
   ${slotHtml}
   <div class="stnote">${boldHtml(T.grpNote(n,k,DEF_LIMIT),[k===1?"סיפור אחד":`${k} סיפורים`,`${DEF_LIMIT} סיפורים ביום`])}</div>
   <div class="tools"><button type="button" class="primary" id="stGo"${grp.pending?" disabled":""}>${wqIcon("sparkles",20)}${escHtml(T.go)}</button><button type="button" id="stCancel">${escHtml(T.cancel)}</button></div>
  </div>`;
  return {button,form};
 }
 // the full-screen sheet of a group story
 function openSheet(run){
  if(run.sheet) return;
  const d=run.sheet=document.createElement("div"); d.className="bksheet stsheet";
  d.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-label="${escHtml(T.grpBtn)}" tabindex="-1"></div>`;
  document.body.appendChild(d);
  run.box=d.firstElementChild;
  d.addEventListener("click",(e)=>storyClick(run,e));
  d.addEventListener("keydown",(e)=>storyKey(run,e));
  run.onEsc=(e)=>{ if(e.key==="Escape") end(run); };
  document.addEventListener("keydown",run.onEsc);
  try{ run.box.focus(); }catch(e){}
 }
 function closeSheet(run){
  if(run.onEsc){ document.removeEventListener("keydown",run.onEsc); run.onEsc=null; }
  if(run.sheet){ run.sheet.remove(); run.sheet=null; }
 }
 function startGroup(root,getWords){
  if(grp.pending) return;
  const form=root.querySelector("#stForm"), inp=root.querySelector("#stTopic");
  if(inp) grp.topic=inp.value;
  const topic=cleanTopic(grp.topic);
  if(topic===null){ slotMsg(form,T.badTopic,"err"); return; }
  const {batches}=plan(getWords()); if(!batches.length) return;
  grp.pending=true; slotMsg(form,"");
  const go=root.querySelector("#stGo"); if(go) go.disabled=true;
  const free=()=>{ grp.pending=false; const g=document.getElementById("stGo"); if(g) g.disabled=false; };
  load(newRun({batches,topic,mode:"sheet",entry:{
   alive:()=>root.isConnected,
   mount:(r)=>openSheet(r),
   release:free,
   message:(text,kind)=>slotMsg(document.getElementById("stForm"),text,kind),
   close:(r)=>{ closeSheet(r); free(); },
  }}));
 }
 function wireGroup(root,getWords,redraw){
  if(!root) return;
  const again=typeof redraw==="function"?redraw:()=>{};
  swap(root,"click",(e)=>{
   const b=e.target.closest&&e.target.closest("#stGrpBtn,#stGo,#stCancel"); if(!b||!root.contains(b)) return;
   if(b.id==="stGrpBtn"){ grp.open=!grp.open; again(); }
   else if(b.id==="stCancel"){ grp.open=false; again(); }
   else if(b.id==="stGo") startGroup(root,typeof getWords==="function"?getWords:()=>[]);
  });
  swap(root,"input",(e)=>{
   if(!e.target||e.target.id!=="stTopic") return;
   grp.topic=e.target.value; slotMsg(root.querySelector("#stForm"),"");
  });
 }

 // a story screen for any run (the entry points use it through load()); exposed for the tests
 function show(container,run){
  if(!container||!run) return;
  const r=newRun(run); r.box=container;
  if(!(r.open instanceof Set)) r.open=new Set();
  draw(r); syncRows(r);
 }

 window.wqStory={available:on,plan,summaryHtml,wireSummary,groupHtml,wireGroup,show,savedHtml,wireSaved,kept:keptAll};
})();
