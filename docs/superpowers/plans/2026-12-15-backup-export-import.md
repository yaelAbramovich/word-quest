# Backup Export / Import (Phase 1, Step 0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Words tab, let a person save everything the game keeps on their device into one file (or text), and restore it on another device or at a new web address, so nothing is lost when the game moves to Firebase.

**Architecture:** A new file `backup.js` holds the logic (build, validate, restore with rollback) and the small UI box (HTML + handlers). It works on the raw text of every `localStorage` key that starts with `wq`, so no schema knowledge is needed and future settings are included automatically. Built-in words are NOT in the file: they live in the code (`words.js` = 10 starter words, `legacy-words.js` = 19 original words, chosen by the `wqPack` key, which IS in the file). A device with nothing imported therefore keeps today's default state.

**Tech Stack:** plain browser JavaScript (no build), `localStorage`, Web Share API with file fallback to download, Node + Playwright tests (`tests/helpers.js`, `node tests/run.js`).

**Spec:** `docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md` (Step 0) and the design agreed in chat on 2026-12-15 (see Global Constraints).

## Global Constraints

- Everything the user sees is **Hebrew, right to left**. Use noun-style labels (no gendered verbs) for new buttons.
- Backup covers **every `localStorage` key that starts with `wq`**, stored as the exact raw text. Never include other keys.
- **Import always asks which mode** (added by the user after Tasks 1-2; see Tasks 3-4): **add to existing** (keeps everything on the device, brings in only the words it does not have) or **replace everything**. The question is a real window that WRITES OUT the rules of each mode in Hebrew, so the user understands what will happen. Both modes are all-or-nothing: if writing fails halfway, the old data is put back.
- The file name is `word-quest-backup-YYYY-MM-DD.json`. File format: `{"app":"word-quest","version":1,"saved":"<ISO date>","data":{"<key>":"<raw text>",…}}`.
- After a successful restore the page reloads and opens the Words tab (`wqTab` = `addwords`).
- Ways to save: share sheet (iPhone: Save to Files / WhatsApp) → fallback download → "copy as text". Ways to restore: pick a file → paste text.
- No default-state change: a device with no imported file shows the same 10 starter words as today (existing `tests/starter-words.test.js` must keep passing).
- Do not change any other behavior. Keep `?v=NN` cache-busting: bump `v=56` → `v=57` in `index.html` (all places) and add the new script there.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Work on branch `backup-export-import`. Never merge or push `main`.
- Tests: from the repo root run `node tests/run.js`; one file: `node tests/<file>.test.js`. All must print `ALL PASS`.

## File Structure

- Create `backup.js` — logic (`buildBackup`, `backupSummary`, `parseBackup`, `restoreBackup`) in Task 1; UI (`backupBoxHtml`, `wireBackupBox`, `saveBackupFile`, `askRestore`) in Task 2.
- Create `tests/backup-core.test.js` (Task 1), `tests/backup-ui.test.js` (Task 2).
- Modify `index.html` — bump version, load `backup.js` before `addwords.js`.
- Modify `addwords.js` — put the box in the Words tab, just above the "back to default" box (around line 327), and wire it (around line 331).
- Modify `style.css` — styles for the box (appended at the end).
- Modify `README.md` — one short section.

---

### Task 1: Backup logic (`backup.js`) + core tests

**Files:**
- Create: `backup.js`
- Create: `tests/backup-core.test.js`
- Modify: `index.html` (script tag + version bump)

**Interfaces:**
- Produces (global functions, used by Task 2):
  - `buildBackup(): {app,version,saved,data}`
  - `backupSummary(data): {pack:string, added:number, edited:number, progress:number, group:string}`
  - `parseBackup(text): {ok:true,data,summary} | {ok:false,error:string}`
  - `restoreBackup(data): boolean` (true = restored; false = failed and old data put back)
  - constants `BACKUP_APP="word-quest"`, `BACKUP_VERSION=1`

- [ ] **Step 1: Write the failing test `tests/backup-core.test.js`**

