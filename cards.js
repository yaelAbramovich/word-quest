(function(){
// Flashcards: a round is EVERY word of the chosen selection (also removed words when the selection is "הכל").
// A "לא ידעתי" card is not shown again in the same round; its day/box are stored (S.cards) and mark the word as "missed".
const GAPS=[0,1,2,4,7,14,30];
const dayNum=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
let dir=store.get("wqCardDir","en"), queue=[], total=0, cur=null, shown=false, retried=new Set(), first=new Map(), grpMade=null;   // retried: words missed in this visit (they do not climb when answered right soon after); first: word name -> {w, kind} of its first answer in this run

const pool=()=>poolFor("cards");
let sentSound=store.get("wqCardSent","1")!=="0";   // read the example sentence aloud when a card is revealed (flashcards only)
const sentLabel=()=>sentSound?"משפטים: פועל":"משפטים: כבוי";   // the switch is an icon only (next to "?"): the text is its aria-label and title

function start(){ begin(shuffle(pool())); }
// keeps the "לא ידעתי (n)" option up to date while you answer
function refreshMissedLabel(){
 const o=document.querySelector('#scopeSel option[value="missed"]'); if(o) o.textContent=scopeLabel("missed","cards");
}
function begin(list){ queue=list; total=list.length; first=new Map(); grpMade=null; next(); }
// one pass through the cards, then the summary right away (the words you missed can be practiced again from the summary)
function next(){ cur=queue.shift(); cur?card():summary(); }
function front(w){ return dir==="en"?`<div class="word${w.w.length>10?" long":""}" dir="ltr">${w.w}</div>`:`<div class="word he">${w.he}</div>`; }
function card(){
 shown=false;   // every drawing of a card starts closed. (The direction button draws the SAME card again: with the answer already open, a stale `shown` made "הצגת תשובה" do nothing.)
 const w=cur, left=queue.length+1;   // left: the cards still to answer, this one included; the bar shows how much of the round is done, the counter is the number of this card
 $("cdBody").innerHTML=`<div class="cdprog"><div class="qprogress"><div style="width:${Math.round((total-left)/total*100)}%"></div></div><div class="qcount cdleft" dir="ltr">${total-left+1}/${total}</div></div>
 <div class="cdcard" id="cdTap"><div class="cdhead">${front(w)}${dir==="en"?`<button class="sound" data-say="${w.w}" aria-label="השמעת מילה">${wqIcon("sound",22)}</button>`:""}</div>
  <button class="next top" id="cdShow">הצגת תשובה</button>
  <div class="cdback" id="cdBack" hidden></div></div>
 <div class="cdans" id="cdAns" hidden><button class="cdno" id="cdNo"><span class="mk" aria-hidden="true">✕</span>לא ידעתי</button><button class="cdmid" id="cdMid"><span class="mk" aria-hidden="true">≈</span>כמעט ידעתי</button><button class="cdok" id="cdOk"><span class="mk" aria-hidden="true">✓</span>ידעתי</button></div>`;
 $("cdTap").onclick=e=>{ if(e.target.closest(".sound")) return; reveal(); };   // the card, and the "הצגת תשובה" button inside it
 $("cdOk").onclick=()=>grade("ok"); $("cdMid").onclick=()=>grade("mid"); $("cdNo").onclick=()=>grade("no");
 if(dir==="en") speak(w.w);
}
function reveal(){
 if(shown) return; shown=true; const w=cur;
 rotateSentence(w);
 $("cdBack").hidden=false;
 $("cdBack").innerHTML=(dir==="en"?`<div class="ans">${w.he}</div>`:`<div class="ans" dir="ltr">${w.w}</div>`)
  +(w.m?`<div class="mean">${w.m}</div>`:"")+(w.ex?exBlock(w,{sound:true}):"");
 $("cdShow").hidden=true; $("cdAns").hidden=false;
 const out=dir==="en"?(sentSound?[w.ex]:[]):(sentSound?[w.w,w.ex]:[w.w]);   // with the switch off the sentence is never read, so you can move fast
 if(out.filter(Boolean).length) say(out);
}
function grade(kind){
 const w=cur, c=S.cards[w.w]||{b:0,d:0,l:0}, dn=dayNum();
 if(!first.has(w.w)) first.set(w.w,{w,kind});
 if(kind==="ok"){
  // a card that was missed earlier in this session does not climb
  if(!retried.has(w.w)) c.b=Math.min(c.b+1,GAPS.length-1);
  c.d=dn+(retried.has(w.w)?Math.max(1,GAPS[c.b]):GAPS[c.b]);
 } else if(kind==="mid"){
  c.d=dn+1;   // a small mistake: keeps its level, is not "missed" (d > l) and does not come back in this round
 } else {
  c.b=Math.max(0,c.b-2); c.d=dn;
  retried.add(w.w);
 }
 c.l=dn; S.cards[w.w]=c; save(); refreshMissedLabel();
 next();
}
// round 4: a group from the words of this round that were not known / almost known, to play with them in the games (the list at the top of every game has it).
// The app keeps ONE group: with no group a new one is made (named by the day); with a group the new words are ADDED to it (nothing is replaced).
// 27 December: a removed (done) word that was marked not known is not known after all, so it goes in too and comes back to the active words (a group holds active words only).
// The button says so before it is pressed, the confirmation after: the number on the button is always the number of words that were not known.
const dayName=()=>{ const d=new Date(); return `לא ידעתי · ${d.getDate()}.${d.getMonth()+1}`; };
const backHint=n=>n===1?"מילה אחת מהן הוסרה קודם ותחזור למילים הפעילות.":`${n} מהן הוסרו קודם ויחזרו למילים הפעילות.`;
const backNote=n=>n===1?"מילה אחת חזרה מהמילים שהוסרו.":`${n} מילים חזרו מהמילים שהוסרו.`;
function groupBlock(names){
 if(grpMade) return `<div class="cdgrp" role="status"><p class="tip cdgrpok"><span class="mk" aria-hidden="true">✓</span> ${grpMade.added?`נוספו ${grpMade.n} מילים לקבוצה ״${escHtml(grpMade.name)}״`:`נוצרה קבוצה ״${escHtml(grpMade.name)}״ (${grpMade.n} מילים)`}.${grpMade.back?` ${backNote(grpMade.back)}`:""} אפשר לבחור בה ברשימה שבראש כל משחק.</p></div>`;
 const fresh=group?names.filter(n=>!group.words.includes(n)):names;
 if(fresh.length<(group?1:GROUP_MIN)) return "";
 const back=fresh.filter(n=>hidden.has(n)).length;
 return `<div class="cdgrp cdrep"><button type="button" id="cdGrp">${wqIcon("target",20)}${group?`הוספה לקבוצה ״${escHtml(group.name)}״ (${fresh.length} מילים)`:`יצירת קבוצה מ־${fresh.length} המילים`}</button>${back?`<p class="tip cdgrphint">${backHint(back)}</p>`:""}</div>`;
}
// the list at the top of this game is drawn again at once (that list was drawn before there was a group, and before removed words came back):
// the group option appears, and every count in it is the new one
function syncGroupOption(){
 const s=document.getElementById("scopeSel"); if(!s||!group) return;
 let o=s.querySelector('option[value="group"]'); if(!o){ o=document.createElement("option"); o.value="group"; s.appendChild(o); }
 for(const x of s.options){ const d=document.createElement("div"); d.innerHTML=scopeLabel(x.value,"cards"); x.textContent=d.textContent; }
}
function makeGroup(names){
 const back=names.filter(n=>hidden.has(n));
 back.forEach(restoreWord);   // a removed word that was not known comes back to the active words (common.js)
 if(group){ const add=names.filter(n=>!group.words.includes(n)); group.words=[...group.words,...add]; saveGroup(); grpMade={name:group.name,n:add.length,added:true,back:back.filter(n=>add.includes(n)).length}; }
 else { group={name:dayName().slice(0,30),words:names.slice()}; saveGroup(); grpMade={name:group.name,n:names.length,added:false,back:back.length}; }
 syncGroupOption();
}
function summary(again){   // again: coming back from a story, so no second celebration
 const all=[...first.values()], by=k=>all.filter(x=>x.kind===k).map(x=>x.w), ok=by("ok"), mid=by("mid"), no=by("no");
 const missedSel=getScope("cards")==="missed", left=missedSel?pool().length:0;
 if(!again) celebrate();   // round 5: only the confetti, no cheer-up sentence
 const pct=all.length?Math.round(ok.length/all.length*100):0;   // the bar shows the share of the round you knew
 const missed=[...no,...mid].map(x=>x.w), grpNames=missed.filter(n=>allWords.some(x=>x.w===n)), story=missed.length&&window.wqStory&&wqStory.available()?wqStory.summaryHtml(missed):"";   // the story button (only for a signed-in-capable address): the words marked "no" first, then "almost"
 $("cdBody").innerHTML=`<div class="qtop cdtop"><span class="qcount">ידעת ${ok.length} מתוך ${all.length}</span></div>
 <div class="qprogress" role="progressbar" aria-label="ידיעה בסבב" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div style="width:${pct}%"></div></div>
 <div class="cdsum"><div class="ok"><b>${ok.length}</b><span><i class="mk" aria-hidden="true">✓</i>ידעתי</span></div><div class="mid"><b>${mid.length}</b><span><i class="mk" aria-hidden="true">≈</i>כמעט</span></div><div class="no"><b>${no.length}</b><span><i class="mk" aria-hidden="true">✕</i>לא ידעתי</span></div></div>
 ${missedSel?`<p class="sub">${left?`נשארו ${left} כרטיסים ב״לא ידעתי״`:"אין עוד כרטיסים ב״לא ידעתי״"}</p>`:""}
 ${no.length||mid.length?`<div class="sub cdcap">לתרגל שוב:</div><div class="cdrep">${no.length?`<button id="cdRepNo">${wqIcon("play",20)}לא ידעתי (${no.length})</button>`:""}${mid.length?`<button id="cdRepMid">${wqIcon("play",20)}כמעט ידעתי (${mid.length})</button>`:""}${no.length&&mid.length?`<button id="cdRepBoth">${wqIcon("play",20)}לא ידעתי + כמעט ידעתי (${no.length+mid.length})</button>`:""}</div>`:""}
 ${story}
 ${groupBlock(grpNames)}
 <button class="cdmore" id="cdMore">${wqIcon("play",20)}סבב נוסף</button>`;
 if(story) wqStory.wireSummary($("cdBody"),missed,()=>summary(true));
 if($("cdGrp")) $("cdGrp").onclick=()=>{ makeGroup(grpNames); summary(true); };
 if(no.length) $("cdRepNo").onclick=()=>begin(shuffle(no));
 if(mid.length) $("cdRepMid").onclick=()=>begin(shuffle(mid));
 if(no.length&&mid.length) $("cdRepBoth").onclick=()=>begin(shuffle([...no,...mid]));
 $("cdMore").onclick=()=>pool().length?start():intro();
}
function intro(){
 const list=pool();
 if(!list.length){ $("cdBody").innerHTML=`<div class="gwarn">${getScope("cards")==="missed"?"אין כרטיסים ב״לא ידעתי״":"אין מילים בבחירה הזו"}</div>`; return; }
 const saved=window.wqStory&&wqStory.savedHtml?wqStory.savedHtml():"";   // round 2: the stories kept on this phone for 24 hours (story.js)
 $("cdBody").innerHTML=`<button class="next top" id="cdStart">${wqIcon("play",20)}התחלת סבב</button>${saved}`;
 if(saved) wqStory.wireSaved($("cdBody"),intro);   // round 2: no "n כרטיסים בסבב (m שהוסרו)" line, the list above already says how many
 $("cdStart").onclick=start;
}

HELP.cards=`<h3>${wqIcon("cards",22)}כרטיסיות</h3><p>רואים מילה, מנסים להיזכר, לוחצים ״הצגת תשובה״ ומסמנים אם ידעתם.</p><p>״כמעט ידעתי״ לא נחשב ״לא ידעתי״: המילה לא חוזרת בסבב.</p><p>${wqIcon("sound",20)} ליד ״?״ מדליק או מכבה הקראת משפטים.</p>`;
games.cards={render(c){
 c.innerHTML=gameBar("cards",[{id:"cdSent",icon:sentSound?"sound":"sound-off",label:sentLabel(),pressed:sentSound}])+`<div class="tools top"><button id="cdDir"></button></div><div id="cdBody"></div>`;
 const mark=()=>$("cdDir").innerHTML=wqIcon("refresh",20)+(dir==="en"?"אנגלית ← עברית":"עברית ← אנגלית");
 mark();
 $("cdSent").onclick=()=>{
  sentSound=!sentSound; store.set("wqCardSent",sentSound?"1":"0");
  const b=$("cdSent"); b.innerHTML=wqIcon(sentSound?"sound":"sound-off",20); b.setAttribute("aria-label",sentLabel()); b.title=sentLabel(); b.setAttribute("aria-pressed",String(sentSound));
 };
 $("cdDir").onclick=()=>{ dir=dir==="en"?"he":"en"; store.set("wqCardDir",dir); mark(); if(cur&&!$("cdBody").querySelector(".cdsum")) card(); else intro(); };
 cur=null; intro();
}};
})();
