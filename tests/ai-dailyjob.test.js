const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
// Daily report, step 5: THE DAILY JOB (functions/src/dailyjob.js). Everything it touches is handed to it (the database, the clock, the names, the mailer, the log),
// so it is tested here with a fake database, fake names and a fake mailer: the real data of the three sample days goes in, one email comes out.
//   runDailyReport(deps, { sendTime })  ->  { day, status: "sent" | "dry-run" | "already-sent", subject, errors, rows, htmlBytes }
// The settings are the document config/report: { to, from?, dryRun?, alertUsd? }. ONLY an explicit dryRun: false really sends (the safe way round).
const {runDailyReport,peopleFromAuth}=require("../functions/src/dailyjob");
const {makeDb}=require("../functions/src/db");
const inc=require("../functions/src/incidents");
const {windowStart,shiftDay}=require("../functions/src/report");
const {makeFakeFirestore}=require("./fake-firestore");
const {usage,incidents,people,limits,dd}=require("./report-fixtures");

const NOW=new Date("2026-12-22T06:00:00Z");   // 08:00 in Israel on Dec 22: the report is about Dec 21 (the CHECK day of the approved mock)
const OWNER="owner@example.com";

// a pretend world: the sample days in a fake database, fake names, a mailer that writes down what it was asked to do
function world({config,now,seed,peopleMap,lookUp,wrapDb,sendFails}={}){
 const f=makeFakeFirestore(), real=makeDb(f.firestore,f.FieldValue), db=wrapDb?wrapDb(real):real;
 if(seed!==false){
  for(const r of usage) f.data.set(`usage/${r.uid}_${r.day}`,{...r});
  for(const r of incidents) f.data.set("incidents/"+inc.docId(r.day,r.kind,r.uid,r.detail),{...r});
 }
 if(config!==undefined&&config!==null) f.data.set("config/report",config);
 const sent=[], dry=[], mailerFor=[], logs=[], asked=[];
 const mailer={ send:async(m)=>{ if(sendFails) throw sendFails; sent.push(m); return {sent:true,messageId:"id1"}; }, dryRun:async(m)=>{ dry.push(m); return {sent:false,to:m.to,subject:m.subject,htmlBytes:Buffer.byteLength(m.html),textBytes:Buffer.byteLength(m.text),rawBytes:9}; } };
 const pm=peopleMap||people;
 const deps={ now:()=>now||NOW, db, mailerFor:(c)=>{ mailerFor.push(c); return mailer; }, log:(...a)=>logs.push(a.join(" ")),
  lookUpPeople:lookUp||(async(uids)=>{ asked.push(uids); return Object.fromEntries(uids.map((u)=>[u,pm[u]||{deleted:true}])); }) };
 return {f,db,deps,sent,dry,mailerFor,logs,asked,data:f.data};
}
const run=(w)=>runDailyReport(w.deps,{sendTime:"08:00"});
const fails=async(w)=>{ try{ await run(w); return null; }catch(e){ return e; } };

