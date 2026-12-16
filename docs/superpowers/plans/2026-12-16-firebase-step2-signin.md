# Firebase Step 2: In-app Sign-in Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On `https://slay-the-word.web.app`, a person can sign in with email + password inside the app (also as an iPhone Home-Screen app), stay signed in, sign out, and set or reset their password by email. The game itself still needs no sign-in, and it is unchanged on every address.

**Architecture:** One new classic script, `account.js` (no build step). It adds a 👤 button to the header that exists only on the two project addresses. Firebase's library (pinned version 13.4.0, "compat" build) and the project config are loaded from Firebase Hosting's built-in `/__/firebase/` addresses about 1.5 seconds after the page has loaded, so no key and no library file is stored in this repo. The sign-in window reuses the existing `.bksheet` / `.bkpanel` window styles. `window.wqAccount` (`available`, `isFirebaseHost`, `open`, `ready`, `user`, `getIdToken`) is what the later AI steps (3–5) will use.

**Tech Stack:** plain JavaScript, Firebase Authentication from Hosting's built-in addresses, Node + Playwright Chromium tests (no new packages).

**Spec:** the roadmap `docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md` (Step 2), the approved screens (private page, https://claude.ai/artifact/QAw4ewrH77Lv4CoVSv2JZ1) and the design the user approved in chat on 2026-12-16 (summarised below).

## Global Constraints

- **Branch:** `firebase-signin`, created from `main` (at `2b35b8e`). Never merge, never push `main` unless the user says so (Task 8). **Deploy (publish to the public site) only after the user's explicit "yes"** (Task 6).
- **Nothing secret** in chat, files or commits: no API key, token or password. The Firebase web config is never copied into the repo; it is loaded at run time from `/__/firebase/init.js`. The user never pastes passwords into chat.
- **The game never waits for sign-in.** On any address other than `slay-the-word.web.app` and `slay-the-word.firebaseapp.com` (for example `yaelabramovich.github.io` or `localhost`) the 👤 button stays hidden and nothing is requested from `/__/`.
- **Library:** pinned to `13.4.0`, the compat build, from `/__/firebase/13.4.0/` (never "latest").
- **Backups are untouched:** a backup holds only `wq*` keys, and our code stores no password, email or token on the device.
- **Hebrew texts** are copied exactly from the code blocks below (right-to-left; plural or infinitive forms, no gendered forms). Input fields are 16px (so iPhone Safari does not zoom in) and carry the `autocomplete` attributes given (iCloud Keychain).
- **Version:** all 12 `?v=` numbers in `index.html` go from `57` to `58`.
- **No new npm packages, no build step.** Tests run with Playwright from `/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules` (Chromium only; there is no WebKit locally).
- **Commit messages** end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Reports to the user** are in simple English. Use "they/them" for the user.
- **Scratch folder** (outside the repo, for throw-away files and the two live-check scripts, which are never committed): `S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad`. The two scripts already exist there. If the folder is gone, make a new folder outside the repo and recreate them from the code blocks in Tasks 6 and 8.

## What the user approved (2026-12-16)

- **Approach A:** Firebase's own built-in addresses (no key in the repo, no copied library). The 👤 button exists only on the two Firebase addresses.
- **Six screens** (see the private page): game with the new 👤 button; sign-in window; wrong password; first password / forgot; email sent; signed in ("my account", with sign-out).
- **Quiet start-up:** the library is cached by Firebase for a year, so it is loaded in the background 1.5 s after the page has loaded; the 👤 dot is therefore always right.
- **Two extra small states** that are not drawn: "טוען את ההתחברות…" while connecting, and "אין חיבור…" with "נסו שוב" when Firebase cannot be reached (the game keeps working).
- **Privacy:** the same answer for a wrong email and a wrong password; the same "sent" answer for a known and an unknown email.
- **Not in Step 2:** the AI buttons, billing, storing words in Firebase. "Signed in" only shows the email and a sign-out button.
- **Red light on iPhone:** sign-in lost right after a swipe-away or by the next morning = stop. Lost only after many days = yellow (keep going, make signing in again easy).

## File structure

| File | Change | Responsibility |
|---|---|---|
| `account.js` | create | the 👤 button logic, the sign-in window, the Firebase connection, `window.wqAccount` |
| `index.html` | modify | the hidden 👤 button, the `account.js` script line, `?v=58` |
| `style.css` | modify | the button's signed-in look and the window's form styles (appended at the end) |
| `tests/helpers.js` | modify | `openApp` accepts `script` (runs before the page's scripts) and `before` (runs before loading) |
| `tests/fake-firebase.js` | create | a pretend Firebase Auth for the tests |
| `tests/account.test.js` | create | all the checks for Step 2 |
| `README.md` | modify | a Hebrew section about sign-in |
| `docs/superpowers/plans/2026-12-16-firebase-step2-signin.md` | this plan | |

---

### Task 1: Test support and the tests (they must fail first)

**Files:**
- Modify: `tests/helpers.js`
- Create: `tests/fake-firebase.js`, `tests/account.test.js`

**Interfaces:**
- Produces: `openApp({script, before})`; `require("./fake-firebase").fake(signedInAs?)` returns a string for `script`. The fake steers through `window.__fa` (`user`, `calls`, `fail`, `cb`).
- Consumes: the existing `tests/helpers.js` (`openApp`, `check`, `done`).

- [ ] **Step 1: Be on the branch** (it already exists and holds this plan as its first commit)

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout firebase-signin
git status -sb          # expect exactly: ## firebase-signin   (nothing else)
git log --oneline -2    # expect: the plan commit, then 2b35b8e (main)
```

- [ ] **Step 2: Let `openApp` take two extra options**

In `tests/helpers.js`, replace the line `await page.goto(srv.url);` with these three lines (the first two are new):

```js
 if(plan.script) await page.addInitScript(plan.script);   // extra code that runs before the page's own scripts (for example a fake Firebase)
 if(plan.before) await plan.before(page);                 // for example: register request listeners or routes before the page loads
 await page.goto(srv.url);
```

- [ ] **Step 3: Create `tests/fake-firebase.js`**

```js
"use strict";
// A pretend Firebase Auth for the tests, so the sign-in screens can be tested without the internet and without a real account.
// It runs before the page's own scripts (page.addInitScript). Tests steer it through window.__fa:
//   __fa.user   the signed-in user (or null)      __fa.calls   what the page asked for, in order
//   __fa.fail   { signIn|reset|signOut: "auth/some-code" } makes that call fail with that code
// fake("mom@example.com") starts with that person already signed in (like a restored session); fake() starts signed out.
const BODY=`
(function(){
 window.WQ_ACCOUNT_FORCE=true;
 const mk=e=>({email:e,uid:"u-"+e,getIdToken:()=>Promise.resolve("tok-"+e)});
 const fa=window.__fa={user:window.__faUser?mk(window.__faUser):null,calls:[],fail:{},cb:null};
 const fire=()=>{ if(fa.cb) fa.cb(fa.user); };
 const failed=name=>fa.fail[name]?Promise.reject({code:fa.fail[name]}):null;
 const auth={
  languageCode:"",
  onAuthStateChanged(cb){ fa.cb=cb; setTimeout(fire,0); return ()=>{}; },
  signInWithEmailAndPassword(e,p){ fa.calls.push(["signIn",e,p]); const f=failed("signIn"); if(f) return f; fa.user=mk(e); setTimeout(fire,0); return Promise.resolve({user:fa.user}); },
  sendPasswordResetEmail(e){ fa.calls.push(["reset",e]); return failed("reset")||Promise.resolve(); },
  signOut(){ fa.calls.push(["signOut"]); const f=failed("signOut"); if(f) return f; fa.user=null; setTimeout(fire,0); return Promise.resolve(); }
 };
 Object.defineProperty(auth,"currentUser",{get:()=>fa.user});
 window.firebase={apps:[{}],auth:()=>auth};
})();`;
const fake=signedInAs=>(signedInAs?`window.__faUser=${JSON.stringify(signedInAs)};`:"")+BODY;
module.exports={fake};
```

- [ ] **Step 4: Create `tests/account.test.js`**

```js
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
```

- [ ] **Step 5: Run it and see it fail for the right reason**

```bash
node --check tests/helpers.js && node --check tests/fake-firebase.js && node --check tests/account.test.js && echo "syntax ok"
node tests/account.test.js; echo "exit code: $?"
```

Expected: `syntax ok`, then the test stops with an error (the person button and `account.js` do not exist yet, for example `TypeError: Cannot read properties of null`) and `exit code: 1`. A syntax error in the test files themselves is NOT the right reason: fix those first.

- [ ] **Step 6: Commit**

```bash
git add tests/helpers.js tests/fake-firebase.js tests/account.test.js
git commit -m "Tests first: sign-in window, errors, forgot password, restored session, loader, offline (they fail until account.js exists)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Make the tests pass (account.js, the button, the styles)

**Files:**
- Create: `account.js`
- Modify: `index.html`, `style.css`

**Interfaces:**
- Produces: `window.wqAccount = {available(), isFirebaseHost(host), open(), ready(): Promise<boolean>, user(): {email, uid}|null, getIdToken(): Promise<string|null>}`; the button `#acct`; the window `.bksheet.acctsheet` whose `dataset.view` is one of `loading`, `offline`, `in`, `first`, `sent`, `me`; ids `acT acClose acEmail acPw acShow acGo acForgot acBack acAgain acOut acRetry acForm`.
- Consumes: `$`, `escHtml`, `toast` from `common.js`; `.bksheet`, `.bkpanel`, `.bkin`, `.primary` from `style.css`.

- [ ] **Step 1: Create `account.js`** (the whole file, exactly)

```js
"use strict";
// Sign-in (Firebase Authentication, email + password). It exists only on the two Firebase addresses and the game never waits for it.
// Firebase's own files come from the built-in /__/firebase/ addresses of the Firebase site, so no key or library is stored in this repo.
// Needs common.js: $, escHtml, toast. The only global it adds is window.wqAccount.
(function(){
 const HOSTS=["slay-the-word.web.app","slay-the-word.firebaseapp.com"];
 const LIB="/__/firebase/13.4.0/";
 const isFirebaseHost=h=>HOSTS.includes(h);
 const available=()=>window.WQ_ACCOUNT_FORCE===true||isFirebaseHost(location.hostname);   // WQ_ACCOUNT_FORCE: tests only

 let auth=null, user=null, connecting=null, sheet=null;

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
     user=u||null; paint();
     if(sheet&&sheet.dataset.view==="me"&&!user) show("in");
     ok();
    });
   })).catch(x=>{ connecting=null; throw x; });
  }
  return connecting;
 }

 // ---- the person button in the header ----
 function paint(){
  const b=document.getElementById("acct"); if(!b) return;
  b.classList.toggle("on",!!user);
  b.setAttribute("aria-label",user?"החשבון שלי, מחוברים":"התחברות");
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
 function close(){
  if(sheet){ sheet.remove(); sheet=null; }
  const b=document.getElementById("acct"); if(b) b.focus();
 }
 function open(){
  if(!available()||sheet) return;
  sheet=document.createElement("div"); sheet.className="bksheet acctsheet";
  sheet.onclick=e=>{ if(e.target===sheet) close(); };
  sheet.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });
  document.body.appendChild(sheet);
  enter();
 }
 // show the right screen once Firebase is connected (or say that it could not be reached)
 function enter(){
  show("loading");
  const slow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),12000));
  Promise.race([connect(),slow]).then(()=>{ if(sheet) show(user?"me":"in"); },()=>{ if(sheet) show("offline"); });
 }
 function show(view,d){
  if(!sheet) return;
  d=d||{};
  const email=d.email||"", err=d.err||"";
  let title="התחברות", body="";
  if(view==="loading") body=`<p class="bkin" role="status">טוען את ההתחברות…</p>`;
  if(view==="offline") body=`${msg("err","אין חיבור, או שההתחברות לא נטענה. אפשר להמשיך לשחק, ולנסות שוב אחר כך.")}<button type="button" class="primary" id="acRetry">נסו שוב</button>`;
  if(view==="in") body=`<p class="bkin">התחברות נדרשת רק לכפתורי ה-AI שיגיעו בהמשך. המשחק עצמו נשאר פתוח לכולם, בלי התחברות.</p>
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
  if(view==="me"){ title="החשבון שלי"; body=`<div class="acwho"><span class="acav">👤</span><div><div class="bkin">מחוברים כ:</div><div class="acmail" dir="ltr">${escHtml(user&&user.email||"")}</div></div></div>
   ${msg("ok","✓ ההתחברות פעילה. כפתורי ה-AI יופיעו בשלבים הבאים.")}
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
   user=(cred&&cred.user)||auth.currentUser; paint(); show("me");
  }catch(x){ show("in",{email,pw,err:errText(x)}); }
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
  available, isFirebaseHost, open,
  ready:()=>connect().then(()=>true,()=>false),
  user:()=>user?{email:user.email||"",uid:user.uid}:null,
  getIdToken:()=>user?user.getIdToken():Promise.resolve(null)   // the sign-in proof the AI server will check (Step 3)
 };
 const b=document.getElementById("acct");
 if(b&&available()){
  b.hidden=false; b.onclick=open;
  // load Firebase quietly a moment after the game is drawn, so the button always shows the right state
  const warm=()=>setTimeout(()=>connect().catch(()=>{}),1500);
  document.readyState==="complete"?warm():window.addEventListener("load",warm);
 }
})();
```

- [ ] **Step 2: `index.html`: the button, the script line, the version**

(a) In the header, add the 👤 button right after the sound button:

```html
      <button id="mute" class="mute" aria-label="השתקה">🔊</button>
      <button id="acct" class="mute acct" aria-label="התחברות" hidden>👤</button>
```

(b) After the `addwords.js` script line, add:

```html
<script src="account.js?v=58"></script>
```

(c) Change every version number:

```bash
sed -i '' 's/?v=57/?v=58/g' index.html
grep -o 'v=58' index.html | wc -l      # expect 12
grep -c 'v=57' index.html              # expect 0
```

- [ ] **Step 3: Append the styles to the END of `style.css`**

```css
/* sign-in (account.js) */
.acct{position:relative}
.acct.on{box-shadow:0 0 0 2px var(--purple),0 3px 12px #20203b0b}
.acct.on::after{content:"";position:absolute;top:-5px;inset-inline-end:-5px;width:11px;height:11px;border-radius:50%;background:var(--green);border:2px solid var(--bg)}
.achead{display:flex;align-items:center;justify-content:space-between;gap:10px}.achead h3{outline:0}
.bkpanel button.acx{width:44px;height:44px;padding:0;font-size:16px;flex:none;border-radius:14px}
.acform label{display:block;font-size:13px;font-weight:700;margin:12px 0 5px}
.acform input{display:block;width:100%;box-sizing:border-box;font-size:16px;font-family:inherit;border:2px solid #e3e3ee;border-radius:11px;padding:11px 12px;background:#fff;color:var(--dark)}
.acform input.bad{border-color:#b3303b}
.acform input::placeholder{color:var(--muted)}
.acpw{position:relative}.acpw input{padding-left:72px}
.bkpanel .acpw button.acshow{position:absolute;left:4px;top:4px;bottom:4px;width:auto;padding:0 12px;font-size:13px;border-radius:8px}
.acform .primary{margin-top:16px}
.bkpanel button.aclink{background:transparent;color:var(--purple);font-size:14px;margin-top:2px}
.acmsg{margin:10px 0 0;padding:10px 12px;border-radius:10px;font-size:14px;line-height:1.5;font-weight:600}
.acmsg.err{background:#fdecee;color:#b3303b}.acmsg.ok{background:#e6f6ee;color:#17794b}
.acnote{font-size:13px}
.acsteps{margin:12px 0 0;padding-inline-start:22px;font-size:14px;line-height:1.6}.acsteps li{margin:3px 0}
.acwho{display:flex;align-items:center;gap:12px;margin:10px 0 0;padding:12px;border:2px solid #e3e3ee;border-radius:14px}
.acav{width:44px;height:44px;border-radius:50%;background:#efecff;display:flex;align-items:center;justify-content:center;font-size:20px;flex:none}
.acmail{font-size:16px;font-weight:700;overflow-wrap:anywhere}
.bkpanel .primary+button,.bkpanel .acsteps~.primary{margin-top:16px}
.bkpanel .acsteps~button#acAgain{margin-top:8px}
.bkpanel #acOut{margin-top:16px}
```

- [ ] **Step 4: Run the new tests: all must pass**

```bash
node tests/account.test.js | tail -5
node tests/account.test.js | grep -c "^PASS"      # expect 63
node tests/account.test.js | grep -c "^FAIL"      # expect 0
```

Expected: `ALL PASS`. Run the first command twice; the result must be the same both times (no flaky check).

- [ ] **Step 5: Prove the tests can fail (break it on purpose, then restore)**

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
cp account.js $S/account.good.js
# Break 1: 'localhost' counts as a Firebase address -> 4 checks must FAIL
sed -i '' 's|const HOSTS=\["slay-the-word.web.app","slay-the-word.firebaseapp.com"\]|const HOSTS=["slay-the-word.web.app","slay-the-word.firebaseapp.com","localhost"]|' account.js
node tests/account.test.js | grep -E "^FAIL|FAILED"; cp $S/account.good.js account.js
# Break 2: an unknown email gets an error instead of the same 'sent' answer -> 1 check must FAIL
sed -i '' 's|if(x&&x.code==="auth/user-not-found"){|if(false){|' account.js
node tests/account.test.js | grep -E "^FAIL|FAILED"; cp $S/account.good.js account.js
# Break 3: the password is saved on the device -> 1 check must FAIL
sed -i '' 's|const cred=await auth.signInWithEmailAndPassword(email,pw);|const cred=await auth.signInWithEmailAndPassword(email,pw); localStorage.setItem("wqPw",pw);|' account.js
node tests/account.test.js | grep -E "^FAIL|FAILED"; cp $S/account.good.js account.js
diff -q $S/account.good.js account.js && echo "restored"
```

Expected: "4 FAILED", "1 FAILED", "1 FAILED", then `restored`. If a break is NOT caught, the test is too weak: report it, do not continue.

- [ ] **Step 6: Neighbour tests**

```bash
for t in stage-site firebase-config backup-core backup-merge backup-ui; do node tests/$t.test.js | tail -1; done
```

Expected: `ALL PASS` five times.

- [ ] **Step 7: Commit**

```bash
git add account.js index.html style.css
git commit -m "Sign-in: the person button and window (email + password) on the Firebase addresses only

Firebase's library and config come from Hosting's built-in /__/firebase/ addresses (pinned 13.4.0), loaded quietly after the game.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: README, the staging list, and the whole suite

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add this section to `README.md`, right after the section "## אחסון ב-Firebase"**

```markdown
## התחברות (Firebase Authentication)

כפתור 👤 בכותרת מאפשר להתחבר עם אימייל וסיסמה. הוא מופיע רק בכתובות של Firebase (`slay-the-word.web.app` ו-`slay-the-word.firebaseapp.com`). בכתובת הישנה של GitHub הוא מוסתר, והמשחק עצמו אף פעם לא דורש התחברות.

- הקוד ב-`account.js`. ספריית Firebase (גרסה 13.4.0) וההגדרות של הפרויקט נטענות מהכתובות המובנות של Firebase Hosting (`/__/firebase/`), ולכן אין בקוד שום מפתח.
- אין הרשמה בתוך האפליקציה. מוסיפים אימייל ב-Firebase Console (Authentication, Users, Add user), ובעל החשבון בוחר סיסמה דרך "שכחתי סיסמה / אין לי סיסמה עדיין".
- גיבויים לא כוללים שום מידע על ההתחברות.
- הבדיקות: `node tests/account.test.js` (עם Firebase מדומה). בדיקה חיה אחרי פרסום נעשית בלי סיסמה, עם אימייל בדוי.
```

- [ ] **Step 2: The staging script now lists `account.js`**

```bash
node scripts/stage-site.js
```

Expected: `18 files staged in dist/:` and the list contains `account.js`. `git status -sb` must still show only `README.md` as changed (`dist/` is ignored).

- [ ] **Step 3: Run the whole suite** (it takes about 3 minutes: run it in the background and read the log when it ends)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node tests/run.js > $S/step2-suite.log 2>&1; echo "exit $?" >> $S/step2-suite.log
tail -4 $S/step2-suite.log
echo "PASS lines: $(grep -c '^PASS' $S/step2-suite.log)   FAIL lines: $(grep -c '^FAIL' $S/step2-suite.log)"
```

Expected: `ALL TEST FILES PASS`, `exit 0`, 0 FAIL lines. The earlier suite had 429 PASS lines in 30 files; now there are 31 files and 492 PASS lines (429 + 63). A "wait finished" message proves nothing: read the log.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "README: sign-in (what it is, where it shows, how accounts are added)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Show the user the result (before anything is published)

This task is done by the controller, not a subagent.

- [ ] **Step 1:** `git log --oneline -6` and `git diff --stat main..firebase-signin` on the branch. Check that only the files in the table above changed, and that `account.js` has no key, token or password (the test checks `AIza`, `sk-ant`, `ya29.`, `-----BEGIN` and `apiKey`).
- [ ] **Step 2:** Tell the user, in simple English: what was built, that all tests pass, and that nothing is published yet. Ask whether to go on to the Firebase console steps (Task 5).

---

### Task 5: Firebase console settings (the user does this; the controller guides click by click)

The sign-in cannot work until Email/Password is switched on. Open `https://console.firebase.google.com/project/slay-the-word/authentication`. Google sometimes renames labels, so confirm each screen with the user and adapt. Never ask for, or accept, a password in chat.

- [ ] **Step 1: Authentication, "Get started"** (if it is shown). If it offers to upgrade to "Identity Platform": do not upgrade.
- [ ] **Step 2: Sign-in method, Email/Password, Enable.** Switch on only the first switch ("Email/Password"). Leave "Email link (passwordless sign-in)" OFF. Save.
- [ ] **Step 3: Settings, "User actions": turn off "Enable create (sign-up)"** so strangers cannot make accounts. If this box is not there, tell the controller: the AI server in Step 3 will check an allowed list instead.
- [ ] **Step 4: Users, "Add user":** the user's own email, and a long random temporary password that they do not need to remember (they will set their real password with "שכחתי סיסמה" in the app). The same for each family member, later.
- [ ] **Step 5 (optional): Templates, "Password reset"**: set the language to Hebrew (the app already asks for Hebrew emails) and, if wanted, the sender name.
- [ ] **Step 6:** The user says "done", or describes what they see if a step differs.

---

### Task 6: Deploy and check it live (only after the user's explicit "yes, deploy")

**Do not run any step of this task before the user says yes to publishing.** Before asking, show the user what will be published: the list from `node scripts/stage-site.js` (18 files).

- [ ] **Step 1: Stage and publish**

```bash
cd /Users/yael_a/codeProjects/word-quest
git status -sb                                  # expect: ## firebase-signin (clean)
node scripts/stage-site.js
npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word
```

Expected: `Deploy complete!` and the address `https://slay-the-word.web.app`. (If the login has expired, the user logs in again in their own Terminal: `npx --yes firebase-tools@15.36.0 login`.)

- [ ] **Step 2: Save this check script outside the repo** as `$S/check-live-auth.js` (it is not committed; the file already exists there, so only recreate it if it is missing):

```js
// Checks the LIVE Firebase site after a deploy, with the REAL Firebase library. It needs no password and no real account:
// it signs in with a made-up address, which must be answered with "wrong email or password" (that proves the library loads,
// the project answers, and Email/Password sign-in is switched on in the Firebase console).
// Usage: node check-live-auth.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
const {chromium}=require("/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules/playwright");
const fs=require("fs"), path=require("path");
const URL=process.argv[2], repo=process.argv[3];
const out=[]; const say=(ok,m)=>out.push((ok?"OK   ":"FAIL ")+m);
const FAKE_EMAIL="no-such-person-check@example.com", FAKE_PW="not-a-real-password-123";
(async()=>{
 // 1. what the live site serves is exactly what the repo says (everything index.html loads)
 const html=fs.readFileSync(path.join(repo,"index.html"),"utf8");
 const refs=[...html.matchAll(/(?:src|href)="([^"#?]+)(?:\?[^"#]*)?"/g)].map(m=>m[1]).filter(f=>!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(f));
 const files=[...new Set(["index.html",...refs])];
 let same=0; const diff=[];
 for(const f of files){
  const r=await fetch(URL+f+"?cb="+Date.now()), body=Buffer.from(await r.arrayBuffer());
  if(r.status===200&&body.equals(fs.readFileSync(path.join(repo,f)))) same++; else diff.push(f+" ("+r.status+")");
 }
 say(diff.length===0,`${same}/${files.length} files on the live site are identical to the repo`+(diff.length?" (different: "+diff.join(", ")+")":""));
 say(files.includes("account.js"),"account.js is one of the live files");

 // 2. Firebase's own files exist at the built-in addresses
 for(const p of ["__/firebase/13.4.0/firebase-app-compat.js","__/firebase/13.4.0/firebase-auth-compat.js","__/firebase/init.js"]){
  const r=await fetch(URL+p); say(r.status===200,`/${p} answers ${r.status}`);
 }

 // 3. the real thing in a real (headless) browser
 const browser=await chromium.launch(), ctx=await browser.newContext({viewport:{width:390,height:800}}), page=await ctx.newPage();
 const errors=[], reqs=[], failed=[];
 page.on("pageerror",e=>errors.push(e.message));
 // the browser logs every failed request as "Failed to load resource"; those are judged below, by their address (a wrong login is a normal 400)
 page.on("console",m=>{ if(m.type()==="error"&&!/Failed to load resource/.test(m.text())) errors.push("console: "+m.text()); });
 page.on("response",r=>{ if(r.status()>=400){ const u=new globalThis.URL(r.url()); failed.push(r.status()+" "+u.host+u.pathname); } });
 page.on("request",r=>{ if(r.url().includes("/__/")) reqs.push(new globalThis.URL(r.url()).pathname); });
 await page.goto(URL,{waitUntil:"networkidle"});
 const tabs=await page.evaluate(()=>({words:words.length,btn:{hidden:document.getElementById("acct").hidden,on:document.getElementById("acct").classList.contains("on")}}));
 say(tabs.btn.hidden===false&&tabs.btn.on===false,"the person button is shown, and nobody is signed in (a fresh browser)");
 say(await page.evaluate(()=>window.wqAccount.ready())===true,"the real Firebase library loaded and reported who is signed in (nobody)");
 say(await page.evaluate(()=>!document.getElementById("acct").classList.contains("wait")),"the connecting pulse has stopped once connected");
 say(reqs.some(r=>r.endsWith("firebase-auth-compat.js"))&&reqs.includes("/__/firebase/init.js"),"the library and the project config were requested: "+reqs.join(", "));
 say(await page.evaluate(()=>window.firebase.auth().languageCode)==="he","password emails are set to Hebrew");

 await page.click("#acct");
 await page.waitForSelector(".acctsheet[data-view=in]",{timeout:8000});
 await page.fill("#acEmail",FAKE_EMAIL); await page.fill("#acPw",FAKE_PW); await page.click("#acGo");
 await page.waitForSelector(".acctsheet .acmsg.err",{timeout:15000});
 const t=await page.textContent(".acctsheet .acmsg.err");
 say(t.includes("לא נכונים"),"a made-up account is answered with 'wrong email or password' (the project answers and Email/Password is on): "+t.trim().slice(0,60));
 say(!t.includes("עדיין לא הופעלה"),"Email/Password sign-in is switched on in the Firebase console");

 await page.click("#acForgot");
 await page.waitForSelector(".acctsheet[data-view=first]");
 await page.click("#acGo");
 const sent=await page.waitForSelector(".acctsheet[data-view=sent]",{timeout:15000}).then(()=>true,()=>false);
 say(sent,"'forgot password' with a made-up address ends on the 'email sent' screen (and no email can go anywhere)");
 await page.keyboard.press("Escape");
 for(const tab of ["crossword","wordsearch","hangman","quiz","cards","addwords"]){ await page.click(`[data-tab=${tab}]`); await page.waitForTimeout(150); }
 say(errors.length===0,"no page errors and no console errors, and all 6 game tabs open"+(errors.length?": "+errors.join(" | "):""));
 say(failed.length===1&&failed[0]==="400 identitytoolkit.googleapis.com/v1/accounts:signInWithPassword","the only failed request on the whole page is the one expected 400: Firebase refusing the made-up login (found: "+(failed.join(", ")||"none")+")");
 await browser.close();
 console.log(out.join("\n")); process.exit(out.some(x=>x.startsWith("FAIL"))?1:0);
})().catch(e=>{ console.error("script error:",e.message); process.exit(2); });
```

- [ ] **Step 3: Run it**

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node $S/check-live-auth.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
```

Expected: every line starts with `OK`. If the line about Email/Password says it is not switched on, Task 5 Step 2 is missing: go back to it. Any other FAIL: stop and report, do not guess.

- [ ] **Step 4: Report to the user** in simple English (what passed), then give them the iPhone checklist (Task 7).

**Undo, if ever needed:** `git checkout main && node scripts/stage-site.js && npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word` puts the site back to the version without sign-in.

---

### Task 7: The iPhone red-light test (the user does it; the controller helps)

Ask the user to answer each step yes or no. Any "No": stop and ask exactly what they see. The old address keeps working throughout.

- [ ] **Step 1:** Open the Home-Screen app (the one for `slay-the-word.web.app`). Close it completely and open it again once, so it loads the new version. Is there a 👤 button next to 🔊?
- [ ] **Step 2:** Tap 👤. Does the sign-in window open, with the email field and the password field, and no keyboard popping up by itself?
- [ ] **Step 3:** Tap "שכחתי סיסמה / אין לי סיסמה עדיין", type your email, send. Does "המייל נשלח" appear? Does the email arrive (also check the spam folder)? Open the link, choose a password in the page that opens, then go back to the app.
- [ ] **Step 4:** Sign in with email and password. Does the iPhone offer to save the password? Does the window show "החשבון שלי" with your email? Does the 👤 button have a purple ring and a green dot?
- [ ] **Step 5 (the key test):** Swipe the app away completely. Wait a minute. Open it again from the icon. Is the 👤 button still marked as signed in, without typing anything?
- [ ] **Step 6 (the key test, next morning):** Is it still signed in?
- [ ] **Step 7:** Press "התנתקות". Does the mark go away? Sign in again: does it work?
- [ ] **Step 8:** Are all your words still there? (The app shows no score or streak; do not look for one.) Does a crossword round work? Does "📤 שמירת גיבוי" still save a backup?
- [ ] **Step 9:** While typing in the fields, are the fields and the button still visible above the keyboard?

**Decision:** Step 5 or Step 6 "No" = **red light**: stop and rethink. A sign-in lost only after several days = yellow: keep going and make signing in again as easy as possible. Everything "Yes" = green light for Step 3 (the AI server).

---

### Task 8: Merge (only when the user says so)

- [ ] **Step 1:** Run the whole suite once more on the branch (Task 3 Step 3). It must say `ALL TEST FILES PASS`.
- [ ] **Step 2:** After the user's explicit "merge it":

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout main && git merge --ff-only firebase-signin && git push origin main
echo "local: $(git rev-parse --short HEAD)  remote: $(git rev-parse --short origin/main)"
```

- [ ] **Step 3: Check the old address** (GitHub needs about a minute). Save this script outside the repo as `$S/check-old-address.js` (it already exists there; recreate it only if it is missing):

```js
// Checks the OLD GitHub address after a merge: the game works, the person button stays hidden, and nothing is requested from Firebase.
// Usage: node check-old-address.js https://yaelabramovich.github.io/word-quest/
const {chromium}=require("/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules/playwright");
const URL_=process.argv[2];
const out=[]; const say=(ok,m)=>out.push((ok?"OK   ":"FAIL ")+m);
(async()=>{
 const browser=await chromium.launch(), page=await (await browser.newContext({viewport:{width:390,height:800}})).newPage();
 const errors=[], fb=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{ if(r.url().includes("/__/")) fb.push(r.url()); });
 await page.goto(URL_,{waitUntil:"networkidle"});
 await page.waitForTimeout(2500);   // longer than the quiet start-up delay
 const s=await page.evaluate(()=>({hidden:document.getElementById("acct")&&document.getElementById("acct").hidden,avail:window.wqAccount&&window.wqAccount.available(),v:[...document.scripts].map(x=>x.src).filter(x=>x.includes("account.js")).join()}));
 say(s.hidden===true&&s.avail===false,"the person button is hidden on the old address "+JSON.stringify(s));
 say(fb.length===0,"nothing was requested from Firebase"+(fb.length?": "+fb.join(", "):""));
 for(const tab of ["crossword","wordsearch","hangman","quiz","cards","addwords"]){ await page.click(`[data-tab=${tab}]`); await page.waitForTimeout(150); }
 say(errors.length===0,"all 6 game tabs open, no page errors"+(errors.length?": "+errors.join(" | "):""));
 await browser.close();
 console.log(out.join("\n")); process.exit(out.some(x=>x.startsWith("FAIL"))?1:0);
})().catch(e=>{ console.error("script error:",e.message); process.exit(2); });
```

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node $S/check-old-address.js https://yaelabramovich.github.io/word-quest/
curl -s "https://yaelabramovich.github.io/word-quest/?cb=$RANDOM" | grep -o 'v=58' | wc -l     # expect 12
```

Expected: all lines `OK`, and `12`. If the page still shows version 57, wait a minute and run it again.

- [ ] **Step 4:** Report the live version. Offer (do not do): deleting the merged branch `firebase-signin`.


---

# Round 2: fixes after the first iPhone test (approved by the user, 2026-12-16)

The user tested the deployed version 58 on their iPhone. What they found:

1. **Signing out and in works.** Staying signed in after closing the app also worked (the 👤 button turned green again), but only after a few seconds, with no sign that the app was connecting.
2. **There is no score or streak anywhere in the app.** They were right: the header chips were removed earlier (commit `e34cf03`, "Remove score/streak/learned chips from header"). The numbers 4380 and 22 only live on in the backup file. The checklist in Task 7 was wrong; Step 8 there is now corrected.
3. **The keyboard covers the field or the button**, so the user has to scroll in the sign-in window.

**Approved design (two changes, version 59):**

- **A signal while connecting.** Connecting starts as soon as the page has loaded (the old 1.5 s wait is removed; the library is cached by Firebase for a year, so the game is not slowed). Until Firebase answers, the 👤 button shows a small pulsing amber dot and its label is "מתחבר…". Then: a green dot if signed in, no dot if not. If Firebase cannot be reached, or does not answer within 12 seconds, the pulse stops (it never pulses forever) and tapping 👤 gives the "no connection" window with a retry button. No text message on every start.
- **The window stays above the keyboard.** The window is kept inside `window.visualViewport` (the part of the screen the keyboard leaves free): its bottom edge moves up by the keyboard's height, its top follows the phone's pan, and it scrolls inside itself. While the keyboard is open the long explanations are hidden to make room. When a field is tapped, it is scrolled into view after the keyboard has opened. A phone without `visualViewport` simply keeps the old behaviour.
- **Not included** (the user chose the other reading): putting the cursor into the email field automatically. The window still opens without the keyboard.
- Honest limit: there is no iPhone keyboard on the build machine (Chromium only), so the keyboard logic is tested with a pretend keyboard (`window.__kb(height)` and `window.__pan(y)` in `tests/fake-firebase.js`). The real proof is the user's iPhone.

**What changes:** `account.js` (connecting state, `SLOW` limit, `fit()` for the keyboard), `style.css` (the pulse, the window above the keyboard), `index.html` (`?v=58` becomes `?v=59`), `tests/fake-firebase.js` (a never-answering Firebase, the pretend keyboard), `tests/account.test.js` (15 more checks, 78 in all). Everything else stays.

**Rules that still hold:** same branch `firebase-signin`; never merge or push `main` without the user's word; deploy only after the user's explicit "yes"; the Global Constraints above (for example: no keys, the game never waits for sign-in, the library stays pinned at 13.4.0).

### Task 9: Round 2 tests first (they must fail)

**Files:**
- Modify: `tests/fake-firebase.js`, `tests/account.test.js`

- [ ] **Step 1: Be on the branch with a clean tree**

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout firebase-signin
git status -sb          # expect exactly: ## firebase-signin   (nothing else)
```

- [ ] **Step 2: Apply this patch** (save the block as `$S/round2-tests.patch` first, where `S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad`; the file already exists there, so recreate it only if it is missing)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
git apply --check $S/round2-tests.patch && git apply $S/round2-tests.patch
git status -sb          # expect: M tests/account.test.js and M tests/fake-firebase.js, nothing else
```

The patch:

```diff
--- a/tests/fake-firebase.js
+++ b/tests/fake-firebase.js
@@ -4,6 +4,7 @@
 //   __fa.user   the signed-in user (or null)      __fa.calls   what the page asked for, in order
 //   __fa.fail   { signIn|reset|signOut: "auth/some-code" } makes that call fail with that code
 // fake("mom@example.com") starts with that person already signed in (like a restored session); fake() starts signed out.
+// fake(null,true) is a Firebase that never answers (the connection hangs).
 const BODY=`
 (function(){
  window.WQ_ACCOUNT_FORCE=true;
@@ -13,7 +14,7 @@
  const failed=name=>fa.fail[name]?Promise.reject({code:fa.fail[name]}):null;
  const auth={
   languageCode:"",
-  onAuthStateChanged(cb){ fa.cb=cb; setTimeout(fire,0); return ()=>{}; },
+  onAuthStateChanged(cb){ fa.cb=cb; if(!window.__faHang) setTimeout(fire,0); return ()=>{}; },
   signInWithEmailAndPassword(e,p){ fa.calls.push(["signIn",e,p]); const f=failed("signIn"); if(f) return f; fa.user=mk(e); setTimeout(fire,0); return Promise.resolve({user:fa.user}); },
   sendPasswordResetEmail(e){ fa.calls.push(["reset",e]); return failed("reset")||Promise.resolve(); },
   signOut(){ fa.calls.push(["signOut"]); const f=failed("signOut"); if(f) return f; fa.user=null; setTimeout(fire,0); return Promise.resolve(); }
@@ -21,5 +22,14 @@
  Object.defineProperty(auth,"currentUser",{get:()=>fa.user});
  window.firebase={apps:[{}],auth:()=>auth};
 })();`;
-const fake=signedInAs=>(signedInAs?`window.__faUser=${JSON.stringify(signedInAs)};`:"")+BODY;
-module.exports={fake};
+const fake=(signedInAs,hang)=>(signedInAs?`window.__faUser=${JSON.stringify(signedInAs)};`:"")+(hang?"window.__faHang=true;":"")+BODY;
+// A pretend on-screen keyboard: the page sees window.visualViewport shrink when a test calls __kb(height).
+// __pan(y) pretends the phone has scrolled the visible area down by y pixels (an iPhone does this while its keyboard is open).
+const KEYBOARD=`
+(function(){
+ const vv=new EventTarget(); vv.width=window.innerWidth; vv.height=window.innerHeight; vv.offsetTop=0; vv.offsetLeft=0; vv.scale=1;
+ Object.defineProperty(window,"visualViewport",{value:vv,configurable:true});
+ window.__kb=h=>{ vv.height=window.innerHeight-h; vv.dispatchEvent(new Event("resize")); };
+ window.__pan=y=>{ vv.offsetTop=y; vv.dispatchEvent(new Event("scroll")); };
+})();`;
+module.exports={fake,keyboard:KEYBOARD};
--- a/tests/account.test.js
+++ b/tests/account.test.js
@@ -1,12 +1,12 @@
 const {openApp,check,done}=require("./helpers");
-const {fake}=require("./fake-firebase");
+const {fake,keyboard}=require("./fake-firebase");
 const fs=require("fs"), path=require("path");
 const root=path.resolve(__dirname,"..");
 const viewOf=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.dataset.view:null; });
 const waitView=async(p,v)=>{ try{ await p.waitForFunction(v=>{ const s=document.querySelector(".acctsheet"); return !!s&&s.dataset.view===v; },v,{timeout:4000}); return true; }catch(e){ return false; } };
 const calls=p=>p.evaluate(()=>window.__fa.calls);
 const txt=p=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"); return s?s.textContent.replace(/\s+/g," "):""; });
-const btn=p=>p.evaluate(()=>{ const b=document.getElementById("acct"); return {hidden:b.hidden,on:b.classList.contains("on"),label:b.getAttribute("aria-label")}; });
+const btn=p=>p.evaluate(()=>{ const b=document.getElementById("acct"); return {hidden:b.hidden,on:b.classList.contains("on"),wait:b.classList.contains("wait"),label:b.getAttribute("aria-label")}; });
 const ready=p=>p.evaluate(()=>window.wqAccount.ready());
 const noSheet=p=>p.waitForFunction(()=>!document.querySelector(".acctsheet"),null,{timeout:3000}).then(()=>true,()=>false);
 
@@ -15,7 +15,7 @@
  const u=route.request().url(), js=body=>route.fulfill({status:200,contentType:"text/javascript",body});
  if(u.endsWith("firebase-app-compat.js")) return js("window.__loaded=['app'];window.firebase={apps:[]};");
  if(u.endsWith("firebase-auth-compat.js")) return js("window.__loaded.push('auth');");
- if(u.endsWith("/__/firebase/init.js")) return js("window.__loaded.push('init');window.firebase.apps=[{}];window.firebase.auth=()=>({languageCode:'',onAuthStateChanged(cb){setTimeout(()=>cb(null),0);}});");
+ if(u.endsWith("/__/firebase/init.js")) return js("window.__tInit=performance.now();window.__loaded.push('init');window.firebase.apps=[{}];window.firebase.auth=()=>({languageCode:'',onAuthStateChanged(cb){setTimeout(()=>cb(null),0);}});");
  return route.fulfill({status:404,body:""});
 });
 
