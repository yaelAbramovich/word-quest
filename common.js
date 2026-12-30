"use strict";
const $=id=>document.getElementById(id);
// ---- round 5: the app writes down its own errors (the last 8, a few lines each: the message, the file and line, the first lines of the stack, the tab; never a word or a text of the person) ----
// so that a crash can be understood later: Settings shows a copy button when there is something to send. Kept in the key wqErrors.
const wqErrors=(()=>{
 const KEY="wqErrors";
 const list=()=>{ try{ const a=JSON.parse(localStorage.getItem(KEY)||"[]"); return Array.isArray(a)?a:[]; }catch(e){ return []; } };
 const put=a=>{ try{ localStorage.setItem(KEY,JSON.stringify(a)); }catch(e){} };
 const tab=()=>{ try{ return typeof currentTab!=="undefined"&&currentTab?currentTab:""; }catch(e){ return ""; } };
 function add(m,where,stack){
  if(/ResizeObserver loop|^Script error\.?$/.test(String(m||""))) return;   // browser noise, not a fault of the app
  const a=list(); a.push({t:new Date().toISOString(),m:String(m||"").slice(0,200),w:String(where||"").slice(0,80),s:String(stack||"").split("\n").slice(0,4).map(x=>x.trim().slice(0,120)).join(" | "),tab:tab()});
  put(a.slice(-8));
 }
 window.addEventListener("error",e=>add(e.message,String(e.filename||"").split("/").pop()+":"+e.lineno+":"+e.colno,e.error&&e.error.stack));
 window.addEventListener("unhandledrejection",e=>{ const r=e.reason; add(r&&r.message?r.message:String(r),"promise",r&&r.stack); });
 return {list,add,clear:()=>put([]),text:()=>JSON.stringify(list(),null,1)};
})();
const store={
 get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}},
 set(k,v){try{localStorage.setItem(k,v)}catch(e){}}
};
function parse(k,d){try{return JSON.parse(store.get(k,d))}catch(e){return JSON.parse(d)}}

