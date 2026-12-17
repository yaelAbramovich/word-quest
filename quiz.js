(function(){
let mode=store.get("wqQuizMode","meaning"), current, round=0;   // round: how many questions in this visit to the tab (the counter shows it modulo 10)
const TYPE={meaning:"מה פירוש המילה",context:"השלמת משפט",reverse:"איזו מילה באנגלית",listen:"האזנה"};   // the name of each question type, shown in the chip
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
 $("next").disabled=true;   // the main button lives under the card now and stays; it waits for an answer
 if(!gateGame(pool.length?"":ctx?"אין בבחירה הזו מילים עם משפט שמתאים לחידון הקשר":"אין מילים בבחירה הזו")) return;
 current=pickSet("quiz",1,ctx?fits:null,recent.list)[0];
 recent.add(current);
 rotateSentence(current,ctx?(x=>blankRe(current).test(x)):null);
 round++; const n=(round-1)%10+1;
 let prompt,answers,correct,showWord=true,audioFirst=false;
 if(mode==="meaning"){
  prompt=`מה פירוש המילה?`;
  correct=current.he; answers=options("he");
 } else if(mode==="context"){
  const blank=current.ex.replace(blankRe(current),"_____");
  prompt=`איזו מילה משלימה בצורה הטובה ביותר את המשפט?${exBlock(current,{text:`"${blank}"`,blank:true})}`;
  correct=current.w; answers=options("w"); showWord=false;
 } else if(mode==="reverse"){
  prompt=`איזו מילה באנגלית מתאימה להסבר הבא?<br><br><b>${current.m||current.he}</b>`;
  correct=current.w; answers=options("w"); showWord=false;
 } else {
  prompt=`הקשיבי למילה ואז בחרי את המשמעות שלה. אפשר לשמוע שוב כמה פעמים שתרצי.`;
  correct=current.he; answers=options("he"); showWord=false; audioFirst=true;
 }
 // card top: chip row (type + counter), progress bar, big word, sound button, question line, answers (the mark is filled in after an answer), feedback
 $("qgame").innerHTML=`
 <div class="qtop"><span class="qchip">חידון · ${TYPE[mode]}</span><span class="qcount">שאלה ${n} מתוך 10</span></div>
 <div class="qprogress"><div style="width:${n*10}%"></div></div>
 ${showWord?`<div class="word" id="wordBtn" data-say="${current.w}">${current.w}</div>`:""}
 <button class="sound" data-say="${current.w}" aria-label="השמעת מילה">${wqIcon("sound",22)}</button>
 <div class="prompt${mode==="meaning"?"":" multi"}">${prompt}</div>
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
 const details=`<div class="fbl"><b dir="ltr">${current.w}</b> = ${current.he}</div>${current.m?`<div class="fbm">${current.m}</div>`:""}${current.ex?exBlock(current):""}`;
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
<p><b>משמעות</b> — מה פירוש המילה. <b>הקשר</b> — איזו מילה משלימה את המשפט. <b>שליפה</b> — איזו מילה באנגלית מתאימה להסבר. <b>האזנה</b> — שומעים מילה ובוחרים את המשמעות.</p><p>מתחת לכרטיס בוחרים אילו מילים לשחק (הכל / חדשות / חלשות / חזקות / הקבוצה שלי). המשחק משתמש רק במילים שנבחרו.</p>`;
// the sentence was edited while a "context" question is open: show the new one with the word hidden again
document.addEventListener("sentenceedited",()=>{
 const el=document.querySelector("#qgame [data-blank]");
 if(el&&current&&mode==="context") el.textContent=`"${current.ex.replace(blankRe(current),"_____")}"`;
});
games.quiz={render(c){
 round=0;   // the counter starts again at 1 on every visit to the tab
 c.innerHTML=`<div id="gMsg"></div><div id="gBody"><div id="qgame"></div></div>`;
 // Under the card (#belowCard): the main button, then the settings: the word group + "?" (the game bar) and the four question types.
 // The place for the game message (#gMsg) stays inside the card.
 const bar=document.createElement("template"); bar.innerHTML=gameBar("quiz");
 const msg=bar.content.getElementById("gMsg"); if(msg) msg.remove();
 const below=$("belowCard");
 below.innerHTML=`<button class="next" id="next" disabled>לאתגר הבא ←</button>`;
 below.append(bar.content);
 below.insertAdjacentHTML("beforeend",`<nav class="modes">
  <button class="mode" data-mode="meaning">${wqIcon("quiz",20)}<span>משמעות</span></button>
  <button class="mode" data-mode="context">${wqIcon("book",20)}<span>הקשר</span></button>
  <button class="mode" data-mode="reverse">${wqIcon("target",20)}<span>שליפה</span></button>
  <button class="mode" data-mode="listen">${wqIcon("sound",20)}<span>האזנה</span></button></nav>`);
 const mark=()=>below.querySelectorAll(".mode").forEach(x=>x.classList.toggle("active",x.dataset.mode===mode));
 below.querySelectorAll(".mode").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;store.set("wqQuizMode",mode);mark();newRound()});
 $("next").onclick=newRound;
 mark(); newRound();
}};
})();
