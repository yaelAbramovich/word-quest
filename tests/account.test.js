const {openApp,check,done}=require("./helpers");
const {fake,keyboard}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const viewOf=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.dataset.view:null; });
const waitView=async(p,v)=>{ try{ await p.waitForFunction(v=>{ const s=document.querySelector(".acctsheet"); return !!s&&s.dataset.view===v; },v,{timeout:4000}); return true; }catch(e){ return false; } };
const calls=p=>p.evaluate(()=>window.__fa.calls);
const txt=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.textContent.replace(/\s+/g," "):""; });
const btn=p=>p.evaluate(()=>{ const b=document.getElementById("acct"); return {hidden:b.hidden,on:b.classList.contains("on"),wait:b.classList.contains("wait"),label:b.getAttribute("aria-label")}; });
const ready=p=>p.evaluate(()=>window.wqAccount.ready());
const noSheet=p=>p.waitForFunction(()=>!document.querySelector(".acctsheet"),null,{timeout:3000}).then(()=>true,()=>false);

// stands in for Firebase's own files (used where the REAL loader is tested)
const stub=p=>p.route("**/__/**",route=>{
 const u=route.request().url(), js=body=>route.fulfill({status:200,contentType:"text/javascript",body});
 if(u.endsWith("firebase-app-compat.js")) return js("window.__loaded=['app'];window.firebase={apps:[]};");
 if(u.endsWith("firebase-auth-compat.js")) return js("window.__loaded.push('auth');");
 if(u.endsWith("/__/firebase/init.js")) return js("window.__tInit=performance.now();window.__loaded.push('init');window.firebase.apps=[{}];window.firebase.auth=()=>({languageCode:'',onAuthStateChanged(cb){setTimeout(()=>cb(null),0);}});");
 return route.fulfill({status:404,body:""});
});

