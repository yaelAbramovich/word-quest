"use strict";
// Text pass, part 2 (round 1, item 2): everything that is not a game screen says less.
// The words screen (the statistics lines, adding words, the group builder and box, the removed words, confirms), the Settings sheet
// (voice, backup, reset), the restore question, the story texts (the DAILY LIMIT stays clearly written in all four places), and the
// sign-in / AI messages are short, plain and in the neutral/plural form.
const {openApp,check,done}=require("./helpers");
const {fake}=require("./fake-firebase");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const heWords=t=>String(t).split(/\s+/).filter(x=>/[א-ת]/.test(x)).length;
const norm=s=>String(s==null?"":s).replace(/\s+/g," ").trim();
// feminine/masculine singular forms that talk to ONE person: the app speaks in the plural or in the impersonal form instead
const GENDERED=/בחרי|לחצי|העלי|נסי |בדקי|תקני|הורידי|הקשיבי|כתבי|גלי |קוראת|טוענת|שאת |מכירה טוב|מכירה היטב|שהוספת|שערכת|שמחקת|השתמש |התנתקת|שכחת |ידעת(?!י)|כתבת(?!י)|ששמרת/;

(async()=>{
 // ---- A. the source files: no long explanation is left, and no gendered form in any Hebrew text ----
 const FILES=["addwords.js","backup.js","story.js","fillin.js","account.js"];
 const segs=[], gend=[];
 for(const f of FILES){
  const src=fs.readFileSync(path.join(root,f),"utf8").replace(/(^|\s)\/\/[^\n]*/g,"$1");   // without the comments
  for(const lit of (src.match(/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g)||[])){
   if(GENDERED.test(lit)) gend.push(f+": "+lit.slice(0,70));
   for(const s of lit.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g,"|").replace(/<[^>]*>/g,"|").split("|")) if(/[א-ת]/.test(s)) segs.push({f,n:heWords(s),t:norm(s)});
  }
 }
 const longest=segs.reduce((a,b)=>b.n>a.n?b:a);
 check(`no text segment in ${FILES.join(", ")} is longer than 15 Hebrew words (the longest has ${longest.n})`,longest.n<=15,longest.f+": "+longest.t);
 check("none of those files has a gendered form (בחרי / לחצי / נסי / שהוספת / שאת מכירה ...)",gend.length===0,gend.join(" | "));
 const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
 check("index.html has no gendered form either",!GENDERED.test(index.replace(/<script[\s\S]*?<\/script>/g,"")));

 // ---- B. the words screen ----
 const probe=await openApp(); const names=probe.names; await probe.close();
 const app=await openApp({strong:names.slice(0,3),weak:names.slice(3,10),removed:[]}); const {page}=app; page.setDefaultTimeout(4000);
 await page.click("[data-tab=addwords]");
 const sub=await page.evaluate(()=>{ const h=document.querySelector("#awList > h4"); const out=[]; let e=h&&h.nextElementSibling; while(e&&e.classList.contains("sub")){ out.push(e.textContent.replace(/\s+/g," ").trim()); e=e.nextElementSibling; } return out; });
 check("the statistics explanation is at most 2 short lines (it was one paragraph of 75 words)",sub.length>=1&&sub.length<=2&&sub.every(t=>heWords(t)<=15),JSON.stringify(sub));
 check("... and it still defines the three kinds: חדשה, חלשה, חזקה (with the 80% line)",["חדשה","חלשה","חזקה","80%"].every(x=>sub.join(" ").includes(x))&&!sub.join(" ").includes(" = "),JSON.stringify(sub));
 check("... and it says where the percent comes from (the last attempts in the crossword and the quiz)",sub.join(" ").includes("בתשבץ ובחידון"),JSON.stringify(sub));
 const newLine=await page.evaluate(()=>[...document.querySelectorAll("#awMain .st2.ctr span")].map(s=>s.textContent.trim()).find(t=>t.startsWith("חדשה")));
 check("a new word's line is 'חדשה — עוד לא תורגלה' (no 'in the crossword or the quiz' tail)",newLine==="חדשה — עוד לא תורגלה",String(newLine));
 const adder=await page.evaluate(()=>{ const a=document.querySelector("details.adder"); return {sum:a.querySelector("summary").textContent.trim(),sub:a.querySelector(".sub").textContent.trim()}; });
 check("adding words: one short line (was 42 words) and the title 'הוספת מילים חדשות'",heWords(adder.sub)<=15&&adder.sum==="הוספת מילים חדשות",JSON.stringify(adder));
 check("the empty group box has a short tip (<= 10 words) and the 'בניית קבוצה' button",await page.evaluate(()=>{ const g=document.querySelector(".grp.empty"); return !!g&&g.querySelector("[data-grpnew]").textContent.trim()==="בניית קבוצה"&&g.querySelector(".tip").textContent.trim().split(/\s+/).length<=10; }));
 await page.click("[data-grpnew]");
 const bld=await page.evaluate(()=>({lbls:[...document.querySelectorAll("#grpBox .lbl")].map(l=>l.textContent.trim()),sum:document.getElementById("gbSum").textContent.replace(/\s+/g," ").trim(),quick:[...document.querySelectorAll(".gbquick button")].map(b=>b.textContent.trim())}));
 check("the group builder: every label is 1 to 3 words",bld.lbls.length===3&&bld.lbls.every(t=>heWords(t)>=1&&heWords(t)<=3),JSON.stringify(bld.lbls));
 check("the builder's count line is short and still names the minimum (4)",bld.sum.includes("נבחרו 0")&&bld.sum.includes("מינימום 4")&&heWords(bld.sum)<=6,bld.sum);
 check("the builder's quick buttons are 'הוספת הכל' and 'ניקוי הבחירה'",JSON.stringify(bld.quick)===JSON.stringify(["הוספת הכל","ניקוי הבחירה"]),JSON.stringify(bld.quick));
 await page.click("#gbCancel");
 await page.click("[data-filter=removed]");
 check("the removed-words empty state is one short line",(await page.evaluate(()=>[...document.querySelectorAll("#awList > p.sub")].pop().textContent.trim()))==="אין מילים שהוסרו.");
 await page.click("[data-filter=all]");
 const shared=await page.evaluate(()=>{ const b=document.querySelector(".sharedbox"); return {chk:b.querySelector(".chk").textContent.trim(),tip:b.querySelector(".tip").textContent.trim()}; });
 check("the shared-choice switch is in the neutral form, with a short tip",shared.chk==="בחירה אחת לכל המשחקים"&&heWords(shared.tip)<=8&&!GENDERED.test(shared.chk+shared.tip),JSON.stringify(shared));
 const aria=await page.evaluate(()=>document.querySelector("#awMain [data-hide]").getAttribute("aria-label"));
 check("the 'known' button of a word card has a neutral name",aria==="מכירים טוב",String(aria));
 let msg=""; page.once("dialog",d=>{ msg=d.message(); d.dismiss(); });
 await page.click("#awMain [data-delword]");
 check("deleting a word: a short confirm that names the word, 'לצמיתות' and the progress",msg.includes("לצמיתות")&&msg.includes("ההתקדמות")&&heWords(msg)<=12,msg);
 if(await page.$("[data-removerec]")){
  msg=""; page.once("dialog",d=>{ msg=d.message(); d.dismiss(); });
  await page.click("[data-removerec]");
  check("removing the recommended words: a short confirm in the plural form, and it says they can come back",msg.includes("שמכירים היטב")&&msg.includes("אפשר להחזיר")&&!GENDERED.test(msg),msg);
 }else check("(no recommended words in this seed, the confirm of the removal is not drawn)",true);

 // ---- C. Settings ----
 await page.click("#stgBtn"); await page.waitForSelector(".stgsheet");
 const stg=await page.evaluate(()=>{ const t=s=>{ const e=document.querySelector(".stgsheet "+s); return e?e.textContent.replace(/\s+/g," ").trim():null; }; return {heads:[...document.querySelectorAll(".stgsheet h4")].map(h=>h.textContent.trim()),voice:t(".vbox .tip"),backup:t(".bkbox .tip"),reset:t(".resetbox .tip"),auto:document.querySelector("#vSel option").textContent.trim(),try:t("#vTry")}; });
 check("Settings: the three section titles are as the owner wrote them (קול והגייה / גיבוי והעברה / חזרה לברירת מחדל)",JSON.stringify(stg.heads)===JSON.stringify(["קול והגייה","גיבוי והעברה","חזרה לברירת מחדל"]),JSON.stringify(stg.heads));
 check("the voice tip is at most 15 Hebrew words (was 66) and still names Enhanced / Premium and the path in the iPhone settings",heWords(stg.voice)<=15&&stg.voice.includes("Enhanced")&&stg.voice.includes("Premium")&&stg.voice.includes("הגדרות")&&stg.voice.includes("נגישות"),stg.voice);
 check("the backup description is at most 15 words (was 51)",heWords(stg.backup)<=15,stg.backup);
 check("the reset description is at most 15 words (was 31) and says it cannot be undone",heWords(stg.reset)<=15&&stg.reset.includes("אי אפשר לבטל")&&stg.reset.includes("מוחק הכול"),stg.reset);
 check("the voice choices and button are short and neutral ('אוטומטי (הקול הטוב ביותר)', 'בדיקת הקול')",stg.auto==="אוטומטי (הקול הטוב ביותר)"&&stg.try==="בדיקת הקול",JSON.stringify([stg.auto,stg.try]));
 msg=""; page.once("dialog",d=>{ msg=d.message(); d.dismiss(); });
 await page.click("#awDefault");
 check("the reset confirm is short (<= 20 words), says it erases everything and cannot be undone",heWords(msg)<=20&&msg.includes("מוחק הכול")&&msg.includes("אי אפשר לבטל")&&!GENDERED.test(msg),msg);

 // ---- D. the restore question (the group, a word that is new here, a word that is already here) ----
 const text=JSON.stringify({app:"word-quest",version:1,data:{wqPack:"legacy",wqCustom:JSON.stringify([{w:"zzcustom",he:"בדיקה",m:"",ex:"A zzcustom test.",exs:["A zzcustom test."],custom:1}]),wqGroup:JSON.stringify({name:"מילים של השבוע",words:["zzcustom"]}),wqStats:JSON.stringify({zzcustom:[[1,"2026-11-01"]]})}});
 await page.evaluate(t=>askRestore(t),text); await page.waitForSelector(".bksheet:not(.stgsheet)");
 const ask=await page.evaluate(()=>{ const s=document.querySelector(".bksheet:not(.stgsheet)"); const opts=[...s.querySelectorAll(".bkopt")]; return {all:s.textContent.replace(/\s+/g," ").trim(),rep:opts[1].querySelector("p").textContent.trim(),lis:opts[0].querySelectorAll("li").length,head:s.querySelector("h3").textContent.trim()}; });
 check("the restore question: the whole window is at most 75 Hebrew words (it was about 150)",heWords(ask.all)<=75,heWords(ask.all)+" words: "+ask.all);
 check("'החלפת הכול' says in one short line that everything here is replaced and cannot be undone",heWords(ask.rep)<=15&&ask.rep.includes("יימחק")&&ask.rep.includes("יוחלף")&&ask.rep.includes("אי אפשר לבטל"),ask.rep);
 check("'הוספה למילים הקיימות' lists at most 3 short points",ask.lis>=1&&ask.lis<=3,String(ask.lis));
 check("the restore question is in the neutral form (שנוספה / שנערכה, not שהוספת / שערכת)",!GENDERED.test(ask.all)&&ask.all.includes("שנוספה")&&ask.head==="לשחזר את הגיבוי?",ask.all);
 await page.click("#bkNo");
 check("no page errors (words screen, settings)",app.errors.length===0,app.errors.join("|"));
 await app.close();

 // ---- E. stories: the DAILY LIMIT is written in the summary, the group form, the story screen and the limit-reached message ----
 const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
 const W=[["anchor","עוגן"],["button","כפתור"],["candle","נר"],["feather","נוצה"],["lantern","פנס"],["pebble","חלוק נחל"],["pillow","כרית"]];
 const lim=t=>/5/.test(t)&&t.includes("מגבלה")&&t.includes("ביום");
 const st=await openApp({script:fake("mom@example.com"),storage:{wqCustom:W.map(([w,he])=>mk(w,he)),wqGroup:{name:"מילים של השבוע",words:W.map(x=>x[0]).slice(0,5)}}}); const sp=st.page; sp.setDefaultTimeout(4000);
 await sp.click("[data-tab=cards]");
 const summary=async n=>sp.evaluate(([n,list])=>{ const old=document.getElementById("cdBody"), fresh=old.cloneNode(false); old.replaceWith(fresh); fresh.innerHTML=wqStory.summaryHtml(list.slice(0,n)); const b=fresh.querySelector(".stbox"); const t=s=>{ const e=b.querySelector(s); return e?e.textContent.replace(/\s+/g," ").trim():""; }; return {tip:t(".sttip"),note:t(".stnote"),all:t(".stnote")+t(".sttip")}; },[n,W.map(x=>x[0])]);
 const one=await summary(5), many=await summary(7);
 check("1. the summary button area (1 story): 'עד 6 מילים בסיפור. מגבלה יומית: 5 סיפורים ביום.'",one.tip==="עד 6 מילים בסיפור. מגבלה יומית: 5 סיפורים ביום."&&lim(one.tip)&&heWords(one.tip)<=10,one.tip);
 check("1. ... (2 or more stories): the note keeps the 6-word rule and the limit line 'מגבלה יומית: 5 סיפורים ביום.'",lim(many.note)&&many.note.includes("עד 6")&&many.note.includes("7 מילים = 2 סיפורים")&&many.note.includes("מגבלה יומית: 5 סיפורים ביום."),many.note);
 await sp.click("[data-tab=addwords]"); await sp.click("#grpBox > summary"); await sp.click("#stGrpBtn"); await sp.waitForSelector("#stForm");
 const form=await sp.evaluate(()=>{ const F=document.getElementById("stForm"), t=s=>{ const e=F.querySelector(s); return e?e.textContent.replace(/\s+/g," ").trim():""; }; return {tip:t(".sttip"),note:t(".stnote")}; });
 check("2. the group form: the tip has the 6-word rule (<= 10 words) and the note names the daily limit with the number",form.tip.includes("עד 6 מילים")&&heWords(form.tip)<=10&&lim(form.note)&&form.note==="5 מילים = סיפור אחד. מגבלה יומית: 5 סיפורים ביום.",JSON.stringify(form));
 const screen=await sp.evaluate(()=>{
  const out={}, mount=(run)=>{ const d=document.createElement("div"); document.body.appendChild(d); wqStory.show(d,run); const t=s=>{ const e=d.querySelector(s); return e?e.textContent.replace(/\s+/g," ").trim():null; }; const r={lim:t(".stlim-t"),dots:d.querySelectorAll(".stdot").length,used:d.querySelectorAll(".stdot.used").length,tip2:t(".sttip2"),hint:t(".sthint"),last:t(".stlast"),msg:t(".stmsg"),limtip:t(".stlimtip"),all:t(".story")}; d.remove(); return r; };
  const story={title:"A day",sentences:[{en:"The anchor was heavy.",he:"העוגן היה כבד."},{en:"The button was small.",he:"הכפתור היה קטן."}]};
  out.story=mount({batches:[["anchor","button"]],i:0,state:"story",story,used:2,limit:5,mode:"card"});
  out.lastOne=mount({batches:[["anchor","button"]],i:0,state:"story",story,used:5,limit:5,mode:"card"});
  out.limit=mount({batches:[["anchor","button"]],i:0,state:"error",err:{userMessage:"הגענו למגבלה היומית. אפשר שוב מחר.",kind:"err",limit:true,why:"user"},used:5,limit:5,mode:"card"});
  return out;
 });
 const s1=screen.story;
 check("3. the story screen: 'סיפורים להיום: 2 מתוך 5' with 5 dots (2 filled)",s1.lim==="סיפורים להיום: 2 מתוך 5"&&s1.dots===5&&s1.used===2,JSON.stringify(s1));
 check("3. ... a short tip says it is a daily limit with the number: 'מגבלה יומית: 5 סיפורים ביום.'",lim(s1.tip2)&&s1.tip2.startsWith("מגבלה יומית: 5 סיפורים ביום."),s1.tip2);
 check("3. ... the AI disclaimer 'נכתב על ידי AI' is there exactly once on the story screen",(s1.all.match(/נכתב על ידי AI/g)||[]).length===1&&s1.tip2.includes("טעויות"),s1.all);
 check("3. ... the tap hint is short ('לוחצים על משפט לתרגום.')",s1.hint==="לוחצים על משפט לתרגום.",String(s1.hint));
 check("3. ... the last story with the limit used up says 'הגענו למגבלה של היום.' (and the tip still has the number)",screen.lastOne.last==="זה הסיפור האחרון. הגענו למגבלה של היום."&&lim(screen.lastOne.tip2),screen.lastOne.last);
 const s3=screen.limit;
 check("4. the limit-reached message: the line, the full dots, and the tip with 'מגבלה', 'ביום' and the number",s3.msg==="הגענו למגבלה היומית. אפשר שוב מחר."&&s3.lim==="סיפורים להיום: 5 מתוך 5"&&s3.used===5&&lim(s3.limtip)&&s3.limtip==="מגבלה יומית: 5 סיפורים ביום לכל אחד. מחר מתחילים מחדש.",JSON.stringify(s3));
 check("no page errors (stories)",st.errors.length===0,st.errors.join("|"));
 await st.close();
 done();
})();