```js
const {openApp,check,done}=require("./helpers");
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const custom={w:"zzcustom",he:"בדיקה",m:"הסבר מורחב של המילה",ex:"A zzcustom test.",exs:["A zzcustom test.","Another zzcustom sentence."],custom:1};
 const e0=names[0];
 const storage={wqCustom:[custom],wqEdits:{[e0]:{he:"שונה",m:"הסבר שונה",exs:["I edited this."]}},wqDeleted:[names[13]],
  wqGroup:{name:"מילים של השבוע",words:names.slice(3,8)},wqVoice:"x",wqRate:"1",wqMuted:"1",wqFilter:"weak",
  wqTotals:{[e0]:{s:1,m:0,h:0}},wqCards:{[e0]:{b:1,d:5,l:1}},wqMistakes:{[e0]:2},wqLearned:[e0]};
 const src=await openApp({strong:names.slice(0,3),weak:names.slice(3,10),removed:names.slice(10,13),storage});

 // ---- build ----
 const b=await src.page.evaluate(()=>buildBackup());
 const wqKeys=await src.page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("wq")).sort());
 check("the file says what it is",b.app==="word-quest"&&b.version===1&&/^\d{4}-\d\d-\d\dT/.test(b.saved),JSON.stringify([b.app,b.version,b.saved]));
 check("every wq key of the device is in the file",JSON.stringify(Object.keys(b.data).sort())===JSON.stringify(wqKeys),JSON.stringify(wqKeys.filter(k=>!(k in b.data))));
 check("nothing outside the wq keys is included",Object.keys(b.data).every(k=>k.startsWith("wq"))&&!("__seeded" in b.data));
 const c=JSON.parse(b.data.wqCustom)[0];
 check("an added word keeps its translation, extended explanation and every sentence",c.he==="בדיקה"&&c.m==="הסבר מורחב של המילה"&&c.exs.length===2&&c.exs[1]==="Another zzcustom sentence.",JSON.stringify(c));
 check("values are the exact stored text, and the pack is included",b.data.wqPack==="legacy"&&b.data.wqMuted==="1"&&typeof b.data.wqEdits==="string");

 // ---- parse ----
 const text=JSON.stringify(b);
 const r=await src.page.evaluate(t=>parseBackup(t),text);
 check("a good file is accepted",r.ok===true&&Object.keys(r.data).length===wqKeys.length,JSON.stringify(r).slice(0,200));
 check("the summary counts what is inside",r.ok&&r.summary.pack==="legacy"&&r.summary.added===1&&r.summary.edited===1&&r.summary.progress>=10&&r.summary.group==="מילים של השבוע",JSON.stringify(r.summary));
 const bad=async t=>src.page.evaluate(x=>parseBackup(x),t);
 for(const [name,t] of [["not JSON","hello"],["empty text",""],["another app",'{"hello":1}'],["no data",'{"app":"word-quest","version":1}'],["data is a list",'{"app":"word-quest","version":1,"data":[]}'],["empty data",'{"app":"word-quest","version":1,"data":{}}'],["newer version",'{"app":"word-quest","version":99,"data":{"wqPack":"legacy"}}']]){
  const x=await bad(t); check("rejected: "+name,x.ok===false&&typeof x.error==="string"&&x.error.length>5,JSON.stringify(x));
 }
 const f=await bad('﻿{"app":"word-quest","version":1,"data":{"wqPack":"legacy","evil":"x","wqMuted":1,"wqRate":"1"}}');
 check("a leading BOM is fine; keys outside wq and non-text values are dropped",f.ok&&JSON.stringify(Object.keys(f.data).sort())===JSON.stringify(["wqPack","wqRate"]),JSON.stringify(f));

 // ---- restore on a different device that already has other data ----
 const dst=await openApp({pack:"raw",storage:{wqPack:"starter",wqMuted:"0",wqVoice:"old",wqRate:"0.7",wqCustom:[{w:"zzold",he:"ישן",m:"",ex:"A zzold word.",exs:["A zzold word."],custom:1}]}});
 // all-or-nothing: make writing "wqRate" = "1" fail; the old data must come back
 const rb=await dst.page.evaluate(d=>{
  const orig=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){ if(k==="wqRate"&&v==="1") throw new Error("full"); return orig.call(this,k,v); };
  let res; try{ res=restoreBackup(d); } finally { Storage.prototype.setItem=orig; }
  return {res,voice:localStorage.getItem("wqVoice"),rate:localStorage.getItem("wqRate"),custom:localStorage.getItem("wqCustom"),pack:localStorage.getItem("wqPack"),tab:localStorage.getItem("wqTab")};
 },r.data);
 check("a failed restore returns false and puts the old data back",rb.res===false&&rb.voice==="old"&&rb.rate==="0.7"&&rb.custom.includes("zzold")&&rb.pack==="starter"&&rb.tab!=="addwords",JSON.stringify(rb));

 const ok=await dst.page.evaluate(d=>restoreBackup(d),r.data);
 await dst.page.reload();
 const after=await dst.page.evaluate(n=>({pack:localStorage.getItem("wqPack"),tab:localStorage.getItem("wqTab"),all:allWords.length,old:allWords.some(w=>w.w==="zzold"),
  custom:allWords.find(w=>w.w==="zzcustom"),edited:allWords.find(w=>w.w===n),hidden:[...hidden].sort(),group:group&&group.name,muted,voice:localStorage.getItem("wqVoice"),stat:!!S.stats[n]}),e0);
 check("restore returns true",ok===true);
 check("the 19 original words come back (pack), minus the deleted one, plus the added one",after.pack==="legacy"&&after.all===names.length,JSON.stringify([after.pack,after.all]));
 check("the old data of that device is gone (replace, not merge)",!after.old&&after.voice==="x");
 check("the added word has its explanation and both sentences",after.custom&&after.custom.m==="הסבר מורחב של המילה"&&after.custom.exs.length===2,JSON.stringify(after.custom));
 check("edits of a built-in word are applied",after.edited&&after.edited.he==="שונה"&&after.edited.m==="הסבר שונה"&&after.edited.exs[0]==="I edited this.",JSON.stringify(after.edited));
 check("removed words, the group, settings and progress are back",JSON.stringify(after.hidden)===JSON.stringify(names.slice(10,13).sort())&&after.group==="מילים של השבוע"&&after.muted===true&&after.stat===true,JSON.stringify(after));
 check("the Words tab is opened after a restore",after.tab==="addwords");
 check("no page errors",src.errors.length===0&&dst.errors.length===0,src.errors.concat(dst.errors).join("|"));
 await src.close(); await dst.close();
 done();
})();
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node tests/backup-core.test.js`
Expected: FAIL / error (`buildBackup is not defined`).

- [ ] **Step 3: Create `backup.js` (logic part)**

```js
"use strict";
// Backup / restore: everything this game keeps on a device (words you added, edits, removed and deleted words, group,
// progress, settings) goes into ONE file, and can be put back on another device or at a new web address.
// It works on the raw text of every localStorage key that starts with "wq", so new settings are included automatically.
// The built-in words are not in the file: they live in the code (the pack, "wqPack", which IS in the file, says which set this device has).
const BACKUP_APP="word-quest", BACKUP_VERSION=1;
const wqKeys=()=>{ try{ return Object.keys(localStorage).filter(k=>k.startsWith("wq")); }catch(e){ return []; } };

function buildBackup(){
 const data={};
 wqKeys().sort().forEach(k=>{ data[k]=localStorage.getItem(k); });
 return {app:BACKUP_APP,version:BACKUP_VERSION,saved:new Date().toISOString(),data};
}

// what is inside a backup, for the "are you sure?" question
function backupSummary(data){
 const j=(k,d)=>{ try{ const v=JSON.parse(data[k]); return v==null?d:v; }catch(e){ return d; } };
 const custom=j("wqCustom",[]), edits=j("wqEdits",{}), stats=j("wqStats",{}), cards=j("wqCards",{}), grp=j("wqGroup",null);
 return {
  pack:data.wqPack||"",
  added:Array.isArray(custom)?custom.length:0,
  edited:Object.keys(edits).length,
  progress:new Set([...Object.keys(stats),...Object.keys(cards)]).size,
  group:grp&&typeof grp.name==="string"?grp.name:""
 };
}

// text -> {ok:true,data,summary} or {ok:false,error}. Only wq keys with text values are kept.
function parseBackup(text){
 let o; try{ o=JSON.parse(String(text||"").trim()); }catch(e){ o=null; }
 if(!o||o.app!==BACKUP_APP||!o.data||typeof o.data!=="object"||Array.isArray(o.data)) return {ok:false,error:"זה לא קובץ גיבוי של Word Quest (אי אפשר לקרוא אותו)."};
 if(o.version>BACKUP_VERSION) return {ok:false,error:"הגיבוי נוצר בגרסה חדשה יותר של המשחק. צריך קודם לעדכן את המשחק."};
 const data={};
 Object.entries(o.data).forEach(([k,v])=>{ if(k.startsWith("wq")&&typeof v==="string") data[k]=v; });
 if(!Object.keys(data).length) return {ok:false,error:"הגיבוי ריק, אין בו מה לשחזר."};
 return {ok:true,data,summary:backupSummary(data)};
}

// replaces everything the game saved on this device by the backup. All or nothing: if writing fails, the old data is put back.
function restoreBackup(data){
 const old=buildBackup().data;
 const put=d=>{ wqKeys().forEach(k=>localStorage.removeItem(k)); Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,v)); };
 try{ put(data); localStorage.setItem("wqTab","addwords"); return true; }
 catch(e){ try{ put(old); }catch(x){} return false; }
}
```

