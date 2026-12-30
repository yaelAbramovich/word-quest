const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
// Daily report, step 3: the report LOGIC (functions/src/digest.js). Plain code: data in, a "report model" out. No network, no database, no clock, no email.
// The email of step 4 only draws this model. The three sample days of the approved mock (https://claude.ai/artifact/1tr424K1hrHa7hZgkXdubC) are the main test:
// the same numbers go in and EXACTLY the approved words come out.
const {buildReport,money,nameFromEmail,timeRange,uidsToLookUp}=require("../functions/src/digest");
const {windowStart,shiftDay}=require("../functions/src/report");

const near=(a,b)=>Math.abs(a-b)<1e-9;
const refused=(f)=>{ try{ f(); return false; }catch(e){ return true; } };
const dd=(n)=>"2026-12-"+String(n).padStart(2,"0");
const at=(day,hm,off)=>new Date(`${day}T${hm}:00${off||"+02:00"}`);     // Israel winter time is UTC+2, summer time UTC+3

// ---- the sample data of the mock: one table per day ----
const COST=[null,.07,.09,.06,.08,.10,.04,.09,.06,.04,.09,.07,.03,.10,.05,.06,.15,.09,.60,.12,.03,.21];
const ERR =[null,0,0,1,0,0,1,0,0,2,0,0,1,0,0,1,0,0,17,0,0,2];
const WORDS_OWN={18:.0092,20:.0012,21:.0025};
const WORDS=COST.map((c,d)=>c===null?null:(WORDS_OWN[d]!==undefined?WORDS_OWN[d]:c*0.05));
const usage=[];
for(let d=1;d<=21;d++) for(const [uid,sh] of [["u1",.6],["u2",.4]]) usage.push({uid,day:dd(d),words:1,stories:1,costUsd:COST[d]*sh,wordsCostUsd:WORDS[d]*sh,storiesCostUsd:(COST[d]-WORDS[d])*sh});
const I=(day,kind,uid,count,first,last,detail,off)=>({day,kind,uid,count,firstAt:at(day,first,off),lastAt:at(day,last,off),detail:detail||""});
const incidents=[];
for(let d=1;d<=21;d++) if(ERR[d]>0&&d!==18&&d!==21) incidents.push(I(dd(d),"ai-busy","u4",ERR[d],"10:00","10:30","529 Overloaded"));   // the quiet days of the chart
incidents.push(I(dd(18),"unexpected","u3",1,"15:40","15:40","db exploded"));
incidents.push(I(dd(18),"story-missing-words","u1",1,"15:02","15:02","Uses every group word"),I(dd(18),"story-missing-words","u2",1,"16:40","16:40","Uses every group word"));
incidents.push(I(dd(18),"ai-busy","u1",4,"14:10","14:30","529 Overloaded"),I(dd(18),"ai-busy","u2",4,"14:20","14:52","529 Overloaded"),I(dd(18),"ai-busy","u3",3,"14:15","14:40","529 Overloaded"),I(dd(18),"ai-busy","u4",2,"14:25","14:45","529 Overloaded"),I(dd(18),"ai-busy","u5",1,"14:35","14:35","529 Overloaded"));
incidents.push(I(dd(21),"story-missing-words","u1",2,"15:02","18:40","Uses every group word"),I(dd(21),"no-sign-in",null,1,"16:05","16:05"),I(dd(21),"daily-limit","u2",1,"16:20","16:20","stories"),I(dd(21),"daily-limit","u3",1,"16:31","16:31","stories"));
const people={u1:{email:"dana.k@gmail.com"},u2:{email:"noam77@gmail.com"},u3:{email:"tal_b@gmail.com"},u4:{email:"mia@gmail.com"},u5:{email:"yoav@gmail.com"}};
const limits={wordsPerDay:30,storiesPerDay:5,reportsPerDay:5};
const rep=(day,extra)=>buildReport({day,usage,incidents,people,limits,levelUsd:0.5,...extra});
const rowsOf=(r)=>r.rows.map((x)=>({n:x.n,what:x.what,why:x.why,who:x.who}));
const INIT=["T","W","T","F","S","S","M"];

