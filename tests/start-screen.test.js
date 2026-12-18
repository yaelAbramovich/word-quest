"use strict";
// The splash screen and "the app always opens on the flashcards".
// Plan: docs/superpowers/plans/2026-12-17-splash-and-start-screen.md (Contract + Task 1, checks a to j; k is one extra).
// How it works: an init script (recorder) runs inside the page before the page's own scripts. It writes down the facts about
// #splash at DOMContentLoaded and at load, and when the splash and its class disappear, and what a tap hit. So nothing depends on
// how fast this machine is. Every wait is short and bounded, and a crash of the test itself becomes one FAIL line.
const {openApp,check,done}=require("./helpers");
const fs=require("fs"), os=require("os"), path=require("path");
const {stage}=require("../scripts/stage-site");
const ROOT=path.resolve(__dirname,"..");
const CREAM="rgb(251, 246, 240)", LOGO="brand/logo/wordmark.svg";
const J=x=>{ const s=JSON.stringify(x); return s&&s.length>420?s.slice(0,420)+"...":s; };

// ---- runs inside the page (serialized by Playwright, so it must not use anything from this file) ----
function recorder(){
 const facts=tag=>{
  const de=document.documentElement, el=document.getElementById("splash");
  const o={tag,t:Math.round(performance.now()),cls:de.className,vw:innerWidth,vh:innerHeight,exists:!!el,sa:navigator.standalone===true,rm:matchMedia("(prefers-reduced-motion: reduce)").matches};
  if(!el) return o;
  const cs=getComputedStyle(el), r=el.getBoundingClientRect(), imgs=[...el.querySelectorAll("img")], im=imgs[0], ir=im?im.getBoundingClientRect():null;
  return Object.assign(o,{first:!!document.body&&document.body.firstElementChild===el,display:cs.display,position:cs.position,bg:cs.backgroundColor,pe:cs.pointerEvents,an:cs.animationName,ad:cs.animationDuration,op:cs.opacity,ian:im?getComputedStyle(im).animationName:null,iad:im?getComputedStyle(im).animationDuration:null,idl:im?getComputedStyle(im).animationDelay:null,tag:[...el.querySelectorAll(".sp-tag span")].map(s=>{ const c=getComputedStyle(s); return {text:s.textContent.trim(),color:c.color,weight:c.fontWeight,family:c.fontFamily,an:c.animationName,ad:c.animationDuration,dl:c.animationDelay,op:c.opacity,left:Math.round(s.getBoundingClientRect().left),right:Math.round(s.getBoundingClientRect().right),dir:c.direction}; }),aria:el.getAttribute("aria-hidden"),rect:[r.left,r.top,r.width,r.height],nImgs:imgs.length,src:im?im.src:null,alt:im?im.getAttribute("alt"):null,nat:im?im.naturalWidth:0,irect:ir?[ir.left,ir.top,ir.width,ir.height]:null});
 };
 const f=window.__facts={};
 document.addEventListener("DOMContentLoaded",()=>{ try{ f.dcl=facts("dcl"); }catch(e){ f.dcl={err:String(e)}; } });
 window.addEventListener("load",()=>{ try{ f.load=facts("load"); }catch(e){ f.load={err:String(e)}; } });
 // when does the splash element (and the class on <html>) go away?
 new MutationObserver(()=>{
  if(!f.dcl||!f.dcl.exists) return;
  const t=Math.round(performance.now());
  if(f.goneAt===undefined&&!document.getElementById("splash")) f.goneAt=t;
  if(f.classGoneAt===undefined&&/\bsplash-on\b/.test(f.dcl.cls)&&!document.documentElement.classList.contains("splash-on")) f.classGoneAt=t;
 }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
 // was the splash on screen at the moment of a tap, and what did the tap hit?
 window.addEventListener("pointerdown",e=>{ f.tap={up:!!document.getElementById("splash")&&document.documentElement.classList.contains("splash-on"),target:(e.target.id||e.target.tagName||"")+""}; },true);
}
// "installed Home-Screen app" on an iPhone: Safari sets navigator.standalone to true
const asInstalled=()=>Object.defineProperty(navigator,"standalone",{value:true,configurable:true});
// an installed app on Android / a computer: only the media query display-mode: standalone is true
const asDisplayMode=()=>{ const orig=window.matchMedia.bind(window); window.matchMedia=q=>/display-mode\s*:\s*standalone/i.test(String(q))?{matches:true,media:String(q),onchange:null,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false;}}:orig(q); };