- [ ] **Step 4: Load it and bump the version in `index.html`**

Replace every `?v=56` with `?v=57` (stylesheet and all scripts) and add, between the `cards.js` and `addwords.js` lines:

```html
<script src="backup.js?v=57"></script>
```

Run: `sed -i '' 's/?v=56/?v=57/g' index.html` then check `grep -c "v=57" index.html` prints `11` (1 css + 10 scripts) and `grep -n backup index.html` shows the new tag.

- [ ] **Step 5: Run the new test and the whole suite**

Run: `node tests/backup-core.test.js` → `ALL PASS`.
Run: `node tests/run.js` → `ALL TEST FILES PASS`.

- [ ] **Step 6: Commit**

```bash
git add backup.js tests/backup-core.test.js index.html docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md docs/superpowers/plans/2026-12-15-backup-export-import.md
git commit -m "Backup logic: build, validate and restore everything saved on the device (all or nothing)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Backup box in the Words tab

**Files:**
- Modify: `backup.js` (append the UI part)
- Modify: `addwords.js` (box + wiring, see below)
- Modify: `style.css` (append)
- Modify: `README.md` (one short section)
- Create: `tests/backup-ui.test.js`

**Interfaces:**
- Consumes (Task 1): `buildBackup`, `parseBackup`, `restoreBackup`, `BACKUP_APP`; from `common.js`: `$`, `toast`, `copyText(text)` (copies and shows "הועתק ✓").
- Produces: `backupBoxHtml(): string`, `wireBackupBox(): void` (call after the Words tab HTML is set), `saveBackupFile(): Promise<"shared"|"cancelled"|"downloaded">`, `askRestore(text): boolean`.

- [ ] **Step 1: Write the failing test `tests/backup-ui.test.js`**

```js
const {openApp,check,done}=require("./helpers");
const fs=require("fs");
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const custom={w:"zzcustom",he:"בדיקה",m:"הסבר מורחב של המילה",ex:"A zzcustom test.",exs:["A zzcustom test.","Another zzcustom sentence."],custom:1};
 const storage={wqCustom:[custom],wqEdits:{[names[0]]:{he:"שונה",m:"הסבר שונה",exs:["I edited this."]}},wqGroup:{name:"מילים של השבוע",words:names.slice(3,8)},wqVoice:"x",wqMuted:"1"};
 const src=await openApp({strong:names.slice(0,3),weak:names.slice(3,10),removed:names.slice(10,13),storage});
 const page=src.page;
 await page.click("[data-tab=addwords]");
 check("the backup box is in the Words tab",!!(await page.$("#bkSave"))&&!!(await page.$("#bkCopy"))&&!!(await page.$("#bkFile"))&&!!(await page.$("#bkPasteBtn")));
 check("it sits above the 'back to default' box",await page.evaluate(()=>!!(document.querySelector(".bkbox").compareDocumentPosition(document.querySelector(".resetbox"))&Node.DOCUMENT_POSITION_FOLLOWING)));
 check("the paste field is hidden until asked",(await page.isVisible("#bkText"))===false);

 // ---- save as a file: no share sheet in this browser -> download ----
 await page.evaluate(()=>{ navigator.canShare=undefined; });
 let downloads=0; page.on("download",()=>downloads++);
 const [dl]=await Promise.all([page.waitForEvent("download"),page.click("#bkSave")]);
 check("the downloaded file is named with the date",/^word-quest-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()),dl.suggestedFilename());
 const text=fs.readFileSync(await dl.path(),"utf8"); const obj=JSON.parse(text);
 const c=JSON.parse(obj.data.wqCustom)[0];
 check("the file holds the word with translation, explanation and sentences, and the pack",obj.app==="word-quest"&&c.he==="בדיקה"&&c.m==="הסבר מורחב של המילה"&&c.exs.length===2&&obj.data.wqPack==="legacy");

 // ---- save through the share sheet ----
 await page.evaluate(()=>{ window.__shared=null; navigator.canShare=()=>true; navigator.share=async d=>{ window.__shared={name:d.files[0].name,text:await d.files[0].text()}; }; });
 const before=downloads;
 await page.click("#bkSave"); await page.waitForFunction(()=>window.__shared);
 const sh=await page.evaluate(()=>window.__shared);
 check("with a share sheet the file is shared, not downloaded",sh.name.endsWith(".json")&&JSON.parse(sh.text).app==="word-quest"&&downloads===before);
 // cancelling the share sheet does nothing more
 await page.evaluate(()=>{ navigator.share=async()=>{ const e=new Error("cancelled"); e.name="AbortError"; throw e; }; });
 await page.click("#bkSave"); await page.waitForTimeout(300);
 check("cancelling the share sheet changes nothing (no download, no error)",downloads===before&&src.errors.length===0);

 // ---- copy as text ----
 await page.evaluate(()=>{ window.__clip=""; Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{ window.__clip=t; }},configurable:true}); });
 await page.click("#bkCopy"); await page.waitForFunction(()=>window.__clip);
 const copied=await page.evaluate(()=>window.__clip);
 check("'copy as text' copies the same backup and says so",JSON.parse(copied).app==="word-quest"&&(await page.textContent(".toast")).includes("הועתק"));

 // ---- restore from a file on another device (it has its own data, which must be replaced) ----
 const old={pack:"raw",storage:{wqPack:"starter",wqMuted:"0",wqVoice:"old",wqCustom:[{w:"zzold",he:"ישן",m:"",ex:"A zzold word.",exs:["A zzold word."],custom:1}]}};
 let dst=await openApp(old); let p2=dst.page;
 await p2.click("[data-tab=addwords]");
 let msg=""; p2.once("dialog",d=>{ msg=d.message(); d.accept(); });
 await Promise.all([p2.waitForEvent("load"),p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)})]);
 check("the question shows what is in the file and warns that it replaces",msg.includes("לשחזר את הגיבוי")&&msg.includes("מילים של השבוע")&&msg.includes("19 המילים המקוריות")&&msg.includes("יחליף")&&msg.includes("אי אפשר לבטל"),msg);
 let st=await p2.evaluate(()=>({pack:localStorage.getItem("wqPack"),old:allWords.some(w=>w.w==="zzold"),custom:allWords.find(w=>w.w==="zzcustom"),list:!!document.querySelector("#awList"),n:allWords.length}));
 check("after restoring: the Words tab is open, the old data is gone, the added word is there with its sentences",st.pack==="legacy"&&!st.old&&st.list&&st.custom&&st.custom.exs.length===2,JSON.stringify(st));
 check("the restored list shows the added word",(await p2.textContent("#awList")).includes("zzcustom"));
 check("no page errors on the restored device",dst.errors.length===0,dst.errors.join("|"));
 await dst.close();

 // ---- restore from pasted text ----
 dst=await openApp(old); p2=dst.page; await p2.click("[data-tab=addwords]");
 await p2.click("#bkPasteBtn");
 check("the paste field opens",await p2.isVisible("#bkText"));
 await p2.fill("#bkText",text);
 p2.once("dialog",d=>d.accept());
 await Promise.all([p2.waitForEvent("load"),p2.click("#bkGo")]);
 check("pasted text restores the same data",(await p2.evaluate(()=>allWords.some(w=>w.w==="zzcustom")&&!allWords.some(w=>w.w==="zzold"))));
 await dst.close();

 // ---- cancel: nothing changes, no reload ----
 dst=await openApp(old); p2=dst.page; await p2.click("[data-tab=addwords]");
 await p2.evaluate(()=>{ window.__marker=1; });
 p2.once("dialog",d=>d.dismiss());
 await p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)}); await p2.waitForTimeout(400);
 check("cancel changes nothing and does not reload",await p2.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"&&allWords.some(w=>w.w==="zzold")));

 // ---- a wrong file: a message, nothing changes ----
 let alertMsg=""; p2.once("dialog",d=>{ alertMsg=d.message(); d.accept(); });
 await p2.setInputFiles("#bkFile",{name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("just some notes")}); await p2.waitForTimeout(400);
 check("a wrong file gets a clear message and changes nothing",alertMsg.includes("גיבוי")&&await p2.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"));
 await p2.click("#bkPasteBtn"); await p2.fill("#bkText","not a backup");
 alertMsg=""; p2.once("dialog",d=>{ alertMsg=d.message(); d.accept(); });
 await p2.click("#bkGo"); await p2.waitForTimeout(300);
 check("wrong pasted text also gets a message",alertMsg.includes("גיבוי")&&await p2.evaluate(()=>window.__marker===1));
 check("no page errors",src.errors.length===0&&dst.errors.length===0,src.errors.concat(dst.errors).join("|"));
 await src.close(); await dst.close();
 done();
})();
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node tests/backup-ui.test.js`
Expected: FAIL (`#bkSave` is missing).