@@ -41,7 +41,7 @@
   const a=await openApp({script:fake()}); const p=a.page;
   check("the account helper becomes ready",await ready(p)===true);
   let b=await btn(p);
-  check("on a Firebase address the person button is shown ('התחברות') and not marked as signed in",b.hidden===false&&b.on===false&&b.label==="התחברות",JSON.stringify(b));
+  check("on a Firebase address, once connected, the person button is shown ('התחברות'), not pulsing and not marked as signed in",b.hidden===false&&b.on===false&&b.wait===false&&b.label==="התחברות",JSON.stringify(b));
   check("nobody is signed in at the start, and there is no sign-in proof",await p.evaluate(()=>window.wqAccount.user())===null&&await p.evaluate(()=>window.wqAccount.getIdToken())===null);
   check("the password emails are asked to come in Hebrew",await p.evaluate(()=>window.firebase.auth().languageCode)==="he");
 
@@ -150,8 +150,9 @@
  {
   const reqs=[];
   const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;",before:async p=>{ p.on("request",r=>{ if(r.url().includes("/__/")) reqs.push(new URL(r.url()).pathname); }); await stub(p); }}); const p=a.page;
-  check("right after the game has loaded nothing has been requested from Firebase yet (the game comes first)",reqs.length===0,reqs.join());
-  check("about a second and a half later the quiet start-up loads it by itself",await p.waitForFunction(()=>window.__loaded&&window.__loaded.length===3,null,{timeout:6000}).then(()=>true,()=>false),reqs.join());
+  const loaded=await p.waitForFunction(()=>window.__loaded&&window.__loaded.length===3,null,{timeout:6000}).then(()=>true,()=>false);
+  const gap=loaded?await p.evaluate(()=>Math.round(window.__tInit-performance.getEntriesByType("navigation")[0].loadEventEnd)):null;
+  check("connecting starts by itself right after the page has loaded: the config ran less than a second after the load event (no extra waiting)",loaded&&gap!==null&&gap<1000,String(gap));
   check("it asked for exactly the pinned library files and then the config, in this order",JSON.stringify(reqs)==='["/__/firebase/13.4.0/firebase-app-compat.js","/__/firebase/13.4.0/firebase-auth-compat.js","/__/firebase/init.js"]',JSON.stringify(reqs));
   check("the files ran in that order (the library first, then the config)",JSON.stringify(await p.evaluate(()=>window.__loaded))==='["app","auth","init"]');
   check("the helper is ready and nobody is signed in",await ready(p)===true&&await p.evaluate(()=>window.wqAccount.user())===null);
@@ -164,6 +165,7 @@
  // ---- E. no connection: a clear message, a retry, and the game itself keeps working ----
  {
   const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;",before:async p=>{ await p.route("**/__/**",r=>r.abort()); }}); const p=a.page;
+  check("no connection: the connecting pulse stops by itself (it does not pulse forever)",await p.waitForFunction(()=>!document.getElementById("acct").classList.contains("wait"),null,{timeout:4000}).then(()=>true,()=>false));
   await p.click("#acct");
   const t=await waitView(p,"offline")&&await txt(p);
   check("no connection: the window says so in Hebrew, and that the game can still be played",!!t&&t.includes("אין חיבור")&&t.includes("אפשר להמשיך לשחק"),String(t).slice(0,100));
@@ -179,6 +181,60 @@
   await a.close();
  }
 
+ // ---- G. the "connecting" signal on the person button (Firebase that never answers) ----
+ {
+  const a=await openApp({script:"window.WQ_ACCOUNT_SLOW_MS=900;"+fake(null,true)}); const p=a.page;
+  let b=await btn(p);
+  check("while it is connecting the person button pulses and says 'מתחבר…'",b.hidden===false&&b.wait===true&&b.label==="מתחבר…"&&b.on===false,JSON.stringify(b));
+  await p.click("#acct");
+  check("tapping it while it is still connecting shows the loading text",await waitView(p,"loading"));
+  check("if Firebase never answers, the window gives up with the 'no connection' message after the waiting limit",await waitView(p,"offline"));
+  await p.keyboard.press("Escape");
+  await p.waitForTimeout(1200);
+  b=await btn(p);
+  check("the pulse stops after the waiting limit (it never pulses forever) and the button is back to 'התחברות'",b.wait===false&&b.label==="התחברות"&&b.on===false,JSON.stringify(b));
+  check("no page errors (connecting signal)",a.errors.length===0,a.errors.join("|"));
+  await a.close();
+ }
+
+ // ---- H. the keyboard: the window stays inside the part of the screen the keyboard leaves free ----
+ {
+  const a=await openApp({script:keyboard+fake()}); const p=a.page;   // `keyboard` pretends the phone has a keyboard that can be opened: __kb(height)
+  await ready(p);
+  await p.click("#acct"); await waitView(p,"in");
+  const geo=()=>p.evaluate(()=>{ const s=document.querySelector(".acctsheet"), q=s.querySelector(".bkpanel"), g=document.getElementById("acGo"), r=q.getBoundingClientRect(), gb=g.getBoundingClientRect(), cs=getComputedStyle(s); return {top:cs.top,bottom:cs.bottom,kb:s.classList.contains("kb"),panelTop:Math.round(r.top),panelBottom:Math.round(r.bottom),btnTop:Math.round(gb.top),btnBottom:Math.round(gb.bottom),inner:window.innerHeight,intro:getComputedStyle(s.querySelector(".bkin")).display}; });
+  let g=await geo();
+  check("no keyboard: the window sits at the bottom of the screen, as before",g.bottom==="0px"&&g.top==="0px"&&g.kb===false&&g.intro!=="none",JSON.stringify(g));
+  await p.evaluate(()=>window.__kb(300));
+  g=await geo();
+  check("a 300px keyboard opens: the window ends right above it",g.bottom==="300px"&&g.panelBottom<=g.inner-300+1,JSON.stringify(g));
+  check("... it stays on screen and the sign-in button is fully visible above the keyboard",g.panelTop>=0&&g.btnTop>=0&&g.btnBottom<=g.inner-300+1,JSON.stringify(g));
+  check("... and the long explanation is hidden while the keyboard is open, to leave room for the fields",g.kb===true&&g.intro==="none",JSON.stringify(g));
+  await p.evaluate(()=>window.__kb(600));
+  await p.evaluate(()=>{ document.querySelector(".acctsheet .bkpanel").scrollTop=0; });
+  await p.evaluate(()=>document.getElementById("acPw").focus({preventScroll:true})); await p.waitForTimeout(700);   // preventScroll: the browser does NOT scroll by itself here, as may be the case on an iPhone, so only our own code can bring the field into view
+  const f=await p.evaluate(()=>{ const r=document.getElementById("acPw").getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),limit:window.innerHeight-600}; });
+  check("with very little room (200px free), the password field starts out of view, and tapping it scrolls it into view above the keyboard",f.top>=0&&f.bottom<=f.limit+1,JSON.stringify(f));
+  await p.evaluate(()=>{ window.__pan(40); window.__kb(300); });
+  check("when the phone moves the visible area (here by 40px) the window follows it",(await geo()).top==="40px");
+  await p.evaluate(()=>{ window.__pan(0); window.__kb(0); });
+  g=await geo();
+  check("keyboard closed again: back to normal",g.bottom==="0px"&&g.top==="0px"&&g.kb===false&&g.intro!=="none",JSON.stringify(g));
+  await p.keyboard.press("Escape");
+  await p.evaluate(()=>window.__kb(250));
+  check("after the window is closed, keyboard changes are ignored (no window, no errors)",await viewOf(p)===null&&a.errors.length===0,a.errors.join("|"));
+  await p.click("#acct"); await waitView(p,"in"); g=await geo();
+  check("opening the window a second time after a keyboard change starts from the right place",g.bottom==="250px"&&g.kb===true,JSON.stringify(g));
+  await a.close();
+ }
+ {
+  const a=await openApp({script:"Object.defineProperty(window,'visualViewport',{value:undefined,configurable:true});"+fake()}); const p=a.page;
+  await ready(p); await p.click("#acct");
+  const ok=await waitView(p,"in"); await p.keyboard.press("Escape");
+  check("a phone without the visual-viewport feature: the window still opens and closes, no errors",ok&&await viewOf(p)===null&&a.errors.length===0,a.errors.join("|"));
+  await a.close();
+ }
+
  // ---- F. the files ----
  {
   const html=fs.readFileSync(path.join(root,"index.html"),"utf8"), js=fs.readFileSync(path.join(root,"account.js"),"utf8");
```

- [ ] **Step 3: Run it. It must fail, for the right reasons**

```bash
node --check tests/account.test.js && node --check tests/fake-firebase.js && echo "syntax ok"
node tests/account.test.js > $S/r2-red.log 2>&1; echo "exit $?"
echo "PASS: $(grep -c '^PASS' $S/r2-red.log)  FAIL: $(grep -c '^FAIL' $S/r2-red.log)"; grep '^FAIL' $S/r2-red.log | cut -c1-110
```

Expected: `exit 1`, `PASS: 69  FAIL: 9`, and these 9 names: "connecting starts by itself right after the page has loaded…", "while it is connecting the person button pulses…", "if Firebase never answers, the window gives up…", "a 300px keyboard opens…", "... it stays on screen and the sign-in button is fully visible…", "... and the long explanation is hidden…", "with very little room (200px free)…", "when the phone moves the visible area…", "opening the window a second time after a keyboard change…". A crash or a syntax error is NOT the right reason: fix your copy first.

- [ ] **Step 4: Commit**

```bash
git add tests/fake-firebase.js tests/account.test.js
git commit -m "Tests first (round 2): a connecting signal, and the window above the keyboard (they fail until account.js changes)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Round 2 code (make them pass)

**Files:**
- Modify: `account.js`, `style.css`, `index.html`

- [ ] **Step 1: Apply this patch** (save the block as `$S/round2-code.patch`; it already exists there)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
git apply --check $S/round2-code.patch && git apply $S/round2-code.patch
git status -sb          # expect: M account.js, M index.html, M style.css, nothing else
grep -o 'v=59' index.html | wc -l      # expect 12
grep -c 'v=58' index.html              # expect 0
```

The patch:

```diff
--- a/account.js
+++ b/account.js
@@ -8,8 +8,10 @@
  const isFirebaseHost=h=>HOSTS.includes(h);
  const available=()=>window.WQ_ACCOUNT_FORCE===true||isFirebaseHost(location.hostname);   // WQ_ACCOUNT_FORCE: tests only
 
- let auth=null, user=null, connecting=null, sheet=null;
+ const SLOW=window.WQ_ACCOUNT_SLOW_MS||12000;   // how long we wait for Firebase before giving up (WQ_ACCOUNT_SLOW_MS: tests only)
 
+ let auth=null, user=null, connecting=null, sheet=null, waiting=false;   // waiting: the button is still finding out who is signed in
+
  // ---- loading Firebase (the library files, then the project config) ----
  function loadScript(src){
   return new Promise((ok,bad)=>{
@@ -28,11 +30,11 @@
    connecting=loadSdk().then(()=>new Promise(ok=>{
     auth=window.firebase.auth(); auth.languageCode="he";
     auth.onAuthStateChanged(u=>{
-     user=u||null; paint();
+     user=u||null; waiting=false; paint();
      if(sheet&&sheet.dataset.view==="me"&&!user) show("in");
      ok();
     });
-   })).catch(x=>{ connecting=null; throw x; });
+   })).catch(x=>{ connecting=null; waiting=false; paint(); throw x; });
   }
   return connecting;
  }
@@ -40,8 +42,9 @@
  // ---- the person button in the header ----
  function paint(){
   const b=document.getElementById("acct"); if(!b) return;
+  b.classList.toggle("wait",waiting);   // a pulsing dot while we find out who is signed in
   b.classList.toggle("on",!!user);
-  b.setAttribute("aria-label",user?"החשבון שלי, מחוברים":"התחברות");
+  b.setAttribute("aria-label",waiting?"מתחבר…":user?"החשבון שלי, מחוברים":"התחברות");
  }
 
  // ---- texts ----
@@ -60,7 +63,17 @@
    <input id="acEmail" name="email" type="email" dir="ltr" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="name@example.com" value="${escHtml(v)}">`;
 
  // ---- the window ----
+ // The phone's keyboard covers the bottom of the screen but does not tell the page. visualViewport is the part that is really visible:
+ // keep the window inside it (so the fields and the button stay in view), and make room by hiding the long explanations.
+ function fit(){
+  const v=window.visualViewport; if(!sheet||!v) return;
+  const covered=Math.max(0,Math.round(window.innerHeight-v.height-v.offsetTop));
+  sheet.style.setProperty("--vt",Math.round(v.offsetTop)+"px");
+  sheet.style.setProperty("--kb",covered+"px");
+  sheet.classList.toggle("kb",covered>100);
+ }
  function close(){
+  if(window.visualViewport){ window.visualViewport.removeEventListener("resize",fit); window.visualViewport.removeEventListener("scroll",fit); }
   if(sheet){ sheet.remove(); sheet=null; }
   const b=document.getElementById("acct"); if(b) b.focus();
  }
@@ -69,13 +82,16 @@
   sheet=document.createElement("div"); sheet.className="bksheet acctsheet";
   sheet.onclick=e=>{ if(e.target===sheet) close(); };
   sheet.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });
+  // when a field is tapped, scroll it into view once the keyboard has finished opening
+  sheet.addEventListener("focusin",e=>{ const f=e.target; if(f&&f.tagName==="INPUT") setTimeout(()=>{ try{ f.scrollIntoView({block:"center"}); }catch(x){} },300); });
   document.body.appendChild(sheet);
+  if(window.visualViewport){ window.visualViewport.addEventListener("resize",fit); window.visualViewport.addEventListener("scroll",fit); fit(); }
   enter();
  }
  // show the right screen once Firebase is connected (or say that it could not be reached)
  function enter(){
   show("loading");
-  const slow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),12000));
+  const slow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),SLOW));
   Promise.race([connect(),slow]).then(()=>{ if(sheet) show(user?"me":"in"); },()=>{ if(sheet) show("offline"); });
  }
  function show(view,d){
@@ -159,8 +175,10 @@
  const b=document.getElementById("acct");
  if(b&&available()){
   b.hidden=false; b.onclick=open;
-  // load Firebase quietly a moment after the game is drawn, so the button always shows the right state
-  const warm=()=>setTimeout(()=>connect().catch(()=>{}),1500);
-  document.readyState==="complete"?warm():window.addEventListener("load",warm);
+  // find out who is signed in as soon as the page (and so the game) has loaded; until we know, the button pulses
+  waiting=true; paint();
+  setTimeout(()=>{ if(waiting){ waiting=false; paint(); } },SLOW);   // never pulse forever
+  const go=()=>connect().catch(()=>{});
+  document.readyState==="complete"?go():window.addEventListener("load",go);
  }
 })();
--- a/style.css
+++ b/style.css
@@ -258,3 +258,10 @@
 .bkpanel .primary+button,.bkpanel .acsteps~.primary{margin-top:16px}
 .bkpanel .acsteps~button#acAgain{margin-top:8px}
 .bkpanel #acOut{margin-top:16px}
+/* sign-in, round 2: the "connecting" signal, and the window above the keyboard */
+.acct.wait::after{content:"";position:absolute;top:-5px;inset-inline-end:-5px;width:11px;height:11px;border-radius:50%;background:#c77700;border:2px solid var(--bg);animation:acpulse 1s ease-in-out infinite}
+@keyframes acpulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.75)}}
+@media (prefers-reduced-motion:reduce){.acct.wait::after{animation:none}}
+.acctsheet{top:var(--vt,0px);bottom:var(--kb,0px)}
+.acctsheet .bkpanel{max-height:100%}
+.acctsheet.kb .bkin,.acctsheet.kb .acnote{display:none}
--- a/index.html
+++ b/index.html
@@ -11,7 +11,7 @@
   <link rel="manifest" href="manifest.json">
   <link rel="apple-touch-icon" href="apple-touch-icon.png">
   <link rel="icon" href="icon.svg" type="image/svg+xml">
