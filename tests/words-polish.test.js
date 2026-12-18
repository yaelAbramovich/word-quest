const {openApp,check,done}=require("./helpers");
// icon-only action bar in one row, right-to-left explanation, centered progress with a friendly one-line text (the two sentences are joined by a small bullet)
const mk=(w,he,m,exs)=>({w,he,m,ex:exs[0]||"",exs,custom:1});
(async()=>{
 const day="2026-11-01";
 const stats={zznine:Array.from({length:9},()=>[1,day]),zztwo:[[1,day],[0,day]],zzten:Array.from({length:10},(_,i)=>[i<8?1:0,day])};
 const app=await openApp({storage:{wqCustom:[mk("zznine","תשע","הסבר בעברית על המילה",["The zznine is here."]),mk("zztwo","שתיים","",[]),mk("zzten","עשר","",[]),mk("zzgone","הוסרה","",[])],wqStats:stats,wqHidden:["zzgone"]}}); const p=app.page;
 await p.click("[data-tab=addwords]");
 const li=n=>p.locator(`#awMain > li:has(b[dir=ltr]:text-is("${n}"))`);
 // 1. icon buttons
 const bar=await li("zznine").locator(".wc-acts button").evaluateAll(b=>b.map(x=>{ const r=x.getBoundingClientRect(); return {t:x.textContent.trim(),title:x.title,aria:x.getAttribute("aria-label"),y:Math.round(r.y),h:Math.round(r.height)}; }));
 check("the action bar has 4 buttons",bar.length===4,JSON.stringify(bar));
 check("the buttons are icons only (no words) and each has a tooltip and an accessible name",bar.every(b=>b.t.length<=2&&b.title&&b.aria),JSON.stringify(bar));
 check("all four buttons are on the same row",new Set(bar.map(b=>b.y)).size===1,JSON.stringify(bar));
 await p.click("[data-filter=removed]");
 const rem=await p.locator("#awMain > li").first().locator(".wc-acts button").evaluateAll(b=>b.map(x=>({t:x.textContent.trim(),svg:!!x.querySelector("svg.ic"),aria:x.getAttribute("aria-label")})));
 check("removed words (round 2): the way back is ONE icon-only button (no text, an accessible name החזרה) in the action row",rem.length===1&&rem[0].t===""&&rem[0].svg&&rem[0].aria==="החזרה",JSON.stringify(rem));
 const remRow=await p.locator("#awMain > li").first().locator(".togs button").evaluateAll(b=>b.map(x=>({t:x.textContent.trim(),svg:!!x.querySelector("svg.ic"),aria:x.getAttribute("aria-label"),say:x.hasAttribute("data-say"),del:x.hasAttribute("data-delword")})));
 const si=remRow.findIndex(x=>x.say), di=remRow.findIndex(x=>x.del);
 check("removed words (round 2): the trash is an icon-only button with a name, in the first row, RIGHT AFTER the speaker",si>=0&&di===si+1&&remRow[di].t===""&&remRow[di].svg&&remRow[di].aria==="מחיקה לצמיתות",JSON.stringify(remRow));
 await p.click("[data-filter=all]");
 // 2. explanation is right-to-left, sentences stay left-to-right
 await li("zznine").locator("[data-mtoggle]").click(); await li("zznine").locator("[data-extoggle]").click();
 const dirs=await li("zznine").evaluate(e=>({m:getComputedStyle(e.querySelector(".mtxt .sent")).direction,ma:getComputedStyle(e.querySelector(".mtxt .sent")).textAlign,s:getComputedStyle(e.querySelector(".ex-line:not(.mtxt) .sent")).direction}));
 check("the explanation is right-to-left and right-aligned",dirs.m==="rtl"&&["right","start"].includes(dirs.ma),JSON.stringify(dirs));
 check("English sentences stay left-to-right",dirs.s==="ltr",JSON.stringify(dirs));
 // 3. centered progress + friendly text (round 1: the two sentences are ONE line joined by a small bullet; the details are in words-compact.test.js)
 const lay=await li("zznine").evaluate(e=>{ const q=s=>e.querySelector(s).getBoundingClientRect(), c=e.getBoundingClientRect(), d=q(".dots"), rows=[...e.querySelectorAll(".st2.lbl")].map(x=>x.getBoundingClientRect()), tot=q(".st2.tot");
  return {cx:Math.round(c.x+c.width/2),dx:Math.round(d.x+d.width/2),dots:d.y,l1:rows[0].y,tot:tot.y,txt:[...e.querySelectorAll(".st2.lbl")].map(x=>x.textContent.trim()),all:e.textContent}; });
 check("the dots are centered in the card",Math.abs(lay.cx-lay.dx)<=6,JSON.stringify(lay));
 check("friendly text: ONE line, 'תרגלת 9 מתוך 10 · עוד תרגול אחד ונדע כמה המילה חזקה'",lay.txt.length===1&&lay.txt[0]==="תרגלת 9 מתוך 10 · עוד תרגול אחד ונדע כמה המילה חזקה",JSON.stringify(lay.txt));
 check("order: dots, then the text line, then the success/error counts",lay.dots<lay.l1&&lay.l1<lay.tot,JSON.stringify(lay));
 check("the old wording 'בלמידה' is gone",!lay.all.includes("בלמידה"));
 const t2=await li("zztwo").evaluate(e=>[...e.querySelectorAll(".st2.lbl")].map(x=>x.textContent.trim()));
 check("2 attempts: 'תרגלת 2 מתוך 10 · עוד 8 תרגולים ונדע כמה המילה חזקה'",t2.length===1&&t2[0]==="תרגלת 2 מתוך 10 · עוד 8 תרגולים ונדע כמה המילה חזקה",JSON.stringify(t2));
 const t10=await li("zzten").evaluate(e=>[...e.querySelectorAll(".st2.lbl")].map(x=>x.textContent.trim()));
 check("10 attempts: the percentage is shown as before",t10.length===1&&t10[0].startsWith("80%"),JSON.stringify(t10));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
