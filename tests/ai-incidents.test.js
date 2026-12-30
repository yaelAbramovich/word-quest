const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
// Daily report, step 2: the server writes a small record whenever something goes wrong (collection "incidents"),
// splits the AI cost into stories / new words / wasted tries, and keeps the cost of an earlier try when a later try breaks.
// One record per DAY, KIND and PERSON: { day, kind, uid, count, firstAt, lastAt, detail }. It holds no word, no story text and no email.
const {handle,MSG,noteUnexpected}=require("../functions/src/engine");
const {makeDb}=require("../functions/src/db");
const {makeFakeFirestore}=require("./fake-firestore");
const {makeFakeClaude,goodWord,goodStory,COST}=require("./fake-claude");

const T0=new Date("2026-12-16T10:00:00Z"), DAY="2026-12-16";
function mk(script,wrapDb){
 const f=makeFakeFirestore(), real=makeDb(f.firestore,f.FieldValue), claude=makeFakeClaude(script), clock={t:new Date(T0)}, logs=[];
 const db=wrapDb?wrapDb(real):real;
 return {data:f.data,claude,clock,logs,db,deps:{now:()=>clock.t,db,claude,log:(...a)=>logs.push(a.join(" "))}};
}
const as=(uid,job,data)=>({uid,email:uid+"@example.com",job,data:{job,...data}});
const fails=async(m,req)=>{ try{ await handle(req,m.deps); return null; }catch(e){ return e; } };
const safe=(p)=>p.then((r)=>r,(e)=>({error:e}));
const near=(a,b)=>Math.abs(a-b)<1e-12;
const ask=(m,uid,w)=>safe(handle(as(uid,"word",{word:w}),m.deps));
// the record of a kind for a person on the test day; for the kinds told apart by their detail the name has a short ending, so look it up by its start
const incOf=(m,kind,uid)=>{ const p="incidents/"+DAY+"_"+kind+"_"+(uid||"none"); const k=[...m.data.keys()].find((x)=>x===p||x.startsWith(p+"_")); return k?m.data.get(k):undefined; };
const incKeys=(m)=>[...m.data.keys()].filter((k)=>k.startsWith("incidents/"));
const usage=(m,uid)=>m.data.get("usage/"+uid+"_"+DAY)||{};
const lacking=(input)=>goodStory(input.words.map((w)=>(w==="feeble"?"tired":w)));       // leaves one group word out
const tiny=(input)=>{ const g=goodStory(input.words); return {...g,sentences:g.sentences.slice(0,5)}; };   // far too short
const busy=()=>{ throw new Error("529 Overloaded"); };

