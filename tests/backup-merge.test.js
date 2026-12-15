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
 // all or nothing, also when the LAST write fails after everything else was already written
 const rb2=await p.evaluate(x=>{
  const before=JSON.stringify(buildBackup().data);
  const orig=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){ if(k==="wqTab"&&v==="addwords") throw new Error("full"); return orig.call(this,k,v); };
  let res; try{ res=mergeBackup(x); } finally { Storage.prototype.setItem=orig; }
  return {res,same:JSON.stringify(buildBackup().data)===before};
 },data);
 check("a failure on the very last write also leaves the device exactly as it was",rb2.res===false&&rb2.same===true,JSON.stringify(rb2));
 check("no page errors",d.errors.length===0,d.errors.join("|"));
 await d.close();
 done();
})();