- [ ] **Step 3: Append the UI part to `backup.js`**

```js

// ---- the box in the Words tab ----
const backupName=()=>`word-quest-backup-${new Date().toISOString().slice(0,10)}.json`;
const backupText=()=>JSON.stringify(buildBackup(),null,1);

// iPhone: the share sheet (Save to Files, WhatsApp...). Otherwise a download. Returns what happened.
async function saveBackupFile(){
 const text=backupText(), name=backupName();
 for(const type of ["application/json","text/plain"]){
  const file=new File([text],name,{type});
  try{
   if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:"Word Quest"}); return "shared"; }
  }catch(e){ if(e&&e.name==="AbortError") return "cancelled"; }   // the user closed the share sheet; any other problem: try the next way
 }
 const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:"application/json"})); a.download=name;
 document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 return "downloaded";
}

// asks, then replaces what is on this device and reloads. false = nothing changed
function askRestore(text){
 const r=parseBackup(text);
 if(!r.ok){ alert(r.error); return false; }
 const s=r.summary;
 const base=s.pack==="legacy"?"\nמילות הבסיס: 19 המילים המקוריות.":s.pack==="starter"?"\nמילות הבסיס: 10 מילות ההתחלה.":"";
 const msg=`לשחזר את הגיבוי?\nבגיבוי: ${s.added} מילים שהוספת, ${s.edited} מילים שערכת, התקדמות ב-${s.progress} מילים${s.group?`, הקבוצה "${s.group}"`:""}.${base}\nזה יחליף את כל מה שנשמר במכשיר הזה עכשיו. אי אפשר לבטל.`;
 if(!confirm(msg)) return false;
 if(!restoreBackup(r.data)){ alert("השחזור נכשל, ושום דבר לא השתנה."); return false; }
 location.reload();
 return true;
}

function backupBoxHtml(){
 return `<div class="bkbox"><h4>💾 גיבוי והעברה למכשיר אחר</h4>
  <p class="tip">שומר בקובץ אחד את כל מה שבמכשיר הזה: מילים שהוספת (עם תרגום, הסבר מורחב ומשפטים), עריכות, הקבוצה, ההתקדמות וההגדרות. אפשר לשחזר אותו במכשיר אחר או בכתובת חדשה של המשחק. השחזור מחליף את כל מה שנשמר במכשיר שעליו משחזרים.</p>
  <div class="tools"><button type="button" id="bkSave">📤 שמירת גיבוי</button><button type="button" id="bkCopy">📋 העתקה כטקסט</button></div>
  <div class="tools"><label class="bkfile">📥 שחזור מקובץ<input type="file" id="bkFile" accept=".json,application/json,text/plain"></label><button type="button" id="bkPasteBtn">📝 שחזור מטקסט</button></div>
  <div id="bkPaste" hidden><textarea id="bkText" rows="4" dir="ltr" aria-label="טקסט הגיבוי" placeholder="הדביקו כאן את הטקסט של הגיבוי"></textarea><button type="button" id="bkGo">שחזור</button></div>
 </div>`;
}

function wireBackupBox(){
 $("bkSave").onclick=()=>{ saveBackupFile(); };
 $("bkCopy").onclick=()=>copyText(backupText());
 $("bkPasteBtn").onclick=()=>{ const p=$("bkPaste"); p.hidden=!p.hidden; if(!p.hidden) $("bkText").focus(); };
 $("bkGo").onclick=()=>askRestore($("bkText").value);
 $("bkFile").onchange=async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f) return;
  let t=""; try{ t=await f.text(); }catch(err){ alert("לא הצלחתי לקרוא את הקובץ."); return; }
  askRestore(t);
 };
}
```

- [ ] **Step 4: Wire it into `addwords.js`**

In `games.addwords.render`, right before the line `<div class="resetbox"><h4>↩ חזרה לברירת מחדל</h4>` (inside the template string) add a line containing `${backupBoxHtml()}`; and right after `fillVoices(); markRate();` add `wireBackupBox();`. The relevant lines become:

```js
 <div id="awList"></div>
 ${backupBoxHtml()}
 <div class="resetbox"><h4>↩ חזרה לברירת מחדל</h4>
```
```js
 fillVoices(); markRate(); wireBackupBox();
```

- [ ] **Step 5: Append the styles to `style.css`**

