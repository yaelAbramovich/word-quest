const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const viewOf=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.dataset.view:null; });
const waitView=async(p,v)=>{ try{ await p.waitForFunction(v=>{ const s=document.querySelector(".acctsheet"); return !!s&&s.dataset.view===v; },v,{timeout:4000}); return true; }catch(e){ return false; } };
const calls=p=>p.evaluate(()=>window.__fa.calls);
const txt=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.textContent.replace(/\s+/g," "):""; });
const btn=p=>p.evaluate(()=>{ const b=document.getElementById("acct"); return {hidden:b.hidden,on:b.classList.contains("on"),label:b.getAttribute("aria-label")}; });
const ready=p=>p.evaluate(()=>window.wqAccount.ready());
const noSheet=p=>p.waitForFunction(()=>!document.querySelector(".acctsheet"),null,{timeout:3000}).then(()=>true,()=>false);

// stands in for Firebase's own files (used where the REAL loader is tested)
const stub=p=>p.route("**/__/**",route=>{
 const u=route.request().url(), js=body=>route.fulfill({status:200,contentType:"text/javascript",body});
 if(u.endsWith("firebase-app-compat.js")) return js("window.__loaded=['app'];window.firebase={apps:[]};");
 if(u.endsWith("firebase-auth-compat.js")) return js("window.__loaded.push('auth');");
 if(u.endsWith("/__/firebase/init.js")) return js("window.__loaded.push('init');window.firebase.apps=[{}];window.firebase.auth=()=>({languageCode:'',onAuthStateChanged(cb){setTimeout(()=>cb(null),0);}});");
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
  check("on a Firebase address the person button is shown ('התחברות') and not marked as signed in",b.hidden===false&&b.on===false&&b.label==="התחברות",JSON.stringify(b));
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
  check("a short message says 'התנתקת'",(await p.evaluate(()=>[...document.querySelectorAll(".toast")].map(x=>x.textContent).join()))==="התנתקת");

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
  check("right after the game has loaded nothing has been requested from Firebase yet (the game comes first)",reqs.length===0,reqs.join());
  check("about a second and a half later the quiet start-up loads it by itself",await p.waitForFunction(()=>window.__loaded&&window.__loaded.length===3,null,{timeout:6000}).then(()=>true,()=>false),reqs.join());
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
