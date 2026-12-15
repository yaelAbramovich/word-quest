# Backup Export / Import (Phase 1, Step 0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Words tab, let a person save everything the game keeps on their device into one file (or text), and restore it on another device or at a new web address, so nothing is lost when the game moves to Firebase.

**Architecture:** A new file `backup.js` holds the logic (build, validate, restore with rollback) and the small UI box (HTML + handlers). It works on the raw text of every `localStorage` key that starts with `wq`, so no schema knowledge is needed and future settings are included automatically. Built-in words are NOT in the file: they live in the code (`words.js` = 10 starter words, `legacy-words.js` = 19 original words, chosen by the `wqPack` key, which IS in the file). A device with nothing imported therefore keeps today's default state.

**Tech Stack:** plain browser JavaScript (no build), `localStorage`, Web Share API with file fallback to download, Node + Playwright tests (`tests/helpers.js`, `node tests/run.js`).

**Spec:** `docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md` (Step 0) and the design agreed in chat on 2026-12-15 (see Global Constraints).

## Global Constraints

- Everything the user sees is **Hebrew, right to left**. Use noun-style labels (no gendered verbs) for new buttons.
- Backup covers **every `localStorage` key that starts with `wq`**, stored as the exact raw text. Never include other keys.
- **Import replaces** what is on the device (it does not merge). It always asks first (`confirm`) and shows what is in the file. It must be all-or-nothing: if writing fails halfway, the old data is put back.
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
