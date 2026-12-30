const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const {handle,MSG,dayOf,getLimits}=require("../functions/src/engine");
const {makeDb}=require("../functions/src/db");
const rules=require("../functions/src/rules");
const {makeFakeFirestore}=require("./fake-firestore");
const {makeFakeClaude,goodWord,goodStory,COST}=require("./fake-claude");

const T0=new Date("2026-12-16T10:00:00Z");   // noon in Israel (winter time is UTC+2)
const DAY="2026-12-16";
// a fresh pretend world: an empty database, a pretend Claude, a clock we can move
function mk(script,wrapDb){
 const f=makeFakeFirestore(), real=makeDb(f.firestore,f.FieldValue), claude=makeFakeClaude(script), clock={t:new Date(T0)}, logs=[];
 const db=wrapDb?wrapDb(real):real;
 return {data:f.data,claude,clock,logs,db,deps:{now:()=>clock.t,db,claude,log:(...a)=>logs.push(a.join(" "))}};
}
const as=(uid,job,data)=>({uid,email:uid+"@example.com",job,data:{job,...data}});
const run=(m,req)=>handle(req,m.deps);
const fails=async(m,req)=>{ try{ await handle(req,m.deps); return null; }catch(e){ return e; } };
const doc=(m,p)=>m.data.get(p);
const dn=(m,p)=>m.data.get(p)||{};                                  // like doc, but an empty record when there is none (so a missing record is a failed check, not a crash)
const safe=(p)=>p.then((r)=>r,(e)=>({error:e}));                    // an answer, or { error } (so one wrong answer is a failed check, not a crash)
const near=(a,b)=>Math.abs(a-b)<1e-12;
const wordN=(n)=>"word"+String.fromCharCode(97+Math.floor(n/26))+String.fromCharCode(97+(n%26));   // wordaa, wordab, ... (letters only)
const ask=(m,uid,w)=>run(m,as(uid,"word",{word:w}));