// shared progress: learned words, mistakes (mistakes make a word come back more often)
const S={
 learned:new Set(parse("wqLearned","[]")),
 mistakes:parse("wqMistakes","{}"),
 totals:parse("wqTotals","{}"), // per word, all time: s = successes, m = mistakes, h = needed help (hint / reveal)
 stats:parse("wqStats","{}"),   // per word: last 10 results (1 = knew it, 0 = didn't), only from crossword + quiz
 cards:parse("wqCards","{}"),   // flashcards (spaced repetition): per word {b: box, d: next due day, l: last seen day}
 keyHandler:null
};
// Which built-in words does this device get? Decided once and remembered (wqPack):
// people who already used the app keep their original 19 words (legacy); a brand-new device gets the 10 starter words.
const EXISTING_USER_KEYS=["wqTab","wqStats","wqCustom","wqHidden","wqCards","wqEdits"];
const starterWords=words.map(w=>({...w}));   // the 10 starter words, kept because a legacy device replaces `words` below (backup.js needs both sets)
let pack=store.get("wqPack","");
if(!pack){ pack=EXISTING_USER_KEYS.some(k=>store.get(k,null)!==null)?"legacy":"starter"; store.set("wqPack",pack); }
if(pack==="legacy") words.splice(0,words.length,...legacyWords);
// words the user added (from an image or by hand) are stored on the device and merged into the word list
// built-in words you deleted for good stay deleted (words you added yourself are simply removed from wqCustom)
const deleted=new Set(parse("wqDeleted","[]"));
for(let i=words.length-1;i>=0;i--) if(deleted.has(words[i].w)) words.splice(i,1);
parse("wqCustom","[]").forEach(c=>{ if(!words.some(x=>x.w===c.w)) words.push(c); });
// every word has a list of example sentences (`exs`); `ex` is the one currently in use.
// meanings and sentences of the built-in words that you edited are kept in wqEdits
const edits=parse("wqEdits","{}");
words.forEach(w=>{
 const o=edits[w.w];
 if(o){ if(o.he) w.he=o.he; if(o.m!==undefined) w.m=o.m; if(o.exs) w.exs=o.exs; }
 if(!w.exs) w.exs=w.ex?[w.ex]:[];
 w.ex=w.exs[0]||"";
});
// words you know well can be hidden: they are removed from `words`, which every game uses
const allWords=[...words];
const hidden=new Set(parse("wqHidden","[]"));
// "my group": one small named set of words you chose to work on (word names are stored; only active words count)
let group=parse("wqGroup","null");
const GROUP_MIN=4;
function saveGroup(){ store.set("wqGroup",JSON.stringify(group)); }
const MIN_WORDS=8;
function applyHidden(){ words.length=0; words.push(...allWords.filter(w=>!hidden.has(w.w))); }
function saveHidden(){ store.set("wqHidden",JSON.stringify([...hidden])); }
function hideWord(w){
 if(words.length<=MIN_WORDS){ toast(`צריך לפחות ${MIN_WORDS} מילים פעילות`); return false; }
 hidden.add(w.w); saveHidden(); applyHidden();
 if(group){ group.words=group.words.filter(n=>n!==w.w); if(!group.words.length) group=null; saveGroup(); }   // a removed word leaves the group; an empty group is gone
 return true;
}
function restoreWord(name){ hidden.delete(name); saveHidden(); applyHidden(); }
// delete a word for good: the word itself, its progress and edits, and its place in the group.
// An active word cannot be deleted when only MIN_WORDS active words remain (the games need words); a done (removed) word always can.
function deleteWord(w){
 if(!hidden.has(w.w)&&words.length<=MIN_WORDS){ toast(`צריך לפחות ${MIN_WORDS} מילים פעילות`); return false; }
 const i=allWords.indexOf(w); if(i>=0) allWords.splice(i,1);
 if(w.custom) saveCustom(); else { deleted.add(w.w); store.set("wqDeleted",JSON.stringify([...deleted])); }
 hidden.delete(w.w); saveHidden(); applyHidden();
 if(group){ group.words=group.words.filter(n=>n!==w.w); if(!group.words.length) group=null; saveGroup(); }
 [S.stats,S.totals,S.mistakes,S.cards].forEach(o=>{ delete o[w.w]; }); S.learned.delete(w.w);
 delete edits[w.w]; store.set("wqEdits",JSON.stringify(edits));
 save();
 return true;
}
// rename a word (fix a typo): its progress, removed state, group place and edits move to the new name.
// A built-in word lives in a code file, so it is hidden under its old name and continues as one of your own words.
// Returns the (possibly new) word object, or null with a toast when the name is empty or already taken.
function renameWord(w,name){
 name=String(name||"").trim();
 if(!name){ toast("צריך לכתוב מילה"); return null; }
 if(name===w.w) return w;
 if(allWords.some(x=>x!==w&&x.w.toLowerCase()===name.toLowerCase())){ toast("יש כבר מילה כזו"); return null; }
 const old=w.w; let nw=w;
 if(w.custom) w.w=name;
 else{
  nw={w:name,he:w.he,m:w.m||"",ex:w.ex,exs:w.exs,custom:1};
  allWords[allWords.indexOf(w)]=nw;
  deleted.add(old); store.set("wqDeleted",JSON.stringify([...deleted]));
  delete edits[old]; store.set("wqEdits",JSON.stringify(edits));
 }
 [S.stats,S.totals,S.mistakes,S.cards].forEach(o=>{ if(old in o){ o[name]=o[old]; delete o[old]; } });
 if(S.learned.has(old)){ S.learned.delete(old); S.learned.add(name); }
 if(hidden.has(old)){ hidden.delete(old); hidden.add(name); saveHidden(); }
 if(group&&group.words.includes(old)){ group.words=group.words.map(n=>n===old?name:n); saveGroup(); }
 saveCustom(); applyHidden(); save();
 return nw;
}
// "back to default": erase everything this app saved on this device (words you added, edits, deleted and removed words, group,
// progress, settings) and show the 10 starter words again, like a brand-new user. Only this device. Cannot be undone.
function resetToDefault(){
 try{ Object.keys(localStorage).filter(k=>k.startsWith("wq")).forEach(k=>localStorage.removeItem(k)); }catch(e){}
 store.set("wqPack","starter");   // the next load counts as a new device even if the app writes its own keys first
 location.reload();
}
applyHidden();
const games={};
let currentTab=null;

