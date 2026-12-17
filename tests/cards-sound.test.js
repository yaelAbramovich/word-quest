const {openApp,check,done}=require("./helpers");
// flashcards: a small 🔊 stacked with ✏️ at the LEFT of the sentence, and an icon-only switch (next to the "?") that turns the sentence reading off
// (round 1, owner's list item 4: the switch lost its text, its state is in aria-label / aria-pressed; the pencil and the small 🔊 moved from under the sentence to its left)
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
(async()=>{
 const names=["zza","zzb","zzc","zzd"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_cards:"group"}}); const p=app.page;
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });
 await p.click("[data-tab=cards]");
 check("the switch exists, on by default (state in aria-label / aria-pressed)",(await p.getAttribute("#cdSent","aria-label"))==="משפטים: פועל"&&(await p.getAttribute("#cdSent","aria-pressed"))==="true");
 await p.click("#cdStart");
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 const said=await p.evaluate(()=>window.__said.flat().filter(Boolean));
 check("with the switch on, revealing a card reads the sentence",said.some(t=>/is here today/.test(t)),JSON.stringify(said));
 const side=await p.evaluate(()=>{ const w=document.querySelector("#cdBack .exwrap"), ex=w.querySelector(".example").getBoundingClientRect(), b=[...w.querySelectorAll(".exside button")].map(x=>({sw:x.hasAttribute("data-sw"),ed:x.hasAttribute("data-exedit"),x:Math.round(x.getBoundingClientRect().x),r:Math.round(x.getBoundingClientRect().right),t:Math.round(x.getBoundingClientRect().top),b:Math.round(x.getBoundingClientRect().bottom),w:Math.round(x.getBoundingClientRect().width),h:Math.round(x.getBoundingClientRect().height)})); return {b,exL:Math.round(ex.left),exT:Math.round(ex.top),exBottom:Math.round(ex.bottom)}; });
 check("✏️ and 🔊 are two small buttons in a column at the LEFT of the sentence, inside the height of the sentence box",side.b.length===2&&side.b.some(x=>x.ed)&&side.b.some(x=>x.sw)&&side.b.every(x=>x.r<=side.exL+1&&x.t>=side.exT-1&&x.b<=side.exBottom+1&&x.w<=44&&x.h<=44),JSON.stringify(side));
 check("the two buttons are one above the other (the same column)",side.b[0].x===side.b[1].x&&side.b[0].t!==side.b[1].t,JSON.stringify(side));
 check("the old big 🔊 button under the sentence is gone",(await p.$$("#cdBack > button.sound")).length===0);
 // the small 🔊 still speaks the word and sentence on demand
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdBack [data-sw]");
 check("tapping the small 🔊 speaks the word and sentence",(await p.evaluate(()=>window.__said.flat().join(" "))).includes("is here today"));
 // switch off: no sentence on reveal, and it is remembered
 await p.click("#cdOk");
 await p.click("#cdSent");
 check("the switch shows 'כבוי' (aria-label, aria-pressed=false, still no text) and is saved",(await p.getAttribute("#cdSent","aria-label"))==="משפטים: כבוי"&&(await p.getAttribute("#cdSent","aria-pressed"))==="false"&&(await p.textContent("#cdSent")).trim()===""&&(await p.evaluate(()=>localStorage.getItem("wqCardSent")))==="0");
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 check("with the switch off, revealing a card does not read the sentence",(await p.evaluate(()=>window.__said.flat().filter(Boolean).join(" "))).indexOf("is here today")===-1);
 await p.reload(); await p.click("[data-tab=cards]");
 check("after a reload the switch is still off",(await p.getAttribute("#cdSent","aria-label"))==="משפטים: כבוי"&&(await p.getAttribute("#cdSent","aria-pressed"))==="false");
 await p.click("#cdSent");
 check("it can be turned on again",(await p.getAttribute("#cdSent","aria-label"))==="משפטים: פועל"&&(await p.getAttribute("#cdSent","aria-pressed"))==="true"&&(await p.evaluate(()=>localStorage.getItem("wqCardSent")))==="1");
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