const plan=(o={})=>({storage:o.storage,script:o.script,before:async page=>{ if(o.reduced) await page.emulateMedia({reducedMotion:"reduce"}); await page.addInitScript(recorder); }});
const facts=page=>page.evaluate(()=>window.__facts||null);
const screenNow=page=>page.evaluate(()=>{   // which tab is active, is the flashcards start button visible, what is saved
 const on=document.querySelector(".tabs button.active"), s=document.getElementById("cdStart");
 const vis=e=>{ if(!e) return false; const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.visibility!=="hidden"&&cs.display!=="none"; };
 return {tab:on?on.dataset.tab:null,start:vis(s),saved:localStorage.getItem("wqTab")};
});
// waits (at most 4 s) until the splash element and its class are gone; false when they never go
async function waitGone(page){
 try{ await page.waitForFunction(()=>!document.getElementById("splash")&&!document.documentElement.classList.contains("splash-on"),null,{timeout:7000,polling:50}); return true; }
 catch(e){ return false; }
}
// time from "page ready" to "the splash element is gone" / "the class is gone", in ms (undefined when it never happened)
const goneMs=F=>({el:F&&F.dcl&&F.goneAt!==undefined?F.goneAt-F.dcl.t:undefined,cls:F&&F.dcl&&F.classGoneAt!==undefined?F.classGoneAt-F.dcl.t:undefined});
const between=(v,lo,hi)=>v!==undefined&&v>=lo&&v<=hi;

// a crash of the test itself is ONE fail line (not a dead file); the browser is always closed
async function withApp(label,p,fn){
 let app=null;
 try{ app=await openApp(p); await fn(app); }
 catch(e){ check(label+": the test itself crashed (this says nothing about the app)",false,String((e&&e.message)||e).split("\n")[0]); }
 if(app) try{ await app.close(); }catch(e){}
}

