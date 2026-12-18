(function(){
let mode=store.get("wqQuizMode","meaning"), current, round=0;   // round: how many questions in this visit to the tab (the counter shows it modulo 10)
const recent=recentWords(3);
const recentOpts=[];   // wrong options of the last rounds: they are not used again right away   // the same word never comes back within the next 3 questions

const STEMS={strike:"struck",tumble:"tumbled","doze off":"dozed off"};
const blankRe=w=>{ const x=(STEMS[w.w]||w.w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); return new RegExp(w.custom?"\\b\\w*"+x+"\\w*":x,'i'); };
function options(prop){
 const all=words.filter(x=>x!==current), apart=all.filter(x=>!sameMeaning(current,x));
 const others=apart.length>=3?apart:all;   // a word with the same meaning is never a wrong option (unless there are too few other words)
 const used=new Set(recentOpts.flat());
 // wrong options come from words that were not options in the last 3 rounds (if there are not enough, the rest fill in)
 const fresh=shuffle(others.filter(x=>!used.has(x.w))), old=shuffle(others.filter(x=>used.has(x.w)));
 const wrong=[...fresh,...old].slice(0,3);
 recentOpts.push(wrong.map(x=>x.w)); if(recentOpts.length>3) recentOpts.shift();
 return shuffle([current,...wrong]).map(x=>x[prop]);
}
function newRound(){
 const ctx=mode==="context", fits=w=>w.exs.some(x=>blankRe(w).test(x));
 const pool=poolFor("quiz").filter(w=>!ctx||fits(w));
 $("next").disabled=true;   // the main button sits above the card and stays; it waits for an answer
 if(!gateGame(pool.length?"":ctx?"אין בבחירה הזו מילים עם משפט שמתאים לחידון הקשר":"אין מילים בבחירה הזו")) return;
 current=pickSet("quiz",1,ctx?fits:null,recent.list)[0];
 recent.add(current);
 rotateSentence(current,ctx?(x=>blankRe(current).test(x)):null);
 round++; const n=(round-1)%10+1;
 // the game has no instruction sentences: only the question itself (and the voice button where the game has one)
 let top,answers,correct,audioFirst=false;
 const sound=`<button class="sound" data-say="${current.w}" aria-label="השמעת מילה">${wqIcon("sound",22)}</button>`;
 if(mode==="meaning"){   // the English word, its voice button NEXT TO it (the button comes second in the markup: on its left in the right-to-left page)
  top=`<div class="qwordrow"><div class="word" id="wordBtn" data-say="${current.w}">${current.w}</div>${sound}</div>`;
  correct=current.he; answers=options("he");
 } else if(mode==="context"){   // the sentence with the blank: no edit button, no voice button
  const blank=current.ex.replace(blankRe(current),"_____");
  top=`<div class="prompt multi">${exBlock(current,{text:`"${blank}"`,blank:true,noEdit:true})}</div>`;
  correct=current.w; answers=options("w");
 } else if(mode==="reverse"){   // the Hebrew meaning: no voice button
  top=`<div class="prompt multi"><b>${current.m||current.he}</b></div>`;
  correct=current.w; answers=options("w");
 } else {   // listen: the voice button is the game
  top=sound;
  correct=current.he; answers=options("he"); audioFirst=true;
 }
 // card: the progress bar with the counter x/y right under it (the same pieces as the flashcards), the question, answers (the mark is filled in after an answer), feedback
 $("qgame").innerHTML=`
 <div class="cdprog"><div class="qprogress"><div style="width:${n*10}%"></div></div><div class="qcount cdleft" dir="ltr">${n}/10</div></div>
 ${top}
 <div class="answers">${answers.map(a=>`<button class="answer"><span class="at">${a}</span><span class="mk" aria-hidden="true"></span></button>`).join("")}</div>
 <div class="feedback" id="feedback"></div>
`;
 document.querySelectorAll(".answer").forEach(b=>b.onclick=()=>answer(b,correct));
 if(audioFirst) setTimeout(()=>speak(current.w),300);
}
const answerText=b=>b.querySelector(".at").textContent.trim();   // the words of an answer (without the ✕ / ✓ mark)
function setMark(b,cls,glyph){ b.classList.add(cls); b.querySelector(".mk").textContent=glyph; }
function answer(button,correct){
 document.querySelectorAll(".answer").forEach(b=>b.disabled=true);
 const ok=answerText(button)===correct;
 if(ok) setMark(button,"correct","✓");
 else{
  setMark(button,"wrong","✕");
  const right=[...document.querySelectorAll(".answer")].find(b=>answerText(b)===correct); if(right) setMark(right,"correct","✓");
 }
 const fb=$("feedback"); fb.className="feedback show "+(ok?"good":"bad");
 record(current,ok?"ok":"miss");
 const details=`<div class="fbl"><b dir="ltr">${current.w}</b> = ${current.he}</div>${current.m?`<div class="fbm">${current.m}</div>`:""}${current.ex?exBlock(current,{noEdit:mode==="context"}):""}`;   // context game: the sentence without its pencil
 if(ok){
  good(current);
  fb.innerHTML=`<div class="fbt">✓ יפה!</div>${details}`;
 } else {
  bad(current);
  fb.innerHTML=`<div class="fbt">לא נורא — זו בדיוק הסיבה שאנחנו מתרגלים.</div>${details}`;
 }
 say([current.w,current.ex]);
 $("next").disabled=false;
}

HELP.quiz=`<h3>${wqIcon("quiz",22)}חידון</h3><p>בוחרים סוג חידון ועונים על השאלה. אחרי כל תשובה רואים את התרגום והמשפט, ואפשר לעבור לאתגר הבא.</p>
<p><b>משמעות</b> — מה פירוש המילה. <b>הקשר</b> — איזו מילה משלימה את המשפט. <b>שליפה</b> — איזו מילה באנגלית מתאימה להסבר. <b>האזנה</b> — שומעים מילה ובוחרים את המשמעות.</p><p>למעלה בוחרים אילו מילים לשחק (הכל / חדשות / חלשות / חזקות / הקבוצה שלי). המשחק משתמש רק במילים שנבחרו.</p>`;
games.quiz={render(c){
 round=0;   // the counter starts again at 1 on every visit to the tab
 // Above the question card, in this order: the main button, the game bar (the word group + "?", with the message slot #gMsg under it) and the four question types. Nothing is under the card.
 c.innerHTML=`<div class="qctl"><button class="next slim" id="next" disabled>לאתגר הבא ←</button>${gameBar("quiz")}<nav class="modes">
  <button class="mode" data-mode="meaning">${wqIcon("quiz",20)}<span>משמעות</span></button>
  <button class="mode" data-mode="context">${wqIcon("book",20)}<span>הקשר</span></button>
  <button class="mode" data-mode="reverse">${wqIcon("target",20)}<span>שליפה</span></button>
  <button class="mode" data-mode="listen">${wqIcon("sound",20)}<span>האזנה</span></button></nav></div>
 <div id="gBody"><div id="qgame"></div></div>`;
 const mark=()=>c.querySelectorAll(".mode").forEach(x=>x.classList.toggle("active",x.dataset.mode===mode));
 c.querySelectorAll(".mode").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;store.set("wqQuizMode",mode);mark();newRound()});
 $("next").onclick=newRound;
 mark(); newRound();
}};
})();