const letters=w=>w.w.replace(/[^a-z]/gi,"").toUpperCase();
function shuffle(a){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b}
// random distinct words; words with more mistakes are more likely to be picked
// ---- per-word knowledge, measured only in crossword + quiz ----
// stats[word] = last 10 attempts as [1|0, "YYYY-MM-DD"]. A percentage is shown only after 10 attempts;
// it is the share of correct attempts, capped at 90% unless the successes fall on at least 3 different days.
const WINDOW=10, DAYS_FOR_100=3;
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
Object.keys(S.stats).forEach(k=>{S.stats[k]=S.stats[k].slice(-WINDOW).map(x=>Array.isArray(x)?x:[x,""])});   // old format had no dates
// words practiced before totals existed: seed them from their recent attempts
Object.keys(S.stats).forEach(k=>{ if(!S.totals[k]){ const a=S.stats[k]; S.totals[k]={s:a.filter(x=>(Array.isArray(x)?x[0]:x)).length,m:a.filter(x=>!(Array.isArray(x)?x[0]:x)).length,h:0}; } });
function wstat(w){
 const a=S.stats[w.w]||[], n=a.length, c=a.filter(x=>x[0]).length;
 const days=new Set(a.filter(x=>x[0]&&x[1]).map(x=>x[1])).size;
 const raw=n?c/n*100:0;
 const pct=n>=WINDOW?Math.round(Math.min(raw,days>=DAYS_FOR_100?100:90)):null;
 return {a,n,c,days,raw,pct,capped:n>=WINDOW&&raw>90&&days<DAYS_FOR_100,mastered:n>=WINDOW&&c>=9&&days>=DAYS_FOR_100};
}
// kind: "ok" (knew it), "miss" (wrong answer) or "help" (used a hint / revealed the word)
function record(w,kind){
 const ok=kind==="ok";
 const t=S.totals[w.w]||(S.totals[w.w]={s:0,m:0,h:0});
 t[ok?"s":kind==="help"?"h":"m"]++;
 const a=S.stats[w.w]||(S.stats[w.w]=[]);
 a.push([ok?1:0,today()]); if(a.length>WINDOW) a.shift();
 save();
}
// words that are new, in learning, or weak are drawn more often
function weightOf(w){
 const t=wstat(w), rate=t.pct!==null?t.pct/100:(t.n?t.c/t.n:0);
 return Math.max(t.pct===null?2:1,1+4*(1-rate))+(S.mistakes[w.w]||0);
}
// ---- same meaning: two words whose Hebrew meaning matches must not appear together as a right and a "wrong" answer ----
// every comma-separated meaning is reduced to its consonants (prefix ל/ה/ו/ב/כ/מ/ש, ending ים/ות and the letters ו/י are dropped), so לרעוד and רועד match
const meaningKeys=he=>String(he||"").split(/[,;\/]/).map(t=>t.trim().replace(/[^\u05d0-\u05ea]/g,"")).filter(Boolean).map(t=>{
 if(t.length>3&&"להובכמש".includes(t[0])) t=t.slice(1);
 return t.replace(/(ים|ות)$/,"").replace(/[וי]/g,"");
}).filter(Boolean);
function sameMeaning(a,b){ const k=new Set(meaningKeys(a.he)); return meaningKeys(b.he).some(x=>k.has(x)); }
// ---- scope: every game can use all words, or only the weak ones (new, or under 80% correct) ----
// ---- categories: every active word is in exactly one ----
const CAT_NAME={new:"חדשות",weak:"חלשות",strong:"חזקות"};
function category(w){
 const t=wstat(w);
 if(!t.n) return "new";
 return t.pct!==null&&t.pct>=80?"strong":"weak";   // strong only when a percentage is shown (10 attempts) and it is 80%+
}
// ---- which words a game plays: the choice (all / new / weak / strong / group) decides the pool ----
const SCOPES=["all","missed","new","weak","strong","group"];   // "missed" exists only in the flashcards
const isShared=()=>store.get("wqScopeShared","0")==="1";
function getScope(g){
 let s=isShared()?store.get("wqScopeSharedValue","all"):store.get("wqScope_"+g,"all");
 if(!SCOPES.includes(s)||(s==="group"&&!group)||(s==="missed"&&g!=="cards")) s="all";
 return s;
}
function groupWords(){ return group?words.filter(w=>group.words.includes(w.w)):[]; }
// the flashcards' "all" also includes the words you removed (they keep being reviewed)
// flashcards: the last answer for this word was "לא ידעתי" (a miss stores d = l = that day; a correct answer always stores a later d)
const cardMissed=w=>{ const c=S.cards[w.w]; return !!c&&c.d<=c.l; };
function poolOf(scope,game){
 if(scope==="missed") return allWords.filter(cardMissed);
 if(scope==="group") return groupWords();
 if(scope==="all") return game==="cards"?allWords:words;
 return words.filter(w=>category(w)===scope);
}
const poolFor=g=>poolOf(getScope(g),g);
// up to n words from the game's pool (never from outside it); `avoid` = recent word names, skipped while enough others remain
function pickSet(game,n,filter,avoid){
 let base=poolFor(game).filter(filter||(()=>true));
 if(avoid&&avoid.length){ const f=base.filter(w=>!avoid.includes(w.w)); if(f.length>=n) base=f; }
 return drawWeighted(base,n);
}
function drawWeighted(list,n){
 return list.map(w=>({w,k:Math.pow(Math.random(),1/weightOf(w))}))
  .sort((a,b)=>b.k-a.k).slice(0,n).map(x=>x.w);
}
// remembers the last few words of a game so the same word does not come back right away
function recentWords(size){
 const a=[];
 return {list:a,add(w){ a.push(w.w); while(a.length>size) a.shift(); }};
}

