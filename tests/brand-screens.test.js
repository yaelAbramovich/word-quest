"use strict";
// Brand v2, the screens: does every screen of the app look like the approved reference (brand/screens/quiz-screen.png)?
//   1. The quiz against the reference: brand/screens/quiz-screen.html is rendered in a second page of the SAME browser at 390 x 844 and the
//      app's quiz (a wrong answer chosen, the correct one shown) is measured next to it: geometry and computed styles are read from both
//      pages and compared. Colors come from the kit's tokens file (brand/tokens/colors.css), never retyped here.
//   2. No emoji anywhere (source files, and the text / aria-label / title / placeholder / alt of every scanned screen).
//   3. Icons: window.wqIcon, the names, the markup of every icon, the 8 kit icons equal to the kit's paths, labels of icon-only buttons.
//   4. The other screens follow the same rules (main and secondary buttons, progress bars, word search, crossword, hangman, flashcards,
//      the Words tab, inputs, sheets, no shadow / gradient / opacity trick, only the four kit text colors).
// Plain Node + Playwright through helpers.js. Every check name says in plain English what is proved; a failing check lists the exact
// offenders (selector, text, value). Sections that need an element the app does not have yet FAIL with "the app has no ... yet".
// The file is read top to bottom: settings, token reading, comparison tools, in-page code, the states that are visited, the checks.
const {openApp,check,done,wordNames}=require("./helpers");
const fs=require("fs"), path=require("path");
const ROOT=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const exists=f=>fs.existsSync(path.join(ROOT,f));
const lineAt=(text,i)=>text.slice(0,i).split("\n").length;
const J=x=>x===null||x===undefined?"not found in the page":JSON.stringify(x);

// ---------------------------------------------------------------------------------------------------------------
// Settings you may want to edit
// ---------------------------------------------------------------------------------------------------------------
// Which element of the app plays which role in the quiz screen. The reference has no classes, so it is read by structure; the app is read
// with these selectors. The first one that matches a visible element inside the quiz card (#view) wins. If the app uses another class name,
// add it to the list here (and nowhere else).
const APP={
 chip:[".tag",".qchip",".chip"],                                   // the pill that names the quiz ("חידון · מה פירוש המילה")
 progress:[".progress",".qprogress",".pbar","[role=progressbar]"]   // the progress bar; its fill is its first child element
};
// Opacity may only be a transition: list here {selector:"<selector as printed>", reason:"<why>"} of an element that is allowed to be
// see-through. It starts EMPTY and must stay empty unless the owner agrees. (No opacity tricks to fake a color.)
const OPACITY_OK=[];
// Icon sizes in pixels. The plan names 20 (tabs) and 22 (header and icon buttons); 24 is allowed only where the plan says so (nowhere yet).
const ICON_SIZES=[20,22];
// The text colors a screen may use (plan: "Colored text may only use ink, ink-muted, rose-deep or sage-deep").
const TEXT_COLORS=["ink","ink-muted","rose-deep","sage-deep"];
const REFERENCE="brand/screens/quiz-screen.html";
const TOTAL_STATES_MIN=18;   // the walk below visits 18 states; fewer scanned states means the checks that need them cannot be trusted
const ICON_NAMES=["sound","profile","crossword","search","hangman","quiz","cards","list",   // the kit's own 8 icons
 "sound-off","plus","trash","pencil","undo","save","hint","eye","refresh","arrow-down","arrow-right","play","hourglass","flag","sparkles","camera","upload","download","link","file-text","message-square","check","x","alert","book","target","star","trophy","heart"];
const KIT_ICONS=["sound","profile","crossword","search","hangman","quiz","cards","list"];   // the order of the icons in the reference: 2 header buttons, then the 6 tabs

