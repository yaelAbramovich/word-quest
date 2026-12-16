# Firebase Step 4: The "Fill in a Word" Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the "add new words" form of the Words tab, each row gets a ✨ "מילוי אוטומטי עם AI" button (only on the two Firebase addresses). One press asks the AI server (Step 3) for the Hebrew translation, a Hebrew explanation and 3 simple English sentences, and puts them into the row's EMPTY fields. A misspelled word asks "Did you mean…?" first. A "🚩 יש טעות?" link sends a correction request that only the owner can act on. The old GitHub address never shows the button.

**Architecture:** One new classic script, `fillin.js`, loaded before `addwords.js`. `addwords.js` gets three one-line hooks (it shares its row list, draws the button HTML through `window.wqFill.rowHtml`, and wires the clicks through `window.wqFill.wire`). The app calls the server with plain `fetch` (the protocol `scripts/try-ai.js` already uses) and the person's sign-in proof from `account.js`. `account.js` gains `requireSignIn(reason)` (opens the sign-in window with a reason, resolves when the person has signed in or closes the window) and `watchSheet(el)` (keeps any bottom window above the phone's keyboard). No new library; nothing extra loads for people who never press the button.

**Tech Stack:** plain JavaScript (no build step), Node + Playwright Chromium tests with a pretend server (`page.route`) and the existing fake sign-in (`tests/fake-firebase.js`). No new packages.

