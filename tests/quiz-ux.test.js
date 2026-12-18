const {openApp,check,done}=require("./helpers");
// Quiz (חידון), round 1 (owner's list, item 5):
//  (a) ABOVE the question card, in this order: the next button #next (full width, 44 px, disabled until an answer), the top bar (list + "?"), the four game buttons .mode in ONE row (40 px); nothing below the card
//  (b) no chip label (חידון · ...); the progress bar stays, the counter is "x/y" right under it
//  (c) no explanation / instruction sentence in any game: the question itself stays (meaning: the English word, context: the sentence with the blank, reverse: the Hebrew meaning, listen: only the sound button)
//  (d) context: no pencil and no voice button (question AND feedback); meaning: the voice button is next to the English word (same line, on its left);
//      reverse: no voice button anywhere; listen: the voice button is there (the game's main control, centered)
const mk=(w,he,m)=>({w,he,m,ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const near=(a,b,t)=>Math.abs(a-b)<=t;
const MODES=[["meaning","משמעות"],["context","הקשר"],["reverse","שליפה"],["listen","האזנה"]];
// the instruction sentences of the old quiz (quiz.js before this round): none of them may be on the page any more
const OLD=["מה פירוש המילה","איזו מילה משלימה בצורה הטובה ביותר את המשפט","איזו מילה באנגלית מתאימה להסבר הבא","הקשיבי למילה ואז בחרי את המשמעות שלה","אפשר לשמוע שוב כמה פעמים שתרצי"];
// everything the checks need to know about the screen, read in the page
const snap=p=>p.evaluate(()=>{
 const R=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; };
 const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)], view=q("#view"), qg=q("#qgame");
 const textOf=(root,drop)=>{ const c=root.cloneNode(true); c.querySelectorAll(drop).forEach(e=>e.remove()); return c.textContent.replace(/\s+/g," ").trim(); };
 const soundSel=".sound,[data-say],[data-sw],.exsay,[aria-label*='השמעה']", editSel=".exedit,[data-exedit],[aria-label*='עריכת']";
 const modes=qa(".mode"), cnt=q(".qcount"), bar=q(".qprogress"), fill=bar&&bar.firstElementChild, fb=q("#feedback");
 const word=q("#qgame .word"), snd=q("#qgame .sound");
 return {
  next:R(q("#next")),nextText:q("#next")?q("#next").textContent.trim():null,nextDisabled:q("#next")?q("#next").disabled:null,nextParentW:q("#next")?(()=>{ const p=q("#next").parentElement, cs=getComputedStyle(p), r=p.getBoundingClientRect(); return r.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-parseFloat(cs.borderLeftWidth)-parseFloat(cs.borderRightWidth); })():null,
  gbar:R(q("#view .gbar")),sel:R(q("#scopeSel")),help:R(q(".helpbtn")),barKids:q("#view .gbar")?[...q("#view .gbar").children].map(c=>c.id||c.className):null,
  modesBox:R(q(".modes")),modes:modes.map(m=>({mode:m.dataset.mode,text:m.textContent.trim(),svg:!!m.querySelector("svg.ic"),active:m.classList.contains("active"),r:R(m),clip:m.scrollWidth>m.clientWidth+1||[...m.querySelectorAll("span")].some(s=>s.scrollWidth>s.clientWidth+1)})),
  qgame:R(qg),view:R(view),viewText:view.textContent.replace(/\s+/g," "),
  below:{kids:q("#belowCard").childElementCount,text:q("#belowCard").textContent.trim(),h:R(q("#belowCard")).h},
  chips:qa("#view .qchip,#view .chip,#view .tag,#view .qtop").length,
  cnt:cnt?cnt.textContent.trim():null,cntR:R(cnt),barR:R(bar),barH:bar?bar.getBoundingClientRect().height:null,fillW:fill?fill.getBoundingClientRect().width:null,
  qtext:textOf(qg,".answers,#feedback,.cdprog"),
  promptText:q("#qgame .prompt")?q("#qgame .prompt").textContent.replace(/\s+/g," ").trim():null,
  answers:qa("#qgame .answer").map(b=>b.textContent.replace(/[✓✕]/g,"").trim()),
  qgSounds:qa("#qgame .sound").length,qgSoundAny:qa("#qgame "+soundSel.split(",").join(",#qgame ")).length,qgEdit:qa("#qgame "+editSel.split(",").join(",#qgame ")).length,
  fbShown:!!fb&&fb.classList.contains("show"),fbSounds:fb?fb.querySelectorAll(soundSel).length:0,fbEdit:fb?fb.querySelectorAll(editSel).length:0,fbExample:fb?fb.querySelectorAll(".example").length:0,
  otherButtons:qa("#qgame button").filter(b=>!b.classList.contains("answer")&&!b.closest("#feedback")).map(b=>b.className+"|"+(b.getAttribute("aria-label")||b.textContent.trim())),   // the buttons of the card itself (the feedback is checked on its own)
  word:R(word),wordText:word?word.textContent.trim():null,wordSay:word?word.dataset.say:null,sound:R(snd),soundLabel:snd?snd.getAttribute("aria-label"):null,soundSvg:snd?!!snd.querySelector("svg.ic"):false,
  belowQgame:qa("#view button,#view select,#view nav").filter(e=>!qg.contains(e)&&e.getBoundingClientRect().top>=qg.getBoundingClientRect().top-0.5).map(e=>e.id||e.className),
  outside:qa("#next,.mode,#scopeSel,.helpbtn").filter(e=>!view.contains(e)).map(e=>e.id||e.className)
 };
});
(async()=>{
 const names=["zza","zzb","zzc","zzd","zze"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i,"הסבר"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_quiz:"group"}}); const p=app.page; p.setDefaultTimeout(4000);
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });
 await p.click("[data-tab=quiz]");

 for(const [mode,label] of MODES){
  const P=mode+": ";
  await p.click(`.mode[data-mode=${mode}]`);
  const bad={order:[],below:[],chip:[],counter:[],fill:[],old:[],qtext:[],nextBtn:[],modes:[],cycle:[],ctx:[],mean:[],rev:[],lis:[],after:[]};
  const seen=[];
  let prevN=null;
  for(let i=0;i<3;i++){
   const a=await snap(p); seen.push(a);
   const tag=`q${i+1}`;
   // ---- (a) the order and the places ----
   const ok=a.next&&a.gbar&&a.sel&&a.help&&a.modesBox&&a.qgame;
   if(!ok){ bad.order.push(`${tag}: a part is missing ${JSON.stringify({next:!!a.next,gbar:!!a.gbar,sel:!!a.sel,help:!!a.help,modes:!!a.modesBox,qgame:!!a.qgame})}`); }
   else{
    if(!(a.next.b<=a.gbar.t+0.5&&a.gbar.b<=a.modesBox.t+0.5&&a.modesBox.b<=a.qgame.t+0.5)) bad.order.push(`${tag}: next ${a.next.t}-${a.next.b}, bar ${a.gbar.t}-${a.gbar.b}, modes ${a.modesBox.t}-${a.modesBox.b}, card ${a.qgame.t}`);
    if(!(a.sel.cy<a.modesBox.t&&a.help.cy<a.modesBox.t&&a.sel.cy>a.next.b&&a.help.cy>a.next.b)) bad.order.push(`${tag}: the list / ? are not between the next button and the game buttons`);
    if(a.barKids.join()!=="scopeSel,helpbtn") bad.order.push(`${tag}: the bar holds ${a.barKids.join()}`);
    if(a.belowQgame.length) bad.below.push(`${tag}: controls at or below the card: ${a.belowQgame.join(" ; ")}`);
   }
   if(a.below.kids||a.below.text||a.below.h>0.5) bad.below.push(`${tag}: #belowCard is used (${a.below.kids} children, height ${a.below.h})`);
   if(a.outside.length) bad.below.push(`${tag}: quiz controls outside the card: ${a.outside.join(" ; ")}`);
   // ---- (b) no chip, counter x/y under the bar ----
   if(a.chips) bad.chip.push(`${tag}: ${a.chips} chip element(s) in #view`);
   if(/חידון\s*[·•]/.test(a.viewText)||/שאלה\s+\d+\s+מתוך/.test(a.viewText)) bad.chip.push(`${tag}: chip / old counter text on the page`);
   if(!/^\d+\/10$/.test(a.cnt||"")) bad.counter.push(`${tag}: the counter says ${JSON.stringify(a.cnt)}`);
   else{
    const n=+a.cnt.split("/")[0];
    if(prevN!==null&&n!==prevN%10+1) bad.counter.push(`${tag}: after ${prevN} the counter says ${n}`);
    prevN=n;
    if(a.barR&&a.fillW!==null&&!near(a.fillW/a.barR.w,n/10,0.02)) bad.fill.push(`${tag}: the fill is ${Math.round(a.fillW/a.barR.w*100)}% for ${a.cnt}`);
   }
   if(!a.barR||!a.cntR) bad.counter.push(`${tag}: no progress bar or no counter`);
   else{
    if(!(a.cntR.t>=a.barR.b-0.5&&a.cntR.t-a.barR.b<=16)) bad.counter.push(`${tag}: the counter is not right under the bar (bar bottom ${a.barR.b}, counter top ${a.cntR.t})`);
    if(!near(a.cntR.cx,a.barR.cx,2)) bad.counter.push(`${tag}: the counter is not centered under the bar (${a.cntR.cx} vs ${a.barR.cx})`);
    if(!near(a.barH,6,0.5)) bad.fill.push(`${tag}: the bar is ${a.barH}px high`);
   }
   // ---- (c) no instruction sentences, only the question ----
   const hit=OLD.filter(s=>a.viewText.includes(s)); if(hit.length) bad.old.push(`${tag}: ${hit.join(" | ")}`);
   if(mode==="meaning"&&!(a.wordText&&a.qtext===a.wordText)) bad.qtext.push(`${tag}: the question is ${JSON.stringify(a.qtext)} (want only the English word ${JSON.stringify(a.wordText)})`);
   if(mode==="context"&&!(a.qtext.includes("_____")&&!/[֐-׿]/.test(a.qtext)&&/is here today/.test(a.qtext))) bad.qtext.push(`${tag}: the question is ${JSON.stringify(a.qtext)} (want only the sentence with the blank)`);
   if(mode==="reverse"&&!/^הסבר\d$/.test(a.qtext)) bad.qtext.push(`${tag}: the question is ${JSON.stringify(a.qtext)} (want only the Hebrew meaning)`);
   if(mode==="listen"&&a.qtext!=="") bad.qtext.push(`${tag}: the question text is ${JSON.stringify(a.qtext)} (want no text, only the sound button)`);
   // ---- the next button and the mode row ----
   if(a.next){
    if(!a.nextDisabled) bad.nextBtn.push(`${tag}: #next is enabled before an answer`);
    if(!near(a.next.h,44,0.5)) bad.nextBtn.push(`${tag}: #next is ${a.next.h}px high (want 44)`);
    if(!near(a.next.w,a.nextParentW,1)) bad.nextBtn.push(`${tag}: #next is ${a.next.w}px wide, its container ${a.nextParentW}`);
    if(!a.nextText.includes("לאתגר הבא")) bad.nextBtn.push(`${tag}: #next says ${JSON.stringify(a.nextText)}`);
   }
   if(a.modes.length!==4||a.modes.map(m=>m.mode).join()!=="meaning,context,reverse,listen"||a.modes.map(m=>m.text).join()!==MODES.map(m=>m[1]).join()) bad.modes.push(`${tag}: the buttons are ${a.modes.map(m=>m.mode+":"+m.text).join()}`);
   else{
    if(!a.modes.every(m=>near(m.r.t,a.modes[0].r.t,1))) bad.modes.push(`${tag}: not on one line ${a.modes.map(m=>Math.round(m.r.t)).join()}`);
    if(!a.modes.every(m=>near(m.r.h,40,0.5))) bad.modes.push(`${tag}: heights ${a.modes.map(m=>m.r.h).join()} (want 40)`);
    if(!a.modes.every(m=>m.svg)) bad.modes.push(`${tag}: a game button has no icon`);
    if(a.modes.some(m=>m.clip)) bad.modes.push(`${tag}: a game button text does not fit ${a.modes.filter(m=>m.clip).map(m=>m.text).join()}`);
    if(a.modes.filter(m=>m.active).map(m=>m.mode).join()!==mode) bad.modes.push(`${tag}: active is ${a.modes.filter(m=>m.active).map(m=>m.mode).join()}`);
    if(a.modes.some(m=>m.r.l<a.view.l||m.r.r>a.view.r)) bad.modes.push(`${tag}: a game button sticks out of the card`);
   }
   // ---- (d) the buttons of each game, before the answer ----
   if(mode==="context"){
    if(a.qgSoundAny||a.qgEdit||a.otherButtons.length) bad.ctx.push(`${tag} question: voice / edit / other buttons ${a.qgSoundAny}/${a.qgEdit}/${a.otherButtons.join(" ; ")}`);
   }
   if(mode==="reverse"){
    if(a.qgSoundAny||a.otherButtons.length) bad.rev.push(`${tag} question: voice / other buttons ${a.qgSoundAny} ${a.otherButtons.join(" ; ")}`);
   }
   if(mode==="meaning"){
    if(a.qgSounds!==1||!a.word||!a.sound) bad.mean.push(`${tag}: ${a.qgSounds} voice button(s), word ${!!a.word}`);
    else{
     if(!near(a.sound.cy,a.word.cy,4)) bad.mean.push(`${tag}: the voice button is not on the word's line (centers ${a.sound.cy} / ${a.word.cy})`);
     if(!(a.sound.r<=a.word.l+2&&a.word.l-a.sound.r<=24)) bad.mean.push(`${tag}: the voice button is not right next to the word, on its left (button ${a.sound.l}-${a.sound.r}, word ${a.word.l}-${a.word.r})`);
     const cx=(Math.min(a.sound.l,a.word.l)+Math.max(a.sound.r,a.word.r))/2; if(!near(cx,a.qgame.cx,3)) bad.mean.push(`${tag}: the word and its button are not centered together (${cx} vs ${a.qgame.cx})`);
     if(!near(a.sound.w,44,0.5)||!near(a.sound.h,44,0.5)||!a.soundLabel||!a.soundSvg) bad.mean.push(`${tag}: the voice button is ${a.sound.w}x${a.sound.h}, label ${a.soundLabel}, svg ${a.soundSvg}`);
     if(a.wordSay!==a.wordText) bad.mean.push(`${tag}: the word lost its data-say`);
    }
   }
   if(mode==="listen"){
    if(a.qgSounds!==1||!a.sound||a.word) bad.lis.push(`${tag}: ${a.qgSounds} voice button(s), word shown ${!!a.word}`);
    else{
     if(!near(a.sound.cx,a.qgame.cx,2)) bad.lis.push(`${tag}: the voice button is not centered (${a.sound.cx} vs ${a.qgame.cx})`);
     if(!near(a.sound.w,44,0.5)||!near(a.sound.h,44,0.5)||!a.soundLabel) bad.lis.push(`${tag}: ${a.sound.w}x${a.sound.h} label ${a.soundLabel}`);
    }
   }
   // ---- answer (the first button), then the state after it ----
   await p.click("#qgame .answer");
   const b=await snap(p);
   if(b.nextDisabled) bad.cycle.push(`${tag}: #next is still disabled after an answer`);
   if(!b.fbShown) bad.cycle.push(`${tag}: no feedback after an answer`);
   if(mode==="context"){
    if(b.fbSounds||b.fbEdit||b.qgSoundAny||b.qgEdit||b.otherButtons.length) bad.ctx.push(`${tag} after the answer: voice / edit in the feedback ${b.fbSounds}/${b.fbEdit}, in the card ${b.qgSoundAny}/${b.qgEdit}, other buttons ${b.otherButtons.join(" ; ")}`);
    if(!b.fbExample) bad.ctx.push(`${tag}: the feedback lost the sentence`);
   }
   if(mode==="reverse"){
    if(b.qgSoundAny||b.fbSounds||b.otherButtons.length) bad.rev.push(`${tag} after the answer: voice buttons ${b.qgSoundAny}/${b.fbSounds}, other buttons ${b.otherButtons.join(" ; ")}`);
   }
   if(mode==="meaning"){
    if(b.qgSounds!==1) bad.mean.push(`${tag}: after the answer ${b.qgSounds} voice buttons`);
    if(!b.fbEdit||!b.fbExample) bad.mean.push(`${tag}: the meaning feedback should keep its sentence and its edit button (${b.fbExample}/${b.fbEdit})`);
   }
   if(mode==="listen"){ if(b.qgSounds!==1) bad.lis.push(`${tag}: after the answer ${b.qgSounds} voice buttons`); }
   if(a.next&&b.next&&!near(a.next.t,b.next.t,0.5)) bad.cycle.push(`${tag}: #next moved after the answer (${a.next.t} -> ${b.next.t})`);
   if(a.qgame&&b.qgame&&!near(a.qgame.t,b.qgame.t,0.5)) bad.cycle.push(`${tag}: the card moved after the answer (${a.qgame.t} -> ${b.qgame.t})`);
   await p.click("#next");   // the next question (a full cycle)
  }
  const nx=await snap(p);
  if(!nx.nextDisabled) bad.cycle.push("after #next the new question has #next enabled");
  if(nx.fbShown) bad.cycle.push("after #next the old feedback is still shown");
  const listen=mode==="listen";
  check(P+"A. the order from the top is: #next, the bar (list select + ? button), the four game buttons, then the question card",bad.order.length===0,bad.order.join("\n   "));
  check(P+"B. nothing of the quiz is below or outside the card (no control at or under the card; #belowCard is empty and takes no room)",bad.below.length===0,bad.below.join("\n   "));
  check(P+"C. no chip label at all (no .qchip, no 'חידון · ...', no 'שאלה x מתוך 10')",bad.chip.length===0,bad.chip.join("\n   "));
  check(P+"D. the counter is 'x/y' (like 4/10), right under the progress bar and centered, and it counts up by one per question",bad.counter.length===0,bad.counter.join("\n   "));
  check(P+"E. the progress bar is kept (6 px high) and its fill matches the counter",bad.fill.length===0,bad.fill.join("\n   "));
  check(P+"F. none of the old instruction sentences is on the page",bad.old.length===0,bad.old.join("\n   "));
  check(P+"G. the question is only "+({meaning:"the English word",context:"the sentence with the blank",reverse:"the Hebrew meaning",listen:"the sound button (no text)"})[mode],bad.qtext.length===0,bad.qtext.join("\n   "));
  check(P+"H. #next: disabled before an answer, 44 px high, full width, the same text",bad.nextBtn.length===0,bad.nextBtn.join("\n   "));
  check(P+"I. the four game buttons are ONE row, 40 px high, each with an icon and its text (in full), the current one is active",bad.modes.length===0,bad.modes.join("\n   "));
  check(P+"J. after an answer #next is enabled and works (3 full questions in a row: answer, feedback, next, new question)",bad.cycle.length===0,bad.cycle.join("\n   "));
  if(mode==="context") check(P+"K. no edit (pencil) button and no voice button in the question and none in the feedback after the answer; the sentence is still shown",bad.ctx.length===0,bad.ctx.join("\n   "));
  if(mode==="meaning") check(P+"K. the voice button is NEXT TO the English word: same line, on its left, 44 x 44, the pair centered; the feedback keeps its sentence and pencil",bad.mean.length===0,bad.mean.join("\n   "));
  if(mode==="reverse") check(P+"K. no voice button anywhere (question and feedback)",bad.rev.length===0,bad.rev.join("\n   "));
  if(listen) check(P+"K. the voice button is the game's main control: one button, centered, 44 x 44, with a label, before and after the answer",bad.lis.length===0,bad.lis.join("\n   "));
 }

 // the voice buttons still speak (meaning: next to the word, listen: the control of the game)
 for(const mode of ["meaning","listen"]){
  await p.click(`.mode[data-mode=${mode}]`);
  await p.evaluate(()=>{ window.__said=[]; });
  const w=await p.evaluate(()=>document.querySelector("#qgame .sound").dataset.say);
  await p.click("#qgame .sound");
  const said=await p.evaluate(()=>window.__said.flat().filter(Boolean));
  check(`${mode}: pressing the voice button says the word`,/^zz/.test(w)&&said.includes(w),JSON.stringify({w,said}));
 }
 // the mode choice is still saved
 await p.click(".mode[data-mode=reverse]");
 check("a game button still saves the choice (wqQuizMode) and marks itself active",await p.evaluate(()=>localStorage.getItem("wqQuizMode")==="reverse"&&document.querySelector(".mode.active").dataset.mode==="reverse"&&document.querySelectorAll(".mode.active").length===1));
 // the "?" help of the quiz no longer talks about "under the card"
 await p.click(".helpbtn");
 const help=await p.evaluate(()=>(document.querySelector(".helpsheet")||{textContent:""}).textContent);
 check("the help of the quiz does not say the choice of words is under the card any more",help.length>20&&!help.includes("מתחת לכרטיס"),help.slice(0,300));
 await p.click(".helpclose");
 // leaving the quiz leaves nothing in the slot under the card, and coming back draws it again in the same order
 await p.click("[data-tab=cards]");
 check("on another tab the quiz controls are gone (#next, .mode) and #belowCard is empty",await p.evaluate(()=>!document.getElementById("next")&&!document.querySelector(".mode")&&document.getElementById("belowCard").childElementCount===0));
 await p.click("[data-tab=quiz]");
 const back=await snap(p);
 check("coming back to the quiz: the order is the same and the saved game button is active",!!back.next&&!!back.gbar&&back.next.b<=back.gbar.t+0.5&&back.gbar.b<=back.modesBox.t+0.5&&back.modesBox.b<=back.qgame.t+0.5&&back.modes.filter(m=>m.active).map(m=>m.mode).join()==="reverse",JSON.stringify(back.modes.map(m=>[m.mode,m.active])));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close();

 // the shared choice box (one choice for all games) takes the place of the list in the same row
 const sh=await openApp({storage:{wqScopeShared:"1",wqScopeSharedValue:"all"}}); const q=sh.page; q.setDefaultTimeout(4000);
 await q.click("[data-tab=quiz]");
 const s2=await q.evaluate(()=>{ const R=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {t:r.top,b:r.bottom,h:r.height}; }; return {next:R(document.getElementById("next")),lock:R(document.querySelector(".gbar .scopelock")),help:R(document.querySelector(".gbar .helpbtn")),modes:R(document.querySelector(".modes")),card:R(document.getElementById("qgame")),belowKids:document.getElementById("belowCard").childElementCount}; });
 check("shared choice: #next, then the lock box + ? in one row, then the game buttons, then the card; nothing under the card",!!s2.next&&!!s2.lock&&!!s2.help&&s2.next.b<=s2.lock.t+0.5&&near(s2.lock.t,s2.help.t,0.5)&&s2.lock.b<=s2.modes.t+0.5&&s2.help.b<=s2.modes.t+0.5&&s2.modes.b<=s2.card.t+0.5&&s2.belowKids===0,JSON.stringify(s2));
 check("no page errors (shared choice)",sh.errors.length===0,sh.errors.join("|"));
 await sh.close();
 done();
})();
