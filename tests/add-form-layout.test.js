const {openApp,check,done}=require("./helpers");
// add form: ＋ for a sentence at the left of the sentence field (last row only), a separator, then the icon-only buttons (image, ＋ new word, save) on one row; the save button is hidden until there is a row
(async()=>{
 const app=await openApp(); const p=app.page;
 await p.click("[data-tab=addwords]"); await p.click("details.adder:not(.vbox) summary");
 check("with no rows, the save button is hidden (not just disabled) and the add-a-word button is available",await p.$eval("#awSave",b=>b.hidden&&b.getBoundingClientRect().width===0)&&!(await p.$eval("#awRow",b=>b.disabled)));
 await p.click("#awRow");
 check("a new word row has one sentence field and one small ＋ button",(await p.$$("#awRows .sin")).length===1&&(await p.$$("#awRows [data-addsent]")).length===1);
 const pos=async()=>p.evaluate(()=>{ const s=document.querySelector("#awRows .sin").getBoundingClientRect(), a=document.querySelector("#awRows [data-addsent]").getBoundingClientRect(); return {sx:s.x,ax:a.x,aw:Math.round(a.width),ah:Math.round(a.height)}; });
 let q=await pos();
 check("the ＋ is at the LEFT of the sentence field and is small",q.ax<q.sx&&q.aw<=44&&q.ah<=44,JSON.stringify(q));
 check("the ＋ button has an accessible name",(await p.getAttribute("#awRows [data-addsent]","aria-label"))==="הוספת משפט");
 await p.locator("#awRows .sin").first().fill("First sentence.");
 await p.click("#awRows [data-addsent]");
 check("pressing ＋ adds a second field below, keeping the first text",(await p.$$("#awRows .sin")).length===2&&(await p.locator("#awRows .sin").first().inputValue())==="First sentence.");
 check("only the LAST sentence row has the ＋ button",(await p.$$("#awRows [data-addsent]")).length===1&&await p.evaluate(()=>{ const rows=[...document.querySelectorAll("#awRows .srow")]; return !!rows[rows.length-1].querySelector("[data-addsent]")&&!rows[0].querySelector("[data-addsent]"); }));
 check("the sentence fields keep the same width (the first row has a spacer)",await p.evaluate(()=>{ const f=[...document.querySelectorAll("#awRows .fld")].filter(x=>x.querySelector(".sin")).map(x=>Math.round(x.getBoundingClientRect().width)); return f.length===2&&f[0]===f[1]; }));
 // bottom bar
 const bar=await p.evaluate(()=>{ const a=document.querySelector("#awRow").getBoundingClientRect(), s=document.querySelector("#awSave").getBoundingClientRect(), sep=document.querySelector(".awsep"), rows=document.querySelector("#awRows").getBoundingClientRect(); return {at:document.querySelector("#awRow").getAttribute("aria-label")||"",st:document.querySelector("#awSave").getAttribute("aria-label")||"",txt:document.querySelector("#awRow").textContent.trim()+document.querySelector("#awSave").textContent.trim(),ay:Math.round(a.y),sy:Math.round(s.y),sep:sep?Math.round(sep.getBoundingClientRect().y):null,rowsEnd:Math.round(rows.bottom),save:document.querySelector("#awSave").disabled||document.querySelector("#awSave").hidden}; });
 check("the two buttons show no words; their accessible names are 'הוספת מילה חדשה' and 'שמירה'",bar.at.includes("הוספת מילה חדשה")&&bar.st.includes("שמירה")&&!/[\p{L}\p{N}]/u.test(bar.txt),JSON.stringify(bar));
 check("the two buttons are on the same row",bar.ay===bar.sy,JSON.stringify(bar));
 check("a separator is between the rows and the buttons",bar.sep!==null&&bar.sep>=bar.rowsEnd-1&&bar.sep<bar.ay,JSON.stringify(bar));
 check("the save button is shown and enabled once there is a row",bar.save===false);
 // a word can be saved
 await p.fill("#awRows [data-f=en]","zzlayout"); await p.fill("#awRows [data-f=he]","פריסה");
 await p.click("#awSave");
 check("saving adds the word with its sentence",await p.evaluate(()=>{ const w=allWords.find(x=>x.w==="zzlayout"); return !!w&&w.exs.length===1&&w.exs[0]==="First sentence."; }));
 await p.click("#awRow"); await p.click("#awRow");
 check("＋ הוספת מילה חדשה adds one row each time",(await p.$$("#awRows .wr")).length===2);
 const sep=await p.evaluate(()=>{ const r=document.querySelectorAll("#awRows .wr"); return {first:getComputedStyle(r[0]).borderTopWidth,second:getComputedStyle(r[1]).borderTopWidth,gap:Math.round(r[1].getBoundingClientRect().y-r[0].getBoundingClientRect().bottom)}; });
 check("a gentle separator line sits between different words (not above the first)",sep.first==="0px"&&sep.second==="1px"&&sep.gap>=14,JSON.stringify(sep));
 // empty rows are not kept: leave the tab and come back, or save
 await p.click("[data-tab=quiz]"); await p.click("[data-tab=addwords]"); await p.click("details.adder:not(.vbox) summary");
 check("after leaving the tab, the rows nobody typed in are gone",(await p.$$("#awRows .wr")).length===0);
 await p.click("#awRow");
 check("＋ then opens exactly ONE new row",(await p.$$("#awRows .wr")).length===1);
 await p.click("#awRow"); await p.click("#awSave");
 check("saving throws the empty rows away (no 'skipped' leftovers)",(await p.$$("#awRows .wr")).length===0&&!(await p.textContent("#awSt")).includes("דולגו"),await p.textContent("#awSt"));
 await p.click("#awRow"); await p.fill("#awRows [data-f=en]","zzpartial");
 await p.click("[data-tab=quiz]"); await p.click("[data-tab=addwords]"); await p.click("details.adder:not(.vbox) summary");
 check("a row you started typing in is kept when you come back",(await p.$$("#awRows .wr")).length===1&&(await p.inputValue("#awRows [data-f=en]"))==="zzpartial");
 await p.click("#awRows [data-del]");
 // the edit box uses the same sentence row
 await p.click('[data-edit="zzlayout"]'); await p.waitForSelector("#edW");
 check("the edit box: ＋ at the left of the last sentence, none under the list",(await p.$$(".editbox [data-addsent]")).length===1&&!(await p.$(".editbox > button.addsent")));
 await p.click(".editbox [data-addsent]");
 check("the edit box: ＋ adds a sentence row and the ＋ moves to the new last row",(await p.$$(".editbox .sin")).length===2&&await p.evaluate(()=>{ const r=[...document.querySelectorAll(".editbox .srow")]; return r.length===2&&!r[0].querySelector("[data-addsent]")&&!!r[1].querySelector("[data-addsent]"); }));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