-  <link rel="stylesheet" href="style.css?v=58">
+  <link rel="stylesheet" href="style.css?v=59">
   <title>Word Quest</title>
 </head>
 <body>
@@ -39,16 +39,16 @@
   <button id="reset" class="reset">איפוס התקדמות</button>
 </main>
 
-<script src="words.js?v=58"></script>
-<script src="legacy-words.js?v=58"></script>
-<script src="common.js?v=58"></script>
-<script src="quiz.js?v=58"></script>
-<script src="crossword.js?v=58"></script>
-<script src="wordsearch.js?v=58"></script>
-<script src="hangman.js?v=58"></script>
-<script src="cards.js?v=58"></script>
-<script src="backup.js?v=58"></script>
-<script src="addwords.js?v=58"></script>
-<script src="account.js?v=58"></script>
+<script src="words.js?v=59"></script>
+<script src="legacy-words.js?v=59"></script>
+<script src="common.js?v=59"></script>
+<script src="quiz.js?v=59"></script>
+<script src="crossword.js?v=59"></script>
+<script src="wordsearch.js?v=59"></script>
+<script src="hangman.js?v=59"></script>
+<script src="cards.js?v=59"></script>
+<script src="backup.js?v=59"></script>
+<script src="addwords.js?v=59"></script>
+<script src="account.js?v=59"></script>
 </body>
 </html>