// ---- compact game bar: scope switch + a small "?" that opens the instructions (no space taken from the game) ----
const HELP={};
const escHtml=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function scopeLabel(s,game){
 const n=poolOf(s,game).length;
 if(s==="missed") return `לא ידעתי (${n})`;
 if(s==="group") return `${escHtml(group.name)} (${n})`;
 if(s==="all"){
  const gone=game==="cards"?allWords.length-words.length:0;
  return `הכל (${n}${gone?`, מתוכן ${gone} שהוסרו`:""})`;
 }
 return `${CAT_NAME[s]} (${n})`;
}
// the shared top bar of every game, ONE row: the word list (or the shared-choice box), the "?" button, then the extras.
// extras (optional): [{id, icon, label, pressed}], each one an icon-only button next to "?" (aria-label + title = label; aria-pressed only when `pressed` is given).
// Every item of the row is as high as the select (44 px); "?" and the icon buttons are 44 px squares (style.css: .gbar).
function gameBar(game,extras){
 const sc=getScope(game);
 const pick=isShared()
  ?`<div class="scopelock"><span class="slk">${wqIcon("link",20)} בחירה משותפת: <b>${scopeLabel(sc,game)}</b></span><small>שינוי: לשונית מילים</small></div>`
  :`<select class="scopesel" id="scopeSel" aria-label="בחירת מילים">${SCOPES.filter(s=>(s!=="group"||group)&&(s!=="missed"||game==="cards")).map(s=>`<option value="${s}"${s===sc?" selected":""}>${scopeLabel(s,game)}</option>`).join("")}</select>`;
 const more=(extras||[]).map(x=>`<button type="button" class="gbtn" id="${x.id}" aria-label="${escHtml(x.label)}" title="${escHtml(x.label)}"${x.pressed===undefined||x.pressed===null?"":` aria-pressed="${!!x.pressed}"`}>${wqIcon(x.icon,20)}</button>`).join("");
 return `<div class="gbar">${pick}<button class="helpbtn" data-help="${game}" aria-label="הוראות" aria-haspopup="dialog">?</button>${more}</div><div id="gMsg"></div>`;
}
// true = the game may run. With a message: show it (instead of the game) and hide the game body `#gBody`
function gateGame(msg){
 const m=$("gMsg"), b=$("gBody");
 if(m) m.innerHTML=msg?`<div class="gwarn">${msg}</div>`:"";
 if(b) b.hidden=!!msg;
 return !msg;
}

