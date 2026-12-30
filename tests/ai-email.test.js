const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path"), os=require("os");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
// Daily report, step 4: the EMAIL (functions/src/email.js) and the MAILER (functions/src/mailer.js).
// renderEmail(model) draws the report model of step 3 as an email: HTML built from tables with inline styles only (Gmail ignores flex, grid, svg and style blocks),
// a plain-text version, and the subject line. The HTML is measured here in a real browser (text, bar heights, labels, overflow at phone widths).
// The mailer sends through Gmail with an app password; it is tested with a fake nodemailer and with the real one in "stream" mode (nothing is sent).
const {chromium}=require(process.env.PW_PATH||"/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules/playwright");
const {buildReport}=require("../functions/src/digest");
const {renderEmail}=require("../functions/src/email");
const {makeMailer,buildMessage}=require("../functions/src/mailer");
const nodemailer=require("../functions/node_modules/nodemailer");
const {usage,incidents,people,limits,dd}=require("./report-fixtures");

const rep=(day)=>buildReport({day,usage,incidents,people,limits,levelUsd:0.5});
const norm=(s)=>String(s).replace(/\s+/g," ").trim();
const rgb=(hex)=>{ const n=parseInt(hex.slice(1),16); return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; };
const C={stories:"#7E9E77",words:"#2F5FA8",unsplit:"#B8B2AC",errors:"#C4605A",band:"#F4ECE4"};
const SHOTS=path.join(os.tmpdir(),"report-email-preview"); fs.mkdirSync(SHOTS,{recursive:true});

// what the browser sees: the visible text, the charts' bars and labels, overflow
async function look(browser,html,width,shot){
 const p=await browser.newPage({viewport:{width,height:900}});
 await p.setContent(html);
 const r=await p.evaluate(()=>{
  const bars={};
  for(const kind of ["cost","errors"]) bars[kind]=[...document.querySelectorAll(`td[data-chart="${kind}"][data-day]`)].map((c)=>{
   const segs=[...c.querySelectorAll("[data-seg]")].map((s)=>({k:s.dataset.seg,h:Math.round(s.getBoundingClientRect().height),bg:getComputedStyle(s).backgroundColor}));
   const lab=c.querySelector("[data-label]");
   return {day:c.dataset.day,segs,total:segs.reduce((a,s)=>a+s.h,0),label:lab?lab.textContent.trim():"",weight:lab?getComputedStyle(lab).fontWeight:"",band:getComputedStyle(c).backgroundColor};
  });
  const tiles=[...document.querySelectorAll("[data-tile]")].map((t)=>({k:t.dataset.tile,fits:t.scrollWidth<=t.clientWidth+1,text:t.textContent.trim()}));
  return {text:document.body.innerText,bars,tiles,scripts:document.querySelectorAll("script").length,overflowX:document.documentElement.scrollWidth>window.innerWidth,cardW:Math.round(document.querySelector("table[data-card]").getBoundingClientRect().width)};
 });
 if(shot) await p.screenshot({path:shot,fullPage:true});
 await p.close();
 return r;
}

