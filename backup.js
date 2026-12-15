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
