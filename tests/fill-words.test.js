const {openApp,check,done}=require("./helpers");
const fs=require("fs"), os=require("os"), path=require("path"), {spawnSync}=require("child_process");
const F=require("../scripts/fill-words.js");
// scripts/fill-words.js (owner's idea 3): fills the EMPTY translation / explanation / sentences of every word of a backup file with the AI server and writes a new backup.
// Here the server is a stand-in (no network, no cost). The last part restores the new file in the real app and looks at the words.
const J=JSON.stringify;
const ans=(o)=>({input_word:"x",misspelled:false,did_you_mean:"",translation_he:"תרגום",explanation_he:"הסבר קצר.",other_meaning_he:"",sentences:["One sentence.","Two sentences.","Three sentences."],...o});
const answers={
 purring:ans({translation_he:"גרגור",explanation_he:"הקול הרך שחתול משמיע כשהוא מרוצה.",sentences:["The cat is purring.","I hear a purring sound.","Her purring is soft."]}),
 quiver:ans({translation_he:"לרעוד קלות",explanation_he:"לזוז קצת מפחד או מהתרגשות.",other_meaning_he:"נרתיק חיצים.",sentences:["Her lip began to quiver.","The leaf will quiver.","I felt my hands quiver."]}),
 teh:ans({misspelled:true,did_you_mean:"the"}),
 lonely:ans({translation_he:"בודד",explanation_he:"מרגיש לבד.",sentences:["He felt lonely.","A lonely road.","She is lonely."]}),
};
const mkBackup=(custom,extra={})=>({app:"word-quest",version:1,saved:"2026-12-01T10:00:00.000Z",data:{wqPack:"legacy",wqCustom:J(custom),wqStats:J({purring:[[1,"2026-11-01"]]}),wqTab:"cards",wqVoice:"x",...extra}});
(async()=>{
 const bi=F.builtIn();
 // ---- A. reading a backup ----
 const custom=[
  {w:"purring",he:"",m:"",ex:"",exs:[],custom:1},                 // everything empty
  {w:"quiver",he:"לרעוד",m:"",ex:"",exs:[],custom:1},             // only the translation
  {w:"complete one",he:"שלם",m:"הסבר",ex:"A b c.",exs:["A b c."],custom:1},
  {w:"bad_word!",he:"",m:"",ex:"",exs:[],custom:1},               // the server would refuse it
  {w:"teh",he:"",m:"",ex:"",exs:[],custom:1},                      // a misspelling
  {w:"lonely",he:"עצוב",m:"",ex:"",exs:[],custom:1},              // your translation differs from the AI's
 ];
 const backup=mkBackup(custom,{wqDeleted:J(["antipathy"]),wqEdits:J({bank:{he:"גדה (שלי)"}})});
 const all=F.collectWords(backup,bi);
 check("A1. the words are the built-in set of the backup's pack minus the deleted ones, plus the words you added (18 + 6 = 24)",all.length===24&&!all.some(e=>e.w==="antipathy")&&all.filter(e=>e.kind==="custom").length===6,String(all.length));
 check("A2. your edit of a built-in word is read (bank: translation 'גדה (שלי)')",all.find(e=>e.w==="bank").he==="גדה (שלי)");
 const need=all.filter(F.needsFill).map(e=>e.w);
 check("A3. the words with something empty: the five empty custom words (the built-in and the complete one are complete)",J(need)===J(["purring","quiver","bad_word!","teh","lonely"]),J(need));
 check("A4. what is missing is told per field (quiver: explanation and sentences, not the translation)",J(F.missingOf(all.find(e=>e.w==="quiver")))===J({he:false,m:true,exs:true}));
 let bad=null; try{ F.readBackup("{\"nope\":1}"); }catch(e){ bad=e.message; }
 check("A5. a file that is not a Word Quest backup is refused with a clear message",/not a Word Quest backup/.test(bad||""),String(bad));

 // ---- B. filling: only the empty fields, with the same rule as the app's sparkles button ----
 const calls=[]; const ask=async(w)=>{ calls.push(w); const a=answers[w]; return a?{ok:true,result:{source:w==="lonely"?"dictionary":"ai",word:w,answer:a}}:{ok:false,status:"INTERNAL",message:"boom"}; };
 const r=await F.runFill({backup,ask,bi});
 check("B1. the server is asked once for each acceptable word that needs it, and NOT for the word it would refuse (bad_word!)",J(calls)===J(["purring","quiver","teh","lonely"])&&r.report.refused.length===1&&r.report.refused[0].w==="bad_word!",J([calls,r.report.refused]));
 check("B2. an empty word gets the translation, the explanation and the 3 sentences",J(r.patches.purring)===J({he:"גרגור",m:"הקול הרך שחתול משמיע כשהוא מרוצה.",exs:["The cat is purring.","I hear a purring sound.","Her purring is soft."]}),J(r.patches.purring));
 check("B3. a word with your own translation keeps it: only the explanation (with the second meaning after the label) and the sentences are added",!("he" in r.patches.quiver)&&r.patches.quiver.m==="לזוז קצת מפחד או מהתרגשות.\nמשמעות נוספת: נרתיק חיצים."&&r.patches.quiver.exs.length===3,J(r.patches.quiver));
 check("B4. a misspelled word is not filled and is listed with the suggestion",!r.patches.teh&&J(r.report.misspelled)===J([{w:"teh",suggestion:"the"}]));
 check("B5. a translation that is not like yours is listed (yours is kept)",r.report.differs.length===1&&r.report.differs[0].w==="lonely"&&r.report.differs[0].yours==="עצוב"&&!("he" in r.patches.lonely),J(r.report.differs));
 check("B6. the counts: 3 words from the AI (2 AI + the misspelled one), 1 from the dictionary, 3 words filled",r.report.fromAi===3&&r.report.fromDictionary===1&&r.report.filled.length===3,J([r.report.fromAi,r.report.fromDictionary,r.report.filled.length]));
 const calls2=[]; const r2=await F.runFill({backup,ask:async(w)=>{ calls2.push(w); return ask(w); },cache:r.cache,bi});
 check("B7. a second run with the saved answers asks the server for nothing (the cache is used)",calls2.length===0&&r2.report.fromCache===4&&J(r2.patches)===J(r.patches),J(calls2));
 const complete=mkBackup([{w:"complete one",he:"שלם",m:"הסבר",ex:"A b c.",exs:["A b c."],custom:1}]);
 const rc=await F.runFill({backup:complete,ask:async()=>({ok:true,result:{source:"ai",answer:ans({translation_he:"אחר לגמרי",explanation_he:"משהו אחר.",sentences:["New one."]})}}),includeComplete:true,bi:{starter:[],legacy:[{w:"zz",he:"א",m:"ב",ex:"c d."}]}});
 check("B8. even when the complete words are asked too (--include-complete) nothing you wrote is replaced",J(rc.patches)==="{}"&&rc.report.differs.length===2,J([rc.patches,rc.report.differs]));

 // ---- C. the daily limit: stop, keep what was done, continue later ----
 let n=0; const limited=async(w)=>{ n++; return n>2?{ok:false,status:"RESOURCE_EXHAUSTED",message:"הגעת למגבלה היומית של מילים."}:ask(w); };
 const rl=await F.runFill({backup,ask:limited,bi});
 check("C1. when the limit is reached it stops, keeps the 2 words already done, and lists the rest as not done",rl.report.stopped.includes("מגבלה")&&Object.keys(rl.patches).length===2&&J(rl.report.notDone)===J(["teh","lonely"])&&Object.keys(rl.cache).length===2,J([rl.report.stopped,Object.keys(rl.patches),rl.report.notDone,Object.keys(rl.cache)]));
 const calls3=[]; const rl2=await F.runFill({backup,ask:async(w)=>{ calls3.push(w); return ask(w); },cache:rl.cache,bi});
 check("C2. the next run asks only for the words that are not done (teh, lonely) and ends with the same result as one run",J(calls3)===J(["teh","lonely"])&&J(rl2.patches)===J(r.patches),J(calls3));
 const rm=await F.runFill({backup,ask,max:1,bi});
 check("C3. --max 1 asks the server once and lists the others as not done",rm.report.fromAi+rm.report.fromDictionary===1&&rm.report.notDone.length===3,J([rm.report.fromAi,rm.report.notDone]));
 const rt=await F.runFill({backup,ask:async(w)=>w==="quiver"?{ok:false,status:"INTERNAL",message:"boom"}:ask(w),bi});
 check("C4. a word the server fails on is listed as failed (after 3 tries) and the others continue",rt.report.failed.length===1&&rt.report.failed[0].w==="quiver"&&!rt.patches.quiver&&!!rt.patches.purring,J(rt.report.failed));

 // ---- D. the new backup: only wqCustom and wqEdits change ----
 const out=F.buildOutput(backup,r.patches,new Date("2026-12-19T08:00:00Z"));
 const keysSame=Object.keys(backup.data).filter(k=>k!=="wqCustom"&&k!=="wqEdits").every(k=>out.data[k]===backup.data[k]);
 const oc=JSON.parse(out.data.wqCustom), oe=JSON.parse(out.data.wqEdits);
 check("D1. every other saved key (progress, settings, the tab) is copied exactly as it was, and the file's own words are intact",keysSame&&out.app==="word-quest"&&out.version===1&&out.saved==="2026-12-19T08:00:00.000Z"&&JSON.parse(out.data.wqEdits).bank.he==="גדה (שלי)",J(Object.keys(out.data)));
 const pu=oc.find(x=>x.w==="purring"), cm=oc.find(x=>x.w==="complete one");
 check("D2. purring in the new file has the translation, the explanation, 3 sentences and `ex` = the first one; the complete word is untouched",pu.he==="גרגור"&&pu.m.startsWith("הקול הרך")&&pu.exs.length===3&&pu.ex==="The cat is purring."&&J(cm)===J(custom[2]),J(pu));
 check("D3. the original backup object was not changed (a copy is written)",J(backup)===J(mkBackup(custom,{wqDeleted:J(["antipathy"]),wqEdits:J({bank:{he:"גדה (שלי)"}})})));
 // a built-in word with an empty field: the patch goes to wqEdits and keeps the edit that was there
 const fake={starter:[],legacy:[{w:"bank",he:"גדה",ex:"x y."}]};
 const bb=mkBackup([],{wqEdits:J({bank:{he:"שלי"}})});
 const rb=await F.runFill({backup:bb,ask:async()=>({ok:true,result:{source:"ai",answer:ans({explanation_he:"הסבר חדש.",sentences:["A bank."]})}}),bi:fake});
 const ob=F.buildOutput(bb,rb.patches), eb=JSON.parse(ob.data.wqEdits);
 check("D4. a built-in word: the new explanation goes into wqEdits next to the edit that was already there (your translation stays)",eb.bank.he==="שלי"&&eb.bank.m==="הסבר חדש."&&J(rb.patches.bank)===J({m:"הסבר חדש."}),J([eb,rb.patches]));
 const txt=F.reportText(r.report,"x-filled.json");
 check("D5. the report lists what was filled, what the AI did not agree with, the misspelling and the word the server refused, and how to restore",/Filled/.test(txt)&&/yours: עצוב/.test(txt)&&/did you mean "the"/.test(txt)&&/bad_word!/.test(txt)&&/REPLACES everything/.test(txt),txt.slice(0,300));

 // ---- E. the command line ----
 check("E1. the arguments: --dry-run FILE, and EMAIL FILE with the options; anything else prints how to use it",F.parseArgs(["--dry-run","a.json"]).dry===true&&F.parseArgs(["me@x.com","a.json","--max","5"]).max===5&&F.parseArgs(["me@x.com","a.json","--out","o.json"]).out==="o.json"&&!!F.parseArgs(["a.json"]).error&&!!F.parseArgs([]).error);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"wq-fill-")), file=path.join(tmp,"b.json"); fs.writeFileSync(file,J(backup));
 const cli=spawnSync(process.execPath,[path.join(__dirname,"..","scripts","fill-words.js"),"--dry-run",file],{encoding:"utf8"});
 check("E2. --dry-run prints the counts, needs no password, writes nothing, and says how many days the limit means",cli.status===0&&/Words in the backup: 24\. Complete: 19\. With something empty: 5\./.test(cli.stdout)&&/the server would not accept: bad_word!/.test(cli.stdout)&&/1 day/.test(cli.stdout)&&fs.readdirSync(tmp).join()==="b.json",cli.stdout+cli.stderr);

 // ---- F. the new file in the real app: a backup made by the app, filled by the script, restored in the app ----
 const app=await openApp({pack:"raw",storage:{wqPack:"legacy",wqCustom:J(custom.slice(0,2).concat([custom[5]])),wqStats:J({purring:[[1,"2026-11-01"],[0,"2026-11-02"]]}),wqTab:"cards"}}); const p=app.page; p.setDefaultTimeout(6000);
 const real=JSON.parse(await p.evaluate(()=>JSON.stringify(buildBackup())));
 const rr=await F.runFill({backup:real,ask,bi});
 const fixed=F.buildOutput(real,rr.patches);
 check("F1. a backup made by the real app is read by the script and filled (purring, quiver, lonely)",J(Object.keys(rr.patches).sort())===J(["lonely","purring","quiver"]),J(Object.keys(rr.patches)));
 const res=await p.evaluate((o)=>{ const parsed=parseBackup(JSON.stringify(o)); if(!parsed.ok) return {ok:false,error:parsed.error}; return {ok:restoreBackup(parsed.data),summary:parsed.summary}; },fixed);
 await p.reload(); await p.waitForTimeout(300);
 const st=await p.evaluate(()=>({w:["purring","quiver","lonely"].map(n=>{ const x=allWords.find(y=>y.w===n); return x?{n,he:x.he,m:x.m,exs:x.exs.length,ex:x.ex}:null; }),stats:localStorage.getItem("wqStats"),voice:localStorage.getItem("wqVoice")}));
 check("F2. the app accepts the new file (restore works) and shows the filled words: purring and quiver complete, lonely keeps its own translation",res.ok===true&&st.w[0].he==="גרגור"&&st.w[0].exs===3&&st.w[0].ex==="The cat is purring."&&st.w[1].he==="לרעוד"&&st.w[1].m.includes("משמעות נוספת")&&st.w[2].he==="עצוב"&&st.w[2].exs===3,J([res,st.w]));
 check("F3. the progress is exactly as it was in the file (nothing lost)",st.stats===real.data.wqStats,st.stats);
 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); fs.rmSync(tmp,{recursive:true,force:true}); done();
})().catch(e=>{ check("the fill-words test itself crashed",false,String(e&&e.stack||e)); done(); });