(async()=>{
 // ---- the normal day: a real send ----
 {
  const w=world({config:{to:OWNER,dryRun:false}}); const r=await run(w);
  check("a real run reads yesterday (Dec 21, Israel day), builds the report and sends ONE email to the owner",r.status==="sent"&&r.day==="2026-12-21"&&w.sent.length===1&&w.dry.length===0&&w.sent[0].to===OWNER,JSON.stringify(r));
  const m=w.sent[0];
  check("... with the approved subject and the approved words in the HTML and the text",m.subject==="[CHECK] Slay the Word · Mon 21 Dec · 2 errors · $0.21"&&m.html.includes("Stories came out with missing words")&&m.html.includes("Someone used the AI without signing in")&&m.text.includes("2 stories had missing words. Cost is normal.")&&m.html.includes("Sent 08:00 Israel time"),m.subject);
  check("... the people are named from their email (dana.k, noam77, tal_b), and no person id is anywhere in the email",/dana\.k/.test(m.html)&&/noam77/.test(m.html)&&/tal_b/.test(m.html)&&!/\bu[1-5]\b/.test(m.html+m.text),"");
  check("... the mailer is made for the sender address (here the same address as the recipient) and nothing more",w.mailerFor.length===1&&w.mailerFor[0].user===OWNER&&Object.keys(w.mailerFor[0]).join()==="user",JSON.stringify(w.mailerFor));
  check("... only the people that appear in that day's problems were looked up (3 ids: u1, u2, u3), once",w.asked.length===1&&JSON.stringify(w.asked[0].slice().sort())===JSON.stringify(["u1","u2","u3"]),JSON.stringify(w.asked));
  const rec=w.data.get("reportRuns/2026-12-21");
  check("the run is written down for that day: status 'sent', the time and the numbers, and nothing personal",!!rec&&rec.status==="sent"&&rec.day==="2026-12-21"&&rec.errors===2&&rec.subject===m.subject&&!JSON.stringify(rec).includes("@")&&!/dana|noam|tal_b/.test(JSON.stringify(rec)),JSON.stringify(rec));
  const again=await run(w);
  check("a second run for the same day does nothing (a retry can never send a second email): 'already-sent'",again.status==="already-sent"&&w.sent.length===1,JSON.stringify(again));
 }

 // ---- what is read ----
 {
  const calls=[]; const w=world({config:{to:OWNER,dryRun:false},wrapDb:(real)=>({...real,usageBetween:async(a,b)=>{ calls.push(["usage",a,b]); return real.usageBetween(a,b); },incidentsBetween:async(a,b)=>{ calls.push(["incidents",a,b]); return real.incidentsBetween(a,b); }})});
  await run(w);
  check("it reads the usage and the problems from windowStart(day) to the day (the month so far AND the 14 days of the charts)",JSON.stringify(calls)===JSON.stringify([["usage",windowStart("2026-12-21"),"2026-12-21"],["incidents",windowStart("2026-12-21"),"2026-12-21"]])&&windowStart("2026-12-21")==="2026-12-01",JSON.stringify(calls));
  const s=world({config:{to:OWNER,dryRun:false},now:new Date("2026-07-16T05:00:00Z"),seed:false}); const r=await run(s);
  check("summer time: 08:00 in Israel is 05:00 UTC, and the report is about the day before (Jul 15)",r.day==="2026-07-15"&&s.sent[0].subject.includes("Wed 15 Jul"),r.day+" "+(s.sent[0]&&s.sent[0].subject));
  const sixish=world({config:{to:OWNER,dryRun:false},now:new Date("2026-12-22T21:59:00Z"),seed:false}), late=await run(sixish);
  check("the day is the ISRAEL day (23:59 on Dec 22 in Israel is still Dec 22, so the report is about Dec 21)",late.day==="2026-12-21");
 }

 // ---- the safe way round: only an explicit false sends ----
 {
  const cases=[["no dryRun field",{to:OWNER}],["dryRun true",{to:OWNER,dryRun:true}],["dryRun the text 'false'",{to:OWNER,dryRun:"false"}],["dryRun 0",{to:OWNER,dryRun:0}],["dryRun null",{to:OWNER,dryRun:null}]];
  const outs=[]; for(const [name,cfg] of cases){ const w=world({config:cfg}); const r=await run(w); outs.push([name,r.status,w.sent.length,w.dry.length]); }
  check("without an explicit 'dryRun: false' nothing is ever sent: the whole email is built and checked, and the run is a 'dry-run'",outs.every(([,st,s,d])=>st==="dry-run"&&s===0&&d===1),JSON.stringify(outs));
  const w=world({config:{to:OWNER}}); await run(w);
  const rec=w.data.get("reportRuns/2026-12-21");
  check("a dry run is written down as 'dry-run' (so the real run can still send the same day), and it keeps no old data away",!!rec&&rec.status==="dry-run"&&w.dry[0].subject.startsWith("[CHECK]"),JSON.stringify(rec));
  const real=world({config:{to:OWNER,dryRun:false}}); real.data.set("reportRuns/2026-12-21",{day:"2026-12-21",status:"dry-run"});
  const r2=await run(real);
  check("after a dry run the real run for the same day does send",r2.status==="sent"&&real.sent.length===1&&real.data.get("reportRuns/2026-12-21").status==="sent");
 }

 // ---- the settings ----
 {
  const bad=[["no settings document",undefined],["an empty document",{}],["no 'to'",{dryRun:false}],["an empty 'to'",{to:"",dryRun:false}],["'to' is not an address",{to:"nobody",dryRun:false}],["'to' with a hidden extra header",{to:"a@example.com\nBcc: x@example.com",dryRun:false}],["'to' is a number",{to:5,dryRun:false}]];
  const res=[]; for(const [name,cfg] of bad){ const w=world({config:cfg}); const e=await fails(w); res.push({name,e,sent:w.sent.length+w.dry.length,runs:[...w.data.keys()].filter((k)=>k.startsWith("reportRuns/")).length,mailers:w.mailerFor.length}); }
  check("a missing or wrong 'to' stops the run with a clear message that points at config/report, before anything is built, sent or written",res.every((x)=>!!x.e&&/config\/report/.test(x.e.message)&&x.sent===0&&x.runs===0&&x.mailers===0),JSON.stringify(res.map((x)=>[x.name,x.e&&x.e.message,x.sent,x.runs])));
  check("... and the message never repeats what was typed (an address, a header)",res.every((x)=>!/example\.com|Bcc/.test(x.e.message)));
  const w=world({config:{to:OWNER,from:"sender@example.com",dryRun:false}}); await run(w);
  check("'from' is the Gmail account that owns the app password; the mail goes to 'to'",w.mailerFor[0].user==="sender@example.com"&&w.sent[0].to===OWNER);
  const l=world({config:{to:OWNER,dryRun:false,alertUsd:0.2}}); await run(l);
  check("'alertUsd' is the cost warning level: at $0.20 the $0.21 day is an ACTION day",l.sent[0].subject.startsWith("[ACTION]")&&l.sent[0].text.includes("Cost is over your $0.20 level."),l.sent[0].subject);
  const e=world({config:{to:OWNER,dryRun:false,alertUsd:"lots"}}); await run(e);
  check("a level that is not a number is ignored (the default $0.50 is used)",e.sent[0].subject.startsWith("[CHECK]")&&e.sent[0].text.includes("Cost is normal."));
 }

 // ---- a quiet day is still sent ----
 {
  const w=world({config:{to:OWNER,dryRun:false},seed:false}); const r=await run(w);
  check("a day with no use at all still sends an email: ALL GOOD, 0 errors, $0.00 (a missing email must mean 'the report is broken', never 'quiet')",r.status==="sent"&&w.sent[0].subject==="[OK] Slay the Word · Mon 21 Dec · 0 errors · $0.00"&&w.sent[0].html.includes("ALL GOOD"),w.sent[0]&&w.sent[0].subject);
  check("... and no names were looked up (nobody to name, so Authentication is not even asked)",w.asked.length===0,JSON.stringify(w.asked));
 }

 // ---- the names ----
 {
  const w=world({config:{to:OWNER,dryRun:false},lookUp:async()=>{ throw new Error("permission denied: secret details"); }}); const r=await run(w);
  check("if the names cannot be looked up the report is STILL sent, with 'Unknown user', and the log says so without the error's details",r.status==="sent"&&w.sent[0].html.includes("Unknown user")&&w.logs.some((l)=>/could not look up the names/.test(l))&&!w.logs.some((l)=>/secret details/.test(l)),w.logs.join(" | "));
  const d=world({config:{to:OWNER,dryRun:false},peopleMap:{u1:{email:"dana.k@example.com"},u2:{deleted:true},u3:{}}}); await run(d);
  check("a deleted account is 'Deleted user' and an account with no email is 'No email'",d.sent[0].html.includes("Deleted user")&&d.sent[0].html.includes("No email")&&d.sent[0].html.includes("dana.k"));
 }

 // ---- when things go wrong ----
 {
  const boom=new Error("sending the report failed: Invalid login ***"); boom.code="EAUTH";
  const w=world({config:{to:OWNER,dryRun:false},sendFails:boom}); const e=await fails(w);
  check("if Gmail refuses, the job FAILS (so the scheduler tries again and the logs show it), and nothing is written down as sent",e===boom&&!w.data.has("reportRuns/2026-12-21"),String(e&&e.message));
  const s=world({config:{to:OWNER,dryRun:false},wrapDb:(real)=>({...real,putReportRun:async()=>{ throw new Error("db down"); }})}); const r=await run(s);
  check("if the email WAS sent but the note about it cannot be saved, the job does not fail (a retry would send a second email); the log says so",r.status==="sent"&&s.sent.length===1&&s.logs.some((l)=>/could not save the run note/.test(l)),s.logs.join(" | "));
 }

 // ---- housekeeping: old problem records are removed ----
 {
  const w=world({config:{to:OWNER,dryRun:false}});
  const old="incidents/2026-11-01_ai-busy_u1", edge="incidents/2026-11-06_ai-busy_u1", newer="incidents/2026-11-10_ai-busy_u1";
  for(const [k,day] of [[old,"2026-11-01"],[edge,"2026-11-06"],[newer,"2026-11-10"]]) w.data.set(k,{day,kind:"ai-busy",uid:"u1",count:1,firstAt:NOW,lastAt:NOW,detail:""});
  await run(w);
  check("after a real send, problem records older than 45 days are deleted (Nov 1 goes; Nov 6, exactly 45 days back, and newer ones stay)",!w.data.has(old)&&w.data.has(edge)&&w.data.has(newer)&&shiftDay("2026-12-21",-45)==="2026-11-06",[...w.data.keys()].filter((k)=>k.startsWith("incidents/2026-11")).join());
  const d=world({config:{to:OWNER}}); d.data.set(old,{day:"2026-11-01",kind:"ai-busy",uid:"u1",count:1,firstAt:NOW,lastAt:NOW,detail:""}); await run(d);
  check("a dry run deletes nothing",d.data.has(old));
  const f=world({config:{to:OWNER,dryRun:false},wrapDb:(real)=>({...real,deleteIncidentsBefore:async()=>{ throw new Error("nope"); }})}); const r=await run(f);
  check("if the clean-up fails the report is still sent and the log says so",r.status==="sent"&&f.sent.length===1&&f.logs.some((l)=>/could not remove old problem records/.test(l)));
 }

 // ---- the log: numbers and words only ----
 {
  const w=world({config:{to:OWNER,dryRun:false}}); await run(w);
  const text=w.logs.join("\n");
  check("the log has one summary line with the day, the status and the numbers",w.logs.some((l)=>/daily report/.test(l)&&/2026-12-21/.test(l)&&/sent/.test(l)&&/"errors":2/.test(l)),text);
  check("... and never an address, a name, an id or a password",!/@|dana|noam|tal_b|\bu[1-5]\b|example\.com/.test(text),text);
 }

 // ---- the database part of the job ----
 {
  const f=makeFakeFirestore(), db=makeDb(f.firestore,f.FieldValue);
  check("no settings document: getReportConfig gives null; a run that was never made gives null",(await db.getReportConfig())===null&&(await db.getReportRun("2026-12-21"))===null);
  f.data.set("config/report",{to:OWNER,dryRun:false});
  await db.putReportRun("2026-12-21",{status:"sent",errors:2});
  check("the settings and the run note are read and written back as they are (the note also has its day)",(await db.getReportConfig()).to===OWNER&&JSON.stringify(await db.getReportRun("2026-12-21"))===JSON.stringify({day:"2026-12-21",status:"sent",errors:2}));
  for(const day of ["2026-10-01","2026-11-05","2026-11-06","2026-12-01"]) f.data.set("incidents/"+day+"_ai-busy_u1",{day,kind:"ai-busy",uid:"u1",count:1,detail:""});
  const n=await db.deleteIncidentsBefore("2026-11-06");
  check("deleteIncidentsBefore removes the records of days BEFORE the given day, tells how many, and keeps the rest",n===2&&![...f.data.keys()].some((k)=>k.includes("2026-10-01")||k.includes("2026-11-05"))&&f.data.has("incidents/2026-11-06_ai-busy_u1")&&f.data.has("incidents/2026-12-01_ai-busy_u1"),String(n));
  for(let i=0;i<7;i++) f.data.set("incidents/2025-01-0"+(i+1)+"_ai-busy_u1",{day:"2025-01-0"+(i+1),kind:"ai-busy",uid:"u1",count:1,detail:""});
  check("... at most the number it is told to remove in one go (a safety limit)",(await db.deleteIncidentsBefore("2026-01-01",3))===3&&[...f.data.keys()].filter((k)=>k.startsWith("incidents/2025")).length===4);
 }

 // ---- looking up the names with Firebase Authentication ----
 {
  const calls=[]; const auth={getUsers:async(ids)=>{ calls.push(ids.length); const users=ids.filter((x)=>!x.uid.startsWith("gone")&&!x.uid.startsWith("bare")).map((x)=>({uid:x.uid,email:x.uid+"@example.com"})).concat(ids.filter((x)=>x.uid.startsWith("bare")).map((x)=>({uid:x.uid}))); return {users,notFound:ids.filter((x)=>x.uid.startsWith("gone")).map((x)=>({uid:x.uid}))}; }};
  const ids=[...Array.from({length:150},(_,i)=>"p"+i),"gone1","bare1"];
  const r=await peopleFromAuth(auth,ids);
  check("peopleFromAuth asks in chunks of at most 100 ids and sorts the answers: an account with an email, a deleted account (not found), an account with no email",JSON.stringify(calls)===JSON.stringify([100,52])&&r.p0.email==="p0@example.com"&&r.gone1.deleted===true&&r.bare1.email===""&&Object.keys(r).length===152,JSON.stringify(calls));
  check("no ids, no questions",JSON.stringify(await peopleFromAuth(auth,[]))==="{}"&&calls.length===2);
  let err=null; try{ await peopleFromAuth({getUsers:async()=>{ throw new Error("denied"); }},["x"]); }catch(e){ err=e; }
  check("if Authentication refuses, the error is passed on (the job catches it and goes on without names)",!!err&&err.message==="denied");
 }

 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,4).join(" / "):String(e)); done(); });
