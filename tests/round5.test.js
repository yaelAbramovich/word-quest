const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
// Owner's list, round 5 (2026-12-19), the parts that are not in an older file:
//  2  the story screen has a BACK button in the top LEFT corner (also while waiting and after an error); in a group story (a full-screen sheet) it closes the sheet
//  3  a single story has no `סיפור` label in its header (only the number of words); a series keeps `סיפור 1 מתוך 2`
//  4  no cheer-up sentence when a game ends (cards: tests/cards-end.test.js, crossword-ux E, wordsearch-ux D, hangman-ux D)
//  and: a story that arrives AFTER the person went back (the back button while waiting) is not lost: it waits in the saved list
const SERVER="https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type, authorization","access-control-allow-methods":"POST, OPTIONS"};
const S=Array.from({length:8},(_,i)=>[`Sentence number ${i+1} is here today.`,`זה משפט מספר ${i+1} היום.`]);
const near=(a,b,t)=>Math.abs(a-b)<=t;
const J=JSON.stringify;
(async()=>{
 let calls=0, gate=null, mode="ok";
 const names=["bank","antipathy","earnestly","doze off","ignorant","tumble","hedge","latitude"];
 const app=await openApp({weak:[],script:fake("mom@example.com"),storage:{wqGroup:{name:"קבוצה",words:names}},before:async(pg)=>{
  await pg.route(SERVER,async(route)=>{ const r=route.request(); if(r.method()==="OPTIONS") return route.fulfill({status:204,headers:CORS});
   calls++; if(gate) await gate;
   if(mode==="error") return route.fulfill({status:500,headers:{...CORS,"content-type":"application/json"},body:J({error:{status:"INTERNAL",message:"boom"}})});
   route.fulfill({status:200,headers:{...CORS,"content-type":"application/json"},body:J({result:{source:"ai",story:{title:"Tale #"+calls,sentences:S.map(([en,he])=>({en,he}))},usage:{kind:"stories",used:calls,limit:5}}})}); }); }});
 const p=app.page; p.setDefaultTimeout(6000);
 const stored=()=>p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem("wqStories")||"[]"); }catch(e){ return "bad"; } });
 const clearStories=()=>p.evaluate(()=>localStorage.removeItem("wqStories"));
 const round=async()=>{ await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart"); await p.click("#cdStart");
  for(let i=0;i<60;i++){ if(await p.$(".cdsum")) break; if(!(await p.$("#cdShow"))) break; await p.click("#cdShow"); await p.waitForSelector("#cdAns:not([hidden])"); await p.click(i<4?"#cdNo":"#cdOk"); await p.waitForTimeout(20); }
  await p.waitForSelector("#stBtn"); };
 const head=()=>p.evaluate(()=>{ const q=s=>document.querySelector(s), r=e=>{ const b=e.getBoundingClientRect(); return {l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}; };
  const box=q(".story").getBoundingClientRect(), back=q("#stBackTop"), count=q(".stcount");
  return {chip:q(".qtop .stchip")?q(".qtop .stchip").textContent.trim():null,count:count?count.textContent.trim():null,back:back?r(back):null,label:back?back.getAttribute("aria-label"):null,title:back?back.getAttribute("title"):null,svg:back?!!back.querySelector("svg.ic"):false,text:back?back.textContent.trim():null,
   box:{l:box.left,r:box.right,t:box.top},countBox:count?r(count):null,first:q(".story").firstElementChild.className}; });

 // ---- A. a single story from the cards summary ----
 await round(); await p.click("#stBtn"); await p.waitForSelector(".story .strow");
 let h=await head();
 check("A1. a single story: NO `סיפור` label in the header, only the number of words (round 5)",h.chip===null&&h.count==="4 מילים",J(h));
 check("A2. the back button is in the top LEFT corner: the header is the first thing of the story, the button is flush with the story's left edge (within 4 px) and is the left-most item, left of the word count",h.first.includes("sthead")&&!!h.back&&near(h.back.l,h.box.l,4)&&!!h.countBox&&h.back.r<=h.countBox.l+0.5,J([h.back,h.box,h.countBox,h.first]));
 check("A3. the back button is an icon only (an arrow), 40 x 40, named `חזרה לסיכום` for screen readers",h.svg&&h.text===""&&near(h.back.w,40,0.6)&&near(h.back.h,40,0.6)&&h.label==="חזרה לסיכום"&&h.title==="חזרה לסיכום",J(h));
 await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await p.click("#stBackTop");
 check("A4. pressing it (even after scrolling down) goes back to the summary, like the button at the bottom",!!(await p.$("#stBtn"))&&!(await p.$(".story")),"the story is still there");

 // ---- B. waiting: the back button is there, and a story that arrives late is saved ----
 let release; gate=new Promise(r=>release=r);
 await clearStories();
 await p.click("#stBtn"); await p.waitForSelector(".story .stwait");
 h=await head();
 check("B1. while the story is being written the back button is there (and there is no label)",!!h.back&&h.chip===null&&near(h.back.w,40,0.6),J(h));
 await p.click("#stBackTop"); await p.waitForSelector("#stBtn");
 check("B2. pressing it while waiting goes back to the summary at once",!!(await p.$("#stBtn"))&&!(await p.$(".story")));
 release(); gate=null; await p.waitForFunction(()=>{ try{ return JSON.parse(localStorage.getItem("wqStories")||"[]").length===1; }catch(e){ return false; } },null,{timeout:5000}).catch(()=>{});
 const st=await stored();
 check("B3. the story that arrives after the person left is NOT lost: it is saved (one story with its 8 sentences) and the screen stays on the summary",Array.isArray(st)&&st.length===1&&st[0].story.sentences.length===8&&!!(await p.$("#stBtn"))&&!(await p.$(".story")),J(Array.isArray(st)?st.length:st));
 await p.click("[data-tab=quiz]"); await p.click("[data-tab=cards]"); await p.waitForSelector(".stsaved");
 check("B4. and it is in the list of saved stories on the start screen",(await p.$$(".stsaved .stsv")).length===1);

 // ---- C. an error: the back button is there too ----
 mode="error"; await clearStories(); await round(); await p.click("#stBtn"); await p.waitForSelector(".story .stmsg");
 h=await head();
 check("C1. after an error the back button is there too",!!h.back&&h.chip===null,J(h));
 await p.click("#stBackTop"); await p.waitForSelector("#stBtn"); mode="ok";

 // ---- D. a group story in the full-screen sheet: the back button closes the sheet; a series keeps its number ----
 await p.click("[data-tab=addwords]"); await p.waitForSelector("#grpBox"); await p.evaluate(()=>{ document.getElementById("grpBox").open=true; });
 await p.click("#stGrpBtn"); await p.waitForSelector("#stGo"); await p.click("#stGo"); await p.waitForSelector(".stsheet .strow");
 h=await p.evaluate(()=>{ const q=s=>document.querySelector(s), back=q(".stsheet #stBackTop"), b=back.getBoundingClientRect(), panel=q(".stsheet .bkpanel").getBoundingClientRect(); return {chip:q(".stsheet .stchip")?q(".stsheet .stchip").textContent.trim():null,label:back.getAttribute("aria-label"),left:b.left-panel.left,top:b.top-panel.top,scrollH:q(".stsheet .bkpanel").scrollHeight,clientH:q(".stsheet .bkpanel").clientHeight}; });
 check("D1. the sheet of a group story (two stories): the header keeps `סיפור 1 מתוך 2`, and the back button is named `סגירה` and sits in the top left corner of the sheet",h.chip==="סיפור 1 מתוך 2"&&h.label==="סגירה"&&h.left<=24&&h.top<=80,J(h));
 check("D2. the sheet is long (taller than the screen): the button at the top is reachable without scrolling",h.scrollH>h.clientH,J(h));
 await p.evaluate(()=>{ const pn=document.querySelector(".stsheet .bkpanel"); pn.scrollTop=0; });
 await p.click(".stsheet #stBackTop"); await p.waitForTimeout(250);
 check("D3. pressing it closes the sheet at once and the Words tab is as it was",!(await p.$(".stsheet"))&&!!(await p.$("#grpBox")),"");
 check("Z. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the round-5 test itself crashed",false,String(e&&e.stack||e)); done(); });
