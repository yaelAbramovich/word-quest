const {openApp,check,done}=require("./helpers");
// the title line holds only the word and its translation; a long translation stays on one line; 🔊 sits with the toggles
const mk=(w,he,m)=>({w,he,m:m||"",ex:"",exs:[],custom:1});
(async()=>{
 const list=[["inquisitively","בסקרנות, מתוך רצון לחקור"],["disagreement","אי הסכמה, מאמץ מחשבתי"],["extraordinarily","באופן יוצא דופן ומיוחד מאוד"],["hookah","נרגילה"]];
 const app=await openApp({storage:{wqCustom:list.map(([w,he])=>mk(w,he)),wqGroup:{name:"קבוצה",words:["inquisitively","disagreement","extraordinarily","hookah"]}}}); const p=app.page;
 await p.click("[data-tab=addwords]");
 const info=await p.evaluate(names=>[...document.querySelectorAll("#awMain > li")].filter(l=>names.includes(l.querySelector("b").textContent)).map(l=>{
  const b=l.querySelector(".wc-top b").getBoundingClientRect(), he=l.querySelector(".wc-he").getBoundingClientRect();
  return {w:l.querySelector("b").textContent,oneLine:Math.abs((b.y+b.height/2)-(he.y+he.height/2))<8&&he.height<26,topKids:[...l.querySelector(".wc-top").children].map(x=>x.className||x.tagName),grp:l.classList.contains("ingrp"),say:!!l.querySelector(".togs .wc-say")};
 }),list.map(x=>x[0]));
 for(const r of info) check(`${r.w}: the translation stays on one line next to the word`,r.oneLine,JSON.stringify(r));
 check("the title line has only the word and its translation (no 🔊, no 🎯)",info.every(r=>r.topKids.join()==="B,wc-he"),JSON.stringify(info.map(r=>r.topKids)));
 check("every card has the 🔊 in the toggles row",info.every(r=>r.say));
 check("group words keep their marking (the purple side stripe class)",info.every(r=>r.grp));
 check("the 🔊 button speaks the word",(await p.locator('#awMain > li:has(b[dir=ltr]:text-is("hookah")) .wc-say').getAttribute("data-say"))==="hookah");
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
