const {openApp,check,done}=require("./helpers");
// the automatic sentence search is gone from the whole app
(async()=>{
 const app=await openApp(); const p=app.page;
 let req=0;
 await p.route("**/en.wiktionary.org/**",r=>{ req++; r.abort(); });
 await p.click("[data-tab=addwords]");
 await p.click("details.adder:not(.vbox) summary");
 await p.click("#awRow");
 await p.fill("#awRows [data-f=en]","zznew"); await p.fill("#awRows [data-f=he]","חדש");
 await p.click("#awSave");
 await p.waitForTimeout(600);
 check("adding a word without a sentence makes no lookup request",req===0,String(req));
 check("the word was added, without a sentence",await p.evaluate(()=>{ const w=allWords.find(x=>x.w==="zznew"); return !!w&&!w.ex&&w.exs.length===0; }));
 check("there is no 'search sentences' button in the list",!(await p.$("[data-fillall]")));
 check("the lookup code is gone",await p.evaluate(()=>typeof sentenceCandidates==="undefined"&&typeof findSentence==="undefined"&&typeof anotherSentence==="undefined"));
 check("the word card has no 'another sentence' button",!(await p.evaluate(()=>wordCard(allWords.find(w=>w.custom),"t"))).includes("data-another"));
 await p.click('[data-edit="zznew"]'); await p.waitForSelector("#edW");
 check("the edit box has no 'find a sentence' button",!(await p.$("[data-edfind]")));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