(async()=>{
 const browser=await chromium.launch();
 const models={21:rep(dd(21)),18:rep(dd(18)),20:rep(dd(20))};
 const mail={}; for(const [d,m] of Object.entries(models)) mail[d]=renderEmail(m,{sendTime:"08:00"});

 // ---- what comes out ----
 for(const d of [21,18,20]){
  const m=models[d], e=mail[d];
  check(`Dec ${d}: renderEmail gives a subject, an HTML body, a plain-text body and the preview line, and the subject is the model's`,e.subject===m.subject&&typeof e.html==="string"&&typeof e.text==="string"&&e.preheader===m.sentence&&e.html.length>2000,Object.keys(e).join());
 }
 for(const d of [21,18,20]){
  const m=models[d], v=await look(browser,mail[d].html,600,path.join(SHOTS,`day-${d}.png`)), t=norm(v.text);
  // the three small labels are drawn in capitals (text-transform), so they are looked for without regard to capitals; everything else exactly
  const wanted=[[m.word],[m.sentence],["Errors",1],[m.tiles.errors.value],["AI cost",1],[m.tiles.cost.value],[`Stories: ${m.split.day.stories}`],[`New words: ${m.split.day.words}`],["This month",1],[m.tiles.month.value],[`Stories: ${m.split.month.stories}`],[`New words: ${m.split.month.words}`],["Sent 08:00 Israel time"],["Firebase console"]];
  const lower=t.toLowerCase(), at=([w,ci])=>ci?lower.indexOf(w.toLowerCase()):t.indexOf(w);
  const idx=wanted.map(at), labelsAt=["Errors","AI cost","This month"].map((w)=>t.indexOf(w.toUpperCase()));
  check(`Dec ${d}: the browser shows the status word, the summary, the three labels and numbers with their split, and the footer`,idx.every((x)=>x>=0)&&labelsAt.every((x)=>x>=0),wanted.filter((w,i)=>idx[i]<0).map((w)=>w[0]).join(" | "));
  check(`Dec ${d}: ... and the order is the status first, then the numbers, then the footer last`,idx[0]<idx[2]&&idx[2]<idx[4]&&idx[4]<idx[8]&&idx[8]<idx[12]&&idx[12]<idx[13]&&idx[1]>idx[0]&&idx[1]<idx[2],JSON.stringify(idx));
  const rowsOk=m.rows.every((r)=>t.includes(norm(r.what))&&t.includes(norm(r.why))&&t.includes("Who: "+norm(r.who))&&t.includes(r.n+"×"));
  const order=m.rows.map((r)=>t.indexOf(norm(r.what)));
  check(`Dec ${d}: every row shows its count, what, why and who, in the model's order (${m.rows.length} rows)`,rowsOk&&order.every((x,i)=>i===0||x>t.indexOf(norm(m.rows[i-1].what))),m.rows.filter((r)=>!t.includes(norm(r.why))).map((r)=>r.what).join(" | "));
  check(`Dec ${d}: the subject line is NOT repeated in the body (the inbox already shows it)`,!t.includes("Slay the Word ·"));
  check(`Dec ${d}: no script, and nothing wider than the screen at 600 px`,v.scripts===0&&!v.overflowX&&v.cardW<=600,JSON.stringify([v.scripts,v.overflowX,v.cardW]));
 }
 {
  const m=models[21];
  const t=norm((await look(browser,mail[21].html,600)).text);
  check("... 'Stories: $0.21' 'New words: <$0.01' under the AI cost, and 'Stories: $2.15' 'New words: $0.08' under the month (the less-than sign is shown, not eaten)",t.includes("Stories: $0.21")&&t.includes("New words: <$0.01")&&t.includes("Stories: $2.15")&&t.includes("New words: $0.08"),t.slice(0,400));
  check("... the 'Errors' number is red when there are errors, dark otherwise",mail[21].html.includes('data-tile="errors"')&&/data-tile="errors"[^>]*color:#8A2F2A/.test(mail[21].html)&&/data-tile="errors"[^>]*color:#3A3548/.test(mail[20].html),"");
 }

 // ---- narrow phones: nothing overflows and every big number fits ----
 for(const w of [390,320]){
  const outs=[]; for(const d of [21,18,20]) outs.push(await look(browser,mail[d].html,w,w===390&&d===21?path.join(SHOTS,"day-21-phone-390.png"):null));
  check(`at ${w} px wide the email does not overflow sideways and the card is not wider than the screen (3 sample days)`,outs.every((v)=>!v.overflowX&&v.cardW<=w),JSON.stringify(outs.map((v)=>[v.overflowX,v.cardW])));
  check(`at ${w} px wide every big number fits inside its cell`,outs.every((v)=>v.tiles.length===3&&v.tiles.every((x)=>x.fits)),JSON.stringify(outs.map((v)=>v.tiles.filter((x)=>!x.fits))));
 }

 // ---- the charts ----
 {
  const v=await look(browser,mail[21].html,600), cost=v.bars.cost, errs=v.bars.errors, m=models[21];
  check("both charts have 14 columns, the oldest first, the report day last",cost.length===14&&errs.length===14&&cost[0].day==="2026-12-08"&&cost[13].day==="2026-12-21"&&errs[13].day==="2026-12-21"&&cost.every((c,i)=>c.day===m.charts.days[i].day),cost.map((c)=>c.day).join());
  const T=(usd,max)=>Math.max(1,Math.round(usd/max*60));
  check("the cost bars are drawn to scale: the highest day (Dec 18, $0.60) is 60 px, the report day ($0.21) is 21 px, a zero day has no bar",cost[10].total===60&&cost[13].total===T(0.21,0.6)&&cost.every((c,i)=>c.total===(m.charts.days[i].costUsd>0?T(m.charts.days[i].costUsd,0.6):0)),JSON.stringify(cost.map((c)=>c.total)));
  check("... a bar is stories (sage) with a thin new-words top (navy), and the two parts add up to the bar",cost[13].segs.length===2&&cost[13].segs[0].k==="words"&&cost[13].segs[0].bg===rgb(C.words)&&cost[13].segs[1].k==="stories"&&cost[13].segs[1].bg===rgb(C.stories)&&cost[13].segs[0].h>=2,JSON.stringify(cost[13].segs));
  check("the errors are drawn to scale too: 17 errors (Dec 18) is 60 px, 2 errors is 7 px, days with no error have no bar, the colour is rose",errs[10].total===60&&errs[13].total===T(2,17)&&errs[0].total===0&&errs[10].segs[0].bg===rgb(C.errors)&&errs.every((c,i)=>c.total===(m.charts.days[i].errors>0?T(m.charts.days[i].errors,17):0)),JSON.stringify(errs.map((c)=>c.total)));
  const labels=(c)=>c.filter((x)=>x.label).map((x)=>x.day.slice(8)+"="+x.label).join(" ");
  check("only two columns have a number above them: the highest day and the report day (cost: Dec 18 $0.60 and Dec 21 $0.21; errors: Dec 18 17 and Dec 21 2)",labels(cost)==="18=$0.60 21=$0.21"&&labels(errs)==="18=17 21=2",labels(cost)+" / "+labels(errs));
  check("the report day's label is bold, the other label is normal, and only the report day has the soft background band",cost[13].weight==="700"&&cost[10].weight==="400"&&cost[13].band===rgb(C.band)&&cost.filter((c)=>c.band===rgb(C.band)).length===1&&errs.filter((c)=>c.band===rgb(C.band)).length===1);
  const t=norm(v.text);
  check("the charts have titles with the dates, the weekday letters and a legend",t.includes("AI cost per day · Dec 8 to 21")&&t.includes("Errors per day · Dec 8 to 21")&&t.includes("Stories")&&t.includes("New words")&&!t.includes("Not split yet"),t.slice(t.indexOf("AI cost per day")-5,t.indexOf("AI cost per day")+160));
 }
 {
  // the highest day is the day before the report day: only the report day gets a label (two labels side by side would touch)
  const adj=buildReport({day:"2026-12-21",usage:[{uid:"u1",day:"2026-12-20",costUsd:0.5,storiesCostUsd:0.5,wordsCostUsd:0},{uid:"u1",day:"2026-12-21",costUsd:0.1,storiesCostUsd:0.1,wordsCostUsd:0}],incidents:[]});
  const v=await look(browser,renderEmail(adj).html,600), lab=v.bars.cost.filter((x)=>x.label).map((x)=>x.day.slice(8)+"="+x.label).join(" ");
  check("when the highest day is right next to the report day, only the report day is labelled",lab==="21=$0.10",lab);
  const day20=buildReport({day:"2026-12-21",usage:[{uid:"u1",day:"2026-12-19",costUsd:0.5,storiesCostUsd:0.5,wordsCostUsd:0},{uid:"u1",day:"2026-12-21",costUsd:0.1,storiesCostUsd:0.1,wordsCostUsd:0}],incidents:[]});
  const v2=await look(browser,renderEmail(day20).html,600);
  check("... but two days apart both are labelled",v2.bars.cost.filter((x)=>x.label).map((x)=>x.day.slice(8)+"="+x.label).join(" ")==="19=$0.50 21=$0.10");
  const zero=buildReport({day:"2026-12-21",usage:[],incidents:[]}), vz=await look(browser,renderEmail(zero).html,600);
  check("a quiet period with no data: no bars at all, only the report day is labelled ($0.00 and 0)",vz.bars.cost.every((c)=>c.total===0)&&vz.bars.errors.every((c)=>c.total===0)&&vz.bars.cost.filter((x)=>x.label).length===1&&vz.bars.cost[13].label==="$0.00"&&vz.bars.errors[13].label==="0");
  const old=buildReport({day:"2026-12-16",usage:[{uid:"u1",day:"2026-12-15",costUsd:0.2},{uid:"u1",day:"2026-12-16",costUsd:0.1,storiesCostUsd:0.09,wordsCostUsd:0.01},{uid:"u2",day:"2026-12-16",costUsd:0.1}],incidents:[]});
  const eo=renderEmail(old), vo=await look(browser,eo.html,600), to=norm(vo.text);
  check("days from before the split existed are drawn in grey ('Not split yet') and the legend says so",vo.bars.cost[12].segs.length===1&&vo.bars.cost[12].segs[0].k==="unsplit"&&vo.bars.cost[12].segs[0].bg===rgb(C.unsplit)&&to.includes("Not split yet"),JSON.stringify(vo.bars.cost[12].segs));
  check("... and the split numbers say what is not known: 'Not split: $0.10' for the day and 'Split since 16 Dec' for the month",to.includes("Not split: $0.10")&&to.includes("Split since 16 Dec"),to.slice(0,500));
  const jan=buildReport({day:"2027-01-03",usage:[],incidents:[]}), tj=norm((await look(browser,renderEmail(jan).html,600)).text);
  check("a chart over a month end says it: 'Dec 21 to Jan 3'",tj.includes("AI cost per day · Dec 21 to Jan 3"),tj.slice(0,300));
 }

 // ---- made for email programs, not browsers ----
 for(const d of [21,18,20]){
  const h=mail[d].html;
  const bannedPatterns=[/display\s*:\s*(flex|grid|inline-flex)/i,/position\s*:/i,/<svg/i,/<script/i,/<link/i,/@import/i,/<img/i,/<iframe/i,/<form/i,/<style/i,/javascript:/i,/url\(/i,/var\(/i,/@media/i,/\bclass=/i];
  check(`Dec ${d}: the HTML uses only what email programs understand (no flex, grid, position, svg, script, style block, image, class, css variables)`,bannedPatterns.every((re)=>!re.test(h)),bannedPatterns.filter((re)=>re.test(h)).join(" "));
  const tables=(h.match(/<table\b/g)||[]).length, safe=(h.match(/<table\b[^>]*role="presentation"/g)||[]).length;
  check(`Dec ${d}: every table is marked as layout only (role="presentation") so screen readers do not read it as data (${tables} tables)`,tables>10&&tables===safe,`${tables} tables, ${safe} marked`);
  const links=[...h.matchAll(/href="([^"]*)"/g)].map((x)=>x[1]);
  check(`Dec ${d}: the only link is the Firebase console, over https`,links.length===1&&links[0]==="https://console.firebase.google.com/",links.join());
  check(`Dec ${d}: small enough for Gmail (it cuts messages over 102 KB): under 60 KB`,Buffer.byteLength(h)<60000,String(Buffer.byteLength(h)));
  check(`Dec ${d}: the page says it is light-only and has a title and a language`,/<meta name="color-scheme" content="light"/.test(h)&&/<title>[^<]+<\/title>/.test(h)&&/<html lang="en"/.test(h));
  check(`Dec ${d}: a hidden preview line holds the summary (it shows in the inbox next to the subject)`,new RegExp(`display:none[^>]*>[^<]*${models[d].sentence.replace(/[.$]/g,"\\$&")}`).test(h));
 }

 // ---- text is never trusted: names and messages are escaped ----
 {
  const evil=JSON.parse(JSON.stringify(models[21]));
  evil.rows[0].who='<script>alert(1)</script>'; evil.rows[0].why='Tom & "Jerry" <b>bold</b>'; evil.sentence='a<b>c</b> & d';
  const e=renderEmail(evil), v=await look(browser,e.html,600), t=norm(v.text);
  check("a name or message with HTML in it is shown as plain text and never runs: no script element, the characters are visible",v.scripts===0&&!/<script/i.test(e.html)&&t.includes("<script>alert(1)</script>")&&t.includes('Tom & "Jerry" <b>bold</b>')&&t.includes("a<b>c</b> & d"),t.slice(0,300));
  check("... the plain-text version keeps the words as they are",e.text.includes('Tom & "Jerry" <b>bold</b>'));
 }

 // ---- the plain-text version ----
 {
  const m=models[18], tx=mail[18].text;
  check("the text version starts with the subject and holds the status word and the summary",tx.split("\n")[0]===m.subject&&tx.includes("ACTION NEEDED")&&tx.includes(m.sentence),tx.slice(0,200));
  check("... the three numbers with the split under the money ones",/ERRORS\s+17/.test(tx)&&/AI COST\s+\$0\.60/.test(tx)&&tx.includes("Stories: $0.59")&&tx.includes("New words: $0.01")&&/THIS MONTH\s+\$1\.87/.test(tx)&&tx.includes("Stories: $1.80")&&tx.includes("New words: $0.07"),tx.slice(0,500));
  check("... every row with its count, what, why and who",m.rows.every((r)=>tx.includes(`${r.n}×  ${r.what}`)&&tx.includes(r.why)&&tx.includes("Who: "+r.who)),tx.slice(300,900));
  check("... the 14 days of each chart as plain numbers (oldest first), and the footer with the link",/AI cost per day, Dec 5 to 18 \(oldest first\):\n\s+(\S+\s+){13}\S+\n/.test(tx)&&/Errors per day, Dec 5 to 18 \(oldest first\):\n\s+(\d+\s+){13}\d+\n/.test(tx)&&tx.includes("Sent 08:00 Israel time")&&tx.includes("https://console.firebase.google.com/"),tx.slice(-420));
  check("... and no HTML in it",!/<\/?(table|tr|td|div|span|b|a|html|body)\b/i.test(tx));
  check("a day with no problems has no 'what happened' part in the text version",!/Who:/.test(mail[20].text)&&mail[20].text.includes("ALL GOOD"));
 }
 await browser.close();

 // ---- the mailer ----
 const msg={to:"owner@example.com",subject:models[21].subject,html:mail[21].html,text:mail[21].text};
 const fake=()=>{ const f={created:[],sent:[],fail:null}; f.createTransport=(o)=>{ f.created.push(o); return {sendMail:async(m)=>{ if(f.fail) throw f.fail; f.sent.push(m); return {messageId:"<id@x>",accepted:[m.to]}; }}; }; return f; };
 {
  const f=fake(), mailer=makeMailer(f,{user:"sender@example.com",pass:"abcd efgh ijkl mnop"});
  const r=await mailer.send(msg);
  check("the mailer talks to Gmail over a secure connection (smtp.gmail.com, port 465) with the user and the app password",f.created.length===1&&f.created[0].host==="smtp.gmail.com"&&f.created[0].port===465&&f.created[0].secure===true&&f.created[0].auth.user==="sender@example.com"&&f.created[0].auth.pass==="abcd efgh ijkl mnop",JSON.stringify(f.created.map((x)=>[x.host,x.port,x.secure])));
  check("... it sends exactly one message with the subject, the HTML and the text, from 'Slay the Word reports' to the given address",f.sent.length===1&&f.sent[0].to==="owner@example.com"&&f.sent[0].subject===msg.subject&&f.sent[0].html===msg.html&&f.sent[0].text===msg.text&&/^"?Slay the Word reports"? <sender@example\.com>$/.test(f.sent[0].from),JSON.stringify(f.sent[0]&&f.sent[0].from));
  check("... what it gives back says it was sent and never holds the password",r.sent===true&&!JSON.stringify(r).includes("abcd efgh"),JSON.stringify(r));
  await mailer.send(msg);
  check("the connection is made once and used again",f.created.length===1&&f.sent.length===2);
 }
 {
  const f=fake(); f.fail=new Error("Invalid login: 535 5.7.8 Username and Password not accepted for abcd efgh ijkl mnop"); f.fail.code="EAUTH";
  const mailer=makeMailer(f,{user:"sender@example.com",pass:"abcd efgh ijkl mnop"});
  let err=null; try{ await mailer.send(msg); }catch(e){ err=e; }
  check("when Gmail refuses, the error is passed on with its code, and the password is never in the message even if the mail server repeated it",!!err&&err.code==="EAUTH"&&err.message.includes("Invalid login")&&!err.message.includes("abcd efgh")&&err.message.includes("***"),String(err&&err.message));
 }
 {
  const f=fake(); const bads=[
   [{user:"",pass:"x y"},msg],[{user:"sender@example.com",pass:""},msg],[{user:"not-an-address",pass:"x"},msg],
   [{user:"sender@example.com",pass:"x"},{...msg,to:""}],[{user:"sender@example.com",pass:"x"},{...msg,to:"nobody"}],[{user:"sender@example.com",pass:"x"},{...msg,to:"a@example.com\nBcc: evil@example.com"}],
   [{user:"sender@example.com",pass:"x"},{...msg,subject:"Hi\nBcc: evil@example.com"}],[{user:"sender@example.com",pass:"x"},{...msg,subject:""}],[{user:"sender@example.com",pass:"x"},{...msg,html:""}],[{user:"sender@example.com",pass:"x"},{...msg,text:undefined}],
  ];
  const errs=[]; for(const [cfg,m] of bads){ try{ await makeMailer(f,cfg).send(m); errs.push(null); }catch(e){ errs.push(e); } }
  check("missing or wrong settings are refused BEFORE anything is sent: no user, no password, a wrong address, a recipient with a hidden extra header, a subject with a new line, an empty subject or body",errs.every((e)=>!!e)&&f.created.length===0&&f.sent.length===0,errs.map((e,i)=>e?"":"#"+i).filter(Boolean).join()+" created "+f.created.length);
 }
 {
  // the real nodemailer, but only building the message in memory (stream mode): nothing is sent
  const raw=await buildMessage(nodemailer,{from:'"Slay the Word reports" <sender@example.com>',to:"owner@example.com",subject:msg.subject,html:msg.html,text:msg.text});
  const unfold=raw.replace(/\r?\n[ \t]+/g," ");
  const head=unfold.split(/\r?\n\r?\n/)[0];
  const qp=(s)=>{ s=s.replace(/=\r?\n/g,""); const bytes=[]; for(let i=0;i<s.length;i++){ if(s[i]==="="&&/^[0-9A-Fa-f]{2}$/.test(s.slice(i+1,i+3))){ bytes.push(parseInt(s.slice(i+1,i+3),16)); i+=2; } else bytes.push(...Buffer.from(s[i],"utf8")); } return Buffer.from(bytes).toString("utf8"); };
  const decodeWords=(h)=>h.replace(/=\?UTF-8\?([QB])\?([^?]*)\?=(\s+(?==\?))?/gi,(m,enc,body)=>enc.toUpperCase()==="B"?Buffer.from(body,"base64").toString("utf8"):qp(body.replace(/_/g," ")));
  const header=(name)=>{ const m=head.match(new RegExp("^"+name+":\\s*(.*)$","mi")); return m?decodeWords(m[1]):""; };
  const boundary=(head.match(/boundary="?([^";\s]+)"?/i)||[])[1];
  const parts=boundary?raw.split("--"+boundary).slice(1,-1).map((p)=>{ const [h,...b]=p.replace(/^\r?\n/,"").split(/\r?\n\r?\n/); const body=b.join("\n\n"); const enc=(h.match(/Content-Transfer-Encoding:\s*(\S+)/i)||[])[1]||"7bit"; const type=(h.match(/Content-Type:\s*([^;\s]+)/i)||[])[1]||""; const cs=(h.match(/charset="?([^";\s]+)/i)||[])[1]||""; const dec=/base64/i.test(enc)?Buffer.from(body.replace(/\s+/g,""),"base64").toString("utf8"):/quoted-printable/i.test(enc)?qp(body):body; return {type:type.toLowerCase(),cs:cs.toLowerCase(),text:dec}; }):[];
  check("the real message is multipart/alternative: a plain-text part and an HTML part, both UTF-8",/multipart\/alternative/i.test(head)&&parts.length===2&&parts.some((p)=>p.type==="text/plain"&&p.cs==="utf-8")&&parts.some((p)=>p.type==="text/html"&&p.cs==="utf-8"),head.slice(0,300)+" parts:"+parts.length);
  check("... From, To and the Subject (with its middle dots) are right once decoded",/sender@example\.com/.test(header("From"))&&/owner@example\.com/.test(header("To"))&&header("Subject")===msg.subject,header("Subject"));
  const html=(parts.find((p)=>p.type==="text/html")||{}).text||"", text=(parts.find((p)=>p.type==="text/plain")||{}).text||"";
  check("... the HTML part and the text part come out exactly as they went in (characters like × and · and … survive)",norm(html)===norm(msg.html)&&norm(text)===norm(msg.text),`html ${html.length}/${msg.html.length} text ${text.length}/${msg.text.length}`);
  check("... and no password is in it",!raw.includes("app-password"));
 }
 {
  // the real nodemailer, watched by a spy: a dry run may only make the in-memory "stream" transport, never one that talks to Gmail
  const created=[], spy={createTransport:(o)=>{ created.push(o); return nodemailer.createTransport(o); }};
  const mailer=makeMailer(spy,{user:"sender@example.com",pass:"abcd efgh ijkl mnop"});
  const r=await mailer.dryRun(msg);
  check("a dry run builds the whole message in memory but opens no connection to Gmail (only the in-memory 'stream' transport is made, no host, no login)",created.length===1&&created[0].streamTransport===true&&!created[0].host&&!created[0].auth&&r.sent===false&&r.to==="owner@example.com"&&r.subject===msg.subject&&r.htmlBytes===Buffer.byteLength(msg.html)&&r.textBytes===Buffer.byteLength(msg.text)&&r.rawBytes>r.htmlBytes,JSON.stringify(r).slice(0,200));
  check("... what it gives back never holds the password",!JSON.stringify(r).includes("abcd efgh"));
  check("... and it is refused too when the settings are wrong (it checks what a real send would check)",await mailer.dryRun({...msg,to:"nobody"}).then(()=>false,()=>true)&&await makeMailer(spy,{user:"sender@example.com",pass:""}).dryRun(msg).then(()=>false,()=>true));
 }

 console.log("(pictures of the three sample days for a look: "+SHOTS+")");
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,4).join(" / "):String(e)); done(); });
