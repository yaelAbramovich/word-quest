const {openApp,check,done}=require("./helpers");
// add form: 2-line explanation, one field per sentence + "＋ משפט". Edit box: compact fields, one row per sentence, ✕ clears a line.
(async()=>{
 const app=await openApp(); const p=app.page;
 const toastText=()=>p.textContent("#toast, .toast");
 await p.click("[data-tab=addwords]");
 await p.click("details.adder:not(.vbox) summary");
 await p.click("#awRow");
 check("add form: the explanation is a 2-line text box",await p.$eval("#awRows textarea.mx",t=>t.rows===2));
 check("add form: a new row has one sentence field and a ＋ משפט button",(await p.$$("#awRows .sin")).length===1&&!!(await p.$("#awRows [data-addsent]")));
 await p.fill("#awRows [data-f=en]","zzfirst"); await p.fill("#awRows [data-f=he]","ראשון");
 await p.fill("#awRows textarea.mx","הסבר\nבשורה שנייה");
 await p.locator("#awRows .sin").first().fill("The zzfirst one is here.");
 await p.click("#awRows [data-addsent]");
 check("add form: ＋ משפט adds a second field",(await p.$$("#awRows .sin")).length===2);
 check("add form: the first sentence keeps its text",(await p.locator("#awRows .sin").first().inputValue())==="The zzfirst one is here.");
 const second=p.locator("#awRows .sin").nth(1);
 await second.fill("Another zzfirst sentence."); await second.press("Enter");
 check("add form: Enter does not put a line break in a sentence",!(await second.inputValue()).includes("\n"));
 await p.click("#awSave");
 const saved=await p.evaluate(()=>{ const w=allWords.find(x=>x.w==="zzfirst"); return w&&{he:w.he,m:w.m,exs:w.exs}; });
 check("add form: the word is saved with both sentences and the 2-line explanation",!!saved&&saved.exs.length===2&&saved.m.includes("בשורה שנייה")&&saved.he==="ראשון",JSON.stringify(saved));

 // edit box
 await p.click('[data-edit="zzfirst"]'); await p.waitForSelector("#edW");
 const bw=await p.locator("#edW").boundingBox(), bh=await p.locator("#edHe").boundingBox(), bm=await p.locator("#edM").boundingBox(), bx=await p.locator(".editbox").boundingBox();
 check("edit: the word and its translation are side by side, each narrower than half the box",Math.abs(bw.y-bh.y)<6&&bw.width<bx.width/2&&bh.width<bx.width/2,JSON.stringify([bw,bh]));
 check("edit: the explanation is a 2-line box as wide as the edit box",await p.$eval("#edM",t=>t.tagName==="TEXTAREA"&&t.rows===2)&&bm.width>bx.width*0.85,JSON.stringify(bm));
 check("edit: no big sentences text area; one row per sentence",!(await p.$("#edEx"))&&(await p.$$(".editbox .sin")).length===2);
 const s0=await p.locator(".editbox .sin").nth(0).boundingBox(), s1=await p.locator(".editbox .sin").nth(1).boundingBox();
 check("edit: the two sentences are on different rows",s1.y>s0.y+s0.height-2,JSON.stringify([s0,s1]));
 // ✕ clears a sentence; an empty row is not saved
 await p.locator(".editbox .srow").first().locator("[data-clr]").click();
 check("edit: ✕ empties that sentence",(await p.locator(".editbox .sin").first().inputValue())==="");
 await p.click("[data-edsave]");
 check("edit: the emptied sentence is not saved",await p.evaluate(()=>{ const w=allWords.find(x=>x.w==="zzfirst"); return w.exs.length===1&&w.exs[0]==="Another zzfirst sentence."; }));
 // ＋ משפט in the edit box keeps typed text and adds a row
 await p.click('[data-edit="zzfirst"]'); await p.waitForSelector("#edW");
 await p.locator(".editbox .sin").first().fill("Typed before adding.");
 await p.click(".editbox [data-addsent]");
 check("edit: ＋ משפט adds a row and keeps what was typed",(await p.$$(".editbox .sin")).length===2&&(await p.locator(".editbox .sin").first().inputValue())==="Typed before adding.");
 await p.locator(".editbox .sin").nth(1).fill("Third sentence.");
 await p.click("[data-edsave]");
 check("edit: both sentences are saved in order",await p.evaluate(()=>JSON.stringify(allWords.find(x=>x.w==="zzfirst").exs))===JSON.stringify(["Typed before adding.","Third sentence."]));
 // ✕ on the word / translation: required fields are still required
 await p.click('[data-edit="zzfirst"]'); await p.waitForSelector("#edW");
 await p.locator("#edW").locator("xpath=..").locator("[data-clr]").click();
 check("edit: ✕ empties the word field",(await p.inputValue("#edW"))==="");
 await p.click("[data-edsave]");
 check("edit: an empty word is refused and the box stays open",(await toastText()).includes("צריך לכתוב מילה")&&await p.isVisible("#edW"));
 await p.fill("#edW","zzfirst");
 await p.locator("#edHe").locator("xpath=..").locator("[data-clr]").click();
 await p.click("[data-edsave]");
 check("edit: an empty translation is refused",(await toastText()).includes("צריך לכתוב משמעות")&&await p.isVisible("#edW"));
 await p.locator("#edM").locator("xpath=..").locator("[data-clr]").click();
 check("edit: ✕ empties the explanation",(await p.inputValue("#edM"))==="");
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