function showHelp(html){
 document.querySelectorAll(".helpov").forEach(x=>x.remove());
 const d=document.createElement("div"); d.className="helpov";
 d.innerHTML=`<div class="helpsheet" role="dialog" aria-modal="true">${html}<button class="next top helpclose">הבנתי</button></div>`;
 d.onclick=e=>{ if(e.target===d||e.target.closest(".helpclose")) d.remove(); };
 document.body.appendChild(d);
}

function renderStats(){
}
function save(){
 store.set("wqStats",JSON.stringify(S.stats)); store.set("wqTotals",JSON.stringify(S.totals)); store.set("wqCards",JSON.stringify(S.cards)); store.set("wqLearned",JSON.stringify([...S.learned])); store.set("wqMistakes",JSON.stringify(S.mistakes));
 renderStats();
}
function good(w){S.learned.add(w.w);S.mistakes[w.w]=Math.max(0,(S.mistakes[w.w]||0)-1);save()}
function bad(w){S.mistakes[w.w]=(S.mistakes[w.w]||0)+1;save()}

try{ speechSynthesis.getVoices(); }catch(e){}
let muted=store.get("wqMuted","0")==="1";
function renderMute(){
 const b=$("mute"); b.innerHTML=wqIcon(muted?"sound-off":"sound",22); b.setAttribute("aria-pressed",muted);
 b.setAttribute("aria-label",muted?"הפעלת קול":"השתקה");
}
function toast(t){
 document.querySelectorAll(".toast").forEach(x=>x.remove());
 const d=document.createElement("div"); d.className="toast"; d.textContent=t;
 document.body.appendChild(d); setTimeout(()=>d.remove(),1600);
}
// ---- voice: pick the most natural English voice the device has (Premium/Enhanced first), or the one the user chose ----
const BAD_VOICES=/^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)/;
const PREFERRED_VOICES=["Ava","Samantha","Zoe","Evan","Nicky","Allison","Susan","Tom","Karen","Daniel","Moira","Serena","Aaron"];
function enVoices(){
 try{ return speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang)&&!BAD_VOICES.test(v.name)); }catch(e){ return []; }
}
function voiceScore(v){
 let sc=0; const id=v.name+" "+v.voiceURI;
 if(/premium/i.test(id)) sc+=100;
 if(/enhanced/i.test(id)) sc+=60;
 const i=PREFERRED_VOICES.findIndex(n=>v.name.startsWith(n)); if(i>=0) sc+=30-i;
 if(/en[-_]US/i.test(v.lang)) sc+=5;
 return sc;
}
function sortedVoices(){ return enVoices().sort((a,b)=>voiceScore(b)-voiceScore(a)); }
function pickVoice(){
 const list=sortedVoices(), saved=store.get("wqVoice","");
 return (saved&&list.find(v=>v.voiceURI===saved))||list[0]||null;
}
const getRate=()=>+store.get("wqRate",0.85)||0.85;
function say(texts,notify){
 if(muted){ if(notify) toast("הקול כבוי"); return; }
 if(!("speechSynthesis" in window)) return;
 try{
  speechSynthesis.cancel();
  // one utterance (word, pause, sentence): iOS Safari tends to drop a second queued utterance
  const u=new SpeechSynthesisUtterance(texts.filter(Boolean).join(". ... ")); u.lang="en-US"; u.rate=getRate();
  const v=pickVoice(); if(v){ u.voice=v; u.lang=v.lang; }
  speechSynthesis.speak(u);
 }catch(e){}
}
function speak(text,notify){ say([text],notify); }
// the word, then its full example sentence (if it has one)
// smart random: all sentences are used before any repeats, and never the same one twice in a row
const bags=new Map();
function rotateSentence(w,ok){
 const all=ok?w.exs.filter(ok):w.exs;
 if(!all.length) return w.ex;
 if(all.length===1) return w.ex=all[0];
 let bag=(bags.get(w.w)||[]).filter(x=>all.includes(x)&&x!==w.ex);
 if(!bag.length) bag=shuffle(all.filter(x=>x!==w.ex));
 w.ex=bag.shift(); bags.set(w.w,bag); return w.ex;
}
function speakWithSentence(w,notify){ rotateSentence(w); say([w.w,w.ex],notify); }
document.addEventListener("click",e=>{
 const xe=e.target.closest("[data-exedit]");
 if(xe){ const w=allWords.find(x=>x.w===xe.dataset.exedit); if(w&&w.ex) editSentence(w); return; }
 const hp=e.target.closest("[data-help]");
 if(hp){ showHelp(HELP[hp.dataset.help]||""); return; }
 const m=e.target.closest("#mute");
 if(m){ muted=!muted; store.set("wqMuted",muted?"1":"0"); if(muted){try{speechSynthesis.cancel()}catch(x){}} renderMute(); return; }
 const k=e.target.closest("[data-known]");
 if(k){ const w=allWords.find(x=>x.w===k.dataset.known); if(w&&hideWord(w)){ k.textContent="✓ הוסרה. החזרה: לשונית מילים"; k.disabled=true; } return; }
 const f=e.target.closest("[data-sw]");
 if(f){ const w=allWords.find(x=>x.w===f.dataset.sw); if(w) say([w.w,w.ex],true); return; }
 const b=e.target.closest("[data-say]"); if(b) speak(b.dataset.say,true);
});