```css
/* backup box (Words tab) */
.bkbox{margin:22px 0 6px;padding:12px;border:2px dashed #c3bdf3;border-radius:14px;background:#f6f4ff}
.bkbox h4{margin:0 0 4px;font-size:15px;color:var(--purple)}.bkbox .tip{margin:4px 0 8px}
.bkbox .tools{margin:8px 0}
.bkbox .tools label.bkfile{flex:1;text-align:center;border-radius:13px;background:#ececf3;color:var(--dark);font-size:14px;padding:11px 6px;white-space:nowrap;cursor:pointer}.bkfile input{display:none}
.bkbox textarea{display:block;width:100%;box-sizing:border-box;font:13px/1.4 ui-monospace,Menlo,monospace;border:2px solid #e3e3ee;border-radius:11px;padding:10px;margin:6px 0;background:#fff;color:var(--dark);resize:vertical}
.bkbox #bkGo{display:block;width:100%;border:0;border-radius:12px;background:var(--purple);color:#fff;font:inherit;font-weight:700;font-size:15px;padding:12px}
```

- [ ] **Step 6: Run the new test, then the whole suite**

Run: `node tests/backup-ui.test.js` → `ALL PASS`.
Run: `node tests/run.js` → `ALL TEST FILES PASS` (includes `back-to-default`, `starter-words`, `words-tab`).

- [ ] **Step 7: Look at it**

With the headless browser (390×800 viewport), open the Words tab, scroll to the bottom and take a screenshot to `<scratchpad>/backup-box.png`; check the four buttons fit on two rows, the text is right-to-left, nothing overflows. Fix CSS if not.

- [ ] **Step 8: README**

In `README.md`, add a short section after "## הוספת מילים":

```md
## גיבוי והעברה
בלשונית "מילים" יש תיבת "גיבוי והעברה למכשיר אחר": שמירת כל מה שבמכשיר (מילים שהוספת עם תרגום, הסבר מורחב ומשפטים, עריכות, הקבוצה, ההתקדמות וההגדרות) בקובץ אחד, או העתקה כטקסט; ושחזור מקובץ או מטקסט. השחזור מחליף את כל מה שנשמר במכשיר, ותמיד שואל קודם. מילות הבסיס הן בקוד (לא בקובץ), והקובץ זוכר איזו חבילה יש למכשיר (19 המקוריות או 10 מילות ההתחלה). הלוגיקה ב-`backup.js`, הבדיקות ב-`tests/backup-*.test.js`.
```

Also add `backup.js` to the code-structure list (section "מבנה הקוד") in the same style as the other files.

- [ ] **Step 9: Commit**