**Spec:** the roadmap `docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md` (Step 4), the server plan `2026-12-16-firebase-step3-ai-server.md`, the screens the user approved (private page, https://claude.ai/artifact/4zR37B5zWB26eV6kQR5Jhd) and the design approved in chat on 2026-12-16 (summarised below).

## Global Constraints

- **Branch:** `firebase-fill-in`, created from `main` at `2d16b9d`. Never merge, never push `main` unless the user says so (Task 5). **Publishing the website (deploy) only after the user's explicit "yes"** (Task 4): it changes what the family sees.
- **Nothing secret:** no key, token or password in any file, commit, log or chat. `fillin.js` talks to exactly one address, the Tel Aviv server `https://me-west1-slay-the-word.cloudfunctions.net/askAI`.
- **The button exists only on `slay-the-word.web.app` and `slay-the-word.firebaseapp.com`** (the server only accepts calls from there). Elsewhere (the old GitHub address, localhost) no button is drawn and nothing is requested.
- **Only EMPTY fields are filled.** What the person typed is never overwritten. Nothing is saved until the person presses Save. The AI state (`row.ai`) is never saved, and never part of a backup.
- **A failed press costs nothing and changes nothing the person typed.** Every problem shows one short Hebrew message under the button.
- **Hebrew texts** are copied exactly from the code blocks (right-to-left; infinitives and plural forms, no gendered forms). Fields are 16px.
- **Version:** all `?v=59` numbers in `index.html` become `?v=60` (the new script line makes 13 of them).
- **No new npm packages, no build step.** Tests run with Playwright from `/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules` (Chromium only). Run the plan's bash blocks with `bash -c` (the default shell is zsh).
- **Commit messages** end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Reports to the user** are in simple English. Use "they/them" for the user.
- **Scratch folder** (outside the repo; logs and the check scripts, never committed): `S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad`. If it is gone, make a new folder outside the repo and recreate the scripts from the blocks in Tasks 2 and 4.
- **Copy files exactly.** Every file below has a fingerprint (the first 12 characters of its SHA-1). After writing a file, check it with `shasum -a 1 <file> | cut -c1-12`. Extract code blocks with a script (the lines between the fences, plus a final newline); never retype them. A diff block is applied with `git apply`, after `git apply --check`.

## What the user approved (2026-12-16)

- **The button** in each row of the add-words form, purple outline, label "✨ מילוי אוטומטי עם AI", shown once an English word is typed, only on the Firebase addresses.
- **Filling:** translation, explanation and 3 sentences, into EMPTY fields only. A second meaning goes into the explanation as a line "משמעות נוספת: …". The status line under the button says either "✓ מולא עם AI · נשארו N מתוך 30 מילים היום" or "✓ מולא מהמילון (חינם)" (dictionary answers are free and not counted).
- **Misspelled word:** nothing is filled; the bar asks "האם התכוונת ל־…?" with "כן, לתקן ולמלא" (corrects the spelling, then fills) and "לא, להשאיר כמו שכתבתי" (leaves the word, fills nothing).
- **Not signed in:** the sign-in window opens with the line "כדי למלא מילים עם AI צריך להתחבר. אחרי ההתחברות המילה תמולא אוטומטית." After signing in the word is filled by itself. Closing the window leaves a short note.
- **"🚩 יש טעות?"** opens a window (note up to 200 characters). The request is stored by the server; the dictionary changes only when the owner decides.
- **Problems** (daily limit, no internet, the AI could not make a good answer, expired sign-in) show a short red Hebrew message; what was typed stays.
- **One small change from the drawn screens, decided while building:** the row is not locked while the answer is on its way. Instead nothing typed is ever overwritten (only fields that are still empty when the answer arrives are filled), and the cursor stays where it was. That is safer than locking.
- **Not in Step 4:** the story buttons (Step 5), changing the dictionary from the app.
- **Honest limit:** the real iPhone keyboard cannot be opened on the build machine (Chromium only): the report window's keyboard behaviour is tested with the pretend keyboard, and the real proof is the user's iPhone.

## File structure

| File | Change | What it is |
|---|---|---|
| `fillin.js` | create | the button, the request, the filling, "did you mean", the report window |
| `account.js` | modify | `requireSignIn(reason)`, `watchSheet(el)`, the sign-in window shows a reason; two texts updated now that the AI buttons exist |
| `addwords.js` | modify | three hooks: `window.wqAddRows`, the row HTML, the wiring |
| `index.html` | modify | the `fillin.js` script line (before `addwords.js`), `?v=60` |
| `style.css` | modify | the button, the status line, the yellow bar, the report window |
| `tests/fillin.test.js` | create | 55 checks (pretend server, fake sign-in) |
| `tests/account.test.js` | modify | 10 more checks for `requireSignIn` and `watchSheet` (88 in all) |
| `docs/superpowers/plans/2026-12-16-firebase-step4-fill-in.md` | this plan | |

---

### Task 1: The tests first (they must fail)

**Files:**
- Modify: `tests/account.test.js` (a diff)
- Create: `tests/fillin.test.js`

| File | Fingerprint after this task |
|---|---|
| `tests/account.test.js` | `26844e28279f` |
| `tests/fillin.test.js` | `bc04e4a79e86` |

- [ ] **Step 1: Be on the branch** (it already exists and holds this plan as its first commit)

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout firebase-fill-in
git status -sb          # expect exactly: ## firebase-fill-in   (nothing else)
git log --oneline -2    # expect: the plan commit, then 2d16b9d (main)
```

- [ ] **Step 2: Apply this diff to `tests/account.test.js`** (save the block as `$S/step4-tests.patch`; it already exists there, so recreate it only if it is missing)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
git apply --check $S/step4-tests.patch && git apply $S/step4-tests.patch
git status -sb          # expect: M tests/account.test.js, nothing else
```

```diff
--- a/tests/account.test.js
+++ b/tests/account.test.js
@@ -232,8 +232,50 @@
   await ready(p); await p.click("#acct");
   const ok=await waitView(p,"in"); await p.keyboard.press("Escape");
   check("a phone without the visual-viewport feature: the window still opens and closes, no errors",ok&&await viewOf(p)===null&&a.errors.length===0,a.errors.join("|"));
+  await a.close();
+ }
+
+ // ---- J. requireSignIn: for things that need the person signed in (the "fill in a word" button) ----
+ {
+  const a=await openApp({script:fake("mom@example.com")}); const p=a.page; await ready(p);
+  const u=await p.evaluate(()=>window.wqAccount.requireSignIn("a reason"));
+  check("already signed in: requireSignIn answers at once with the user, and no window opens",JSON.stringify(u)==="{\"email\":\"mom@example.com\",\"uid\":\"u-mom@example.com\"}"&&await viewOf(p)===null,JSON.stringify(u));
+  await a.close();
+ }
+ {
+  const a=await openApp({script:fake()}); const p=a.page; await ready(p);
+  await p.evaluate(()=>{ window.__rs="waiting"; window.wqAccount.requireSignIn("כדי להמשיך צריך להתחבר").then((x)=>{ window.__rs=x; }); });
+  const t=await waitView(p,"in")&&await txt(p);
+  check("not signed in: requireSignIn opens the sign-in window and shows the reason in place of the usual text",!!t&&t.includes("כדי להמשיך צריך להתחבר")&&!t.includes("רק לכפתורי ה-AI"),String(t).slice(0,80));
+  check("... and keeps waiting (nothing is answered yet)",await p.evaluate(()=>window.__rs)==="waiting");
+  await p.fill("#acEmail","mom@example.com"); await p.fill("#acPw","pw-1"); await p.click("#acGo");
+  check("after signing in the window closes by itself and requireSignIn answers with the user",await noSheet(p)&&await p.waitForFunction(()=>window.__rs&&window.__rs.email==="mom@example.com",null,{timeout:6000}).then(()=>true,()=>false));
+  await p.click("#acct"); await waitView(p,"me"); await p.click("#acOut"); await noSheet(p);
+  await p.click("#acct"); await waitView(p,"in");
+  check("without a reason the usual text comes back (the reason does not stick)",(await txt(p)).includes("רק לכפתורי ה-AI")&&!(await txt(p)).includes("כדי להמשיך צריך להתחבר"));
+  await a.close();
+ }
+ {
+  const a=await openApp({script:fake()}); const p=a.page; await ready(p);
+  await p.evaluate(()=>{ window.__rs="waiting"; window.wqAccount.requireSignIn("why").then((x)=>{ window.__rs=x; }); });
+  await waitView(p,"in"); await p.click("#acClose");
+  check("closing the window without signing in answers null (the person said no)",await p.waitForFunction(()=>window.__rs===null,null,{timeout:6000}).then(()=>true,()=>false));
+  check("... and the person can still sign in normally afterwards",(await p.evaluate(()=>window.wqAccount.requireSignIn.length))===1&&await p.click("#acct").then(()=>waitView(p,"in")));
   await a.close();
  }
+ {
+  const a=await openApp(); const p=a.page;
+  const r=await p.evaluate(()=>window.wqAccount.requireSignIn("why"));
+  check("on an address without sign-in (the old GitHub address) requireSignIn answers null at once, with no window",r===null&&await viewOf(p)===null);
+  await a.close();
+ }
+ {
+  const a=await openApp({script:"window.WQ_ACCOUNT_FORCE=true;window.WQ_ACCOUNT_SLOW_MS=800;",before:async(p)=>{ await p.route("**/__/**",(r)=>r.abort()); }}); const p=a.page;
+  const r=await p.evaluate(()=>window.wqAccount.requireSignIn("why").then(()=>"answered",()=>"rejected"));
+  check("when Firebase cannot be reached requireSignIn is rejected (so the caller can say there is no connection), and no window opens",r==="rejected"&&await viewOf(p)===null);
+  await a.close();
+ }
+ check("watchSheet is offered for other bottom windows, and it gives back a function that stops watching",await (async()=>{ const a=await openApp({script:keyboard+fake()}); const p=a.page; await ready(p); const ok=await p.evaluate(()=>{ const el=document.createElement("div"); document.body.appendChild(el); const stop=window.wqAccount.watchSheet(el); window.__kb(250); const during=el.style.getPropertyValue("--kb"); stop(); window.__kb(100); const after=el.style.getPropertyValue("--kb"); return {during,after,t:typeof stop}; }); await a.close(); return ok.during==="250px"&&ok.after==="250px"&&ok.t==="function"; })());
 
  // ---- F. the files ----
  {
```

- [ ] **Step 3: Create `tests/fillin.test.js`**

```js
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
  check("on a Firebase address the row has the button, hidden while the English field is empty",b.has&&b.hidden===true,JSON.stringify(b));
  await p.fill(sel(0,"en"),"quiver"); b=await btn(p);
  check("it shows as soon as an English word is typed, with its Hebrew label",b.hidden===false&&b.text==="✨ מילוי אוטומטי עם AI"&&b.disabled===false,JSON.stringify(b));
  await p.fill(sel(0,"en"),""); b=await btn(p);
  check("... and hides again when the word is cleared",b.hidden===true);
  await p.fill(sel(0,"en"),"quiver");
  let release; ctl.gate=new Promise((r)=>{ release=r; });
  await p.click(btnSel(0)); await p.waitForFunction(()=>document.querySelector("#awRows .aibtn")&&document.querySelector("#awRows .aibtn").disabled,null,{timeout:6000});
  b=await btn(p);
  check("while it works the button is locked and says the answer is on its way",b.disabled===true&&b.busy==="true"&&b.text==="⏳ התשובה בדרך… עוד רגע",JSON.stringify(b));
  await p.evaluate(()=>{ const x=document.querySelector("#awRows .aibtn"); x.disabled=false; x.click(); x.disabled=true; });   // a second press while waiting
  await p.waitForTimeout(300);
  check("a second press while it works sends nothing more (one request)",ctl.calls.length===1,String(ctl.calls.length));
  release(); ctl.gate=null;
  check("the answer arrives: the status line says it was filled by the AI and how many are left today",await waitFor(p,"#awRows .aistat")&&await text(p,"#awRows .aistat span")==="✓ מולא עם AI · נשארו 29 מתוך 30 מילים היום",await text(p,"#awRows .aistat"));
  const v=await vals(p);
  check("the empty fields are filled: translation, explanation and the 3 sentences; the English word is untouched",v.en==="quiver"&&v.he==="לרעוד"&&v.m==="לזוז קצת במהירות, בגלל פחד או קור."&&v.exs.length===3&&v.exs.every((s)=>s.includes("quiver")),JSON.stringify(v));
  const c=ctl.calls[0];
  check("the request goes to the Tel Aviv server, as a POST, with the person's sign-in proof, asking for this one word",c.url===SERVER&&c.method==="POST"&&c.auth==="Bearer tok-mom@example.com"&&JSON.stringify(c.body)==='{"data":{"job":"word","word":"quiver"}}',JSON.stringify(c));
  check("the 'wrong answer' button appears next to the status",await p.evaluate(()=>!!document.querySelector("#awRows .aistat .aireport"))&&await text(p,"#awRows .aireport")==="🚩 יש טעות?");
  await p.fill(sel(0,"en"),"quivering");
  check("typing a different word removes the old status (it no longer applies), and the button is back",await gone(p,"#awRows .aistat")&&(await btn(p)).hidden===false&&(await btn(p)).text==="✨ מילוי אוטומטי עם AI");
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
  check("'no' keeps the word as typed, fills nothing and says so",x.en==="tittred"&&x.he===""&&x.m===""&&await text(n.p,"#awRows .acmsg.info")==="המילה נשארה כמו שכתבת. אפשר למלא ידנית."&&!(await n.p.evaluate(()=>!!document.querySelector("#awRows .aidym"))),JSON.stringify(x));
  check("no page errors (did you mean)",a.errors.length===0&&n.a.errors.length===0,a.errors.concat(n.a.errors).join("|")); await n.a.close();
 }

 // ---- F. not signed in: the sign-in window asks first, then the word is filled by itself ----
 {
  const {a,p,ctl}=await setup({user:""});
  await press(p,"quiver"); await p.waitForSelector(".acctsheet[data-view=in]",{timeout:8000});
  check("not signed in: the sign-in window opens with the reason, and nothing is sent yet",(await text(p,".acctsheet .acreason"))==="כדי למלא מילים עם AI צריך להתחבר. אחרי ההתחברות המילה תמולא אוטומטית."&&ctl.calls.length===0);
  await p.fill("#acEmail","mom@example.com"); await p.fill("#acPw","secret"); await p.click("#acGo");
  check("after signing in the window closes by itself and the word is filled, with that person's proof",await waitFor(p,"#awRows .aistat")&&await gone(p,".acctsheet")&&ctl.calls.length===1&&ctl.calls[0].auth==="Bearer tok-mom@example.com"&&(await vals(p)).he==="לרעוד");
  await a.close();
  const b=await setup({user:""});
  await press(b.p,"quiver"); await b.p.waitForSelector(".acctsheet[data-view=in]",{timeout:8000}); await b.p.click("#acClose");
  check("closing the sign-in window without signing in sends nothing and says to press again after signing in",await waitFor(b.p,"#awRows .acmsg.info")&&await text(b.p,"#awRows .acmsg.info")==="כדי למלא עם AI צריך להתחבר. אפשר ללחוץ שוב אחרי ההתחברות."&&b.ctl.calls.length===0&&(await vals(b.p)).he==="");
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
   ["no internet",()=>({abort:true}),"אין חיבור לאינטרנט. אפשר להמשיך להקליד ידנית ולנסות שוב אחר כך."],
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
```

- [ ] **Step 4: Fingerprints, then run both. They must fail for the right reasons**

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
for f in tests/account.test.js tests/fillin.test.js; do printf "%s  %s\n" "$(shasum -a 1 $f | cut -c1-12)" $f; done
for f in tests/account.test.js tests/fillin.test.js; do node --check $f || echo "SYNTAX ERROR in $f"; done
for t in account fillin; do bash -c "node tests/$t.test.js > $S/s4-red-$t.log 2>&1; echo \"$t: exit \$?  PASS \$(grep -c '^PASS' $S/s4-red-$t.log)  FAIL \$(grep -c '^FAIL' $S/s4-red-$t.log)\""; grep -m1 -E "TypeError|Error:|FAILED" $S/s4-red-$t.log | cut -c1-160; done
```

Expected: the fingerprints equal the table; no `SYNTAX ERROR`. `account: exit 1  PASS 71  FAIL 0` and the error `TypeError: window.wqAccount.requireSignIn is not a function` (the test stops there). `fillin: exit 1  PASS 3  FAIL 3`: the first three checks (the old-address ones) pass, the next three FAIL ("on a Firebase address the row has the button…", "it shows as soon as an English word is typed…", "… and hides again when the word is cleared"), and then it stops with a `TimeoutError` (there is no button to press yet; this run takes about half a minute because of the time-out). A syntax error in a test file is NOT the right reason: fix your copy first.

- [ ] **Step 5: Commit**

```bash
git add tests/account.test.js tests/fillin.test.js
git commit -m "Tests first (fill in a word): the button, filling, did you mean, sign-in on demand, reports, problems, requireSignIn (they fail until the code exists)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The code (make the tests pass)

**Files:**
- Create: `fillin.js`
- Modify: `account.js`, `addwords.js`, `index.html`, `style.css` (one diff)

| File | Fingerprint after this task |
|---|---|
| `fillin.js` | `b4583e290c8b` |
| `account.js` | `7b26cf7cdd57` |
| `addwords.js` | `5a4ef8204513` |
| `index.html` | `b63c24a0f3e1` |
| `style.css` | `337083906cca` |

**Interfaces:**
- Produces: `window.wqFill = {rowHtml(i, row), wire(rootElement)}`; `window.wqAddRows = {rows(), redraw()}`; `window.wqAccount.requireSignIn(reason)` (resolves `{email, uid}`, or `null` when the window is closed or when there is no sign-in on this address; rejects when Firebase cannot be reached); `window.wqAccount.watchSheet(el)` (returns a stop function).
- Consumes: `$`, `escHtml`, `toast` (common.js); `window.wqAccount` (account.js).

- [ ] **Step 1: Create `fillin.js`**

```js
"use strict";
// "Fill in a word": the ✨ button in each row of the "add new words" form.
// It asks the AI server (functions/, Tel Aviv) for the Hebrew translation, an explanation and 3 simple sentences, and puts them
// into the EMPTY fields of the row. Nothing is saved until the person presses Save. Only on the Firebase addresses (the server only
// accepts calls from there); everywhere else this file does nothing.
// Needs: common.js ($, escHtml, toast), account.js (window.wqAccount), addwords.js (window.wqAddRows, which calls rowHtml and wire).
(function(){
 const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
 const T={
  button:"✨ מילוי אוטומטי עם AI",
  working:"⏳ התשובה בדרך… עוד רגע",
  reasonFill:"כדי למלא מילים עם AI צריך להתחבר. אחרי ההתחברות המילה תמולא אוטומטית.",
  reasonReport:"כדי לשלוח בקשה צריך להתחבר.",
  needSignIn:"כדי למלא עם AI צריך להתחבר. אפשר ללחוץ שוב אחרי ההתחברות.",
  expired:"ההתחברות פגה. צריך להתחבר שוב.",
  offline:"אין חיבור לאינטרנט. אפשר להמשיך להקליד ידנית ולנסות שוב אחר כך.",
  byHand:"בינתיים אפשר למלא ידנית.",
  generic:"משהו השתבש. אפשר לנסות שוב.",
  fromDict:"✓ מולא מהמילון (חינם)",
  report:"🚩 יש טעות?",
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
  let h=`<div class="aibox" data-aibox="${i}"><button type="button" class="aibtn" data-ai="${i}"${has?"":" hidden"}${busy?` disabled aria-busy="true"`:""}>${busy?T.working:T.button}</button>`;
  if(a&&a.state==="filled") h+=`<div class="acmsg ok aistat" role="status"><span>${escHtml(a.msg)}</span><button type="button" class="aireport" data-aireport="${i}">${T.report}</button></div>`;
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
```

- [ ] **Step 2: Apply this diff to `account.js`, `addwords.js`, `index.html` and `style.css`** (save the block as `$S/step4-code.patch`; it already exists there)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
git apply --check $S/step4-code.patch && git apply $S/step4-code.patch
git status -sb          # expect: M account.js, M addwords.js, M index.html, M style.css, and ?? fillin.js; nothing else
grep -o 'v=60' index.html | wc -l      # expect 13
grep -c 'v=59' index.html              # expect 0
```

```diff
--- a/account.js
+++ b/account.js
@@ -10,7 +10,7 @@
 
  const SLOW=window.WQ_ACCOUNT_SLOW_MS||12000;   // how long we wait for Firebase before giving up (WQ_ACCOUNT_SLOW_MS: tests only)
 
- let auth=null, user=null, connecting=null, sheet=null, waiting=false;   // waiting: the button is still finding out who is signed in
+ let auth=null, user=null, connecting=null, sheet=null, waiting=false, waiters=[], reason="";   // waiters: things that asked for a sign-in (requireSignIn); reason: what the window tells the person   // waiting: the button is still finding out who is signed in
 
  // ---- loading Firebase (the library files, then the project config) ----
  function loadScript(src){
@@ -65,16 +65,25 @@
  // ---- the window ----
  // The phone's keyboard covers the bottom of the screen but does not tell the page. visualViewport is the part that is really visible:
  // keep the window inside it (so the fields and the button stay in view), and make room by hiding the long explanations.
- function fit(){
-  const v=window.visualViewport; if(!sheet||!v) return;
+ function fitSheet(el){
+  const v=window.visualViewport; if(!el||!v) return;
   const covered=Math.max(0,Math.round(window.innerHeight-v.height-v.offsetTop));
-  sheet.style.setProperty("--vt",Math.round(v.offsetTop)+"px");
-  sheet.style.setProperty("--kb",covered+"px");
-  sheet.classList.toggle("kb",covered>100);
+  el.style.setProperty("--vt",Math.round(v.offsetTop)+"px");
+  el.style.setProperty("--kb",covered+"px");
+  el.classList.toggle("kb",covered>100);
  }
+ const fit=()=>fitSheet(sheet);
+ // for other bottom windows (the "this answer is wrong" window): keep them inside the visible part too. Returns a function that stops watching.
+ function watchSheet(el){
+  const v=window.visualViewport; if(!v) return ()=>{};
+  const f=()=>fitSheet(el);
+  v.addEventListener("resize",f); v.addEventListener("scroll",f); f();
+  return ()=>{ v.removeEventListener("resize",f); v.removeEventListener("scroll",f); };
+ }
  function close(){
   if(window.visualViewport){ window.visualViewport.removeEventListener("resize",fit); window.visualViewport.removeEventListener("scroll",fit); }
   if(sheet){ sheet.remove(); sheet=null; }
+  if(waiters.length){ const w=waiters.splice(0); reason=""; w.forEach((f)=>f(null)); }   // the window was closed without signing in
   const b=document.getElementById("acct"); if(b) b.focus();
  }
  function open(){
@@ -101,7 +110,7 @@
   let title="התחברות", body="";
   if(view==="loading") body=`<p class="bkin" role="status">טוען את ההתחברות…</p>`;
   if(view==="offline") body=`${msg("err","אין חיבור, או שההתחברות לא נטענה. אפשר להמשיך לשחק, ולנסות שוב אחר כך.")}<button type="button" class="primary" id="acRetry">נסו שוב</button>`;
-  if(view==="in") body=`<p class="bkin">התחברות נדרשת רק לכפתורי ה-AI שיגיעו בהמשך. המשחק עצמו נשאר פתוח לכולם, בלי התחברות.</p>
+  if(view==="in") body=`${reason?`<p class="bkin acreason">${escHtml(reason)}</p>`:`<p class="bkin">התחברות נדרשת רק לכפתורי ה-AI. המשחק עצמו נשאר פתוח לכולם, בלי התחברות.</p>`}
    <form id="acForm" class="acform" novalidate>${emailField(email)}
     <label for="acPw">סיסמה</label>
     <div class="acpw"><input id="acPw" name="password" type="password" dir="ltr" autocomplete="current-password" placeholder="הסיסמה שלך"${err?` class="bad" aria-invalid="true"`:""}>
@@ -119,7 +128,7 @@
    <p class="bkin acnote">לא הגיע? כדאי לבדוק בתיקיית הספאם, ואפשר לשלוח שוב.</p>
    <button type="button" class="primary" id="acBack">חזרה להתחברות</button><button type="button" id="acAgain">שליחה שוב</button>`; }
   if(view==="me"){ title="החשבון שלי"; body=`<div class="acwho"><span class="acav">👤</span><div><div class="bkin">מחוברים כ:</div><div class="acmail" dir="ltr">${escHtml(user&&user.email||"")}</div></div></div>
-   ${msg("ok","✓ ההתחברות פעילה. כפתורי ה-AI יופיעו בשלבים הבאים.")}
+   ${msg("ok","✓ ההתחברות פעילה. אפשר להשתמש בכפתורי ה-AI.")}
    <p class="bkin acnote">ההתחברות נשארת גם אחרי סגירת האפליקציה. המילים והגיבויים שלך לא תלויים בה.</p>
    <button type="button" id="acOut">התנתקות</button>`; }
   sheet.dataset.view=view;
@@ -147,9 +156,23 @@
   busy();
   try{
    const cred=await auth.signInWithEmailAndPassword(email,pw);
-   user=(cred&&cred.user)||auth.currentUser; paint(); show("me");
+   user=(cred&&cred.user)||auth.currentUser; paint();
+   if(waiters.length){ const w=waiters.splice(0); reason=""; close(); w.forEach((f)=>f(who())); }   // something was waiting for this sign-in: close the window and carry on
+   else show("me");
   }catch(x){ show("in",{email,pw,err:errText(x)}); }
  }
+ const who=()=>user?{email:user.email||"",uid:user.uid}:null;
+ // Ask for a sign-in only when something needs it (the "fill in a word" button).
+ // Resolves with the user (already signed in, or signed in just now), or with null if the window is closed without signing in.
+ // Rejects when Firebase cannot be reached at all (no internet), so the caller can say so.
+ function requireSignIn(why){
+  if(!available()) return Promise.resolve(null);   // not on a Firebase address: there is no sign-in here
+  const tooSlow=new Promise((_,bad)=>setTimeout(()=>bad(new Error("too slow")),SLOW));
+  return Promise.race([connect(),tooSlow]).then(()=>{
+   if(user) return who();
+   return new Promise((res)=>{ waiters.push(res); reason=why||""; if(sheet) show("in"); else open(); });
+  });
+ }
  // an unknown address gets the same "sent" answer as a known one, so nobody can find out who has an account
  async function sendReset(email,again){
   if(!email) return show("first",{err:"צריך להקליד אימייל."});
@@ -167,9 +190,9 @@
 
  // ---- start ----
  window.wqAccount={
-  available, isFirebaseHost, open,
+  available, isFirebaseHost, open, requireSignIn, watchSheet,
   ready:()=>connect().then(()=>true,()=>false),
-  user:()=>user?{email:user.email||"",uid:user.uid}:null,
+  user:()=>who(),
   getIdToken:()=>user?user.getIdToken():Promise.resolve(null)   // the sign-in proof the AI server will check (Step 3)
  };
  const b=document.getElementById("acct");
--- a/addwords.js
+++ b/addwords.js
@@ -1,6 +1,7 @@
 (function(){
 const TESS="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
 let rows=[];
+window.wqAddRows={rows:()=>rows,redraw:()=>drawRows()};   // for fillin.js (the AI button in each row)
 
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 const customWords=()=>allWords.filter(w=>w.custom);
@@ -61,7 +62,7 @@
 }
 
 function drawRows(){
- $("awRows").innerHTML=rows.map((r,i)=>`<div class="wr"><input class="en" dir="ltr" data-i="${i}" data-f="en" placeholder="English" value="${esc(r.en)}" autocapitalize="none" autocorrect="off"><input data-i="${i}" data-f="he" placeholder="תרגום" value="${esc(r.he)}"><button data-del="${i}" aria-label="מחיקה">✕</button><textarea class="mx" rows="2" data-i="${i}" data-f="m" placeholder="הסבר מורחב (לא חובה)">${esc(r.m||"")}</textarea><div class="exs"><div class="slist">${(r.exs&&r.exs.length?r.exs:[""]).map((t,s,a)=>sentRow(t,` data-i="${i}" data-s="${s}"`,s===a.length-1?` data-i="${i}"`:null)).join("")}</div></div></div>`).join("");
+ $("awRows").innerHTML=rows.map((r,i)=>`<div class="wr"><input class="en" dir="ltr" data-i="${i}" data-f="en" placeholder="English" value="${esc(r.en)}" autocapitalize="none" autocorrect="off"><input data-i="${i}" data-f="he" placeholder="תרגום" value="${esc(r.he)}"><button data-del="${i}" aria-label="מחיקה">✕</button>${window.wqFill?window.wqFill.rowHtml(i,r):""}<textarea class="mx" rows="2" data-i="${i}" data-f="m" placeholder="הסבר מורחב (לא חובה)">${esc(r.m||"")}</textarea><div class="exs"><div class="slist">${(r.exs&&r.exs.length?r.exs:[""]).map((t,s,a)=>sentRow(t,` data-i="${i}" data-s="${s}"`,s===a.length-1?` data-i="${i}"`:null)).join("")}</div></div></div>`).join("");
  $("awSave").disabled=!rows.length;
  growAll();
 }
@@ -344,6 +345,7 @@
   if(t.dataset.s!=null){ rows[+i].exs[+t.dataset.s]=t.value; grow(t); } else rows[+i][t.dataset.f]=t.value;
  });
  $("awRows").addEventListener("keydown",sentKeys);
+ if(window.wqFill) window.wqFill.wire($("awRows"));
  $("awRows").addEventListener("click",e=>{
   if(clearClick(e)) return;
   const d=e.target.closest("[data-del]"); if(d){ rows.splice(+d.dataset.del,1); drawRows(); return; }
--- a/index.html
+++ b/index.html
@@ -11,7 +11,7 @@
   <link rel="manifest" href="manifest.json">
   <link rel="apple-touch-icon" href="apple-touch-icon.png">
   <link rel="icon" href="icon.svg" type="image/svg+xml">
-  <link rel="stylesheet" href="style.css?v=59">
+  <link rel="stylesheet" href="style.css?v=60">
   <title>Word Quest</title>
 </head>
 <body>
@@ -39,16 +39,17 @@
   <button id="reset" class="reset">איפוס התקדמות</button>
 </main>
 
-<script src="words.js?v=59"></script>
-<script src="legacy-words.js?v=59"></script>
-<script src="common.js?v=59"></script>
-<script src="quiz.js?v=59"></script>
-<script src="crossword.js?v=59"></script>
-<script src="wordsearch.js?v=59"></script>
-<script src="hangman.js?v=59"></script>
-<script src="cards.js?v=59"></script>
-<script src="backup.js?v=59"></script>
-<script src="addwords.js?v=59"></script>
-<script src="account.js?v=59"></script>
+<script src="words.js?v=60"></script>
+<script src="legacy-words.js?v=60"></script>
+<script src="common.js?v=60"></script>
+<script src="quiz.js?v=60"></script>
+<script src="crossword.js?v=60"></script>
+<script src="wordsearch.js?v=60"></script>
+<script src="hangman.js?v=60"></script>
+<script src="cards.js?v=60"></script>
+<script src="backup.js?v=60"></script>
+<script src="fillin.js?v=60"></script>
+<script src="addwords.js?v=60"></script>
+<script src="account.js?v=60"></script>
 </body>
 </html>
--- a/style.css
+++ b/style.css
@@ -265,3 +265,24 @@
 .acctsheet{top:var(--vt,0px);bottom:var(--kb,0px)}
 .acctsheet .bkpanel{max-height:100%}
 .acctsheet.kb .bkin,.acctsheet.kb .acnote{display:none}
+/* "fill in a word" (fillin.js) */
+.wr .aibox{flex-basis:100%;min-width:0}
+.wr .aibox .aibtn{display:block;width:100%;box-sizing:border-box;min-height:46px;border:2px solid var(--purple);background:#fff;color:var(--purple);border-radius:11px;font:inherit;font-weight:700;font-size:15px;padding:10px}
+.wr .aibox .aibtn[hidden]{display:none}
+.wr .aibox .aibtn:disabled{border-color:#c3bdf3;background:#f1effd;color:#5a4bd0}
+.acmsg.info{background:#ececf3;color:var(--dark)}
+.aistat{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;font-size:13.5px}
+.wr .aibox .aireport{flex:none;width:auto;min-height:36px;border:0;background:#fff;color:var(--dark);border-radius:9px;font:inherit;font-size:13px;font-weight:700;padding:6px 10px}
+.aibox .acmsg{margin-top:6px}
+.aidym{margin-top:6px;background:#fff6dd;border:2px solid #f0d68a;border-radius:12px;padding:12px;color:#5c4400}
+.aidq{font-size:15px;font-weight:700;line-height:1.4}.aidn{font-size:13.5px;line-height:1.5;margin-top:4px}
+.aidb{display:flex;gap:8px;margin-top:10px}
+.wr .aibox .aidb button{flex:1;width:auto;min-height:44px;border:0;border-radius:11px;font:inherit;font-weight:700;font-size:14.5px;padding:8px;background:#ececf3;color:var(--dark)}
+.wr .aibox .aidb .aiyes{background:var(--purple);color:#fff}
+.acreason{background:#efecff;color:#3d33a8;border-radius:10px;padding:10px 12px;font-weight:600}
+.aisheet{top:var(--vt,0px);bottom:var(--kb,0px)}
+.aisheet .bkpanel{max-height:100%}
+.aisheet.kb .bkin{display:none}
+.acform textarea{display:block;width:100%;box-sizing:border-box;font-size:16px;font-family:inherit;line-height:1.4;border:2px solid #e3e3ee;border-radius:11px;padding:10px 12px;background:#fff;color:var(--dark);resize:none}
+.aicount{font-size:12.5px;color:var(--muted);margin-top:4px;text-align:right}
+.bkpanel #aiRSend{margin-top:10px}.bkpanel #aiRCancel{margin-top:8px}
```

- [ ] **Step 3: Fingerprints, then the two test files**

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
for f in fillin.js account.js addwords.js index.html style.css; do printf "%s  %s\n" "$(shasum -a 1 $f | cut -c1-12)" $f; done
for i in 1 2 3; do bash -c "node tests/fillin.test.js > $S/s4-f$i.log 2>&1; echo \"fillin run $i: exit \$?  PASS \$(grep -c '^PASS' $S/s4-f$i.log)  FAIL \$(grep -c '^FAIL' $S/s4-f$i.log)\""; done
bash -c "node tests/account.test.js > $S/s4-acc.log 2>&1; echo \"account: exit \$?  PASS \$(grep -c '^PASS' $S/s4-acc.log)  FAIL \$(grep -c '^FAIL' $S/s4-acc.log)\""
```

Expected: fingerprints equal the table; three times `fillin run N: exit 0  PASS 55  FAIL 0`; `account: exit 0  PASS 88  FAIL 0`. (If one run of a test is slower and fails once for timing, run it again and report it: the waits are generous, so repeated failures are real.)

- [ ] **Step 4: Break it on purpose, fifteen ways (the tests must notice every one)**

Save this script as `$S/mutation-check-fillin.js` (outside the repo; it already exists there, so recreate it only if it is missing), then run it. It takes several minutes:

```js
// Breaks the "fill in a word" code (and the sign-in code it relies on) on purpose, one way at a time, and checks that the tests notice every break.
// After each break the file is put back. Usage: node mutation-check-fillin.js /path/to/word-quest
const fs=require("fs"), path=require("path"), {spawnSync}=require("child_process");
const root=process.argv[2];
if(!root||!fs.existsSync(path.join(root,"fillin.js"))){ console.log("usage: node mutation-check-fillin.js /path/to/word-quest"); process.exit(2); }
// [id, what is broken, file, text to find, text to put instead, which tests must notice]
const M=[
 ["F1","a typed translation is overwritten","fillin.js","if(empty(r.he)) r.he=a.translation_he;","r.he=a.translation_he;",["fillin"]],
 ["F2","the second meaning is left out of the explanation","fillin.js",'+(a.other_meaning_he?"\\n"+T.other+" "+a.other_meaning_he:"")',"",["fillin"]],
 ["F3","a misspelled word is filled without asking","fillin.js","if(a.misspelled&&a.did_you_mean){","if(false){",["fillin"]],
 ["F4","the request carries no sign-in proof",'fillin.js','authorization:"Bearer "+token','authorization:""',["fillin"]],
 ["F5","a second press while it works sends a second request","fillin.js",'if(r.ai&&r.ai.state==="working") return;\n  const word',"const word",["fillin"]],
 ["F6","the button shows on every address (also the old GitHub one)","fillin.js","const on=()=>!!(window.wqAccount&&window.wqAccount.available());","const on=()=>true;",["fillin"]],
 ["F7","the report is sent about the wrong word","fillin.js","const word=r.ai.word; closeReport();",'const word="x"; closeReport();',["fillin"]],
 ["F8","the daily-limit message loses 'you can fill by hand'","fillin.js",'throw new AiError((m||T.generic)+" "+T.byHand);',"throw new AiError(m||T.generic);",["fillin"]],
 ["F9","the cursor is lost when the answer arrives","fillin.js","const keep=a&&a.closest","const keep=null&&a.closest",["fillin"]],
 ["F10","'yes' does not correct the spelling","fillin.js","r.en=suggestion; apply(r,res);","apply(r,res);",["fillin"]],
 ["F11","typing another word keeps the old status","fillin.js","if(r.ai&&r.ai.state!==\"working\"){ r.ai=null; redraw(); return; }","",["fillin"]],
 ["F12","the report window ignores the keyboard","fillin.js","if(window.wqAccount&&window.wqAccount.watchSheet) stopWatch=window.wqAccount.watchSheet(d);","",["fillin"]],
 ["F13","a dictionary answer is shown as an AI answer (with a count)","fillin.js",'res.source==="dictionary"?T.fromDict:fromAi(res.usage)',"fromAi(res.usage)",["fillin"]],
 ["F14","the sign-in window stays open after signing in","account.js","if(waiters.length){ const w=waiters.splice(0); reason=\"\"; close();","if(false){ const w=waiters.splice(0); reason=\"\"; close();",["fillin","account"]],
 ["F15","closing the sign-in window leaves requireSignIn waiting for ever","account.js","w.forEach((f)=>f(null)); }   // the window was closed without signing in","}",["fillin","account"]],
];
let caught=0; const missed=[];
for(const [id,what,file,from,to,tests] of M){
 const p=path.join(root,file), orig=fs.readFileSync(p,"utf8");
 if(!orig.includes(from)){ console.log(`${id}  NOT APPLIED (the text to break was not found): ${what}`); missed.push(id); continue; }
 fs.writeFileSync(p,orig.replace(from,()=>to));
 const hits=[];
 try{
  for(const t of tests){
   const r=spawnSync(process.execPath,[path.join(root,"tests",t+".test.js")],{encoding:"utf8",timeout:240000});
   const n=/(\d+) FAILED/.exec(r.stdout||"");
   if(r.status!==0) hits.push(`${t}: ${n?n[1]+" FAILED":"crashed or timed out"}`);
  }
 } finally { fs.writeFileSync(p,orig); }
 if(hits.length){ caught++; console.log(`${id}  caught   ${what}  [${hits.join("; ")}]`); } else { missed.push(id); console.log(`${id}  MISSED   ${what}`); }
}
console.log(`\n${caught} of ${M.length} breaks caught${missed.length?"; NOT caught or not applied: "+missed.join(", "):""}`);
process.exit(missed.length?1:0);
```

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node $S/mutation-check-fillin.js /Users/yael_a/codeProjects/word-quest
git status -sb          # the changed files must be exactly the same as after Step 2
```

Expected: 15 lines `F1` to `F15`, each `caught`, ending `15 of 15 breaks caught`, exit 0. (F3 and F14 may say `crashed or timed out` for one test file: that still counts as caught.) A `MISSED` or `NOT APPLIED` line: stop and report.

- [ ] **Step 5: The tests around the add-words form, then the whole suite** (about 5 minutes; use a long timeout and READ the log)

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
for t in add-form-layout words-ux-rows words-ux-forms words-tab no-auto-sentences stage-site backup-ui; do bash -c "node tests/$t.test.js > $S/s4-n-$t.log 2>&1; echo \"$t: exit \$?  FAIL \$(grep -c '^FAIL' $S/s4-n-$t.log)\""; done
node tests/run.js > $S/s4-suite.log 2>&1; echo "exit $?" >> $S/s4-suite.log
tail -4 $S/s4-suite.log
echo "PASS lines: $(grep -c '^PASS' $S/s4-suite.log)   FAIL lines: $(grep -c '^FAIL' $S/s4-suite.log)   test files: $(grep -c '^=== ' $S/s4-suite.log)"
```

Expected: every neighbour `exit 0  FAIL 0`; then `ALL TEST FILES PASS`, `exit 0`, **692** PASS lines (the earlier 627, plus 10 new account checks and 55 fill-in checks), 0 FAIL lines, **36** test files. A finished command proves nothing: read the log.

- [ ] **Step 6: Commit** (check `git status -sb` first: only the five files above)

```bash
git add fillin.js account.js addwords.js index.html style.css
git commit -m "Fill in a word: the AI button in each row of the add-words form (version 60)

Fills only empty fields, asks 'did you mean' for a misspelled word, signs the person in on demand, and sends 'this answer is wrong' requests. Only on the Firebase addresses.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Show the user the result (before anything is published)

This task is done by the controller, not a subagent.

- [ ] **Step 1:** `git log --oneline -6` and `git diff --stat main..firebase-fill-in`. Check that only the files in the table above changed, that every file equals its fingerprint, that `fillin.js` has no key or token, and that a fresh `node tests/fillin.test.js` gives `PASS 55 FAIL 0`.
- [ ] **Step 2:** Tell the user, in simple English: what was built, that all tests pass, that 15 deliberate mistakes in the code were all caught, and that nothing is published yet. Remind them of the one change from the drawn screens (the row is not locked; typed text is kept instead). Ask for an explicit "yes, deploy" before Task 4.

---

### Task 4: Publish the website, check it live, and the real test on the user's devices

**Do not start before the user's explicit "yes, deploy".** This publishes the new version (60) to `https://slay-the-word.web.app`, which the family sees. The server is already live from Step 3; nothing else is created.

- [ ] **Step 1: Stage and publish**

```bash
cd /Users/yael_a/codeProjects/word-quest
git status -sb                                  # expect: ## firebase-fill-in (clean)
node scripts/stage-site.js | head -3            # expect: 19 files staged in dist/ (fillin.js is the new one)
npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word
```

Expected: `Deploy complete!`. (Use `--only hosting`: the server and the database are deployed already and must not be touched.)

- [ ] **Step 2: Save this check script outside the repo** as `$S/check-live-fillin.js` (it already exists there; recreate it only if it is missing). It needs no password and never asks the AI anything:

```js
// Checks the LIVE site after the "fill in a word" deploy. It needs no password and costs nothing: it never gets as far as asking the AI.
// Usage: node check-live-fillin.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
const {chromium}=require("/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules/playwright");
const fs=require("fs"), path=require("path");
const URL_=process.argv[2], repo=process.argv[3];
const out=[]; const say=(ok,m)=>out.push((ok?"OK   ":"FAIL ")+m);
(async()=>{
 // 1. what the live site serves is exactly what the repo says
 const html=fs.readFileSync(path.join(repo,"index.html"),"utf8");
 const refs=[...html.matchAll(/(?:src|href)="([^"#?]+)(?:\?[^"#]*)?"/g)].map(m=>m[1]).filter(f=>!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(f));
 const files=[...new Set(["index.html",...refs])];
 let same=0; const diff=[];
 for(const f of files){ const r=await fetch(URL_+f+"?cb="+Date.now()), b=Buffer.from(await r.arrayBuffer()); if(r.status===200&&b.equals(fs.readFileSync(path.join(repo,f)))) same++; else diff.push(f+" ("+r.status+")"); }
 say(diff.length===0&&files.includes("fillin.js"),`${same}/${files.length} files on the live site are identical to the repo, fillin.js among them`+(diff.length?" (different: "+diff.join(", ")+")":""));

 // 2. in a fresh browser: the button, and what a person who is not signed in sees
 const browser=await chromium.launch(), page=await (await browser.newContext({viewport:{width:390,height:800}})).newPage();
 const errors=[], serverCalls=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{ if(m.type()==="error"&&!/Failed to load resource/.test(m.text())) errors.push("console: "+m.text()); });
 page.on("request",r=>{ if(r.url().includes("cloudfunctions.net")) serverCalls.push(r.method()+" "+r.url()); });
 await page.goto(URL_,{waitUntil:"networkidle"});
 await page.evaluate(()=>window.wqAccount.ready());
 await page.click("[data-tab=addwords]"); await page.click("details.adder:not(.vbox) > summary"); await page.click("#awRow");
 const empty=await page.evaluate(()=>{ const b=document.querySelector("#awRows .aibtn"); return b?{hidden:b.hidden,text:b.textContent}:null; });
 say(!!empty&&empty.hidden===true,"a new empty row has the AI button, hidden until a word is typed");
 await page.fill('#awRows input[data-f="en"]',"quiver");
 const shown=await page.evaluate(()=>{ const b=document.querySelector("#awRows .aibtn"); return b?{hidden:b.hidden,text:b.textContent}:null; });
 say(!!shown&&shown.hidden===false&&shown.text==="✨ מילוי אוטומטי עם AI","once a word is typed the button shows: "+(shown&&shown.text));
 await page.click("#awRows .aibtn");
 const opened=await page.waitForSelector(".acctsheet[data-view=in]",{timeout:15000}).then(()=>true,()=>false);
 const reasonText=opened?await page.textContent(".acctsheet .acreason"):"";
 say(opened&&reasonText.includes("כדי למלא מילים עם AI צריך להתחבר"),"pressing it when not signed in opens the sign-in window with the reason: "+reasonText.trim().slice(0,50));
 say(serverCalls.length===0,"nothing was sent to the AI server (no sign-in, so no question, no cost)");
 await page.click("#acClose");
 const info=await page.waitForSelector("#awRows .acmsg.info",{timeout:8000}).then(()=>page.textContent("#awRows .acmsg.info"),()=>"");
 say(info.includes("אפשר ללחוץ שוב אחרי ההתחברות"),"closing the window leaves a short note under the button: "+info.trim().slice(0,60));
 for(const tab of ["crossword","wordsearch","hangman","quiz","cards","addwords"]){ await page.click(`[data-tab=${tab}]`); await page.waitForTimeout(150); }
 say(errors.length===0,"all 6 game tabs open, no page errors"+(errors.length?": "+errors.join(" | "):""));
 await browser.close();
 console.log(out.join("\n")); process.exit(out.some(x=>x.startsWith("FAIL"))?1:0);
})().catch(e=>{ console.error("script error:",e.message); process.exit(2); });
```

```bash
S=/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad
node $S/check-live-fillin.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
node $S/check-live-auth.js https://slay-the-word.web.app/ /Users/yael_a/codeProjects/word-quest
```

Expected: every line `OK` in both (the second is the Step 2 sign-in check: it must still pass; the server `check-live-ai.js` from Step 3 may be run too).
- [ ] **Step 3: Report to the user** in simple English, then give them the test below.
- [ ] **Step 4: The user's real test (a real word costs about a third of a cent).** On the iPhone Home-Screen app (close it fully and open it twice, so it loads version 60), and also once on the Mac, answer each step yes or no. Any "No": stop and say exactly what you see.
  1. Words tab, open "➕ הוספת מילים חדשות", press "＋ הוספת מילה חדשה". Is there **no** purple button yet while the English field is empty?
  2. Type a real word you have not used before (for example `reluctant`). Does the purple button "✨ מילוי אוטומטי עם AI" appear?
  3. Press it. Within a few seconds are the translation, the explanation and three English sentences filled in, with a green line saying how many are left today?
  4. Type your own translation in a new row, then press the button. Is your translation left exactly as you typed it, with only the empty fields filled?
  5. Type a misspelled word (for example `reluctent`). Does the yellow bar ask "האם התכוונת ל־reluctant?" and fill nothing until you answer? Does "כן, לתקן ולמלא" fix the spelling and fill the row?
  6. Press "🚩 יש טעות?" on a filled row, write a short test note, and send. Is there a "תודה" message? Does the keyboard cover the note field or the send button? (Then open the Firebase console, Firestore, `suggestions`: is the test request there? Delete it.)
  7. Press 💾 שמירה. Is the word in your list with the translation, the explanation and the sentences? Does it appear in a game?
  8. Sign out (👤, התנתקות), type a word and press the button. Does the sign-in window open with the line about signing in? After signing in, is the word filled by itself?
  9. Look at the Firebase console, Firestore, `dictionary`: is `reluctant` (and the typo, if you pressed it) there, with no name or email in it?

**Decision:** all "Yes" = green light for Step 5 (the story buttons). A "No" on step 6 about the keyboard: send a screenshot and we fix it as in Step 2.

---

### Task 5: Merge (only when the user says so)

- [ ] **Step 1:** Run the whole suite once more on the branch (Task 2 Step 5). It must say `ALL TEST FILES PASS`.
- [ ] **Step 2:** After the user's explicit "merge it":

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout main && git merge --ff-only firebase-fill-in && git push origin main
echo "local: $(git rev-parse --short HEAD)  remote: $(git rev-parse --short origin/main)"
```

- [ ] **Step 3:** GitHub Pages needs about a minute. Then check that the old address has no button and still works: `node $S/check-old-address.js https://yaelabramovich.github.io/word-quest/` (all lines `OK`), and `curl -s "https://yaelabramovich.github.io/word-quest/?cb=$RANDOM" | grep -o 'v=60' | wc -l` must print 13.
- [ ] **Step 4:** Report the live version. Offer (do not do) deleting the merged branch `firebase-fill-in`.