// the facts about the splash, checked one by one (used for the installed app, and in a shorter form for the others)
function splashFacts(who,F){
 const d=(F&&F.dcl)||{}, l=(F&&F.load)||{}, img=l.exists?l:d;   // the logo's size is final at "load"
 const hasEl=!!d.exists, why=hasEl?"":"  (there is no #splash element in the page)";
 check(`d. ${who}: <html> already has the class splash-on when the page is ready (the splash is decided in <head>)`,/\bsplash-on\b/.test(d.cls||""),J({cls:d.cls,sa:d.sa}));
 check(`d. ${who}: #splash is the first child of <body>, is displayed, and is position:fixed over the whole viewport`,hasEl&&d.first===true&&d.display!=="none"&&d.position==="fixed"&&Math.abs(d.rect[0])<=1&&Math.abs(d.rect[1])<=1&&Math.abs(d.rect[2]-d.vw)<=1&&Math.abs(d.rect[3]-d.vh)<=1,J({first:d.first,display:d.display,position:d.position,rect:d.rect,vw:d.vw,vh:d.vh})+why);
 check(`d. ${who}: the splash background is the cream color ${CREAM}`,hasEl&&d.bg===CREAM,J(d.bg)+why);
 check(`d. ${who}: the splash lets taps through (pointer-events:none) and is hidden from screen readers (aria-hidden="true")`,hasEl&&d.pe==="none"&&d.aria==="true",J({pe:d.pe,aria:d.aria})+why);
 check(`d. ${who}: the splash holds exactly one <img> with alt="" and src ending ${LOGO}`,hasEl&&d.nImgs===1&&d.alt===""&&typeof d.src==="string"&&d.src.endsWith(LOGO),J({n:d.nImgs,alt:d.alt,src:d.src})+why);
 check(`d. ${who}: the logo file really loaded (naturalWidth above 0)`,hasEl&&img.nat>0,J({nat:img.nat,from:img.tag})+why);
 const ir=img.irect||[0,0,0,0], cx=ir[0]+ir[2]/2, cy=ir[1]+ir[3]/2;
 check(`d. ${who}: the logo is at most 320px wide (and not tiny), centered across, and not below the middle of the screen`,hasEl&&!!img.irect&&ir[2]<=320.5&&ir[2]>=100&&Math.abs(cx-img.vw/2)<=2&&cy>=img.vh*0.3&&cy<=img.vh*0.505,J({irect:img.irect,vw:img.vw,vh:img.vh})+why);
 check(`d. ${who}: the animation is stwSplash and lasts 2.9s`,hasEl&&d.an==="stwSplash"&&d.ad==="2.9s",J({an:d.an,ad:d.ad})+why);
check(`d. ${who}: the splash is fully opaque from the first frame (the cream never fades in, so the app never shows through it)`,hasEl&&Number(d.op)===1,J({op:d.op})+why);
check(`d. ${who}: the logo rises in softly (animation stwRise, 0.7s, after 0.1s)`,hasEl&&d.ian==="stwRise"&&d.iad==="0.7s"&&d.idl==="0.1s",J({ian:d.ian,iad:d.iad,idl:d.idl})+why);
 const tg=d.tag||[], cols=tg.map(x=>x.color);
 check(`d. ${who}: under the logo the sentence is live text in three parts: Say it. / Play it. / Slay it.`,hasEl&&tg.length===3&&tg[0].text==="Say it."&&tg[1].text==="Play it."&&tg[2].text==="Slay it.",J(tg.map(x=>x.text))+why);
 check(`d. ${who}: the sentence is Rubik 500; 'Say it.' and 'Play it.' are ink-muted (rgb(94, 88, 112)), 'Slay it.' is rose-deep (rgb(164, 82, 77))`,hasEl&&tg.length===3&&tg.every(x=>x.weight==="500"&&/Rubik/.test(x.family))&&cols[0]==="rgb(94, 88, 112)"&&cols[1]==="rgb(94, 88, 112)"&&cols[2]==="rgb(164, 82, 77)",J(tg.map(x=>({w:x.weight,c:x.color,f:x.family.slice(0,24)})))+why);
 check(`d. ${who}: the beats come one after another: stwBeat 0.45s after 0.8s, stwBeat 0.45s after 1.1s, then stwPop 0.5s after 1.4s`,hasEl&&tg.length===3&&tg[0].an==="stwBeat"&&tg[0].ad==="0.45s"&&tg[0].dl==="0.8s"&&tg[1].an==="stwBeat"&&tg[1].ad==="0.45s"&&tg[1].dl==="1.1s"&&tg[2].an==="stwPop"&&tg[2].ad==="0.5s"&&tg[2].dl==="1.4s",J(tg.map(x=>[x.an,x.ad,x.dl]))+why);
 check(`d. ${who}: the sentence is hidden at the very start (it appears beat by beat)`,hasEl&&tg.length===3&&tg.every(x=>Number(x.op)===0),J(tg.map(x=>x.op))+why);
 check(`d. ${who}: the sentence reads left to right on the screen (the app is right-to-left, the English sentence is not): 'Say it.' then 'Play it.' then 'Slay it.'`,hasEl&&tg.length===3&&tg.every(x=>x.dir==="ltr")&&tg[0].left<tg[1].left&&tg[1].left<tg[2].left&&tg[0].right<=tg[1].left&&tg[1].right<=tg[2].left,J(tg.map(x=>({dir:x.dir,l:x.left,r:x.right})))+why);
 check(`d. ${who}: the sentence is centered under the logo (its middle is within 3px of the screen's middle)`,hasEl&&tg.length===3&&Math.abs((tg[0].left+tg[2].right)/2-d.vw/2)<=3,J({l:tg[0]&&tg[0].left,r:tg[2]&&tg[2].right,vw:d.vw})+why);
}