```bash
git add backup.js addwords.js style.css README.md tests/backup-ui.test.js
git commit -m "Words tab: backup box (save as file or text, restore from file or text)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

## Added after review: import asks "add to existing" or "replace everything" (Tasks 3 and 4)

The user's request: "Importing should ask if the user wants to replace all words or adding to the existing ones. It is very important." and "write these rules down when importing and choosing adding, so the user will understand what is going to happen" and "make sure my backup saves also groups". The game keeps ONE group at a time (`group`, stored in `wqGroup`); it is already part of every backup, and Task 3 adds an explicit test.

**Rules of "add to existing" (agreed with the user):**
1. Words of the backup that are not on this device are added, with translation, extended explanation, sentences and progress (stats, totals, mistakes, cards, learned). Built-in words of the backup's own set (19 original or 10 starter, minus the ones it deleted, with its edits applied) that this device lacks are added as ordinary words (`custom:1`).
2. Words already on this device (same English spelling, ignoring capitals, counting removed/"known" words too) stay exactly as they are here, including their progress.
3. Words the backup deleted are not added. Words the backup marked as removed/known (`wqHidden`) are added as removed/known.
4. The group: if this device has no group, the backup's group comes along (only when at least `GROUP_MIN` of its words will exist here); if this device has a group it stays and the backup's group is not added (only one group is possible).
5. Settings (voice, speed, mute, filters, scopes), the built-in word set (`wqPack`) and the device's own group stay as they are here.

### Task 3: "Add to existing" logic + tests

**Files:**
- Modify: `common.js` (one line: keep a copy of the 10 starter words, because a legacy device overwrites `words`)
- Modify: `backup.js` (append logic)
- Create: `tests/backup-merge.test.js`

**Interfaces:**
- Consumes: globals `allWords`, `group`, `GROUP_MIN`, `legacyWords`, `starterWords` (new), and Task 1 functions `buildBackup`, `wqKeys`.
- Produces: `backupWords(data): {w,he,m,exs}[]`, `mergePlan(data): {fresh:{w,he,m,exs}[], same:number}`, `groupToAdopt(data,fresh): {name,words}|null`, `mergeBackup(data): boolean`.

- [ ] **Step 1: Keep the starter words (common.js)**

Insert one line directly above `let pack=store.get("wqPack","");` (currently line 21 of `common.js`):

```js
const starterWords=words.map(w=>({...w}));   // the 10 starter words, kept because a legacy device replaces `words` below (backup.js needs both sets)
```

- [ ] **Step 2: Write the failing test `tests/backup-merge.test.js`**

```js
const {openApp,check,done,starterNames}=require("./helpers");
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const starter=starterNames();
 const notStarter=names.filter(n=>!starter.includes(n));
 check("the test setup: 19 original words, at least 8 of them not starter words",names.length===19&&notStarter.length>=8,String(notStarter.length));
 const e0=notStarter[0], del=notStarter[1], rem=notStarter.slice(2,4), grp=notStarter.slice(4,8);

 // ---- the backup: an old phone with the 19 original words ----
 const srcCustom={w:"zzcustom",he:"בדיקה",m:"הסבר מהגיבוי",ex:"A zzcustom test.",exs:["A zzcustom test.","Another zzcustom sentence."],custom:1};
 const src=await openApp({storage:{
  wqCustom:[srcCustom],wqEdits:{[e0]:{he:"שונה",m:"הסבר שונה",exs:["I edited this."]}},wqDeleted:[del],wqHidden:rem,
  wqGroup:{name:"מילים של השבוע",words:grp},wqMuted:"1",wqVoice:"x",
  wqStats:{[e0]:[[1,"2026-11-01"]],zzcustom:[[1,"2026-11-01"]],[rem[0]]:[[1,"2026-11-01"]]},
  wqTotals:{[e0]:{s:1,m:0,h:0}},wqCards:{[e0]:{b:2,d:9,l:3}},wqLearned:[e0],wqMistakes:{[e0]:2}}});
 const data=await src.page.evaluate(()=>buildBackup().data);
 check("the backup keeps the group (name and words)",(()=>{ const g=JSON.parse(data.wqGroup); return g.name==="מילים של השבוע"&&JSON.stringify(g.words)===JSON.stringify(grp); })());
 await src.close();

 // ---- a new device: 10 starter words + its own words ----
 const devCustom={w:"zzcustom",he:"במכשיר",m:"הסבר במכשיר",ex:"A device sentence.",exs:["A device sentence."],custom:1};
 const oldWord={w:"zzold",he:"ישן",m:"",ex:"A zzold word.",exs:["A zzold word."],custom:1};
 const dest=(extra={},custom=devCustom)=>openApp({pack:"raw",storage:Object.assign({wqPack:"starter",wqMuted:"0",wqVoice:"old",wqCustom:[oldWord,custom],wqStats:{zzcustom:[[0,"2026-11-02"]]}},extra)});

 // the plan: which words are new here?
 let d=await dest(); let p=d.page;
 const incoming=names.filter(n=>n!==del).concat("zzcustom");
 const here=new Set([...starter,"zzold","zzcustom"]);
 const wantFresh=incoming.filter(n=>!here.has(n)).sort();
 const plan=await p.evaluate(x=>{ const r=mergePlan(x); return {fresh:r.fresh.map(w=>w.w).sort(),same:r.same}; },data);
 check("the plan lists exactly the words this device does not have",JSON.stringify(plan.fresh)===JSON.stringify(wantFresh)&&plan.same===incoming.length-wantFresh.length,JSON.stringify(plan));
 check("a word the backup deleted is not in the plan",!plan.fresh.includes(del));
 check("the 10 starter words are known here, so a backup with them adds nothing for them",starter.every(n=>!plan.fresh.includes(n)));

 // add
 check("mergeBackup returns true",await p.evaluate(x=>mergeBackup(x),data)===true);
 await p.reload();
 const a=await p.evaluate(({e0,del,rem,grp})=>{
  const w=n=>allWords.find(x=>x.w===n);
  return {pack:localStorage.getItem("wqPack"),tab:localStorage.getItem("wqTab"),n:allWords.length,old:!!w("zzold"),dev:w("zzcustom"),e0:w(e0),del:!!w(del),
   rem:rem.map(n=>!!w(n)&&hidden.has(n)),group:group&&group.name,gw:group&&group.words,muted,voice:localStorage.getItem("wqVoice"),
   stE0:S.stats[e0],stZ:S.stats.zzcustom,card:S.cards[e0],learned:S.learned.has(e0),mist:S.mistakes[e0],tot:S.totals[e0]};
 },{e0,del,rem,grp});
 check("this device keeps its own set and its own words",a.pack==="starter"&&a.old&&a.n===12+wantFresh.length,JSON.stringify([a.pack,a.old,a.n,12+wantFresh.length]));
 check("a word that exists on both keeps THIS device's version",a.dev&&a.dev.m==="הסבר במכשיר"&&a.dev.exs.length===1,JSON.stringify(a.dev));
 check("a new word comes in as an ordinary word, with the backup's edits applied",a.e0&&a.e0.custom&&a.e0.he==="שונה"&&a.e0.m==="הסבר שונה"&&a.e0.exs[0]==="I edited this.",JSON.stringify(a.e0));
 check("a word the backup deleted does not come in",a.del===false);
 check("words the backup marked as removed come in as removed",a.rem.every(Boolean),JSON.stringify(a.rem));
 check("progress of a new word comes along (stats, cards, totals, mistakes, learned)",JSON.stringify(a.stE0)===JSON.stringify([[1,"2026-11-01"]])&&a.card&&a.card.b===2&&a.learned===true&&a.mist===2&&a.tot&&a.tot.s===1,JSON.stringify([a.stE0,a.card,a.learned,a.mist,a.tot]));
 check("progress of a word that exists on both stays as on this device",a.stZ&&a.stZ[0][0]===0,JSON.stringify(a.stZ));
 check("this device had no group, so the backup's group comes along",a.group==="מילים של השבוע"&&JSON.stringify(a.gw)===JSON.stringify(grp),JSON.stringify([a.group,a.gw]));
 check("settings stay as on this device",a.muted===false&&a.voice==="old");
 check("the Words tab is opened",a.tab==="addwords");
 check("no page errors",d.errors.length===0,d.errors.join("|"));
 await d.close();

 // a device that already has a group keeps it
 d=await dest({wqGroup:{name:"קבוצה כאן",words:starter.slice(0,4)}}); p=d.page;
 await p.evaluate(x=>mergeBackup(x),data); await p.reload();
 const g2=await p.evaluate(()=>({name:group&&group.name,words:group&&group.words}));
 check("a device with its own group keeps it (only one group is possible)",g2.name==="קבוצה כאן"&&JSON.stringify(g2.words)===JSON.stringify(starter.slice(0,4)),JSON.stringify(g2));
 await d.close();

 // same spelling with other capital letters counts as the same word
 d=await dest({},Object.assign({},devCustom,{w:"ZzCustom"})); p=d.page;
 const plan2=await p.evaluate(x=>mergePlan(x).fresh.map(w=>w.w),data);
 check("words are matched ignoring capital letters",!plan2.includes("zzcustom"),JSON.stringify(plan2));
 await d.close();

 // nothing to add: a backup of the device itself
 d=await dest(); p=d.page;
 const self=await p.evaluate(()=>mergePlan(buildBackup().data));
 check("a backup of the device itself has nothing to add",self.fresh.length===0&&self.same===12,JSON.stringify(self));

 // all or nothing
 const rb=await p.evaluate(({x,e0})=>{
  const orig=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){ if(k==="wqCustom"&&String(v).includes(e0)) throw new Error("full"); return orig.call(this,k,v); };
  let res; try{ res=mergeBackup(x); } finally { Storage.prototype.setItem=orig; }
  return {res,custom:JSON.parse(localStorage.getItem("wqCustom")).map(w=>w.w),stats:Object.keys(JSON.parse(localStorage.getItem("wqStats")))};
 },{x:data,e0});
 check("a failed add returns false and leaves the device as it was",rb.res===false&&rb.custom.join()==="zzold,zzcustom"&&rb.stats.join()==="zzcustom",JSON.stringify(rb));
 check("no page errors",d.errors.length===0,d.errors.join("|"));
 await d.close();
 done();
})();
```

- [ ] **Step 3: Run it to verify it fails**

Run: `node tests/backup-merge.test.js` → FAIL (`mergePlan is not defined`).

- [ ] **Step 4: Append the logic to `backup.js`** (after `restoreBackup`, before the UI part)

```js