(async()=>{
 // ---- the database: one record per day, kind and person; the numbers are added up ----
 {
  const f=makeFakeFirestore(), db=makeDb(f.firestore,f.FieldValue);
  const t1=new Date("2026-12-16T10:00:00Z"), t2=new Date("2026-12-16T10:05:00Z");
  check("the database can add a problem and read problems back",typeof db.addIncident==="function"&&typeof db.incidentsBetween==="function");
  await db.addIncident({day:DAY,kind:"ai-busy",uid:"u1",detail:"529 Overloaded",at:t1});
  let r=f.data.get("incidents/"+DAY+"_ai-busy_u1");
  check("the first problem makes one record: count 1, first and last time are the same",!!r&&r.count===1&&+r.firstAt===+t1&&+r.lastAt===+t1&&r.day===DAY&&r.kind==="ai-busy"&&r.uid==="u1"&&r.detail==="529 Overloaded",JSON.stringify(r));
  await db.addIncident({day:DAY,kind:"ai-busy",uid:"u1",detail:"529 again",at:t2});
  r=f.data.get("incidents/"+DAY+"_ai-busy_u1");
  check("the same problem again is added to the SAME record: count 2, first time kept, last time moved, detail is the latest",r.count===2&&+r.firstAt===+t1&&+r.lastAt===+t2&&r.detail==="529 again",JSON.stringify(r));
  await db.addIncident({day:DAY,kind:"ai-busy",uid:"u2",detail:"",at:t1});
  await db.addIncident({day:DAY,kind:"no-sign-in",uid:null,detail:"",at:t1});
  await db.addIncident({day:"2026-12-17",kind:"ai-busy",uid:"u1",detail:"",at:t2});
  const keys=[...f.data.keys()].filter((k)=>k.startsWith("incidents/")).sort();
  check("another person, a call with no person and another day each get their own record (4 in all)",keys.length===4&&keys.includes("incidents/"+DAY+"_no-sign-in_none")&&keys.includes("incidents/2026-12-17_ai-busy_u1"),keys.join());
  // kinds told apart by their detail: two different AI errors are two records, the same one twice is one record
  await db.addIncident({day:DAY,kind:"ai-error",uid:"u1",detail:"401 invalid x-api-key",at:t1});
  await db.addIncident({day:DAY,kind:"ai-error",uid:"u1",detail:"Request timed out.",at:t1});
  await db.addIncident({day:DAY,kind:"ai-error",uid:"u1",detail:"Request timed out.",at:t2});
  const e1=f.data.get("incidents/"+DAY+"_ai-error_u1_401_invalid_x-api-key"), e2=f.data.get("incidents/"+DAY+"_ai-error_u1_Request_timed_out.".replace(".","_"));
  check("a wrong-key error and a timeout are two records; the timeout twice is one record with count 2",!!e1&&e1.count===1&&!!e2&&e2.count===2,[...f.data.keys()].filter((k)=>k.includes("ai-error")).join());
  check("a record holds exactly: day, kind, uid, count, firstAt, lastAt, detail (a call with no person has uid null)",Object.keys(f.data.get("incidents/"+DAY+"_ai-busy_u2")).sort().join()==="count,day,detail,firstAt,kind,lastAt,uid"&&f.data.get("incidents/"+DAY+"_no-sign-in_none").uid===null);
  const one=await db.incidentsBetween(DAY,DAY), two=await db.incidentsBetween(DAY,"2026-12-17"), none=await db.incidentsBetween("2026-12-20","2026-12-21");
  check("incidentsBetween gives only the records of the days asked for (both days included)",one.length===5&&one.every((x)=>x.day===DAY)&&two.length===6&&none.length===0,[one.length,two.length,none.length].join());
  // two problems at the same moment must both be counted
  const f2=makeFakeFirestore(), db2=makeDb(f2.firestore,f2.FieldValue);
  await Promise.all(Array.from({length:20},()=>db2.addIncident({day:DAY,kind:"ai-busy",uid:"u1",detail:"",at:t1})));
  check("20 problems at the same moment make count 20 (none is lost)",f2.data.get("incidents/"+DAY+"_ai-busy_u1").count===20);
 }
 {
  const f=makeFakeFirestore(), db=makeDb(f.firestore,f.FieldValue);
  await db.addCost("u1",DAY,0.05,{kind:"stories",wasted:0.02});
  await db.addCost("u1",DAY,0.01,{kind:"words",wasted:0});
  await db.addCost("u1",DAY,0.03);
  const u=f.data.get("usage/u1_"+DAY);
  check("the cost is split: total, stories, new words and wasted tries are each added up",near(u.costUsd,0.09)&&near(u.storiesCostUsd,0.05)&&near(u.wordsCostUsd,0.01)&&near(u.wastedUsd,0.02),JSON.stringify(u));
  check("the old way of calling it (no extra information) still moves only the total",near(u.costUsd,0.09)&&u.uid==="u1");
  await db.addCost("u2",DAY,0.01,{kind:"words",wasted:0});
  check("nothing wasted: no 'wasted' field is written",f.data.get("usage/u2_"+DAY).wastedUsd===undefined&&near(f.data.get("usage/u2_"+DAY).wordsCostUsd,0.01)&&f.data.get("usage/u2_"+DAY).storiesCostUsd===undefined,JSON.stringify(f.data.get("usage/u2_"+DAY)));
 }

 // ---- a call with no sign-in ----
 {
  const m=mk();
  const e1=await fails(m,{uid:undefined,job:"word",data:{job:"word",word:"quiver"}}), e2=await fails(m,{uid:undefined,job:"story",data:{job:"story",words:["bark"]}}), e3=await fails(m,null);
  check("a call with no sign-in is refused in Hebrew, as before",[e1,e2,e3].every((e)=>!!e&&e.code==="unauthenticated"&&e.message===MSG.signIn));
  const r=incOf(m,"no-sign-in",null);
  check("... and it is written down: one record 'no-sign-in' for nobody, count 3",!!r&&r.count===3&&r.uid===null&&r.kind==="no-sign-in"&&r.day===DAY,JSON.stringify(r));
  check("... and still nothing else happens: no AI call, no count, no cost, only that one record",m.claude.calls.length===0&&m.data.size===1&&incKeys(m).length===1,[...m.data.keys()].join());
 }
 // ---- a bad request is a mistake of the page, not a problem of the server: nothing is written ----
 {
  const m=mk(); const out=[];
  out.push(await fails(m,as("u1","word",{word:"a/b"}))); out.push(await fails(m,as("u1","dance",{}))); out.push(await fails(m,as("u1","story",{words:[]})));
  check("a bad word, an unknown job or a story with no words writes no problem record",out.every((e)=>e&&e.code==="invalid-input")&&m.data.size===0,[...m.data.keys()].join());
 }

 // ---- the daily limit ----
 {
  const m=mk(); m.data.set("config/limits",{wordsPerDay:1,storiesPerDay:1});
  await ask(m,"u1","quiver"); const e1=await fails(m,as("u1","word",{word:"bark"})), e2=await fails(m,as("u1","word",{word:"tide"}));
  check("the person's limit is still refused in Hebrew",!!e1&&e1.code==="limit-reached"&&e1.message===MSG.limit.words&&!!e2);
  const r=m.data.get("incidents/"+DAY+"_daily-limit_u1_words");
  check("... and each refusal is written down: 'daily-limit' for that person, count 2, detail 'words'",!!r&&r.count===2&&r.detail==="words"&&r.uid==="u1"&&r.kind==="daily-limit",JSON.stringify(r));
  await safe(handle(as("u1","story",{words:["bark"]}),m.deps)); await fails(m,as("u1","story",{words:["bark"]}));
  const rs=m.data.get("incidents/"+DAY+"_daily-limit_u1_stories");
  check("a refused story is a SEPARATE record (detail 'stories'), so the report can say which limit it was; the words record is untouched",!!rs&&rs.count===1&&rs.detail==="stories"&&m.data.get("incidents/"+DAY+"_daily-limit_u1_words").count===2,JSON.stringify(rs));
 }
 {
  const m=mk(); m.data.set("config/limits",{allWordsPerDay:1});
  await ask(m,"u1","quiver"); const e=await fails(m,as("u4","word",{word:"bark"}));
  const r=incOf(m,"daily-limit-all","u4");
  check("the limit for everybody together is its own kind, for the person who was refused",!!e&&e.message===MSG.limitAll&&!!r&&r.count===1&&r.detail==="words"&&r.uid==="u4"&&!incOf(m,"daily-limit","u4"),JSON.stringify(r));
 }

 // ---- the AI itself fails ----
 {
  const m=mk(busy); const e=await fails(m,as("u1","word",{word:"quiver"}));
  const r=incOf(m,"ai-busy","u1");
  check("the AI is overloaded: the person still gets the Hebrew 'try again' and the use is given back",!!e&&e.code==="failed"&&e.message===MSG.failed&&usage(m,"u1").words===0);
  check("... and it is written down as 'ai-busy' for that person, with the AI's own short message as the detail",!!r&&r.count===1&&r.detail==="529 Overloaded"&&r.uid==="u1",JSON.stringify(r));
  check("... the server log line is exactly as before",m.logs.length===1&&m.logs[0]==="the AI call failed: 529 Overloaded",m.logs.join("|"));
  const m2=mk(()=>{ throw new Error("boom"); }); await fails(m2,as("u1","word",{word:"quiver"}));
  const r2=incOf(m2,"ai-error","u1");
  check("any other AI failure is 'ai-error', with the short message",!!r2&&r2.detail==="boom"&&!incOf(m2,"ai-busy","u1"),JSON.stringify(r2));
  const m3=mk(()=>{ throw new Error("x".repeat(500)); }); await fails(m3,as("u1","word",{word:"quiver"}));
  check("a very long AI message is cut to 100 characters",incOf(m3,"ai-error","u1").detail.length===100);
 }
 // ---- the AI answers, but the answer fails our checks ----
 {
  const m=mk((k,input)=>lacking(input)); const e=await fails(m,as("u1","story",{words:["daisy chain","feeble"]}));
  const r=incOf(m,"story-missing-words","u1");
  check("a story that leaves out a word, three times: 'story-missing-words', the detail is the NAMES of the failed checks",!!e&&e.code==="failed"&&!!r&&r.count===1&&r.detail.includes("Uses every group word")&&!incOf(m,"story-bad","u1"),JSON.stringify(r));
  check("... the detail has no group word and no story text",!/feeble|daisy|tired|Tom/.test(JSON.stringify(r)),JSON.stringify(r));
  const s=mk((k,input)=>tiny(input)); await fails(s,as("u1","story",{words:["bark"]}));
  const rs=incOf(s,"story-bad","u1");
  check("a story that fails for another reason (far too short) is 'story-bad' and says which check",!!rs&&rs.detail.includes("Story is 70 to 140 words")&&!incOf(s,"story-missing-words","u1"),JSON.stringify(rs));
  const w=mk((k,input)=>goodWord(input,{sentences:[]})); await fails(w,as("u1","word",{word:"quiver"}));
  const rw=incOf(w,"word-bad","u1");
  check("a word that fails the checks twice is 'word-bad'",!!rw&&rw.detail.includes("Exactly 3 sentences"),JSON.stringify(rw));
 }
 {
  const m=mk((k,input,fb,n)=>(n===1?lacking(input):goodStory(input.words))); const r=await safe(handle(as("u1","story",{words:["daisy chain","feeble"]}),m.deps));
  check("a story that fails once but passes on the next try is NOT a problem: no record at all",!!r.story&&incKeys(m).length===0,incKeys(m).join());
 }

 // ---- the cost: split, and the wasted tries ----
 {
  const m=mk(); await ask(m,"u1","quiver"); const u=usage(m,"u1");
  check("a word that works at once: the cost goes to 'new words' and nothing is wasted",near(u.costUsd,COST)&&near(u.wordsCostUsd,COST)&&u.storiesCostUsd===undefined&&u.wastedUsd===undefined,JSON.stringify(u));
  const m2=mk((k,input,fb,n)=>(n===1?goodWord(input,{translation_he:"לרעוד quiver"}):goodWord(input))); await ask(m2,"u1","quiver"); const u2=usage(m2,"u1");
  check("a word that works on the second try: 2 tries of cost, 1 try wasted",near(u2.costUsd,2*COST)&&near(u2.wordsCostUsd,2*COST)&&near(u2.wastedUsd,COST),JSON.stringify(u2));
  const m3=mk((k,input)=>goodWord(input,{sentences:[]})); await fails(m3,as("u1","word",{word:"quiver"})); const u3=usage(m3,"u1");
  check("a word that fails twice: both tries are cost and both are wasted",near(u3.costUsd,2*COST)&&near(u3.wordsCostUsd,2*COST)&&near(u3.wastedUsd,2*COST)&&u3.words===0,JSON.stringify(u3));
 }
 {
  const m=mk(); await safe(handle(as("u1","story",{words:["bark"]}),m.deps)); const u=usage(m,"u1");
  check("a story that works at once: the cost goes to 'stories', nothing wasted",near(u.costUsd,COST)&&near(u.storiesCostUsd,COST)&&u.wordsCostUsd===undefined&&u.wastedUsd===undefined,JSON.stringify(u));
  const m2=mk((k,input,fb,n)=>(n===1?lacking(input):goodStory(input.words))); await safe(handle(as("u1","story",{words:["daisy chain","feeble"]}),m2.deps)); const u2=usage(m2,"u1");
  check("a story that works on the second try: 2 tries of cost, 1 wasted",near(u2.costUsd,2*COST)&&near(u2.storiesCostUsd,2*COST)&&near(u2.wastedUsd,COST)&&u2.stories===1,JSON.stringify(u2));
  const m3=mk((k,input)=>tiny(input)); await fails(m3,as("u1","story",{words:["bark"]})); const u3=usage(m3,"u1");
  check("a story that fails three times: 3 tries of cost, all wasted, the use given back",near(u3.costUsd,3*COST)&&near(u3.storiesCostUsd,3*COST)&&near(u3.wastedUsd,3*COST)&&u3.stories===0,JSON.stringify(u3));
  check("the split always adds up: stories + new words = the total",[u,u2,u3].every((x)=>near((x.storiesCostUsd||0)+(x.wordsCostUsd||0),x.costUsd)));
 }
 {
  // the gap that is closed: the first try cost money, then the AI broke on the second try. That first try used to be lost.
  const m=mk((k,input,fb,n)=>(n===1?tiny(input):busy())); const e=await fails(m,as("u1","story",{words:["bark"]})); const u=usage(m,"u1");
  check("the AI breaks on the SECOND try: the first try's cost is still counted (total, stories, wasted) and the use is given back",!!e&&e.code==="failed"&&near(u.costUsd,COST)&&near(u.storiesCostUsd,COST)&&near(u.wastedUsd,COST)&&u.stories===0,JSON.stringify(u));
  check("... and the problem is 'ai-busy'",!!incOf(m,"ai-busy","u1")&&incKeys(m).length===1,incKeys(m).join());
 }

 // ---- problems that nobody planned for ----
 {
  const m=mk();
  await noteUnexpected({uid:"u1"},m.deps,new Error("kaboom")); await noteUnexpected({uid:undefined},m.deps,"just text");
  const a=incOf(m,"unexpected","u1"), b=incOf(m,"unexpected",null);
  check("an unexpected error is written down as 'unexpected' with its short message (for a person, or for nobody)",!!a&&a.detail==="kaboom"&&a.count===1&&!!b&&b.uid===null&&b.detail==="just text",JSON.stringify([a,b]));
  const broken={...m.deps,db:{...m.db,addIncident:async()=>{ throw new Error("db down"); }}};
  let threw=false; try{ await noteUnexpected({uid:"u1"},broken,new Error("k")); }catch(e){ threw=true; }
  check("writing a problem down never fails the call: a broken database is ignored",threw===false);
 }
 {
  // the person must always get the same answer as before, even when the database cannot take the note
  const wrap=(real)=>({...real,addIncident:async()=>{ throw new Error("db down"); }});
  const a=mk(null,wrap), e0=await fails(a,{uid:undefined,job:"word",data:{job:"word",word:"quiver"}});
  const b=mk(busy,wrap), e1=await fails(b,as("u1","word",{word:"quiver"}));
  const c=mk(null,wrap); c.data.set("config/limits",{wordsPerDay:0}); const e2=await fails(c,as("u1","word",{word:"quiver"}));
  const d=mk((k,input)=>tiny(input),wrap), e3=await fails(d,as("u1","story",{words:["bark"]}));
  check("when the database cannot take the note the person gets the same answers: not signed in, AI failed, limit reached, checks failed",!!e0&&e0.code==="unauthenticated"&&!!e1&&e1.code==="failed"&&!!e2&&e2.code==="limit-reached"&&!!e3&&e3.code==="failed",[e0,e1,e2,e3].map((e)=>e&&e.code).join());
  check("... and the cost and the given-back use are still right",near(usage(b,"u1").words||0,0)&&near(usage(d,"u1").costUsd,3*COST)&&usage(d,"u1").stories===0);
 }

 // ---- privacy: ids and numbers only ----
 {
  const m=mk(); m.data.set("config/limits",{wordsPerDay:1});
  await fails(m,{uid:undefined,job:"word",data:{job:"word",word:"quiver"}});
  await ask(m,"u1","quiver"); await fails(m,as("u1","word",{word:"bark"}));
  const b=mk(busy); await fails(b,as("u1","word",{word:"quiver"}));
  const s=mk((k,input)=>lacking(input)); await fails(s,as("u1","story",{words:["daisy chain","feeble"],topic:"the sea"}));
  const all=[m,b,s].flatMap((x)=>incKeys(x).map((k)=>x.data.get(k)));
  check("every problem record has only the 7 allowed fields",all.length>=4&&all.every((r)=>Object.keys(r).sort().join()==="count,day,detail,firstAt,kind,lastAt,uid"),all.map((r)=>Object.keys(r).join("/")).join(" | "));
  const text=JSON.stringify(all);
  check("no problem record holds an email address, a word, a topic or a story",!/@|example\.com|quiver|bark|feeble|daisy|the sea|Tom/.test(text),text.slice(0,200));
  check("the person is only an id (u1), never an email",all.filter((r)=>r.uid!==null).every((r)=>r.uid==="u1"));
 }

 done();
})();