// ---- edit the sentence you are looking at, right where you see it (a small pencil button next to every sentence) ----
// opts.text: what to display instead of the sentence (the quiz hides the word); opts.blank: this display is not overwritten on save; opts.noEdit: no pencil button (the quiz's context game)
function exBlock(w,opts){
 const o=opts||{};
 const edit=o.noEdit?"":`<button class="exedit" data-exedit="${w.w}" aria-label="עריכת המשפט" title="עריכת המשפט">${wqIcon("pencil",22)}</button>`;
 const side=o.sound?`<div class="exside">${edit}<button class="exedit exsay" data-sw="${w.w}" aria-label="השמעה" title="השמעה">${wqIcon("sound",22)}</button></div>`:edit;
 return `<div class="exwrap${o.sound?" exstack":""}"${w.ex?"":' style="display:none"'}><div class="example" data-exfor="${w.w}"${o.blank?" data-blank":""}>${o.text!==undefined?o.text:w.ex}</div>${side}</div>`;
}
function editSentence(w){
 document.querySelectorAll(".helpov").forEach(x=>x.remove());
 const d=document.createElement("div"); d.className="helpov";
 d.innerHTML=`<div class="helpsheet" role="dialog" aria-modal="true"><h3>${wqIcon("pencil",22)}עריכת המשפט</h3><div class="editbox">
  <b dir="ltr">${w.w}</b><textarea id="exEdit" dir="ltr" rows="4" autocapitalize="none"></textarea>
  <div class="tools"><button class="wide" id="exSave">${wqIcon("save",20)}שמירה</button><button class="wide" id="exCancel">ביטול</button></div></div></div>`;
 document.body.appendChild(d);
 const ta=d.querySelector("#exEdit"); ta.value=w.ex; ta.focus();
 d.onclick=e=>{ if(e.target===d||e.target.closest("#exCancel")) d.remove(); };
 d.querySelector("#exSave").onclick=()=>{
  const t=ta.value.replace(/\s+/g," ").trim();
  if(!t){ toast("צריך לכתוב משפט"); return; }
  const old=w.ex; w.ex=t;
  setSentences(w,w.exs.map(x=>x===old?t:x));
  document.querySelectorAll("[data-exfor]").forEach(el=>{ if(el.dataset.exfor===w.w&&!("blank" in el.dataset)) el.textContent=t; });
  document.dispatchEvent(new CustomEvent("sentenceedited",{detail:w}));
  d.remove(); toast("המשפט נשמר ✓");
 };
}

