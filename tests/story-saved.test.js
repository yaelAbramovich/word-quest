const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
// Saved stories (owner's idea 1, round 2): the phone keeps every finished story for 24 hours (localStorage key wqStories, nothing on a server).
//  - a finished story is stored (words, topic, time, the story); the same list is shown on the flashcards start screen, newest first, with the words and the time left
//  - tapping one opens it with NO call to the AI; asking for the same words again (from the summary) also shows the saved story, with no call and no daily story used
//  - "סיפור חדש" writes a new one in its place (one call); an expired story (24 hours) is dropped; broken data does no harm; at most 12 are kept
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
const HOUR=3600000;
const SENT=[["Bo is a happy dog.","בו הוא כלב שמח."],["Bo runs in, and his tail wags.","בו נכנס בריצה, והזנב שלו מכשכש."],["The cat sits on a bank.","החתולה יושבת על גדה."],["Bo sees the cat and barks.","בו רואה את החתולה ונובח."],["The cat jumps into the hedge.","החתולה קופצת אל הגדר החיה."],["Bo stops and smiles.","בו עוצר ומחייך."]];
const T={label:"סיפורים שנשמרו ל־24 שעות:",fresh:"סיפור חדש",back:"חזרה",saved:"הסיפור נשמר במכשיר ל־24 שעות. אפשר לחזור אליו ממסך הכרטיסיות.",kept:(l)=>`הסיפור שמור במכשיר, ${l}. נכתב על ידי AI וייתכנו בו טעויות.`};
const J=JSON.stringify;
(async()=>{
 let calls=0, limitOnNext=false;
 const app=await openApp({weak:[],script:fake("mom@example.com"),before:async(pg)=>{
  await pg.route(SERVER,async(route)=>{ const r=route.request(); if(r.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
   if(limitOnNext) return route.fulfill({status:429,headers:{...CORS,"content-type":"application/json"},body:J({error:{status:"RESOURCE_EXHAUSTED",message:"הגעת למגבלה היומית של סיפורים.",details:{kind:"stories",why:"person",limit:5}}})});
   calls++; const words=(JSON.parse(r.postData()||"{}").data||{}).words||[];
   route.fulfill({status:200,headers:{...CORS,"content-type":"application/json"},body:J({result:{source:"ai",story:{title:"Bo and the Cat #"+calls,sentences:SENT.map(([en,he])=>({en,he}))},usage:{kind:"stories",used:calls,limit:5}}})}); }); }});
 const p=app.page; p.setDefaultTimeout(6000);
 const stored=()=>p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem("wqStories")||"[]"); }catch(e){ return "bad"; } });
 const round=async()=>{ await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart"); await p.click("#cdStart");
  for(let i=0;i<60;i++){ if(await p.$(".cdsum")) break; if(!(await p.$("#cdShow"))) break; await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])"); await p.click(i<3?"#cdNo":"#cdOk"); await p.waitForTimeout(20); }
  await p.waitForSelector("#stBtn"); };
 const home=async()=>{ await p.click("[data-tab=quiz]"); await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart"); };
 const screen=()=>p.evaluate(()=>{ const q=s=>document.querySelector(s), t=e=>e?e.textContent.replace(/\s+/g," ").trim():null;
  return {title:t(q(".sttitle")),fresh:t(q("#stFresh")),back:t(q("#stBack")),lim:!!q(".stlim"),last:!!q(".stlast"),kept:t(q(".stkept")),note:t(q(".stsavednote")),tip2:t(q(".sttip2:not(.stkept)"))}; });

 // ---- A. nothing saved before the first story; a finished story is stored and listed ----
 check("A0. before any story there is no list on the start screen and nothing is stored",!(await p.$(".stsaved"))&&(await stored()).length===0);
 await round(); await p.click("#stBtn"); await p.waitForSelector(".story .strow");
 const s1=await screen(), st1=await stored();
 check("A1. the first story is written by the AI (1 call), shows the 'saved for 24 hours' note and the daily limit line",calls===1&&s1.title==="Bo and the Cat #1"&&s1.note===T.saved&&s1.lim&&s1.fresh===null,J([calls,s1]));
 check("A2. it is stored: one entry with the words, the time (now), the title and every sentence with its Hebrew",Array.isArray(st1)&&st1.length===1&&st1[0].words.length===3&&Math.abs(Date.now()-st1[0].at)<30000&&st1[0].story.title==="Bo and the Cat #1"&&st1[0].story.sentences.length===6&&st1[0].story.sentences.every(x=>x.en&&x.he),J(st1&&st1[0]&&[st1[0].words,st1[0].at,st1[0].story&&st1[0].story.title]));
 await p.click("#stBack"); await p.waitForSelector("#stBtn");
 // asking again for the same words from the summary: the saved story, no call
 await p.click("#stBtn"); await p.waitForSelector(".story .strow");
 const s2=await screen();
 check("A3. the same words again: the SAVED story is shown, with no new call to the AI and no daily story used (no limit line, no 'last story' box)",calls===1&&s2.title==="Bo and the Cat #1"&&!s2.lim&&!s2.last&&s2.kept===T.kept("עוד 24 שעות")&&s2.fresh===T.fresh&&s2.back==="חזרה לסיכום",J([calls,s2]));
 await p.click("#stBack"); await p.waitForSelector("#stBtn");

 // ---- B. the list on the start screen ----
 await home(); await p.waitForSelector(".stsaved");
 const list=await p.evaluate(()=>({label:document.querySelector(".stsaved .cdcap").textContent.trim(),rows:[...document.querySelectorAll(".stsaved .stsv")].map(b=>({t:b.querySelector(".stsv-t").textContent,w:b.querySelector(".stsv-w").textContent,l:b.querySelector(".stsv-l").textContent,h:b.getBoundingClientRect().height,tdir:b.querySelector(".stsv-t").dir,wdir:b.querySelector(".stsv-w").dir})),startFirst:document.querySelector("#cdBody").firstElementChild.id}));
 check("B1. the start screen lists the saved story under the start button: the label, the title (ltr), its words (ltr) and the time left",list.label===T.label&&list.startFirst==="cdStart"&&list.rows.length===1&&list.rows[0].t==="Bo and the Cat #1"&&list.rows[0].w===st1[0].words.join(", ")&&list.rows[0].l==="עוד 24 שעות"&&list.rows[0].tdir==="ltr"&&list.rows[0].wdir==="ltr"&&list.rows[0].h>=44,J(list));
 await p.click(".stsv"); await p.waitForSelector(".story .strow");
 const s3=await screen();
 check("B2. tapping it opens the story with NO call to the AI; the buttons are 'סיפור חדש' and 'חזרה'; the tip says it is kept on the phone",calls===1&&s3.title==="Bo and the Cat #1"&&s3.fresh===T.fresh&&s3.back===T.back&&s3.kept===T.kept("עוד 24 שעות"),J([calls,s3]));
 await p.click(".strow"); await p.click("#stToggle");
 const he=await p.evaluate(()=>[...document.querySelectorAll(".strow .sthe")].map(e=>e.textContent));
 check("B3. the saved story works like a new one: the Hebrew opens under every sentence",he.length===6&&he[0]==="בו הוא כלב שמח.",J(he));
 await p.click("#stBack"); await p.waitForSelector(".stsaved");
 check("B4. 'חזרה' goes back to the start screen with the list (not to a summary)",!!(await p.$("#cdStart"))&&(await p.$$(".stsaved .stsv")).length===1);

 // ---- C. "סיפור חדש" replaces it ----
 await p.click(".stsv"); await p.waitForSelector(".story .strow"); await p.click("#stFresh"); await p.waitForSelector(".story .stwait",{timeout:3000}).catch(()=>{});
 await p.waitForFunction(()=>{ const t=document.querySelector(".sttitle"); return t&&/#2/.test(t.textContent); });
 const s4=await screen(), st4=await stored();
 check("C1. 'סיפור חדש' makes ONE new call and shows the new story, which is a fresh story (limit line shown) and replaces the old one in the list",calls===2&&s4.title==="Bo and the Cat #2"&&s4.lim&&s4.fresh===null&&st4.length===1&&st4[0].story.title==="Bo and the Cat #2",J([calls,s4.title,s4.lim,st4.length]));
 await p.click("#stBack"); await p.waitForSelector(".stsaved");

 // ---- D. the daily limit does not matter for a saved story ----
 limitOnNext=true;
 await p.click(".stsv"); await p.waitForSelector(".story .strow");
 check("D1. even when the daily limit is used up a saved story still opens (it never asks the server)",(await screen()).title==="Bo and the Cat #2"&&calls===2);
 await p.click("#stFresh"); await p.waitForSelector(".story .stmsg");
 const lim=await p.evaluate(()=>({retry:!!document.getElementById("stRetry"),back:!!document.getElementById("stBack"),msg:document.querySelector(".stmsg").textContent.trim()}));
 check("D2. 'סיפור חדש' with the limit used up shows the limit message (no retry button), and the saved story is NOT lost",!lim.retry&&lim.back&&(await stored()).length===1&&(await stored())[0].story.title==="Bo and the Cat #2",J(lim));
 limitOnNext=false;
 await p.click("#stBack"); await p.waitForSelector(".stsaved");

 // ---- E. time: 22.5 h old = 'עוד שעה', 23.5 h old = 'פחות משעה', 25 h old = gone ----
 const setAge=(h)=>p.evaluate((ms)=>{ const a=JSON.parse(localStorage.getItem("wqStories")); a[0].at=Date.now()-ms; localStorage.setItem("wqStories",JSON.stringify(a)); },h*HOUR);
 const leftText=async()=>{ await home(); const e=await p.$(".stsv-l"); return e?await e.textContent():null; };
 await setAge(22.5); const l1=await leftText();
 await setAge(23.5); const l2=await leftText();
 await setAge(2); const l3=await leftText();
 check("E1. the time left is 'עוד שעה' (1.5 h), 'פחות משעה' (30 min) and 'עוד 22 שעות' (22 h)",l1==="עוד שעה"&&l2==="פחות משעה"&&l3==="עוד 22 שעות",J([l1,l2,l3]));
 await setAge(25); await home();
 check("E2. after 24 hours the story is gone from the list AND from the phone",!(await p.$(".stsaved"))&&(await stored()).length===0,J(await stored()));
 // asking for the same words after it expired writes a new one
 await round(); const before=calls; await p.click("#stBtn"); await p.waitForSelector(".story .strow");
 check("E3. a new round and a story: it is written again (one call) and stored",calls===before+1&&(await stored()).length===1);
 await p.click("#stBack");

 // ---- F. broken data and the size of the list ----
 await p.evaluate(()=>localStorage.setItem("wqStories","not json at all")); await home();
 check("F1. a broken wqStories value does no harm: no list, no page error",!(await p.$(".stsaved")));
 await p.evaluate(()=>localStorage.setItem("wqStories",JSON.stringify([null,5,"x",{at:"now"},{at:Date.now(),words:["a"],story:{title:"t"}},{at:Date.now()+99*3600000,words:["bank"],story:{title:"future",sentences:[{en:"a",he:"ב"}]}}]))); await home();
 check("F2. entries that are not stories (or are dated in the future) are dropped and removed from the phone",!(await p.$(".stsaved"))&&(await stored()).length===0,J(await stored()));
 // 14 stories in the list: only the newest 12 stay once a new one is added
 await p.evaluate(()=>{ const now=Date.now(), a=[]; for(let i=0;i<14;i++) a.push({at:now-(i+1)*60000,words:["word"+i],topic:"",story:{title:"T"+i,sentences:[{en:"A "+i+".",he:"ב"+i}]}}); localStorage.setItem("wqStories",JSON.stringify(a)); });
 await home(); const n14=(await p.$$(".stsaved .stsv")).length;
 await round(); await p.click("#stBtn"); await p.waitForSelector(".story .strow"); await p.click("#stBack");
 const st=await stored();
 check("F3. at most 12 are kept: the newest first, the oldest are dropped when a new one comes",n14===14&&st.length===12&&st[0].story.title.startsWith("Bo and the Cat")&&st.every((x,i)=>i===0||st[i-1].at>=x.at),J([n14,st.length,st.map(x=>x.story.title)]));

 // ---- G. a saved story can be read with no network at all ----
 await p.evaluate(()=>localStorage.setItem("wqStories",JSON.stringify([{at:Date.now()-3600000,words:["bank","hedge"],topic:"",story:{title:"Offline Tale",sentences:[{en:"The bank is near the hedge.",he:"הגדה קרובה לגדר החיה."},{en:"It is small.",he:"היא קטנה."}]}}])));
 await p.context().setOffline(true); await home();
 await p.click(".stsv"); await p.waitForSelector(".story .strow");
 const off=await p.evaluate(()=>({title:document.querySelector(".sttitle").textContent,rows:document.querySelectorAll(".strow").length,marks:[...document.querySelectorAll("mark")].map(m=>m.textContent.toLowerCase())}));
 check("G1. offline, a saved story still opens and its words are highlighted",off.title==="Offline Tale"&&off.rows===2&&off.marks.includes("bank")&&off.marks.includes("hedge"),J(off));
 await p.context().setOffline(false);
 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the story-saved test itself crashed",false,String(e&&e.stack||e)); done(); });
