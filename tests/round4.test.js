const {openApp,check,done}=require("./helpers");
// Owner's list, round 4. One file for the small items:
//  1  story: a phrase with a stand-in ("take something off") is highlighted with the real thing in its place (the server side is in tests/ai-story-checks.test.js)
//  (2 word search: tests/wordsearch-fly.test.js; 3 hangman: tests/hangman-words.test.js; 5 group from the flashcards: tests/cards-group.test.js)
const J=JSON.stringify;
(async()=>{
 const app=await openApp(); const p=app.page; p.setDefaultTimeout(6000);
 const marks=await p.evaluate(()=>{
  const box=document.createElement("div"); document.body.appendChild(box);
  const en=["Tim takes his hat off today.","She will look for her best friend Sam.","He dozed off in class.","Please take the old red coat off.","They take off early.","Lend me something."];
  wqStory.show(box,{batches:[["take something off","look for someone","doze off"]],i:0,state:"story",story:{title:"T",sentences:en.map(x=>({en:x,he:"א"}))},limit:5});
  const out=[...box.querySelectorAll(".strow .sten")].map(e=>[...e.querySelectorAll("mark")].map(m=>m.textContent));
  box.remove(); return out;
 });
 check("1. the phrase 'take something off' is highlighted with the real thing in its place: 'takes his hat off' and 'take the old red coat off'",J(marks[0])===J(["takes his hat off"])&&J(marks[3])===J(["take the old red coat off"]),J(marks));
 check("1. 'look for someone' is highlighted as 'look for her' (the word after it stays out)",marks[1].length===1&&/^look for \w+$/i.test(marks[1][0]),J(marks[1]));
 check("1. 'doze off' still works and bends: 'dozed off'",J(marks[2])===J(["dozed off"]),J(marks[2]));
 check("1. a sentence that only says 'take off' (the stand-in missing) has no mark, and nothing is marked in an unrelated sentence",J(marks[4])===J([])&&J(marks[5])===J([]),J([marks[4],marks[5]]));
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the round-4 test itself crashed",false,String(e&&e.stack||e)); done(); });
