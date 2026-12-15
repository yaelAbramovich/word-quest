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
