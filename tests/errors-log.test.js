const {openApp,check,done}=require("./helpers");
// Round 5 (owner: "I had some game crash"): the app writes down its own errors, and a screen that fails to draw does not leave a dead page.
//  - the last 8 errors are kept on the phone (key wqErrors): the message, the file and line, the first lines of the stack, the tab; nothing of the person's words
//  - Settings has a box `שגיאות באפליקציה` ONLY when there is something written down: a copy button and a clear button
//  - a screen whose render throws shows `משהו השתבש במסך הזה` with `ניסיון נוסף`, and trying again works
const J=JSON.stringify;
(async()=>{
 const app=await openApp(); const p=app.page; p.setDefaultTimeout(6000);
 await p.evaluate(()=>{ window.__copied=null; window.copyText=async(t)=>{ window.__copied=t; }; });
 const list=()=>p.evaluate(()=>wqErrors.list());
 check("A1. a clean app has no errors written down, and Settings has no error box",(await list()).length===0&&await (async()=>{ await p.click("#stgBtn"); await p.waitForSelector(".stgsheet"); const has=!!(await p.$(".stgsheet .errbox")); await p.click("#stgClose"); return !has; })());

 // an error in the page (a timer that throws) and an unhandled promise rejection
 await p.evaluate(()=>{ setTimeout(()=>{ throw new Error("boom one"); },0); Promise.reject(new Error("boom two")); }); await p.waitForTimeout(300);
 const a=await list();
 check("B1. both are written down: the message, where, the first lines of the stack, the time and the tab",a.length===2&&a.some(x=>/boom one/.test(x.m)&&/:\d+:\d+$/.test(x.w))&&a.some(x=>x.m==="boom two"&&x.w==="promise")&&a.every(x=>x.t&&typeof x.s==="string"&&"tab" in x&&x.s.split(" | ").length<=4),J(a));
 check("B2. the line holds no more than a few hundred characters each (nothing big is stored)",a.every(x=>J(x).length<700),J(a.map(x=>J(x).length)));
 await p.evaluate(()=>{ for(let i=0;i<12;i++) wqErrors.add("many "+i,"x:1:1","s"); });
 const many=await list();
 check("B3. only the last 8 are kept",many.length===8&&many[7].m==="many 11"&&many[0].m==="many 4",J(many.map(x=>x.m)));
 await p.evaluate(()=>wqErrors.clear()); await p.evaluate(()=>{ wqErrors.add("for the box","c.js:1:1","at a | at b"); });

 // Settings
 await p.click("#stgBtn"); await p.waitForSelector(".stgsheet .errbox");
 const box=await p.evaluate(()=>{ const b=document.querySelector(".stgsheet .errbox"); return {text:b.textContent.replace(/\s+/g," ").trim(),btns:[...b.querySelectorAll("button")].map(x=>x.textContent.trim()),order:[...document.querySelectorAll(".stgsheet .bkpanel > *")].map(e=>e.className||e.tagName)}; });
 check("C1. with an error written down Settings shows the box: `שגיאות באפליקציה`, how many (1), and the buttons `העתקה` and `ניקוי`",/שגיאות באפליקציה/.test(box.text)&&/נשמרו 1 שגיאות/.test(box.text)&&J(box.btns)===J(["העתקה","ניקוי"]),J(box));
 await p.click("#errCopy");
 const copied=await p.evaluate(()=>window.__copied);
 check("C2. `העתקה` copies the errors as text that can be sent (a list with the message and the place)",!!copied&&JSON.parse(copied)[0].m==="for the box"&&JSON.parse(copied)[0].w==="c.js:1:1",String(copied).slice(0,120));
 await p.click("#errClear"); await p.waitForTimeout(150);
 check("C3. `ניקוי` clears them and the box goes away",(await list()).length===0&&!(await p.$(".stgsheet .errbox")),J(await list()));
 await p.click("#stgClose");

 // a screen that fails to draw
 await p.evaluate(()=>{ window.__real=games.quiz.render; games.quiz.render=()=>{ throw new Error("render broke"); }; });
 await p.click("[data-tab=quiz]"); await p.waitForSelector("#viewRetry");
 const dead=await p.evaluate(()=>({text:document.getElementById("view").textContent.replace(/\s+/g," ").trim(),err:wqErrors.list().map(x=>[x.m,x.w]),tabs:document.querySelectorAll(".tabs button").length}));
 check("D1. a screen that cannot be drawn says `משהו השתבש במסך הזה`, offers `ניסיון נוסף`, the tabs still work, and the error is written down with the screen's name",/משהו השתבש במסך הזה/.test(dead.text)&&/ניסיון נוסף/.test(dead.text)&&dead.tabs===6&&J(dead.err)===J([["render broke","render:quiz"]]),J(dead));
 await p.evaluate(()=>{ games.quiz.render=window.__real; });
 await p.click("#viewRetry"); await p.waitForTimeout(250);
 const ok=await p.evaluate(()=>({retry:!!document.getElementById("viewRetry"),content:document.getElementById("view").children.length>0}));
 check("D2. after the fault is gone `ניסיון נוסף` draws the screen",!ok.retry&&ok.content,J(ok));
 await p.click("[data-tab=cards]"); await p.waitForSelector("#cdStart");
 check("D3. the other screens were never affected",!!(await p.$("#cdStart")));
 await app.close(); done();
})().catch(e=>{ check("the errors-log test itself crashed",false,String(e&&e.stack||e)); done(); });
