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
 try{ put(data); localStorage.setItem("wqTab","addwords"); try{ sessionStorage.setItem("wqStartOnce","addwords"); }catch(e){} return true; }
 catch(e){ try{ put(old); }catch(x){} return false; }
}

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
  try{ sessionStorage.setItem("wqStartOnce","addwords"); }catch(e){}
  return true;
 }catch(e){ try{ put(old); }catch(x){} return false; }
}

// ---- the box in the Settings sheet (addwords.js builds the sheet) ----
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

// ---- the question after a file/text was chosen: add to what is here, or replace everything ----
// Hebrew counts: "אין מילים" / "מילה אחת" / "3 מילים"
const bkWords=n=>n===0?"אין מילים":n===1?"מילה אחת":`${n} מילים`;
function closeSheet(){ document.querySelectorAll(".bksheet:not(.stgsheet)").forEach(x=>x.remove()); }   // the question windows; the Settings sheet (.stgsheet) that holds the backup box stays open under them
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
    <li>${plan.fresh.length===1?"מילה אחת מהגיבוי שאין כאן תתווסף, עם התרגום, ההסבר, המשפטים וההתקדמות שלה.":`${plan.fresh.length} מילים מהגיבוי שאין כאן יתווספו, עם התרגום, ההסבר, המשפטים וההתקדמות שלהן.`} מילים של המשחק שמופיעות בגיבוי יתווספו כמילים רגילות, שאפשר לערוך ולמחוק.</li>
    <li>${plan.same===0?"אף אחת מהמילים בגיבוי לא קיימת כאן. מילים שכבר יש כאן תמיד יישארו בדיוק כמו שהן כאן, כולל ההתקדמות שלהן.":plan.same===1?"מילה אחת שכבר יש כאן תישאר בדיוק כמו שהיא כאן, כולל ההתקדמות שלה.":`${plan.same} מילים שכבר יש כאן יישארו בדיוק כמו שהן כאן, כולל ההתקדמות שלהן.`}</li>
    <li>מילים שנמחקו בגיבוי לא יתווספו. מילים שסומנו שם כידועות יתווספו כידועות.</li>
    <li>${escHtml(groupLine)}</li>
    <li>ההגדרות (קול, מהירות, השתקה) ומילות הבסיס נשארים כמו שהם כאן.</li></ul>`
  :`<p>אין בגיבוי מילים שחסרות כאן, אז אין מה להוסיף.</p>`;
 const d=document.createElement("div"); d.className="bksheet";
 d.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-labelledby="bkQ">
  <h3 id="bkQ">לשחזר את הגיבוי?</h3>
  <p class="bkin">בגיבוי: ${bkWords(s.added)} שהוספת, ${bkWords(s.edited)} שערכת, ${s.progress===0?"אין התקדמות":s.progress===1?"התקדמות במילה אחת":`התקדמות ב-${s.progress} מילים`}${s.group?`, הקבוצה "${escHtml(s.group)}"`:""}.${base}</p>
  <div class="bkopt"><button type="button" id="bkAdd" class="primary"${plan.fresh.length?"":" disabled"}>${wqIcon("plus",20)}הוספה למילים הקיימות</button>${addInfo}</div>
  <div class="bkopt"><button type="button" id="bkRep" class="danger">${wqIcon("refresh",20)}החלפת הכול</button>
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

function backupBoxHtml(){
 return `<div class="bkbox"><h4>${wqIcon("save",20)}גיבוי והעברה למכשיר אחר</h4>
  <p class="tip">שומר בקובץ אחד את כל מה שבמכשיר הזה: מילים שהוספת (עם תרגום, הסבר מורחב ומשפטים), עריכות, הקבוצה, ההתקדמות וההגדרות. אפשר לשחזר אותו במכשיר אחר או בכתובת חדשה של המשחק. בשחזור שואלים אם להוסיף למילים הקיימות או להחליף הכול.</p>
  <div class="tools"><button type="button" id="bkSave">${wqIcon("upload",20)}שמירת גיבוי</button><button type="button" id="bkCopy">${wqIcon("file-text",20)}העתקה כטקסט</button></div>
  <div class="tools"><label class="bkfile">${wqIcon("download",20)}שחזור מקובץ<input type="file" id="bkFile" accept=".json,application/json,text/plain"></label><button type="button" id="bkPasteBtn">${wqIcon("file-text",20)}שחזור מטקסט</button></div>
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