// ---- "add to existing": bring in only the words this device does not have, and leave everything else as it is ----
// the words a backup holds: its own built-in set (minus what it deleted, with its edits) plus the words added by hand
function backupWords(data){
 const j=(k,d)=>{ try{ const v=JSON.parse(data[k]); return v==null?d:v; }catch(e){ return d; } };
 const list=k=>{ const v=j(k,[]); return Array.isArray(v)?v:[]; };
 const deleted=new Set(list("wqDeleted")), edits=j("wqEdits",{}), seen=new Set(), out=[];
 const add=w=>{ const key=String(w.w).trim().toLowerCase(); if(!key||seen.has(key)) return; seen.add(key); out.push(w); };
 (data.wqPack==="legacy"?legacyWords:starterWords).forEach(b=>{
  if(deleted.has(b.w)) return;
  const w={w:b.w,he:b.he,m:b.m||"",exs:b.exs||(b.ex?[b.ex]:[])}, o=edits&&edits[b.w];
  if(o){ if(o.he) w.he=o.he; if(o.m!==undefined) w.m=o.m; if(o.exs) w.exs=o.exs; }
  add(w);
 });
 list("wqCustom").forEach(c=>{ if(c&&typeof c.w==="string") add({w:c.w,he:c.he||"",m:c.m||"",exs:c.exs||(c.ex?[c.ex]:[])}); });
 return out;
}
// which words of the backup are new here, and how many are already here (same spelling, capitals ignored; removed words count as here)
function mergePlan(data){
 const have=new Set(allWords.map(w=>w.w.trim().toLowerCase()));
 const incoming=backupWords(data), fresh=incoming.filter(w=>!have.has(w.w.trim().toLowerCase()));
 return {fresh,same:incoming.length-fresh.length};
}
// the game keeps ONE group: the backup's group comes along only when this device has none and enough of its words will be here
function groupToAdopt(data,fresh){
 if(group) return null;
 let g; try{ g=JSON.parse(data.wqGroup); }catch(e){ return null; }
 if(!g||typeof g.name!=="string"||!Array.isArray(g.words)) return null;
 const here=new Set([...allWords.map(w=>w.w),...fresh.map(w=>w.w)]), ws=g.words.filter(n=>here.has(n));
 return ws.length>=GROUP_MIN?{name:g.name,words:ws}:null;
}
// all or nothing, like restoreBackup
function mergeBackup(data){
 const old=buildBackup().data;
 const put=d=>{ wqKeys().forEach(k=>localStorage.removeItem(k)); Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,v)); };
 const j=(src,k,d)=>{ try{ const v=JSON.parse(src[k]); return v==null?d:v; }catch(e){ return d; } };
 try{
  const {fresh}=mergePlan(data), names=new Set(fresh.map(w=>w.w));
  const custom=j(old,"wqCustom",[]); fresh.forEach(w=>custom.push({w:w.w,he:w.he,m:w.m,ex:w.exs[0]||"",exs:w.exs,custom:1}));
  localStorage.setItem("wqCustom",JSON.stringify(custom));
  ["wqStats","wqTotals","wqMistakes","wqCards"].forEach(k=>{      // progress, per word: only for the new words
   const mine=j(old,k,{}), theirs=j(data,k,{});
   Object.keys(theirs).forEach(n=>{ if(names.has(n)) mine[n]=theirs[n]; });
   localStorage.setItem(k,JSON.stringify(mine));
  });
  ["wqLearned","wqHidden"].forEach(k=>{                            // lists of words: only the new ones
   const mine=j(old,k,[]); j(data,k,[]).forEach(n=>{ if(names.has(n)&&!mine.includes(n)) mine.push(n); });
   localStorage.setItem(k,JSON.stringify(mine));
  });
  const g=groupToAdopt(data,fresh); if(g) localStorage.setItem("wqGroup",JSON.stringify(g));
  localStorage.setItem("wqTab","addwords");
  return true;
 }catch(e){ try{ put(old); }catch(x){} return false; }
}
```

- [ ] **Step 5: Run the new test and the whole suite**

Run: `node tests/backup-merge.test.js` → `ALL PASS`. Run: `node tests/run.js` → `ALL TEST FILES PASS`.
If a check fails because of how the real app behaves (not because the code is wrong), fix the test minimally and report exactly what and why.

- [ ] **Step 6: Commit**

```bash
git add common.js backup.js tests/backup-merge.test.js docs/superpowers/plans/2026-12-15-backup-export-import.md
git commit -m "Backup: logic for adding a backup's new words to a device that already has words

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 4: The choice window (rules written out) + updated tests

**Files:**
- Modify: `backup.js` (replace `askRestore`; update the box text)
- Modify: `style.css` (append)
- Modify: `tests/backup-ui.test.js` (the confirm dialog is gone; use the window)
- Modify: `README.md` (one sentence)

**Interfaces:**
- Consumes (Task 3): `mergePlan`, `groupToAdopt`, `mergeBackup`; (Task 1) `parseBackup`, `restoreBackup`; from `common.js`: `$`, `escHtml`, global `group`.
- Produces: `askRestore(text): boolean` (true = the window was opened), `closeSheet()`.

- [ ] **Step 1: Update `tests/backup-ui.test.js` first (they must fail before the code changes)**

Replace each place that handled the old `confirm` with the window. Concretely:

a) In the "restore from a file" block, replace the dialog handling and message check by:

```js
 await p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)});
 await p2.waitForSelector(".bksheet");
 const sheet=await p2.textContent(".bksheet");
 check("the window shows what is in the file and writes out both choices",sheet.includes("לשחזר את הגיבוי")&&sheet.includes("מילים של השבוע")&&sheet.includes("19 המילים המקוריות")&&sheet.includes("הוספה למילים הקיימות")&&sheet.includes("יישארו בדיוק כמו שהן כאן")&&sheet.includes("החלפת הכול")&&sheet.includes("אי אפשר לבטל"),sheet);
 check("it explains what happens to the group",sheet.includes("הקבוצה")&&sheet.includes("מילים של השבוע"),sheet);
 await Promise.all([p2.waitForEvent("load"),p2.click("#bkRep")]);
```
and keep the checks after it (old data gone, added word there, Words tab open).

b) In the "pasted text" block: after `p2.fill("#bkText",text)` do `await p2.click("#bkGo"); await p2.waitForSelector(".bksheet"); await Promise.all([p2.waitForEvent("load"),p2.click("#bkRep")]);`.

c) In the "cancel" block: open the window with `setInputFiles`, `waitForSelector(".bksheet")`, click `#bkNo`, check `.bksheet` is gone and nothing changed and no reload (`window.__marker===1`); then open it again, press `Escape` and check it closes; then open it again and click the dark area outside the panel (`p2.mouse.click(5,5)`) and check it closes.

d) New block "add instead of replace": on a device built from `old` (starter pack + `zzold`), open the window with the file, click `#bkAdd`, wait for load; check `zzold` is still there AND `zzcustom` was added (with its sentences) AND `localStorage.wqPack` is still `starter` AND `localStorage.wqVoice` is still `old`.

e) New block "nothing to add": on a device built from `old`, paste its own backup text (`JSON.stringify(await page.evaluate(()=>buildBackup()))`), click `#bkGo`, wait for `.bksheet`, check `await p2.isDisabled("#bkAdd")` is true and the sheet text includes `אין מה להוסיף`; then click `#bkNo`.