```

- [ ] **Step 2: The new tests must all pass, three times in a row**

```bash
for i in 1 2 3; do node tests/account.test.js > $S/r2-run$i.log 2>&1; echo "run $i: exit $?  PASS $(grep -c '^PASS' $S/r2-run$i.log)  FAIL $(grep -c '^FAIL' $S/r2-run$i.log)"; done
```

Expected: three times `exit 0  PASS 78  FAIL 0`.

- [ ] **Step 3: Prove the new tests can fail (break it on purpose, then restore)**

```bash
cp account.js $S/account.r2final.js
echo "Break 1: the button never pulses"
sed -i '' 's|  waiting=true; paint();|  waiting=false; paint();|' account.js; node tests/account.test.js | grep FAILED; cp $S/account.r2final.js account.js
echo "Break 2: the old 1.5 s wait is back"
sed -i '' 's|window.addEventListener("load",go);|window.addEventListener("load",()=>setTimeout(go,1500));|' account.js; node tests/account.test.js | grep FAILED; cp $S/account.r2final.js account.js
echo "Break 3: the window ignores the keyboard"
sed -i '' 's|const covered=Math.max(0,Math.round(window.innerHeight-v.height-v.offsetTop));|const covered=0;|' account.js; node tests/account.test.js | grep FAILED; cp $S/account.r2final.js account.js
echo "Break 4: the explanation text stays when the keyboard is open"
sed -i '' 's|sheet.classList.toggle("kb",covered>100);|sheet.classList.toggle("kb",false);|' account.js; node tests/account.test.js | grep FAILED; cp $S/account.r2final.js account.js
echo "Break 5: the tapped field is not scrolled into view"
sed -i '' 's|try{ f.scrollIntoView({block:"center"}); }catch(x){}|;|' account.js; node tests/account.test.js | grep FAILED; cp $S/account.r2final.js account.js
diff -q $S/account.r2final.js account.js && echo restored
```

Expected: `1 FAILED`, `1 FAILED`, `5 FAILED`, `2 FAILED`, `1 FAILED`, then `restored`. If a break is NOT caught, the test is too weak: stop and report; do not continue.

- [ ] **Step 4: Neighbour tests**

```bash
for t in stage-site firebase-config backup-core backup-merge backup-ui; do node tests/$t.test.js | tail -1; done
```

Expected: `ALL PASS` five times.

- [ ] **Step 5: The whole suite** (about 3 minutes; run it with a long timeout, then READ the log)

```bash
node tests/run.js > $S/r2-suite.log 2>&1; echo "exit $?" >> $S/r2-suite.log
tail -4 $S/r2-suite.log
echo "PASS lines: $(grep -c '^PASS' $S/r2-suite.log)   FAIL lines: $(grep -c '^FAIL' $S/r2-suite.log)   test files: $(grep -c '^=== ' $S/r2-suite.log)"
```

Expected: `ALL TEST FILES PASS`, `exit 0`, 507 PASS lines (429 + 78), 0 FAIL lines, 31 test files.

- [ ] **Step 6: Commit** (stage only the three files; check `git status -sb` first)

```bash
git add account.js style.css index.html
git commit -m "Sign-in round 2: a pulsing 'connecting' dot, and the window stays above the keyboard (version 59)