(async()=>{
 // ---- A. not on a Firebase address (like the old GitHub address or a local test): nothing to see, nothing loaded ----
 {
  const reqs=[];
  const a=await openApp({before:async p=>{ p.on("request",r=>reqs.push(r.url())); }}); const p=a.page;
  await new Promise(r=>setTimeout(r,2200));   // longer than the quiet start-up delay
  const s=await p.evaluate(()=>({hidden:document.getElementById("acct").hidden,avail:window.wqAccount.available(),user:window.wqAccount.user()}));
  check("on an address that is not Firebase's, the person button stays hidden",s.hidden===true&&s.avail===false&&s.user===null,JSON.stringify(s));
  check("... and nothing at all is requested from Firebase",!reqs.some(u=>u.includes("/__/")),reqs.filter(u=>u.includes("/__/")).join());
  const hosts=await p.evaluate(()=>({
   yes:["slay-the-word.web.app","slay-the-word.firebaseapp.com"].map(h=>window.wqAccount.isFirebaseHost(h)),
   no:["localhost","yaelabramovich.github.io","evil-slay-the-word.web.app","slay-the-word.web.app.evil.com","slay-the-word.web.apps","other.web.app",""].map(h=>window.wqAccount.isFirebaseHost(h))}));
  check("only the two project addresses count as Firebase addresses (look-alikes do not)",hosts.yes.every(x=>x===true)&&hosts.no.every(x=>x===false),JSON.stringify(hosts));
  check("no page errors (not on a Firebase address)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- B. on a Firebase address, signed out: the whole sign-in story, with a pretend Firebase ----
 {
  const a=await openApp({script:fake()}); const p=a.page;
  check("the account helper becomes ready",await ready(p)===true);
  let b=await btn(p);
  check("on a Firebase address, once connected, the person button is shown ('התחברות'), not pulsing and not marked as signed in",b.hidden===false&&b.on===false&&b.wait===false&&b.label==="התחברות",JSON.stringify(b));
  check("nobody is signed in at the start, and there is no sign-in proof",await p.evaluate(()=>window.wqAccount.user())===null&&await p.evaluate(()=>window.wqAccount.getIdToken())===null);
  check("the password emails are asked to come in Hebrew",await p.evaluate(()=>window.firebase.auth().languageCode)==="he");

  await p.click("#acct");
  check("tapping the button opens the sign-in window",await waitView(p,"in"));
  const d=await p.evaluate(()=>{ const q=document.querySelector(".acctsheet .bkpanel"), e=document.getElementById("acEmail"), w=document.getElementById("acPw"); return {role:q.getAttribute("role"),modal:q.getAttribute("aria-modal"),title:document.getElementById("acT").textContent,emailType:e.type,emailAc:e.autocomplete,emailDir:e.dir,pwType:w.type,pwAc:w.autocomplete,pwDir:w.dir,focus:document.activeElement.id}; });
  check("the window is a proper dialog titled 'התחברות'",d.role==="dialog"&&d.modal==="true"&&d.title==="התחברות",JSON.stringify(d));
  check("the fields let the iPhone fill in the email and password (iCloud Keychain) and are written left-to-right",d.emailType==="email"&&d.emailAc==="email"&&d.emailDir==="ltr"&&d.pwType==="password"&&d.pwAc==="current-password"&&d.pwDir==="ltr",JSON.stringify(d));
  check("focus goes to the window title, so the iPhone keyboard does not pop up on its own",d.focus==="acT",d.focus);
  check("the window says that only the AI buttons need sign-in and that there is no sign-up here",(await txt(p)).includes("רק לכפתורי ה-AI")&&(await txt(p)).includes("אין הרשמה בתוך האפליקציה"));

  await p.click("#acClose");
  check("✕ closes the window and gives focus back to the person button",await viewOf(p)===null&&await p.evaluate(()=>document.activeElement.id)==="acct");
  await p.click("#acct"); await waitView(p,"in"); await p.keyboard.press("Escape");
  check("Escape closes the window",await viewOf(p)===null);
  await p.click("#acct"); await waitView(p,"in"); await p.mouse.click(5,5);
  check("tapping outside the window closes it",await viewOf(p)===null);

  await p.click("#acct"); await waitView(p,"in");
  await p.fill("#acPw","secret-pass"); await p.click("#acShow");
  check("'הצגה' shows the password",await p.evaluate(()=>document.getElementById("acPw").type)==="text"&&await p.textContent("#acShow")==="הסתרה");
  await p.click("#acShow");
  check("'הסתרה' hides it again",await p.evaluate(()=>document.getElementById("acPw").type)==="password"&&await p.textContent("#acShow")==="הצגה");

  await p.fill("#acEmail",""); await p.fill("#acPw",""); await p.click("#acGo");
  check("empty fields: a clear message, and Firebase is not even asked",(await txt(p)).includes("צריך להקליד אימייל וסיסמה")&&(await calls(p)).length===0);

  await p.fill("#acEmail","  mom@example.com "); await p.fill("#acPw","secret-pass"); await p.click("#acGo");
  const me=await waitView(p,"me"), t1=await txt(p);
  check("signing in shows 'my account' with the email",me&&t1.includes("mom@example.com")&&t1.includes("מחוברים כ"),t1.slice(0,120));
  check("Firebase got the trimmed email and the password, once",JSON.stringify(await calls(p))==='[["signIn","mom@example.com","secret-pass"]]',JSON.stringify(await calls(p)));
  check("'my account' says the sign-in survives closing the app, and that words and backups do not depend on it",t1.includes("אחרי סגירת האפליקציה")&&t1.includes("לא תלויים בה"));
  b=await btn(p);
  check("the person button now shows signed-in (purple ring + green dot) and says so for screen readers",b.on===true&&b.label==="החשבון שלי, מחוברים",JSON.stringify(b));
  check("the helper knows the user and can give the sign-in proof (for the AI server later)",JSON.stringify(await p.evaluate(()=>window.wqAccount.user()))==='{"email":"mom@example.com","uid":"u-mom@example.com"}'&&await p.evaluate(()=>window.wqAccount.getIdToken())==="tok-mom@example.com");
  const priv=await p.evaluate(()=>{ const bk=buildBackup(); const all=JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)]))); return {keysOk:Object.keys(bk.data).every(k=>k.startsWith("wq")),bkLeak:/mom@example|secret-pass|tok-/.test(JSON.stringify(bk)),lsLeak:/secret-pass|tok-/.test(all)}; });
  check("a backup holds no sign-in data, and the password is never stored on the device",priv.keysOk&&!priv.bkLeak&&!priv.lsLeak,JSON.stringify(priv));

  await p.click("#acOut");
  check("signing out: the window closes and the button goes back to normal",await noSheet(p)&&!(await btn(p)).on);
  check("Firebase was told to sign out",(await calls(p)).some(c=>c[0]==="signOut"));
  check("after signing out there is no user and no sign-in proof",await p.evaluate(()=>window.wqAccount.user())===null&&await p.evaluate(()=>window.wqAccount.getIdToken())===null);
  check("a short message says 'ההתנתקות הושלמה'",(await p.evaluate(()=>[...document.querySelectorAll(".toast")].map(x=>x.textContent).join()))==="ההתנתקות הושלמה");

  // every error has its own Hebrew message; the window stays open and keeps what was typed
  const table=[["auth/invalid-credential","לא נכונים"],["auth/wrong-password","לא נכונים"],["auth/user-not-found","לא נכונים"],["auth/invalid-login-credentials","לא נכונים"],["auth/invalid-email","לא תקינה"],["auth/too-many-requests","יותר מדי ניסיונות"],["auth/network-request-failed","אין חיבור"],["auth/user-disabled","חסום"],["auth/operation-not-allowed","עדיין לא הופעלה"],["auth/something-new","משהו השתבש"]];
  const bad=[];
  for(const [code,frag] of table){
   await p.evaluate(c=>{ window.__fa.fail={signIn:c}; },code);
   await p.click("#acct"); await waitView(p,"in");
   await p.fill("#acEmail","mom@example.com"); await p.fill("#acPw","pw-123"); await p.click("#acGo");
   await p.waitForSelector(".acctsheet .acmsg.err",{timeout:3000}).catch(()=>{});
   const t=await txt(p);
   const st=await p.evaluate(()=>{ const e=document.querySelector(".acctsheet .acmsg.err"); return {v:document.querySelector(".acctsheet").dataset.view,em:document.getElementById("acEmail").value,pw:document.getElementById("acPw").value,inv:document.getElementById("acPw").getAttribute("aria-invalid"),role:e?e.getAttribute("role"):null}; });
   if(!(t.includes(frag)&&st.v==="in"&&st.em==="mom@example.com"&&st.pw==="pw-123"&&st.role==="alert")) bad.push(code+" -> "+t.slice(0,90)+" "+JSON.stringify(st));
   if(code==="auth/invalid-credential"&&st.inv!=="true") bad.push("password field is not marked invalid");
   await p.keyboard.press("Escape");
  }
  check("every sign-in error has its own clear Hebrew message; the window stays open and keeps the email and password",bad.length===0,bad.join(" | "));
  await p.evaluate(()=>{ window.__fa.fail={}; window.__fa.calls.length=0; });

  // forgot password / first password
  await p.click("#acct"); await waitView(p,"in");
  await p.fill("#acEmail","dad@example.com"); await p.click("#acForgot");
  check("'שכחתי סיסמה' opens the first-password window with the typed email already filled in",await waitView(p,"first")&&await p.inputValue("#acEmail")==="dad@example.com");
  await p.click("#acGo");
  const sent=await waitView(p,"sent")&&await txt(p);
  check("sending asks Firebase for one password email, for that address",JSON.stringify((await calls(p)).filter(c=>c[0]==="reset"))==='[["reset","dad@example.com"]]',JSON.stringify(await calls(p)));
  check("then it says the email is on its way, with the three steps",!!sent&&sent.includes("dad@example.com")&&sent.includes("לפתוח את המייל")&&sent.includes("לבחור סיסמה")&&sent.includes("לחזור לאפליקציה"),String(sent).slice(0,100));
  check("it never says whether the address is known (the same answer for everybody)",!!sent&&sent.includes("אם האימייל")&&!/לא רשום|אין חשבון|לא נמצא/.test(sent));
  await p.click("#acAgain");
  check("'שליחה שוב' sends a second email",await p.waitForFunction(()=>window.__fa.calls.filter(c=>c[0]==="reset").length===2,null,{timeout:3000}).then(()=>true,()=>false));
  await p.click("#acBack");
  check("'חזרה להתחברות' goes back to sign-in",await waitView(p,"in"));
  await p.evaluate(()=>{ window.__fa.fail={reset:"auth/user-not-found"}; });
  await p.fill("#acEmail","nobody@example.com"); await p.click("#acForgot"); await p.click("#acGo");
  check("an unknown address gets the same 'sent' answer (nobody can use this to find out who has an account)",await waitView(p,"sent"));
  await p.click("#acBack"); await p.click("#acForgot");
  await p.evaluate(()=>{ window.__fa.fail={reset:"auth/invalid-email"}; });
  await p.fill("#acEmail","not-an-email"); await p.click("#acGo");
  check("a badly typed address shows an error on the same window",await waitView(p,"first")&&(await txt(p)).includes("לא תקינה"));
  await p.evaluate(()=>{ window.__fa.fail={}; window.__fa.calls.length=0; });
  await p.fill("#acEmail",""); await p.click("#acGo");
  check("an empty address: it asks for one, and Firebase is not asked",(await txt(p)).includes("צריך להקליד אימייל")&&(await calls(p)).length===0);
  await p.keyboard.press("Escape");
  check("no page errors (sign-in story)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- C. a session that is restored when the app opens ----
 {
  const a=await openApp({script:fake("mom@example.com")}); const p=a.page;
  await ready(p);
  const b=await btn(p);
  check("a restored session: the button shows signed-in without anything being opened",b.on===true&&b.label==="החשבון שלי, מחוברים",JSON.stringify(b));
  await p.click("#acct");
  check("tapping it opens 'my account' with the email, not the sign-in form",await waitView(p,"me")&&(await txt(p)).includes("mom@example.com"));
  await p.keyboard.press("Escape");
  await p.evaluate(()=>{ window.__fa.user=null; window.__fa.cb(null); });
  check("if the session ends somewhere else, the button goes back to normal",!(await btn(p)).on);
  check("no page errors (restored session)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- D. the REAL loader (with stand-ins for Firebase's files): what it asks for, when, and in which order ----
 {
  const reqs=[];
  const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;",before:async p=>{ p.on("request",r=>{ if(r.url().includes("/__/")) reqs.push(new URL(r.url()).pathname); }); await stub(p); }}); const p=a.page;
  const loaded=await p.waitForFunction(()=>window.__loaded&&window.__loaded.length===3,null,{timeout:6000}).then(()=>true,()=>false);
  const gap=loaded?await p.evaluate(()=>Math.round(window.__tInit-performance.getEntriesByType("navigation")[0].loadEventEnd)):null;
  check("connecting starts by itself right after the page has loaded: the config ran less than a second after the load event (no extra waiting)",loaded&&gap!==null&&gap<1000,String(gap));
  check("it asked for exactly the pinned library files and then the config, in this order",JSON.stringify(reqs)==='["/__/firebase/13.4.0/firebase-app-compat.js","/__/firebase/13.4.0/firebase-auth-compat.js","/__/firebase/init.js"]',JSON.stringify(reqs));
  check("the files ran in that order (the library first, then the config)",JSON.stringify(await p.evaluate(()=>window.__loaded))==='["app","auth","init"]');
  check("the helper is ready and nobody is signed in",await ready(p)===true&&await p.evaluate(()=>window.wqAccount.user())===null);
  await p.click("#acct");
  check("with the library loaded the window opens straight to sign-in, and loads nothing more",await waitView(p,"in")&&reqs.length===3,JSON.stringify(reqs));
  check("no page errors (real loader)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- E. no connection: a clear message, a retry, and the game itself keeps working ----
 {
  const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;",before:async p=>{ await p.route("**/__/**",r=>r.abort()); }}); const p=a.page;
  check("no connection: the connecting pulse stops by itself (it does not pulse forever)",await p.waitForFunction(()=>!document.getElementById("acct").classList.contains("wait"),null,{timeout:4000}).then(()=>true,()=>false));
  await p.click("#acct");
  const t=await waitView(p,"offline")&&await txt(p);
  check("no connection: the window says so in Hebrew, and that the game can still be played",!!t&&t.includes("אין חיבור")&&t.includes("אפשר להמשיך לשחק"),String(t).slice(0,100));
  await p.click("#acRetry");
  check("'נסו שוב' tries again (and fails again while there is still no connection)",await waitView(p,"offline"));
  await p.unroute("**/__/**"); await stub(p);
  await p.click("#acRetry");
  check("when the connection is back, 'נסו שוב' leads to the sign-in window",await waitView(p,"in"));
  await p.click("#acClose");
  await p.click("[data-tab=quiz]");
  check("the game itself works as usual",await p.evaluate(()=>document.getElementById("view").textContent.length>0));
  check("no page errors (no connection)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- G. the "connecting" signal on the person button (Firebase that never answers) ----
 {
  const a=await openApp({script:"window.WQ_ACCOUNT_SLOW_MS=900;"+fake(null,true)}); const p=a.page;
  let b=await btn(p);
  check("while it is connecting the person button pulses and says 'מתחבר…'",b.hidden===false&&b.wait===true&&b.label==="מתחבר…"&&b.on===false,JSON.stringify(b));
  await p.click("#acct");
  check("tapping it while it is still connecting shows the loading text",await waitView(p,"loading"));
  check("if Firebase never answers, the window gives up with the 'no connection' message after the waiting limit",await waitView(p,"offline"));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(1200);
  b=await btn(p);
  check("the pulse stops after the waiting limit (it never pulses forever) and the button is back to 'התחברות'",b.wait===false&&b.label==="התחברות"&&b.on===false,JSON.stringify(b));
  check("no page errors (connecting signal)",a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- H. the keyboard: the window stays inside the part of the screen the keyboard leaves free ----
 {
  const a=await openApp({script:keyboard+fake()}); const p=a.page;   // `keyboard` pretends the phone has a keyboard that can be opened: __kb(height)
  await ready(p);
  await p.click("#acct"); await waitView(p,"in");
  const geo=()=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"), q=s.querySelector(".bkpanel"), g=document.getElementById("acGo"), r=q.getBoundingClientRect(), gb=g.getBoundingClientRect(), cs=getComputedStyle(s); return {top:cs.top,bottom:cs.bottom,kb:s.classList.contains("kb"),panelTop:Math.round(r.top),panelBottom:Math.round(r.bottom),btnTop:Math.round(gb.top),btnBottom:Math.round(gb.bottom),inner:window.innerHeight,intro:getComputedStyle(s.querySelector(".bkin")).display}; });
  let g=await geo();
  check("no keyboard: the window sits at the bottom of the screen, as before",g.bottom==="0px"&&g.top==="0px"&&g.kb===false&&g.intro!=="none",JSON.stringify(g));
  await p.evaluate(()=>window.__kb(300));
  g=await geo();
  check("a 300px keyboard opens: the window ends right above it",g.bottom==="300px"&&g.panelBottom<=g.inner-300+1,JSON.stringify(g));
  check("... it stays on screen and the sign-in button is fully visible above the keyboard",g.panelTop>=0&&g.btnTop>=0&&g.btnBottom<=g.inner-300+1,JSON.stringify(g));
  check("... and the long explanation is hidden while the keyboard is open, to leave room for the fields",g.kb===true&&g.intro==="none",JSON.stringify(g));
  await p.evaluate(()=>window.__kb(600));
  await p.evaluate(()=>{ document.querySelector(".acctsheet .bkpanel").scrollTop=0; });
  await p.evaluate(()=>document.getElementById("acPw").focus({preventScroll:true})); await p.waitForTimeout(700);   // preventScroll: the browser does NOT scroll by itself here, as may be the case on an iPhone, so only our own code can bring the field into view
  const f=await p.evaluate(()=>{ const r=document.getElementById("acPw").getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),limit:window.innerHeight-600}; });
  check("with very little room (200px free), the password field starts out of view, and tapping it scrolls it into view above the keyboard",f.top>=0&&f.bottom<=f.limit+1,JSON.stringify(f));
  await p.evaluate(()=>{ window.__pan(40); window.__kb(300); });
  check("when the phone moves the visible area (here by 40px) the window follows it",(await geo()).top==="40px");
  await p.evaluate(()=>{ window.__pan(0); window.__kb(0); });
  g=await geo();
  check("keyboard closed again: back to normal",g.bottom==="0px"&&g.top==="0px"&&g.kb===false&&g.intro!=="none",JSON.stringify(g));
  await p.keyboard.press("Escape");
  await p.evaluate(()=>window.__kb(250));
  check("after the window is closed, keyboard changes are ignored (no window, no errors)",await viewOf(p)===null&&a.errors.length===0,a.errors.join("|"));
  await p.click("#acct"); await waitView(p,"in"); g=await geo();
  check("opening the window a second time after a keyboard change starts from the right place",g.bottom==="250px"&&g.kb===true,JSON.stringify(g));
  await a.close();
 }
 {
  const a=await openApp({script:"Object.defineProperty(window,'visualViewport',{value:undefined,configurable:true});"+fake()}); const p=a.page;
  await ready(p); await p.click("#acct");
  const ok=await waitView(p,"in"); await p.keyboard.press("Escape");
  check("a phone without the visual-viewport feature: the window still opens and closes, no errors",ok&&await viewOf(p)===null&&a.errors.length===0,a.errors.join("|"));
  await a.close();
 }

 // ---- J. requireSignIn: for things that need the person signed in (the "fill in a word" button) ----
 {
  const a=await openApp({script:fake("mom@example.com")}); const p=a.page; await ready(p);
  const u=await p.evaluate(()=>window.wqAccount.requireSignIn("a reason"));
  check("already signed in: requireSignIn answers at once with the user, and no window opens",JSON.stringify(u)==="{\"email\":\"mom@example.com\",\"uid\":\"u-mom@example.com\"}"&&await viewOf(p)===null,JSON.stringify(u));
  await a.close();
 }
 {
  const a=await openApp({script:fake()}); const p=a.page; await ready(p);
  await p.evaluate(()=>{ window.__rs="waiting"; window.wqAccount.requireSignIn("כדי להמשיך צריך להתחבר").then((x)=>{ window.__rs=x; }); });
  const t=await waitView(p,"in")&&await txt(p);
  check("not signed in: requireSignIn opens the sign-in window and shows the reason in place of the usual text",!!t&&t.includes("כדי להמשיך צריך להתחבר")&&!t.includes("רק לכפתורי ה-AI"),String(t).slice(0,80));
  check("... and keeps waiting (nothing is answered yet)",await p.evaluate(()=>window.__rs)==="waiting");
  await p.fill("#acEmail","mom@example.com"); await p.fill("#acPw","pw-1"); await p.click("#acGo");
  check("after signing in the window closes by itself and requireSignIn answers with the user",await noSheet(p)&&await p.waitForFunction(()=>window.__rs&&window.__rs.email==="mom@example.com",null,{timeout:6000}).then(()=>true,()=>false));
  await p.click("#acct"); await waitView(p,"me"); await p.click("#acOut"); await noSheet(p);
  await p.click("#acct"); await waitView(p,"in");
  check("without a reason the usual text comes back (the reason does not stick)",(await txt(p)).includes("רק לכפתורי ה-AI")&&!(await txt(p)).includes("כדי להמשיך צריך להתחבר"));
  await a.close();
 }
 {
  const a=await openApp({script:fake()}); const p=a.page; await ready(p);
  await p.evaluate(()=>{ window.__rs="waiting"; window.wqAccount.requireSignIn("why").then((x)=>{ window.__rs=x; }); });
  await waitView(p,"in"); await p.click("#acClose");
  check("closing the window without signing in answers null (the person said no)",await p.waitForFunction(()=>window.__rs===null,null,{timeout:6000}).then(()=>true,()=>false));
  check("... and the person can still sign in normally afterwards",(await p.evaluate(()=>window.wqAccount.requireSignIn.length))===1&&await p.click("#acct").then(()=>waitView(p,"in")));
  await a.close();
 }
 {
  const a=await openApp(); const p=a.page;
  const r=await p.evaluate(()=>window.wqAccount.requireSignIn("why"));
  check("on an address without sign-in (the old GitHub address) requireSignIn answers null at once, with no window",r===null&&await viewOf(p)===null);
  await a.close();
 }
 {
  const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;window.WQ_ACCOUNT_SLOW_MS=800;",before:async(p)=>{ await p.route("**/__/**",(r)=>r.abort()); }}); const p=a.page;
  const r=await p.evaluate(()=>window.wqAccount.requireSignIn("why").then(()=>"answered",()=>"rejected"));
  check("when Firebase cannot be reached requireSignIn is rejected (so the caller can say there is no connection), and no window opens",r==="rejected"&&await viewOf(p)===null);
  await a.close();
 }
 check("watchSheet is offered for other bottom windows, and it gives back a function that stops watching",await (async()=>{ const a=await openApp({script:keyboard+fake()}); const p=a.page; await ready(p); const ok=await p.evaluate(()=>{ const el=document.createElement("div"); document.body.appendChild(el); const stop=window.wqAccount.watchSheet(el); window.__kb(250); const during=el.style.getPropertyValue("--kb"); stop(); window.__kb(100); const after=el.style.getPropertyValue("--kb"); return {during,after,t:typeof stop}; }); await a.close(); return ok.during==="250px"&&ok.after==="250px"&&ok.t==="function"; })());

 // ---- F. the files ----
 {
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"), js=fs.readFileSync(path.join(root,"account.js"),"utf8");
  const vs=new Set([...html.matchAll(/(?:src|href)="[^"]+\?v=(\d+)"/g)].map(m=>m[1]));
  check("every file of index.html carries the same ?v= number",vs.size===1,[...vs].join());
  const order=[...html.matchAll(/<script src="([^"?]+)/g)].map(m=>m[1]);
  check("account.js is loaded after common.js (it uses its helpers)",order.includes("account.js")&&order.indexOf("account.js")>order.indexOf("common.js"),order.join());
  check("index.html has the person button, hidden until the page decides it may be shown",/<button id="acct"[^>]*\bhidden\b/.test(html)&&/<button id="acct"[^>]*aria-label="התחברות"/.test(html));
  check("account.js holds no key, token or password",!/AIza|sk-ant|ya29\.|-----BEGIN|apiKey/.test(js));
  check("only the two project addresses may show the button",/const HOSTS=\["slay-the-word\.web\.app","slay-the-word\.firebaseapp\.com"\]/.test(js));
  check("the Firebase library version is pinned (never 'latest')",/\/__\/firebase\/13\.4\.0\//.test(js)&&!/latest/.test(js));
  const {referencedFiles}=require("../scripts/stage-site");
  check("the staging script publishes account.js",referencedFiles(root).includes("account.js"));
 }
 done();
})();