(async()=>{
 const guard=setTimeout(()=>{ check("the whole file finished in time",false,"stuck for 260 s"); done(); },260000);

 // ================= a normal browser (a computer, or Safari): the saved tab is "quiz" =================
 await withApp("normal browser",plan({storage:{wqTab:"quiz"}}),async({page,errors})=>{
  let F=await facts(page); const d=(F&&F.dcl)||{};
  let sc=await screenNow(page);
  check("a. the app opens on the flashcards although the last tab saved was quiz (cards tab is active, 'התחלת סבב' is shown)",sc.tab==="cards"&&sc.start===true,J(sc));
  // c. no splash in a normal browser
  check("c. normal browser: #splash exists in the page but is display:none",d.exists===true&&d.display==="none",J({exists:d.exists,display:d.display}));
  check("c. normal browser: <html> has no splash-on class",!/\bsplash-on\b/.test(d.cls||""),J(d.cls));
  const cover=await page.evaluate(()=>{ const sp=document.getElementById("splash"), hit=(x,y)=>{ const e=document.elementFromPoint(x,y); return !!(e&&sp&&sp.contains(e)); }; const b=document.querySelector("[data-tab=cards]").getBoundingClientRect(); return {middle:hit(innerWidth/2,innerHeight/2),tab:hit(b.left+b.width/2,b.top+b.height/2),box:sp?sp.getBoundingClientRect().width*sp.getBoundingClientRect().height:0}; });
  check("c. normal browser: nothing covers the page (the middle of the screen and the tab bar are not under the splash, it takes no room)",!cover.middle&&!cover.tab&&cover.box===0,J(cover));
  // the two keyframes (same in every browser)
  const kf=await page.evaluate(()=>{ const out={}; const walk=rules=>{ for(const r of rules){ if(r.type===CSSRule.KEYFRAMES_RULE){ const m={}; for(const k of r.cssRules) k.keyText.split(",").forEach(t=>{ m[t.trim()]=k.style.getPropertyValue("opacity"); }); out[r.name]=m; } else if(r.cssRules) walk(r.cssRules); } }; for(const s of document.styleSheets){ try{ walk(s.cssRules); }catch(e){} } return out; });
  const a=kf.stwSplash||{}, b=kf.stwSplashStatic||{};
  check("d. @keyframes stwSplash: opacity 1 at 0% and 83%, 0 at 100% (solid from the first frame, hold until 2.4 s, fade out 0.5 s)",a["0%"]==="1"&&a["83%"]==="1"&&a["100%"]==="0",J(kf.stwSplash)||"there is no @keyframes stwSplash");
  for(const nm of ["stwRise","stwBeat","stwPop"]){ const k=kf[nm]||{}; check(`d. @keyframes ${nm}: opacity 0 at 0%, 1 at 100% (fades in)`,k["0%"]==="0"&&k["100%"]==="1",J(kf[nm])||`there is no @keyframes ${nm}`); }
  check("h. @keyframes stwSplashStatic (reduced motion): opacity 1 until the end, 0 at 100%",(b["0%"]===undefined||b["0%"]==="1")&&b["100%"]==="0",J(kf.stwSplashStatic)||"there is no @keyframes stwSplashStatic");
  // b. the tab is still saved while using the app
  await page.click("[data-tab=quiz]",{timeout:3000});
  sc=await screenNow(page);
  check("b. the last tab is still saved while using the app (wqTab is quiz right after clicking the quiz tab)",sc.saved==="quiz"&&sc.tab==="quiz",J(sc));
  await page.reload();
  sc=await screenNow(page);
  check("a. after switching to quiz and reloading, the app opens on the flashcards again",sc.tab==="cards"&&sc.start===true,J(sc));
  await page.evaluate(()=>localStorage.removeItem("wqTab")); await page.reload();
  sc=await screenNow(page);
  check("a. a device with no saved tab opens on the flashcards too (not the crossword)",sc.tab==="cards"&&sc.start===true,J(sc));
  // g. ?splash shows the splash in a normal browser, and removes it
  const base=page.url().split("?")[0];
  await page.goto(base+"?splash");
  F=await facts(page); const g=(F&&F.dcl)||{};
  check("g. ?splash in a normal browser: the splash is shown (splash-on on <html>, #splash displayed)",/\bsplash-on\b/.test(g.cls||"")&&g.exists===true&&!!g.display&&g.display!=="none",J({cls:g.cls,exists:g.exists,display:g.display}));
  const gone=await waitGone(page); F=await facts(page); const gm=goneMs(F);
  check("g. ?splash: the splash removes itself (element and class are gone) and not instantly (between 2 s and 4.5 s after the page was ready)",g.exists===true&&gone&&between(gm.el,2000,4500)&&between(gm.cls,2000,4500),J({gone,gm}));
  await page.goto(base);
  F=await facts(page);
  check("g. a plain load after a ?splash visit has no splash again (the address decides, nothing is remembered)",!/\bsplash-on\b/.test(((F&&F.dcl)||{}).cls||""),J(F&&F.dcl&&F.dcl.cls));
  check("i. no page errors (normal browser)",errors.length===0,errors.join("|"));
 });

 // ================= an installed app (navigator.standalone) with quiz saved =================
 await withApp("installed app",plan({storage:{wqTab:"quiz"},script:asInstalled}),async({page,errors})=>{
  let F=await facts(page);
  splashFacts("installed app",F);
  // f. the splash goes away, the flashcards are there
  const gone=await waitGone(page); F=await facts(page); const m=goneMs(F);
  check("f. installed app: the splash element is removed about 2.9-3.4 s later (not instantly, and within 4.5 s of the page being ready)",!!(F.dcl&&F.dcl.exists)&&gone&&between(m.el,2000,4500),J({gone,ms:m.el}));
  check("f. installed app: the class splash-on is removed from <html> too",!!(F.dcl&&F.dcl.exists)&&gone&&between(m.cls,2000,4500),J({gone,ms:m.cls}));
  const sc=await screenNow(page);
  check("f. installed app: after the splash the flashcards are showing (cards tab active, 'התחלת סבב' visible) although quiz was saved",sc.tab==="cards"&&sc.start===true,J(sc));
  check("i. no page errors (installed app)",errors.length===0,errors.join("|"));
 });

 // ================= an installed app: a tap while the splash is still on screen =================
 await withApp("tap during splash",plan({script:asInstalled}),async({page,errors})=>{
  const pre=await page.evaluate(()=>{ const bt=document.querySelector("[data-tab=quiz]").getBoundingClientRect(), x=bt.left+bt.width/2, y=bt.top+bt.height/2, hit=document.elementFromPoint(x,y), sp=document.getElementById("splash"); return {x,y,hitIsQuizTab:!!(hit&&hit.closest("[data-tab=quiz]")),hitInSplash:!!(hit&&sp&&sp.contains(hit))}; });
  await page.mouse.click(pre.x,pre.y);
  const F=await facts(page), sc=await screenNow(page);
  check("e. a tap on a tab button works: the quiz tab becomes active and is saved",pre.hitIsQuizTab&&sc.tab==="quiz"&&sc.saved==="quiz",J({pre,sc}));
  check("e. ...and that tap happened while the splash was still on screen and hit the tab button (the splash lets taps through)",!!(F.tap&&F.tap.up)&&!pre.hitInSplash&&pre.hitIsQuizTab&&F.tap.target!=="splash"&&F.tap.target!=="IMG",J({tap:F.tap,pre}));
  check("i. no page errors (tap during splash)",errors.length===0,errors.join("|"));
 });

 // ================= reduced motion =================
 await withApp("reduced motion",plan({script:asInstalled,reduced:true}),async({page,errors})=>{
  let F=await facts(page); const d=(F&&F.dcl)||{};
  const why=d.exists?"":"  (there is no #splash element in the page)", rm=d.rm?"":"  (reduced motion was NOT emulated)";
  check("h. reduced motion: the splash is shown and its animation is stwSplashStatic (no fade)",d.exists===true&&d.display!=="none"&&/\bsplash-on\b/.test(d.cls||"")&&d.an==="stwSplashStatic",J({display:d.display,cls:d.cls,an:d.an})+why+rm);
  check("h. reduced motion: the animation lasts 0.8s",d.exists===true&&d.ad==="0.8s",J(d.ad)+why+rm);
  check("h. reduced motion: the logo and the sentence do not move or fade in (no animation on them, and the sentence is visible at once)",d.exists===true&&d.ian==="none"&&(d.tag||[]).length===3&&d.tag.every(x=>x.an==="none"&&Number(x.op)===1),J({ian:d.ian,tag:(d.tag||[]).map(x=>[x.an,x.op])})+why+rm);
  const gone=await waitGone(page); F=await facts(page); const m=goneMs(F);
  check("h. reduced motion: the splash still goes away by itself (element and class removed, not instantly, within 3 s)",d.exists===true&&gone&&between(m.el,250,3000)&&between(m.cls,250,3000),J({gone,m}));
  check("i. no page errors (reduced motion)",errors.length===0,errors.join("|"));
 });

 // ================= an installed app that only says display-mode: standalone (Android, a computer) =================
 await withApp("display-mode standalone",plan({script:asDisplayMode}),async({page,errors})=>{
  const F=await facts(page), d=(F&&F.dcl)||{};
  check("k. an installed app that only reports (display-mode: standalone) also gets the splash",/\bsplash-on\b/.test(d.cls||"")&&d.exists===true&&d.display!=="none"&&d.sa===false,J({cls:d.cls,exists:d.exists,display:d.display,sa:d.sa}));
  check("i. no page errors (display-mode)",errors.length===0,errors.join("|"));
 });

 // ================= j. the files =================
 try{
  const html=fs.readFileSync(path.join(ROOT,"index.html"),"utf8");
  const vers=[...html.matchAll(/(?:src|href)="[^"]+\?v=(\d+)"/g)].map(m=>m[1]);
  check("j. index.html carries ?v=69 on all 15 files (the stylesheet and 14 scripts), and no other number",vers.length===15&&vers.every(v=>v==="69"),vers.join());
  const scripts=[...html.matchAll(/<script src="([^"?]+)/g)].map(m=>m[1]);
  check("j. no new script file: still the same 14 scripts, none of them a splash file",scripts.length===14&&!scripts.some(s=>/splash/i.test(s)),scripts.join());
  const head=(html.match(/<head>([\s\S]*?)<\/head>/)||[,""])[1];
  const inline=[...head.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(t=>/splash/.test(t)).join("\n");
  check("j. an inline <script> in <head> decides about the splash (splash-on, standalone, animationend and the 3400 ms fallback)",["splash-on","standalone","animationend","3400"].every(t=>inline.includes(t)),"missing: "+["splash-on","standalone","animationend","3400"].filter(t=>!inline.includes(t)).join(", "));
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"wq-splash-"));
  let staged=[], stopped="";
  try{ staged=stage(ROOT,tmp); }catch(e){ stopped="staging stopped: "+String((e&&e.message)||e); }   // for example: the page names a file that does not exist
  finally{ fs.rmSync(tmp,{recursive:true,force:true}); }
  check("j. the real site stages the splash image "+LOGO+" (the page refers to it, so it is published)",!stopped&&staged.includes(LOGO),stopped||"staged: "+staged.join());
 }catch(e){ check("j. the files: the test itself crashed (this says nothing about the app)",false,String((e&&e.message)||e).split("\n")[0]); }

 // ---- m. after a restore or a merge of a backup the app must show the Words tab ONCE (backup.js asks for it through sessionStorage "wqStartOnce"; the next start honors it and forgets it) ----
 await withApp("m",plan(),async app=>{
  const p=app.page, again=async()=>{ await p.reload(); try{ await p.waitForSelector(".tabs button.active",{timeout:4000}); }catch(e){} return screenNow(p); };
  await p.evaluate(()=>sessionStorage.setItem("wqStartOnce","addwords"));
  const a=await again(), left=await p.evaluate(()=>sessionStorage.getItem("wqStartOnce"));
  check("m. a one-time start tab (wqStartOnce=addwords) opens the Words tab, and it is used up",a.tab==="addwords"&&left===null,J({a,left}));
  const b=await again();
  check("m. the start after that is the flashcards again",b.tab==="cards"&&b.start===true,J(b));
  await p.evaluate(()=>sessionStorage.setItem("wqStartOnce","nope"));
  const c=await again(), left2=await p.evaluate(()=>sessionStorage.getItem("wqStartOnce"));
  check("m. a one-time start tab that is not a tab is ignored: the flashcards open, and it is used up",c.tab==="cards"&&c.start===true&&left2===null,J({c,left2}));
  const src=fs.readFileSync(path.join(ROOT,"backup.js"),"utf8");
  check("m. backup.js asks for the Words tab through the one-time marker in both places (restore everything, and add to what is here)",(src.match(/sessionStorage\.setItem\("wqStartOnce","addwords"\)/g)||[]).length===2,String((src.match(/wqStartOnce/g)||[]).length));
 });

 clearTimeout(guard);
 done();
})();
