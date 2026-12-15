const {openApp,check,done}=require("./helpers");
const fs=require("fs");
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const custom={w:"zzcustom",he:"בדיקה",m:"הסבר מורחב של המילה",ex:"A zzcustom test.",exs:["A zzcustom test.","Another zzcustom sentence."],custom:1};
 const storage={wqCustom:[custom],wqEdits:{[names[0]]:{he:"שונה",m:"הסבר שונה",exs:["I edited this."]}},wqGroup:{name:"מילים של השבוע",words:names.slice(3,8)},wqVoice:"x",wqMuted:"1"};
 const src=await openApp({strong:names.slice(0,3),weak:names.slice(3,10),removed:names.slice(10,13),storage});
 const page=src.page;
 await page.click("[data-tab=addwords]");
 check("the backup box is in the Words tab",!!(await page.$("#bkSave"))&&!!(await page.$("#bkCopy"))&&!!(await page.$("#bkFile"))&&!!(await page.$("#bkPasteBtn")));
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
 await p2.click("[data-tab=addwords]");
 let msg=""; p2.once("dialog",d=>{ msg=d.message(); d.accept(); });
 await Promise.all([p2.waitForEvent("load"),p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)})]);
 check("the question shows what is in the file and warns that it replaces",msg.includes("לשחזר את הגיבוי")&&msg.includes("מילים של השבוע")&&msg.includes("19 המילים המקוריות")&&msg.includes("יחליף")&&msg.includes("אי אפשר לבטל"),msg);
 let st=await p2.evaluate(()=>({pack:localStorage.getItem("wqPack"),old:allWords.some(w=>w.w==="zzold"),custom:allWords.find(w=>w.w==="zzcustom"),list:!!document.querySelector("#awList"),n:allWords.length}));
 check("after restoring: the Words tab is open, the old data is gone, the added word is there with its sentences",st.pack==="legacy"&&!st.old&&st.list&&st.custom&&st.custom.exs.length===2,JSON.stringify(st));
 check("the restored list shows the added word",(await p2.textContent("#awList")).includes("zzcustom"));
 check("no page errors on the restored device",dst.errors.length===0,dst.errors.join("|"));
 await dst.close();

 // ---- restore from pasted text ----
 dst=await openApp(old); p2=dst.page; await p2.click("[data-tab=addwords]");
 await p2.click("#bkPasteBtn");
 check("the paste field opens",await p2.isVisible("#bkText"));
 await p2.fill("#bkText",text);
 p2.once("dialog",d=>d.accept());
 await Promise.all([p2.waitForEvent("load"),p2.click("#bkGo")]);
 check("pasted text restores the same data",(await p2.evaluate(()=>allWords.some(w=>w.w==="zzcustom")&&!allWords.some(w=>w.w==="zzold"))));
 await dst.close();

 // ---- cancel: nothing changes, no reload ----
 dst=await openApp(old); p2=dst.page; await p2.click("[data-tab=addwords]");
 await p2.evaluate(()=>{ window.__marker=1; });
 p2.once("dialog",d=>d.dismiss());
 await p2.setInputFiles("#bkFile",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(text)}); await p2.waitForTimeout(400);
 check("cancel changes nothing and does not reload",await p2.evaluate(()=>window.__marker===1&&localStorage.getItem("wqVoice")==="old"&&allWords.some(w=>w.w==="zzold")));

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
 done();
})();
