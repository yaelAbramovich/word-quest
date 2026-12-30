// Shared by tests/story-chips.test.js and tests/long-words.test.js: finds every English word (letters only) that sits on more than one line on the page.
// A word cut in the middle ("ski" / "m") is drawn on two lines; a phrase that wraps BETWEEN its words is fine. scan(page) -> a list of text lines like "skim (B, box 26 px)".
const SCAN=`()=>{
 const out=[], seen=new Set(), walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 for(let n;(n=walker.nextNode());){
  const el=n.parentElement; if(!el||el.closest("[hidden],script,style")||!n.nodeValue.trim()) continue;
  const cs=getComputedStyle(el); if(cs.display==="none"||cs.visibility==="hidden") continue;
  const re=/[A-Za-z][A-Za-z'’-]*/g; let m;
  while((m=re.exec(n.nodeValue))){
   const r=document.createRange(); r.setStart(n,m.index); r.setEnd(n,m.index+m[0].length);
   const rs=[...r.getClientRects()].filter((x)=>x.width>0&&x.height>0), lines=new Set(rs.map((x)=>Math.round(x.top/4)));
   if(lines.size>1){ const k=m[0]+"|"+el.className; if(!seen.has(k)){ seen.add(k); out.push(m[0]+" ("+(el.className||el.tagName)+", box "+Math.round(el.getBoundingClientRect().width)+" px)"); } }
  }
 }
 return out;
}`;
const scan=(p)=>p.evaluate("("+SCAN+")()");
module.exports={SCAN,scan};
