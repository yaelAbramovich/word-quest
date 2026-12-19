(function(){
const TESS="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let rows=[];
window.wqAddRows={rows:()=>rows,redraw:()=>drawRows()};   // for fillin.js (the AI button in each row)

const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const customWords=()=>allWords.filter(w=>w.custom);
const copyIcon=`<svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>`;   // like wqIcon: 20 px, stroke 1.8, round
// ---- fields with a ✕ that empties them, and one row per sentence (used by the add form and the edit box) ----
const clr=`<button type="button" class="xclr" data-clr aria-label="ניקוי" title="ניקוי">✕</button>`;
// one sentence per row; the LAST row has a small plus icon button at the left of the field (adds another sentence), the other rows a spacer of the same width
const addBtn=attrs=>`<button type="button" class="addsent" data-addsent${attrs||""} aria-label="הוספת משפט" title="הוספת משפט">${wqIcon("plus",20)}</button>`;
const sentRow=(t,attrs,add)=>`<div class="srow"><div class="fld l"><textarea class="fi sin" rows="1" dir="ltr" autocapitalize="none" placeholder="משפט באנגלית"${attrs||""}>${esc(t)}</textarea>${clr}</div>${add!=null?addBtn(add):`<span class="addsp"></span>`}</div>`;
const sentList=list=>{ const l=list&&list.length?list:[""]; return `<div class="slist">${l.map((t,i)=>sentRow(t,"",i===l.length-1?"":null)).join("")}</div>`; };
const grow=t=>{ if(t.scrollHeight){ t.style.height="auto"; t.style.height=t.scrollHeight+"px"; } };   // a sentence field grows with its text (a hidden field has no height yet)
const growAll=()=>document.querySelectorAll("#view .sin").forEach(grow);
function clearClick(e){
 const b=e.target.closest("[data-clr]"); if(!b) return false;
 const f=b.closest(".fld").querySelector("input,textarea");
 f.value=""; f.dispatchEvent(new Event("input",{bubbles:true})); grow(f); f.focus();
 return true;
}
const sentKeys=e=>{ if(e.key==="Enter"&&e.target.classList.contains("sin")) e.preventDefault(); };   // one sentence = one line

function loadTesseract(){
 return new Promise((ok,fail)=>{
  if(window.Tesseract) return ok();
  const s=document.createElement("script"); s.src=TESS; s.onload=ok; s.onerror=()=>fail(new Error("load"));
  document.head.appendChild(s);
 });
}
// split each OCR line into its English part and its Hebrew part; fix the layouts we know
const HE=/[\u0590-\u05FF][\u0590-\u05FF ,'"()\-]*/g;
function parseText(text){
 const rows=text.split(/\n+/).map(l=>l.trim()).filter(Boolean).map(l=>({
  en:(l.match(/[A-Za-z][A-Za-z' \-]*/g)||[]).join(" ").replace(/\s+/g," ").trim().toLowerCase(),
  he:(l.match(HE)||[]).join(" ").trim(), exs:[""]
 })).filter(r=>r.en||r.he);
 // a label repeated after every English word (e.g. the book name "Alice's Adventu…") is not part of the word
 const toks=rows.map(r=>r.en.split(" ").filter(Boolean));
 const enRows=toks.filter(t=>t.length>1).length;
 let cut=null;
 for(let k=4;k>=1&&!cut;k--){
  const cnt={}; toks.forEach(t=>{ if(t.length>k){ const x=t.slice(-k).join(" "); cnt[x]=(cnt[x]||0)+1; } });
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];
  if(best&&best[1]>=4&&best[1]>=enRows*0.5) cut=best[0];
 }
 rows.forEach((r,i)=>{
  let t=toks[i];
  const ai=t.findIndex(x=>/^alice/.test(x)); if(ai>0) t=t.slice(0,ai);
  if(cut){ const c=cut.split(" "); if(t.length>c.length&&t.slice(-c.length).join(" ")===cut) t=t.slice(0,-c.length); }
  while(t.length>1&&t[t.length-1].replace(/[^a-z]/g,"").length<=1&&!/^(a|i)$/.test(t[t.length-1])) t.pop();  // stray icon glyphs
  r.en=t.join(" ").replace(/[-' ]+$/,"").trim();
 });
 // layout where the translation sits on the line below the English word
 const out=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i], n=rows[i+1];
  if(r.en&&!r.he&&n&&n.he&&!n.en){ out.push({en:r.en,he:n.he,exs:[""]}); i++; }
  else out.push(r);
 }
 return out;
}

function drawRows(){
 $("awRows").innerHTML=rows.map((r,i)=>`<div class="wr"><input class="en" dir="ltr" data-i="${i}" data-f="en" placeholder="English" value="${esc(r.en)}" autocapitalize="none" autocorrect="off"><input data-i="${i}" data-f="he" placeholder="תרגום" value="${esc(r.he)}"><button data-del="${i}" aria-label="מחיקה">✕</button>${window.wqFill?window.wqFill.rowHtml(i,r):""}<textarea class="mx" rows="2" data-i="${i}" data-f="m" placeholder="הסבר מורחב (לא חובה)">${esc(r.m||"")}</textarea><div class="exs"><div class="slist">${(r.exs&&r.exs.length?r.exs:[""]).map((t,s,a)=>sentRow(t,` data-i="${i}" data-s="${s}"`,s===a.length-1?` data-i="${i}"`:null)).join("")}</div></div></div>`).join("");
 $("awSave").hidden=!rows.length;   // shown only when there is a row to save (add-a-word pressed, or an image import found rows)
 growAll();
}
let editing=null;
const openEx=new Set(), openM=new Set();
const FILTERS=["all","new","weak","strong","removed"];   // "removed" = the done words (an old saved "group" filter falls back to "all")
let filt=store.get("wqFilter","all");
const alpha=(a,b)=>a.w.localeCompare(b.w);
const val=w=>{const t=wstat(w); return !t.n?2:t.pct!==null?t.pct/100:t.c/t.n};   // sort key: lower = weaker
let grpOpen=store.get("wqGrpOpen","0")==="1";   // collapsed by default; the choice is remembered
const grpOpenAttr=()=>grpOpen?" open":"";
const setGrpOpen=v=>{ grpOpen=v; store.set("wqGrpOpen",v?"1":"0"); };
let builder=null;   // while the builder is open: {name,cat,q,picked:Set}
const BUILD_CATS=[["all","הכל"],["new","חדשות"],["weak","חלשות"],["strong","חזקות"]];
const bMatch=w=>{ const q=builder.q.trim().toLowerCase(); return !q||(w.w+" "+w.he).toLowerCase().includes(q); };
const leftWords=()=>words.filter(w=>!builder.picked.has(w.w)&&(builder.cat==="all"||category(w)===builder.cat)&&bMatch(w)).sort(alpha);
const rightWords=()=>words.filter(w=>builder.picked.has(w.w)).sort(alpha);
const bCard=(w,chosen)=>`<button type="button" class="gbw${chosen?" on":""}" data-w="${esc(w.w)}"><b dir="ltr">${esc(w.w)}</b><small>${esc(w.he)}</small>${chosen?"":`<span class="gbarr" aria-hidden="true">${wqIcon("play",20)}</span>`}</button>`;
function builderSumHTML(){
 const n=builder.picked.size;
 return `<div class="sum${n<GROUP_MIN?" warn":" ok"}" id="gbSum">${n<GROUP_MIN?wqIcon("alert",20):`<span class="mk" aria-hidden="true">✓</span> `}נבחרו ${n} מילים <small>(מינימום ${GROUP_MIN})</small></div>`;
}
function updateBuilderCounts(){
 $("gbCntL").textContent=$("gbLeft").children.length;
 $("gbCntR").textContent=$("gbRight").children.length;
 $("gbSum").outerHTML=builderSumHTML();
}
function drawColumns(){   // both columns, keeping their scroll position
 const l=$("gbLeft"), r=$("gbRight"), sl=l.scrollTop, sr=r.scrollTop;
 l.innerHTML=leftWords().map(w=>bCard(w,false)).join("");
 r.innerHTML=rightWords().map(w=>bCard(w,true)).join("");
 l.scrollTop=sl; r.scrollTop=sr; updateBuilderCounts();
}
function drawLeft(){   // search or category changed: only the left column, from the top
 const l=$("gbLeft");
 l.innerHTML=leftWords().map(w=>bCard(w,false)).join(""); l.scrollTop=0; updateBuilderCounts();
}
// the word card itself is moved (never a redraw), so nothing scrolls or jumps
function toggleWord(name){
 const w=words.find(x=>x.w===name); if(!w) return;
 const snap=new Set(builder.picked);
 const chosen=!builder.picked.has(name);
 chosen?builder.picked.add(name):builder.picked.delete(name);
 const old=[...document.querySelectorAll("#gbLeft .gbw,#gbRight .gbw")].find(c=>c.dataset.w===name);
 if(old) old.remove();
 const target=chosen?$("gbRight"):(leftWords().includes(w)?$("gbLeft"):null);   // a word that does not match the search/category does not show on the left
 if(target){
  const t=document.createElement("div"); t.innerHTML=bCard(w,chosen);
  const el=t.firstChild, next=[...target.children].find(c=>c.dataset.w.localeCompare(name)>0);   // keeps A-Z order
  target.insertBefore(el,next||null); el.classList.add("flash");
 }
 updateBuilderCounts();
 showUndo(chosen?`${name} נוספה לקבוצה`:`${name} הוסרה מהקבוצה`,snap);
}
// ---- undo: one level. A snapshot of the chosen words is kept for a few seconds after every move ----
let undoSnap=null, undoTimer=null;
function dropUndo(){ clearTimeout(undoTimer); undoSnap=null; document.querySelectorAll(".undotoast").forEach(x=>x.remove()); }
function showUndo(msg,snap){
 dropUndo(); undoSnap=snap;
 const d=document.createElement("div"); d.className="undotoast";
 d.innerHTML=`<span>${esc(msg)}</span><button type="button" id="gbUndo">ביטול</button>`;
 d.querySelector("button").onclick=()=>{ if(builder&&undoSnap){ builder.picked=new Set(undoSnap); drawColumns(); } dropUndo(); };
 document.body.appendChild(d);
 undoTimer=setTimeout(dropUndo,4000);
}
function builderHTML(){
 return `<details class="grp building" id="grpBox"${grpOpenAttr()}><summary><b>${wqIcon("target",20)}${group?"עריכת הקבוצה":"קבוצה חדשה"}</b></summary>
 <label class="lbl">שם הקבוצה</label><input id="gbName" maxlength="30" placeholder="למשל: מילים של השבוע" value="${esc(builder.name)}">
 <label class="lbl">חיפוש</label><div class="srch">${wqIcon("search",20)}<input id="gbSearch" type="search" placeholder="אנגלית או עברית" value="${esc(builder.q)}" autocapitalize="none" autocorrect="off" aria-label="חיפוש מילה"></div>
 <label class="lbl">הצגה ברשימה</label><select id="gbCat">${BUILD_CATS.map(([k,t])=>`<option value="${k}"${builder.cat===k?" selected":""}>${t}</option>`).join("")}</select>
 ${builderSumHTML()}
 <div class="gbquick"><button type="button" id="gbAll">הוספת הכל</button><button type="button" id="gbClear">ניקוי הבחירה</button></div>
 <div class="gbcols">
  <div class="gbcol on"><h5><span><span class="mk" aria-hidden="true">✓</span> נבחרו</span><span id="gbCntR">${rightWords().length}</span></h5><div class="gbbody" id="gbRight">${rightWords().map(w=>bCard(w,true)).join("")}</div></div>
  <div class="gbcol"><h5><span>לא נבחרו</span><span id="gbCntL">${leftWords().length}</span></h5><div class="gbbody" id="gbLeft">${leftWords().map(w=>bCard(w,false)).join("")}</div></div>
 </div>
 <div class="tools"><button class="wide primary" id="gbSave">${wqIcon("save",20)}שמירת הקבוצה</button><button class="wide" id="gbCancel">ביטול</button></div></details>`;
}
function groupClick(e){
 const t=id=>e.target.closest(id);
 if(t("[data-grpnew]")){ setGrpOpen(true); builder={name:"קבוצה 1",cat:"all",q:"",picked:new Set()}; drawCustom(); return true; }
 if(t("[data-grpedit]")){ setGrpOpen(true); builder={name:group.name,cat:"all",q:"",picked:new Set(groupWords().map(w=>w.w))}; drawCustom(); return true; }
 if(t("[data-grpend]")){
  if(confirm(`לסיים את הקבוצה "${group.name}"? ההתקדמות נשמרת.`)){ group=null; saveGroup(); drawCustom(); }
  return true;
 }
 if(t("#gbAll")&&builder){
  const shown=leftWords(); if(!shown.length) return true;
  const snap=new Set(builder.picked); shown.forEach(w=>builder.picked.add(w.w)); drawColumns();
  showUndo(`${shown.length} מילים נוספו לקבוצה`,snap); return true;
 }
 if(t("#gbClear")&&builder){
  if(!builder.picked.size) return true;
  const snap=new Set(builder.picked); builder.picked.clear(); drawColumns();
  showUndo("הבחירה נוקתה",snap); return true;
 }
 const dn=t("[data-grpdone]");
 if(dn){ const w=allWords.find(x=>x.w===dn.dataset.grpdone); if(w&&hideWord(w)) drawCustom(); return true; }   // hideWord also takes it out of the group
 const card=t(".gbw"); if(card&&builder){ toggleWord(card.dataset.w); return true; }
 if(t("#gbCancel")){ dropUndo(); builder=null; drawCustom(); return true; }
 if(t("#gbSave")){
  const name=builder.name.trim();
  if(!name){ toast("צריך לתת שם לקבוצה"); return true; }
  if(builder.picked.size<GROUP_MIN){ toast(`צריך לבחור לפחות ${GROUP_MIN} מילים`); return true; }
  dropUndo(); group={name:name.slice(0,30),words:[...builder.picked]}; saveGroup(); builder=null; drawCustom(); toast("הקבוצה נשמרה ✓");
  return true;
 }
 return false;
}
function groupInput(e){
 if(!builder) return;
 if(e.target.id==="gbName") builder.name=e.target.value;
 if(e.target.id==="gbSearch"){ builder.q=e.target.value; drawLeft(); }
}
function groupChange(e){
 if(!builder) return false;
 if(e.target.id==="gbCat"){ builder.cat=e.target.value; drawLeft(); return true; }
 return false;
}
function statLine(w){
 const t=wstat(w);
 if(!t.n) return `<div class="st2 ctr"><span>חדשה — עוד לא תורגלה</span></div>`;
 const dots=Array.from({length:WINDOW},(_,i)=>t.a[i]?`<i class="d ${t.a[i][0]?"ok":"no"}"></i>`:`<i class="d"></i>`).join("");
 let label;
 if(t.pct===null){
  const left=WINDOW-t.n;
  label=`<div class="st2 ctr lbl"><span>תרגלת ${t.n} מתוך ${WINDOW} · עוד ${left===1?"תרגול אחד":left+" תרגולים"} ונדע כמה המילה חזקה</span></div>`;   // one line: both parts, a small bullet between them
 }else{
  const lvl=t.pct>=80?"s":t.pct>=50?"k":"n";   // meter fill: sage = strong, rose = middle, rose-deep = low (colors live in style.css); the number itself is ink
  label=`<div class="st2 ctr lbl"><span class="pm"><b>${t.pct}%</b><span class="pmeter" role="img" aria-label="${t.pct}%"><i class="${lvl}" style="width:${t.pct}%"></i></span></span>${t.capped?`<span>(עד 90%: צריך הצלחות ב-${DAYS_FOR_100} ימים שונים)</span>`:""}${t.mastered?`<span class="rec">${wqIcon("hint",20)}אפשר להסיר</span>`:""}</div>`;
 }
 const tt=S.totals[w.w]||{s:0,m:0,h:0};
 return `<div class="st2 ctr"><span class="dots" dir="ltr">${dots}</span></div>${label}
 <div class="st2 ctr tot"><span class="g"><span class="mk" aria-hidden="true">✓</span> הצלחות: ${tt.s}</span><span class="r"><span class="mk" aria-hidden="true">✕</span> טעויות: ${tt.m}</span><span class="y">${wqIcon("hint",20)}עזרות: ${tt.h}</span></div>`;
}
function drawCustom(){
 const gone=allWords.filter(w=>hidden.has(w.w)).sort(alpha);
 const cnt={all:words.length,new:0,weak:0,strong:0}; words.forEach(w=>cnt[category(w)]++);
 const hasGroup=!!group&&groupWords().length>0;
 if(!FILTERS.includes(filt)) filt="all";
 const act=filt==="strong"?words.filter(w=>category(w)==="strong").sort((a,b)=>val(b)-val(a))
  :filt==="weak"?words.filter(w=>category(w)==="weak").sort((a,b)=>val(a)-val(b))
  :filt==="new"?words.filter(w=>category(w)==="new").sort(alpha)
  :[...words].sort(alpha);
 const withPct=words.map(wstat).filter(t=>t.pct!==null);
 const avg=withPct.length?Math.round(withPct.reduce((x,t)=>x+t.pct,0)/withPct.length):null;
// a removed word (round 3): line 1 = the two toggles (sentences, explanation: both ALWAYS shown; one with nothing in it says (0) and cannot be opened),
// line 2 = three icon buttons: return, delete for good, sound. The two lines and the word with its translation are centered (style.css: .wc.gone).
const removedBtns=w=>`<button data-restore="${esc(w.w)}" aria-label="החזרה" title="החזרה">${wqIcon("undo",20)}</button><button class="del" data-delword="${esc(w.w)}" aria-label="מחיקה לצמיתות" title="מחיקה לצמיתות">${wqIcon("trash",20)}</button><button data-say="${esc(w.w)}" aria-label="השמעה" title="השמעה">${wqIcon("sound",20)}</button>`;
const mainBtns=w=>`<button data-edit="${esc(w.w)}" aria-label="עריכת משמעות ומשפטים" title="עריכה">${wqIcon("pencil",20)}</button><button class="ok" data-hide="${esc(w.w)}" aria-label="מכירים טוב" title="מכירים טוב">✓</button><button data-copy="${esc(w.w)}" aria-label="העתקת מילה" title="העתקה">${copyIcon}</button><button class="del" data-delword="${esc(w.w)}" aria-label="מחיקה לצמיתות" title="מחיקה לצמיתות">${wqIcon("trash",20)}</button>`;
const row=(w,acts,extra,cls)=>{ const g=group&&group.words.includes(w.w); return `<li class="wc${g?" ingrp":""}${cls?" "+cls:""}"><div class="wc-top"><b dir="ltr">${esc(w.w)}</b><span class="wc-he">${esc(w.he)}</span></div>${extra||""}<div class="wc-acts">${acts}</div></li>`; };
 const groupSection=()=>{
  if(!hasGroup) return `<div class="grp empty"><button class="next" data-grpnew>${wqIcon("target",20)}בניית קבוצה</button><p class="tip">בוחרים מילים, נותנים שם, ומשחקים רק בהן.</p></div>`;
  const gw=groupWords().sort(alpha), n={strong:0,weak:0,new:0}; gw.forEach(w=>n[category(w)]++);
  const story=window.wqStory?window.wqStory.groupHtml(gw.map(w=>w.w)):{button:"",form:""};   // the story button (first in the tool row) and, when open, its inline form (story.js)
  const done=w=>`<button type="button" class="wide" data-grpdone="${esc(w.w)}">✓ סיימתי ללמוד</button>`;
  return `<details class="grp card2" id="grpBox"${grpOpenAttr()}><summary>
   <div class="gtop"><b>${wqIcon("target",20)}${esc(group.name)}</b><span class="grpsum">${gw.length} מילים · ${n.strong} חזקות</span></div>
   <div class="gprog" role="img" aria-label="התקדמות הקבוצה"><i class="s" data-n="${n.strong}" style="flex:${n.strong} 1 0"></i><i class="k" data-n="${n.weak}" style="flex:${n.weak} 1 0"></i><i class="n" data-n="${n.new}" style="flex:${n.new} 1 0"></i></div>
   <div class="gleg"><span><b class="s"></b>חזקות ${n.strong}</span><span><b class="k"></b>חלשות ${n.weak}</span><span><b class="n"></b>חדשות ${n.new}</span></div>
  </summary>
  ${n.strong===gw.length?`<div class="win"><span class="mk" aria-hidden="true">✓</span> כל המילים חזקות! אפשר לסיים ולבנות קבוצה חדשה.</div>`:""}
  <ul class="cl grpl">${gw.map(w=>row(w,done(w),(category(w)==="strong"?`<div class="st2"><span class="badge"><span class="mk" aria-hidden="true">✓</span> חזקה</span></div>`:"")+statLine(w)+exLine(w))).join("")}</ul>
  <div class="tools">${story.button}<button data-grpedit>${wqIcon("pencil",20)}עריכת הקבוצה</button><button data-grpend>סיום קבוצה</button></div>${story.form}</details>`;
 };
 const exLine=(w,gone)=>{   // gone: a removed word: both toggles always, an empty one is (0) and disabled, no speaker here (it is in the button line)
  const bits=[];
  if(w.exs.length) bits.push(`<button class="extoggle" data-extoggle="${esc(w.w)}" aria-expanded="${openEx.has(w.w)}">${wqIcon("file-text",20)}משפטים (${w.exs.length}) ${openEx.has(w.w)?"▴":"▾"}</button>`);
  else if(gone) bits.push(`<button class="extoggle" disabled aria-disabled="true">${wqIcon("file-text",20)}משפטים (0)</button>`);
  if(w.m) bits.push(`<button class="extoggle" data-mtoggle="${esc(w.w)}" aria-expanded="${openM.has(w.w)}">${wqIcon("message-square",20)}הסבר ${openM.has(w.w)?"▴":"▾"}</button>`);
  else if(gone) bits.push(`<button class="extoggle" disabled aria-disabled="true">${wqIcon("message-square",20)}הסבר (0)</button>`);
  if(!gone) bits.push(`<button class="extoggle wc-say" data-say="${esc(w.w)}" aria-label="השמעה" title="השמעה">${wqIcon("sound",20)}</button>`);   // next to the toggles, so the title line has room for the translation
  let h=`<div class="togs">${bits.join("")}</div>`+(!gone&&!w.exs.length&&!w.m&&w.custom?`<div class="st2 ex-line"><span class="sent">אין עדיין משפט</span></div>`:"");
  if(w.m&&openM.has(w.w)) h+=`<div class="st2 ex-line mtxt"><span class="sent">${esc(w.m)}</span></div>`;
  if(openEx.has(w.w)) h+=w.exs.map(x=>`<div class="st2 ex-line"><span class="sent">${esc(x)}</span><button data-copy="${esc(x)}" aria-label="העתקת משפט">${copyIcon}</button></div>`).join("");
  return h;
 };
 const editBox=w=>`<div class="editbox"><label>מילה ותרגום</label>
  <div class="wr"><div class="fld l"><input class="fi" id="edW" dir="ltr" value="${esc(w.w)}" placeholder="English" autocapitalize="none" autocomplete="off" spellcheck="false">${clr}</div><div class="fld"><input class="fi" id="edHe" value="${esc(w.he)}" placeholder="תרגום">${clr}</div></div>
  <label>הסבר מורחב</label><div class="fld"><textarea class="fi" id="edM" rows="2" placeholder="הסבר מורחב (לא חובה)">${esc(w.m||"")}</textarea>${clr}</div>
  <label>משפטים באנגלית</label>${sentList(w.exs)}
  <div class="tools"><button class="wide primary" data-edsave="${esc(w.w)}">${wqIcon("save",20)}שמירה</button><button class="wide" data-edcancel>ביטול</button></div></div>`;
 const rec=words.filter(w=>wstat(w).mastered);
 const fb=(k,t,n)=>`<button data-filter="${k}" class="${filt===k?"on":""}">${t} (${n})</button>`;
 const sv0=store.get("wqScopeSharedValue","all"), shared=isShared();
 const shCur=!SCOPES.includes(sv0)||sv0==="missed"||(sv0==="group"&&!hasGroup)?"all":sv0;
 const sharedBox=`<div class="sharedbox"><label class="chk"><input type="checkbox" id="shChk"${shared?" checked":""}> בחירה אחת לכל המשחקים</label>
  <select id="shSel"${shared?"":" disabled"} aria-label="הבחירה המשותפת">${SCOPES.filter(s=>s!=="missed"&&(s!=="group"||hasGroup)).map(s=>`<option value="${s}"${s===shCur?" selected":""}>${scopeLabel(s,"words")}</option>`).join("")}</select>
  <p class="tip">${shared?"הבחירה הזו חלה על כל המשחקים.":"כבוי: לכל משחק בחירה משלו."}</p></div>`;
 $("awList").innerHTML=`${builder?builderHTML():groupSection()}
 <h4>${filt==="removed"?`מילים שהוסרו (${gone.length})`:`המילים במשחקים (${words.length})`}</h4>
 <p class="sub">חדשה: עוד לא תורגלה. חלשה: מתחת ל-80%, או עוד בלי אחוז. חזקה: 80% ומעלה.</p>
 <p class="sub">האחוז לפי ${WINDOW} הניסיונות האחרונים בתשבץ ובחידון. רמז או חשיפת מילה נחשבים כטעות.</p>
 <div class="sum">${cnt.new} חדשות · ${cnt.weak} חלשות · ${cnt.strong} חזקות${avg===null?"":` · ממוצע ${avg}%`}${rec.length?` · ${wqIcon("hint",20)}${rec.length} מומלצות להסרה`:""}</div>
 ${rec.length?`<div class="recl">מומלצות להסרה: ${rec.map(w=>`<b dir="ltr">${esc(w.w)}</b>`).join(" · ")}</div><button class="next recbtn" data-removerec>${wqIcon("hint",20)}הסרת ${rec.length} המילים המומלצות</button>`:""}
 ${sharedBox}
 <div class="tools sorts">${fb("all","הכל",cnt.all)}${fb("new","חדשות",cnt.new)}${fb("weak","חלשות",cnt.weak)}${fb("strong","חזקות",cnt.strong)}${fb("removed","מילים שהוסרו",gone.length)}</div>
 ${(filt==="removed"?gone.length:act.length)?"":`<p class="sub">${filt==="removed"?"אין מילים שהוסרו.":"אין מילים בקטגוריה הזו."}</p>`}
 <ul class="cl" id="awMain">${filt==="removed"?gone.map(w=>row(w,removedBtns(w),exLine(w,true),"gone")).join(""):act.map(w=>row(w,mainBtns(w),editing===w.w?editBox(w):statLine(w)+exLine(w))).join("")}</ul>`;
 growAll();
}

// the status line under the picture: a plain line, a success box (ok) or an error box (err); the state is always in the words too
function setSt(text,kind){
 const el=$("awSt"); el.className="st"+(kind?" "+kind:"");
 if(kind==="ok") el.innerHTML=wqIcon("check",20)+"<span>"+esc(text)+"</span>"; else el.textContent=text;
}
async function onImage(file){
 if(!file) return;
 $("awPv").src=URL.createObjectURL(file); $("awPv").style.display="block";
 setSt("טוענים מנוע זיהוי (בפעם הראשונה לוקח כמה שניות)…");
 try{
  await loadTesseract();
  const worker=await Tesseract.createWorker(["eng","heb"],1,{
   logger:m=>{ if(m.status==="recognizing text") setSt(`קוראים את התמונה… ${Math.round(m.progress*100)}%`); }
  });
  const {data}=await worker.recognize(file);
  await worker.terminate();
  const found=parseText(data.text);
  if(!found.length){ setSt("לא זיהיתי מילים. אפשר להוסיף ידנית.","err"); return; }
  rows=rows.filter(r=>r.en||r.he).concat(found);
  setSt(`זוהו ${found.length} שורות. כדאי לבדוק ולתקן, הזיהוי לא תמיד מדויק.`);
  drawRows();
 }catch(e){
  setSt("לא הצלחתי לקרוא את התמונה (צריך אינטרנט). אפשר להוסיף ידנית.","err");
 }
}

// a row nobody typed in is thrown away (when you come back to the tab, or when you save), so ＋ always opens exactly one fresh row
const emptyRow=r=>!(r.en||"").trim()&&!(r.he||"").trim()&&!(r.m||"").trim()&&!(r.exs||[]).some(x=>String(x).trim());
function add(){
 let added=0, skipped=0; const keep=[];
 for(const r of rows){
  if(emptyRow(r)) continue;
  const en=r.en.trim().toLowerCase(), he=r.he.trim();
  if(!en||!he||!/[a-z]/.test(en)||allWords.some(w=>w.w===en)){ skipped++; keep.push(r); continue; }
  const exs=[...new Set((r.exs||[]).map(x=>String(x).replace(/\s+/g," ").trim()).filter(Boolean))], ex=exs[0]||"", w={w:en,he,m:(r.m||"").trim(),ex,exs,custom:1}; allWords.push(w); added++;
 }
 rows=keep; saveCustom(); applyHidden(); renderStats();
 drawRows(); drawCustom();
 if($("awSave").hidden&&document.activeElement===document.body){ const b=$("awRow"); if(b) b.focus({preventScroll:true}); }   // the save button just disappeared: the focus goes to the add button
 if(added) setSt(`נוספו ${added} מילים!${skipped?` (${skipped} שורות דולגו: חסר תרגום או מילה קיימת)`:""}`,"ok");
 else setSt("לא נוספו מילים. בכל שורה צריך מילה באנגלית ותרגום.","err");
 if(added) celebrate(`נוספו ${added} מילים!`);
}

// ---- Settings: a full-screen sheet opened by the gear button in the header (#stgBtn). It holds three boxes that used to be in the Words tab:
//      sound and pronunciation (the voice), backup and transfer (backup.js: backupBoxHtml + wireBackupBox), back to default. Every id and behavior is the same as before.
//      It is a sheet, not a tab: the game underneath stays as it is. After a restore or merge, backup.js reloads the page and starts on the Words tab once (wqStartOnce).
function fillVoices(){
 const sel=$("vSel"); if(!sel) return;
 const cur=store.get("wqVoice","");
 sel.innerHTML=`<option value="">אוטומטי (הקול הטוב ביותר)</option>`+sortedVoices().map(v=>`<option value="${esc(v.voiceURI)}"${v.voiceURI===cur?" selected":""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("");
 const pv=pickVoice(); $("vNow").textContent=pv?`הקול הנוכחי: ${pv.name}`:"לא נמצאו קולות באנגלית במכשיר";
}
function markRate(){ document.querySelectorAll("[data-rate]").forEach(b=>b.classList.toggle("on",+b.dataset.rate===getRate())); }
const TRY_TEXT="She picked a daisy in the garden.";
// round 5: only when the app wrote down errors (common.js wqErrors): how many, a button to copy them (to send them), a button to clear them
function errorsBoxHtml(){
 const n=wqErrors.list().length; if(!n) return "";
 return `<section class="vbox errbox"><h4>${wqIcon("alert",20)}שגיאות באפליקציה</h4>
  <p class="tip">נשמרו ${n} שגיאות. אפשר להעתיק ולשלוח.</p>
  <div class="tools"><button type="button" id="errCopy">העתקה</button><button type="button" id="errClear">ניקוי</button></div></section>`;
}
function settingsHtml(){
 return `<div class="achead"><h3 id="stgT">הגדרות</h3><button type="button" class="acx" id="stgClose" aria-label="סגירה" title="סגירה">${wqIcon("x",20)}</button></div>
 <section class="vbox"><h4>${wqIcon("sound",20)}קול והגייה</h4>
  <div class="st" id="vNow"></div>
  <select id="vSel" aria-label="בחירת קול"></select>
  <div class="tools" id="vRate"><button data-rate="0.7">איטי</button><button data-rate="0.85">רגיל</button><button data-rate="1">מהיר</button></div>
  <div class="tools"><button id="vTry">${wqIcon("sound",20)}בדיקת הקול</button></div>
  <p class="tip">לקול טבעי יותר באייפון: הגדרות ← נגישות ← תוכן מדובר ← קולות ← English, והורדת קול Enhanced או Premium (למשל Ava).</p>
 </section>
 ${backupBoxHtml()}
 ${errorsBoxHtml()}
 <div class="resetbox"><h4>${wqIcon("undo",20)}חזרה לברירת מחדל</h4>
  <p class="tip">זה מוחק הכול ומחזיר את 10 מילות ברירת המחדל. אי אפשר לבטל.</p>
  <button type="button" id="awDefault">${wqIcon("undo",20)}חזרה לברירת מחדל</button></div>`;
}
let stgOnKey=null;
function closeSettings(){
 if(stgOnKey){ document.removeEventListener("keydown",stgOnKey,true); stgOnKey=null; }
 const sh=document.querySelector(".stgsheet"); if(!sh) return;
 sh.remove();
 const b=$("stgBtn"); if(b) b.focus();
}
function openSettings(){
 if(document.querySelector(".stgsheet")) return;
 const d=document.createElement("div"); d.className="bksheet stgsheet";
 d.innerHTML=`<div class="bkpanel" role="dialog" aria-modal="true" aria-labelledby="stgT" tabindex="-1">${settingsHtml()}</div>`;
 document.body.appendChild(d);
 fillVoices(); markRate(); wireBackupBox();
 if($("errCopy")){ $("errCopy").onclick=()=>copyText(wqErrors.text()); $("errClear").onclick=()=>{ wqErrors.clear(); const b=document.querySelector(".stgsheet .errbox"); if(b) b.remove(); toast("נוקה"); }; }
 $("awDefault").onclick=()=>{
  if(confirm("לחזור לברירת המחדל?\nזה מוחק הכול ומחזיר את 10 מילות ברירת המחדל. אי אפשר לבטל.")) resetToDefault();
 };
 $("vSel").onchange=e=>{ store.set("wqVoice",e.target.value); fillVoices(); speak(TRY_TEXT,true); };
 $("vRate").onclick=e=>{ const b=e.target.closest("[data-rate]"); if(!b) return; store.set("wqRate",b.dataset.rate); markRate(); speak(TRY_TEXT,true); };
 $("vTry").onclick=()=>speak(TRY_TEXT,true);
 $("stgClose").onclick=closeSettings;
 // Escape closes Settings, unless a window above it (the backup question, a help window) is open: Escape then closes only that one.
 // The listener is a capturing one, so it looks BEFORE that window's own Escape handler removes it.
 stgOnKey=e=>{ if(e.key==="Escape"&&!document.querySelector(".bksheet:not(.stgsheet),.helpov")) closeSettings(); };
 document.addEventListener("keydown",stgOnKey,true);
 try{ d.firstElementChild.focus(); }catch(x){}
}
try{ speechSynthesis.onvoiceschanged=fillVoices; }catch(e){}   // the list of voices arrives late on some devices; fillVoices does nothing while Settings is closed
{ const b=$("stgBtn"); if(b) b.onclick=openSettings; }

games.addwords={render(c){ rows=rows.filter(r=>!emptyRow(r));
 c.innerHTML=`
 <details class="adder"><summary>${wqIcon("plus",20)}הוספת מילים חדשות</summary>
 <p class="sub">מעלים תמונה של רשימת מילים, או מוסיפים שורה ידנית. התמונה נשארת במכשיר.</p>
 <img class="pv" id="awPv" alt="" style="display:none">
 <div class="st" id="awSt"></div>
 <div id="awRows"></div>
 <hr class="awsep">
 <div class="awbar"><button type="button" id="awUp" aria-label="העלאת תמונה" title="העלאת תמונה">${wqIcon("camera",20)}</button><button type="button" id="awRow" aria-label="הוספת מילה חדשה" title="הוספת מילה חדשה">${wqIcon("plus",20)}</button><button type="button" id="awSave" class="primary" aria-label="שמירה" title="שמירה" hidden>${wqIcon("save",20)}</button><input type="file" accept="image/*" id="awFile" hidden></div>
 </details>
 <div id="awList"></div>`;
 $("awUp").onclick=()=>$("awFile").click();
 $("awFile").onchange=e=>{onImage(e.target.files[0]); e.target.value=""};
 $("awRow").onclick=()=>{rows.push({en:"",he:"",m:"",exs:[""]}); drawRows(); $("awRows").querySelector(".wr:last-child input")?.focus()};
 $("awSave").onclick=add;
 $("awRows").addEventListener("input",e=>{
  const t=e.target, i=t.dataset.i; if(i==null) return;
  if(t.dataset.s!=null){ rows[+i].exs[+t.dataset.s]=t.value; grow(t); } else rows[+i][t.dataset.f]=t.value;
 });
 $("awRows").addEventListener("keydown",sentKeys);
 if(window.wqFill) window.wqFill.wire($("awRows"));
 $("awRows").addEventListener("click",e=>{
  if(clearClick(e)) return;
  const d=e.target.closest("[data-del]"); if(d){ rows.splice(+d.dataset.del,1); drawRows(); return; }
  const a=e.target.closest("[data-addsent]");
  if(a){ const r=rows[+a.dataset.i]; r.exs=(r.exs&&r.exs.length?r.exs:[""]).concat(""); drawRows(); const l=$("awRows").querySelectorAll(`.sin[data-i="${a.dataset.i}"]`); l[l.length-1].focus(); }
 });
 document.querySelector("details.adder").addEventListener("toggle",growAll);   // fields inside a closed section have no height until it opens
 $("awList").addEventListener("click",e=>{
  if(groupClick(e)) return;
  if(clearClick(e)) return;
  const as=e.target.closest("[data-addsent]");
  if(as){ const box=as.closest(".editbox"), vals=[...box.querySelectorAll(".sin")].map(t=>t.value);
   box.querySelector(".slist").innerHTML=[...vals,""].map((t,i,a)=>sentRow(t,"",i===a.length-1?"":null)).join(""); growAll();
   const l=box.querySelectorAll(".sin"); l[l.length-1].focus(); return; }
  const xt=e.target.closest("[data-extoggle]");
  if(xt){ const k=xt.dataset.extoggle; openEx.has(k)?openEx.delete(k):openEx.add(k); drawCustom(); return; }
  const mt=e.target.closest("[data-mtoggle]");
  if(mt){ const k=mt.dataset.mtoggle; openM.has(k)?openM.delete(k):openM.add(k); drawCustom(); return; }
  const ed=e.target.closest("[data-edit]");
  if(ed){ editing=editing===ed.dataset.edit?null:ed.dataset.edit; drawCustom(); return; }
  if(e.target.closest("[data-edcancel]")){ editing=null; drawCustom(); return; }
  const sv=e.target.closest("[data-edsave]");
  if(sv){
   const w=allWords.find(x=>x.w===sv.dataset.edsave); if(!w) return;
   const he=$("edHe").value.trim(); if(!he){ toast("צריך לכתוב משמעות"); return; }
   const oldName=w.w, nw=renameWord(w,$("edW").value); if(!nw) return;   // empty / taken name: the message is shown and the box stays open
   if(nw.w!==oldName&&builder&&builder.picked.has(oldName)){ builder.picked.delete(oldName); builder.picked.add(nw.w); }
   nw.he=he; nw.m=$("edM").value.trim(); setSentences(nw,[...sv.closest(".editbox").querySelectorAll(".sin")].map(t=>t.value.replace(/\s+/g," ")));
   editing=null; renderStats(); drawCustom(); toast("נשמר ✓"); return; }
  const cp=e.target.closest("[data-copy]"); if(cp){ copyText(cp.dataset.copy); return; }
  if(e.target.closest("[data-removerec]")){
   const rec=words.filter(w=>wstat(w).mastered);
   if(confirm(`להסיר ${rec.length} מילים שמכירים היטב מהמשחקים?\n\n${rec.map(w=>w.w).join(", ")}\n\nאפשר להחזיר אותן אחר כך.`)){ for(const w of rec) if(!hideWord(w)) break; drawCustom(); }
   return; }
  const fl=e.target.closest("[data-filter]");
  if(fl){ filt=fl.dataset.filter; store.set("wqFilter",filt); drawCustom(); return; }
  const h=e.target.closest("[data-hide]");
  if(h){ const w=allWords.find(x=>x.w===h.dataset.hide); if(w&&hideWord(w)) drawCustom(); return; }
  const r=e.target.closest("[data-restore]");
  if(r){ restoreWord(r.dataset.restore); drawCustom(); return; }
  const dw=e.target.closest("[data-delword]");
  if(dw){
   const w=allWords.find(x=>x.w===dw.dataset.delword); if(!w) return;
   if(confirm(`למחוק את "${w.w}" לצמיתות?\nגם ההתקדמות והעריכות יימחקו.`)&&deleteWord(w)){
    if(builder) builder.picked.delete(w.w);   // the group builder must not keep a deleted word
    renderStats(); drawCustom(); toast("המילה נמחקה");
   }
   return;
  }
 });
 $("awList").addEventListener("change",e=>{
  if(groupChange(e)) return;
  if(e.target.id==="shChk"){ store.set("wqScopeShared",e.target.checked?"1":"0"); drawCustom(); return; }
  if(e.target.id==="shSel"){ store.set("wqScopeSharedValue",e.target.value); drawCustom(); return; }
 });
 $("awList").addEventListener("input",groupInput);
 if(window.wqStory) window.wqStory.wireGroup($("awList"),()=>groupWords().sort(alpha).map(w=>w.w),drawCustom);   // the group's story button and form (clicks and the typed topic); the form keeps its state in story.js
 $("awList").addEventListener("input",e=>{ if(e.target.classList.contains("sin")) grow(e.target); });
 $("awList").addEventListener("keydown",sentKeys);
 $("awList").addEventListener("toggle",e=>{ if(e.target.id==="grpBox") setGrpOpen(e.target.open); },true);   // "toggle" does not bubble
 document.addEventListener("sentencechanged",()=>{ if($("awList")) drawCustom(); },{once:false});
 drawRows(); drawCustom();
}};
})();
