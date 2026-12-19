const {openApp,check,done}=require("./helpers");
// Flashcards, round 1 (owner's list, item 4):
//  (a) the sentence-sound switch #cdSent is an icon-only button next to "?", as high as the list; the direction button #cdDir is ONE slim row (40 px) under the bar
//  (b) BUG: after switching the direction (עברית ← אנגלית) the button "הצגת תשובה" did nothing
//  (c) no chip label "כרטיסיות", the counter is "x/y" under the progress bar
//  (d) "הצגת תשובה" sits directly under the word
//  (e) after the answer: the word's sound button left of the word (same line), the pencil left of the sentence, the three answer buttons below it, 44 px high
const mk=(w,he)=>({w,he,m:"הסבר קצר",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const near=(a,b,t)=>Math.abs(a-b)<=t;
// geometry helpers, run in the page: the box of an element (R) and the box of its text (T)
const R=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}; },sel);
const ICON=(p,name)=>p.evaluate(n=>{ const d=document.createElement("div"); d.innerHTML=wqIcon(n,20); return d.innerHTML; },name);   // an icon as the browser serializes it (self-closing tags become <line></line>)
const T=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const g=document.createRange(); g.selectNodeContents(e); const r=g.getBoundingClientRect(); return {l:r.left,r:r.right,t:r.top,b:r.bottom,cx:r.left+r.width/2,cy:r.top+r.height/2}; },sel);
(async()=>{
 const names=["zza","zzb","zzc","zzd"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_cards:"group"}}); const p=app.page; p.setDefaultTimeout(4000);
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });
 await p.click("[data-tab=cards]");

 // ================= (a) the top bar =================
 const bar=await p.evaluate(()=>{ const g=document.querySelector("#view .gbar"); if(!g) return null; const sel=g.querySelector("#scopeSel"), q=g.querySelector(".helpbtn"), s=g.querySelector("#cdSent"); const R=e=>{ const r=e.getBoundingClientRect(); return {t:r.top,h:r.height,w:r.width,l:r.left}; };
  return {hasSent:!!s,sel:R(sel),q:R(q),s:s?R(s):null,text:s?s.textContent.trim():null,svg:s?!!s.querySelector("svg.ic"):false,tag:s?s.tagName:null,cls:s?s.className:null,type:s?s.getAttribute("type"):null,label:s?s.getAttribute("aria-label"):null,title:s?s.getAttribute("title"):null,pressed:s?s.getAttribute("aria-pressed"):null,html:s?s.innerHTML:null,
   inTools:s?!!s.closest(".tools"):null,order:[...g.children].map(c=>c.id||c.className)}; });
 check("A1. #cdSent is in the top bar (.gbar), next to the ? button, as an icon button (.gbtn)",!!bar&&bar.hasSent&&bar.tag==="BUTTON"&&/gbtn/.test(bar.cls)&&bar.order.join()==="scopeSel,helpbtn,cdSent"&&!bar.inTools,JSON.stringify(bar));
 check("A2. #cdSent has NO text: only an icon (svg), type=button",!!bar&&bar.text===""&&bar.svg&&bar.type==="button",JSON.stringify(bar&&[bar.text,bar.svg,bar.type]));
 check("A3. the list, the ? button and #cdSent are on ONE line and exactly the same height (44 px)",!!bar&&bar.s&&near(bar.s.h,bar.sel.h,0.5)&&near(bar.q.h,bar.sel.h,0.5)&&near(bar.sel.h,44,0.5)&&near(bar.s.t,bar.sel.t,0.5)&&near(bar.q.t,bar.sel.t,0.5),JSON.stringify(bar&&[bar.sel,bar.q,bar.s]));
 check("A4. on (the default): the icon is 'sound', aria-label 'משפטים: פועל' (= the title), aria-pressed=true",!!bar&&bar.html===(await ICON(p,"sound"))&&bar.html!==(await ICON(p,"sound-off"))&&bar.label==="משפטים: פועל"&&bar.title===bar.label&&bar.pressed==="true",JSON.stringify(bar&&[bar.label,bar.title,bar.pressed]));

 // it still switches the sentence sound
 await p.click("#cdStart"); await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 let said=await p.evaluate(()=>window.__said.flat().filter(Boolean));
 check("A5. with the switch on, revealing a card reads the sentence",said.some(t=>/is here today/.test(t)),JSON.stringify(said));
 await p.click("#cdOk");
 await p.click("#cdSent");
 const off=await p.evaluate(()=>{ const s=document.getElementById("cdSent"); return {html:s.innerHTML,label:s.getAttribute("aria-label"),title:s.getAttribute("title"),pressed:s.getAttribute("aria-pressed"),text:s.textContent.trim(),stored:localStorage.getItem("wqCardSent")}; });
 check("A6. after a click: the icon is 'sound-off', aria-label 'משפטים: כבוי', aria-pressed=false, still no text, and it is saved",off.html===(await ICON(p,"sound-off"))&&off.html!==(await ICON(p,"sound"))&&off.label==="משפטים: כבוי"&&off.title===off.label&&off.pressed==="false"&&off.text===""&&off.stored==="0",JSON.stringify(off));
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 said=await p.evaluate(()=>window.__said.flat().filter(Boolean).join(" "));
 check("A7. with the switch off, revealing a card does not read the sentence",said.indexOf("is here today")===-1,said);
 await p.reload(); await p.click("[data-tab=cards]");
 const re=await p.evaluate(()=>{ const s=document.getElementById("cdSent"); return {label:s.getAttribute("aria-label"),pressed:s.getAttribute("aria-pressed"),html:s.innerHTML}; });
 check("A8. after a reload the switch is still off (label, aria-pressed and icon)",re.label==="משפטים: כבוי"&&re.pressed==="false"&&re.html===(await ICON(p,"sound-off")),JSON.stringify(re));
 await p.click("#cdSent");
 const on2=await p.evaluate(()=>{ const s=document.getElementById("cdSent"); return {label:s.getAttribute("aria-label"),pressed:s.getAttribute("aria-pressed"),html:s.innerHTML,stored:localStorage.getItem("wqCardSent")}; });
 check("A9. it can be turned on again (label, aria-pressed, icon and storage)",on2.label==="משפטים: פועל"&&on2.pressed==="true"&&on2.html===(await ICON(p,"sound"))&&on2.stored==="1",JSON.stringify(on2));
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });

 // the direction button: ONE slim row under the bar, 40 px
 const dir=await p.evaluate(()=>{ const g=document.querySelector("#view .gbar").getBoundingClientRect(), d=document.getElementById("cdDir"), r=d.getBoundingClientRect(), row=d.closest(".tools"); return {h:r.height,t:r.top,gbarBottom:g.bottom,text:d.textContent.trim(),rowKids:row?row.children.length:null,rowH:row?row.getBoundingClientRect().height:null,rows:document.querySelectorAll("#view .tools").length}; });
 check("A10. #cdDir keeps its text 'אנגלית ← עברית'",dir.text==="אנגלית ← עברית",dir.text);
 check("A11. #cdDir is alone in ONE slim row (one .tools row), 40 px high",dir.rowKids===1&&dir.rows===1&&near(dir.h,40,0.5)&&dir.rowH<=42,JSON.stringify(dir));
 check("A12. that row is UNDER the bar",dir.t>=dir.gbarBottom-0.5&&dir.t-dir.gbarBottom<=24,JSON.stringify(dir));

 // ================= (b) the direction bug =================
 // the original direction first
 await p.click("#cdStart");
 check("B1. the original direction (אנגלית ← עברית): a card shows the English word and 'הצגת תשובה' is there",(await p.textContent(".cdcard .word")).trim().startsWith("zz")&&!(await p.$eval("#cdShow",e=>e.hidden)));
 await p.click("#cdShow");
 const open1=await p.evaluate(()=>({back:!document.getElementById("cdBack").hidden,ans:!document.getElementById("cdAns").hidden,show:document.getElementById("cdShow").hidden,ansText:(document.querySelector("#cdBack .ans")||{}).textContent}));
 check("B2. the original direction: pressing it shows the answer and the three answer buttons",open1.back&&open1.ans&&open1.show&&/^תרגום/.test(open1.ansText||""),JSON.stringify(open1));
 // THE BUG: the answer is open, then the direction is switched: the card is drawn again and 'הצגת תשובה' must work again
 const counter0=await p.textContent(".cdleft");
 await p.click("#cdDir");
 const afterSwitch=await p.evaluate(()=>({dir:localStorage.getItem("wqCardDir"),mark:document.getElementById("cdDir").textContent.trim(),show:!document.getElementById("cdShow").hidden,ans:document.getElementById("cdAns").hidden,back:document.getElementById("cdBack").hidden,front:(document.querySelector(".cdcard .word")||{}).textContent}));
 check("B3. switched to עברית ← אנגלית: the card is drawn again with the Hebrew word, the answer closed and 'הצגת תשובה' visible",afterSwitch.dir==="he"&&afterSwitch.mark==="עברית ← אנגלית"&&afterSwitch.show&&afterSwitch.ans&&afterSwitch.back&&/^תרגום/.test(afterSwitch.front||""),JSON.stringify(afterSwitch));
 check("B4. the switch does not change the counter",(await p.textContent(".cdleft"))===counter0,counter0+" -> "+(await p.textContent(".cdleft")));
 await p.click("#cdShow");
 const open2=await p.evaluate(()=>({back:!document.getElementById("cdBack").hidden,ans:!document.getElementById("cdAns").hidden,show:document.getElementById("cdShow").hidden,ansText:(document.querySelector("#cdBack .ans")||{}).textContent,btns:[...document.querySelectorAll("#cdAns button")].map(b=>b.id+":"+Math.round(b.getBoundingClientRect().height))}));
 check("B5. עברית ← אנגלית: pressing 'הצגת תשובה' shows the English answer and the three answer buttons",open2.back&&open2.ans&&open2.show&&/^zz/.test(open2.ansText||"")&&open2.btns.length===3,JSON.stringify(open2));
 const tc=async sel=>{ try{ await p.click(sel,{timeout:1500}); return true; }catch(e){ return false; } };   // a click that cannot fail the whole run (a stuck screen must be reported by a check, not by a crash)
 await tc("#cdOk");
 await tc("#cdShow");
 check("B6. עברית ← אנגלית: the next card works too",await p.evaluate(()=>!document.getElementById("cdAns").hidden&&!document.getElementById("cdBack").hidden));
 // and back: the same switch the other way, with the answer open
 await tc("#cdDir");
 await tc("#cdShow");
 const open3=await p.evaluate(()=>({dir:localStorage.getItem("wqCardDir"),back:!document.getElementById("cdBack").hidden,ans:!document.getElementById("cdAns").hidden,ansText:(document.querySelector("#cdBack .ans")||{}).textContent}));
 check("B7. switching back to אנגלית ← עברית with the answer open: 'הצגת תשובה' works there too",open3.dir==="en"&&open3.back&&open3.ans&&/^תרגום/.test(open3.ansText||""),JSON.stringify(open3));
 // a switch BEFORE any answer is shown, and on the first screen
 await tc("#cdOk");
 await tc("#cdDir"); await tc("#cdShow");
 check("B8. switching before the answer is shown: it works",await p.evaluate(()=>!document.getElementById("cdAns").hidden));
 await tc("#cdDir");   // back to en (also the stored value for the next checks)
 check("B9. no page errors so far",app.errors.length===0,app.errors.join("|"));
 await p.evaluate(()=>localStorage.setItem("wqCardDir","en"));
 await p.reload(); await p.click("[data-tab=cards]"); await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });

 // ================= (d) + (e) the card layout =================
 await p.click("#cdStart");
 const pre={word:await R(p,".cdcard .word"),sound:await R(p,".cdcard .sound"),show:await R(p,"#cdShow"),inCard:await p.evaluate(()=>!!document.querySelector(".cdcard #cdShow"))};
 check("D1. 'הצגת תשובה' is INSIDE the card, right under the word and its sound button (gap 0-24 px)",pre.inCard&&pre.show.t>=Math.max(pre.word.b,pre.sound.b)-0.5&&pre.show.t-Math.max(pre.word.b,pre.sound.b)<=24,JSON.stringify(pre));
 check("D2. 'הצגת תשובה' is still the main button (56 px high)",near(pre.show.h,56,0.5),String(pre.show.h));
 const wt=await T(p,".cdcard .word"), sb=await R(p,".cdcard .sound");
 check("E1. before the answer: the word's sound button is on the LEFT of the word, on the same line (centers within 6 px)",sb.r<=wt.l+0.5&&Math.abs(sb.cy-wt.cy)<=6,JSON.stringify([sb,wt]));
 await p.click("#cdShow");
 const wt2=await T(p,".cdcard .word"), sb2=await R(p,".cdcard .sound");
 check("E2. after the answer: the sound button is still on the LEFT of the word, on the same line (centers within 6 px)",sb2.r<=wt2.l+0.5&&Math.abs(sb2.cy-wt2.cy)<=6,JSON.stringify([sb2,wt2]));
 check("E3. the word does not jump when the answer is revealed",near(wt2.t,wt.t,1)&&near(wt2.l,wt.l,1)&&near(sb2.t,sb.t,1),JSON.stringify([wt,wt2,sb,sb2]));
 const ex=await R(p,"#cdBack .example"), pen=await R(p,"#cdBack [data-exedit]"), snd=await R(p,"#cdBack [data-sw]");
 check("E4. the pencil (edit) is on the LEFT of the sentence",!!pen&&!!ex&&pen.r<=ex.l+0.5,JSON.stringify([pen,ex]));
 check("E5. the pencil is vertically inside the sentence box",!!pen&&!!ex&&pen.t>=ex.t-0.5&&pen.b<=ex.b+0.5,JSON.stringify([pen,ex]));
 check("E6. the small sentence-sound button sits with the pencil, on the left of the sentence too (same column)",!!snd&&!!pen&&snd.r<=ex.l+0.5&&Math.abs(snd.l-pen.l)<=2&&snd.t>=ex.t-0.5&&snd.b<=ex.b+0.5,JSON.stringify([snd,pen,ex]));
 check("E7. the two small buttons are not bigger than 44 px",!!pen&&!!snd&&pen.w<=44.5&&pen.h<=44.5&&snd.w<=44.5&&snd.h<=44.5,JSON.stringify([pen.w,pen.h,snd.w,snd.h]));
 const bt=await p.evaluate(()=>["cdNo","cdMid","cdOk"].map(i=>{ const r=document.getElementById(i).getBoundingClientRect(); return {id:i,t:r.top,h:r.height,l:r.left}; }));
 check("E8. the three answer buttons are BELOW the sentence box",bt.length===3&&bt.every(b=>b.t>=ex.b-0.5),JSON.stringify([bt,ex.b]));
 check("E9. ... and they are 44 px high (not 56)",bt.every(b=>near(b.h,44,0.5)),JSON.stringify(bt.map(b=>b.h)));
 check("E10. ... in one row",bt.every(b=>near(b.t,bt[0].t,0.5)));
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("[data-sw]");   // the small button still works (the sentence-sound click is handled for it)
 check("E12. the small sentence-sound button still speaks the word and the sentence",(await p.evaluate(()=>window.__said.flat().join(" "))).includes("is here today"));
 await p.click("#cdOk");

 // the same layout in the other direction (Hebrew word on the front, no sound button there)
 await p.click("#cdDir");
 const preHe={w:await R(p,".cdcard .word"),s:await R(p,"#cdShow"),sound:await p.evaluate(()=>!!document.querySelector(".cdcard .sound"))}; preHe.gap=preHe.s.t-preHe.w.b;
 check("D3. עברית ← אנגלית: 'הצגת תשובה' is right under the Hebrew word (gap 0-24 px)",preHe.gap>=-0.5&&preHe.gap<=24,JSON.stringify(preHe));
 await p.click("#cdShow");
 const he={ex:await R(p,"#cdBack .example"),pen:await R(p,"#cdBack [data-exedit]"),btn:[await R(p,"#cdNo"),await R(p,"#cdMid"),await R(p,"#cdOk")]};
 check("E13. עברית ← אנגלית: the pencil is left of the sentence, the answer buttons below it, 44 px",!!he.pen&&he.pen.r<=he.ex.l+0.5&&he.pen.t>=he.ex.t-0.5&&he.pen.b<=he.ex.b+0.5&&he.btn.every(b=>b.t>=he.ex.b-0.5&&near(b.h,44,0.5)),JSON.stringify(he));
 await p.click("#cdDir"); await p.evaluate(()=>localStorage.setItem("wqCardDir","en"));
 check("E14. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close();

 // ================= (c) the progress: no chip, the counter x/y under the bar (19 cards) =================
 const app2=await openApp(); const q=app2.page; q.setDefaultTimeout(4000);
 await q.click("[data-tab=cards]");
 const intro=await q.textContent("#cdBody");
 check("C0. round 2: the start screen has no `n כרטיסים בסבב` line any more (the list above says how many); only the start button is left",!/כרטיסים בסבב/.test(intro)&&!!(await q.$("#cdBody #cdStart"))&&!(await q.$("#cdBody .sub")),intro.trim());
 await q.click("#cdStart");
 const scr=await q.evaluate(()=>({chip:document.querySelectorAll("#view .qchip").length,viewText:document.getElementById("view").textContent.replace(/\s+/g," "),old:/נשארו/.test(document.getElementById("cdBody").textContent)}));
 check("C1. no 'כרטיסיות' label (no chip) on the card screen",scr.chip===0&&!scr.viewText.includes("כרטיסיות"),JSON.stringify(scr));
 check("C2. the old text 'נשארו N כרטיסים' is gone",!scr.old);
 const geo=await q.evaluate(()=>{ const b=document.querySelector("#cdBody .qprogress"), c=document.querySelector("#cdBody .cdleft"); if(!b||!c) return null; const rb=b.getBoundingClientRect(), rc=c.getBoundingClientRect(); return {barH:rb.height,barB:rb.bottom,cT:rc.top,cB:rc.bottom,font:parseFloat(getComputedStyle(c).fontSize),barW:rb.width,fill:b.firstElementChild?b.firstElementChild.style.width:null}; });
 check("C3. the progress bar is kept (6 px high) and the counter is UNDER it (gap 0-24 px)",!!geo&&near(geo.barH,6,0.5)&&geo.cT>=geo.barB-0.5&&geo.cT-geo.barB<=24,JSON.stringify(geo));
 check("C4. the counter text is at least 12 px",!!geo&&geo.font>=12,JSON.stringify(geo));
 const seen=[], fills=[];
 let g=0;
 for(;g<40&&!(await q.$("#cdBody .cdsum"));g++){
  const t=(await q.textContent(".cdleft")).replace(/\s+/g,"");
  seen.push(t); fills.push(await q.$eval("#cdBody .qprogress > div",e=>e.style.width));
  await q.click("#cdShow"); await q.click("#cdOk");
 }
 check("C5. the counter counts up with every answered card: 1/19, 2/19, 3/19 ... 19/19",seen.length===19&&seen.every((t,i)=>t===`${i+1}/19`),seen.join(" "));
 check("C6. the progress bar fills as the cards are answered (0% at the first card, growing)",fills.length===19&&fills[0]==="0%"&&fills.every((f,i)=>i===0||parseFloat(f)>=parseFloat(fills[i-1]))&&parseFloat(fills[18])>90,fills.join(" "));
 const sum=await q.evaluate(()=>({chip:document.querySelectorAll(".qchip").length,count:(document.querySelector(".qtop .qcount")||{}).textContent,bar:!!document.querySelector("#cdBody .qprogress[role=progressbar]")}));
 check("C7. round 5: the summary header is only the count 'ידעת 19 מתוך 19' (no chip, no cheer-up sentence) and the progress bar",sum.chip===0&&sum.count==="ידעת 19 מתוך 19"&&sum.bar,JSON.stringify(sum));
 check("C8. no page errors (19 cards)",app2.errors.length===0,app2.errors.join("|"));
 await app2.close(); done();
})();
