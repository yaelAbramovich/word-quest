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