(async()=>{
 // ---- who and what is accepted ----
 {
  const m=mk(); const e=await fails(m,{uid:undefined,job:"word",data:{job:"word",word:"quiver"}});
  check("someone who is not signed in is refused, in Hebrew",!!e&&e.code==="unauthenticated"&&e.message===MSG.signIn,String(e&&e.code));
  check("... and nothing happens: no AI call, no count, no cost; the only thing stored is the note that someone called without a sign-in (daily report, step 2)",m.claude.calls.length===0&&m.data.size===1&&[...m.data.keys()].every((k)=>k.startsWith("incidents/")&&k.includes("_no-sign-in_")),[...m.data.keys()].join());
  const e2=await fails(m,as("u1","dance",{}));
  check("an unknown job is refused",!!e2&&e2.code==="invalid-input"&&e2.message===MSG.badJob);
  const bads=["","a/b",5,null,"x".repeat(41),"קיבוץ"], storedBefore=m.data.size;   // (this world already holds the one note from the call without a sign-in above)
  const res=[]; for(const b of bads) res.push(await fails(m,as("u1","word",{word:b})));
  check("a bad word is refused, in Hebrew, before anything is counted or asked or written down",res.every((e)=>e&&e.code==="invalid-input"&&e.message===MSG.badWord)&&m.claude.calls.length===0&&m.data.size===storedBefore);
 }

 // ---- a new word: the AI is asked, the answer is checked, saved, counted ----
 {
  const m=mk(); const r=await ask(m,"u1","Quiver");
  check("a new word: the AI is asked once and the answer comes back",r.source==="ai"&&r.word==="quiver"&&r.answer.input_word==="quiver"&&m.claude.calls.length===1,JSON.stringify(r).slice(0,120));
  check("the AI is given the cleaned word and no 'fix it' note",m.claude.calls[0].input==="quiver"&&!m.claude.calls[0].feedback);
  check("the answer says how much of today's allowance is used: 1 of 30",!!r.usage&&r.usage.kind==="words"&&r.usage.used===1&&r.usage.limit===30,JSON.stringify(r.usage));
  const d=doc(m,"dictionary/quiver");
  check("it is saved in the dictionary with the model, the rulebook version and the date, and nothing about the person",!!d&&d.word==="quiver"&&d.model==="claude-haiku-5-5"&&d.rulesVersion===rules.RULES_VERSION&&d.createdAt instanceof Date&&!JSON.stringify(d).includes("u1"),JSON.stringify(d));
  const u=doc(m,"usage/u1_"+DAY), all=doc(m,"usageAll/"+DAY);
  check("the person's count (1), the everybody count (1) and the estimated cost are saved",!!u&&u.words===1&&near(u.costUsd,COST)&&!!all&&all.words===1,JSON.stringify([u,all]));

  const r2=await ask(m,"u2"," QUIVER ");
  check("the same word again (other capital letters, another person): answered from the dictionary, the AI is not asked again",r2.source==="dictionary"&&r2.answer.translation_he===r.answer.translation_he&&m.claude.calls.length===1);
  check("... and it is free: nothing counted for the second person, no new cost, no usage figure",!doc(m,"usage/u2_"+DAY)&&doc(m,"usageAll/"+DAY).words===1&&near(doc(m,"usage/u1_"+DAY).costUsd,COST)&&r2.usage===undefined);
 }

 // ---- spelling mistakes are saved under what was typed ----
 {
  const typo=goodWord("tittred",{misspelled:true,did_you_mean:"tittered",sentences:["She tittered when the teacher dropped his book.","The children tittered behind their hands.","He tittered because the joke was so silly."]});
  const m=mk((k,input)=>input==="tittred"?typo:goodWord(input));
  const r=await ask(m,"u1","tittred");
  check("a misspelled word gets 'did you mean', and the answer is saved under the typed spelling",r.answer.misspelled===true&&r.answer.did_you_mean==="tittered"&&!!doc(m,"dictionary/tittred")&&!doc(m,"dictionary/tittered"));
  const r2=await ask(m,"u2","tittred");
  check("... so repeating the same mistake is free too",r2.source==="dictionary"&&m.claude.calls.length===1);
 }

 // ---- old, locked and broken dictionary entries ----
 {
  const m=mk();
  m.data.set("dictionary/oldword",{word:"oldword",answer:goodWord("oldword",{translation_he:"ישן"}),model:"x",rulesVersion:0,createdAt:T0});
  m.data.set("dictionary/lockedword",{word:"lockedword",answer:goodWord("lockedword",{translation_he:"נעול"}),model:"x",rulesVersion:0,locked:true,createdAt:T0});
  m.data.set("dictionary/broken",{word:"broken",answer:{translation_he:"x"},rulesVersion:rules.RULES_VERSION,createdAt:T0});
  const old=await ask(m,"u1","oldword");
  check("an answer from an older rulebook is ignored and made again, and the new one replaces it",old.source==="ai"&&doc(m,"dictionary/oldword").rulesVersion===rules.RULES_VERSION&&doc(m,"dictionary/oldword").answer.translation_he==="לרעוד");
  const lk=await ask(m,"u1","lockedword");
  check("an answer the owner locked is kept, even from an older rulebook, and is free",lk.source==="dictionary"&&lk.answer.translation_he==="נעול"&&m.claude.calls.length===1);
  const br=await ask(m,"u1","broken");
  check("a damaged entry is not shown: the word is made again",br.source==="ai"&&doc(m,"dictionary/broken").answer.sentences.length===3);
 }

 // ---- the daily limit per person ----
 {
  const m=mk(); const ok=[];
  for(let i=0;i<30;i++) ok.push((await ask(m,"u1",wordN(i))).source);
  check("a person can have 30 fresh word answers a day",ok.length===30&&ok.every((s)=>s==="ai")&&doc(m,"usage/u1_"+DAY).words===30);
  const e=await fails(m,as("u1","word",{word:wordN(30)}));
  check("the 31st is refused, in Hebrew, and says which limit it was",!!e&&e.code==="limit-reached"&&e.message===MSG.limit.words&&e.details.kind==="words"&&e.details.why==="person"&&e.details.limit===30,JSON.stringify(e&&e.details));
  check("... and the AI was not asked for it (30 asks in all)",m.claude.calls.length===30);
  const known=await ask(m,"u1",wordN(0));
  check("a word already in the dictionary still works after the limit (it is free)",known.source==="dictionary");
  const other=await ask(m,"u2",wordN(30));
  check("another person is not affected by that limit",other.source==="ai"&&doc(m,"usage/u2_"+DAY).words===1);
 }
 {
  const m=mk();
  const out=await Promise.all(Array.from({length:40},(_,i)=>fails(m,as("u1","word",{word:wordN(100+i)}))));
  const okN=out.filter((e)=>e===null).length, refused=out.filter((e)=>e&&e.code==="limit-reached").length;
  check("40 presses at the same moment: exactly 30 get through and 10 are refused (the limit cannot be beaten by pressing fast)",okN===30&&refused===10,`ok ${okN}, refused ${refused}`);
  check("... and exactly 30 AI calls were made and counted",m.claude.calls.length===30&&doc(m,"usage/u1_"+DAY).words===30&&doc(m,"usageAll/"+DAY).words===30);
 }

 // ---- the limit for everybody together, and the settings record ----
 {
  const m=mk(); m.data.set("config/limits",{allWordsPerDay:3});
  await ask(m,"u1",wordN(1)); await ask(m,"u2",wordN(2)); await ask(m,"u3",wordN(3));
  const e=await fails(m,as("u4","word",{word:wordN(4)}));
  check("the safety net for everybody together: after 3 fresh answers a new person is refused, with its own message",!!e&&e.code==="limit-reached"&&e.message===MSG.limitAll&&e.details.why==="all");
  check("... a word that is already in the dictionary is still free for them",(await ask(m,"u4",wordN(1))).source==="dictionary");
 }
 {
  const m=mk(); m.data.set("config/limits",{wordsPerDay:2});
  await ask(m,"u1",wordN(1)); await ask(m,"u1",wordN(2));
  const e=await fails(m,as("u1","word",{word:wordN(3)}));
  check("the limit numbers can be changed in the settings record (here 2 a day) without a new version of the server",!!e&&e.code==="limit-reached"&&e.details.limit===2);
  const bad=mk(); bad.data.set("config/limits",{wordsPerDay:"5",storiesPerDay:-1,reportsPerDay:2.5,allWordsPerDay:null});
  const L=await getLimits(bad.db);
  check("settings that are not whole numbers (text, negative, fractions, empty) are ignored: the defaults are used",L.wordsPerDay===30&&L.storiesPerDay===5&&L.reportsPerDay===5&&L.allWordsPerDay===150,JSON.stringify(L));
 }

 // ---- the day changes at midnight in Israel ----
 check("winter: the day changes at 22:00 UTC",dayOf(new Date("2026-12-16T21:59:59Z"))==="2026-12-16"&&dayOf(new Date("2026-12-16T22:00:00Z"))==="2026-12-17");
 check("summer (daylight saving): the day changes at 21:00 UTC",dayOf(new Date("2026-07-16T20:59:59Z"))==="2026-07-16"&&dayOf(new Date("2026-07-16T21:00:00Z"))==="2026-07-17");
 {
  const m=mk(); m.data.set("config/limits",{wordsPerDay:1});
  await ask(m,"u1",wordN(1));
  const e=await fails(m,as("u1","word",{word:wordN(2)}));
  m.clock.t=new Date("2026-12-17T10:00:00Z");
  const next=await fails(m,as("u1","word",{word:wordN(2)}));
  check("the next day the allowance starts again, and each day has its own count",!!e&&next===null&&doc(m,"usage/u1_2026-12-16").words===1&&doc(m,"usage/u1_2026-12-17").words===1);
 }

 // ---- when the AI goes wrong: the person is not charged, and the money is still counted ----
 {
  const m=mk(()=>{ throw new Error("boom"); });
  const e=await fails(m,as("u1","word",{word:"quiver"}));
  check("if the AI call fails the person gets a Hebrew 'try again' message",!!e&&e.code==="failed"&&e.message===MSG.failed);
  check("... the use is given back (count 0 for the person and for everybody), and nothing is saved",doc(m,"usage/u1_"+DAY).words===0&&doc(m,"usageAll/"+DAY).words===0&&!doc(m,"dictionary/quiver"));
  check("... and the server log gets the error text only (no words, no answers)",m.logs.length===1&&m.logs[0]==="the AI call failed: boom",m.logs.join("|"));
 }
 {
  const m=mk((k,input)=>goodWord(input,{sentences:[]}));
  const e=await fails(m,as("u1","word",{word:"quiver"}));
  check("an answer that fails the checks twice is never shown: a Hebrew 'try again' message",!!e&&e.code==="failed"&&e.message===MSG.failed&&m.claude.calls.length===2);
  check("... the second try is told what was wrong with the first",String(m.claude.calls[1].feedback).includes("Exactly 3 sentences")&&!m.claude.calls[0].feedback);
  check("... the use is given back, nothing is saved, but both tries are counted as cost",doc(m,"usage/u1_"+DAY).words===0&&!doc(m,"dictionary/quiver")&&near(doc(m,"usage/u1_"+DAY).costUsd,2*COST),JSON.stringify(doc(m,"usage/u1_"+DAY)));
 }
 {
  const m=mk((k,input,fb,n)=>n===1?goodWord(input,{translation_he:"לרעוד quiver"}):goodWord(input));
  const r=await ask(m,"u1","quiver");
  check("an answer that fails once but passes on the second try is used: 2 AI calls, 1 use counted, 2 tries of cost",r.source==="ai"&&m.claude.calls.length===2&&doc(m,"usage/u1_"+DAY).words===1&&near(doc(m,"usage/u1_"+DAY).costUsd,2*COST)&&!!doc(m,"dictionary/quiver"));
  check("... and the second try was told 'Translation is Hebrew only'",String(m.claude.calls[1].feedback).includes("Translation is Hebrew only"));
 }
 {
  const m=mk(null,(real)=>({...real,putDictionary:async()=>{ throw new Error("disk full"); }}));
  const r=await ask(m,"u1","quiver");
  check("if saving to the dictionary fails the person still gets the answer",r.source==="ai"&&r.answer.input_word==="quiver");
  const m2=mk(null,(real)=>({...real,getDictionary:async()=>{ throw new Error("unreachable"); }}));
  const r2=await ask(m2,"u1","quiver");
  check("if the dictionary cannot be read, the word is simply made fresh",r2.source==="ai"&&m2.claude.calls.length===1);
 }

 // ---- stories ----
 {
  const m=mk(); const good=goodStory(["daisy chain","feeble","quiver"]);
  const r=await safe(run(m,as("u1","story",{words:["Daisy chain","feeble","Feeble"," quiver "],topic:"the  sea"})));
  check("a story: the words are cleaned and de-duplicated, the topic is passed on, a story comes back",r.source==="ai"&&!!r.story&&r.story.title==="A Day in the Park"&&JSON.stringify(m.claude.calls[0].input)===JSON.stringify({words:["daisy chain","feeble","quiver"],topic:"the sea"}),JSON.stringify(r.error?String(r.error.message):m.claude.calls[0]&&m.claude.calls[0].input));
  check("... it comes back as a title and a list of {en, he} sentences, exactly as the AI gave it (no story_en or story_he)",!!r.story&&Array.isArray(r.story.sentences)&&r.story.sentences.length>=12&&r.story.sentences.every((s)=>typeof s.en==="string"&&typeof s.he==="string")&&JSON.stringify(r.story)===JSON.stringify(good)&&r.story.story_en===undefined&&r.story.story_he===undefined,r.error?String(r.error.message):JSON.stringify(r.story).slice(0,120));
  check("... it counts 1 of 5 stories, and everybody's story count",!!r.usage&&r.usage.kind==="stories"&&r.usage.used===1&&r.usage.limit===5&&dn(m,"usageAll/"+DAY).stories===1,JSON.stringify(r.usage));
  await safe(run(m,as("u1","story",{words:["daisy chain","feeble","quiver"],topic:"the sea"})));
  check("stories are never saved or reused: the same request asks the AI again",m.claude.calls.length===2&&![...m.data.keys()].some((k)=>k.startsWith("dictionary/")));
  for(let i=0;i<3;i++) await safe(run(m,as("u1","story",{words:["feeble"]})));
  const e=await fails(m,as("u1","story",{words:["feeble"]}));
  check("the 6th story of the day is refused, in Hebrew",!!e&&e.code==="limit-reached"&&e.message===MSG.limit.stories&&e.details.kind==="stories"&&e.details.limit===5,String(e&&e.code));
 }
 {
  const m=mk(); const out=[];
  for(const d of [{words:[]},{words:["a","b","c","d","e","f","g"]},{words:"bark"},{words:["bark","12"]},{words:["bark"],topic:'the "sea"'},{words:["bark"],topic:"x".repeat(41)}]) out.push(await fails(m,as("u1","story",d)));
  check("a story with 0 or 7 words, a bad word or a bad topic is refused, before anything is counted or asked",out.every((e)=>e&&e.code==="invalid-input")&&m.claude.calls.length===0&&m.data.size===0,out.map((e)=>e&&e.code).join());
 }
 {
  const emptyHe=(input)=>{ const g=goodStory(input.words); return {...g,sentences:g.sentences.map((s,j)=>(j===4?{...s,he:""}:s))}; };   // one sentence without its Hebrew
  const HE_NAME="Every Hebrew sentence is Hebrew only and not empty";
  const f=mk((k,input)=>emptyHe(input));
  const e=await fails(f,as("u1","story",{words:["bark"]}));
  check("a story with an empty Hebrew sentence fails the checks three times and is never shown, and the use is given back",!!e&&e.code==="failed"&&e.message===MSG.failed&&f.claude.calls.length===3&&dn(f,"usage/u1_"+DAY).stories===0,String(e&&e.code));
  check("... the second try is told which check failed, the first is not told anything",String(f.claude.calls[1]&&f.claude.calls[1].feedback).includes(HE_NAME)&&!f.claude.calls[0].feedback,String(f.claude.calls[1]&&f.claude.calls[1].feedback));
  check("... all three tries are counted as cost, and nothing is saved",near(dn(f,"usage/u1_"+DAY).costUsd,3*COST)&&![...f.data.keys()].some((k)=>k.startsWith("dictionary/")),JSON.stringify(doc(f,"usage/u1_"+DAY)));
  const g=mk((k,input,fb,n)=>n===1?emptyHe(input):goodStory(input.words));
  const r=await safe(run(g,as("u1","story",{words:["bark"]})));
  check("a story that fails once but passes on the second try is shown: 2 AI calls, 1 use counted, 2 tries of cost",!!r.story&&Array.isArray(r.story.sentences)&&r.story.sentences.every((s)=>s.he!=="")&&g.claude.calls.length===2&&dn(g,"usage/u1_"+DAY).stories===1&&near(dn(g,"usage/u1_"+DAY).costUsd,2*COST),r.error?String(r.error.message):JSON.stringify(doc(g,"usage/u1_"+DAY)));
  check("... and the second try was told 'Every Hebrew sentence is Hebrew only and not empty'",String(g.claude.calls[1]&&g.claude.calls[1].feedback).includes(HE_NAME),String(g.claude.calls[1]&&g.claude.calls[1].feedback));
  {
   // round 2 (the garbled "wags" line): a Hebrew sentence with a few English letters in it is NOT shown; before, up to 20% English letters passed
   const mixed=(input)=>{ const g=goodStory(input.words); return {...g,sentences:g.sentences.map((s,j)=>(j===3?{...s,he:s.he+" וזנבו מwags"}:s))}; };
   const mx=mk((k,input)=>mixed(input));
   const em=await fails(mx,as("u1","story",{words:["bark"]}));
   check("a story whose Hebrew line has English letters inside (the garbled 'wags' line) fails three times, is never shown, and the use is given back",!!em&&em.code==="failed"&&mx.claude.calls.length===3&&dn(mx,"usage/u1_"+DAY).stories===0&&String(mx.claude.calls[1]&&mx.claude.calls[1].feedback).includes(HE_NAME),String(em&&em.code));
  }
  const old=mk((k,input)=>{ const x=goodStory(input.words); return {title:x.title,story_en:x.sentences.map((s)=>s.en).join(" "),story_he:x.sentences.map((s)=>s.he).join(" ")}; });
  const eo=await fails(old,as("u1","story",{words:["bark"]}));
  check("an answer in the old shape (one English text, one Hebrew text) is never shown: it fails the checks three times and the use is given back",!!eo&&eo.code==="failed"&&old.claude.calls.length===3&&dn(old,"usage/u1_"+DAY).stories===0,String(eo&&eo.code));
  {
   // a story that leaves out a word: the second try is told WHICH word, and the log gets the names of the failed checks only
   const lacking=(input)=>goodStory(input.words.map((w)=>(w==="feeble"?"tired":w)));
   const h=mk((k,input)=>lacking(input));
   const eh=await fails(h,as("u1","story",{words:["daisy chain","feeble"]}));
   check("a story that leaves out a word fails three times and is never shown",!!eh&&eh.code==="failed"&&h.claude.calls.length===3&&dn(h,"usage/u1_"+DAY).stories===0,String(eh&&eh.code));
   const fb=String(h.claude.calls[1]&&h.claude.calls[1].feedback);
   check("... the second try is told the check AND which word is missing",fb.includes("Uses every group word")&&fb.includes("missing: feeble"),fb);
   check("... the server log gets one line with the names of the failed checks, and no word and no story text",h.logs.length===1&&h.logs[0].startsWith("the story failed the checks:")&&h.logs[0].includes("Uses every group word")&&!/feeble|daisy|tired|Tom/.test(h.logs[0]),h.logs.join("|"));
   const ok2=mk((k,input,fb2,n)=>(n===1?lacking(input):goodStory(input.words)));
   const r2=await safe(run(ok2,as("u1","story",{words:["daisy chain","feeble"]})));
   check("a story that passes on the second try writes nothing to the log",!!r2.story&&ok2.logs.length===0,ok2.logs.join("|"));
   // a story that is far too short: the log line has the NUMBERS (how many words and sentences), never the story
   const tiny=(input)=>{ const g=goodStory(input.words); return {...g,sentences:g.sentences.slice(0,5)}; };
   const sh=mk((k,input)=>tiny(input));
   const es=await fails(sh,as("u1","story",{words:["bark"]}));
   const L=sh.logs[0]||"";
   // 27 December: a story gets up to THREE tries (a word still two). The probe: at "high" effort 5 of 8 stories passed at once, 7 within two tries, all 8 within three.
   {
    const third=mk((k,input,fb,n)=>(n<3?tiny(input):goodStory(input.words)));
    const r3=await safe(run(third,as("u1","story",{words:["bark"]})));
    check("a story that fails twice and passes on the third try is shown: 3 AI calls, 1 use counted, 3 tries of cost, nothing in the log",!!r3.story&&third.claude.calls.length===3&&dn(third,"usage/u1_"+DAY).stories===1&&near(dn(third,"usage/u1_"+DAY).costUsd,3*COST)&&third.logs.length===0,r3.error?String(r3.error.code):JSON.stringify(doc(third,"usage/u1_"+DAY)));
    check("... the third try is told what was wrong with the second",String(third.claude.calls[2]&&third.claude.calls[2].feedback).includes("Story is 70 to 140 words")&&!third.claude.calls[0].feedback,String(third.claude.calls[2]&&third.claude.calls[2].feedback));
    check("... the server log of a story that fails three times has the three tries in one line",sh.logs.length===1&&L.split(" | ").length===3,L);
    // a word is still asked at most twice
    const w2=mk((k,input)=>goodWord(input,{sentences:[]}));
    const ew=await fails(w2,as("u1","word",{word:"quiver"}));
    check("a word that fails the checks is still asked only twice (the third try is for stories)",!!ew&&ew.code==="failed"&&w2.claude.calls.length===2,String(ew&&ew.code)+" "+w2.claude.calls.length);
    // a slow request: every try takes 25 s of the clock; after two (50 s) there is no room for a third (the function is stopped at 90 s)
    let slow; slow=mk((k,input)=>{ slow.clock.t=new Date(slow.clock.t.getTime()+25000); return tiny(input); });
    const es2=await fails(slow,as("u1","story",{words:["bark"]}));
    check("after two slow tries (25 s each) there is no third try: the call stops with the usual message and the use is given back",!!es2&&es2.code==="failed"&&es2.message===MSG.failed&&slow.claude.calls.length===2&&dn(slow,"usage/u1_"+DAY).stories===0,String(es2&&es2.code)+" "+slow.claude.calls.length);
    let quick; quick=mk((k,input,fb,n)=>{ quick.clock.t=new Date(quick.clock.t.getTime()+15000); return n<3?tiny(input):goodStory(input.words); });
    const rq=await safe(run(quick,as("u1","story",{words:["bark"]})));
    check("two tries of 15 s each leave room: the third try is made and its story is shown",!!rq.story&&quick.claude.calls.length===3,rq.error?String(rq.error.code):"");
   }
   check("a story that is too short is refused, and the log line says how long it was (words and sentences), without any story text",!!es&&es.code==="failed"&&sh.logs.length===1&&/Story is 70 to 140 words \(\d+ words\)/.test(L)&&L.includes("Has 6 to 25 sentences (5 sentences)")&&!/Tom|bark/.test(L),L);
  }
 }

 // ---- "this answer is wrong" requests ----
 {
  const m=mk(); await ask(m,"u1","quiver");
  const before=JSON.stringify(doc(m,"dictionary/quiver"));
  const e1=await fails(m,as("u2","report",{word:"unknownword",note:"x"}));
  check("a request about a word that is not in the dictionary is refused, and not counted",!!e1&&e1.code==="not-found"&&e1.message===MSG.noEntry&&!doc(m,"usage/u2_"+DAY));
  const e2=await fails(m,as("u2","report",{word:"quiver",note:"   "}));
  const e3=await fails(m,as("u2","report",{word:"quiver",note:"x".repeat(201)}));
  check("an empty or too long note is refused",!!e2&&e2.code==="invalid-input"&&e2.message===MSG.badNote&&!!e3&&e3.code==="invalid-input");
  const r=await run(m,as("u2","report",{word:"Quiver",note:"התרגום הנכון הוא: לרעוד"}));
  const s=doc(m,"suggestions/u2__quiver");
  check("a request is stored for the owner: who, which word, the note, what was shown, status 'new'",r.ok===true&&!!s&&s.uid==="u2"&&s.email==="u2@example.com"&&s.word==="quiver"&&s.note==="התרגום הנכון הוא: לרעוד"&&s.shownTranslation==="לרעוד"&&s.status==="new"&&s.createdAt instanceof Date,JSON.stringify(s));
  check("the dictionary is NOT changed by a request",JSON.stringify(doc(m,"dictionary/quiver"))===before);
  const again=await fails(m,as("u2","report",{word:"quiver",note:"second try"}));
  check("a second request about the same word while the first is waiting is refused, and does not use up an allowance",!!again&&again.code==="already-sent"&&again.message===MSG.alreadySent&&doc(m,"usage/u2_"+DAY).reports===1&&doc(m,"suggestions/u2__quiver").note==="התרגום הנכון הוא: לרעוד");
  doc(m,"suggestions/u2__quiver").status="done";   // the owner has dealt with it
  const third=await run(m,as("u2","report",{word:"quiver",note:"new problem"}));
  check("after the owner has dealt with it, a new request about that word is welcome",third.ok===true&&doc(m,"suggestions/u2__quiver").status==="new"&&doc(m,"suggestions/u2__quiver").note==="new problem"&&doc(m,"usage/u2_"+DAY).reports===2);
  check("requests have no 'everybody together' count",doc(m,"usageAll/"+DAY).reports===undefined);
 }
 {
  const m=mk(); for(let i=0;i<6;i++) m.data.set("dictionary/"+wordN(i),{word:wordN(i),answer:goodWord(wordN(i)),model:"x",rulesVersion:rules.RULES_VERSION,createdAt:T0});
  const out=[]; for(let i=0;i<6;i++) out.push(await fails(m,as("u1","report",{word:wordN(i),note:"wrong"})));
  check("at most 5 requests a day per person; the 6th is refused in Hebrew",out.slice(0,5).every((e)=>e===null)&&!!out[5]&&out[5].code==="limit-reached"&&out[5].message===MSG.limit.reports);
 }

 // ---- privacy ----
 {
  const m=mk(); await ask(m,"u1","quiver"); await ask(m,"u2","bark"); await safe(run(m,as("u1","story",{words:["bark"],topic:"the sea"})));
  await run(m,as("u1","report",{word:"quiver",note:"hmm"}));
  const keys=[...m.data.keys()];
  const dictOk=keys.filter((k)=>k.startsWith("dictionary/")).every((k)=>Object.keys(m.data.get(k)).every((f)=>["word","answer","model","rulesVersion","createdAt","locked"].includes(f)));
  const usageOk=keys.filter((k)=>k.startsWith("usage")).every((k)=>!/quiver|bark|the sea|@example/.test(JSON.stringify(m.data.get(k))));
  const emailsOnlyInSuggestions=keys.filter((k)=>!k.startsWith("suggestions/")).every((k)=>!JSON.stringify(m.data.get(k)).includes("@example.com"));
  check("the dictionary holds only words and answers (never who asked); counts hold no words, stories or topics; emails appear only in requests",dictOk&&usageOk&&emailsOnlyInSuggestions,keys.join(","));
 }
 {
  const m=mk(); await m.db.release("words","ghost",DAY);
  check("giving back a use that was never taken never goes below zero",!doc(m,"usage/ghost_"+DAY)||doc(m,"usage/ghost_"+DAY).words===undefined||doc(m,"usage/ghost_"+DAY).words===0);
 }
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
