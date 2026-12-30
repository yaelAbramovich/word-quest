const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const {costSummary,previousDay,rangeStart}=require("../functions/src/report");
const {makeDb}=require("../functions/src/db");
const {handle,dayOf}=require("../functions/src/engine");
const {makeFakeFirestore}=require("./fake-firestore");
const {makeFakeClaude,COST}=require("./fake-claude");

const near=(a,b)=>Math.abs(a-b)<1e-9;
const D="2026-12-16";

(async()=>{
 // ---- days: "yesterday" is a date written as text (Israel days, like the usage records), so no clock tricks are needed ----
 {
  check("the day before: normal day, month start, year start, leap year",
   previousDay("2026-12-16")==="2026-12-15"&&previousDay("2026-12-01")==="2026-11-30"&&previousDay("2027-01-01")==="2026-12-31"&&previousDay("2028-03-01")==="2028-02-29");
  const refused=(f)=>{ try{ f(); return false; }catch(e){ return true; } };
  check("a day that is not written like 2026-12-16 is refused (not guessed)",refused(()=>previousDay("tomorrow"))&&refused(()=>previousDay("2026-13-45"))&&refused(()=>rangeStart(""))&&refused(()=>costSummary([],"x")));
  check("the first day to read is the start of the month, or the day before when that is earlier",
   rangeStart("2026-12-16")==="2026-12-01"&&rangeStart("2026-12-02")==="2026-12-01"&&rangeStart("2026-12-01")==="2026-11-30"&&rangeStart("2027-01-01")==="2026-12-31");
 }

 // ---- the cost summary: one day, the month so far, the day before ----
 const rows=[
  {uid:"u1",day:D,words:3,stories:1,costUsd:0.12},
  {uid:"u2",day:D,words:5,costUsd:0.01},
  {uid:"u3",day:D,reports:1},                         // no cost field at all
  {uid:"u1",day:"2026-12-15",words:2,stories:2,costUsd:0.20},
  {uid:"u1",day:"2026-12-01",words:1,costUsd:0.50},
  {uid:"u1",day:"2026-11-30",words:1,costUsd:9},      // last month: not in this month
  {uid:"u1",day:"2026-12-17",costUsd:7},              // after the report day: not counted
 ];
 {
  const s=costSummary(rows,D);
  check("the day: cost, words, stories, reports and how many people",s.day===D&&near(s.costUsd,0.13)&&s.words===8&&s.stories===1&&s.reports===1&&s.people===3,JSON.stringify(s));
  check("the month so far: only this month, up to and including the report day",near(s.month.costUsd,0.83)&&s.month.words===11&&s.month.stories===3&&s.month.days===3,JSON.stringify(s.month));
  check("the day before is shown for comparison",s.previous.day==="2026-12-15"&&near(s.previous.costUsd,0.20),JSON.stringify(s.previous));
  check("the summary holds no person ids",!JSON.stringify(s).includes("u1")&&!JSON.stringify(s).includes("u2"));
  check("a cost warning only when a number is given and the day is over it",
   costSummary(rows,D,{alertUsd:0.1}).overBudget===true&&costSummary(rows,D,{alertUsd:1}).overBudget===false&&costSummary(rows,D).overBudget===false);
 }
 {
  const s=costSummary([],D);
  check("a quiet day gives zeros, never NaN or undefined",s.costUsd===0&&s.words===0&&s.stories===0&&s.reports===0&&s.people===0&&s.month.costUsd===0&&s.month.days===0&&s.previous.costUsd===0&&s.overBudget===false,JSON.stringify(s));
 }
 {
  const bad=[null,undefined,{},{day:D},{uid:"x",day:D,costUsd:"abc",words:"5",stories:NaN,reports:-2},{uid:"y",day:D,costUsd:-3},{uid:"z",day:D,costUsd:Infinity},{uid:"w",day:D,words:1,costUsd:0.5}];
  let s=null,err=null; try{ s=costSummary(bad,D); }catch(e){ err=e; }
  check("wrong data in a record is ignored, not a crash: text, NaN, negative, infinite, missing day or id",!err&&s&&near(s.costUsd,0.5)&&s.words===1&&s.stories===0&&s.reports===0,err?String(err):JSON.stringify(s));
 }

 // ---- reading the records: only the "usage" collection, only the days asked for ----
 {
  const f=makeFakeFirestore(), db=makeDb(f.firestore,f.FieldValue);
  f.data.set("usage/u1_2026-12-16",{uid:"u1",day:"2026-12-16",words:1});
  f.data.set("usage/u1_2026-12-15",{uid:"u1",day:"2026-12-15",words:1});
  f.data.set("usage/u1_2026-12-01",{uid:"u1",day:"2026-12-01",words:1});
  f.data.set("usage/u1_2026-11-30",{uid:"u1",day:"2026-11-30",words:1});
  f.data.set("usage/u1_2026-12-17",{uid:"u1",day:"2026-12-17",words:1});
  f.data.set("usageAll/2026-12-16",{day:"2026-12-16",words:99});
  f.data.set("dictionary/quiver",{word:"quiver",day:"2026-12-16"});
  const got=await db.usageBetween("2026-12-01","2026-12-16");
  const days=got.map((r)=>r.day).sort();
  check("usageBetween gives the usage records of the days asked for (both ends included)",days.join()==="2026-12-01,2026-12-15,2026-12-16",days.join());
  check("... and nothing from usageAll or the dictionary",got.length===3&&got.every((r)=>r.uid==="u1"));
 }

 // ---- the whole way: real (pretend) AI answers are recorded by the engine, then summed ----
 {
  const f=makeFakeFirestore(), db=makeDb(f.firestore,f.FieldValue), claude=makeFakeClaude();
  const clock={t:new Date("2026-12-16T10:00:00Z")}, deps={now:()=>clock.t,db,claude,log:()=>{}};
  const ask=(uid,w)=>handle({uid,email:uid+"@example.com",job:"word",data:{job:"word",word:w}},deps);
  await ask("u1","quiver"); await ask("u1","gentle"); await ask("u2","brave");
  const day=dayOf(clock.t);
  const s=costSummary(await db.usageBetween(rangeStart(day),day),day);
  check("3 pretend AI words: the summary has 3 words, 2 people and the 3 recorded costs",day===D&&s.words===3&&s.people===2&&near(s.costUsd,3*COST),JSON.stringify(s));
 }
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
