(function(){
const MAX=6;
let H;
const recent=recentWords(3);

function newWord(){
 if(!gateGame(poolFor("hangman").length?"":"אין מילים בבחירה הזו")) return;
 const w=pickSet("hangman",1,null,recent.list)[0]; recent.add(w);
 H={w,L:letters(w),guessed:new Set(),wrong:0,done:false};
 $("hmInfo").innerHTML=""; draw();
 speak(w.w); // hearing the word first helps with spelling
}

function draw(){
 const parts=[
  `<circle cx="80" cy="42" r="10"/>`,
  `<line x1="80" y1="52" x2="80" y2="88"/>`,
  `<line x1="80" y1="62" x2="64" y2="78"/>`,
  `<line x1="80" y1="62" x2="96" y2="78"/>`,
  `<line x1="80" y1="88" x2="66" y2="114"/>`,
  `<line x1="80" y1="88" x2="94" y2="114"/>`];
 $("hmSvg").innerHTML=`<g class="gal"><line x1="10" y1="130" x2="90" y2="130"/><line x1="30" y1="130" x2="30" y2="15"/><line x1="30" y1="15" x2="80" y2="15"/><line x1="80" y1="15" x2="80" y2="32"/></g><g class="man">${parts.slice(0,H.wrong).join("")}</g>`;
 $("hmWord").innerHTML=[...H.w.w.toUpperCase()].map(ch=>/[A-Z]/.test(ch)?`<span class="hl">${H.guessed.has(ch)||H.done?ch:""}</span>`:`<span class="hs"></span>`).join("");
 // lives: 6 heart line icons; a kept life has a solid outline, a lost one a dotted outline (the .lost rule in style.css)
 $("hmLives").innerHTML=Array.from({length:MAX},(_,i)=>`<span class="life${i<MAX-H.wrong?"":" lost"}">${wqIcon("heart",20)}</span>`).join("");
 $("hmLives").setAttribute("aria-label",`נשארו ${MAX-H.wrong} חיים`);
 $("hmClue").innerHTML=`<b>התרגום:</b> ${H.w.he}`;
 document.querySelectorAll("#view .key").forEach(k=>{
  const ch=k.dataset.k, used=H.guessed.has(ch);
  k.disabled=used||H.done;
  k.classList.toggle("hit",used&&H.L.includes(ch));
  k.classList.toggle("miss",used&&!H.L.includes(ch));
 });
 $("hmNext").disabled=!H.done;
}

function end(won){
 H.done=true;
 if(won){ good(H.w); celebrate("יפה מאוד!"); } else bad(H.w);
 speakWithSentence(H.w);
 draw();
 $("hmInfo").innerHTML=wordCard(H.w,won?`<span class="mk" aria-hidden="true">✓</span> ניצלת את האיש!`:`<span class="mk" aria-hidden="true">✕</span> הפעם לא הצלחנו — המילה הייתה:`,true);
 if(!won) $("hmInfo").firstElementChild.classList.add("miss");   // a lost game is an error box (blush-soft), a won one the success box
}
function key(ch){
 if(H.done||H.guessed.has(ch)) return;
 H.guessed.add(ch);
 if(!H.L.includes(ch)) H.wrong++;
 if(H.wrong>=MAX) return end(false);
 if([...new Set(H.L)].every(x=>H.guessed.has(x))) return end(true);
 draw();
}
function hint(){
 if(H.done||H.wrong>=MAX-1) return;
 const left=[...new Set(H.L)].filter(x=>!H.guessed.has(x));
 H.wrong++; key(left[Math.floor(Math.random()*left.length)]);
}

HELP.hangman=`<h3>${wqIcon("hangman",22)}איש תלוי</h3><p>מקשיבים למילה, קוראים את התרגום, ומנחשים אות אחר אות באמצעות המקלדת. כל טעות מוסיפה חלק לאיש התלוי — יש 6 חיים.</p><p>${wqIcon("hint",20)} רמז חושף אות אחת, ועולה בחיים.</p><p>למעלה בוחרים אילו מילים לשחק. המשחק משתמש רק במילים שנבחרו.</p>`;
games.hangman={render(c){
 c.innerHTML=gameBar("hangman")+`<div id="gBody">
 <div class="tools top"><button id="hmHear">${wqIcon("sound",20)}השמעה</button><button id="hmHint">${wqIcon("hint",20)}רמז (עולה חיים)</button></div>
 <button class="next top" id="hmNext" disabled>למילה הבאה ←</button>
 <div class="hm"><svg id="hmSvg" viewBox="0 0 120 140" width="150" height="175" aria-hidden="true"></svg><div id="hmLives" class="lives" role="img"></div></div>
 <div class="clue" id="hmClue"></div>
 <div class="hword" id="hmWord" dir="ltr"></div>
 ${keyboardHTML(false)}
 <div id="hmInfo"></div></div>`;
 bindKeyboard(c,key);
 $("hmHear").onclick=()=>speak(H.w.w,true);
 $("hmHint").onclick=hint;
 $("hmNext").onclick=newWord;
 newWord();
}};
})();
