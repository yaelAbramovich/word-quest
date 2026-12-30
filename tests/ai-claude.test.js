const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const Anthropic=require("../functions/node_modules/@anthropic-ai/sdk");
const {makeClaude,dollars}=require("../functions/src/claude");
const rules=require("../functions/src/rules");
const {goodWord,goodStory}=require("./fake-claude");

// The real Anthropic library, but with a pretend internet: nothing leaves this computer and no key is needed.
// This proves WHAT we would send to Claude (model, limits, rulebook, answer shape) and how we read the reply.
function pretend(reply){
 const seen=[];
 const fetch=async(url,init)=>{ seen.push({url:String(url),body:JSON.parse(init.body)}); const r=typeof reply==="function"?reply(seen.length):reply; return new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json"}}); };
 return {client:new Anthropic({apiKey:"test-key-not-real",fetch,maxRetries:0}),seen};
}
const msg=(obj,extra)=>({id:"msg_test",type:"message",role:"assistant",model:"claude-test",content:[{type:"text",text:typeof obj==="string"?obj:JSON.stringify(obj)}],stop_reason:"end_turn",stop_sequence:null,usage:{input_tokens:700,output_tokens:300},...extra});
const text=(c)=>typeof c==="string"?c:(c||[]).map((b)=>b.text||"").join("");
const rejects=async(p)=>{ try{ await p; return null; }catch(e){ return e; } };

(async()=>{
 // ---- a word ----
 {
  const {client,seen}=pretend(msg(goodWord("quiver"))); const c=makeClaude(client);
  const r=await c.word("quiver","");
  const b=seen[0].body;
  check("a word question goes to the messages address of the Anthropic API",seen.length===1&&seen[0].url.endsWith("/v1/messages"),seen[0]&&seen[0].url);
  check("it asks the small, cheap model (Haiku 5.5) and allows at most 1500 tokens of answer",b.model==="claude-haiku-5-5"&&b.max_tokens===1500,JSON.stringify([b.model,b.max_tokens]));
  check("the whole rulebook is sent as the instructions, and the word as the question",text(b.system)===rules.WORD_SYSTEM&&b.messages.length===1&&b.messages[0].role==="user"&&text(b.messages[0].content)==='Word: "quiver"',text(b.messages[0].content));
  check("low effort, and the answer must follow the fixed shape (JSON schema with all 7 fields)",b.output_config&&b.output_config.effort==="low"&&b.output_config.format&&b.output_config.format.type==="json_schema"&&Object.keys(b.output_config.format.schema.properties).sort().join()===Object.keys(rules.WordSchema.shape).sort().join(),JSON.stringify(b.output_config&&b.output_config.format&&Object.keys(b.output_config.format.schema.properties||{})));
  check("the answer is read back into the same shape, with the cost worked out from the tokens: (700 x 0.10 + 300 x 0.50) / 1,000,000",r.data.translation_he==="לרעוד"&&r.usage.input===700&&r.usage.output===300&&Math.abs(r.usage.cost-0.00022)<1e-12,JSON.stringify(r.usage));
  check("the key is never part of what is sent",!JSON.stringify(b).includes("test-key-not-real"));
  await c.word("quiver","Exactly 3 sentences; Translation is Hebrew only");
  check("the second try carries the 'fix these' note, the first does not",text(seen[1].body.messages[0].content)==='Word: "quiver"\nYour last answer broke these rules. Fix them: Exactly 3 sentences; Translation is Hebrew only'&&!text(b.messages[0].content).includes("broke"));
 }
 // ---- a story ----
 {
  const good=goodStory(["daisy chain","feeble"]);
  const {client,seen}=pretend(msg(good)); const c=makeClaude(client);
  const r=await c.story({words:["daisy chain","feeble"],topic:"the sea"},"").catch((e)=>({error:e}));
  const b=seen[0].body, sch=b.output_config&&b.output_config.format&&b.output_config.format.schema;
  check("a story question asks the bigger model (Sonnet 5.5), allows at most 6000 tokens (room: the answer itself is about 600) and asks for HIGH effort (a word stays low)",b.model==="claude-sonnet-5-5"&&b.max_tokens===6000&&b.output_config&&b.output_config.effort==="high",JSON.stringify([b.model,b.max_tokens,b.output_config&&b.output_config.effort]));
  check("the story rulebook and the group words and topic are sent",text(b.system)===rules.STORY_SYSTEM&&text(b.messages[0].content)==='Group words: "daisy chain", "feeble"\nTopic: "the sea"',text(b.messages[0].content));
  check("the story answer must follow the new fixed shape: a title and a list of sentences, each sentence with en and he (JSON schema)",!!sch&&Object.keys(sch.properties).sort().join()==="sentences,title"&&sch.properties.sentences.type==="array"&&!!sch.properties.sentences.items&&Object.keys(sch.properties.sentences.items.properties||{}).sort().join()==="en,he",JSON.stringify(sch&&sch.properties).slice(0,200));
  check("a story answer is read back as a title and a list of {en, he} sentences (as given), and costs (700 x 2.0 + 300 x 10.0) / 1,000,000",!r.error&&r.data.title==="A Day in the Park"&&Array.isArray(r.data.sentences)&&r.data.sentences.length===good.sentences.length&&r.data.sentences.every((s,i)=>s.en===good.sentences[i].en&&s.he===good.sentences[i].he)&&r.data.story_en===undefined&&Math.abs(r.usage.cost-0.0044)<1e-12,r.error?"the answer was refused: "+String(r.error.message).slice(0,150):JSON.stringify(r.usage));
  await c.story({words:["feeble"],topic:""},"").catch(()=>null);
  check("no topic: no topic line",text(seen[1].body.messages[0].content)==='Group words: "feeble"');
 }
 // ---- the story rulebook and the story answer shape ----
 {
  const S=rules.STORY_SYSTEM;
  check("the rulebook says the words may have nothing to do with each other",S.includes("may have nothing to do with each other"));
  check("... and tells the AI not to follow their order",S.includes("Do not follow their order"));
  check("... and that silly is fine",S.includes("Silly is fine"));
  check("... and that a story from only one or two words is still a full story (80 to 130 words, a few characters and a small adventure)",S.includes("Even if you get only one or two words")&&S.includes("a few characters and a small adventure"),"");
  check("... and that a word is used as it is written or with another ending, and never turned into a different word",S.includes("exactly as it is written")&&S.includes("doze off, dozed off")&&S.includes("not struck"),"");
  check("... and that no sentence is longer than 14 words",S.includes("no sentence is longer than 14 words"));
  check("... and asks for a list of sentences, each with its English sentence (en) and its Hebrew translation (he), in the same order",S.includes("list of sentences")&&S.includes("(en)")&&S.includes("(he)")&&S.includes("in the same order"));
  check("... Hebrew only in he, and the old whole-story Hebrew field (story_he) is gone",S.includes("In he use Hebrew only, no English letters")&&!S.includes("story_he")&&!S.includes("story_en"));
  check("... the rules that stay: 80 to 130 words, every word at least once (the ending may change), a short title, and a topic is only a theme",S.includes("80 to 130 words")&&S.includes("at least once")&&S.includes("quivered")&&S.includes("short title")&&S.includes("only a theme"));
  const sentences=[{en:"Tom ran.",he:"תום רץ."},{en:"He sat.",he:"הוא ישב."}];
  check("the story shape accepts a title and a list of {en, he} sentences",rules.StorySchema.safeParse({title:"A title",sentences}).success===true&&rules.StorySchema.safeParse(goodStory(["feeble"])).success===true);
  check("... and rejects the old shape { title, story_en, story_he }",rules.StorySchema.safeParse({title:"A title",story_en:"Tom ran.",story_he:"תום רץ."}).success===false);
  check("... and a sentence without he, a missing title, sentences that are one text, and sentences that are plain texts",
   rules.StorySchema.safeParse({title:"A title",sentences:[{en:"Tom ran."}]}).success===false&&rules.StorySchema.safeParse({sentences}).success===false&&rules.StorySchema.safeParse({title:"A title",sentences:"Tom ran."}).success===false&&rules.StorySchema.safeParse({title:"A title",sentences:["Tom ran."]}).success===false);
 }
 // ---- when Claude does not give a usable answer ----
 {
  const refuse=pretend(msg("",{content:[],stop_reason:"refusal"}));
  const e1=await rejects(makeClaude(refuse.client).word("quiver",""));
  check("a refusal is an error, not an answer",!!e1&&/declin/i.test(e1.message),e1&&e1.message);
  const cut=pretend(msg('{"input_word":"quiv',{stop_reason:"max_tokens"}));
  const e2=await rejects(makeClaude(cut.client).word("quiver",""));
  check("an answer that was cut off is an error",!!e2,"no error");
  const wrong=pretend(msg({input_word:"quiver"}));
  const e3=await rejects(makeClaude(wrong.client).word("quiver",""));
  check("an answer in the wrong shape (fields missing) is an error",!!e3,"no error");
  const oldStory=pretend(msg({title:"A Day in the Park",story_en:"Tom ran to the park.",story_he:"תום רץ לפארק."}));
  const e4=await rejects(makeClaude(oldStory.client).story({words:["feeble"],topic:""},""));
  check("a story in the old shape (one English text and one Hebrew text) is an error, not an answer",!!e4,"no error");
 }
 check("the cost formula: 1,000,000 tokens in and out of Haiku = $0.10 + $0.50",Math.abs(dollars(rules.MODELS.word,{input_tokens:1e6,output_tokens:1e6})-0.6)<1e-12);

 // ---- the server's own settings (what will be deployed) ----
 // index.js is loaded here for real, but the test must stay offline: while it loads, the real database and the real Anthropic client are replaced by stand-ins
 // (a fake Firestore that can be told to fail once, and a client that only counts how often it is made).
 const Module=require("module"), realLoad=Module._load, {makeFakeFirestore}=require("./fake-firestore");
 const fake=makeFakeFirestore(); let aiClients=0, failTransactions=0;
 const firestore={...fake.firestore,runTransaction:(fn)=>(failTransactions>0?(failTransactions--,Promise.reject(new Error("db exploded"))):fake.firestore.runTransaction(fn))};
 // also stand-ins for Gmail (nodemailer: it writes down every transport made and every mail sent; the in-memory "stream" transport builds a message and sends nothing)
 // and for Firebase Authentication (every id is a person with the email <id>@example.com)
 const sentMails=[], transports=[];
 const fakeNodemailer={createTransport:(o)=>{ transports.push(o); return {sendMail:async(m)=>{ if(o.streamTransport) return {message:Buffer.from("raw message")}; sentMails.push({...m,_host:o.host}); return {messageId:"<x@y>"}; }}; }};
 const fakeAuth={getUsers:async(ids)=>({users:ids.map((x)=>({uid:x.uid,email:x.uid+"@example.com"})),notFound:[]})};
 Module._load=function(request,...rest){
  if(request==="firebase-admin/firestore") return {getFirestore:()=>firestore,FieldValue:fake.FieldValue};
  if(request==="@anthropic-ai/sdk") return function Anthropic(){ aiClients++; };
  if(request==="nodemailer") return fakeNodemailer;
  if(request==="firebase-admin/auth") return {getAuth:()=>fakeAuth};
  return realLoad.call(this,request,...rest);
 };
 const idx=require("../functions/index.js"), ep=idx.askAI.__endpoint;
 Module._load=realLoad;
 check("the server is one callable function in Tel Aviv (2nd generation)",typeof idx.askAI==="function"&&!!ep.callableTrigger&&ep.platform==="gcfv2"&&JSON.stringify(ep.region)==='["me-west1"]',JSON.stringify([ep.platform,ep.region]));
 check("it can use the Anthropic key from Secret Manager, and nothing else secret",JSON.stringify(ep.secretEnvironmentVariables)==='[{"key":"ANTHROPIC_API_KEY"}]',JSON.stringify(ep.secretEnvironmentVariables));
 check("at most 3 copies run at once, a call may take up to 90 seconds, 256 MB of memory",ep.maxInstances===3&&ep.timeoutSeconds===90&&ep.availableMemoryMb===256,JSON.stringify([ep.maxInstances,ep.timeoutSeconds,ep.availableMemoryMb]));
 const e=await rejects(idx.askAI.run({data:{job:"word",word:"quiver"},auth:undefined,rawRequest:{}}));
 check("a call without a sign-in is refused straight away, in Hebrew, as before",!!e&&e.code==="unauthenticated"&&e.httpErrorCode.status===401&&e.message.includes("להתחבר"),e&&e.code);
 check("... the AI key is never read for it (no AI client is made), and the only thing written is one note for the daily report",aiClients===0&&fake.data.size===1&&[...fake.data.keys()][0].endsWith("_no-sign-in_none"),[...fake.data.keys()].join()+" AI clients: "+aiClients);
 {
  // an unexpected break inside the server (here: the database fails once): the person gets the usual Hebrew message, and the break is written down for the report
  const asU1={data:{job:"word",word:"quiver"},auth:{uid:"u1",token:{email:"u1@example.com"}},rawRequest:{}};
  const realErr=console.error; console.error=()=>{};
  failTransactions=1; const ex=await rejects(idx.askAI.run(asU1)); console.error=realErr;
  const note=[...fake.data].find(([k])=>k.includes("_unexpected_u1"));
  check("an unexpected break gives the person the usual Hebrew 'try again' (an internal error), never the real message",!!ex&&ex.code==="internal"&&ex.message.includes("לא הצלחנו")&&!/exploded/.test(ex.message),ex&&ex.code+" "+ex.message);
  check("... and it is written down as 'unexpected' for that person (an id, not an email), with the short message",!!note&&note[1].kind==="unexpected"&&note[1].uid==="u1"&&note[1].detail==="db exploded"&&note[1].count===1&&!JSON.stringify(note[1]).includes("@"),JSON.stringify(note&&note[1]));
  check("... and the AI key was still not read (the break came before any AI call)",aiClients===0);
 }
 {
  // ---- the daily report: the second function, connected to the clock ----
  const ep2=idx.dailyReport&&idx.dailyReport.__endpoint;
  check("the daily report is a scheduled function in Tel Aviv (2nd generation): every day at 08:00, Israel time",!!ep2&&typeof idx.dailyReport.run==="function"&&ep2.platform==="gcfv2"&&JSON.stringify(ep2.region)==='["me-west1"]'&&!!ep2.scheduleTrigger&&ep2.scheduleTrigger.schedule==="0 8 * * *"&&ep2.scheduleTrigger.timeZone==="Asia/Jerusalem",JSON.stringify(ep2&&[ep2.platform,ep2.region,ep2.scheduleTrigger]));
  check("... it can use the Gmail app password from Secret Manager and nothing else secret (never the AI key)",!!ep2&&JSON.stringify(ep2.secretEnvironmentVariables)==='[{"key":"GMAIL_APP_PASSWORD"}]',JSON.stringify(ep2&&ep2.secretEnvironmentVariables));
  check("... if it fails it is tried again at most twice, one copy at a time, up to 2 minutes, 256 MB",!!ep2&&ep2.scheduleTrigger.retryConfig&&ep2.scheduleTrigger.retryConfig.retryCount===2&&ep2.maxInstances===1&&ep2.timeoutSeconds===120&&ep2.availableMemoryMb===256,JSON.stringify(ep2&&[ep2.scheduleTrigger,ep2.maxInstances,ep2.timeoutSeconds,ep2.availableMemoryMb]));
  process.env.GMAIL_APP_PASSWORD="test-app-password";
  fake.data.set("config/report",{to:"owner@example.com",dryRun:false});
  const clientsBefore=aiClients;
  let ranErr=null; try{ await idx.dailyReport.run({}); }catch(e){ ranErr=e; }
  const mail=sentMails[0], smtp=transports.find((o)=>o.host);
  check("one run reads the settings from the database, builds yesterday's report and sends ONE email through Gmail (smtp.gmail.com, port 465, secure) with the app password from the secret",!ranErr&&sentMails.length===1&&mail.to==="owner@example.com"&&/^\[OK\] Slay the Word · /.test(mail.subject)&&!!smtp&&smtp.host==="smtp.gmail.com"&&smtp.port===465&&smtp.secure===true&&smtp.auth.user==="owner@example.com"&&smtp.auth.pass==="test-app-password",String(ranErr&&ranErr.stack).split("\n").slice(0,3).join(" / ")+" "+JSON.stringify(smtp));
  check("... it is sent as 'Slay the Word reports', and the AI key was never read",!!mail&&/Slay the Word reports/.test(mail.from)&&aiClients===clientsBefore);
  const runs=[...fake.data.keys()].filter((k)=>k.startsWith("reportRuns/"));
  check("... the run is noted for that day as 'sent'",runs.length===1&&fake.data.get(runs[0]).status==="sent",runs.join());
  await idx.dailyReport.run({});
  check("a second run on the same day sends nothing more",sentMails.length===1);
  fake.data.delete(runs[0]); fake.data.set("config/report",{to:"owner@example.com"});   // no 'dryRun: false': only a check
  await idx.dailyReport.run({});
  check("without 'dryRun: false' a run only checks: nothing more is sent, no connection to Gmail is opened (only the in-memory transport), the run is noted as 'dry-run'",sentMails.length===1&&transports.filter((o)=>o.host).length===1&&transports.some((o)=>o.streamTransport===true)&&fake.data.get(runs[0]).status==="dry-run",JSON.stringify(transports.map((o)=>o.host||"stream")));
  fake.data.delete("config/report");
  const noCfg=await rejects(idx.dailyReport.run({}));
  check("without settings a run fails with a message that points at config/report (so the log shows it and the scheduler tries again)",!!noCfg&&/config\/report/.test(noCfg.message),String(noCfg&&noCfg.message));
  delete process.env.GMAIL_APP_PASSWORD;
 }
 const src=fs.readFileSync(path.join(__dirname,"..","functions","index.js"),"utf8");
 check("only the two project addresses may call it from a web page",/cors: \["https:\/\/slay-the-word\.web\.app", "https:\/\/slay-the-word\.firebaseapp\.com"\]/.test(src));
 check("no key or token is written in any server file",!/sk-ant|AIza|ya29\.|-----BEGIN/.test(["index.js","src/engine.js","src/db.js","src/claude.js","src/rules.js","src/checks.js","src/validate.js","src/incidents.js","src/report.js","src/digest.js","src/email.js","src/mailer.js","src/dailyjob.js","package.json"].map((f)=>fs.readFileSync(path.join(__dirname,"..","functions",f),"utf8")).join("\n")));
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