f) In the "save as a file" block add: `check("the file contains the group",JSON.parse(obj.data.wqGroup).name==="מילים של השבוע");`

The wrong-file alerts (`alert` for an invalid file or text) stay as they are.

- [ ] **Step 2: Run it to verify it fails**

Run: `node tests/backup-ui.test.js` → FAIL (there is no `.bksheet`).

- [ ] **Step 3: Replace `askRestore` in `backup.js` with the window**

```js
// ---- the question after a file/text was chosen: add to what is here, or replace everything ----
function closeSheet(){ document.querySelectorAll(".bksheet").forEach(x=>x.remove()); }
function askRestore(text){
 closeSheet();
 const r=parseBackup(text);
 if(!r.ok){ alert(r.error); return false; }
 const s=r.summary, plan=mergePlan(r.data), g=groupToAdopt(r.data,plan.fresh);
 const base=s.pack==="legacy"?"<br>מילות הבסיס בגיבוי: 19 המילים המקוריות.":s.pack==="starter"?"<br>מילות הבסיס בגיבוי: 10 מילות ההתחלה.":"";
 const groupLine=!s.group?"אין קבוצה בגיבוי."
  :g?`הקבוצה "${s.group}" מהגיבוי תתווסף.`
  :group?`הקבוצה "${s.group}" מהגיבוי לא תתווסף, כי יש כאן כבר קבוצה ("${group.name}"). אפשר לשמור רק קבוצה אחת.`
  :`הקבוצה "${s.group}" מהגיבוי לא תתווסף, כי חסרות בה מילים.`;
 const addInfo=plan.fresh.length
  ?`<p>שום דבר שיש כאן לא נמחק:</p><ul>
    <li>${plan.fresh.length} מילים מהגיבוי שאין כאן יתווספו, עם התרגום, ההסבר, המשפטים וההתקדמות שלהן. מילים של המשחק שמופיעות בגיבוי יתווספו כמילים רגילות, שאפשר לערוך ולמחוק.</li>
    <li>${plan.same} מילים שכבר יש כאן יישארו בדיוק כמו שהן כאן, כולל ההתקדמות שלהן.</li>
    <li>מילים שנמחקו בגיבוי לא יתווספו. מילים שסומנו שם כידועות יתווספו כידועות.</li>
    <li>${escHtml(groupLine)}</li>
    <li>ההגדרות (קול, מהירות, השתקה) ומילות הבסיס נשארים כמו שהם כאן.</li></ul>`
  :`<p>אין בגיבוי מילים שחסרות כאן, אז אין מה להוסיף.</p>`;
 const d=document.createElement("div"); d.className="bksheet";
 d.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-labelledby="bkQ">
  <h3 id="bkQ">לשחזר את הגיבוי?</h3>
  <p class="bkin">בגיבוי: ${s.added} מילים שהוספת, ${s.edited} מילים שערכת, התקדמות ב-${s.progress} מילים${s.group?`, הקבוצה "${escHtml(s.group)}"`:""}.${base}</p>
  <div class="bkopt"><button type="button" id="bkAdd" class="primary"${plan.fresh.length?"":" disabled"}>➕ הוספה למילים הקיימות</button>${addInfo}</div>
  <div class="bkopt"><button type="button" id="bkRep" class="danger">♻️ החלפת הכול</button>
   <p>מתאים למעבר למכשיר או לכתובת חדשים. כל מה שנשמר במכשיר הזה יימחק ויוחלף בגיבוי: מילים, עריכות, הקבוצה, ההתקדמות וההגדרות. אי אפשר לבטל.</p></div>
  <button type="button" id="bkNo">ביטול</button></div>`;
 d.onclick=e=>{ if(e.target===d) closeSheet(); };
 d.addEventListener("keydown",e=>{ if(e.key==="Escape") closeSheet(); });
 document.body.appendChild(d);
 $("bkAdd").onclick=()=>{ closeSheet(); if(mergeBackup(r.data)) location.reload(); else alert("ההוספה נכשלה, ושום דבר לא השתנה."); };
 $("bkRep").onclick=()=>{ closeSheet(); if(restoreBackup(r.data)) location.reload(); else alert("השחזור נכשל, ושום דבר לא השתנה."); };
 $("bkNo").onclick=closeSheet;
 $("bkNo").focus();
 return true;
}
```

Also change the box's explanation sentence in `backupBoxHtml()`: replace `השחזור מחליף את כל מה שנשמר במכשיר שעליו משחזרים.` with `בשחזור שואלים אם להוסיף למילים הקיימות או להחליף הכול.`

- [ ] **Step 4: Append CSS to `style.css`**

```css
/* import choice window */
.bksheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(34,34,59,.5)}
.bkpanel{box-sizing:border-box;width:min(100%,560px);max-height:92vh;overflow:auto;background:#fff;color:var(--dark);border-radius:20px 20px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}
.bkpanel h3{margin:0 0 6px;font-size:18px}.bkpanel p,.bkpanel li{font-size:14px;line-height:1.5}.bkpanel p{margin:6px 0}.bkpanel ul{margin:4px 0 0;padding-inline-start:20px}.bkpanel li{margin:3px 0}
.bkin{color:var(--muted)}
.bkopt{border:2px solid #e3e3ee;border-radius:14px;padding:10px;margin:10px 0}
.bkpanel button{display:block;width:100%;border:0;border-radius:12px;font:inherit;font-weight:700;font-size:15px;padding:12px;background:#ececf3;color:var(--dark)}
.bkpanel button.primary{background:var(--purple);color:#fff}.bkpanel button.danger{background:#f3c9ce;color:#9b2c36}.bkpanel button:disabled{opacity:.45}
```

- [ ] **Step 5: Run tests, then look at it**

Run: `node tests/backup-ui.test.js` → `ALL PASS`; `node tests/run.js` → `ALL TEST FILES PASS`.
Look: headless browser 390x800, open the Words tab, choose a backup with new words so both options are enabled, take a screenshot of the window into the scratchpad directory and view it. Check that it fits (scrolls inside if long), is right to left, and the three buttons are clear. Take a second screenshot of the "nothing to add" case (add button greyed out).

- [ ] **Step 6: README, commit**

README: in the "גיבוי והעברה" section, replace the sentence about restore replacing everything with: `בשחזור שואלים: הוספה למילים הקיימות (מביאה רק מילים שחסרות במכשיר, עם ההסבר, המשפטים וההתקדמות שלהן; מילים שכבר יש נשארות כמו שהן; הקבוצה מתווספת רק אם אין במכשיר קבוצה) או החלפת הכול. הכללים כתובים בחלון עצמו.`

```bash
git add backup.js style.css tests/backup-ui.test.js README.md
git commit -m "Backup restore asks: add to existing words or replace everything, with the rules written in the window

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```
