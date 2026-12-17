const {openApp,check,done}=require("./helpers");
const fs=require("fs");
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const custom={w:"zzcustom",he:"בדיקה",m:"הסבר מורחב של המילה",ex:"A zzcustom test.",exs:["A zzcustom test.","Another zzcustom sentence."],custom:1};
 const storage={wqCustom:[custom],wqEdits:{[names[0]]:{he:"שונה",m:"הסבר שונה",exs:["I edited this."]}},wqGroup:{name:"מילים של השבוע",words:names.slice(3,8)},wqVoice:"x",wqMuted:"1"};
 const src=await openApp({strong:names.slice(0,3),weak:names.slice(3,10),removed:names.slice(10,13),storage});
 const page=src.page;
 await page.click("#stgBtn");   // the backup box lives in Settings now
 check("the backup box is in Settings, not in the Words tab",await page.evaluate(()=>!document.getElementById("view").querySelector(".bkbox"))&&!!(await page.$(".stgsheet #bkSave"))&&!!(await page.$(".stgsheet #bkCopy"))&&!!(await page.$(".stgsheet #bkFile"))&&!!(await page.$(".stgsheet #bkPasteBtn")));
 check("it sits above the 'back to default' box",await page.evaluate(()=>!!(document.querySelector(".bkbox").compareDocumentPosition(document.querySelector(".resetbox"))&Node.DOCUMENT_POSITION_FOLLOWING)));
 check("the paste field is hidden until asked",(await page.isVisible("#bkText"))===false);

 // ---- save as a file: no share sheet in this browser -> download ----
 await page.evaluate(()=>{ navigator.canShare=undefined; });
 let downloads=0; page.on("download",()=>downloads++);
 const [dl]=await Promise.all([page.waitForEvent("download"),page.click("#bkSave")]);
 check("the downloaded file is named with the date",/^word-quest-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()),dl.suggestedFilename());
 const text=fs.readFileSync(await dl.path(),"utf8"); const obj=JSON.parse(text);
 const c=JSON.parse(obj.data.wqCustom)[0];
 check("the file holds the word with translation, explanation and sentences, and the pack",obj.app==="word-quest"&&c.he==="בדיקה"&&c.m==="הסבר מורחב של המילה"&&c.exs.length===2&&obj.data.wqPack==="legacy");
 check("the file contains the group",JSON.parse(obj.data.wqGroup).name==="מילים של השבוע");

 // ---- save through the share sheet ----
 await page.evaluate(()=>{ window.__shared=null; navigator.canShare=()=>true; navigator.share=async d=>{ window.__shared={name:d.files[0].name,text:await d.files[0].text()}; }; });
 const before=downloads;
 await page.click("#bkSave"); await page.waitForFunction(()=>window.__shared);
 const sh=await page.evaluate(()=>window.__shared);
 check("with a share sheet the file is shared, not downloaded",sh.name.endsWith(".json")&&JSON.parse(sh.text).app==="word-quest"&&downloads===before);
 // cancelling the share sheet does nothing more
 await page.evaluate(()=>{ navigator.share=async()=>{ const e=new Error("cancelled"); e.name="AbortError"; throw e; }; });
 await page.click("#bkSave"); await page.waitForTimeout(300);
 check("cancelling the share sheet changes nothing (no download, no error)",downloads===before&&src.errors.length===0);

 // ---- copy as text ----
 await page.evaluate(()=>{ window.__clip=""; Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{ window.__clip=t; }},configurable:true}); });
 await page.click("#bkCopy"); await page.waitForFunction(()=>window.__clip);
 const copied=await page.evaluate(()=>window.__clip);
 check("'copy as text' copies the same backup and says so",JSON.parse(copied).app==="word-quest"&&(await page.textContent(".toast")).includes("הועתק"));

 // ---- restore from a file on another device (it has its own data, which must be replaced) ----
 const old={pack:"raw",storage:{wqPack:"starter",wqMuted:"0",wqVoice:"old",wqCustom:[{w:"zzold",he:"ישן",m:"",ex:"A zzold word.",exs:["A zzold word."],custom:1}]}};
 let dst=await openApp(old); let p2=dst.page;
 await p2.click("#stgBtn");
 await p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)});
 await p2.waitForSelector(".bksheet:not(.stgsheet)");
 const sheet=await p2.textContent(".bksheet:not(.stgsheet)");
 check("the window shows what is in the file and writes out both choices",sheet.includes("לשחזר את הגיבוי")&&sheet.includes("מילים של השבוע")&&sheet.includes("19 המילים המקוריות")&&sheet.includes("הוספה למילים הקיימות")&&sheet.includes("יישארו בדיוק כמו שהן כאן")&&sheet.includes("החלפת הכול")&&sheet.includes("אי אפשר לבטל"),sheet);
 check("it explains what happens to the group",sheet.includes("הקבוצה")&&sheet.includes("מילים של השבוע"),sheet);
 check("with no word in common the window says so, and that words already here stay as they are",sheet.includes("אף אחת מהמילים בגיבוי לא קיימת כאן")&&sheet.includes("יישארו בדיוק כמו שהן כאן"),sheet);
 await Promise.all([p2.waitForEvent("load"),p2.click("#bkRep")]);
 let st=await p2.evaluate(()=>({pack:localStorage.getItem("wqPack"),old:allWords.some(w=>w.w==="zzold"),custom:allWords.find(w=>w.w==="zzcustom"),list:!!document.querySelector("#awList"),n:allWords.length}));
 check("after restoring: the Words tab is open, the old data is gone, the added word is there with its sentences",st.pack==="legacy"&&!st.old&&st.list&&st.custom&&st.custom.exs.length===2,JSON.stringify(st));
 check("the restored list shows the added word",(await p2.textContent("#awList")).includes("zzcustom"));
 check("no page errors on the restored device",dst.errors.length===0,dst.errors.join("|"));
 await dst.close();

 // ---- restore from pasted text ----
 dst=await openApp(old); p2=dst.page; await p2.click("#stgBtn");
 await p2.click("#bkPasteBtn");
 check("the paste field opens",await p2.isVisible("#bkText"));
 await p2.fill("#bkText",text);
 await p2.click("#bkGo"); await p2.waitForSelector(".bksheet:not(.stgsheet)");
 await Promise.all([p2.waitForEvent("load"),p2.click("#bkRep")]);
 check("pasted text restores the same data",(await p2.evaluate(()=>allWords.some(w=>w.w==="zzcustom")&&!allWords.some(w=>w.w==="zzold"))));
 await dst.close();

 // ---- cancel: nothing changes, no reload ----
 dst=await openApp(old); p2=dst.page; await p2.click("#stgBtn");
 await p2.evaluate(()=>{ window.__marker=1; });
 const openSheet=()=>p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)});
 const untouched=()=>p2.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"&&allWords.some(w=>w.w==="zzold")&&!allWords.some(w=>w.w==="zzcustom"));
 await openSheet(); await p2.waitForSelector(".bksheet:not(.stgsheet)");
 await p2.click("#bkNo");
 check("the cancel button closes the window, changes nothing and does not reload",(await p2.$(".bksheet:not(.stgsheet)"))===null&&await untouched());
 await openSheet(); await p2.waitForSelector(".bksheet:not(.stgsheet)");
 await p2.keyboard.press("Escape");
 check("Escape closes the window and changes nothing",(await p2.$(".bksheet:not(.stgsheet)"))===null&&await untouched());
 await openSheet(); await p2.waitForSelector(".bksheet:not(.stgsheet)");
 await p2.mouse.click(5,5);
 check("a tap on the dark area outside the panel closes the window and changes nothing",(await p2.$(".bksheet:not(.stgsheet)"))===null&&await untouched());

 // ---- add instead of replace: the device keeps its own words, settings and set, and gets the new words ----
 const addDev=await openApp(old); const p3=addDev.page; await p3.click("#stgBtn");
 await p3.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)});
 await p3.waitForSelector(".bksheet:not(.stgsheet)");
 await Promise.all([p3.waitForEvent("load"),p3.click("#bkAdd")]);
 const ad=await p3.evaluate(()=>({old:allWords.some(w=>w.w==="zzold"),custom:allWords.find(w=>w.w==="zzcustom"),pack:localStorage.getItem("wqPack"),voice:localStorage.getItem("wqVoice"),tab:localStorage.getItem("wqTab")}));
 check("adding keeps this device's own word and brings in the backup's word with its sentences",ad.old&&ad.custom&&ad.custom.exs.length===2,JSON.stringify(ad));
 check("adding keeps this device's word set and settings",ad.pack==="starter"&&ad.voice==="old",JSON.stringify(ad));
 check("adding opens the Words tab",ad.tab==="addwords"&&await p3.evaluate(()=>!!document.querySelector("#awList")));
 check("no page errors after adding",addDev.errors.length===0,addDev.errors.join("|"));
 await addDev.close();

 // ---- nothing to add: a backup of the device itself ----
 const selfDev=await openApp(old); const p4=selfDev.page; await p4.click("#stgBtn");
 const selfText=JSON.stringify(await p4.evaluate(()=>buildBackup()));
 await p4.click("#bkPasteBtn"); await p4.fill("#bkText",selfText); await p4.click("#bkGo");
 await p4.waitForSelector(".bksheet:not(.stgsheet)");
 check("when the backup has no new words the add button is greyed out and the window says so",await p4.isDisabled("#bkAdd")&&(await p4.textContent(".bksheet:not(.stgsheet)")).includes("אין מה להוסיף"));
 await p4.click("#bkNo");
 check("closing it leaves no window",(await p4.$(".bksheet:not(.stgsheet)"))===null&&selfDev.errors.length===0,selfDev.errors.join("|"));
 await selfDev.close();

 // ---- a wrong file: a message, nothing changes ----
 let alertMsg=""; p2.once("dialog",d=>{ alertMsg=d.message(); d.accept(); });
 await p2.setInputFiles("#bkFile",{name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("just some notes")}); await p2.waitForTimeout(400);
 check("a wrong file gets a clear message and changes nothing",alertMsg.includes("גיבוי")&&await p2.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"));
 await p2.click("#bkPasteBtn"); await p2.fill("#bkText","not a backup");
 alertMsg=""; p2.once("dialog",d=>{ alertMsg=d.message(); d.accept(); });
 await p2.click("#bkGo"); await p2.waitForTimeout(300);
 check("wrong pasted text also gets a message",alertMsg.includes("גיבוי")&&await p2.evaluate(()=>window.__marker===1));
 check("no page errors",src.errors.length===0&&dst.errors.length===0,src.errors.concat(dst.errors).join("|"));
 await src.close(); await dst.close();
 // ---- Hebrew counts: one is "מילה אחת", never "1 מילים" ----
 dst=await openApp({pack:"starter"}); p2=dst.page; await p2.click("[data-tab=addwords]");
 const solo=JSON.stringify({app:"word-quest",version:1,data:{wqPack:"starter",wqCustom:JSON.stringify([{w:"zzsolo",he:"בדיקה",m:"",ex:"A zzsolo.",exs:["A zzsolo."],custom:1}]),wqEdits:JSON.stringify({borrow:{he:"שונה"}}),wqStats:JSON.stringify({zzsolo:[[1,"2026-11-01"]]})}});
 await p2.evaluate(t=>askRestore(t),solo); await p2.waitForSelector(".bksheet");
 const one=await p2.textContent(".bksheet");
 check("one word is written as 'מילה אחת' everywhere, not '1 מילים'",one.includes("מילה אחת שהוספת")&&one.includes("מילה אחת שערכת")&&one.includes("התקדמות במילה אחת")&&one.includes("מילה אחת מהגיבוי שאין כאן תתווסף")&&!/\b1 מילים/.test(one),one);
 await p2.click("#bkNo");
 const zero=JSON.stringify({app:"word-quest",version:1,data:{wqPack:"starter",wqMuted:"1"}});
 await p2.evaluate(t=>askRestore(t),zero); await p2.waitForSelector(".bksheet");
 const none=await p2.textContent(".bksheet");
 check("zero is written as 'אין', not '0 מילים'",none.includes("אין מילים שהוספת")&&none.includes("אין התקדמות")&&!/\b0 מילים/.test(none),none);
 await p2.click("#bkNo");
 check("no page errors for the counts",dst.errors.length===0,dst.errors.join("|"));
 await dst.close();
 done();
})();
