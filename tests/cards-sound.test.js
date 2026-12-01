const {openApp,check,done}=require("./helpers");
// flashcards: a small 🔊 stacked with ✏️ beside the sentence, and a switch that turns the sentence reading off
const mk=(w,he)=>({w,he,m:"",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
(async()=>{
 const names=["zza","zzb","zzc","zzd"];
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_cards:"group"}}); const p=app.page;
 await p.evaluate(()=>{ window.__said=[]; window.say=(t)=>{ window.__said.push(t); }; });
 await p.click("[data-tab=cards]");
 check("the switch exists, on by default",(await p.textContent("#cdSent")).includes("משפטים: פועל"));
 await p.click("#cdStart");
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 const said=await p.evaluate(()=>window.__said.flat().filter(Boolean));
 check("with the switch on, revealing a card reads the sentence",said.some(t=>/is here today/.test(t)),JSON.stringify(said));
 const side=await p.evaluate(()=>{ const b=document.querySelector("#cdBack .exwrap .exside"); if(!b) return null; const r=[...b.querySelectorAll("button")].map(x=>({sw:x.hasAttribute("data-sw"),ed:x.hasAttribute("data-exedit"),y:Math.round(x.getBoundingClientRect().y),w:Math.round(x.getBoundingClientRect().width),h:Math.round(x.getBoundingClientRect().height)})); return r; });
 check("the sentence has a side column with two small buttons stacked (✏️ and 🔊)",!!side&&side.length===2&&side.some(x=>x.ed)&&side.some(x=>x.sw)&&side[0].y!==side[1].y&&side.every(x=>x.w<=44&&x.h<=44),JSON.stringify(side));
 check("the old big 🔊 button under the sentence is gone",(await p.$$("#cdBack > button.sound")).length===0);
 // the small 🔊 still speaks the word and sentence on demand
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdBack [data-sw]");
 check("tapping the small 🔊 speaks the word and sentence",(await p.evaluate(()=>window.__said.flat().join(" "))).includes("is here today"));
 // switch off: no sentence on reveal, and it is remembered
 await p.click("#cdOk");
 await p.click("#cdSent");
 check("the switch shows 'כבוי' and is saved",(await p.textContent("#cdSent")).includes("כבוי")&&(await p.evaluate(()=>localStorage.getItem("wqCardSent")))==="0");
 await p.evaluate(()=>{ window.__said=[]; });
 await p.click("#cdShow");
 check("with the switch off, revealing a card does not read the sentence",(await p.evaluate(()=>window.__said.flat().filter(Boolean).join(" "))).indexOf("is here today")===-1);
 await p.reload(); await p.click("[data-tab=cards]");
 check("after a reload the switch is still off",(await p.textContent("#cdSent")).includes("כבוי"));
 await p.click("#cdSent");
 check("it can be turned on again",(await p.textContent("#cdSent")).includes("פועל")&&(await p.evaluate(()=>localStorage.getItem("wqCardSent")))==="1");
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
