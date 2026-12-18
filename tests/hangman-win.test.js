const {openApp,check,done}=require("./helpers");
// Hangman, round 2 (owner's request): a WON game gets a dance, like the fall of a lost game (CSS only, style.css "hangman, a WON game (round 2)"):
//  the rope lets go and falls away; the saved man is drawn WHOLE (head, body, two arms, two legs, even after wrong letters), smiling; he drops to the ground, jumps three times with his arms up
//  and kicks his legs, three small stars twinkle; he ends standing on the ground with his arms up. The figure is drawn in its FINAL pose, so with reduced motion that pose is shown at once.
const mk=(w,he)=>({w,he,m:"הסבר קצר",ex:`The ${w} is here today.`,exs:[`The ${w} is here today.`],custom:1});
const near=(a,b,t)=>Math.abs(a-b)<=t;
// the highest and lowest screen y of the figure's lines (end points, through the CSS transforms) and the screen box of one line end
const PTS=`(g=>{ const o=[]; g.querySelectorAll("line").forEach(l=>{ const M=l.getScreenCTM(); o.push({cls:l.getAttribute("class")||"",a:new DOMPoint(l.x1.baseVal.value,l.y1.baseVal.value).matrixTransform(M),b:new DOMPoint(l.x2.baseVal.value,l.y2.baseVal.value).matrixTransform(M)}); }); return o; })`;
(async()=>{
 const names=["facade","decaf","bagged","faded","caged"];   // letters A to G only, so Q is always a wrong letter
 const app=await openApp({storage:{wqCustom:names.map((n,i)=>mk(n,"תרגום"+i)),wqGroup:{name:"קבוצה",words:names},wqScope_hangman:"group"}}); const p=app.page; p.setDefaultTimeout(5000);
 await p.evaluate(()=>{ window.say=()=>{}; window.speak=()=>{}; });
 await p.click("[data-tab=hangman]"); await p.waitForSelector("#hmWord .hl");
 const cur=async()=>{ const he=(await p.textContent("#hmClue")).replace("התרגום:","").trim(); return names[+he.replace("תרגום","")]; };
 const press=async(ks)=>{ for(const k of ks) await p.click(`#view .key[data-k=${k}]`); };
 const win=async()=>{ const w=await cur(); await press(["Q","W"]); await press([...new Set(w.toUpperCase())]); await p.waitForFunction(()=>document.getElementById("hmBox").classList.contains("won")); return w; };
 const snap=()=>p.evaluate((PTS)=>{
  const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)], cs=e=>e?getComputedStyle(e):null, man=q("#hmSvg .man");
  const pts=eval(PTS)(q("#hmSvg")), by=c=>pts.filter(x=>x.cls===c);
  const ground=pts.find(x=>x.a.y===x.b.y&&x.a.x<x.b.x&&x.cls==""&&x.a.x<q("#hmSvg").getBoundingClientRect().left+30);
  const head=q("#hmSvg .head").getBoundingClientRect(), ban=null;
  const gal=qa("#hmSvg .gal line"), floor=gal.find(l=>l.y1.baseVal.value===130&&l.y2.baseVal.value===130);
  const fy=(()=>{ const M=floor.getScreenCTM(); return new DOMPoint(0,130).matrixTransform(M).y; })();
  const lowest=Math.max(...pts.filter(x=>["leg l","leg r"].includes(x.cls)).flatMap(x=>[x.a.y,x.b.y]));
  return {cls:q(".hm").className,parts:qa("#hmSvg .man > *").map(e=>e.getAttribute("class")||e.tagName).join(","),
   face:qa("#hmSvg .man .face path").length,floorX2:floor.x2.baseVal.value,floorY:fy,lowest,headTop:head.top,headBottom:head.bottom,headCy:(head.top+head.bottom)/2,
   armUp:["arm l","arm r"].map(c=>{ const x=by(c)[0]; return x.a.y-x.b.y; }),   // how far the hand is ABOVE the shoulder (a line runs from the shoulder to the hand)
   ban:ban?{b:ban.bottom,l:ban.left,r:ban.right}:null,headX:{l:head.left,r:head.right},
   spark:qa("#hmSvg .spark .sp").map(e=>cs(e).opacity),sparkN:qa("#hmSvg .spark .sp").length,rope:q("#hmSvg .rope")?cs(q("#hmSvg .rope")).opacity:null,
   manAnim:cs(man).animationName,manDur:cs(man).animationDuration,armAnim:["arm l","arm r","leg l","leg r"].map(c=>cs(q("#hmSvg .man ."+c.replace(" ","."))).animationName),
   banner:qa(".hmwin,.hmsay").length,hiddenOnly:qa("#hmBox *").filter(e=>e.children.length===0&&e.textContent.trim()&&!e.closest("svg,#hmWord,#hmClue,.hmrow")&&e.getBoundingClientRect().width>2).length===0,
   nAnim:document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest(".hm")).length};
 },PTS);

 // ---- A. a win after 2 wrong letters: the whole man, smiling, a dance that plays and ends ----
 await win();
 const a0=await snap();
 check("A1. the board has `won`, and the man is drawn WHOLE although two letters were wrong (head, body, 2 arms, 2 legs, face)",/\bwon\b/.test(a0.cls)&&["head","body","arm l","arm r","leg l","leg r","face"].every(c=>a0.parts.split(",").includes(c)),a0.cls+" | "+a0.parts);
 check("A2. his face is a smile: two happy eyes and a smile line (3 lines), not the dizzy face of a lost game",a0.face===3,String(a0.face));
 check("A3. the dance is a CSS animation of about 3 s on the man, and the arms and legs have their own",a0.manAnim==="hmWinMan"&&a0.manDur==="3s"&&a0.armAnim.join()==="hmWinArmL,hmWinArmR,hmWinLegL,hmWinLegR"&&a0.nAnim>=8,JSON.stringify([a0.manAnim,a0.manDur,a0.armAnim,a0.nAnim]));
 check("A4. three small stars are drawn and the ground line is the long one (114) so there is room to dance",a0.sparkN===3&&a0.floorX2===114,JSON.stringify([a0.sparkN,a0.floorX2]));
 // the dance in the middle (all animations paused at 1.9 s, in the air of the last jump): the man is off the ground
 await p.evaluate(()=>document.getAnimations().forEach(x=>{ x.pause(); x.currentTime=2100; }));
 await p.waitForTimeout(80);
 const air=await snap();
 check("A5. in the middle of the dance (the highest jump) the man is IN THE AIR: his feet are well above the ground line",air.lowest<air.floorY-8,JSON.stringify([air.lowest,air.floorY]));
 check("A6. round 3: there is no banner at all (the man has the whole drawing)",air.banner===0,String(air.banner));
 await p.evaluate(()=>document.getAnimations().forEach(x=>{ x.finish(); }));
 await p.waitForTimeout(80);
 const end=await snap();
 check("A7. at the end he stands ON the ground: the lowest point of his feet is on the ground line (within 2 px)",near(end.lowest,end.floorY,2.5),JSON.stringify([end.lowest,end.floorY]));
 check("A8. at the end both arms are UP in a V: each hand is at least 15 px above its shoulder (a hanging arm is below it)",end.armUp.every(d=>d>=15),JSON.stringify(end.armUp));
 check("A9. at the end the stars are gone (opacity 0) and the rope is gone (opacity 0)",end.spark.every(o=>o==="0")&&end.rope==="0",JSON.stringify([end.spark,end.rope]));
 check("A10. at the end there is no text on the drawing: no banner, no bubble, the hidden status line is 1 px",end.banner===0&&end.hiddenOnly,JSON.stringify([end.banner,end.hiddenOnly]));

 // ---- B. the next word starts clean: the rope is back, no stars, only the wrong letters' parts ----
 await p.click("#hmNext"); await p.waitForSelector("#hmWord .hl");
 const clean=await p.evaluate(()=>({cls:document.querySelector(".hm").className,man:document.querySelectorAll("#hmSvg .man > *").length,rope:getComputedStyle(document.querySelector("#hmSvg .rope")).opacity,spark:document.querySelectorAll("#hmSvg .spark").length,floor:[...document.querySelectorAll("#hmSvg .gal line")].find(l=>l.y1.baseVal.value===130).x2.baseVal.value}));
 check("B1. the next word starts clean: no `won`, no parts of the man, the rope is there, no stars, the short ground line",!/won/.test(clean.cls)&&clean.man===0&&clean.rope==="1"&&clean.spark===0&&clean.floor===90,JSON.stringify(clean));

 // ---- C. a lost game is not changed: it still falls (no dance classes), the man is not whole unless 6 wrong ----
 await press(["Q","W","R","T","Y","U"]);
 const lost=await p.evaluate(()=>({cls:document.querySelector(".hm").className,spark:document.querySelectorAll("#hmSvg .spark").length,man:getComputedStyle(document.querySelector("#hmSvg .man")).animationName}));
 check("C1. a lost game still plays the fall (hmDrop), without stars of the dance",/fell/.test(lost.cls)&&!/won/.test(lost.cls)&&lost.spark===0&&lost.man==="hmDrop",JSON.stringify(lost));
 await p.click("#hmNext"); await p.waitForSelector("#hmWord .hl");

 // ---- D. reduced motion: no animation at all, the final pose at once ----
 await p.emulateMedia({reducedMotion:"reduce"});
 await win();
 const rm=await snap();
 check("D1. with reduced motion nothing is animated (no running animation) and the man is already standing on the ground with his arms up",rm.nAnim===0&&near(rm.lowest,rm.floorY,2.5)&&rm.armUp.every(d=>d>=15),JSON.stringify([rm.nAnim,rm.lowest,rm.floorY,rm.armUp]));
 check("D2. with reduced motion the stars and the rope are not shown, and there is still no banner",rm.spark.every(o=>o==="0")&&rm.rope==="0"&&rm.banner===0,JSON.stringify([rm.spark,rm.rope,rm.banner]));
 check("D3. no page errors",app.errors.length===0,app.errors.join("|"));
 await app.close(); done();
})().catch(e=>{ check("the hangman-win test itself crashed",false,String(e&&e.stack||e)); done(); });