// the card shown after a word is used: sound button + translation + meaning + example
function wordCard(w,title,noKnown){
 return `<div class="wcard">
  <button class="sound sm" data-sw="${w.w}" aria-label="השמעה">${wqIcon("sound",22)}</button>
  <div>${title?`<div class="wtitle">${title}</div>`:""}
   <b class="en" dir="ltr">${w.w}</b> — ${w.he}
   ${noKnown?"":`<button class="known" data-known="${w.w}">✓ מכירים טוב — להסיר מהמשחקים</button>`}
   ${w.m?`<div class="mean">${w.m}</div>`:""}${w.ex||w.custom?exBlock(w):""}</div></div>`;
}

// the message in a small card, and a rain of 14 small shapes (round and rounded-square, in rose, blush and sage) that fall and are removed with the card
// (no message = only the rain: the hangman writes its own message on its drawing)
function celebrate(msg){
 const d=document.createElement("div"); d.className="cele";
 const shape=i=>`<span class="${["rose","blush","sage"][i%3]} ${i%2?"sq":"dot"}" style="left:${Math.random()*92}%;animation-delay:${(Math.random()*.5).toFixed(2)}s"></span>`;
 d.innerHTML=`<div class="rain" aria-hidden="true">${Array.from({length:14},(_,i)=>shape(i)).join("")}</div>${msg?`<div class="msg">${msg}</div>`:""}`;
 document.body.appendChild(d); setTimeout(()=>d.remove(),2000);
}


// ---- copy to clipboard ----
async function copyText(t){
 try{ await navigator.clipboard.writeText(t); }
 catch(e){
  const a=document.createElement("textarea"); a.value=t; a.style.position="fixed"; a.style.opacity="0";
  document.body.appendChild(a); a.select(); try{ document.execCommand("copy"); }catch(x){} a.remove();
 }
 toast("הועתק ✓");
}

// ---- saving the sentences of a word ----
const saveCustom=()=>store.set("wqCustom",JSON.stringify(allWords.filter(w=>w.custom)));
function persistWord(w){
 if(w.custom) return saveCustom();
 edits[w.w]={he:w.he,m:w.m||"",exs:w.exs}; store.set("wqEdits",JSON.stringify(edits));
}
function setSentences(w,list){
 w.exs=[...new Set(list.map(x=>x.trim()).filter(Boolean))];
 if(!w.exs.includes(w.ex)) w.ex=w.exs[0]||"";
 persistWord(w);
}

