const {openApp,check,done}=require("./helpers");
// word cards: word + translation on one line, 🔊 at the far left, no numbers, a text action bar, the same toggles everywhere
const mk=(w,he,m,exs)=>({w,he,m,ex:exs[0]||"",exs,custom:1});
(async()=>{
 const probe=await openApp(); const names=probe.names; await probe.close();
 const grpWords=[names[0],"zzcard",names[2],names[3]];
 const app=await openApp({storage:{wqCustom:[mk("zzcard","כרטיס","הסבר ארוך על המילה",["The zzcard is red.","A second zzcard sentence."])],wqGroup:{name:"קבוצה",words:grpWords},wqHidden:[names[5]]}}); const p=app.page;
 await p.click("[data-tab=addwords]");
 const li=p.locator('#awMain > li:has(b[dir=ltr]:text-is("zzcard"))');
 check("no numbering in the list",(await p.$$("#awMain .num")).length===0);
 const w=await li.locator(".wc-top b[dir=ltr]").boundingBox(), he=await li.locator(".wc-top .wc-he").boundingBox();
 check("the translation is on the same line as the English word",Math.abs((w.y+w.height/2)-(he.y+he.height/2))<8,JSON.stringify([w,he]));
 const say=await li.locator(".togs .wc-say").boundingBox(), tg=await li.locator(".togs [data-extoggle]").boundingBox();
 check("the 🔊 button is in the same row as the toggles, next to them",Math.abs((say.y+say.height/2)-(tg.y+tg.height/2))<6&&(await li.locator(".wc-top .wc-say").count())===0&&Math.abs(say.x-tg.x)<200,JSON.stringify([say,tg]));
 check("the 🔊 button speaks the word",(await li.locator(".wc-say").getAttribute("data-say"))==="zzcard");
 const acts=await li.locator(".wc-acts button").evaluateAll(b=>b.map(x=>({t:x.textContent.trim(),icon:!!x.querySelector("svg.ic"),aria:x.getAttribute("aria-label"),k:["data-edit","data-hide","data-copy","data-delword"].find(a=>x.hasAttribute(a))})));
 check("the action bar has edit / known / copy / delete, each with a visible mark (icon, or the ✓) and an accessible name",JSON.stringify(acts.map(a=>a.k))===JSON.stringify(["data-edit","data-hide","data-copy","data-delword"])&&acts.every(a=>(a.t.length>0||a.icon)&&a.aria),JSON.stringify(acts));
 const act=await li.locator(".wc-acts").boundingBox(), top=await li.locator(".wc-top").boundingBox();
 check("the action bar is below the word line",act.y>top.y+top.height-1);
 // toggles
 check("explanation and sentences are two collapsed toggles",(await li.locator("[data-mtoggle]").count())===1&&(await li.locator("[data-extoggle]").count())===1&&(await li.locator(".mtxt").count())===0&&(await li.locator(".ex-line .sent").count())===0);
 await li.locator("[data-mtoggle]").click();
 check("the explanation toggle opens the explanation",(await p.locator('#awMain > li:has(b[dir=ltr]:text-is("zzcard")) .mtxt').textContent()).includes("הסבר ארוך"));
 await li.locator("[data-extoggle]").click();
 check("the sentences toggle opens both sentences",(await p.locator('#awMain > li:has(b[dir=ltr]:text-is("zzcard")) .ex-line:not(.mtxt) .sent').count())===2);
 // group card rows use the same card and the same toggles
 await p.evaluate(()=>{ const g=document.querySelector("#grpBox"); if(g) g.open=true; });
 const gli=p.locator('#grpBox li:has(b[dir=ltr]:text-is("zzcard"))');
 check("the group card shows the same word card with a ✓ סיימתי ללמוד button and the toggles",(await gli.locator(".togs .wc-say").count())===1&&(await gli.locator("[data-grpdone]").count())===1&&(await gli.locator("[data-mtoggle]").count())===1&&(await gli.locator("[data-extoggle]").count())===1);
 // removed words
 await p.click("[data-filter=removed]");
 const rli=p.locator("#awMain > li").first();
 check("a removed word is a card too: 🔊, ↩ החזרה and 🗑 (round 3: all three in the button line)",(await rli.locator(".wc-acts [data-say]").count())===1&&(await rli.locator("[data-restore]").count())===1&&(await rli.locator("[data-delword]").count())===1);
 check("no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})();