// ---------------------------------------------------------------------------------------------------------------
// The kit's colors, read from the tokens file
// ---------------------------------------------------------------------------------------------------------------
const KIT_FILE="brand/tokens/colors.css";
const T={};   // "ink" -> "#3A3548"
if(exists(KIT_FILE)) for(const m of read(KIT_FILE).replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/--stw-([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) T[m[1]]=m[2].toUpperCase();
const hexToRgb=h=>{ const n=parseInt(h.replace("#",""),16); return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; };
const C={};   // "ink" -> "rgb(58, 53, 72)" (the way getComputedStyle prints it)
for(const [k,v] of Object.entries(T)) C[k]=hexToRgb(v);
const KIT_COLOR_NAMES=["cream","white","blush","blush-soft","rose","rose-deep","sage","sage-soft","sage-deep","ink","ink-muted","line","track","wrong-border"];
// The word search gives each found word its own color (the owner's decision of 2026-12-17): 7 pastel colors that are NOT kit colors,
// allowed for this one game. The number N of a word is its place in the chip list (N % 7); a found cell and the chip of that word wear WS[N].
const WS=["#C9F2D9","#CFE3FF","#FFD9E6","#FFE9BD","#E2D6FF","#C9F0F2","#E6F0B8"].map(hexToRgb);
const colorName=v=>{ const n=Object.keys(C).find(k=>C[k]===v); const w=WS.indexOf(v); return n?`${n} ${v}`:w>=0?`word-search color ${w} ${v}`:String(v); };

// ---------------------------------------------------------------------------------------------------------------
// Comparison tools (Node side)
// ---------------------------------------------------------------------------------------------------------------
const px=v=>parseFloat(v);
const fmtv=v=>typeof v==="number"?String(Math.round(v*100)/100):JSON.stringify(v);
// Collects the differences found by a check. Names of the two sides are printed in the detail ("app" / "reference" or "app" / "wanted").
function Diff(a="app",b="reference"){
 const out=[];
 return {out,
  eq:(what,got,want)=>{ if(got!==want) out.push(`${what}: ${a} ${fmtv(got)}, ${b} ${fmtv(want)}`); },
  col:(what,got,want)=>{ if(got!==want) out.push(`${what}: ${a} ${colorName(got)}, ${b} ${colorName(want)}`); },
  near:(what,got,want,tol=1)=>{ if(!(Math.abs(got-want)<=tol)) out.push(`${what}: ${a} ${fmtv(got)}, ${b} ${fmtv(want)} (allowed difference ${tol})`); },
  arr:(what,got,want)=>{ if(JSON.stringify(got)!==JSON.stringify(want)) out.push(`${what}: ${a} ${JSON.stringify(got)}, ${b} ${JSON.stringify(want)}`); },
  must:(what,ok,msg)=>{ if(!ok) out.push(`${what}: ${msg}`); },
  // the same comparison for a list of things (tabs, cells): ONE line per group of items that differ in the same way.
  // mode: "eq" exact, "near" within tol, "arr" same list, "col" same color
  each:(what,gots,wants,mode,label,tol=1)=>{
   const show=v=>mode==="col"?colorName(v):mode==="arr"?JSON.stringify(v):fmtv(v), groups=new Map();
   gots.forEach((g,i)=>{ const w=wants[i]; const bad=mode==="near"?!(Math.abs(g-w)<=tol):mode==="arr"?JSON.stringify(g)!==JSON.stringify(w):g!==w; if(!bad) return;
    const k=JSON.stringify([g,w]); if(!groups.has(k)) groups.set(k,{g,w,idx:[]}); groups.get(k).idx.push(label(i)); });
   for(const {g,w,idx} of groups.values()) out.push(`${what} (${idx.join(", ")}): ${a} ${show(g)}, ${b} ${show(w)}${mode==="near"?` (allowed difference ${tol})`:""}`);
  }
 };
}
const side=(o,prop)=>["Top","Right","Bottom","Left"].map(s=>o.cs["border"+s+prop]);
const radii=o=>["TopLeft","TopRight","BottomRight","BottomLeft"].map(c=>o.cs["border"+c+"Radius"]);
const pads=o=>["Top","Right","Bottom","Left"].map(s=>px(o.cs["padding"+s]));
const lineH=o=>o.cs.lineHeight==="normal"?"normal":Math.round(px(o.cs.lineHeight)*100)/100;
const fam=o=>String(o.cs.fontFamily).split(",")[0].replace(/["'\s]/g,"");   // "Rubik"
const align=o=>{ const a=o.cs.textAlign, rtl=o.cs.direction==="rtl"; return a==="start"?(rtl?"right":"left"):a==="end"?(rtl?"left":"right"):a; };
// what a person sees of a border: "none" when it has no width, no style, or the same color as the fill behind it
const seenBorder=o=>{ const w=o.bw||[], st=side(o,"Style"), col=side(o,"Color"); const any=w.some((x,i)=>px(x)>0&&st[i]!=="none"&&col[i]!==o.cs.backgroundColor); return any?`${w.join("/")} ${col.join("/")}`:"none"; };
// a border of the plan: width in px (read at page zoom 2, see __bs.snap), color token name, style
function borderIs(d,label,o,width,color){
 d.arr(`${label} border widths (top, right, bottom, left)`,o.bw,[0,1,2,3].map(()=>width+"px"));
 d.arr(`${label} border colors`,side(o,"Color"),[0,1,2,3].map(()=>C[color]));
 d.arr(`${label} border styles`,side(o,"Style"),[0,1,2,3].map(()=>"solid"));
}
const noBorder=(d,label,o)=>d.must(`${label} border`,seenBorder(o)==="none",`there is a visible border: ${seenBorder(o)}`);
function fontIs(d,label,o,f){
 if(f.fam) d.eq(`${label} font family (first name)`,fam(o),f.fam);
 if(f.weight) d.eq(`${label} font weight`,String(o.cs.fontWeight),String(f.weight));
 if(f.size) d.eq(`${label} font size`,o.cs.fontSize,f.size+"px");
 if(f.color) d.col(`${label} text color`,o.cs.color,C[f.color]);
 if(f.style) d.eq(`${label} font style`,o.cs.fontStyle,f.style);
}

// ---------------------------------------------------------------------------------------------------------------
// In-page helpers (installed before the page's own scripts, in the app page AND in the reference page)
// ---------------------------------------------------------------------------------------------------------------
function installHelpers(){
 const S={};
 S.sel=el=>{ const parts=[]; for(let n=el,d=0;n&&n!==document.body&&d<4;n=n.parentElement,d++){ let s=n.tagName.toLowerCase(); if(n.id) s+="#"+n.id; else if(n.classList.length) s+="."+[...n.classList].slice(0,3).join("."); parts.unshift(s); if(n.id) break; } return parts.join(" > "); };
 S.vis=el=>{ if(!el) return false; const cs=getComputedStyle(el), r=el.getBoundingClientRect(); return cs.display!=="none"&&cs.visibility==="visible"&&r.width>0&&r.height>0; };
 const KEYS=["backgroundColor","color","fontFamily","fontSize","fontWeight","fontStyle","lineHeight","textAlign","direction","display","minHeight","textDecorationLine","opacity","boxShadow","textShadow","filter","backgroundImage",
  "paddingTop","paddingRight","paddingBottom","paddingLeft","borderTopStyle","borderRightStyle","borderBottomStyle","borderLeftStyle","borderTopColor","borderRightColor","borderBottomColor","borderLeftColor",
  "borderTopLeftRadius","borderTopRightRadius","borderBottomRightRadius","borderBottomLeftRadius","outlineStyle","outlineWidth","outlineColor","outlineOffset","stroke","strokeWidth","strokeLinecap","strokeLinejoin","fill","strokeDasharray"];
 // position in PAGE coordinates (so scrolling does not matter) plus the computed values we compare
 S.style=el=>{ if(!el) return null; const cs=getComputedStyle(el), r=el.getBoundingClientRect(), o={tag:el.tagName.toLowerCase(),sel:S.sel(el),text:(el.textContent||"").replace(/\s+/g," ").trim().slice(0,40),disabled:!!el.disabled,
   rect:{l:r.left+scrollX,t:r.top+scrollY,w:r.width,h:r.height,r:r.right+scrollX,b:r.bottom+scrollY},cs:{}}; for(const k of KEYS) o.cs[k]=cs[k]; return o; };
 // Chrome rounds a 1.5px border down to 1px in getComputedStyle (also at device pixel ratio 2); at page zoom 2 it prints 1.5px. So the border
 // widths are read at zoom 2 (the page is put back at once: nothing is drawn in between).
 S.borders=(objs,els)=>{ document.documentElement.style.zoom=2; els.forEach((el,i)=>{ if(!el||!objs[i]) return; const cs=getComputedStyle(el); objs[i].bw=[cs.borderTopWidth,cs.borderRightWidth,cs.borderBottomWidth,cs.borderLeftWidth]; }); document.documentElement.style.zoom=""; };
 S.snap=els=>{ const objs=els.map(S.style); S.borders(objs,els); return objs; };
 // the box of the text a person reads inside an element (not the aria-hidden marks), in page coordinates
 S.ink=el=>{ const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT); let l=1e9,r=-1e9,n=0; for(let x;(x=w.nextNode());){ if(!x.nodeValue.trim()||(x.parentElement&&x.parentElement.closest("[aria-hidden=true]"))) continue; const rg=document.createRange(); rg.selectNodeContents(x); for(const q of rg.getClientRects()){ if(q.width<=0) continue; l=Math.min(l,q.left); r=Math.max(r,q.right); n++; } } return n?{l:l+scrollX,r:r+scrollX}:null; };
 window.__bs=S;
}

// ---------------------------------------------------------------------------------------------------------------
// In-page: read the quiz screen. side "ref" = the reference page (read by structure), side "app" = the real app (read with APP selectors).
// Returns plain data: {found:{role:bool}, logo, btns, tabs, card, chip, ...}; each element is {rect, cs, bw, ...}.
// ---------------------------------------------------------------------------------------------------------------
function collectQuiz(arg){
 const S=window.__bs, R={}, shown=[];
 const markOf=a=>{ const m=a.querySelector("[aria-hidden=true]"); return m?m.textContent.trim():""; };
 if(arg.side==="ref"){
  const root=document.querySelector("body > div"), kids=[...root.children], hdr=kids[0], row0=kids[1], card=kids[2];
  const hb=[...hdr.querySelectorAll("button")], row=card.children[0];
  Object.assign(R,{page:root,logo:hdr.querySelector("img"),btnSound:hb[0],btnProfile:hb[1],tabBar:row0,tabs:[...row0.children],card,main:kids[3],
   chip:row.children[0],counter:row.children[1],progress:card.children[1],word:card.children[2],question:card.children[3]});
  R.fill=R.progress.firstElementChild;
  R.answers=[...card.children].filter(c=>c.tagName==="BUTTON");
  R.ansDefault=R.answers.find(a=>markOf(a)===""); R.ansWrong=R.answers.find(a=>markOf(a)==="✕"); R.ansCorrect=R.answers.find(a=>markOf(a)==="✓");
  R.fb=card.lastElementChild; R.fbTitle=R.fb.children[0]; R.fbSentence=R.fb.children[1];
 } else {
  const card=document.getElementById("view"), firstIn=list=>{ for(const s of list){ const e=[...card.querySelectorAll(s)].find(S.vis); if(e) return e; } return null; };
  const acct=document.getElementById("acct"); if(acct&&acct.hidden){ acct.hidden=false; shown.push(acct); }   // #acct is hidden unless someone is on a Firebase address
  Object.assign(R,{page:document.querySelector(".app"),logo:document.querySelector("header img.wordmark"),btnSound:document.getElementById("mute"),btnProfile:acct,
   tabBar:document.getElementById("tabs"),tabs:[...document.querySelectorAll("#tabs button[data-tab]")],card,main:document.getElementById("next"),
   chip:firstIn(arg.sel.chip),progress:firstIn(arg.sel.progress),word:document.querySelector("#qgame .word"),question:document.querySelector("#qgame .prompt")});
  R.fill=R.progress?R.progress.firstElementChild:null;
  R.counter=firstIn([".qcount"]);   // owner rule of 2026-12-18: no chip any more; the counter x/y sits under the progress bar
  R.wordRow=document.querySelector("#qgame .qwordrow"); R.qsound=document.querySelector("#qgame .qwordrow .sound");   // the word and its voice button on ONE line (meaning game)
  R.answers=[...document.querySelectorAll("#qgame .answer")];
  R.ansDefault=R.answers.find(a=>!a.classList.contains("wrong")&&!a.classList.contains("correct")); R.ansWrong=R.answers.find(a=>a.classList.contains("wrong")); R.ansCorrect=R.answers.find(a=>a.classList.contains("correct"));
  R.fb=document.getElementById("feedback"); R.fbTitle=R.fb?R.fb.firstElementChild:null; R.fbSentence=R.fb?R.fb.querySelector(".example"):null;
 }
 const D={found:{}}, list=[];
 const reg=(el,extra)=>{ if(!el) return null; const o=S.style(el); if(extra) Object.assign(o,extra(el)); list.push([el,o]); return o; };
 const parentW=el=>{ const p=el.parentElement, cs=getComputedStyle(p), r=p.getBoundingClientRect(); return r.width-px(cs.paddingLeft)-px(cs.paddingRight)-px(cs.borderLeftWidth)-px(cs.borderRightWidth); };
 function px(v){ return parseFloat(v); }
 for(const k of ["logo","btnSound","btnProfile","tabBar","card","main","chip","counter","progress","fill","word","question","ansDefault","ansWrong","ansCorrect","fb","fbTitle","fbSentence"]) D.found[k]=!!R[k];
 D.found.tabs6=R.tabs.length===6;
 D.tabCount=R.tabs.length;
 D.logo=reg(R.logo,el=>({alt:el.getAttribute("alt"),src:new URL(el.src,location.href).pathname,loaded:el.complete&&el.naturalWidth>0}));
 for(const k of ["btnSound","btnProfile"]){ D[k]=reg(R[k]); if(D[k]) D[k].icon=reg(R[k].querySelector("svg")); }
 D.tabBar=reg(R.tabBar);
 D.tabs=R.tabs.map(t=>{ const label=[...t.children].find(c=>c.tagName.toLowerCase()!=="svg"&&c.textContent.trim())||t; const o=reg(t,el=>({active:arg.side==="ref"?getComputedStyle(el).backgroundColor===arg.activeBg:el.classList.contains("active")})); o.label=reg(label); o.icon=reg(t.querySelector("svg")); return o; });
 D.card=reg(R.card); D.chip=reg(R.chip); D.counter=reg(R.counter); D.progress=reg(R.progress); D.fill=reg(R.fill); D.word=reg(R.word); D.question=reg(R.question); D.wordRow=reg(R.wordRow); D.qsound=reg(R.qsound);
 const ansExtra=el=>({parentContentW:parentW(el),ink:S.ink(el),mark:null});
 for(const k of ["ansDefault","ansWrong","ansCorrect"]){ D[k]=reg(R[k],ansExtra); if(D[k]){ const m=R[k].querySelector("[aria-hidden=true]"); D[k].mark=m?reg(m):null; } }
 D.answerRects=R.answers.map(a=>S.style(a).rect);
 D.fb=reg(R.fb); D.fbTitle=reg(R.fbTitle); D.fbSentence=reg(R.fbSentence);
 D.main=reg(R.main,el=>({parentContentW:parentW(el),disabled:!!el.disabled}));
 const pg=R.page?getComputedStyle(R.page):null;
 D.page=pg?{bodyBg:getComputedStyle(document.body).backgroundColor,pad:[pg.paddingTop,pg.paddingRight,pg.paddingBottom,pg.paddingLeft].map(px)}:null;
 S.borders(list.map(x=>x[1]),list.map(x=>x[0]));
 shown.forEach(e=>{ e.hidden=true; });
 return D;
}

// ---------------------------------------------------------------------------------------------------------------
// The quiz checks: the same definitions are run on (app, reference) and, as a self-check of this very code, on (reference, reference)
// ---------------------------------------------------------------------------------------------------------------
const WHAT={logo:"header img.wordmark",btnSound:"sound button #mute",btnProfile:"profile button #acct",tabBar:"tab bar #tabs",tabs6:"6 tab buttons (#tabs button[data-tab])",card:"card #view",
 chip:"chip (looked for "+APP.chip.join(", ")+" inside the quiz card)",counter:"counter beside the chip (another child of the chip's row)",progress:"progress bar (looked for "+APP.progress.join(", ")+" inside the quiz card)",fill:"fill inside the progress bar",
 word:"big word #qgame .word",question:"question line #qgame .prompt",ansDefault:"untouched answer button (#qgame .answer with neither .wrong nor .correct)",ansWrong:"chosen wrong answer (#qgame .answer.wrong)",ansCorrect:"correct answer shown (#qgame .answer.correct)",
 fb:"feedback box #feedback",fbTitle:"title inside the feedback box (its first child)",fbSentence:"example sentence inside the feedback box (#feedback .example)",main:"main button #next",page:"page"};
const QUIZ_CHECKS=[];
// appNeeds (optional): the parts the APP must have for this check (the reference always needs `needs`); used where the owner changed the app's quiz on 2026-12-18
const qc=(name,needs,run,appNeeds)=>QUIZ_CHECKS.push({name,needs,run,appNeeds});
// Vertical positions (top / bottom edges) are compared ONLY for: the header (logo, icon buttons), the tab row, the card top, the chip, the progress bar and the
// big word. They are NOT compared for the question line, the answers, the feedback box and the main button: the app adds a pronunciation button, has its
// own text lengths (so its feedback is taller) and the plan allows other things there. Heights, widths, left edges, colors, borders and fonts are compared everywhere.
// Owner rule of 2026-12-18 (UI round 1, item 5): the app's quiz has NO chip and no question line in the meaning game, the counter is "x/y" under the bar, the main button
// (next) is 44 px and sits at the top of the card with the bar and the game buttons, so the bar and the word are no longer at the reference's top. Those checks take
// the `owner` flag (true only for the app) and are written to say what the app must do instead; the reference-against-reference self-checks still run them in full.
qc("quiz screen: the page is cream, with 20 px padding on top and 16 px on the sides (like the reference)",["page"],(a,r,d)=>{
 d.col("page background",a.page.bodyBg,r.page.bodyBg); d.arr("page padding top / right / left",[a.page.pad[0],a.page.pad[1],a.page.pad[3]],[r.page.pad[0],r.page.pad[1],r.page.pad[3]]);
});
qc("quiz screen: the header logo is the kit's wordmark-header.svg, same size and place as in the reference (height 40, width, top, right edge, alt text)",["logo"],(a,r,d)=>{
 d.near("logo height",a.logo.rect.h,r.logo.rect.h); d.near("logo width",a.logo.rect.w,r.logo.rect.w); d.near("logo top",a.logo.rect.t,r.logo.rect.t); d.near("logo right edge",a.logo.rect.r,r.logo.rect.r);
 d.eq("logo alt text",a.logo.alt,r.logo.alt); d.must("logo file",/(^|\/)brand\/logo\/wordmark-header\.svg$/.test(a.logo.src||""),"the image address is "+J(a.logo.src)); d.must("logo image",a.logo.loaded,"the image did not load (naturalWidth is 0)");
});
for(const [key,label] of [["btnSound","sound"],["btnProfile","profile"]]){
 qc(`quiz screen: the ${label} icon button is like the reference (white, 1.5px line border, radius 14, 22 px ink icon) and, by the owner rule of 2026-12-18, 40 x 40 like the header logo, on the logo line`,[key,"logo"],(a,r,d,owner)=>{
  const A=a[key], Rf=r[key];
  // The owner asked for header icon buttons as high as the logo (40). With a third button (settings) the left edges are no longer the reference ones, so for the app the size and the line
  // are checked against the 40 px rule and the logo; the reference-against-reference run (the self-checks of this file) still compares everything with the reference.
  if(owner){ d.near("width",A.rect.w,40,0.5); d.near("height",A.rect.h,40,0.5); d.near("top (the logo line)",A.rect.t,a.logo.rect.t,0.5); }
  else{ d.near("width",A.rect.w,Rf.rect.w); d.near("height",A.rect.h,Rf.rect.h); d.near("left edge",A.rect.l,Rf.rect.l); d.near("top",A.rect.t,Rf.rect.t); }
  d.col("background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("border widths (top, right, bottom, left)",A.bw,Rf.bw); d.arr("border colors",side(A,"Color"),side(Rf,"Color")); d.arr("border styles",side(A,"Style"),side(Rf,"Style")); d.arr("corner radii",radii(A),radii(Rf));
  d.must("icon",!!A.icon,"there is no svg icon inside the button");
  if(A.icon){ d.near("icon width",A.icon.rect.w,Rf.icon.rect.w,0.5); d.near("icon height",A.icon.rect.h,Rf.icon.rect.h,0.5); d.col("icon color (stroke)",A.icon.cs.stroke,Rf.icon.cs.stroke); d.eq("icon stroke width",A.icon.cs.strokeWidth,Rf.icon.cs.strokeWidth); }
 });
}
qc("quiz screen: 6 tabs in one row, each 62 px high, equal width, 6 px apart, same place as the reference",["tabBar","tabs6"],(a,r,d)=>{
 d.near("tab row top",a.tabBar.rect.t,r.tabBar.rect.t); d.near("tab row left edge",a.tabBar.rect.l,r.tabBar.rect.l); d.near("tab row width",a.tabBar.rect.w,r.tabBar.rect.w);
 const lab=i=>"tab "+(i+1), A=a.tabs, Rf=r.tabs;
 d.each("height",A.map(t=>t.rect.h),Rf.map(t=>t.rect.h),"near",lab,0.5); d.each("width",A.map(t=>t.rect.w),Rf.map(t=>t.rect.w),"near",lab); d.each("left edge",A.map(t=>t.rect.l),Rf.map(t=>t.rect.l),"near",lab); d.each("top",A.map(t=>t.rect.t),Rf.map(t=>t.rect.t),"near",lab);
 const gaps=x=>x.tabs.slice(1).map((t,i)=>Math.round((x.tabs[i].rect.l-t.rect.r)*100)/100);   // RTL: tab i+1 is left of tab i
 d.each("gap to the next tab",gaps(a),gaps(r),"near",i=>`tab ${i+1} to ${i+2}`,0.5);
});
qc("quiz screen: the 5 other tabs are white, radius 14, 1.5px line border, label 11px Rubik 500 ink-muted, 20px ink icon (like the reference)",["tabs6"],(a,r,d)=>{
 const ri=r.tabs.findIndex(t=>t.cs.backgroundColor===C.blush), idx=a.tabs.map((t,i)=>i).filter(i=>i!==ri), A=idx.map(i=>a.tabs[i]), Rf=idx.map(i=>r.tabs[i]), lab=i=>"tab "+(idx[i]+1);
 d.each("background",A.map(t=>t.cs.backgroundColor),Rf.map(t=>t.cs.backgroundColor),"col",lab); d.each("corner radii",A.map(radii),Rf.map(radii),"arr",lab); d.each("border widths",A.map(t=>t.bw),Rf.map(t=>t.bw),"arr",lab);
 d.each("border colors",A.map(t=>side(t,"Color")),Rf.map(t=>side(t,"Color")),"arr",lab); d.each("border styles",A.map(t=>side(t,"Style")),Rf.map(t=>side(t,"Style")),"arr",lab);
 d.each("label font family (first name)",A.map(t=>fam(t.label)),Rf.map(t=>fam(t.label)),"eq",lab); d.each("label font size",A.map(t=>t.label.cs.fontSize),Rf.map(t=>t.label.cs.fontSize),"eq",lab);
 d.each("label font weight",A.map(t=>t.label.cs.fontWeight),Rf.map(t=>t.label.cs.fontWeight),"eq",lab); d.each("label color",A.map(t=>t.label.cs.color),Rf.map(t=>t.label.cs.color),"col",lab);
 const noIcon=idx.filter((i,k)=>!A[k].icon).map(i=>"tab "+(i+1)); if(noIcon.length) d.out.push(`icon (${noIcon.join(", ")}): there is no svg icon above the label`);
 const withIcon=A.map((t,k)=>k).filter(k=>A[k].icon), ilab=k=>lab(withIcon[k]);
 d.each("icon width",withIcon.map(k=>A[k].icon.rect.w),withIcon.map(k=>Rf[k].icon.rect.w),"near",ilab,0.5); d.each("icon height",withIcon.map(k=>A[k].icon.rect.h),withIcon.map(k=>Rf[k].icon.rect.h),"near",ilab,0.5);
 d.each("icon color (stroke)",withIcon.map(k=>A[k].icon.cs.stroke),withIcon.map(k=>Rf[k].icon.cs.stroke),"col",ilab);
});
qc("quiz screen: the active tab (quiz) has the blush fill, no visible border, label in ink at weight 600 (like the reference)",["tabs6"],(a,r,d)=>{
 const ri=r.tabs.findIndex(t=>t.cs.backgroundColor===C.blush), ai=a.tabs.findIndex(t=>t.active);
 d.eq("index of the active tab (0 = first from the right)",ai,ri);
 const A=a.tabs[ri], Rf=r.tabs[ri];
 d.col("active tab background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("active tab corner radii",radii(A),radii(Rf)); d.eq("visible border of the active tab",seenBorder(A),"none");
 d.eq("label font weight",A.label.cs.fontWeight,Rf.label.cs.fontWeight); d.eq("label font size",A.label.cs.fontSize,Rf.label.cs.fontSize); d.col("label color",A.label.cs.color,Rf.label.cs.color);
 if(A.icon) d.col("icon color (stroke)",A.icon.cs.stroke,Rf.icon.cs.stroke); else d.must("icon",false,"there is no svg icon above the label");
});
qc("quiz screen: the card is white, radius 24, 1px track border, padding 20 / 18, same left edge, width and top as the reference",["card"],(a,r,d)=>{
 const A=a.card, Rf=r.card;
 d.near("left edge",A.rect.l,Rf.rect.l); d.near("width",A.rect.w,Rf.rect.w); d.near("top",A.rect.t,Rf.rect.t);
 d.col("background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("corner radii",radii(A),radii(Rf)); d.arr("border widths",A.bw,Rf.bw); d.arr("border colors",side(A,"Color"),side(Rf,"Color")); d.arr("border styles",side(A,"Style"),side(Rf,"Style"));
 d.arr("padding (top, right, bottom, left)",pads(A),pads(Rf));
});
qc("quiz screen: the chip is a blush-soft pill, 13px ink text at weight 500, padding 5 / 12, same height and place as the reference (the app has NO chip any more: owner rule of 2026-12-18, item 5)",["chip"],(a,r,d,owner)=>{
 if(owner){ d.must("no chip",!a.found.chip,"the quiz still shows a chip: "+J(a.chip&&a.chip.text)); return; }
 const A=a.chip, Rf=r.chip;
 d.near("height",A.rect.h,Rf.rect.h); d.near("top",A.rect.t,Rf.rect.t); d.near("right edge",A.rect.r,Rf.rect.r);
 d.col("background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("corner radii",radii(A),radii(Rf)); d.arr("padding (top, right, bottom, left)",pads(A),pads(Rf));
 d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.eq("font weight",A.cs.fontWeight,Rf.cs.fontWeight); d.col("text color",A.cs.color,Rf.cs.color); d.eq("font family (first name)",fam(A),fam(Rf));
},[]);
qc("quiz screen: the counter is 13px ink-muted; in the reference it sits beside the chip at the opposite end of the row; in the app (owner rule of 2026-12-18) it reads x/y, right under the progress bar and centered",["counter"],(a,r,d,owner)=>{
 const A=a.counter, Rf=r.counter;
 d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.col("text color",A.cs.color,Rf.cs.color);
 if(owner){
  d.must("counter text (x/y)",/^\d+\/10$/.test(A.text),`the counter says ${J(A.text)}`);
  const P=a.progress; d.must("progress bar",!!P,"no progress bar");
  if(P){ d.must("the counter is right under the bar",A.rect.t>=P.rect.b-0.5&&A.rect.t-P.rect.b<=16,`bar bottom ${Math.round(P.rect.b)}, counter top ${Math.round(A.rect.t)}`); d.near("horizontal center compared with the bar",(A.rect.l+A.rect.r)/2,(P.rect.l+P.rect.r)/2,2); }
 } else d.near("left edge",A.rect.l,Rf.rect.l);
},["counter","progress"]);
qc("quiz screen: the progress bar is 6 px high, a pill, track-colored with a rose fill, same width and left edge as the reference (same top in the reference only: in the app the next button, the bar and the game buttons are above it, owner rule of 2026-12-18)",["progress","fill"],(a,r,d,owner)=>{
 const A=a.progress, Rf=r.progress;
 d.near("bar height",A.rect.h,Rf.rect.h,0.5); d.near("bar width",A.rect.w,Rf.rect.w); d.near("bar left edge",A.rect.l,Rf.rect.l); if(!owner) d.near("bar top",A.rect.t,Rf.rect.t);
 d.col("bar background (track)",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("bar corner radii",radii(A),radii(Rf));
 d.near("fill height",a.fill.rect.h,r.fill.rect.h,0.5); d.col("fill color (rose)",a.fill.cs.backgroundColor,r.fill.cs.backgroundColor); d.arr("fill corner radii",radii(a.fill),radii(r.fill));
});
qc("quiz screen: the big word is Fredoka 600, 44px, ink, left to right, same height as the reference, centered (in the app the word and its voice button next to it are centered together; the top is the reference's only: the controls are above the card now, owner rule of 2026-12-18)",["word"],(a,r,d,owner)=>{
 const A=a.word, Rf=r.word, card=a.card, cr=r.card;
 d.eq("font family (first name)",fam(A),"Fredoka"); d.eq("font weight",A.cs.fontWeight,Rf.cs.fontWeight); d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.col("text color",A.cs.color,Rf.cs.color);
 d.must("line height",lineH(A)!=="normal"&&Math.abs(lineH(A)-lineH(Rf))<=0.5,`app ${lineH(A)}${lineH(A)==="normal"?"":"px"}, reference ${lineH(Rf)}px (allowed difference 0.5)`); d.eq("text direction",A.cs.direction,Rf.cs.direction); d.eq("text alignment",align(A),align(Rf));
 d.near("height",A.rect.h,Rf.rect.h); if(!owner) d.near("top",A.rect.t,Rf.rect.t);
 if(owner&&a.qsound){   // the voice button is NEXT TO the word (on its left, same line): the pair is centered, not the word alone
  const S=a.qsound; d.must("the voice button is on the left of the word on the same line",S.rect.r<=A.rect.l+2&&Math.abs((S.rect.t+S.rect.b)/2-(A.rect.t+A.rect.b)/2)<=4,`button ${Math.round(S.rect.l)}-${Math.round(S.rect.r)}, word ${Math.round(A.rect.l)}-${Math.round(A.rect.r)}`);
  d.near("horizontal center of the word and its voice button together, relative to the card",(Math.min(A.rect.l,S.rect.l)+Math.max(A.rect.r,S.rect.r))/2-(card.rect.l+card.rect.r)/2,(Rf.rect.l+Rf.rect.r)/2-(cr.rect.l+cr.rect.r)/2,2);
 } else d.near("horizontal center relative to the card",(A.rect.l+A.rect.r)/2-(card.rect.l+card.rect.r)/2,(Rf.rect.l+Rf.rect.r)/2-(cr.rect.l+cr.rect.r)/2);
});
qc("quiz screen: the question line is Rubik 500, 17px, ink-muted, centered (like the reference; the app's meaning game has no question line any more: owner rule of 2026-12-18, item 5, the English word is the question)",["question"],(a,r,d,owner)=>{
 if(owner){ d.must("no instruction line in the meaning game",!a.found.question,"the quiz still shows a question line: "+J(a.question&&a.question.text)); return; }
 const A=a.question, Rf=r.question;
 d.eq("font family (first name)",fam(A),fam(Rf)); d.eq("font weight",A.cs.fontWeight,Rf.cs.fontWeight); d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.col("text color",A.cs.color,Rf.cs.color); d.eq("text alignment",align(A),align(Rf));
},[]);
for(const [key,label,markText,markColor] of [["ansDefault","untouched",null,null],["ansWrong","chosen wrong","✕","rose-deep"],["ansCorrect","correct","✓","sage-deep"]]){
 qc(`quiz screen: the ${label} answer button is like the reference (56 px high, full width, radius 16, 1.5px border and fill of its state, 17px ink text on the right${markText?`, ${markText} mark on the left`:""})`,[key],(a,r,d)=>{
  const A=a[key], Rf=r[key];
  d.near("height",A.rect.h,Rf.rect.h,0.5); d.near("width",A.rect.w,Rf.rect.w); d.near("left edge",A.rect.l,Rf.rect.l); d.near("width compared with its container",A.rect.w,A.parentContentW,1);
  d.col("background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("corner radii",radii(A),radii(Rf)); d.arr("border widths",A.bw,Rf.bw); d.arr("border colors",side(A,"Color"),side(Rf,"Color")); d.arr("border styles",side(A,"Style"),side(Rf,"Style"));
  d.eq("font family (first name)",fam(A),fam(Rf)); d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.eq("font weight",A.cs.fontWeight,Rf.cs.fontWeight); d.col("text color",A.cs.color,Rf.cs.color);
  if(A.ink&&Rf.ink) d.near("gap between the right edge of the button and its text (text on the right)",A.rect.r-A.ink.r,Rf.rect.r-Rf.ink.r); else d.must("answer text",!!A.ink,"no readable text found inside the button");
  if(markText){
   d.must("mark",!!A.mark,`there is no mark element (aria-hidden="true") with ${markText} inside the button`);
   if(A.mark){ d.eq("mark text",A.mark.text,markText); d.col("mark color",A.mark.cs.color,C[markColor]); d.eq("mark font size",A.mark.cs.fontSize,Rf.mark.cs.fontSize); d.near("gap between the left edge of the button and the mark (mark on the left)",A.mark.rect.l-A.rect.l,Rf.mark.rect.l-Rf.rect.l); }
  }
 });
}
qc("quiz screen: the answer buttons are spaced like the reference (14 px between neighbours)",["ansDefault","ansWrong","ansCorrect"],(a,r,d)=>{
 const gaps=x=>x.answerRects.slice(1).map((q,i)=>Math.round((q.t-x.answerRects[i].b)*100)/100), ga=gaps(a), gr=gaps(r);
 d.must("number of answers",ga.length>=2,"fewer than 3 answers"); ga.forEach((g,i)=>d.near(`gap between answer ${i+1} and ${i+2}`,g,gr[0],0.5));
});
qc("quiz screen: the feedback box is cream, radius 16, padding 14 / 16; title Rubik 600 15px ink; sentence 15px italic ink-muted, left to right, left aligned (like the reference)",["fb","fbTitle","fbSentence"],(a,r,d)=>{
 const A=a.fb, Rf=r.fb;
 d.col("box background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("box corner radii",radii(A),radii(Rf)); d.arr("box padding (top, right, bottom, left)",pads(A),pads(Rf)); d.near("box left edge",A.rect.l,Rf.rect.l); d.near("box width",A.rect.w,Rf.rect.w);
 d.eq("title font family (first name)",fam(a.fbTitle),fam(r.fbTitle)); d.eq("title font weight",a.fbTitle.cs.fontWeight,r.fbTitle.cs.fontWeight); d.eq("title font size",a.fbTitle.cs.fontSize,r.fbTitle.cs.fontSize); d.col("title color",a.fbTitle.cs.color,r.fbTitle.cs.color);
 const S1=a.fbSentence, S2=r.fbSentence;
 d.eq("sentence font style",S1.cs.fontStyle,S2.cs.fontStyle); d.eq("sentence font size",S1.cs.fontSize,S2.cs.fontSize); d.col("sentence color",S1.cs.color,S2.cs.color); d.eq("sentence direction",S1.cs.direction,S2.cs.direction); d.eq("sentence alignment",align(S1),align(S2));
});
qc("quiz screen: the main button (next) is blush, 56 px high (44 px in the app: compact, owner rule of 2026-12-18), full width, radius 16, no border, Rubik 600 17px ink (like the reference)",["main"],(a,r,d,owner)=>{
 const A=a.main, Rf=r.main;
 d.near("height",A.rect.h,owner?44:Rf.rect.h,0.5); d.near("width compared with its container (full width)",A.rect.w,A.parentContentW,1); d.col("background",A.cs.backgroundColor,Rf.cs.backgroundColor); d.arr("corner radii",radii(A),radii(Rf));
 d.eq("visible border",seenBorder(A),"none"); d.eq("font family (first name)",fam(A),fam(Rf)); d.eq("font weight",A.cs.fontWeight,Rf.cs.fontWeight); d.eq("font size",A.cs.fontSize,Rf.cs.fontSize); d.col("text color",A.cs.color,Rf.cs.color);
 d.must("enabled",!A.disabled,"the button is disabled after an answer");
});
function runQuizChecks(A,Rf,report,owner){
 for(const c of QUIZ_CHECKS){
  const miss=(owner&&c.appNeeds||c.needs).filter(k=>!(k==="page"?A.page:A.found[k]));
  if(miss.length){ report(c.name,false,"the app has no "+miss.map(k=>WHAT[k]||k).join(" and no ")+" yet"); continue; }
  const d=Diff(); try{ c.run(A,Rf,d,owner); }catch(e){ d.out.push("the comparison could not run: "+e.message); }
  report(c.name,d.out.length===0,capLines(d.out,40).join("\n   "));
 }
}

// ---------------------------------------------------------------------------------------------------------------
// In-page: what every state is scanned for (emoji, icons, labels, shadows, opacity, text colors)
// ---------------------------------------------------------------------------------------------------------------
function scanPage(arg){
 const S=window.__bs, EMOJI=/\p{Extended_Pictographic}/u, allowed=new Set(arg.allowed);
 const out={emoji:[],icons:[],unlabeled:[],effects:[],opacity:[],textColor:[],counts:{elements:0,icons:0,buttons:0,texts:0}};
 const push=(arr,o)=>{ if(arr.length<300) arr.push(o); };
 if(EMOJI.test(document.title)) push(out.emoji,{sel:"document.title",where:"title",text:document.title});
 const seenText=el=>{ let t=""; const walk=n=>{ for(const c of n.childNodes){ if(c.nodeType===3) t+=c.nodeValue; else if(c.nodeType===1&&!c.matches("svg,[aria-hidden=true]")) walk(c); } }; walk(el); return t.replace(/\s+/g," ").trim(); };
 for(const el of document.body.querySelectorAll("*")){
  if(el.closest("script,style,noscript,template")) continue;
  out.counts.elements++;
  const own=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").replace(/\s+/g," ").trim();
  if(EMOJI.test(own)) push(out.emoji,{sel:S.sel(el),where:"text",text:own.slice(0,40)});
  for(const a of ["aria-label","title","placeholder","alt"]){ const v=el.getAttribute(a); if(v&&EMOJI.test(v)) push(out.emoji,{sel:S.sel(el),where:a,text:v.slice(0,40)}); }
  const cs=getComputedStyle(el), r=el.getBoundingClientRect(), shown=cs.display!=="none"&&cs.visibility==="visible"&&r.width>0&&r.height>0;
  if(el.matches("svg.ic")){
   out.counts.icons++;
   push(out.icons,{sel:S.sel(el),shown,width:el.getAttribute("width"),height:el.getAttribute("height"),viewBox:el.getAttribute("viewBox"),fill:el.getAttribute("fill"),stroke:el.getAttribute("stroke"),sw:el.getAttribute("stroke-width"),cap:el.getAttribute("stroke-linecap"),join:el.getAttribute("stroke-linejoin"),aria:el.getAttribute("aria-hidden"),
    csSw:cs.strokeWidth,csFill:cs.fill,csStroke:cs.stroke,color:cs.color,w:r.width,h:r.height});
  }
  if(el.matches("button")){ out.counts.buttons++; if(!/[\p{L}\p{N}]/u.test(seenText(el))&&!(el.getAttribute("aria-label")||"").trim()) push(out.unlabeled,{sel:S.sel(el),text:(el.textContent||"").trim().slice(0,20)}); }
  for(const ps of ["","::before","::after"]){
   const c=ps?getComputedStyle(el,ps):cs; if(ps&&(!c.content||c.content==="none"||c.content==="normal")) continue;
   const bits=[];
   if(c.boxShadow&&c.boxShadow!=="none") bits.push("box-shadow: "+c.boxShadow);
   if(c.textShadow&&c.textShadow!=="none") bits.push("text-shadow: "+c.textShadow);
   if(/drop-shadow/.test(c.filter||"")) bits.push("filter: "+c.filter);
   if(/gradient\(/.test(c.backgroundImage||"")) bits.push("background-image: "+c.backgroundImage.slice(0,60));
   if(bits.length) push(out.effects,{sel:S.sel(el)+ps,what:bits.join("; ")});
  }
  const op=parseFloat(cs.opacity); if(cs.display!=="none"&&op>0&&op<1) push(out.opacity,{sel:S.sel(el),opacity:op});
  const isField=el.matches("input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]):not([type=range]),textarea,select");
  if(shown&&(/\S/.test(own)||isField)){ out.counts.texts++; if(!allowed.has(cs.color)) push(out.textColor,{sel:S.sel(el),text:own.slice(0,30),color:cs.color}); }
 }
 return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Source scan (no browser): emoji in the files of the app
// ---------------------------------------------------------------------------------------------------------------
const EMOJI_RE=/\p{Extended_Pictographic}/u;
function emojiHits(file,text){
 const out=[]; let i=0;
 for(const ch of text){ if(EMOJI_RE.test(ch)) out.push({file,line:lineAt(text,i),ch}); i+=ch.length; }
 return out;
}
const capLines=(lines,max=60)=>lines.length<=max?lines:[...lines.slice(0,max),`... and ${lines.length-max} more lines like these`];
const fmtEmoji=hits=>{ const m=new Map(); for(const h of hits){ const k=h.file+"|"+h.ch; if(!m.has(k)) m.set(k,{file:h.file,ch:h.ch,lines:[]}); m.get(k).lines.push(h.line); } return [...m.values()].map(g=>`${g.file}:${[...new Set(g.lines)].join(",")}  ${g.ch}  (U+${g.ch.codePointAt(0).toString(16).toUpperCase()})`); };

// a part that throws becomes one FAIL line, so one broken part never hides the rest
async function section(title,fn){ try{ await fn(); }catch(e){ check(title+": this part of the test crashed",false,String(e&&e.stack||e)); } }
let app=null, ref=null, lastStep="the start";
const t0=Date.now(), step=t=>{ lastStep=t; console.log(`     > [${Math.round((Date.now()-t0)/1000)}s] ${t}`); };
// hard watchdog: 15 minutes (the machine can be very slow). It names the last step reached.
setTimeout(async()=>{ check("the whole brand-screens test finishes within 15 minutes (no hang)",false,"timed out; the last step reached was: "+lastStep); try{ if(app) await app.close(); }catch(e){} done(); },900000).unref();

(async()=>{
 // =============================================================================================================
 // Tools that can be checked without the app: the kit tokens, the source scan, the comparison code
 // =============================================================================================================
 await section("0 tools",async()=>{
  check("self-check: brand/tokens/colors.css gives the 14 kit colors by name (cream ... wrong-border), so every expected color below comes from the kit file",KIT_COLOR_NAMES.every(n=>T[n]&&C[n]),"missing: "+KIT_COLOR_NAMES.filter(n=>!T[n]).join(", "));
  const s="a🔊b\n✓ ✕ ← ＋ ≈ ▶ ❌ ✔ ⌫ — 5";
  const got=emojiHits("x",s).map(h=>h.ch).join("");
  check("self-check: the emoji scanner finds 🔊 ▶ ❌ ✔ but not the plain marks ✓ ✕ ← ＋ ≈ ⌫ — or digits",got==="🔊▶❌✔",JSON.stringify(got));
 });

 // =============================================================================================================
 // 2a. No emoji in the source files (no browser)
 // =============================================================================================================
 await section("2a emoji in the source",async()=>{
  const files=["index.html",...fs.readdirSync(ROOT).filter(f=>f.endsWith(".js")&&!f.endsWith(".test.js")&&f!=="words.js"&&f!=="legacy-words.js").sort()];
  const hits=files.flatMap(f=>emojiHits(f,read(f)));
  console.log(`     (${files.length} source files scanned: ${files.join(" ")}; ${hits.length} emoji found)`);
  check("no emoji in the source: index.html and every app .js file in the repo root (except words.js and legacy-words.js) contain no pictographic character",hits.length===0&&files.length>=10,hits.length?fmtEmoji(hits).join("\n   "):`only ${files.length} files were scanned`);
 });

 // =============================================================================================================
 // The browser: the reference page, the app page, the states
 // =============================================================================================================
 const DATA={scans:[],probes:{},failed:{},quizApp:null,refData:null,order:[]};
 const names=wordNames();
 try{
  step("opening the app in a browser (390 x 844) and the reference page next to it");
  app=await openApp({
   strong:names.slice(0,3), weak:names.slice(3,6),
   storage:{wqGroup:{name:"מילים של השבוע",words:names.slice(1,6)},wqScope_cards:"group"},   // a group of 5 words: the Words tab shows a group card, the flashcard round has 5 cards
   before:async page=>{ await page.setViewportSize({width:390,height:844}); await page.addInitScript(installHelpers); }
  });
  const p=app.page; p.setDefaultTimeout(15000);
  const base=p.url().split("?")[0];   // http://localhost:PORT/ : the same static server serves the reference file
  ref=await p.context().browser().newPage({viewport:{width:390,height:844}}); ref.setDefaultTimeout(15000);   // a second page of the same browser
  await ref.addInitScript(installHelpers);
  await ref.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());   // the reference asks Google for its fonts: never use the network
  await ref.goto(base+REFERENCE);
  // The reference names Rubik and Fredoka but would get them from Google. Give it the kit's own local font files instead, so that its text is
  // measured with the same fonts as the app (a chip's height depends on the font's line height).
  await ref.addStyleTag({content:`
   @font-face{font-family:Rubik;font-weight:300 900;font-style:normal;src:url("/brand/fonts/rubik-latin.woff2") format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
   @font-face{font-family:Rubik;font-weight:300 900;font-style:normal;src:url("/brand/fonts/rubik-hebrew.woff2") format("woff2");unicode-range:U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F}
   @font-face{font-family:Fredoka;font-weight:300 700;font-style:normal;src:url("/brand/fonts/fredoka-latin.woff2") format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`});
  const loadFonts=pg=>pg.evaluate(()=>Promise.all([document.fonts.load("500 17px Rubik","a"),document.fonts.load("500 17px Rubik","א"),document.fonts.load("600 44px Fredoka","a")]).then(()=>document.fonts.ready)).catch(()=>{});
  await loadFonts(ref); await ref.waitForTimeout(300);
  DATA.refData=await ref.evaluate(collectQuiz,{side:"ref",sel:APP,activeBg:C.blush});
  DATA.refFonts=await ref.evaluate(()=>({rubikLatin:document.fonts.check("500 17px Rubik","a"),rubikHebrew:document.fonts.check("500 17px Rubik","א"),fredoka:document.fonts.check("600 44px Fredoka","a"),viewport:[innerWidth,innerHeight],rootBox:(()=>{ const r=document.querySelector("body > div").getBoundingClientRect(); return [r.width,r.height]; })()}));

  // ---- small things the states use ----
  const animationsDone=()=>p.evaluate(()=>Promise.race([Promise.all(document.getAnimations().filter(a=>a.effect&&a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))),new Promise(r=>setTimeout(r,3000))])).catch(()=>{});
  const settle=async()=>{ await animationsDone(); await loadFonts(p); await p.waitForTimeout(250); };
  const tab=async name=>{ await p.click(`[data-tab=${name}]`); await p.waitForTimeout(300); };
  const allowedColors=TEXT_COLORS.map(n=>C[n]);
  // answer the open quiz question right or wrong (new questions are started until it happened)
  const quizAnswer=async wantRight=>{
   for(let tries=0;tries<40;tries++){
    await p.waitForSelector("#qgame .answer:not([disabled])");
    const info=await p.evaluate(()=>{ const w=document.querySelector("#qgame .word")?.dataset.say; const x=(typeof allWords!=="undefined"?allWords:[]).find(x=>x.w===w); return {he:x?x.he:null,answers:[...document.querySelectorAll("#qgame .answer")].map(b=>b.textContent.replace(/[✓✕]/g,"").trim())}; });
    let idx=info.he===null?0:(wantRight?info.answers.indexOf(info.he):info.answers.findIndex(a=>a!==info.he)); if(idx<0) idx=0;
    const btn=p.locator("#qgame .answer").nth(idx); await btn.click();
    const right=/\bcorrect\b/.test(await btn.getAttribute("class"));
    if(right===wantRight) return true;
    await p.click("#next");
   }
   return false;
  };
  // the sound / secondary button probe (the buttons of the .tools bars)
  const probeTools=()=>p.evaluate(()=>{ const S=window.__bs, bs=[...document.querySelectorAll("#view .tools button")].filter(b=>S.vis(b)&&!b.classList.contains("on")); return S.snap(bs); });
  const probeBars=arg=>p.evaluate(a=>{ const S=window.__bs, bars=[]; for(const s of a.progress) for(const e of document.querySelectorAll("#view "+s)) if(S.vis(e)&&!bars.includes(e)) bars.push(e);
   const gp=[...document.querySelectorAll("#view .gprog")].filter(S.vis), all=[...bars,...gp], fills=all.map(b=>[...b.children]);
   const objs=S.snap(all), fl=fills.map(f=>S.snap(f));
   return all.map((b,i)=>({kind:gp.includes(b)?"gprog":"bar",bar:objs[i],fills:fl[i]})); },arg);
  const probeSound=sel=>p.evaluate(s=>{ const S=window.__bs, b=[...document.querySelectorAll(s)].find(S.vis); if(!b) return null; const o=S.snap([b])[0]; const i=b.querySelector("svg"); o.icon=i?S.snap([i])[0]:null; return o; },sel);

  // ---- one visit of one state: set it up, let it settle, scan it, probe it. A state that cannot be reached is a FAIL line at the end, never a crash ----
  let stateNo=0; const TOTAL=18;
  async function state(name,setup,probe){
   step(`state ${++stateNo} of ${TOTAL}: ${name}`); DATA.order.push(name);
   try{
    if(setup) await setup();
    await settle();
    DATA.scans.push({state:name,...(await p.evaluate(scanPage,{allowed:allowedColors}))});
    if(probe) DATA.probes[name]=await probe();
   }catch(e){ DATA.failed[name]=String(e&&e.message||e).split("\n")[0].slice(0,200); console.log(`     ! state not reached: ${name}: ${DATA.failed[name]}`); }
  }

  // 1. crossword
  await state("the crossword tab",()=>tab("crossword"),async()=>({tools:await probeTools(),...(await p.evaluate(()=>{ const S=window.__bs, cell=[...document.querySelectorAll("#view .cx[data-r]")][0], clue=document.getElementById("cwClue"); const o=S.snap([cell,clue]); return {cell:o[0],clue:o[1]}; }))}));
  await state("the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",async()=>{
   const n=await p.evaluate(()=>{ // each look is put ALONE on its own real cell (with a letter), the way the app's JS does it with the same class names
    const cells=[...document.querySelectorAll("#view .cx[data-r]")], STATE=["in","act","ok","bad","hintd"];
    STATE.forEach((cl,i)=>{ const c=cells[i+1]; if(c){ c.classList.remove(...STATE); c.classList.add(cl); if(!/[A-Za-z]/.test(c.textContent)) c.append("A"); } });
    if(cells[0]){ cells[0].classList.remove(...STATE); if(!/[A-Za-z]/.test(cells[0].textContent)) cells[0].append("A"); }
    return cells.length; });
   if(n<6) throw new Error("the crossword has only "+n+" cells");
  },()=>p.evaluate(()=>{ const S=window.__bs, cells=[...document.querySelectorAll("#view .cx[data-r]")], names=["base","in","act","ok","bad","hintd"], o=S.snap(cells.slice(0,6)), r={}; names.forEach((n,i)=>{ r[n]=o[i]; }); return r; }));
  // 2. word search
  await state("the word search tab",()=>tab("wordsearch"),async()=>({tools:await probeTools(),...(await p.evaluate(()=>{ const S=window.__bs, cell=document.querySelector("#wsGrid .ws"), chip=document.querySelector("#wsList .chip"), o=S.snap([cell,chip]); return {cell:o[0],chip:o[1]}; }))}));
  // a real word is found by dragging over its letters; the cells and the chip of that word are remembered by position
  let wsWord=null;
  const wsFind=()=>p.evaluate(()=>{
   const cells=[...document.querySelectorAll("#wsGrid .ws")], g=Array.from({length:10},(_,r)=>Array.from({length:10},(_,c)=>cells[r*10+c].textContent.trim()));
   const chips=[...document.querySelectorAll("#wsList .chip")].map(c=>c.textContent.trim().replace(/[^a-z]/gi,"").toUpperCase());
   for(let ci=0;ci<chips.length;ci++){ const L=chips[ci]; if(L.length<3) continue;
    for(let r=0;r<10;r++)for(let c=0;c<10;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[0,-1],[-1,0],[-1,-1],[1,-1],[-1,1]]){
     let ok=true; for(let i=0;i<L.length&&ok;i++){ const rr=r+dr*i, cc=c+dc*i; if(rr<0||cc<0||rr>9||cc>9||g[rr][cc]!==L[i]) ok=false; }
     if(ok) return {chip:ci,word:L,cells:Array.from({length:L.length},(_,i)=>[r+dr*i,c+dc*i])}; } }
   return null; });
  const cellCenter=(r,c)=>p.evaluate(([r,c])=>{ const e=document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`), q=e.getBoundingClientRect(); return {x:q.left+q.width/2,y:q.top+q.height/2}; },[r,c]);
  await state("the word search while a word is being selected (finger down, not yet lifted)",async()=>{
   wsWord=await wsFind(); if(!wsWord) throw new Error("no word of the list was found in the grid");
   await p.evaluate(()=>document.getElementById("wsGrid").scrollIntoView({block:"center"})); await p.waitForTimeout(150);
   const a=await cellCenter(...wsWord.cells[0]), b=await cellCenter(...wsWord.cells[wsWord.cells.length-1]);
   await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(b.x,b.y,{steps:6}); await p.waitForTimeout(200);
  },()=>p.evaluate(()=>{ const S=window.__bs, sel=[...document.querySelectorAll("#wsGrid .ws.sel")]; return {count:sel.length,cell:sel.length?S.snap([sel[0]])[0]:null}; }));
  await state("the word search with one word found (its cells and its chip)",async()=>{ await p.mouse.up(); await p.waitForTimeout(400); await p.waitForFunction(()=>!document.querySelector(".wsfly")&&!document.getAnimations().some(a=>a.playState==="running"),null,{timeout:6000}).catch(()=>{}); },()=>p.evaluate(arg=>{   // round 4: the found word flies to its chip first; the screen is read when everything has landed
   const S=window.__bs, cells=arg.cells.map(([r,c])=>document.querySelector(`#wsGrid .ws[data-r="${r}"][data-c="${c}"]`)), chip=[...document.querySelectorAll("#wsList .chip")].find(e=>+e.dataset.i===arg.chip);
   const o=S.snap([...cells,chip]), c=o[o.length-1];
   // the ✓ mark of a found chip: an element with that text inside it, or its own text, or a ::before / ::after
   let mark=null; const hasTick=e=>[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.includes("✓"));
   const el=[chip,...chip.querySelectorAll("*")].find(hasTick); if(el) mark={via:el===chip?"the chip's own text":"an element inside the chip",color:getComputedStyle(el).color};
   else for(const ps of ["::before","::after"]){ const q=getComputedStyle(chip,ps); if((q.content||"").includes("✓")){ mark={via:ps,color:q.color}; break; } }
   return {cells:o.slice(0,-1),chip:c,mark,found:cells.every(Boolean)&&!!chip,n:arg.chip%7,cellClasses:cells.map(e=>e.className),chipClass:chip.className}; },{cells:wsWord?wsWord.cells:[],chip:wsWord?wsWord.chip:0}));
  // 3. hangman
  await state("the hangman tab",()=>tab("hangman"),async()=>({tools:await probeTools(),...(await p.evaluate(()=>{
   const S=window.__bs, key=[...document.querySelectorAll("#view .key")].find(k=>!k.classList.contains("hit")&&!k.classList.contains("miss")), hl=document.querySelector("#view .hl"), gal=document.querySelector("#hmSvg .gal"), man=document.querySelector("#hmSvg .man");
   const o=S.snap([key,hl]); return {key:o[0],blank:o[1],gallows:gal?getComputedStyle(gal).stroke:null,man:man?getComputedStyle(man).stroke:null,hearts:document.querySelectorAll("#hmLives svg").length}; }))}));
  await state("hangman after one right and one wrong letter (hit key, miss key, revealed letter, lives)",async()=>{
   let seen={};
   for(let word=0;word<3&&!(seen.hit&&seen.miss);word++){
    for(const ch of "ZEATQXJOINSR"){
     const k=p.locator(`#view .key[data-k=${ch}]`); if(!(await k.count())||await k.isDisabled()) continue;
     await k.click();
     seen=await p.evaluate(()=>({hit:!!document.querySelector("#view .key.hit"),miss:!!document.querySelector("#view .key.miss"),done:!!document.querySelector("#hmNext")&&!document.querySelector("#hmNext").disabled}));
     if((seen.hit&&seen.miss)||seen.done) break;
    }
    if(!(seen.hit&&seen.miss)&&seen.done){ await p.click("#hmNext"); await p.waitForTimeout(300); seen={}; }
   }
   if(!(seen.hit&&seen.miss)) throw new Error("could not play one hit and one miss: "+JSON.stringify(seen));
  },()=>p.evaluate(()=>{
   const S=window.__bs, hit=document.querySelector("#view .key.hit"), miss=document.querySelector("#view .key.miss"), hls=[...document.querySelectorAll("#view .hl")], shown=hls.find(h=>h.textContent.trim());
   const o=S.snap([hit,miss,shown]);
   const hearts=[...document.querySelectorAll("#hmLives svg")].map(s=>{ const sh=s.querySelector("path,circle,rect,line,polygon,ellipse"), a=getComputedStyle(s).strokeDasharray, b=sh?getComputedStyle(sh).strokeDasharray:"none"; return {dashed:(a&&a!=="none")||(b&&b!=="none"),dash:a+" / "+b,color:getComputedStyle(s).color}; });
   return {hit:o[0],miss:o[1],revealed:o[2],hearts,misses:document.querySelectorAll("#view .key.miss").length}; }));
  // 4. quiz
  await state("the quiz tab, before an answer",()=>tab("quiz"),async()=>({next:(await p.evaluate(()=>window.__bs.snap([document.getElementById("next")])))[0],sound:await probeSound("#qgame .sound"),select:(await p.evaluate(()=>{ const s=document.getElementById("scopeSel"); return s?window.__bs.snap([s])[0]:null; })),bars:await probeBars(APP)}));
  await state("the quiz after a WRONG answer (the reference state: a wrong answer chosen, the correct one shown)",async()=>{
   if(!(await quizAnswer(false))) throw new Error("no wrong answer could be chosen");
   await p.waitForSelector("#qgame .answer.wrong"); await p.waitForSelector("#qgame .answer.correct"); await p.waitForSelector("#feedback.show");
   await p.evaluate(()=>window.scrollTo(0,0));
  },async()=>{ DATA.quizApp=await p.evaluate(collectQuiz,{side:"app",sel:APP}); return {next:DATA.quizApp.main}; });
  await state("the quiz after a RIGHT answer",async()=>{ await p.click("#next"); if(!(await quizAnswer(true))) throw new Error("no right answer could be chosen"); },async()=>({next:await p.evaluate(()=>window.__bs.snap([document.getElementById("next")])[0])}));
  // 5. flashcards
  await state("the cards tab (before the round starts)",()=>tab("cards"),async()=>({start:await p.evaluate(()=>window.__bs.snap([document.getElementById("cdStart")])[0]),tools:await probeTools()}));
  await state("a flashcard, question side",async()=>{ await p.click("#cdStart"); await p.waitForSelector(".cdcard .word"); },async()=>({show:await p.evaluate(()=>window.__bs.snap([document.getElementById("cdShow")])[0]),sound:await probeSound(".cdcard .sound"),bars:await probeBars(APP)}));
  await state("a flashcard with its answer shown (the three answer buttons)",async()=>{ await p.click("#cdShow"); await p.waitForSelector("#cdOk:not([hidden])"); },()=>p.evaluate(()=>{ const S=window.__bs, o=S.snap(["cdNo","cdMid","cdOk"].map(i=>document.getElementById(i))); return {no:o[0],mid:o[1],ok:o[2]}; }));
  await state("the flashcards summary (after one round of 5 cards)",async()=>{
   const plan=["#cdOk","#cdMid","#cdNo","#cdOk","#cdOk"]; let i=0;
   await p.click(plan[i++]);
   for(;i<12&&!(await p.$(".cdsum"));i++){ await p.click("#cdShow"); await p.click(plan[i]||"#cdOk"); }
   if(!(await p.$(".cdsum"))) throw new Error("the round did not end in a summary");
   await p.waitForSelector(".cele",{state:"detached",timeout:8000}).catch(()=>{});
  },async()=>({more:await p.evaluate(()=>window.__bs.snap([document.getElementById("cdMore")])[0]),primary:await p.evaluate(()=>{ const b=document.querySelector(".cdrep .primary, #view .primary"); return b?window.__bs.snap([b])[0]:null; }),bars:await probeBars(APP)}));
  // 6. words tab
  await state("the words tab (word cards, the group card)",()=>tab("addwords"),()=>p.evaluate(()=>{
   const S=window.__bs, row=document.querySelector("#awMain li.wc:not(.ingrp)"), grp=document.querySelector("details.grp.card2"), tog=document.querySelector("#awMain .extoggle");
   const o=S.snap([row,grp,tog]); return {row:o[0],group:o[1],toggle:o[2],rows:document.querySelectorAll("#awMain li.wc").length}; }));
  await state("the words tab with the add form open (nothing typed yet)",async()=>{ await p.click("details.adder:not(.vbox) summary"); },()=>p.evaluate(()=>{ const S=window.__bs, sv=document.getElementById("awSave"), o=S.snap([sv,document.getElementById("awRow"),document.getElementById("awUp")]); return {save:o[0],add:o[1],up:o[2],saveHidden:sv.hidden&&sv.getBoundingClientRect().width===0}; }));
  await state("the words tab with one row typed and the English field focused",async()=>{
   await p.click("#awRow"); await p.fill("#awRows [data-f=en]","quiver"); await p.fill("#awRows [data-f=he]","לרעוד"); await p.focus("#awRows [data-f=en]");
  },()=>p.evaluate(()=>{ const S=window.__bs, en=document.querySelector("#awRows [data-f=en]"), he=document.querySelector("#awRows [data-f=he]"), mx=document.querySelector("#awRows textarea.mx"), save=document.getElementById("awSave"), sic=save.querySelector("svg");
   const o=S.snap([en,he,mx,save]), ic=sic?S.snap([sic])[0]:null; return {en:o[0],he:o[1],mx:o[2],save:o[3],saveIcon:ic,saveAria:save.getAttribute("aria-label")||"",focused:document.activeElement===en}; }));
  // 7. a sheet
  await state("the help sheet open (a dialog over the page)",async()=>{ await tab("quiz"); await p.click(".helpbtn"); await p.waitForSelector(".helpsheet"); },()=>p.evaluate(()=>{ const S=window.__bs, ov=document.querySelector(".helpov"), sh=document.querySelector(".helpsheet"), o=S.snap([ov,sh]); return {overlay:o[0],sheet:o[1]}; }));
  // the icon API and the kit's icon paths (read in the same browser, before it is closed)
  step("reading the icon API and the kit's icon paths");
  DATA.iconApi=await p.evaluate(names=>{
   const has=typeof window.wqIcon==="function", listed=Array.isArray(window.wqIconNames)?window.wqIconNames:null, out={has,listed,bad:[],kit:{}};
   if(!has) return out;
   const WANT={width:"20",height:"20",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"};
   for(const n of names){
    const d=document.createElement("div"); d.innerHTML=window.wqIcon(n); const s=d.firstElementChild;
    if(!s||s.tagName.toLowerCase()!=="svg"){ out.bad.push(`${n}: wqIcon("${n}") does not return an <svg>`); continue; }
    const diff=Object.entries(WANT).filter(([k,v])=>s.getAttribute(k)!==v).map(([k,v])=>`${k}=${JSON.stringify(s.getAttribute(k))} (want ${v})`);
    if(!s.classList.contains("ic")) diff.push('class does not contain "ic"');
    if(!s.querySelector("path,circle,rect,line,polyline,polygon,ellipse")) diff.push("no drawing inside");
    const d2=document.createElement("div"); d2.innerHTML=window.wqIcon(n,22); const s2=d2.firstElementChild;
    if(!s2||s2.getAttribute("width")!=="22"||s2.getAttribute("height")!=="22") diff.push("wqIcon(name,22) does not give width and height 22");
    if(diff.length) out.bad.push(`${n}: ${diff.join(", ")}`);
    out.kit[n]=s.innerHTML;
   }
   return out; },ICON_NAMES).catch(e=>({error:String(e&&e.message||e).split("\n")[0]}));
  DATA.kitIcons=await ref.evaluate(()=>{ const root=document.querySelector("body > div"), hdr=root.children[0], tabs=[...root.children[1].children]; return [...hdr.querySelectorAll("button svg"),...tabs.map(t=>t.querySelector("svg"))].map(s=>s.innerHTML); }).catch(()=>null);
  DATA.errors=app.errors.slice();
 }catch(e){
  check("the browser parts ran without crashing",false,String(e&&e.stack||e));
 }finally{
  if(app){ try{ await app.close(); }catch(e){} app=null; }
 }

 // =============================================================================================================
 // JUDGING. 1. The quiz against the reference
 // =============================================================================================================
 await section("1 quiz against the reference",async()=>{
  const R=DATA.refData, F=DATA.refFonts;
  const wrongState="the quiz after a WRONG answer (the reference state: a wrong answer chosen, the correct one shown)";
  // ---- the reference itself (these must pass today and always: they prove the comparison is fair) ----
  const roles=["logo","btnSound","btnProfile","tabBar","card","main","chip","counter","progress","fill","word","question","ansDefault","ansWrong","ansCorrect","fb","fbTitle","fbSentence"];
  check("self-check: the reference page rendered 390 x 844 with every part found (logo, 2 icon buttons, 6 tabs, card, chip, counter, progress bar, word, question, 3 answers, feedback, main button) and the kit fonts loaded",
   !!R&&!!F&&F.viewport[0]===390&&F.viewport[1]===844&&Math.abs(F.rootBox[0]-390)<=1&&Math.abs(F.rootBox[1]-844)<=1&&roles.every(k=>R.found[k])&&R.found.tabs6&&R.logo.loaded&&F.rubikLatin&&F.rubikHebrew&&F.fredoka,
   R?`viewport ${J(F&&F.viewport)} box ${J(F&&F.rootBox)}; missing roles: ${roles.filter(k=>!R.found[k]).join(", ")||"none"}; tabs ${R.tabCount}; logo loaded ${R.logo&&R.logo.loaded}; fonts ${J(F)}`:"the reference could not be read");
  if(R){
   const d=Diff("reference","kit tokens"), wantCol=(what,got,name)=>d.col(what,got,C[name]);
   wantCol("page background",R.page.bodyBg,"cream"); wantCol("card background",R.card.cs.backgroundColor,"white"); d.arr("card border colors",side(R.card,"Color"),[0,1,2,3].map(()=>C.track));
   wantCol("chip background",R.chip.cs.backgroundColor,"blush-soft"); wantCol("progress track",R.progress.cs.backgroundColor,"track"); wantCol("progress fill",R.fill.cs.backgroundColor,"rose");
   wantCol("word color",R.word.cs.color,"ink"); wantCol("question color",R.question.cs.color,"ink-muted");
   wantCol("default answer fill",R.ansDefault.cs.backgroundColor,"white"); d.arr("default answer border colors",side(R.ansDefault,"Color"),[0,1,2,3].map(()=>C.line));
   wantCol("wrong answer fill",R.ansWrong.cs.backgroundColor,"blush-soft"); d.arr("wrong answer border colors",side(R.ansWrong,"Color"),[0,1,2,3].map(()=>C["wrong-border"])); wantCol("wrong mark",R.ansWrong.mark.cs.color,"rose-deep");
   wantCol("correct answer fill",R.ansCorrect.cs.backgroundColor,"sage-soft"); d.arr("correct answer border colors",side(R.ansCorrect,"Color"),[0,1,2,3].map(()=>C.sage)); wantCol("correct mark",R.ansCorrect.mark.cs.color,"sage-deep");
   wantCol("feedback fill",R.fb.cs.backgroundColor,"cream"); wantCol("main button fill",R.main.cs.backgroundColor,"blush"); wantCol("main button text",R.main.cs.color,"ink");
   wantCol("tab border",R.tabs[0].cs.borderTopColor,"line"); wantCol("tab label",R.tabs[0].label.cs.color,"ink-muted"); wantCol("icon button fill",R.btnSound.cs.backgroundColor,"white");
   check("self-check: every color of the reference page is exactly the kit token it should be (cream, white, track, blush-soft, rose, ink, ink-muted, line, wrong-border, sage, sage-soft, sage-deep, rose-deep, blush)",d.out.length===0,d.out.join("\n   "));
   const e=Diff("reference","plan");
   e.arr("tab heights",R.tabs.map(t=>t.rect.h),[62,62,62,62,62,62]); e.near("gap between tabs",R.tabs[0].rect.l-R.tabs[1].rect.r,6,0.5); e.arr("tab radii",radii(R.tabs[0]),["14px","14px","14px","14px"]); e.arr("tab border widths",R.tabs[0].bw,["1.5px","1.5px","1.5px","1.5px"]);
   e.near("logo height",R.logo.rect.h,40,0.5); e.arr("icon button size",[R.btnSound.rect.w,R.btnSound.rect.h],[44,44]); e.arr("card radii",radii(R.card),["24px","24px","24px","24px"]); e.arr("card border widths",R.card.bw,["1px","1px","1px","1px"]); e.arr("card padding",pads(R.card),[20,18,20,18]);
   e.near("progress height",R.progress.rect.h,6,0.5); e.arr("answer heights",[R.ansDefault.rect.h,R.ansWrong.rect.h,R.ansCorrect.rect.h],[56,56,56]); e.arr("answer radii",radii(R.ansWrong),["16px","16px","16px","16px"]); e.arr("answer border widths",R.ansWrong.bw,["1.5px","1.5px","1.5px","1.5px"]);
   e.near("main button height",R.main.rect.h,56,0.5); e.arr("feedback padding",pads(R.fb),[14,16,14,16]); e.eq("word size",R.word.cs.fontSize,"44px"); e.eq("word weight",R.word.cs.fontWeight,"600"); e.eq("question size",R.question.cs.fontSize,"17px"); e.eq("chip size",R.chip.cs.fontSize,"13px");
   check("self-check: the numbers of the reference page are the ones the plan names (tabs 62 high and 6 apart, radius 14, border 1.5; logo 40; icon buttons 44; card radius 24, padding 20/18; bar 6; answers 56, radius 16; main button 56; word 44 px)",e.out.length===0,e.out.join("\n   "));
   // the comparison code itself: the reference compared with itself shows nothing, and a changed copy is caught
   const same=[]; runQuizChecks(R,R,(n,ok,detail)=>same.push({n,ok,detail}));
   check("self-check: comparing the reference with itself finds no difference in any of the "+QUIZ_CHECKS.length+" quiz checks (so every difference reported below is real)",same.length===QUIZ_CHECKS.length&&same.every(x=>x.ok),same.filter(x=>!x.ok).map(x=>x.n+" -> "+x.detail).join("\n   "));
   const mut=JSON.parse(JSON.stringify(R)); mut.tabs[2].rect.h+=5; mut.ansWrong.cs.backgroundColor=C.white; mut.word.cs.fontSize="40px"; mut.logo.rect.h=30; mut.progress.rect.h=9;
   const caught=[]; runQuizChecks(mut,R,(n,ok)=>{ if(!ok) caught.push(n); });
   const wantCaught=["6 tabs in one row","chosen wrong answer button","the big word","header logo","the progress bar"];
   check("self-check: the comparison code catches a tab 5 px too high, a wrong answer with a white fill, a 40px word, a 30px logo and a 9px progress bar (and nothing else)",caught.length===5&&wantCaught.every(w=>caught.some(c=>c.includes(w))),"checks that failed: "+J(caught));
  }
  // ---- the app against the reference ----
  const A=DATA.quizApp;
  if(!A||!R){
   check("the app's quiz could be put in the reference state (a wrong answer chosen, then the correct one shown) and read",false,DATA.failed[wrongState]||"the state was not reached (see the lines marked ! above)");
   return;
  }
  check("the app's quiz was put in the reference state: a wrong answer chosen, the correct one marked, the feedback box shown",A.found.ansWrong&&A.found.ansCorrect&&A.found.fb,`wrong answer found: ${A.found.ansWrong}, correct answer found: ${A.found.ansCorrect}, feedback found: ${A.found.fb}`);
  check("the app has 6 tabs like the reference",A.tabCount===6,"the app has "+A.tabCount+" tab buttons (#tabs button[data-tab])");
  runQuizChecks(A,R,check,true);   // true: the owner header rule (40 px icon buttons) applies to the app
 });

 // =============================================================================================================
 // 2b. No emoji on the scanned screens
 // =============================================================================================================
 const P=n=>DATA.probes[n]||null;
// offenders found by the scan of every state, one line per distinct offender with the numbers of the states it was seen in
// (the numbers are the "state N of 18" progress lines printed while the test ran)
const stateNo=n=>DATA.order.indexOf(n)+1;
const grouped=ents=>{ const m=new Map(); for(const e of ents){ if(!m.has(e.text)) m.set(e.text,new Set()); m.get(e.text).add(stateNo(e.state)); }
 const lines=capLines([...m].map(([t,st])=>`${t}   [state${st.size>1?"s":""} ${[...st].join(", ")}]`)); if(lines.length) lines.push("(state numbers are the 'state N of 18' lines printed above)"); return lines; };
 const reached=DATA.scans.map(s=>s.state);
 const unreached=()=>{ const f=Object.keys(DATA.failed); return f.length?"; states NOT reached: "+f.map(n=>`${n} (${DATA.failed[n]})`).join(" | "):""; };
 await section("2b emoji on the screens",async()=>{
  let n=0; const ents=[];
  for(const sc0 of DATA.scans) for(const h of sc0.emoji){ n++; ents.push({state:sc0.state,text:`${h.sel}  ${h.where}  "${h.text}"`}); }
  check(`no emoji on any scanned screen: no element text, aria-label, title, placeholder or alt (nor the page title) has one, in the ${reached.length} states visited`,n===0&&reached.length>=TOTAL_STATES_MIN&&!Object.keys(DATA.failed).length,grouped(ents).join("\n   ")+unreached()+(reached.length<TOTAL_STATES_MIN?`\n   only ${reached.length} states were scanned`:""));
 });

 // =============================================================================================================
 // 3. Icons
 // =============================================================================================================
 await section("3 icons",async()=>{
  const api=DATA.iconApi&&!DATA.iconApi.error?DATA.iconApi:null, kit=DATA.kitIcons, apiErr=DATA.iconApi&&DATA.iconApi.error||(DATA.iconApi?"":"the icon API could not be read (the browser part did not finish)");
  check('window.wqIcon is a function and window.wqIconNames is an array (the app has no icon file "icons.js" yet if this fails)',!!api&&api.has&&!!api.listed,apiErr||"window.wqIcon: "+(api&&api.has?"yes":"missing")+"; window.wqIconNames: "+J(api&&api.listed));
  const missing=api&&api.listed?ICON_NAMES.filter(n=>!api.listed.includes(n)):ICON_NAMES;
  check(`window.wqIconNames contains all ${ICON_NAMES.length} icon names of the plan (the kit's 8 and 29 more)`,!!api&&!!api.listed&&missing.length===0,"missing: "+missing.join(", "));
  check('wqIcon(name) returns an <svg class="ic"> with width/height 20, viewBox 0 0 24 24, fill none, stroke currentColor, stroke-width 1.8, round caps and joins, aria-hidden, with a drawing inside, for every name; wqIcon(name,22) gives 22',!!api&&api.has&&api.bad.length===0,api&&api.has?api.bad.join("\n   "):"window.wqIcon does not exist");
  const kd=[];
  if(api&&api.has&&kit&&kit.length===8) KIT_ICONS.forEach((n,i)=>{ if(api.kit[n]!==kit[i]) kd.push(`${n}: app ${J(api.kit[n])}\n      kit ${J(kit[i])}`); });
  check("the 8 kit icons (sound, profile, crossword, search, hangman, quiz, cards, list) are drawn with exactly the paths of the kit's brand/screens/quiz-screen.html",!!api&&api.has&&!!kit&&kit.length===8&&kd.length===0,!kit||kit.length!==8?"the kit icons could not be read from the reference page":api&&api.has?kd.join("\n   "):"window.wqIcon does not exist");
  // icons used on the screens
  const bad=[], badColor=[]; let total=0, shownN=0;   // bad / badColor: {state,text}
  for(const s of DATA.scans) for(const i of s.icons){
   total++; if(i.shown) shownN++;
   const w=[]; if(i.sw!=="1.8") w.push("stroke-width="+i.sw); if(i.fill!=="none") w.push("fill="+i.fill); if(i.cap!=="round") w.push("linecap="+i.cap); if(i.join!=="round") w.push("linejoin="+i.join); if(i.stroke!=="currentColor") w.push("stroke="+i.stroke);
   if(i.csSw!=="1.8px") w.push("computed stroke-width="+i.csSw); if(i.csFill!=="none") w.push("computed fill="+i.csFill);
   if(i.shown&&!ICON_SIZES.some(z=>Math.abs(i.w-z)<=0.5&&Math.abs(i.h-z)<=0.5)) w.push(`drawn ${Math.round(i.w*10)/10} x ${Math.round(i.h*10)/10}px (allowed: ${ICON_SIZES.join(" or ")})`);
   if(w.length) bad.push({state:s.state,text:`${i.sel}  ${w.join(", ")}`});
   if(![C.ink,C["ink-muted"]].includes(i.color)) badColor.push({state:s.state,text:`${i.sel}  color ${colorName(i.color)}`});
  }
  check("every svg.ic on every scanned screen has stroke-width 1.8, fill none, round caps and joins, stroke currentColor, and is drawn 20 or 22 px (found "+total+" icons)",total>=20&&bad.length===0,bad.length?grouped(bad).join("\n   "):`only ${total} svg.ic icons were found on the screens (expected at least 20: 8 in the header and tabs on every screen alone)`);
  check("the computed color of every icon is ink or ink-muted",total>=20&&badColor.length===0,badColor.length?grouped(badColor).join("\n   "):`only ${total} svg.ic icons were found on the screens`);
  const un=[]; let btn=0; for(const s of DATA.scans){ btn+=s.counts.buttons; for(const u of s.unlabeled) un.push({state:s.state,text:`${u.sel}  (text "${u.text}")`}); }
  check("every button with no visible text (icon only, or only a mark such as ✕ or ＋) has a non-empty aria-label (checked "+btn+" buttons)",un.length===0&&btn>0,grouped(un).join("\n   ")||"no buttons were scanned");
 });

 // =============================================================================================================
 // 4. The other screens follow the same rules
 // =============================================================================================================
  // run fn(data, diff) for a state; a state that was not reached is one clear FAIL line
 const sc=(name,state,fn)=>{
  const data=P(state);
  if(!data){ check(name,false,`the state "${state}" was not reached: ${DATA.failed[state]||"it was not visited"}`); return; }
  const d=Diff("app","wanted"); try{ fn(data,d); }catch(e){ d.out.push("the check could not run: "+e.message+" (an element of the screen is missing)"); }
  check(name,d.out.length===0,capLines(d.out,40).join("\n   "));
 };
 const absent=(d,what,o)=>{ if(!o){ d.out.push(`the app has no ${what} yet`); return false; } return true; };
 // the main-button look of the plan: blush, 56 high, radius 16, no border, Rubik 600 17px ink (the quiz screen check above also tests the full width of the quiz button)
 const mainLook=(d,label,o,h=56)=>{ if(!absent(d,label,o)) return; d.col(`${label} fill`,o.cs.backgroundColor,C.blush); d.near(`${label} height`,o.rect.h,h,0.5); d.arr(`${label} corner radii`,radii(o),["16px","16px","16px","16px"]); noBorder(d,label,o); fontIs(d,label,o,{fam:"Rubik",weight:"600",size:"17",color:"ink"}); };
 const secondaryLook=(d,label,o,minH=44)=>{
  d.col(`${label} fill`,o.cs.backgroundColor,C.white); d.arr(`${label} border widths`,o.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr(`${label} border colors`,side(o,"Color"),[0,1,2,3].map(()=>C.line));
  d.must(`${label} corner radius`,["14px","16px"].includes(radii(o)[0])&&new Set(radii(o)).size===1,`radii ${radii(o)} (want 14px for small buttons or 16px)`); d.must(`${label} height`,o.rect.h>=minH-0.5,`${Math.round(o.rect.h*10)/10}px (min ${minH})`);
  fontIs(d,label,o,{fam:"Rubik",weight:"500",color:"ink"});
 };
 await section("4a main and secondary buttons",async()=>{
  sc("main buttons: the quiz's next button (after an answer) is blush, 44 px (compact: owner rule of 2026-12-18), radius 16, no border, Rubik 600 17px ink","the quiz after a RIGHT answer",(p,d)=>mainLook(d,"next button",p.next,44));
  sc("main buttons: the flashcards' start button is blush, 56 px, radius 16, no border, Rubik 600 17px ink","the cards tab (before the round starts)",(p,d)=>mainLook(d,"start button #cdStart",p.start));
  sc("main buttons: the flashcards' show-answer button is blush, 56 px, radius 16, no border, Rubik 600 17px ink","a flashcard, question side",(p,d)=>mainLook(d,"show-answer button #cdShow",p.show));
  sc("main buttons: the flashcards' summary button (another round) is blush, 56 px, radius 16, no border, Rubik 600 17px ink","the flashcards summary (after one round of 5 cards)",(p,d)=>{ mainLook(d,"summary button #cdMore",p.more); if(p.primary) mainLook(d,"summary replay button .primary",p.primary); });
  // round 1: the add form's save button is an icon-only 40 px square (it is shown only when there is a row to save)
  sc("icon buttons: the add form's save button (shown once there is a row) is blush, a 40 x 40 square, radius 14, no border, with an ink icon and an aria-label, no visible text","the words tab with one row typed and the English field focused",(p,d)=>{ const o=p.save; if(!absent(d,"save button #awSave",o)) return; d.col("save button fill",o.cs.backgroundColor,C.blush); d.near("save button width",o.rect.w,40,0.5); d.near("save button height",o.rect.h,40,0.5); d.arr("save button corner radii",radii(o),["14px","14px","14px","14px"]); noBorder(d,"save button",o); d.eq("save button visible text",o.text,""); d.must("save button has an aria-label",!!p.saveAria,"none"); d.must("save button icon",!!p.saveIcon,"no svg icon inside"); if(p.saveIcon) d.col("save button icon color",p.saveIcon.cs.stroke,C.ink); });
  // disabled controls use token colors, no opacity: the disabled look is track fill and ink-muted text (the plan's rule for disabled buttons)
  const disabledLook=(d,label,o)=>{ if(!absent(d,label,o)) return; d.must(`${label} is disabled`,o.disabled,"it is not disabled in this state"); d.col(`${label} fill`,o.cs.backgroundColor,C.track); d.col(`${label} text color`,o.cs.color,C["ink-muted"]); d.eq(`${label} opacity`,o.cs.opacity,"1"); };
  sc("disabled buttons: the quiz's next button before an answer uses the track fill and ink-muted text, with no opacity","the quiz tab, before an answer",(p,d)=>disabledLook(d,"next button #next",p.next));
  // round 1: before a row is added the save button is not shown at all (hidden), so it has no disabled look any more
  sc("hidden buttons: the add form's save button is not shown before a row is added (hidden, taking no room)","the words tab with the add form open (nothing typed yet)",(p,d)=>d.must("save button #awSave is hidden",p.saveHidden===true,"it is shown"));
  // secondary buttons: the .tools bars of crossword, word search, hangman, flashcards; and the add-word button
  // round 1 (flashcards): the sentence-sound switch moved up next to "?" as an icon, so the flashcards tool bar is ONE slim 40 px button (the direction button)
  // round 1 (hangman): the clue moved up next to "?" as an icon and the voice button next to the translation, so the hangman tab has no text-button tool bar any more (see tests/hangman-ux.test.js)
  // round 1 (word search): the clue moved up next to "?" as an icon, so the word search tool bar is ONE slim row of two 40 px text buttons (see tests/wordsearch-ux.test.js)
  // round 1 (crossword): the clue and the show-the-word buttons moved up next to "?" as icons; round 2: the new-puzzle button joined them (icon only), so the crossword has no text-button tool bar any more (see tests/crossword-ux.test.js)
  const secondary=[["the word search tab","word search",2,40],["the cards tab (before the round starts)","flashcards",1,40]];
  for(const [state,label,minCount,minH] of secondary) sc(`secondary buttons: the buttons of the ${label} tool bar are white with a 1.5px line border, radius 14 or 16, Rubik 500 ink, at least ${minH} px high`,state,(p,d)=>{
   const ts=(p.tools||[]); d.must("buttons found",ts.length>=minCount,`only ${ts.length} tool buttons found`);
   ts.forEach(t=>secondaryLook(d,`${t.sel} "${t.text}"`,t,minH));
  });
  // round 1: the add-form buttons are icon-only 40 px squares (40 is their minimum height)
  sc("secondary buttons: the add-word button and the image button are white icon-only squares, 1.5px line border, radius 14 or 16, Rubik 500 ink, 40 x 40","the words tab with the add form open (nothing typed yet)",(p,d)=>{ for(const [n,o] of [["add-word button #awRow",p.add],["image button #awUp",p.up]]) if(absent(d,n,o)){ secondaryLook(d,n,o,40); d.near(`${n} width`,o.rect.w,40,0.5); d.near(`${n} height`,o.rect.h,40,0.5); d.eq(`${n} visible text`,o.text,""); } });
 });
 await section("4b pronunciation buttons and the card",async()=>{
  const sound=(d,label,o)=>{
   if(!absent(d,label,o)) return;
   d.near(`${label} width`,o.rect.w,44,0.5); d.near(`${label} height`,o.rect.h,44,0.5); d.col(`${label} fill`,o.cs.backgroundColor,C.white); d.arr(`${label} border widths`,o.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr(`${label} border colors`,side(o,"Color"),[0,1,2,3].map(()=>C.line));
   d.arr(`${label} corner radii`,radii(o),["14px","14px","14px","14px"]); d.must(`${label} icon`,!!o.icon,"there is no svg icon inside"); if(o.icon) d.col(`${label} icon color`,o.icon.cs.stroke,C.ink);
  };
  sc("pronunciation buttons: the speaker button in the quiz is a 44 x 44 icon button (white, 1.5px line border, radius 14, ink sound icon)","the quiz tab, before an answer",(p,d)=>sound(d,"quiz speaker button",p.sound));
  sc("pronunciation buttons: the speaker button on a flashcard is a 44 x 44 icon button (white, 1.5px line border, radius 14, ink sound icon)","a flashcard, question side",(p,d)=>sound(d,"flashcard speaker button",p.sound));
  // the card (#view) is the same element on every screen: white, radius 24, 1px track border (the plan's "Card")
  const cardBad=[];
  // read in the quiz state via DATA.quizApp (the card was measured there); the other screens use the same element #view
  if(DATA.quizApp&&DATA.quizApp.card){ const c=DATA.quizApp.card, d=Diff("app","wanted"); d.col("fill",c.cs.backgroundColor,C.white); d.arr("corner radii",radii(c),["24px","24px","24px","24px"]); d.arr("border widths",c.bw,["1px","1px","1px","1px"]); d.arr("border colors",side(c,"Color"),[0,1,2,3].map(()=>C.track)); cardBad.push(...d.out); }
  else cardBad.push("the quiz card could not be read");
  check("the card #view (the same element on every screen) is white, radius 24, with a 1px solid track border",cardBad.length===0,cardBad.join("\n   "));
 });
 await section("4c progress bars",async()=>{
  const bars=[]; for(const [state,pr] of Object.entries(DATA.probes)) for(const b of (pr.bars||[])) bars.push({state,...b});
  const bad=[];
  for(const b of bars){
   const o=b.bar, w=`${o.sel}`;
   const add=t=>bad.push({state:b.state,text:`${w}  ${t}`});
   if(Math.abs(o.rect.h-6)>0.5) add(`height ${Math.round(o.rect.h*10)/10}px (want 6)`);
   if(o.cs.backgroundColor!==C.track) add(`track color ${colorName(o.cs.backgroundColor)} (want track)`);
   if(px(radii(o)[0])<3) add(`corners ${radii(o)[0]} (want a pill, 999px)`);
   if(b.kind==="bar"){ const f=b.fills[0]; if(!f) add("has no fill element inside"); else if(f.cs.backgroundColor!==C.rose) add(`fill ${colorName(f.cs.backgroundColor)} (want rose)`); }
   else for(const f of b.fills) if(![C.sage,C.rose,C["rose-deep"]].includes(f.cs.backgroundColor)) add(`segment ${colorName(f.cs.backgroundColor)} (a multi-color meter may only use sage, rose or rose-deep)`);
  }
  check("every progress bar on the scanned screens is 6 px high, a pill, with the track background and a rose fill (a multi-color meter uses only sage, rose, rose-deep); found "+bars.length+" bars",bars.length>0&&bad.length===0,bars.length?grouped(bad).join("\n   "):"no progress bar was found on any screen (looked for "+APP.progress.join(", ")+" and .gprog)");
  const has=st=>bars.some(b=>b.state===st&&b.kind==="bar");
  check("the quiz and the flashcards summary each have a progress bar (the plan's quiz card and flashcard summary use one)",has("the quiz tab, before an answer")&&has("the flashcards summary (after one round of 5 cards)"),`quiz bar: ${has("the quiz tab, before an answer")}, flashcards summary bar: ${has("the flashcards summary (after one round of 5 cards)")}`);
 });
 await section("4d word search",async()=>{
  // round 1 (item 7e): the cell letters list the J-only face WqJ (the Lexend J file, unicode-range U+004A) FIRST and Rubik second, so only the letter J changes; every other letter is still Rubik 600
  sc("word search: a normal cell is cream with Rubik 600 letters in ink and radius 8 (font stack WqJ, Rubik: WqJ covers only the letter J)","the word search tab",(p,d)=>{ if(!absent(d,"grid cell",p.cell)) return; d.col("cell fill",p.cell.cs.backgroundColor,C.cream); d.arr("corner radii",radii(p.cell),["8px","8px","8px","8px"]); fontIs(d,"cell letter",p.cell,{fam:"WqJ",weight:"600",color:"ink"}); d.eq("cell letter font family (second name)",String(p.cell.cs.fontFamily).split(",")[1].replace(/["'\s]/g,""),"Rubik"); });
  sc("word search: a word in the list is a white chip with a line border","the word search tab",(p,d)=>{ if(!absent(d,"word chip",p.chip)) return; d.col("chip fill",p.chip.cs.backgroundColor,C.white); d.arr("chip border colors",side(p.chip,"Color"),[0,1,2,3].map(()=>C.line)); });
  sc("word search: cells being selected have the blush fill and a rose border","the word search while a word is being selected (finger down, not yet lifted)",(p,d)=>{ if(!p.cell){ d.out.push("no .sel cell was found while selecting"); return; } d.col("selected cell fill",p.cell.cs.backgroundColor,C.blush); d.arr("selected cell border colors",side(p.cell,"Color"),[0,1,2,3].map(()=>C.rose)); });
  sc("word search: every cell of a found word has the color of its word (fill and border the same word-search color, flat, ink letter) and the classes found w<N>","the word search with one word found (its cells and its chip)",(p,d)=>{
   d.must("found word cells",p.found&&p.cells.length>=3,"the cells of the found word could not be read (was the word found?)");
   const lab=i=>"cell "+(i+1), want=WS[p.n]; d.each("fill",p.cells.map(c=>c.cs.backgroundColor),p.cells.map(()=>want),"col",lab); d.each("border colors",p.cells.map(c=>side(c,"Color")),p.cells.map(()=>[0,1,2,3].map(()=>want)),"arr",lab);
   d.each("letter color",p.cells.map(c=>c.cs.color),p.cells.map(()=>C.ink),"col",lab);
   d.each("classes",(p.cellClasses||[]).map(c=>c.split(/\s+/).includes("found")&&c.split(/\s+/).includes("w"+p.n)),p.cells.map(()=>true),"eq",lab);
  });
  sc("word search: the chip of a found word has the color of its word (fill and border the same word-search color, ink text), the classes done w<N>, and a ✓ mark in sage-deep","the word search with one word found (its cells and its chip)",(p,d)=>{
   if(!absent(d,"found chip",p.chip)) return; d.col("chip fill",p.chip.cs.backgroundColor,WS[p.n]); d.arr("chip border colors",side(p.chip,"Color"),[0,1,2,3].map(()=>WS[p.n])); d.col("chip text color",p.chip.cs.color,C.ink);
   d.must("chip classes",p.chipClass.split(/\s+/).includes("done")&&p.chipClass.split(/\s+/).includes("w"+p.n),`the chip's class is "${p.chipClass}" (wanted done w${p.n})`);
   d.must("✓ mark",!!p.mark,"there is no ✓ in the chip (an element with that text, or ::before / ::after content)"); if(p.mark) d.col("✓ mark color (via "+p.mark.via+")",p.mark.color,C["sage-deep"]);
  });
  const css=read("style.css"), f=[...css.matchAll(/(^|[},\s])(\.f[0-6])(?![\w-])[^{}]*\{/g)].map(m=>`style.css:${lineAt(css,m.index+m[1].length)}  ${m[2]}`);
  check("the seven per-word color rules .f0 .. .f6 are gone from style.css",f.length===0,f.join("\n   "));
 });
 await section("4e crossword",async()=>{
  // round 1 (item 8d): the cell letters list the J-only face WqJ (the Lexend J file, unicode-range U+004A) FIRST and Rubik second, like the word search; every other letter is still Rubik 600
  const letter=(d,label,o)=>{ d.eq(`${label} letter font`,fam(o)+" "+o.cs.fontWeight,"WqJ 600"); d.eq(`${label} letter font family (second name)`,String(o.cs.fontFamily).split(",")[1].replace(/["'\s]/g,""),"Rubik"); };
  sc("crossword: a normal cell is white, 1.5px line border, radius 10, Rubik 600 letters in ink (font stack WqJ, Rubik: WqJ covers only the letter J)","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>{ const c=p.base; d.col("fill",c.cs.backgroundColor,C.white); d.arr("border widths",c.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr("border colors",side(c,"Color"),[0,1,2,3].map(()=>C.line)); d.arr("corner radii",radii(c),["10px","10px","10px","10px"]); letter(d,"cell",c); d.col("letter color",c.cs.color,C.ink); });
  sc("crossword: the cells of the chosen word have the blush-soft fill","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>d.col("fill of a cell of the chosen word",p.in.cs.backgroundColor,C["blush-soft"]));
  sc("crossword: the current cell has the blush fill and a 2px rose border","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>{ d.col("fill",p.act.cs.backgroundColor,C.blush); d.arr("border widths",p.act.bw,["2px","2px","2px","2px"]); d.arr("border colors",side(p.act,"Color"),[0,1,2,3].map(()=>C.rose)); });
  sc("crossword: a correct cell has the sage-soft fill and a sage border","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>{ d.col("fill",p.ok.cs.backgroundColor,C["sage-soft"]); d.arr("border colors",side(p.ok,"Color"),[0,1,2,3].map(()=>C.sage)); });
  sc("crossword: a wrong cell has the blush-soft fill, a dashed wrong-border border and a rose-deep letter (not color alone: the border is dashed)","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>{ d.col("fill",p.bad.cs.backgroundColor,C["blush-soft"]); d.arr("border colors",side(p.bad,"Color"),[0,1,2,3].map(()=>C["wrong-border"])); d.arr("border styles",side(p.bad,"Style"),[0,1,2,3].map(()=>"dashed")); d.col("letter color",p.bad.cs.color,C["rose-deep"]); });
  sc("crossword: a hinted cell has the sage-soft fill and a dashed sage border","the crossword with its five cell looks (word cell, current cell, right, wrong, hint)",(p,d)=>{ d.col("fill",p.hintd.cs.backgroundColor,C["sage-soft"]); d.arr("border colors",side(p.hintd,"Color"),[0,1,2,3].map(()=>C.sage)); d.arr("border styles",side(p.hintd,"Style"),[0,1,2,3].map(()=>"dashed")); });
  sc("crossword: the clue box is cream with radius 16","the crossword tab",(p,d)=>{ if(!absent(d,"clue box #cwClue",p.clue)) return; d.col("fill",p.clue.cs.backgroundColor,C.cream); d.arr("corner radii",radii(p.clue),["16px","16px","16px","16px"]); });

 });
 await section("4f hangman",async()=>{
  sc("hangman: the gallows are drawn in ink and the man in rose","the hangman tab",(p,d)=>{ d.col("gallows stroke",p.gallows,C.ink); d.col("man stroke",p.man,C.rose); });
  sc("hangman: a letter blank has a rose underline","the hangman tab",(p,d)=>{ if(!absent(d,"letter blank .hl",p.blank)) return; d.col("underline color",p.blank.cs.borderBottomColor,C.rose); d.eq("underline style",p.blank.cs.borderBottomStyle,"solid"); d.must("underline width",px(p.blank.bw[2])>=1,"width "+p.blank.bw[2]); });
  sc("hangman: a keyboard key is white with a 1.5px line border","the hangman tab",(p,d)=>{ if(!absent(d,"key .key",p.key)) return; d.col("key fill",p.key.cs.backgroundColor,C.white); d.arr("key border widths",p.key.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr("key border colors",side(p.key,"Color"),[0,1,2,3].map(()=>C.line)); });
  const hm="hangman after one right and one wrong letter (hit key, miss key, revealed letter, lives)";
  sc("hangman: a key that hit is sage-soft with a sage border",hm,(p,d)=>{ if(!absent(d,"hit key",p.hit)) return; d.col("fill",p.hit.cs.backgroundColor,C["sage-soft"]); d.arr("border colors",side(p.hit,"Color"),[0,1,2,3].map(()=>C.sage)); });
  sc("hangman: a key that missed is blush-soft with a wrong-border border, rose-deep text and a line through it",hm,(p,d)=>{ if(!absent(d,"miss key",p.miss)) return; d.col("fill",p.miss.cs.backgroundColor,C["blush-soft"]); d.arr("border colors",side(p.miss,"Color"),[0,1,2,3].map(()=>C["wrong-border"])); d.col("text color",p.miss.cs.color,C["rose-deep"]); d.must("line-through",/line-through/.test(p.miss.cs.textDecorationLine),"text-decoration is "+p.miss.cs.textDecorationLine); });
  sc("hangman: a revealed letter is set in Fredoka",hm,(p,d)=>{ if(!absent(d,"revealed letter .hl",p.revealed)) return; d.eq("revealed letter font (first name)",fam(p.revealed),"Fredoka"); });
  sc("hangman: lives are 6 heart icons: the kept ones have a solid outline, one dotted heart for every wrong letter played, the rest solid",hm,(p,d)=>{ d.eq("number of heart icons",p.hearts.length,6); d.eq("at least one wrong letter was played",p.misses>=1,true); d.eq("hearts with a dotted outline (= wrong letters played: "+p.misses+")",p.hearts.filter(h=>h.dashed).length,p.misses); d.eq("hearts with a solid outline",p.hearts.filter(h=>!h.dashed).length,6-p.misses); });
 });
 await section("4g flashcards",async()=>{
  const fc="a flashcard with its answer shown (the three answer buttons)";
  const style=(d,label,o,fill,border)=>{ if(!absent(d,label,o)) return; d.col(`${label} fill`,o.cs.backgroundColor,C[fill]); d.arr(`${label} border colors`,side(o,"Color"),[0,1,2,3].map(()=>C[border])); d.arr(`${label} border widths`,o.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr(`${label} corner radii`,radii(o),["16px","16px","16px","16px"]); d.col(`${label} text color`,o.cs.color,C.ink); };
  sc("flashcards: the \"didn't know\" button has the wrong style (blush-soft fill, wrong-border border, 1.5px, radius 16)",fc,(p,d)=>style(d,"button #cdNo",p.no,"blush-soft","wrong-border"));
  sc("flashcards: the \"almost\" button has the default answer style (white fill, line border, 1.5px, radius 16)",fc,(p,d)=>style(d,"button #cdMid",p.mid,"white","line"));
  sc("flashcards: the \"knew it\" button has the correct style (sage-soft fill, sage border, 1.5px, radius 16)",fc,(p,d)=>style(d,"button #cdOk",p.ok,"sage-soft","sage"));
 });
 await section("4h words tab, inputs and sheets",async()=>{
  const words="the words tab (word cards, the group card)";
  sc("words tab: a word row is a white card with radius 24 and a 1px solid track border",words,(p,d)=>{ if(!absent(d,"word row #awMain li.wc (not in the group)",p.row)) return; d.col("fill",p.row.cs.backgroundColor,C.white); d.arr("corner radii",radii(p.row),["24px","24px","24px","24px"]); d.arr("border widths",p.row.bw,["1px","1px","1px","1px"]); d.arr("border colors",side(p.row,"Color"),[0,1,2,3].map(()=>C.track)); });
  sc("words tab: the group card is a white card with radius 24 and a 1px solid track border",words,(p,d)=>{ if(!absent(d,"group card details.grp.card2",p.group)) return; d.col("fill",p.group.cs.backgroundColor,C.white); d.arr("corner radii",radii(p.group),["24px","24px","24px","24px"]); d.arr("border widths",p.group.bw,["1px","1px","1px","1px"]); d.arr("border colors",side(p.group,"Color"),[0,1,2,3].map(()=>C.track)); });
  sc("words tab: the sentence / explanation toggles are secondary buttons (white, 1.5px line border, radius 14 or 16, Rubik 500 ink, at least 36 px high: the word card buttons are 36 px since round 1)",words,(p,d)=>{ if(!absent(d,"toggle button .extoggle",p.toggle)) return; secondaryLook(d,"toggle .extoggle",p.toggle,36); });
  const form="the words tab with one row typed and the English field focused";
  const inputLook=(d,label,o)=>{ if(!absent(d,label,o)) return; d.col(`${label} fill`,o.cs.backgroundColor,C.white); d.arr(`${label} border widths`,o.bw,["1.5px","1.5px","1.5px","1.5px"]); d.arr(`${label} border colors`,side(o,"Color"),[0,1,2,3].map(()=>C.line)); d.arr(`${label} corner radii`,radii(o),["14px","14px","14px","14px"]); fontIs(d,label,o,{fam:"Rubik",size:"16",color:"ink"}); };
  sc("inputs: the English and Hebrew fields of the add form are white, 1.5px line border, radius 14, Rubik 16px ink (the focused one has the focus outline, so its border is read on the other)",form,(p,d)=>{ inputLook(d,"Hebrew field",p.he); });
  sc("inputs: the explanation textarea of the add form is white, 1.5px line border, radius 14, Rubik 16px ink",form,(p,d)=>inputLook(d,"textarea.mx",p.mx));
  sc("inputs: the scope select of a game (#scopeSel) is white, 1.5px line border, radius 14, Rubik 16px ink","the quiz tab, before an answer",(p,d)=>inputLook(d,"select #scopeSel",p.select));
  sc("inputs: a focused field has a 2px solid rose-deep outline offset by 2px and no shadow",form,(p,d)=>{ d.must("the English field has focus",p.focused,"document.activeElement is not the field"); const o=p.en; d.eq("outline style",o.cs.outlineStyle,"solid"); d.eq("outline width",o.cs.outlineWidth,"2px"); d.col("outline color",o.cs.outlineColor,C["rose-deep"]); d.eq("outline offset",o.cs.outlineOffset,"2px"); d.eq("box-shadow",o.cs.boxShadow,"none"); });
  sc("sheets: the help dialog sheet is white with a 1px track border and top corners of 24 px, over a backdrop of rgba(58,53,72,0.4)","the help sheet open (a dialog over the page)",(p,d)=>{
   if(!absent(d,"sheet .helpsheet",p.sheet)) return; const sh=p.sheet; d.col("sheet fill",sh.cs.backgroundColor,C.white); d.arr("top corner radii",[radii(sh)[0],radii(sh)[1]],["24px","24px"]); d.eq("top border width",sh.bw[0],"1px"); d.col("top border color",sh.cs.borderTopColor,C.track);
   d.eq("backdrop color",p.overlay.cs.backgroundColor,"rgba(58, 53, 72, 0.4)");
  });
 });
 await section("4i whole screens: no shadow, gradient, opacity trick; text colors",async()=>{
  const eff=[], op=[], tc=[]; let elements=0, texts=0;
  for(const s of DATA.scans){
   elements+=s.counts.elements; texts+=s.counts.texts;
   for(const e of s.effects) eff.push({state:s.state,text:`${e.sel}  ${e.what}`});
   for(const o of s.opacity) if(!OPACITY_OK.some(x=>x.selector===o.sel)) op.push({state:s.state,text:`${o.sel}  opacity ${o.opacity}`});
   for(const t of s.textColor) tc.push({state:s.state,text:`${t.sel}  "${t.text}"  color ${colorName(t.color)}`});
  }
  console.log(`     (${DATA.scans.length} states scanned: ${elements} elements, ${texts} texts)`);
  const ok=DATA.scans.length>=TOTAL_STATES_MIN&&!Object.keys(DATA.failed).length;
  check("no element on any scanned screen has a box-shadow, a text-shadow, a drop-shadow filter or a gradient background (also ::before / ::after)",eff.length===0&&ok,grouped(eff).join("\n   ")+unreached());
  check("no element on any scanned screen has an opacity between 0 and 1 (OPACITY_OK is empty: no opacity tricks to fake a color)",op.length===0&&ok,grouped(op).join("\n   ")+unreached());
  check("every visible text on every scanned screen is ink, ink-muted, rose-deep or sage-deep (the only text colors of the kit); checked "+texts+" texts",tc.length===0&&ok&&texts>=200,grouped(tc).join("\n   ")+unreached()+(texts<200?`\n   only ${texts} texts were found (expected at least 200)`:""));
 });
 await section("5 page errors",async()=>{
  check("no page errors in the browser while the screens were visited",!!DATA.errors&&DATA.errors.length===0,DATA.errors?DATA.errors.join("|"):"the browser part did not finish");
  check("every state of the walk was reached (a state that is not reached hides the checks that need it)",Object.keys(DATA.failed).length===0&&DATA.order.length>=TOTAL_STATES_MIN,Object.keys(DATA.failed).map(n=>`${n}: ${DATA.failed[n]}`).join("\n   ")||`only ${DATA.order.length} states were visited`);
 });
 if(ref){ try{ await ref.close(); }catch(e){} }
 done();
})().catch(e=>{ check("the brand-screens test itself crashed",false,String(e&&e.stack||e)); done(); });
