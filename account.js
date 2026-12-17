"use strict";
// Sign-in (Firebase Authentication, email + password). It exists only on the two Firebase addresses and the game never waits for it.
// Firebase's own files come from the built-in /__/firebase/ addresses of the Firebase site, so no key or library is stored in this repo.
// Needs common.js: $, escHtml, toast, and icons.js: wqIcon. The only global it adds is window.wqAccount.
(function(){
 const HOSTS=["slay-the-word.web.app","slay-the-word.firebaseapp.com"];
 const LIB="/__/firebase/13.4.0/";
 const isFirebaseHost=h=>HOSTS.includes(h);
 const available=()=>window.WQ_ACCOUNT_FORCE===true||isFirebaseHost(location.hostname);   // WQ_ACCOUNT_FORCE: tests only

 const SLOW=window.WQ_ACCOUNT_SLOW_MS||12000;   // how long we wait for Firebase before giving up (WQ_ACCOUNT_SLOW_MS: tests only)

 let auth=null, user=null, connecting=null, sheet=null, waiting=false, waiters=[], reason="";   // waiters: things that asked for a sign-in (requireSignIn); reason: what the window tells the person   // waiting: the button is still finding out who is signed in

 // ---- loading Firebase (the library files, then the project config) ----
 function loadScript(src){
  return new Promise((ok,bad)=>{
   const s=document.createElement("script"); s.src=src; s.onload=ok;
   s.onerror=()=>{ s.remove(); bad(new Error("could not load "+src)); };
   document.head.appendChild(s);
  });
 }
 function loadSdk(){
  if(window.firebase&&window.firebase.apps&&window.firebase.apps.length) return Promise.resolve();   // already there
  return loadScript(LIB+"firebase-app-compat.js").then(()=>loadScript(LIB+"firebase-auth-compat.js")).then(()=>loadScript("/__/firebase/init.js"));
 }
 // resolves once Firebase has told us who is signed in (or that nobody is); a failed attempt can be retried
 function connect(){
  if(!connecting){
   connecting=loadSdk().then(()=>new Promise(ok=>{
    auth=window.firebase.auth(); auth.languageCode="he";
    auth.onAuthStateChanged(u=>{
     user=u||null; waiting=false; paint();
     if(sheet&&sheet.dataset.view==="me"&&!user) show("in");
     ok();
    });
   })).catch(x=>{ connecting=null; waiting=false; paint(); throw x; });
  }
  return connecting;
 }

 // ---- the person button in the header ----
 function paint(){
  const b=document.getElementById("acct"); if(!b) return;
  b.classList.toggle("wait",waiting);   // a pulsing dot while we find out who is signed in
  b.classList.toggle("on",!!user);
  b.setAttribute("aria-label",waiting?"מתחבר…":user?"החשבון שלי, מחוברים":"התחברות");
 }

 // ---- texts ----
 const WRONG="האימייל או הסיסמה לא נכונים. אפשר לנסות שוב, או ללחוץ על ״שכחתי סיסמה״.";
 const ERR={
  "auth/invalid-credential":WRONG,"auth/wrong-password":WRONG,"auth/user-not-found":WRONG,"auth/invalid-login-credentials":WRONG,
  "auth/invalid-email":"כתובת האימייל לא תקינה.",
  "auth/too-many-requests":"יותר מדי ניסיונות. כדאי לנסות שוב בעוד כמה דקות, או ללחוץ על ״שכחתי סיסמה״.",
  "auth/network-request-failed":"אין חיבור לאינטרנט. אפשר להמשיך לשחק ולהתחבר אחר כך.",
  "auth/user-disabled":"החשבון הזה חסום.",
  "auth/operation-not-allowed":"ההתחברות עדיין לא הופעלה בפרויקט."
 };
 const errText=x=>ERR[x&&x.code]||"משהו השתבש. אפשר לנסות שוב.";
 const msg=(kind,t)=>t?`<p class="acmsg ${kind}" role="${kind==="err"?"alert":"status"}">${t}</p>`:"";
 const emailField=v=>`<label for="acEmail">אימייל</label>
   <input id="acEmail" name="email" type="email" dir="ltr" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="name@example.com" value="${escHtml(v)}">`;

 // ---- the window ----
 // The phone's keyboard covers the bottom of the screen but does not tell the page. visualViewport is the part that is really visible:
 // keep the window inside it (so the fields and the button stay in view), and make room by hiding the long explanations.
 function fitSheet(el){
  const v=window.visualViewport; if(!el||!v) return;
  const covered=Math.max(0,Math.round(window.innerHeight-v.height-v.offsetTop));
  el.style.setProperty("--vt",Math.round(v.offsetTop)+"px");
  el.style.setProperty("--kb",covered+"px");
  el.classList.toggle("kb",covered>100);
 }
 const fit=()=>fitSheet(sheet);
 // for other bottom windows (the "this answer is wrong" window): keep them inside the visible part too. Returns a function that stops watching.
 function watchSheet(el){
  const v=window.visualViewport; if(!v) return ()=>{};
  const f=()=>fitSheet(el);
  v.addEventListener("resize",f); v.addEventListener("scroll",f); f();
  return ()=>{ v.removeEventListener("resize",f); v.removeEventListener("scroll",f); };
 }
 function close(){
  if(window.visualViewport){ window.visualViewport.removeEventListener("resize",fit); window.visualViewport.removeEventListener("scroll",fit); }
  if(sheet){ sheet.remove(); sheet=null; }
  if(waiters.length){ const w=waiters.splice(0); reason=""; w.forEach((f)=>f(null)); }   // the window was closed without signing in
  const b=document.getElementById("acct"); if(b) b.focus();
 }
 function open(){
  if(!available()||sheet) return;
  sheet=document.createElement("div"); sheet.className="bksheet acctsheet";
  sheet.onclick=e=>{ if(e.target===sheet) close(); };
  sheet.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });
  // when a field is tapped, scroll it into view once the keyboard has finished opening
  sheet.addEventListener("focusin",e=>{ const f=e.target; if(f&&f.tagName==="INPUT") setTimeout(()=>{ try{ f.scrollIntoView({block:"center"}); }catch(x){} },300); });
  document.body.appendChild(sheet);
  if(window.visualViewport){ window.visualViewport.addEventListener("resize",fit); window.visualViewport.addEventListener("scroll",fit); fit(); }
  enter();
 }
 // show the right screen once Firebase is connected (or say that it could not be reached)
 function enter(){
  show("loading");
  const slow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),SLOW));
  Promise.race([connect(),slow]).then(()=>{ if(sheet) show(user?"me":"in"); },()=>{ if(sheet) show("offline"); });
 }
 function show(view,d){
  if(!sheet) return;
  d=d||{};
  const email=d.email||"", err=d.err||"";
  let title="התחברות", body="";
  if(view==="loading") body=`<p class="bkin" role="status">טוען את ההתחברות…</p>`;
  if(view==="offline") body=`${msg("err","אין חיבור, או שההתחברות לא נטענה. אפשר להמשיך לשחק, ולנסות שוב אחר כך.")}<button type="button" class="primary" id="acRetry">נסו שוב</button>`;
  if(view==="in") body=`${reason?`<p class="bkin acreason">${escHtml(reason)}</p>`:`<p class="bkin">התחברות נדרשת רק לכפתורי ה-AI. המשחק עצמו נשאר פתוח לכולם, בלי התחברות.</p>`}
   <form id="acForm" class="acform" novalidate>${emailField(email)}
    <label for="acPw">סיסמה</label>
    <div class="acpw"><input id="acPw" name="password" type="password" dir="ltr" autocomplete="current-password" placeholder="הסיסמה שלך"${err?` class="bad" aria-invalid="true"`:""}>
     <button type="button" class="acshow" id="acShow" aria-label="הצגת הסיסמה">הצגה</button></div>
    ${msg("err",escHtml(err))}
    <button type="submit" class="primary" id="acGo">התחברות</button></form>
   <button type="button" class="aclink" id="acForgot">שכחתי סיסמה / אין לי סיסמה עדיין</button>
   <p class="bkin acnote">אין הרשמה בתוך האפליקציה. את האימייל שלך מוסיף מי שמנהל את המשחק.</p>`;
  if(view==="first"){ title="סיסמה חדשה"; body=`<p class="bkin">בפעם הראשונה, או אם שכחת סיסמה: נשלח אליך מייל עם קישור. פותחים אותו, בוחרים סיסמה, וחוזרים לכאן להתחבר.</p>
   <form id="acForm" class="acform" novalidate>${emailField(email)}${msg("err",escHtml(err))}
    <button type="submit" class="primary" id="acGo">שליחת מייל</button></form>
   <button type="button" class="aclink" id="acBack">חזרה להתחברות</button>`; }
  if(view==="sent"){ title="המייל נשלח"; body=`${msg("err",escHtml(err))}${msg("ok",`אם האימייל <bdi dir="ltr">${escHtml(email)}</bdi> רשום אצלנו, נשלח אליו מייל עכשיו.`)}
   <ol class="acsteps"><li>לפתוח את המייל וללחוץ על הקישור.</li><li>לבחור סיסמה בדף שנפתח.</li><li>לחזור לאפליקציה ולהתחבר.</li></ol>
   <p class="bkin acnote">לא הגיע? כדאי לבדוק בתיקיית הספאם, ואפשר לשלוח שוב.</p>
   <button type="button" class="primary" id="acBack">חזרה להתחברות</button><button type="button" id="acAgain">שליחה שוב</button>`; }
  if(view==="me"){ title="החשבון שלי"; body=`<div class="acwho"><span class="acav" aria-hidden="true">${wqIcon("profile",22)}</span><div><div class="bkin">מחוברים כ:</div><div class="acmail" dir="ltr">${escHtml(user&&user.email||"")}</div></div></div>
   ${msg("ok",`<span class="mk" aria-hidden="true">✓</span> ההתחברות פעילה. אפשר להשתמש בכפתורי ה-AI.`)}
   <p class="bkin acnote">ההתחברות נשארת גם אחרי סגירת האפליקציה. המילים והגיבויים שלך לא תלויים בה.</p>
   <button type="button" id="acOut">התנתקות</button>`; }
  sheet.dataset.view=view;
  sheet.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-labelledby="acT">
   <div class="achead"><h3 id="acT" tabindex="-1">${title}</h3><button type="button" class="acx" id="acClose" aria-label="סגירה">✕</button></div>${body}</div>`;
  $("acClose").onclick=close;
  $("acT").focus();   // the title, not a field: the iPhone keyboard must not pop up by itself
  if(d.pw&&$("acPw")) $("acPw").value=d.pw;
  const on=(id,fn)=>{ const el=$(id); if(el) el.onclick=fn; };
  const form=$("acForm");
  on("acRetry",enter);
  on("acBack",()=>show("in",{email}));
  on("acForgot",()=>show("first",{email:$("acEmail").value.trim()}));
  on("acShow",()=>{ const p=$("acPw"), hide=p.type==="password"; p.type=hide?"text":"password"; $("acShow").textContent=hide?"הסתרה":"הצגה"; $("acShow").setAttribute("aria-label",hide?"הסתרת הסיסמה":"הצגת הסיסמה"); });
  on("acAgain",()=>sendReset(email,true));
  on("acOut",signOut);
  if(form) form.onsubmit=e=>{ e.preventDefault(); view==="in"?signIn():sendReset($("acEmail").value.trim(),false); };
 }

 // ---- the actions ----
 function busy(){ const g=$("acGo"); if(g){ g.disabled=true; g.textContent="רגע…"; } }
 async function signIn(){
  const email=$("acEmail").value.trim(), pw=$("acPw").value;
  if(!email||!pw) return show("in",{email,pw,err:"צריך להקליד אימייל וסיסמה."});
  busy();
  try{
   const cred=await auth.signInWithEmailAndPassword(email,pw);
   user=(cred&&cred.user)||auth.currentUser; paint();
   if(waiters.length){ const w=waiters.splice(0); reason=""; close(); w.forEach((f)=>f(who())); }   // something was waiting for this sign-in: close the window and carry on
   else show("me");
  }catch(x){ show("in",{email,pw,err:errText(x)}); }
 }
 const who=()=>user?{email:user.email||"",uid:user.uid}:null;
 // Ask for a sign-in only when something needs it (the "fill in a word" button).
 // Resolves with the user (already signed in, or signed in just now), or with null if the window is closed without signing in.
 // Rejects when Firebase cannot be reached at all (no internet), so the caller can say so.
 function requireSignIn(why){
  if(!available()) return Promise.resolve(null);   // not on a Firebase address: there is no sign-in here
  const tooSlow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),SLOW));
  return Promise.race([connect(),tooSlow]).then(()=>{
   if(user) return who();
   return new Promise((res)=>{ waiters.push(res); reason=why||""; if(sheet) show("in"); else open(); });
  });
 }
 // an unknown address gets the same "sent" answer as a known one, so nobody can find out who has an account
 async function sendReset(email,again){
  if(!email) return show("first",{err:"צריך להקליד אימייל."});
  if(!again) busy();
  try{ await auth.sendPasswordResetEmail(email); if(again) toast("נשלח שוב"); else show("sent",{email}); }
  catch(x){
   if(x&&x.code==="auth/user-not-found"){ if(again) toast("נשלח שוב"); else show("sent",{email}); return; }
   show(again?"sent":"first",{email,err:errText(x)});
  }
 }
 async function signOut(){
  try{ await auth.signOut(); user=null; paint(); close(); toast("התנתקת"); }
  catch(x){ toast("ההתנתקות נכשלה. אפשר לנסות שוב."); }
 }

 // ---- start ----
 window.wqAccount={
  available, isFirebaseHost, open, requireSignIn, watchSheet,
  ready:()=>connect().then(()=>true,()=>false),
  user:()=>who(),
  getIdToken:()=>user?user.getIdToken():Promise.resolve(null)   // the sign-in proof the AI server will check (Step 3)
 };
 const b=document.getElementById("acct");
 if(b&&available()){
  b.hidden=false; b.onclick=open;
  // find out who is signed in as soon as the page (and so the game) has loaded; until we know, the button pulses
  waiting=true; paint();
  setTimeout(()=>{ if(waiting){ waiting=false; paint(); } },SLOW);   // never pulse forever
  const go=()=>connect().catch(()=>{});
  document.readyState==="complete"?go():window.addEventListener("load",go);
 }
})();
