// The sample data of the approved daily-report mock (https://claude.ai/artifact/1tr424K1hrHa7hZgkXdubC), shared by the report-logic test (ai-digest.test.js)
// and the email test (ai-email.test.js): one table per day, December 2026 (Dec 1 was a Tuesday, Dec 21 a Monday).
// Israel winter time is UTC+2, summer time UTC+3.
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
const people={u1:{email:"dana.k@example.com"},u2:{email:"noam77@example.com"},u3:{email:"tal_b@example.com"},u4:{email:"mia@example.com"},u5:{email:"yoav@example.com"}};
const limits={wordsPerDay:30,storiesPerDay:5,reportsPerDay:5};

module.exports={COST,ERR,WORDS,WORDS_OWN,dd,at,I,usage,incidents,people,limits};
