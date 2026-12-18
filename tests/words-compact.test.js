const {openApp,check,done}=require("./helpers");
// Words screen, round 1 (owner's list, item 3): (a) the two statistics sentences are ONE line and the word card is shorter, (b) an icon and its text are on the
// same line centers, (c) the icon-only buttons of a word card are 36 px squares, (d) the buttons of the add-words section are icons only, 40 px, in ONE row,
// and the save button is not shown (hidden) until there is a row to save.
const mk=(w,he,m,exs)=>({w,he,m,ex:exs[0]||"",exs,custom:1});
// the heights the cards had BEFORE this change, measured at 390 px wide with exactly the data below (the old code gave 245.6 / 245.6 / 182):
// the new card must be at least 25 px shorter than each of them
const OLD={two:245.6,pct:245.6,fresh:182};
const NONLETTER=s=>!/[\p{L}\p{N}]/u.test(s);
(async()=>{
 const day="2026-11-01";
 const stats={zznine:Array.from({length:9},()=>[1,day]),zztwo:[[1,day],[0,day]],zzten:Array.from({length:10},(_,i)=>[i<8?1:0,day])};
 const app=await openApp({storage:{
  wqCustom:[mk("zznine","תשע","הסבר בעברית על המילה",["The zznine is here."]),mk("zzten","עשר","",[]),mk("zznew","חדשה","",["A sentence."]),mk("zztwo","שתיים","",["Two."]),mk("zzgone","הוסרה","",[])],
  wqStats:stats,wqHidden:["zzgone"],wqGroup:{name:"קבוצה",words:["zznine","zznew","zztwo"]}}});
 const p=app.page;
 await p.click("[data-tab=addwords]");
 const li=n=>p.locator(`#awMain > li:has(b[dir=ltr]:text-is("${n}"))`);

 // ---------- (a) one line of statistics, a shorter card ----------
 const lines=n=>li(n).evaluate(e=>[...e.querySelectorAll(".st2.lbl")].map(x=>{
  const r=document.createRange(); r.selectNodeContents(x);
  const tops=new Set([...r.getClientRects()].filter(q=>q.width>0).map(q=>Math.round(q.top/3)));   // one distinct top = one line (3 px buckets)
  return {text:x.textContent.trim(),h:Math.round(x.getBoundingClientRect().height*10)/10,lines:tops.size,kids:x.children.length};
 }));
 const nine=await lines("zznine"), two=await lines("zztwo"), ten=await lines("zzten");
 check("9 attempts: ONE statistics element holds both parts, joined by ' · '",nine.length===1&&nine[0].text==="תרגלת 9 מתוך 10 · עוד תרגול אחד ונדע כמה המילה חזקה",JSON.stringify(nine));
 check("2 attempts: the same, with the plural wording",two.length===1&&two[0].text==="תרגלת 2 מתוך 10 · עוד 8 תרגולים ונדע כמה המילה חזקה",JSON.stringify(two));
 check("that statistics element is ONE line at 390 px (one line box, under 22 px high)",nine[0]&&two[0]&&nine[0].lines===1&&two[0].lines===1&&nine[0].h<22&&two[0].h<22,JSON.stringify([nine,two]));
 check("10 attempts: the percentage form is still one single line",ten.length===1&&ten[0].text.startsWith("80%")&&ten[0].lines===1,JSON.stringify(ten));
 const hs=await p.evaluate(()=>{ const o={}; for(const l of document.querySelectorAll("#awMain > li")) o[l.querySelector("b").textContent]=Math.round(l.getBoundingClientRect().height*10)/10; return o; });
 check(`a card with the two-part statistics is at least 25 px shorter than before (old ${OLD.two}, now ${hs.zznine})`,hs.zznine<=OLD.two-25,JSON.stringify(hs));
 check(`a card with the percentage is at least 25 px shorter than before (old ${OLD.pct}, now ${hs.zzten})`,hs.zzten<=OLD.pct-25,JSON.stringify(hs));
 check(`a card of a new word is at least 25 px shorter than before (old ${OLD.fresh}, now ${hs.zznew})`,hs.zznew<=OLD.fresh-25,JSON.stringify(hs));

 // ---------- (b) an icon and its text share one center line ----------
 // the vertical center of the icon (or mark) and the vertical center of the text next to it, inside the same element
 const gap=(n,sel,iconSel)=>li(n).evaluate((e,[sel,iconSel])=>{
  const el=e.querySelector(sel); if(!el) return null;
  const ic=el.querySelector(iconSel); if(!ic) return null;
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT); let tn=null; for(let x;(x=w.nextNode());){ if(x.nodeValue.trim()&&!ic.contains(x)){ tn=x; break; } }
  if(!tn) return null;
  const r=document.createRange(); r.selectNodeContents(tn); const t=r.getBoundingClientRect(), i=ic.getBoundingClientRect();
  return {icon:Math.round((i.top+i.height/2)*10)/10,text:Math.round((t.top+t.height/2)*10)/10,diff:Math.abs((i.top+i.height/2)-(t.top+t.height/2))};
 },[sel,iconSel]);
 const help=await gap("zznine",".tot .y","svg.ic");
 check("the 'עזרות' line: its hint icon and its text are centered on the same line (centers differ by at most 2 px)",!!help&&help.diff<=2,JSON.stringify(help));
 const okc=await gap("zznine",".tot .g",".mk"), badc=await gap("zznine",".tot .r",".mk");
 check("the success count and its ✓ mark, the mistake count and its ✕ mark: centered on the same line (at most 2 px)",!!okc&&!!badc&&okc.diff<=2&&badc.diff<=2,JSON.stringify([okc,badc]));
 const tg1=await gap("zznine","[data-extoggle]","svg.ic"), tg2=await gap("zznine","[data-mtoggle]","svg.ic");
 check("the toggles 'משפטים (n)' and 'הסבר': the icon and the text are centered on the same line (at most 2 px)",!!tg1&&!!tg2&&tg1.diff<=2&&tg2.diff<=2,JSON.stringify([tg1,tg2]));
 check("the icon lines are flex rows centered on the cross axis (inline-flex, which computes to flex for a flex item; align-items:center)",await li("zznine").evaluate(e=>[".tot .y",".tot .g",".tot .r"].every(s=>{ const c=getComputedStyle(e.querySelector(s)); return /^(inline-)?flex$/.test(c.display)&&c.alignItems==="center"; })),JSON.stringify(await li("zznine").evaluate(e=>[".tot .y",".tot .g",".tot .r"].map(s=>{ const c=getComputedStyle(e.querySelector(s)); return [s,c.display,c.alignItems]; }))));

 // ---------- (c) icon-only buttons of a word card: 36 px squares; buttons with text: 36 px high ----------
 const btns=(sel)=>p.locator(sel).evaluateAll(list=>list.map(b=>{ const r=b.getBoundingClientRect(); return {k:b.getAttribute("data-edit")!=null?"edit":b.hasAttribute("data-hide")?"known":b.hasAttribute("data-copy")?"copy":b.hasAttribute("data-delword")?"del":b.hasAttribute("data-say")?"say":b.hasAttribute("data-restore")?"restore":b.hasAttribute("data-grpdone")?"done":(b.getAttribute("data-extoggle")!=null||b.getAttribute("data-mtoggle")!=null)?"toggle":"?",t:b.textContent.trim(),w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,aria:b.getAttribute("aria-label"),title:b.title}; }));
 let all=await btns("#awMain > li button");
 const iconOnly=all.filter(b=>NONLETTER(b.t)), texted=all.filter(b=>!NONLETTER(b.t));
 check("the word cards have icon-only buttons (edit, known, copy, delete, sound)",["edit","known","copy","del","say"].every(k=>iconOnly.some(b=>b.k===k)),JSON.stringify(iconOnly.map(b=>b.k)));
 check("every icon-only button of a word card is a 36 x 36 square",iconOnly.length>0&&iconOnly.every(b=>Math.abs(b.w-36)<=0.5&&Math.abs(b.h-36)<=0.5),JSON.stringify(iconOnly.filter(b=>Math.abs(b.w-36)>0.5||Math.abs(b.h-36)>0.5)));
 check("they keep their accessible name and tooltip",iconOnly.every(b=>b.aria&&b.title),JSON.stringify(iconOnly.filter(b=>!b.aria||!b.title)));
 check("the toggles that have words keep their words and are 36 px high",texted.length>0&&texted.every(b=>/[\p{L}]/u.test(b.t)&&Math.abs(b.h-36)<=0.5),JSON.stringify(texted));
 await li("zznine").locator("[data-extoggle]").click();
 all=await btns("#awMain > li:has(b[dir=ltr]:text-is(\"zznine\")) .ex-line button");
 check("the copy button of an opened sentence is a 36 x 36 square too",all.length===1&&Math.abs(all[0].w-36)<=0.5&&Math.abs(all[0].h-36)<=0.5&&!!all[0].aria,JSON.stringify(all));
 await p.evaluate(()=>{ const g=document.querySelector("#grpBox"); if(g) g.open=true; });
 const grp=await btns("#grpBox .grpl li button");
 check("the group card: the 'סיימתי ללמוד' button and the icon buttons follow the same sizes",grp.some(b=>b.k==="done"&&Math.abs(b.h-36)<=0.5)&&grp.filter(b=>NONLETTER(b.t)).every(b=>Math.abs(b.w-36)<=0.5&&Math.abs(b.h-36)<=0.5),JSON.stringify(grp));
 await p.click("[data-filter=removed]");
 const rem=await btns("#awMain > li button");
 check("a removed word: the restore, its trash and its sound are 36 x 36 squares (round 2: restore has no text any more)",rem.some(b=>b.k==="restore"&&Math.abs(b.h-36)<=0.5)&&rem.filter(b=>NONLETTER(b.t)).length>=2&&rem.filter(b=>NONLETTER(b.t)).every(b=>Math.abs(b.w-36)<=0.5&&Math.abs(b.h-36)<=0.5),JSON.stringify(rem));
 await p.click("[data-filter=all]");

 // ---------- (d) the add-words buttons ----------
 await p.click("details.adder:not(.vbox) summary");
 const bx=sel=>p.evaluate(s=>{ const b=document.querySelector(s); if(!b) return null; const r=b.getBoundingClientRect(); return {tag:b.tagName,w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,top:Math.round(r.top*10)/10,left:Math.round(r.left*10)/10,txt:b.textContent.trim(),aria:b.getAttribute("aria-label"),title:b.getAttribute("title"),hidden:b.hidden,shown:r.width>0&&r.height>0,svg:!!b.querySelector("svg.ic")}; },sel);
 check("at first #awSave is hidden (the hidden attribute, not just disabled) and takes no room",await p.evaluate(()=>{ const b=document.getElementById("awSave"); return !!b&&b.hidden&&b.getBoundingClientRect().width===0; }),JSON.stringify(await bx("#awSave")));
 let up=await bx("#awUp"), add=await bx("#awRow");
 check("the image button #awUp and the add button #awRow exist, with no visible text, an icon, an aria-label and a title",!!up&&!!add&&NONLETTER(up.txt)&&NONLETTER(add.txt)&&up.svg&&add.svg&&!!up.aria&&!!up.title&&!!add.aria&&!!add.title,JSON.stringify([up,add]));
 check("the labels keep the old words: 'הוספת מילה חדשה' and 'העלאת תמונה'",!!up&&!!add&&add.aria.includes("הוספת מילה חדשה")&&add.title.includes("הוספת מילה חדשה")&&up.aria.includes("העלאת תמונה")&&up.title.includes("העלאת תמונה"),JSON.stringify([up,add]));
 await p.click("#awRow");
 let save=await bx("#awSave"); add=await bx("#awRow"); up=await bx("#awUp");
 check("after pressing add-a-word the save button is shown",!!save&&!save.hidden&&save.shown,JSON.stringify(save));
 check("#awSave is icon only too: no visible text, an icon, aria-label with 'שמירה' and a title",!!save&&NONLETTER(save.txt)&&save.svg&&!!save.aria&&save.aria.includes("שמירה")&&!!save.title,JSON.stringify(save));
 const sq=[up,add,save];
 check("the three add buttons are 40 x 40 squares",sq.every(b=>b&&Math.abs(b.w-40)<=0.5&&Math.abs(b.h-40)<=0.5),JSON.stringify(sq));
 check("they are in ONE row (same top within 2 px)",sq.every(b=>b)&&Math.max(...sq.map(b=>b.top))-Math.min(...sq.map(b=>b.top))<=2,JSON.stringify(sq));
 await p.setViewportSize({width:320,height:700});
 const sq2=[await bx("#awUp"),await bx("#awRow"),await bx("#awSave")];
 check("...and they never wrap, even on a 320 px wide screen",sq2.every(b=>b&&b.shown)&&Math.max(...sq2.map(b=>b.top))-Math.min(...sq2.map(b=>b.top))<=2&&await p.evaluate(()=>getComputedStyle(document.querySelector(".awbar")).flexWrap==="nowrap"),JSON.stringify(sq2));
 await p.setViewportSize({width:390,height:800});
 // the image button opens the file chooser
 const [fc]=await Promise.all([p.waitForEvent("filechooser",{timeout:5000}).catch(()=>null),p.click("#awUp").catch(()=>{})]);
 check("pressing the image button opens the file chooser",!!fc);
 // hidden again when the rows are empty / removed
 await p.click("#awRows [data-del]");
 check("deleting the only row hides the save button again",(await bx("#awSave")).hidden&&!(await bx("#awSave")).shown,JSON.stringify(await bx("#awSave")));
 await p.click("#awRow"); await p.click("#awRow");
 check("two rows: it is shown",(await bx("#awSave")).shown);
 await p.click("#awRows [data-del]");
 check("deleting one of two rows keeps it shown",(await bx("#awSave")).shown);
 await p.fill("#awRows [data-f=en]","zzcompact"); await p.fill("#awRows [data-f=he]","קומפקטי");
 await p.click("#awSave");
 check("saving a word works, and afterwards the save button is hidden again",await p.evaluate(()=>!!allWords.find(w=>w.w==="zzcompact"))&&(await bx("#awSave")).hidden&&!(await bx("#awSave")).shown,JSON.stringify(await bx("#awSave")));
 await p.click("#awRow");
 await p.click("[data-tab=quiz]"); await p.click("[data-tab=addwords]");
 check("coming back to the tab with a row nobody typed in: the row is gone and the save button is hidden",(await p.$$("#awRows .wr")).length===0&&(await bx("#awSave")).hidden);
 // an image import that finds words shows it (the text recognition is replaced by a fake: no network)
 await p.evaluate(()=>{ window.Tesseract={createWorker:async()=>({recognize:async()=>({data:{text:window.__ocr}}),terminate:async()=>{}})}; window.__ocr=""; });
 await p.click("details.adder:not(.vbox) summary");
 await p.setInputFiles("#awFile",{name:"words.png",mimeType:"image/png",buffer:Buffer.from("not really a picture")});
 await p.waitForFunction(()=>/לא זיהיתי/.test(document.getElementById("awSt").textContent),null,{timeout:8000}).catch(()=>{});
 check("an image import that finds no words leaves the save button hidden",(await bx("#awSave")).hidden&&!(await bx("#awSave")).shown,(await p.textContent("#awSt"))+" "+JSON.stringify(await bx("#awSave")));
 await p.evaluate(()=>{ window.__ocr="apple תפוח\npear אגס"; });
 await p.setInputFiles("#awFile",{name:"words2.png",mimeType:"image/png",buffer:Buffer.from("not really a picture")});
 await p.waitForFunction(()=>window.wqAddRows.rows().length===2,null,{timeout:8000}).catch(()=>{});
 save=await bx("#awSave");
 check("an image import that produced rows shows the save button",(await p.evaluate(()=>window.wqAddRows.rows().length))===2&&!!save&&!save.hidden&&save.shown,JSON.stringify(save)+" "+(await p.textContent("#awSt")));
 await p.click("#awSave");
 check("saving the imported words hides it again",await p.evaluate(()=>!!allWords.find(w=>w.w==="apple")&&!!allWords.find(w=>w.w==="pear"))&&(await bx("#awSave")).hidden&&!(await bx("#awSave")).shown,JSON.stringify(await bx("#awSave")));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