Connecting starts right after the page has loaded (no extra 1.5 s wait). While it connects the person button pulses amber and says 'מתחבר…'; it never pulses forever. When the keyboard opens the window moves above it and the tapped field is scrolled into view.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Show the user, deploy only after a "yes", and re-test on the iPhone (controller and user)

- [ ] **Step 1 (controller):** verify Tasks 9 and 10 yourself (`git log`, `git show --stat`, the files equal the tested ones, a fresh test run). Tell the user, in simple English, what changed and that nothing is published yet.
- [ ] **Step 2 (only after the user's explicit "yes, deploy"):**

```bash
cd /Users/yael_a/codeProjects/word-quest
node scripts/stage-site.js
npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node $S/check-live-auth.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
```

Expected: every line `OK` (the live check now also has the line "the connecting pulse has stopped once connected"; it was added to the script in Task 6 Step 2 as this line, placed right after the "real Firebase library loaded" check):

```js
 say(await page.evaluate(()=>!document.getElementById("acct").classList.contains("wait")),"the connecting pulse has stopped once connected");
```

- [ ] **Step 3 (the user, on the iPhone): the corrected second test.** Each step yes or no; any "No": stop and say exactly what you see.
  1. Close the Home-Screen app completely and open it again (twice, so it loads version 59). Right after opening, does a small **pulsing amber dot** appear on 👤, and then turn into a **green dot**? How long does it take now?
  2. Tap 👤 while it is still pulsing (if you are quick). Does the window say "טוען את ההתחברות…" and then continue by itself?
  3. Sign out, then tap 👤 and tap the **email** field. Does the window move up above the keyboard? Can you see the email field, the password field and the **התחברות** button without scrolling?
  4. Tap the **password** field. Is it still visible above the keyboard while you type?
  5. Sign in. Does it work?
  6. Switch the phone to airplane mode, close the app completely, open it. Does the pulse stop after a few seconds, with no endless pulsing? Does tapping 👤 say there is no connection, with "נסו שוב"? Turn airplane mode off and tap "נסו שוב": does it reach the sign-in window?
  7. Are all your words still there, does a crossword round work, and does **📤 שמירת גיבוי** save a backup? (There is no score or streak in the app: do not look for one.)
  8. The next-morning check from the first test (Task 7 Step 6): are you still signed in?

  **Decision:** steps 3 and 4 are the keyboard fix: if the keyboard still covers the field or the button, tell me what you see (a screenshot helps) and we fix it again. Step 8 "No" = red light, as before.