// a small world for single rules: one day, one person
const D="2026-12-16";
const mini=({cost,inc,usageRows,peopleMap,lim,level})=>buildReport({day:D,usage:usageRows||[{uid:"u1",day:D,costUsd:cost===undefined?0:cost}],incidents:inc||[],people:peopleMap||people,limits:lim||limits,levelUsd:level===undefined?0.5:level});
const bad=(kind,n,detail,uid)=>({day:D,kind,uid:uid===undefined?"u1":uid,count:n,firstAt:at(D,"10:00"),lastAt:at(D,"10:30"),detail:detail||""});

(async()=>{
 // ---- the small helpers ----
 check("money: the usual way ($0.21), zero ($0.00), under half a cent (<$0.01), bad numbers become $0.00",money(0.21)==="$0.21"&&money(2.2301)==="$2.23"&&money(12.5)==="$12.50"&&money(0)==="$0.00"&&money(0.0049)==="<$0.01"&&money(0.006)==="$0.01"&&money(0.0092)==="$0.01"&&money(NaN)==="$0.00"&&money(undefined)==="$0.00"&&money(-3)==="$0.00");
 check("a name from an email: only the part before the @, as typed",nameFromEmail("dana.k@gmail.com")==="dana.k"&&nameFromEmail("Noam77@Example.COM")==="Noam77"&&nameFromEmail("a@b")==="a"&&nameFromEmail("a@b@c.com")==="a");
 check("... a name longer than 16 characters is cut to 16 (15 letters and '…'); exactly 16 stays",nameFromEmail("abcdefghijklmnopqrstuvwxyz@x.com")==="abcdefghijklmno…"&&nameFromEmail("abcdefghijklmnop@x.com")==="abcdefghijklmnop"&&nameFromEmail("abcdefghijklmnopq@x.com")==="abcdefghijklmno…");
 check("... no email, or something that is not text, gives no name",nameFromEmail("")===""&&nameFromEmail(undefined)===""&&nameFromEmail(7)===""&&nameFromEmail("@x.com")==="");
 check("times are Israel times: one minute, a range, and summer time (UTC+3)",timeRange(at(D,"15:40"),at(D,"15:40"))==="15:40"&&timeRange(at(D,"15:02"),at(D,"18:40"))==="15:02 to 18:40"&&timeRange(new Date("2026-07-16T12:02:00Z"),new Date("2026-07-16T12:02:30Z"))==="15:02"&&timeRange(new Date("2026-12-16T13:02:00Z"),new Date("2026-12-16T13:02:00Z"))==="15:02");
 check("times can also come as Firestore timestamps (an object with toDate) or as milliseconds",timeRange({toDate:()=>at(D,"09:05")},{toDate:()=>at(D,"09:07")})==="09:05 to 09:07"&&timeRange(+at(D,"09:05"),+at(D,"09:05"))==="09:05");
 check("shiftDay moves a day by whole days, over month and year ends and a leap year",shiftDay("2026-12-21",-13)==="2026-12-08"&&shiftDay("2027-01-05",-13)==="2026-12-23"&&shiftDay("2028-03-01",-1)==="2028-02-29"&&shiftDay("2026-12-31",1)==="2027-01-01"&&shiftDay("2026-12-21",0)==="2026-12-21");
 check("windowStart: the first day to read = the start of the month or 13 days back, whichever is earlier (the chart and the month both fit)",windowStart("2026-12-21")==="2026-12-01"&&windowStart("2026-12-05")==="2026-11-22"&&windowStart("2027-03-01")==="2027-02-16"&&windowStart("2027-01-01")==="2026-12-19");
 check("a day that is not written like 2026-12-16 is refused",refused(()=>shiftDay("x",1))&&refused(()=>windowStart("2026-13-01"))&&refused(()=>buildReport({day:"tomorrow",usage:[],incidents:[]})));

 // ---- the three approved sample days: exactly the approved words come out ----
 {
  const r=rep(dd(21));
  check("CHECK day (Mon 21 Dec): the subject line, the status and the one-sentence summary",r.subject==="[CHECK] Slay the Word · Mon 21 Dec · 2 errors · $0.21"&&r.status==="check"&&r.tag==="CHECK"&&r.word==="CHECK"&&r.sentence==="2 stories had missing words. Cost is normal.",JSON.stringify([r.subject,r.status,r.sentence]));
  check("... the three numbers: errors 2, AI cost $0.21 (stories $0.21, new words <$0.01), this month $2.23 (stories $2.15, new words $0.08)",r.tiles.errors.value==="2"&&r.tiles.cost.value==="$0.21"&&r.split.day.stories==="$0.21"&&r.split.day.words==="<$0.01"&&r.tiles.month.value==="$2.23"&&r.split.month.stories==="$2.15"&&r.split.month.words==="$0.08",JSON.stringify([r.tiles,r.split]));
  check("... the rows: what, why and who, in the approved words and the approved order",JSON.stringify(rowsOf(r))===JSON.stringify([
   {n:2,what:"Stories came out with missing words",why:"The AI left words out on every try, 15:02 to 18:40.",who:"dana.k"},
   {n:1,what:"Someone used the AI without signing in",why:"The call had no sign-in, so it was refused, 16:05.",who:"Not signed in"},
   {n:2,what:"Players hit the daily limit",why:"They used all 5 stories for the day. This is normal.",who:"noam77, tal_b"}]),JSON.stringify(rowsOf(r)));
 }
 {
  const r=rep(dd(18));
  check("ACTION day (Fri 18 Dec): the subject line, the status and the summary (mostly the AI being too busy, cost over the level)",r.subject==="[ACTION] Slay the Word · Fri 18 Dec · 17 errors · $0.60"&&r.status==="action"&&r.word==="ACTION NEEDED"&&r.sentence==="Mostly the AI being too busy. Cost is over your $0.50 level.",JSON.stringify([r.subject,r.status,r.sentence]));
  check("... the numbers: errors 17, AI cost $0.60 in red (stories $0.59, new words $0.01), this month $1.87 (stories $1.80, new words $0.07)",r.tiles.errors.value==="17"&&r.tiles.errors.red===true&&r.tiles.cost.value==="$0.60"&&r.tiles.cost.red===true&&r.split.day.stories==="$0.59"&&r.split.day.words==="$0.01"&&r.tiles.month.value==="$1.87"&&r.split.month.stories==="$1.80"&&r.split.month.words==="$0.07",JSON.stringify([r.tiles,r.split]));
  check("... the rows: the unexpected error first, then the missing words, then the busy AI; who is sorted by how many, 3 names and '+2 more'",JSON.stringify(rowsOf(r))===JSON.stringify([
   {n:1,what:"Unexpected server error",why:"Cause not known. Details are in the Firebase log, 15:40.",who:"tal_b"},
   {n:2,what:"Stories came out with missing words",why:"The AI left words out on every try, 15:02 to 16:40.",who:"dana.k, noam77"},
   {n:14,what:"The AI was too busy to answer",why:"Anthropic's servers were overloaded, 14:10 to 14:52.",who:"dana.k, noam77, tal_b +2 more"}]),JSON.stringify(rowsOf(r)));
 }
 {
  const r=rep(dd(20));
  check("OK day (Sun 20 Dec): ALL GOOD, no rows, the approved subject and summary",r.subject==="[OK] Slay the Word · Sun 20 Dec · 0 errors · $0.03"&&r.status==="ok"&&r.word==="ALL GOOD"&&r.sentence==="No errors. Cost is low."&&r.rows.length===0,JSON.stringify([r.subject,r.sentence,r.rows.length]));
  check("... the numbers: errors 0 (not red), AI cost $0.03 (stories $0.03, new words <$0.01), this month $2.02 (stories $1.94, new words $0.08)",r.tiles.errors.value==="0"&&r.tiles.errors.red===false&&r.tiles.cost.value==="$0.03"&&r.split.day.stories==="$0.03"&&r.split.day.words==="<$0.01"&&r.tiles.month.value==="$2.02"&&r.split.month.stories==="$1.94"&&r.split.month.words==="$0.08",JSON.stringify([r.tiles,r.split]));
 }

 // ---- the 14-day charts ----
 {
  const r=rep(dd(21)), days=r.charts.days;
  check("the charts have 14 days, the oldest first, the report day last and only that one marked",days.length===14&&days[0].day==="2026-12-08"&&days[13].day==="2026-12-21"&&days.filter((x)=>x.isReport).length===1&&days[13].isReport===true,days.map((x)=>x.day).join());
  check("... the cost of every day is the day's total, and the errors are the day's error count",days.every((x)=>near(x.costUsd,COST[+x.day.slice(8)])&&x.errors===ERR[+x.day.slice(8)]),JSON.stringify(days.map((x)=>[x.day.slice(8),x.costUsd,x.errors])));
  check("... each day splits into stories and new words, and they add up to the total",days.every((x)=>near(x.storiesUsd+x.wordsUsd+x.unsplitUsd,x.costUsd)&&near(x.wordsUsd,WORDS[+x.day.slice(8)])&&x.unsplitUsd<1e-9));
  check("... every day has its weekday letter (Dec 21 is a Monday)",days.every((x)=>x.initial===INIT[(+x.day.slice(8)-1)%7])&&days[13].initial==="M",days.map((x)=>x.initial).join(""));
  check("only the error kinds count in the errors per day: limits and calls without sign-in do not",days[13].errors===2&&r.rows.some((x)=>x.kind==="no-sign-in"));
  const r2=buildReport({day:"2027-01-03",usage:[{uid:"u1",day:"2026-12-31",costUsd:0.4},{uid:"u1",day:"2027-01-03",costUsd:0.1}],incidents:[]});
  check("over a year end: 14 days from Dec 21 to Jan 3, days with no data are 0, and the month is only January",r2.charts.days.length===14&&r2.charts.days[0].day==="2026-12-21"&&r2.charts.days[13].day==="2027-01-03"&&near(r2.charts.days[10].costUsd,0.4)&&r2.charts.days[5].costUsd===0&&r2.tiles.month.value==="$0.10",JSON.stringify(r2.charts.days.map((x)=>x.costUsd)));
 }

 // ---- the status, and the sentence ----
 {
  const st=(o)=>mini(o).status;
  check("ALL GOOD: no errors and the cost within the level (exactly the level is still fine)",st({cost:0.1})==="ok"&&st({cost:0.5})==="ok");
  check("ACTION NEEDED: the cost over the level, even with no errors",st({cost:0.51})==="action"&&st({cost:0.51,inc:[bad("ai-busy",1)]})==="action");
  check("CHECK: 1 to 9 errors; ACTION NEEDED: 10 or more errors in a day",st({cost:0.1,inc:[bad("ai-busy",1)]})==="check"&&st({cost:0.1,inc:[bad("ai-busy",9)]})==="check"&&st({cost:0.1,inc:[bad("ai-busy",10)]})==="action"&&st({cost:0.1,inc:[bad("ai-busy",6),bad("story-bad",4,"x","u2")]})==="action");
  check("limits and calls without sign-in are rows but never errors: they do not change the status",st({cost:0.1,inc:[bad("daily-limit",30,"words"),bad("no-sign-in",40,"",null),bad("daily-limit-all",3,"words","u2")]})==="ok");
  check("the level comes from the settings: a level of $1 makes $0.60 fine and $1.01 an action",mini({cost:0.6,level:1}).status==="ok"&&mini({cost:1.01,level:1}).status==="action"&&mini({cost:1.01,level:1}).sentence==="No errors. Cost is over your $1.00 level.");
  const s=(o)=>mini(o).sentence;
  check("the cost words: low under a quarter of the level, normal up to the level, over after it",s({cost:0.124})==="No errors. Cost is low."&&s({cost:0.125})==="No errors. Cost is normal."&&s({cost:0.5})==="No errors. Cost is normal."&&s({cost:0.51})==="No errors. Cost is over your $0.50 level.");
  const one={"ai-busy":["The AI was too busy once.","The AI was too busy 3 times."],"ai-error":["The AI call failed once.","The AI call failed 3 times."],"story-missing-words":["1 story had missing words.","3 stories had missing words."],"story-bad":["1 story failed our checks.","3 stories failed our checks."],"word-bad":["1 word answer failed our checks.","3 word answers failed our checks."],unexpected:["1 unexpected server error.","3 unexpected server errors."]};
  check("one kind of error: the sentence says what and how many, in singular and plural",Object.entries(one).every(([k,[a,b]])=>s({cost:0.2,inc:[bad(k,1,"x")]})===a+" Cost is normal."&&s({cost:0.2,inc:[bad(k,3,"x")]})===b+" Cost is normal."),Object.keys(one).map((k)=>s({cost:0.2,inc:[bad(k,1,"x")]})).join(" | "));
  check("several kinds with one clear majority: 'Mostly ...'",s({cost:0.2,inc:[bad("ai-busy",5),bad("story-bad",1,"x")]})==="Mostly the AI being too busy. Cost is normal."&&s({cost:0.2,inc:[bad("story-missing-words",4),bad("ai-error",1,"x")]})==="Mostly stories with missing words. Cost is normal.");
  check("several kinds and no majority: the number of errors of different kinds",s({cost:0.2,inc:[bad("ai-busy",2),bad("story-bad",2,"x"),bad("word-bad",2,"y")]})==="6 errors of different kinds. Cost is normal."&&s({cost:0.2,inc:[bad("ai-busy",2),bad("story-bad",2,"x")]})==="4 errors of different kinds. Cost is normal.");
  check("the subject says '1 error' (not '1 errors') and a cost under a cent as <$0.01",mini({cost:0.2,inc:[bad("ai-busy",1)]}).subject.includes("· 1 error ·")&&mini({cost:0.004}).subject.endsWith("· 0 errors · <$0.01"),mini({cost:0.2,inc:[bad("ai-busy",1)]}).subject);
 }

 // ---- how the cost is split, and what is not known ----
 {
  const other="2026-12-15";
  const all=[{uid:"u1",day:other,costUsd:0.2,storiesCostUsd:0.19,wordsCostUsd:0.01},{uid:"u1",day:D,costUsd:0.1,storiesCostUsd:0.09,wordsCostUsd:0.01},{uid:"u2",day:D,costUsd:0.1}];   // u2's row is from before the split existed
  const r=mini({usageRows:all});
  check("a row from before the split existed is 'unsplit': the day says so and gives the part that is not known",r.split.day.partial===true&&near(r.split.day.unsplitUsd,0.1)&&near(r.split.day.storiesUsd,0.09)&&near(r.split.day.wordsUsd,0.01)&&r.tiles.cost.value==="$0.20",JSON.stringify(r.split.day));
  check("... and the month says since which day the split is known",r.split.month.partial===true&&r.split.month.since===other&&near(r.split.month.unsplitUsd,0.1),JSON.stringify(r.split.month));
  const whole=mini({usageRows:[{uid:"u1",day:D,costUsd:0.1,storiesCostUsd:0.09,wordsCostUsd:0.01}]});
  check("when every row has the split nothing is partial",whole.split.day.partial===false&&whole.split.month.partial===false&&whole.split.month.since===D&&whole.split.day.stories==="$0.09"&&whole.split.day.words==="$0.01");
  const old=mini({usageRows:[{uid:"u1",day:D,costUsd:0.3}]});
  check("before the split exists at all: all of it is unsplit, no 'since' day, and stories/new words show $0.00",old.split.day.partial===true&&old.split.month.since===null&&old.split.day.stories==="$0.00"&&old.split.day.words==="$0.00"&&near(old.split.day.unsplitUsd,0.3));
  const chartDay=old.charts.days[13];
  check("the chart keeps the unsplit part apart (so the email can draw it in a neutral colour)",near(chartDay.unsplitUsd,0.3)&&chartDay.storiesUsd===0&&chartDay.wordsUsd===0);
  const none=mini({usageRows:[]});
  check("a day with no usage at all: cost $0.00, nothing partial, a quiet and good day",none.tiles.cost.value==="$0.00"&&none.split.day.partial===false&&none.status==="ok"&&none.sentence==="No errors. Cost is low.");
 }

 // ---- the rows: grouping, plain words, order ----
 {
  const r=mini({cost:0.1,inc:[bad("daily-limit",3,"words"),bad("daily-limit",1,"stories","u2"),bad("daily-limit",1,"reports","u3")]});
  check("the limit of words, stories and reports are three rows, each says which limit and how many they were allowed",JSON.stringify(rowsOf(r).map((x)=>[x.n,x.why]).sort())===JSON.stringify([[1,"They sent the most requests allowed for the day. This is normal."],[1,"They used all 5 stories for the day. This is normal."],[3,"They used all 30 word answers for the day. This is normal."]].sort()),JSON.stringify(rowsOf(r)));
  check("... the numbers come from the limits that are given (here 3 stories a day)",mini({cost:0.1,inc:[bad("daily-limit",1,"stories")],lim:{wordsPerDay:30,storiesPerDay:3,reportsPerDay:5}}).rows[0].why==="They used all 3 stories for the day. This is normal.");
  const all=mini({cost:0.1,inc:[bad("daily-limit-all",2,"stories","u2")]}).rows[0];
  check("the limit for everybody together: its own row, in plain words",all.what==="Everybody's daily limit was reached"&&all.why==="The whole service reached today's limit for stories, 10:00 to 10:30. New requests were refused."&&all.who==="noam77",JSON.stringify(all));
  const ai=(msg)=>mini({cost:0.1,inc:[bad("ai-error",1,msg)]}).rows[0];
  check("an AI call that failed: a timeout, a lost connection, a refused key, a cut-off answer and a refusal each get their own plain words",
   ai("Request timed out.").what==="The AI took too long to answer"&&ai("Request timed out.").why==="The request timed out, 10:00 to 10:30."&&
   ai("Connection error.").what==="The connection to the AI failed"&&ai("401 invalid x-api-key").what==="The AI key was not accepted"&&ai("401 invalid x-api-key").why==="Anthropic refused our key. Check the key in Secret Manager, 10:00 to 10:30."&&
   ai("The answer was cut off or not valid (stop reason: max_tokens).").what==="The AI's answer was cut off"&&ai("The AI declined this request.").what==="The AI refused a request",
   [ai("Request timed out."),ai("Connection error."),ai("401 invalid x-api-key")].map((x)=>x.what).join(" | "));
  check("an AI error nobody planned for is still shown, with Anthropic's own short message (nothing is hidden)",ai("weird thing 42").what==="The AI call failed"&&ai("weird thing 42").why==="Anthropic said: weird thing 42, 10:00 to 10:30.",JSON.stringify(ai("weird thing 42")));
  const two=mini({cost:0.1,inc:[bad("ai-error",1,"Request timed out.","u1"),bad("ai-error",2,"Request timed out.","u2"),bad("ai-error",1,"401 invalid x-api-key","u3")]});
  check("two different AI errors are two rows; the same error from two people is ONE row with both people (the one with more first) and the numbers added",two.rows.length===2&&two.rows[0].what==="The AI took too long to answer"&&two.rows[0].n===3&&two.rows[0].who==="noam77, dana.k"&&two.rows[1].what==="The AI key was not accepted"&&two.rows[1].n===1,JSON.stringify(rowsOf(two)));
  const sb=(d)=>mini({cost:0.1,inc:[bad("story-bad",2,d)]}).rows[0];
  check("a story that failed other checks: the first failed check becomes plain words, and an unknown one still gets a sentence",sb("Story is 70 to 140 words; Has 6 to 25 sentences").what==="Stories failed our quality checks"&&sb("Story is 70 to 140 words; Has 6 to 25 sentences").why==="The story was too short or too long, 10:00 to 10:30."&&sb("Every Hebrew sentence is Hebrew only and not empty").why==="The Hebrew part of the story had a problem, 10:00 to 10:30."&&sb("Something new").why==="The story broke a quality rule, 10:00 to 10:30.",JSON.stringify([sb("Story is 70 to 140 words").why,sb("Something new").why]));
  const wb=(d)=>mini({cost:0.1,inc:[bad("word-bad",2,d)]}).rows[0];
  check("a word answer that failed the checks: plain words too",wb("Exactly 3 sentences").what==="Word answers failed our checks"&&wb("Exactly 3 sentences").why==="A word answer did not have exactly 3 sentences, 10:00 to 10:30."&&wb("Translation is Hebrew only").why==="The Hebrew translation did not pass, 10:00 to 10:30."&&wb("zzz").why==="A word answer broke a quality rule, 10:00 to 10:30.");
  const un=mini({cost:0.1,inc:[bad("something-new",2,"zz")]});
  check("a record of a kind this code does not know is NEVER hidden: a row 'Something unexpected happened', and it counts as an error",un.rows.length===1&&un.rows[0].what==="Something unexpected happened"&&un.rows[0].why==="Cause not known. Details are in the Firebase log, 10:00 to 10:30."&&un.tiles.errors.value==="2"&&un.status==="check",JSON.stringify(un.rows));
  const order=mini({cost:0.1,inc:[bad("daily-limit",9,"words"),bad("no-sign-in",5,"",null),bad("ai-busy",8),bad("daily-limit-all",1,"words"),bad("story-missing-words",3,"x"),bad("word-bad",1,"zzz"),bad("story-bad",1,"zzz"),bad("ai-error",1,"zzz"),bad("unexpected",1,"zzz")]});
  check("the order: what needs you most first (unexpected, AI errors, bad stories and words, missing words, everybody's limit, busy AI, no sign-in, the limit), the biggest number first inside a kind",order.rows.map((x)=>x.kind).join()==="unexpected,ai-error,story-bad,word-bad,story-missing-words,daily-limit-all,ai-busy,no-sign-in,daily-limit",order.rows.map((x)=>x.kind).join());
  const sum=mini({cost:0.1,inc:[bad("ai-error",1,"Request timed out."),bad("ai-error",5,"401 invalid x-api-key","u2")]});
  check("inside a kind the row with the biggest number comes first",sum.rows[0].n===5&&sum.rows[1].n===1);
  check("the same time in summer: Israel summer time is UTC+3",buildReport({day:"2026-07-16",usage:[],incidents:[I("2026-07-16","ai-busy","u1",1,"15:02","15:02","",'+03:00')],people}).rows[0].why==="Anthropic's servers were overloaded, 15:02.");
 }

 // ---- who ----
 {
  const who=(arr,pm)=>mini({cost:0.1,inc:arr,peopleMap:pm}).rows[0].who;
  const five=who([bad("ai-busy",1,"","u3"),bad("ai-busy",5,"","u2"),bad("ai-busy",5,"","u1"),bad("ai-busy",1,"","u4"),bad("ai-busy",1,"","u5")]);   // dana.k 5, noam77 5, then tal_b 1, mia 1, yoav 1 (alphabetical)
  check("who: the person with the most first, then by name; at most 3 names, then '+N more'",five==="dana.k, noam77, mia +2 more",five);
  check("exactly 3 people: no '+N more'; 4 people: '+1 more'",who([bad("ai-busy",1,"","u1"),bad("ai-busy",1,"","u2"),bad("ai-busy",1,"","u3")])==="dana.k, noam77, tal_b"&&who([bad("ai-busy",1,"","u1"),bad("ai-busy",1,"","u2"),bad("ai-busy",1,"","u3"),bad("ai-busy",1,"","u4")])==="dana.k, mia, noam77 +1 more");   // equal numbers: alphabetical, so mia comes before noam77 and tal_b
  check("a call with nobody signed in is 'Not signed in'",who([bad("no-sign-in",2,"",null)])==="Not signed in");
  check("a person that cannot be looked up: 'Unknown user'; a deleted account: 'Deleted user'; no email on the account: 'No email'",who([bad("ai-busy",1,"","ghost")],{})==="Unknown user"&&who([bad("ai-busy",1,"","gone")],{gone:{deleted:true}})==="Deleted user"&&who([bad("ai-busy",1,"","noemail")],{noemail:{}})==="No email");
  check("a long name is cut, and the same name twice (two accounts) is shown once",who([bad("ai-busy",1,"","l")],{l:{email:"abcdefghijklmnopqrstuvwxyz@x.com"}})==="abcdefghijklmno…"&&who([bad("ai-busy",1,"","a"),bad("ai-busy",1,"","b")],{a:{email:"dana@x.com"},b:{email:"dana@y.com"}})==="dana");
  const need=uidsToLookUp(dd(21),incidents);
  check("the people to look up for a day: every different id that appears in that day's records, never an empty one, no duplicates",JSON.stringify(need.slice().sort())===JSON.stringify(["u1","u2","u3"])&&uidsToLookUp(dd(18),incidents).length===5&&uidsToLookUp("2026-11-01",incidents).length===0,JSON.stringify(need));
 }

 // ---- it never breaks, and never leaks ----
 {
  let r=null, threw=null;
  try{ r=buildReport({day:D,usage:[null,{},{day:D,costUsd:"x"},{day:D,uid:"u1",costUsd:-5},"junk",{day:7,costUsd:1}],incidents:[null,{},{day:D,kind:"ai-busy",count:"x"},{day:D,kind:"ai-busy",uid:"u1",count:0},"junk",{day:D,kind:"ai-busy",uid:"u1",count:2}],people:undefined,limits:undefined,levelUsd:undefined}); }catch(e){ threw=e; }
  check("rubbish in the data (nulls, texts, wrong types, negative cost, a count of 0) does not break the report; it is simply not counted",!threw&&!!r&&r.tiles.cost.value==="$0.00"&&r.tiles.errors.value==="2",String(threw&&threw.stack||"").split("\n").slice(0,3).join(" / ")+" "+(r&&r.tiles.errors.value));
  check("... with no settings given, the level is $0.50 and the limits are 30, 5 and 5",!!r&&r.level.usd===0.5&&r.level.text==="$0.50");
  const secret=buildReport({day:D,usage:[{uid:"AbCdEf123456uid",day:D,costUsd:0.1}],incidents:[{day:D,kind:"ai-busy",uid:"AbCdEf123456uid",count:1,firstAt:at(D,"10:00"),lastAt:at(D,"10:00"),detail:"529 Overloaded"}],people:{AbCdEf123456uid:{email:"secret.person@kids.example"}}});
  const text=JSON.stringify(secret);
  check("the report holds the display name, but never the person id, never an email address",text.includes("secret.person")&&!text.includes("AbCdEf123456uid")&&!text.includes("@")&&!text.includes("kids.example"));
  const model=rep(dd(21));
  check("the model has everything step 4 will draw",["day","status","tag","word","subject","sentence","tiles","split","rows","charts","level"].every((k)=>k in model)&&["errors","cost","month"].every((k)=>k in model.tiles)&&["day","month"].every((k)=>k in model.split));
  check("the same input gives the same output (nothing depends on the clock or on chance)",JSON.stringify(rep(dd(21)))===JSON.stringify(rep(dd(21))));
 }

 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
