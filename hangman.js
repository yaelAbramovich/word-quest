(function(){
const MAX=6;
let H;
const recent=recentWords(3);

function newWord(){
 if(!gateGame(poolFor("hangman").length?"":"אין מילים בבחירה הזו")) return;
 const w=pickSet("hangman",1,null,recent.list)[0]; recent.add(w);
 H={w,L:letters(w),guessed:new Set(),wrong:0,done:false,won:false};
 $("hmInfo").innerHTML=""; draw();
 speak(w.w); // hearing the word first helps with spelling
}

function draw(){
 const lost=H.done&&!H.won, won=H.done&&H.won;
 const parts=[
  `<circle class="head" cx="80" cy="42" r="10"/>`,
  `<line class="body" x1="80" y1="52" x2="80" y2="88"/>`,
  `<line class="arm l" x1="80" y1="62" x2="64" y2="78"/>`,
  `<line class="arm r" x1="80" y1="62" x2="96" y2="78"/>`,
  `<line class="leg l" x1="80" y1="88" x2="66" y2="114"/>`,
  `<line class="leg r" x1="80" y1="88" x2="94" y2="114"/>`];
 // a lost game (CSS only, see style.css): the rope lets go, the figure drops onto a soft cushion with two small bounces and sits there dizzy, with three stars turning around its head;
 // the cushion and the stars are drawn only then. The figure is drawn in its final (sitting) pose by CSS; the animation just plays the way there.
 const face=lost?`<g class="face"><path d="M73.8 41.6q2-3 4 0"/><path d="M82.2 41.6q2-3 4 0"/><ellipse cx="80" cy="46.2" rx="1.8" ry="1.4"/></g>`:"";
 const cushion=lost?`<g class="cush"><ellipse cx="80" cy="121" rx="34" ry="9"/><path d="M73 121q7 3.4 14 0"/></g>`:"";
 const star=(x,y)=>`<path transform="translate(${x} ${y})" d="M0-5.5L1.5-1.5L5.5 0L1.5 1.5L0 5.5L-1.5 1.5L-5.5 0L-1.5-1.5Z"/>`;
 const dizzy=lost?`<g class="dizzy">${star(80,53)}${star(64.6,80)}${star(95.4,80)}</g>`:"";
 $("hmSvg").innerHTML=`<g class="gal"><line x1="10" y1="130" x2="${lost?114:90}" y2="130"/><line x1="30" y1="130" x2="30" y2="15"/><line x1="30" y1="15" x2="80" y2="15"/><line class="rope" x1="80" y1="15" x2="80" y2="32"/></g>${cushion}<g class="man">${parts.slice(0,H.wrong).join("")}${face}</g>${dizzy}`;
 const box=$("hmBox");
 box.classList.toggle("fell",lost); box.classList.toggle("won",won);
 $("hmSay").textContent=lost?"אופס!":"";   // the bubble (decoration: the info box below says it in words)
 const banner=box.querySelector(".hmwin");
 if(won&&!banner) box.insertAdjacentHTML("beforeend",`<div class="hmwin" role="status">יפה מאוד!</div>`);   // the win message sits on the drawing, not over the word
 else if(!won&&banner) banner.remove();
 // the word: a lost game shows it big, and the letters the player did not find pop in one by one (style.css: .hword.reveal .hl.lost, --n = their order)
 let n=0;
 const miss=[...H.w.w.toUpperCase()].filter(ch=>/[A-Z]/.test(ch)&&!H.guessed.has(ch)).length;
 $("hmWord").className="hword"+(lost?" reveal":"");
 $("hmWord").style.setProperty("--step",`${Math.min(.14,1/Math.max(1,miss-1)).toFixed(3)}s`);   // a long word pops in faster, so the show stays short
 $("hmWord").innerHTML=[...H.w.w.toUpperCase()].map(ch=>{
  if(!/[A-Z]/.test(ch)) return `<span class="hs"></span>`;
  const found=H.guessed.has(ch);
  return found||H.done?`<span class="hl${lost&&!found?" lost":""}"${lost&&!found?` style="--n:${n++}"`:""}>${ch}</span>`:`<span class="hl"></span>`;
 }).join("");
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
 H.done=true; H.won=won;
 if(won){ good(H.w); celebrate(); } else bad(H.w);   // celebrate() with no message = only the confetti; "יפה מאוד!" is drawn on the hanging-man board by draw()
 speakWithSentence(H.w);
 draw();
 $("hmInfo").innerHTML=wordCard(H.w,won?`<span class="mk" aria-hidden="true">✓</span> ניצלת את האיש!`:`<span class="mk" aria-hidden="true">✕</span> הפעם לא הצלחנו — המילה הייתה:`,true);
 if(!won) $("hmInfo").firstElementChild.classList.add("miss");   // a lost game is an error box (blush-soft), a won one the success box
}
function key(ch){
 if(!H||H.done||H.guessed.has(ch)) return;
 H.guessed.add(ch);
 if(!H.L.includes(ch)) H.wrong++;
 if(H.wrong>=MAX) return end(false);
 if([...new Set(H.L)].every(x=>H.guessed.has(x))) return end(true);
 draw();
}
function hint(){
 if(!H||H.done||H.wrong>=MAX-1) return;   // never when only one life is left
 const left=[...new Set(H.L)].filter(x=>!H.guessed.has(x));
 H.wrong++; key(left[Math.floor(Math.random()*left.length)]);
}

HELP.hangman=`<h3>${wqIcon("hangman",22)}איש תלוי</h3><p>מקשיבים למילה, קוראים את התרגום, ומנחשים אות אחר אות באמצעות המקלדת. כל טעות מוסיפה חלק לאיש התלוי — יש 6 חיים.</p><p>${wqIcon("hint",20)} רמז חושף אות אחת, ועולה בחיים.</p><p>למעלה בוחרים אילו מילים לשחק. המשחק משתמש רק במילים שנבחרו.</p>`;
games.hangman={render(c){
 H=null;   // no word yet (the keys, the clue and the voice button do nothing until a word is shown)
 c.innerHTML=gameBar("hangman",[{id:"hmHint",icon:"hint",label:"רמז (עולה חיים)"}])+`<div id="gBody">
 <button class="next top hmnext" id="hmNext" disabled>למילה הבאה ←</button>
 <div class="hm" id="hmBox"><svg id="hmSvg" viewBox="0 0 120 140" width="150" height="175" aria-hidden="true"></svg><div id="hmLives" class="lives" role="img"></div><div id="hmSay" class="hmsay" aria-hidden="true"></div></div>
 <div class="hmrow"><div class="clue" id="hmClue"></div><button type="button" class="sound" id="hmHear" aria-label="השמעה" title="השמעה">${wqIcon("sound",20)}</button></div>
 <div class="hword" id="hmWord" dir="ltr"></div>
 ${keyboardHTML(false)}
 <div id="hmInfo"></div></div>`;
 bindKeyboard(c,key);
 $("hmHear").onclick=()=>{ if(H) speak(H.w.w,true); };
 $("hmHint").onclick=hint;
 $("hmNext").onclick=newWord;
 newWord();
}};
})();