document.addEventListener("change",e=>{
 if(e.target.id==="scopeSel"){ store.set("wqScope_"+currentTab,e.target.value); showTab(currentTab); }
});
// on-screen English keyboard (works on iPhone even when the phone keyboard is Hebrew)
function keyboardHTML(back){
 const rows=["QWERTYUIOP","ASDFGHJKL","ZXCVBNM"];
 return `<div class="kb" dir="ltr">${rows.map((r,i)=>`<div class="kr">${[...r].map(k=>`<button class="key" data-k="${k}">${k}</button>`).join("")}${back&&i===2?`<button class="key wide" data-k="⌫" aria-label="מחיקה">⌫</button>`:""}</div>`).join("")}</div>`;
}
function bindKeyboard(root,fn){
 root.onclick=e=>{const k=e.target.closest(".key"); if(k&&!k.disabled) fn(k.dataset.k)};
 S.keyHandler=fn;
}
document.addEventListener("keydown",e=>{
 if(!S.keyHandler||e.metaKey||e.ctrlKey||e.altKey) return;
 if(e.target.closest&&e.target.closest("input,textarea,select")) return;   // typing in the sentence editor
 if(/^[a-z]$/i.test(e.key)) S.keyHandler(e.key.toUpperCase());
 else if(e.key==="Backspace") S.keyHandler("⌫");
});

function showTab(name){
 currentTab=name; store.set("wqTab",name); S.keyHandler=null;
 $("belowCard").innerHTML="";   // the slot under the card is not used by any screen any more (the quiz controls moved above its card); it is only kept empty
 document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
 // round 5: a screen that fails to draw does not leave a dead page: it says so and offers to try again (and the error is written down for Settings)
 try{ games[name].render($("view")); }
 catch(e){
  wqErrors.add(e&&e.message,"render:"+name,e&&e.stack);
  $("view").innerHTML=`<div class="gwarn" role="alert">משהו השתבש במסך הזה.<br><button type="button" id="viewRetry" class="next">ניסיון נוסף</button></div>`;
  $("viewRetry").onclick=()=>showTab(name);
 }
}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
$("reset").onclick=()=>{
 if(confirm("לאפס את כל ההתקדמות?")){
  S.learned=new Set();S.mistakes={};S.stats={};S.totals={};S.cards={};save();showTab(currentTab);
 }
};
window.addEventListener("load",()=>{
 renderStats(); renderMute();
 // the app always opens on the flashcards; wqTab (the last tab) is still saved by showTab but is not used here.
 // One exception: wqStartOnce (sessionStorage) can name a tab for ONE start (backup.js uses it after a restore or merge). It is used up at once; a name that is not a tab is ignored.
 let t="cards";
 try{
  const once=sessionStorage.getItem("wqStartOnce");
  if(once!==null){ sessionStorage.removeItem("wqStartOnce"); if(Object.prototype.hasOwnProperty.call(games,once)) t=once; }
 }catch(e){}
 showTab(t);
});

// ---- a big English word (a flashcard, a quiz question) is never cut in the middle (28 December 2026) ----
// If the whole word does not fit in its box, its letters get smaller (2 px at a time, down to 14 px) until it does. Only a word that is still too wide at 14 px may be cut.
// A phrase with spaces may still wrap between its words. A normal word keeps the size of the stylesheet. It runs right after every change of the page, after a resize and when the font arrives.
function fitWord(el){
 el.style.fontSize=""; el.style.overflowWrap="";
 if(!el.clientWidth) return;   // not on the screen (its tab is closed)
 el.style.overflowWrap="normal";
 let s=parseFloat(getComputedStyle(el).fontSize);
 while(el.scrollWidth>el.clientWidth+1&&s>14){ s-=2; el.style.fontSize=s+"px"; }
 if(el.scrollWidth>el.clientWidth+1) el.style.overflowWrap="anywhere";
}
function fitWords(){ document.querySelectorAll(".word:not(.he)").forEach(fitWord); }
{
 // a change of the page is seen BEFORE the screen is drawn (an observer runs right after the change), so the word never shows too wide, not even for one frame.
 // fitWord changes only a style, never the content, so it cannot start this again.
 new MutationObserver(fitWords).observe(document.body,{childList:true,subtree:true});
 window.addEventListener("resize",fitWords);
 if(document.fonts&&document.fonts.ready) document.fonts.ready.then(fitWords);
 fitWords();
}
