"use strict";
// The "Slay the Word" brand guard (kit v2): head and manifest, untouched kit files, the kit colors and no other color, the
// :root tokens of style.css equal to brand/tokens/colors.css, local fonts, the header logo and icon buttons in a real
// browser, readable contrast, and every earlier palette gone.
// The quiz-screen geometry, the icons, "no emoji" and the other screens are in tests/brand-screens.test.js.
// Plain Node + Playwright through helpers.js. Every check name says in plain English what is proved.
const {openApp,check,done}=require("./helpers");
const fs=require("fs"), path=require("path"), crypto=require("crypto");
const ROOT=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const exists=f=>fs.existsSync(path.join(ROOT,f));
const lineAt=(text,i)=>text.slice(0,i).split("\n").length;
const blank=s=>s.replace(/[^\n]/g," ");   // same length, same line breaks: line numbers stay right

// ---------------------------------------------------------------------------------------------------------------
// Settings you may want to edit
// ---------------------------------------------------------------------------------------------------------------
// The approved color list = the 14 colors of the kit file brand/tokens/colors.css (cream, white, blush, blush-soft, rose, rose-deep,
// sage, sage-soft, sage-deep, ink, ink-muted, line, track, wrong-border). They are READ from that file, never retyped here, so the
// kit stays the only source. White may also be written #FFF. Nothing else is allowed (no derived tint, no other palette).
const KIT_FILE="brand/tokens/colors.css";
const KIT_COLOR_NAMES=["cream","white","blush","blush-soft","rose","rose-deep","sage","sage-soft","sage-deep","ink","ink-muted","line","track","wrong-border"];
const KIT=(()=>{   // every token of the kit's :root block: "--stw-cream" -> "#FBF6F0", "var(--stw-cream)", a font stack or a size
 const out={}; if(!exists(KIT_FILE)) return out;
 const text=read(KIT_FILE).replace(/\/\*[\s\S]*?\*\//g,""), root=text.match(/:root\s*\{([^}]*)\}/);
 for(const m of (root?root[1]:"").matchAll(/(--stw-[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]]=m[2].replace(/\s+/g," ").trim();
 return out;
})();
const KIT_HEX=Object.entries(KIT).filter(([,v])=>/^#[0-9a-f]{6}$/i.test(v));
const APPROVED=new Set(KIT_HEX.map(([,v])=>v.slice(1).toUpperCase()));
const hexToRgb=h=>{ const n=parseInt(h.replace("#",""),16); return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; };
const kitRgb=name=>KIT["--stw-"+name]?hexToRgb(KIT["--stw-"+name]):null;   // "rgb(58, 53, 72)" as getComputedStyle prints it
// A translucent color (alpha below 1) may only be ink or white: rgba(58,53,72,a) or rgba(255,255,255,a).
const TRANSLUCENT_BASES=new Set(["3A3548","FFFFFF"]);
// The ONE narrow exception to "kit colors only" (the owner's decision of 2026-12-17): the word search gives every found word its own
// pastel color. These 7 hexes are NOT kit colors. They may be written ONLY as the tokens --stw-ws-0 .. --stw-ws-6 inside :root of
// style.css, and those tokens may be used ONLY by the rules .ws.found.wN and .chip.done.wN (N = the same number). Everything else
// (the .js files, index.html, every other CSS rule) stays strict: kit colors only.
const WS_COLORS=[["--stw-ws-0","#C9F2D9"],["--stw-ws-1","#CFE3FF"],["--stw-ws-2","#FFD9E6"],["--stw-ws-3","#FFE9BD"],["--stw-ws-4","#E2D6FF"],["--stw-ws-5","#C9F0F2"],["--stw-ws-6","#E6F0B8"]];
const WS_BY_NAME=new Map(WS_COLORS), WS_NAMES=new Set(WS_BY_NAME.keys());
// Text that is allowed to fail the contrast scan. It starts EMPTY and must stay that way unless the owner agrees.
// An entry is {state:"<state name as printed by the check>", selector:"<selector as printed>", reason:"<why>"}.
const EXCEPTIONS=[];

// ---------------------------------------------------------------------------------------------------------------
// Reading colors out of CSS, HTML and JS (used by section 3; the scanners are tested on small samples first)
// ---------------------------------------------------------------------------------------------------------------
// RULES (section 3, "approved colors only"):
//  * CSS (style.css): only DECLARATIONS are read (the text between { and } of a rule), never selectors, so ids such as
//    #acct, #view, #awRows or #add in a selector can never be mistaken for a color. Comments, "strings" and url(...)
//    contents are blanked first (so url(#frag) and content:"#abc" are ignored). Inside a declaration every #token must be a
//    valid hex color (3, 4, 6 or 8 digits) on the approved list; rgb()/rgba()/hsl()/hsla() are parsed too.
//  * HTML (index.html) and JS (the .js files in the repo root): comments are removed, and only text that can really hold a
//    color is looked at. In .js files that is the inside of string literals and template literals only (never code).
//    A hex counts only when it has 3, 4, 6 or 8 hex digits AND is preceded by a quote (the start of the string), a colon, a
//    space or "(" AND is followed by a quote (the end of the string), a semicolon, a space, a comma or ")".
//    It is NOT counted when it is an element id lookup: when the string is an argument of $ / $$ / querySelector /
//    querySelectorAll / closest / matches / getElementById, when the name is an id that exists in the page or the scripts
//    (id="add" makes "#add" an id), or when it is the target of an href ("#bad" in href="#bad").
//  * A translucent color (alpha below 1, in rgba(), hsla(), #rrggbbaa or #rgba) must be ink or white. rgb/hsl colors with no
//    alpha are turned into hex and must be on the list. Any other color function (hwb, lab, oklch, color-mix ...) is refused.
const NAMED=("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat whitesmoke yellow yellowgreen").split(" ");
const NAMED_RE=new RegExp("(?<![\\w-])("+NAMED.join("|")+")(?![\\w(-])","gi");
const COLOR_PROPS=/^(color|background|background-color|border|border-(top|right|bottom|left|inline|block)(-[a-z]+)*|border-color|outline|outline-color|box-shadow|text-shadow|fill|stroke|text-decoration|text-decoration-color|caret-color|accent-color|column-rule|-webkit-text-fill-color|--[\w-]+)$/i;
const SELECTOR_CALLS=new Set(["$","$$","querySelector","querySelectorAll","closest","matches","getElementById"]);
const FN_RE=/(?<![\w-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color|light-dark)\(/gi;

// "" if the color is allowed, otherwise the reason it is not
function judgeColor(raw){
 if(raw[0]==="#"){
  const d=raw.slice(1);
  if(!/^[0-9a-f]+$/i.test(d)) return "is not a valid hex color";
  if(![3,4,6,8].includes(d.length)) return `has ${d.length} hex digits (a color needs 3, 4, 6 or 8)`;
  let h=d.toUpperCase(), a=255;
  if(h.length<=4) h=[...h].map(c=>c+c).join("");
  if(h.length===8){ a=parseInt(h.slice(6),16); h=h.slice(0,6); }
  if(a<255) return TRANSLUCENT_BASES.has(h)?"":"is a translucent color that is not ink (#3A3548) or white (#FFFFFF)";
  return APPROVED.has(h)?"":"is not on the approved color list";
 }
 const m=raw.match(/^([a-z-]+)\(([\s\S]*)\)$/i);
 if(!m) return "cannot be read as a color";
 const fn=m[1].toLowerCase();
 if(!["rgb","rgba","hsl","hsla"].includes(fn)) return `uses ${fn}(), which is not allowed (only #hex, rgb()/rgba() and hsl()/hsla())`;
 const parts=m[2].trim().split(/\s*[,/]\s*|\s+/).filter(Boolean);
 if(parts.length<3||parts.length>4) return "cannot be read as a color";
 let a=1;
 if(parts[3]!==undefined){ a=/%$/.test(parts[3])?parseFloat(parts[3])/100:Number(parts[3]); if(!isFinite(a)) return "has an alpha value that cannot be read"; }
 let r,g,b;
 if(fn.startsWith("rgb")) [r,g,b]=parts.slice(0,3).map(p=>/%$/.test(p)?parseFloat(p)*2.55:Number(p));
 else{
  const h=parseFloat(parts[0]), s=/%$/.test(parts[1])?parseFloat(parts[1])/100:NaN, l=/%$/.test(parts[2])?parseFloat(parts[2])/100:NaN;
  if(![h,s,l].every(isFinite)) return "cannot be read as a color";
  const k=n=>(n+h/30)%12, f=n=>l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k(n)-3,9-k(n),1));
  [r,g,b]=[f(0),f(8),f(4)].map(v=>v*255);
 }
 if(![r,g,b].every(isFinite)) return "cannot be read as a color (it uses var(), calc() or something else that is not a number)";
 [r,g,b]=[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))));
 const hex=[r,g,b].map(v=>v.toString(16).padStart(2,"0")).join("").toUpperCase();
 if(a<1) return TRANSLUCENT_BASES.has(hex)?"":"is a translucent color that is not ink rgba(58,53,72,a) or white rgba(255,255,255,a)";
 return APPROVED.has(hex)?"":"is not on the approved color list";
}
// every color token in `text`: {index, raw}. mode "css": every #token (the text is declarations only). mode "loose": the context rule above.
function colorTokens(text,mode){
 const out=[]; let m;
 FN_RE.lastIndex=0;
 const fnRanges=[];
 while((m=FN_RE.exec(text))){
  let depth=0, j=m.index+m[0].length-1;
  for(;j<text.length;j++){ if(text[j]==="(") depth++; else if(text[j]===")"&&--depth===0) break; }
  const end=Math.min(j,text.length-1);
  out.push({index:m.index,raw:text.slice(m.index,end+1)}); fnRanges.push([m.index,end]); FN_RE.lastIndex=end+1;
 }
 const hexRe=mode==="css"?/#[0-9a-z_-]+/gi:/(?<![^"'(:\s])#[0-9a-f]{3,8}(?![^"';,)\s])/gi;
 while((m=hexRe.exec(text))){
  if(fnRanges.some(([a,b])=>m.index>=a&&m.index<=b)) continue;
  if(mode!=="css"&&![3,4,6,8].includes(m[0].length-1)) continue;
  out.push({index:m.index,raw:m[0]});
 }
 return out.sort((a,b)=>a.index-b.index);
}
// CSS: comments, "strings" and url(...) blanked
const maskComments=css=>css.replace(/\/\*[\s\S]*?(\*\/|$)/g,m=>blank(m));
function maskCss(css){
 let t=maskComments(css);
 t=t.replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi,m=>"url("+blank(m.slice(4,-1))+")");
 return t.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,m=>m[0]+blank(m.slice(1,-1))+m[m.length-1]);
}
// the declaration blocks of masked CSS: [{prelude,start,end}] (the text between { and } of every rule; @media/@keyframes groups are looked through)
function declBlocks(masked){
 const out=[], stack=[]; let last=0;
 const GROUP=/^@(media|supports|keyframes|-webkit-keyframes|container|layer|document)\b/i;
 for(let i=0;i<masked.length;i++){
  const c=masked[i];
  if(c==="{"){ const prelude=masked.slice(last,i).trim(); stack.push({group:GROUP.test(prelude),prelude,start:i+1}); last=i+1; }
  else if(c==="}"){ const b=stack.pop(); if(b&&!b.group) out.push({prelude:b.prelude,start:b.start,end:i}); last=i+1; }
  else if(c===";") last=i+1;
 }
 return out;
}
// every declaration of a stylesheet, also inside @media: [{line,prop,value,prelude}]. The split uses the masked copy (a ";" inside a
// string or comment is ignored); the value keeps its strings.
function declsOf(css){
 const masked=maskCss(css), clean=maskComments(css), out=[];
 for(const b of declBlocks(masked)){
  const body=clean.slice(b.start,b.end), mbody=masked.slice(b.start,b.end); let pos=0;
  for(const d of mbody.split(";")){
   const c=d.indexOf(":");
   if(c>0) out.push({line:lineAt(css,b.start+pos+(d.length-d.trimStart().length)),prop:d.slice(0,c).trim().toLowerCase(),value:body.slice(pos+c+1,pos+d.length).replace(/!important/i,"").trim(),prelude:b.prelude});
   pos+=d.length+1;
  }
 }
 return out;
}
const fmtDecl=d=>`style.css:${d.line}  ${d.prelude} { ${d.prop}: ${d.value} }`;
// -> {colors:[{index,line,raw,why,inRoot}], named:[{line,raw}]}
// allowWs (style.css only): a hex is also fine when it is the WHOLE value of the declaration "--stw-ws-N: #hex" inside :root and the
// name and the hex are a pair of WS_COLORS. Nothing else gets the exception (not another name, not another hex, not another rule).
function scanCss(css,allowWs=false){
 const masked=maskCss(css), colors=[], named=[];
 for(const b of declBlocks(masked)){
  const body=masked.slice(b.start,b.end), root=b.prelude===":root";
  for(const t of colorTokens(body,"css")){
   let why=judgeColor(t.raw);
   if(why&&allowWs&&root&&t.raw[0]==="#"){
    const ds=body.lastIndexOf(";",t.index)+1, head=body.slice(ds,t.index), c=head.indexOf(":"), name=c>0?head.slice(0,c).trim():"";
    const wholeValue=c>0&&head.slice(c+1).trim()===""&&/^\s*(;|$)/.test(body.slice(t.index+t.raw.length));
    if(wholeValue&&WS_BY_NAME.has(name)&&WS_BY_NAME.get(name).toUpperCase()===t.raw.toUpperCase()) why="";
   }
   colors.push({index:b.start+t.index,line:lineAt(css,b.start+t.index),raw:t.raw,why,inRoot:root});
  }
  let pos=0;
  for(const decl of body.split(";")){
   const c=decl.indexOf(":");
   if(c>0&&COLOR_PROPS.test(decl.slice(0,c).trim())){
    const value=decl.slice(c+1); NAMED_RE.lastIndex=0; let m;
    while((m=NAMED_RE.exec(value))) named.push({line:lineAt(css,b.start+pos+c+1+m.index),raw:m[0]});
   }
   pos+=decl.length+1;
  }
 }
 return {colors,named};
}
// HTML: comments removed (blanked), the context rule applied to the whole text
function knownIds(texts){
 const ids=new Set();
 for(const t of texts){
  for(const m of t.matchAll(/\bid\s*=\s*\\?["']([^"'\\\s>]+)/g)) ids.add(m[1]);
  for(const m of t.matchAll(/\.id\s*=\s*["']([^"']+)["']/g)) ids.add(m[1]);
  for(const m of t.matchAll(/getElementById\(\s*["']([^"']+)["']/g)) ids.add(m[1]);
 }
 return ids;
}
const isHrefTarget=(before)=>/\bhref\s*=\s*["']$/i.test(before);
function scanHtml(html,ids){
 const t=html.replace(/<!--[\s\S]*?-->/g,m=>blank(m)), out=[];
 for(const k of colorTokens(t,"loose")){
  if(k.raw[0]==="#"&&(ids.has(k.raw.slice(1))||isHrefTarget(t.slice(Math.max(0,k.index-8),k.index)))) continue;
  out.push({line:lineAt(html,k.index),raw:k.raw,why:judgeColor(k.raw)});
 }
 return out;
}
// JS: the contents of every string literal and template literal (comments and regular expression literals are skipped)
function jsLiterals(src){
 const lits=[], n=src.length; let i=0, prev="", prevWord="";
 const WORDS=new Set(["return","typeof","case","in","of","delete","void","throw","new","else","do","instanceof","yield","await"]);
 const regexOK=()=>prev===""||"([{,;=:!&|?+-*%<>~^".includes(prev)||(/\w/.test(prev)&&WORDS.has(prevWord));
 function code(untilBrace){
  let depth=0;
  while(i<n){
   const c=src[i], d=src[i+1];
   if(c==="/"&&d==="/"){ while(i<n&&src[i]!=="\n") i++; continue; }
   if(c==="/"&&d==="*"){ const e=src.indexOf("*/",i+2); i=e<0?n:e+2; continue; }
   if(c==='"'||c==="'"){ const s=++i; while(i<n&&src[i]!==c&&src[i]!=="\n"){ if(src[i]==="\\") i++; i++; } lits.push({start:s,end:Math.min(i,n)}); i++; prev=c; prevWord=""; continue; }
   if(c==="`"){ i++; template(); prev="`"; prevWord=""; continue; }
   if(c==="/"&&regexOK()){ i++; let cls=false; while(i<n&&src[i]!=="\n"){ if(src[i]==="\\"){ i+=2; continue; } if(src[i]==="[") cls=true; else if(src[i]==="]") cls=false; else if(src[i]==="/"&&!cls) break; i++; } i++; while(i<n&&/[a-z]/i.test(src[i])) i++; prev=")"; prevWord=""; continue; }
   if(/\s/.test(c)){ i++; continue; }
   if(/[\w$]/.test(c)){ const s=i; while(i<n&&/[\w$]/.test(src[i])) i++; prevWord=src.slice(s,i); prev=src[i-1]; continue; }
   if(untilBrace){ if(c==="{") depth++; else if(c==="}"){ if(depth===0) return; depth--; } }
   prev=c; prevWord=""; i++;
  }
 }
 function template(){
  let s=i;
  while(i<n&&src[i]!=="`"){
   if(src[i]==="\\"){ i+=2; continue; }
   if(src[i]==="$"&&src[i+1]==="{"){ lits.push({start:s,end:i}); i+=2; code(true); i++; s=i; continue; }
   i++;
  }
  lits.push({start:s,end:Math.min(i,n)}); i++;
 }
 code(false);
 return lits;
}
function calleeBefore(src,quote){   // the function name when the literal is the first argument of a call: name( "..."
 let i=quote-1; while(i>=0&&/\s/.test(src[i])) i--;
 if(src[i]!=="(") return "";
 i--; while(i>=0&&/\s/.test(src[i])) i--;
 const e=i+1; while(i>=0&&/[\w$]/.test(src[i])) i--;
 return src.slice(i+1,e);
}
function scanJs(src,ids){
 const out=[];
 for(const L of jsLiterals(src)){
  const text=src.slice(L.start,L.end), callee=calleeBefore(src,L.start-1);
  for(const k of colorTokens(text,"loose")){
   if(k.raw[0]==="#"&&(SELECTOR_CALLS.has(callee)||ids.has(k.raw.slice(1))||isHrefTarget(text.slice(Math.max(0,k.index-8),k.index)))) continue;
   out.push({line:lineAt(src,L.start+k.index),raw:k.raw,why:judgeColor(k.raw)});
  }
 }
 return out;
}
// Where may a --stw-ws-N token be USED? Only by the rule of its own number: ".ws.found.wN" (optionally followed by
// ":not(.sel):not(.miss)", so the selection and the wrong-guess looks stay on top) or ".chip.done.wN" (optionally "::before").
// Returns {bad:[text], uses:Set of "cell0".."cell6" / "chip0".."chip6"}. Inside :root only the seven definitions may name a ws token.
const WS_CELL_RULE=/^\.ws\.found\.w([0-6])(?::not\(\.sel\):not\(\.miss\))?$/, WS_CHIP_RULE=/^(?:\.chip\.done|\.wsfly)\.w([0-6])(?:::before)?$/;   // round 4: .wsfly.wN is the copy of a found word that pops out and flies to its chip: the same colour
function wsTokenUses(css){
 const bad=[], uses=new Set();
 for(const d of declsOf(css)){
  const names=[...d.value.matchAll(/--stw-ws-[\w-]*/g)].map(m=>m[0]); if(!names.length) continue;
  if(d.prelude===":root"){ bad.push(`${fmtDecl(d)}  uses ${names.join(", ")} inside :root (a ws token is only defined there, with its hex)`); continue; }
  const sel=d.prelude.replace(/\s+/g," ").trim(), m=sel.match(WS_CELL_RULE)||sel.match(WS_CHIP_RULE);
  if(!m){ bad.push(`${fmtDecl(d)}  uses ${names.join(", ")} but the rule is not .ws.found.wN, .chip.done.wN or .wsfly.wN`); continue; }
  for(const n of names){ if(n!=="--stw-ws-"+m[1]) bad.push(`${fmtDecl(d)}  uses ${n} but the rule is for number ${m[1]}`); else uses.add((WS_CELL_RULE.test(sel)?"cell":/^\.wsfly/.test(sel)?"fly":"chip")+m[1]); }
 }
 return {bad,uses};
}
// failure lines "file:lines  thing  reason", one per distinct thing (all the lines where it appears are listed together)
function groupFmt(file,items){
 const m=new Map();
 for(const o of items){ const k=o.raw+"|"+(o.why||""); if(!m.has(k)) m.set(k,{raw:o.raw,why:o.why,lines:[]}); m.get(k).lines.push(o.line); }
 return [...m.values()].map(g=>`${file}:${[...new Set(g.lines)].join(",")}  ${g.raw}  ${g.why||""}`.trimEnd());
}
// every match of `re` in a text: [{file,line,raw}]
function hitsIn(file,text,re){ const out=[]; for(const m of text.matchAll(new RegExp(re.source,"gi"))) out.push({file,line:lineAt(text,m.index),raw:m[0]}); return out; }
function fmtHits(hits){
 const m=new Map();
 for(const h of hits){ const k=h.file+"|"+h.raw.toLowerCase(); if(!m.has(k)) m.set(k,{file:h.file,raw:h.raw,lines:[]}); m.get(k).lines.push(h.line); }
 return [...m.values()].map(g=>`${g.file}:${[...new Set(g.lines)].join(",")}  ${g.raw}`).join("\n   ");
}
const J=x=>x===null||x===undefined?"not found in the page":JSON.stringify(x);

// ---------------------------------------------------------------------------------------------------------------
// Files of the page (read once)
// ---------------------------------------------------------------------------------------------------------------
const exceptTests=f=>f.endsWith(".js")&&!f.endsWith(".test.js");
const APP_JS=fs.readdirSync(ROOT).filter(exceptTests).sort();   // account.js addwords.js ... in the repo root (tests are in tests/)
const CSS=read("style.css"), HTML=read("index.html");
const IDS=knownIds([HTML,...APP_JS.map(read)]);
const hitsFile=(file,re)=>hitsIn(file,read(file),re);

// pieces of index.html and the png header
function tagsOf(html,name){
 return [...html.replace(/<!--[\s\S]*?-->/g,m=>blank(m)).matchAll(new RegExp("<"+name+"\\b([^>]*)>","gi"))].map(m=>{
  const a={};
  for(const x of m[1].matchAll(/([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) a[x[1].toLowerCase()]=x[2]??x[3]??x[4]??"";
  return a;
 });
}
const sameTag=(tag,want)=>{ const k=Object.keys(tag).sort(), w=Object.keys(want).sort(); return JSON.stringify(k)===JSON.stringify(w)&&w.every(x=>x==="crossorigin"?(tag[x]===""||tag[x]==="anonymous"):tag[x]===want[x]); };
const show=o=>"<"+Object.entries(o).map(([k,v])=>v===""?k:`${k}="${v}"`).join(" ")+">";
function pngSize(f){ if(!exists(f)) return null; const b=fs.readFileSync(path.join(ROOT,f)); if(b.length<24||b.toString("latin1",1,4)!=="PNG") return null; return {w:b.readUInt32BE(16),h:b.readUInt32BE(20)}; }
const sha12=f=>exists(f)?crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT,f))).digest("hex").slice(0,12):null;

// a part that throws becomes one FAIL line, so one broken part never hides the rest
async function section(title,fn){ try{ await fn(); }catch(e){ check(title+": this part of the test crashed",false,String(e&&e.stack||e)); } }

// hard watchdog: 15 minutes (the machine can be very slow). It names the last step that was reached, so a hang is easy to find.
let app=null, lastStep="the start";
const step=t=>{ lastStep=t; console.log(`     > ${t}`); };
setTimeout(async()=>{ check("the whole brand test finishes within 15 minutes (no hang)",false,"timed out; the last step reached was: "+lastStep); try{ if(app) await app.close(); }catch(e){} done(); },900000).unref();

(async()=>{
 // =============================================================================================================
 // 1. Head and manifest (no browser)
 // =============================================================================================================
 await section("1 head and manifest",async()=>{
  const tags=tagsOf(HTML,"meta"), links=tagsOf(HTML,"link");
  const meta=n=>tags.filter(t=>t.name===n);
  const metaIs=(n,v)=>meta(n).length===1&&meta(n)[0].content.toLowerCase()===v.toLowerCase();
  check('index.html: <meta name="theme-color"> is #FBF6F0 (cream)',metaIs("theme-color","#FBF6F0"),JSON.stringify(meta("theme-color")));
  check('index.html: <meta name="apple-mobile-web-app-title"> is "Slay the Word"',metaIs("apple-mobile-web-app-title","Slay the Word"),JSON.stringify(meta("apple-mobile-web-app-title")));
  const title=HTML.match(/<title>([\s\S]*?)<\/title>/);
  check("index.html: <title> is exactly Slay the Word",!!title&&title[1]==="Slay the Word",title?JSON.stringify(title[1]):"no <title>");
  const linkCheck=(name,want)=>{ const same=links.filter(l=>l.rel===want.rel&&l.href===want.href); check(name,same.length===1&&sameTag(same[0],want),same.length?"found "+same.map(show).join(" "):"no <link> with rel="+want.rel+" href="+want.href+" ; links in the head: "+links.map(show).join(" ")); };
  linkCheck('index.html: has exactly <link rel="manifest" href="manifest.json">',{rel:"manifest",href:"manifest.json"});
  linkCheck('index.html: has exactly <link rel="icon" href="brand/favicon/favicon.svg" type="image/svg+xml">',{rel:"icon",href:"brand/favicon/favicon.svg",type:"image/svg+xml"});
  linkCheck('index.html: has exactly <link rel="icon" href="brand/favicon/favicon.ico" sizes="any">',{rel:"icon",href:"brand/favicon/favicon.ico",sizes:"any"});
  linkCheck('index.html: has exactly <link rel="apple-touch-icon" href="brand/icon/apple-touch-icon.png">',{rel:"apple-touch-icon",href:"brand/icon/apple-touch-icon.png"});
  const pre=["rubik-hebrew","rubik-latin","fredoka-latin"].map(n=>({rel:"preload",href:`brand/fonts/${n}.woff2`,as:"font",type:"font/woff2",crossorigin:""}));
  const preFound=pre.map(w=>links.filter(l=>l.rel==="preload"&&l.href===w.href));
  check('index.html: preloads the three fonts (rubik-hebrew, rubik-latin, fredoka-latin) with as="font" type="font/woff2" and crossorigin',preFound.every((f,i)=>f.length===1&&sameTag(f[0],pre[i]))&&links.filter(l=>l.rel==="preload").length===3,
   "preload links found: "+(links.filter(l=>l.rel==="preload").map(show).join(" ")||"none"));
  const named=links.map(l=>l.href).filter(h=>h&&!/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(h)).map(h=>h.split("#")[0].split("?")[0]);
  check("index.html: every local file named by a <link> in the head exists (the new head names at least 8: manifest, 2 icons, apple icon, 3 font preloads, stylesheet)",named.length>=8&&named.every(exists),(named.filter(f=>!exists(f)).length?"missing files: "+named.filter(f=>!exists(f)).join(", ")+" ; ":"")+"local files named by <link> tags: "+named.length+" ("+named.join(", ")+")");

  let man=null; try{ man=JSON.parse(read("manifest.json")); }catch(e){ check("manifest.json can be read as JSON",false,e.message); }
  if(man){
   check('manifest.json: name and short_name are both "Slay the Word"',man.name==="Slay the Word"&&man.short_name==="Slay the Word",`name=${JSON.stringify(man.name)} short_name=${JSON.stringify(man.short_name)}`);
   check("manifest.json: background_color and theme_color are both #FBF6F0 (cream)",String(man.background_color).toUpperCase()==="#FBF6F0"&&String(man.theme_color).toUpperCase()==="#FBF6F0",`background_color=${man.background_color} theme_color=${man.theme_color}`);
   const want=[{src:"brand/icon/icon-192.png",sizes:"192x192",type:"image/png"},{src:"brand/icon/icon-512.png",sizes:"512x512",type:"image/png"},{src:"brand/icon/icon.svg",sizes:"any",type:"image/svg+xml"}];
   const got=man.icons||[];
   check("manifest.json: the three icons are brand/icon/icon-192.png (192x192), icon-512.png (512x512) and icon.svg (any)",got.length===3&&want.every((w,i)=>got[i]&&got[i].src===w.src&&got[i].sizes===w.sizes&&got[i].type===w.type),JSON.stringify(got));
   check("manifest.json: the three icon files exist",want.every(w=>exists(w.src)),"missing: "+want.filter(w=>!exists(w.src)).map(w=>w.src).join(", "));
   check("manifest.json: the rest is unchanged (start_url ./, scope ./, lang he, dir rtl, display standalone)",man.start_url==="./"&&man.scope==="./"&&man.lang==="he"&&man.dir==="rtl"&&man.display==="standalone",JSON.stringify({start_url:man.start_url,scope:man.scope,lang:man.lang,dir:man.dir,display:man.display}));
  }
  const s192=pngSize("brand/icon/icon-192.png"), s512=pngSize("brand/icon/icon-512.png"), s180=pngSize("brand/icon/apple-touch-icon.png");
  check("brand/icon/icon-192.png is a real PNG of 192 x 192 pixels",!!s192&&s192.w===192&&s192.h===192,s192?JSON.stringify(s192):"file missing or not a PNG");
  check("brand/icon/icon-512.png is a real PNG of 512 x 512 pixels",!!s512&&s512.w===512&&s512.h===512,s512?JSON.stringify(s512):"file missing or not a PNG");
  check("brand/icon/apple-touch-icon.png is a real PNG of 180 x 180 pixels",!!s180&&s180.w===180&&s180.h===180,s180?JSON.stringify(s180):"file missing or not a PNG");
  const old=["icon.svg","icon-192.png","icon-512.png","apple-touch-icon.png"];
  check("the old icon files in the repo root (icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png) are gone",old.every(f=>!exists(f)),"still there: "+old.filter(exists).join(", "));
 });

 // =============================================================================================================
 // 2. Brand files are untouched (first 12 characters of the SHA-1)
 // =============================================================================================================
 await section("2 brand files",async()=>{
  const FINGERPRINTS={
   "brand/logo/wordmark.svg":"2243c402e95c","brand/logo/wordmark-on-dark.svg":"c95c81cd354a","brand/logo/wordmark-tagline.svg":"ab157e2fbe72",
   "brand/icon/icon.svg":"376f6ba1627e","brand/icon/icon-192.png":"5ca9da6d9fef","brand/icon/icon-512.png":"483a5a69c4ca","brand/icon/apple-touch-icon.png":"f3e03f2d1314",
   "brand/favicon/favicon.svg":"53ee3506edef","brand/favicon/favicon.ico":"6a16cf80c267",
   // kit v2 additions: the header logo, the approved reference screen (picture and exact HTML) and the tokens file
   "brand/logo/wordmark-header.svg":"3cc6bb60f144","brand/screens/quiz-screen.png":"f0d8dea7db29","brand/screens/quiz-screen.html":"fb7d2a4b97d7","brand/tokens/colors.css":"d0b7385ff892"};
  for(const [f,fp] of Object.entries(FINGERPRINTS)){
   const got=sha12(f);
   check(`${f} is the kit file, byte for byte (SHA-1 starts with ${fp})`,got===fp,got===null?"the file does not exist":"SHA-1 starts with "+got+" instead");
  }
 });

 // =============================================================================================================
 // 3. Approved colors only
 // =============================================================================================================
 await section("3 approved colors",async()=>{
  // ---- the scanners themselves, on small samples (these must pass today and always: they prove the guard works) ----
  const offs=r=>r.colors.filter(c=>c.why).map(c=>c.raw);
  const sampleIds=new Set(["add","acct"]);
  let r=scanCss("#add .x{color:#bad}#acct{background:#FFF}");
  check("scanner self-check (CSS): ids in selectors (#add, #acct) are never read as colors, but a wrong color in a rule (#bad) is found",JSON.stringify(offs(r))==='["#bad"]',JSON.stringify(offs(r)));
  r=scanCss("/* #123456 and rgba(1,2,3,.5) */ .x{color:#3a3548;background:rgba(58,53,72,.4);border:1px solid rgb(255 255 255 / 40%);fill:url(#frag);content:\"#abc\"}");
  check("scanner self-check (CSS): approved colors, ink/white translucents, comments, url(#frag) and \"strings\" are not offenders",offs(r).length===0,JSON.stringify(offs(r)));
  r=scanCss(".x{color:rgba(0,0,0,.5);background:hsl(0,0%,50%);border:1px solid #12345;outline:#3A354880 solid;fill:#00000080;stroke:hwb(1 2% 3%);box-shadow:0 0 0 3px #A4524D}");
  check("scanner self-check (CSS): rgba black, hsl gray, a 5-digit hex, 8-digit hex that is not ink/white and hwb() are all found; ink at 50% and a rose ring are fine",JSON.stringify(offs(r))==='["rgba(0,0,0,.5)","hsl(0,0%,50%)","#12345","#00000080","hwb(1 2% 3%)"]',JSON.stringify(offs(r)));
  r=scanCss(".x{color:red;background:white;border:1px solid var(--red);fill:transparent}@media(max-width:380px){.y{color:#fff}}@keyframes s{to{background:#FBF6F0}}");
  check("scanner self-check (CSS): named colors are found (red) but white, transparent and var(--red) are not; rules inside @media and @keyframes are read",JSON.stringify(r.named.map(n=>n.raw))==='["red"]'&&offs(r).length===0,JSON.stringify(r.named)+JSON.stringify(offs(r)));
  r=scanCss(":root{--a:#D9837E}.x{color:#d9837e}");
  check("scanner self-check (CSS): it knows which colors sit inside :root",r.colors.length===2&&r.colors[0].inRoot===true&&r.colors[1].inRoot===false,JSON.stringify(r.colors));
  // ---- the word search exception (7 pastel hexes) is narrow: only these 7 pairs, only as :root tokens of style.css ----
  const wsRoot=":root{"+WS_COLORS.map(([n,h])=>`${n}:${h};`).join("")+"}";
  r=scanCss(wsRoot,true);
  check("scanner self-check (CSS): the 7 listed word-search hexes written as their own --stw-ws-0..6 tokens in :root are accepted by the style.css scan",r.colors.length===7&&offs(r).length===0,JSON.stringify(offs(r)));
  r=scanCss(wsRoot);
  check("scanner self-check (CSS): the same 7 hexes are refused when the exception is not switched on (the strict scan of any other CSS)",offs(r).length===7,JSON.stringify(offs(r)));
  r=scanCss(":root{--stw-ws-0:#C9F2DA;--stw-ws-7:#C9F2D9;--stw-ws-8:#123456;--stw-extra:#C9F2D9;--stw-ws-1:#3A3548}",true);
  check("scanner self-check (CSS): an 8th unlisted color is refused: a ws hex that is one digit off, a --stw-ws-7 name, a new hex under a ws name, a listed hex under another name, a kit hex is still fine",JSON.stringify(offs(r))==='["#C9F2DA","#C9F2D9","#123456","#C9F2D9"]',JSON.stringify(offs(r)));
  r=scanCss(".x{background:#C9F2D9;border-color:#e6f0b8}:root{--stw-ws-0:rgba(0,0,0,.5);--stw-ws-1:#CFE3FF url(#x)}",true);
  check("scanner self-check (CSS): a ws hex in an ordinary rule is refused even with the exception on; so is a ws token that is not just its hex (a color function, a hex followed by more)",offs(r).length===4,JSON.stringify(offs(r)));
  let u=wsTokenUses(".ws.found.w0:not(.sel):not(.miss){background:var(--stw-ws-0);border-color:var(--stw-ws-0)}.ws.found.w6{background:var(--stw-ws-6)}.chip.done.w3{background:var(--stw-ws-3)}.chip.done.w3::before{color:var(--stw-ws-3)}");
  check("scanner self-check (ws token scope): .ws.found.wN (with or without :not(.sel):not(.miss)), .chip.done.wN and its ::before may use --stw-ws-N",u.bad.length===0&&[...u.uses].sort().join()==="cell0,cell6,chip3",JSON.stringify(u.bad)+" "+[...u.uses]);
  u=wsTokenUses(".answer.correct{background:var(--stw-ws-0)}.ws.found.w1{background:var(--stw-ws-0)}.chip.done{background:var(--stw-ws-2)}.ws.found.w2,.ws.found.w3{background:var(--stw-ws-2)}.ws.sel{border-color:var(--stw-ws-4)}:root{--stw-chip:var(--stw-ws-5)}.chip.done.w5{background:var(--stw-ws-5)}");
  check("scanner self-check (ws token scope): a ws token in .answer.correct, in the wrong number's rule, in a rule without a number, in a comma list, in .ws.sel or in a :root role is refused; the right rule beside them is fine",u.bad.length===6&&[...u.uses].join()==="chip5",u.bad.length+" "+JSON.stringify(u.bad));
  let j=scanJs('const col=t.pct>=80?"#1f9d62":"#EEF3EB";const u="http://x.y/#abc",c="#654321";',sampleIds);
  check('scanner self-check (JS): a color in a string ("#1f9d62", "#654321") is found, an approved one is fine, "//" inside a string is not a comment, "/#abc" in a web address is not a color',JSON.stringify(j.filter(x=>x.why).map(x=>x.raw))==='["#1f9d62","#654321"]',JSON.stringify(j));
  j=scanJs('// color #123456\nconst a=1; /* "#abcdef" */ const re=/["\']#bad["\']/g; $("#add").x=1; document.querySelector("#bad .y"); const b=`<a href="#bad" id="acct">x</a><i style="color:#FFFFFF">y</i>`;',sampleIds);
  check("scanner self-check (JS): comments, regex literals, $(\"#add\"), querySelector(\"#bad ...\"), href=\"#bad\" and an approved color inside a template are not offenders",j.filter(x=>x.why).length===0,JSON.stringify(j));
  j=scanJs('const a=`<b style="color:${x}">#abc</b><i style="background:#123456;">`; const q=el("#bad"); setC("#abc");',new Set());
  check("scanner self-check (JS): inside a template with ${...} the style color #123456 is found; text like >#abc< is not; a hex passed to a function that is not a selector call (setC(\"#abc\")) is found, and so is el(\"#bad\") when no element has that id",JSON.stringify(j.filter(x=>x.why).map(x=>x.raw))==='["#123456","#bad","#abc"]',JSON.stringify(j));
  const h=scanHtml('<!-- #123456 --><meta name="theme-color" content="#6c5ce7"><a href="#bad">x</a><div id="add"></div><a href="#add">y</a><i style="color:#FBF6F0">z</i>',sampleIds);
  check("scanner self-check (HTML): a wrong theme-color is found; comments, href=\"#bad\", href=\"#add\" and an approved color are not offenders",JSON.stringify(h.filter(x=>x.why).map(x=>x.raw))==='["#6c5ce7"]',JSON.stringify(h));

  j=scanJs('const a="#C9F2D9",b=`<i style="background:#e6f0b8">x</i>`;',sampleIds);
  check("scanner self-check (JS): a word-search hex is still refused in a .js file (the exception is for style.css only)",JSON.stringify(j.filter(x=>x.why).map(x=>x.raw))==='["#C9F2D9","#e6f0b8"]',JSON.stringify(j));
  check("scanner self-check (HTML): a word-search hex is still refused in index.html",JSON.stringify(scanHtml('<i style="color:#CFE3FF">z</i>',sampleIds).filter(x=>x.why).map(x=>x.raw))==='["#CFE3FF"]',"");

  // ---- the real files ----
  const css=scanCss(CSS,true);
  const bad=css.colors.filter(c=>c.why);
  console.log(`     (style.css: ${css.colors.length} colors read)`);
  check("style.css uses only approved colors (every # color, rgb(), rgba() and hsl() in a rule is on the list, the only exception being the 7 word-search hexes as --stw-ws-0..6 in :root; offenders are listed with their line)",bad.length===0&&css.colors.length>0,bad.length?groupFmt("style.css",bad).join("\n   "):"no colors found at all");
  check("style.css uses no CSS color names (red, black, gray ...) in color properties; white, transparent and currentColor are allowed",css.named.length===0,groupFmt("style.css",css.named.map(n=>({line:n.line,raw:n.raw,why:"is a CSS color name"}))).join("\n   "));
  const outRoot=css.colors.filter(c=>c.raw[0]==="#"&&!c.inRoot);
  check("style.css writes hex colors only inside the :root block; every other rule uses var(--name), so one edit in :root can change the whole look",outRoot.length===0&&css.colors.some(c=>c.inRoot),outRoot.length?groupFmt("style.css",outRoot.map(o=>({line:o.line,raw:o.raw,why:"is a hex color written outside :root"}))).join("\n   "):"there is no :root block with colors");
  const grad=hitsIn("style.css",maskComments(CSS),/[\w-]*gradient\([^)]*\)?/);
  check("style.css has no gradient",grad.length===0,fmtHits(grad));
  // ---- every declaration of style.css, read once: {line,prop,value,prelude} (strings stay in `value`; the split uses the masked copy) ----
  const allDecls=declsOf(CSS), rootVars={};
  for(const d of allDecls) if(d.prelude===":root"&&d.prop.startsWith("--")) rootVars[d.prop]=d.value;
  // no shadows at all (kit rule "no shadows"): box-shadow is none everywhere (a focus ring is an outline), no text-shadow, no drop-shadow
  const shadows=allDecls.filter(d=>/^(-webkit-)?box-shadow$/.test(d.prop)&&d.value.toLowerCase()!=="none");
  check("every box-shadow in style.css is 'none' (the new look has no shadows at all; the focus ring is an outline)",shadows.length===0,shadows.map(fmtDecl).join("\n   "));
  const textShadows=allDecls.filter(d=>(d.prop==="text-shadow"&&d.value.toLowerCase()!=="none")||/drop-shadow\s*\(/i.test(d.value));
  check("style.css has no text-shadow and no filter: drop-shadow",textShadows.length===0,textShadows.map(fmtDecl).join("\n   "));

  // ---- the :root block equals the kit file, token by token ----
  const norm=v=>String(v===undefined?"":v).replace(/\s+/g," ").replace(/'/g,'"').replace(/\s*,\s*/g,", ").trim().toLowerCase();
  const diffTokens=names=>names.filter(n=>norm(rootVars[n])!==norm(KIT[n])).map(n=>`${n}: the kit says ${KIT[n]}, style.css :root says ${rootVars[n]===undefined?"nothing (not defined)":rootVars[n]}`);
  const kitNames=Object.keys(KIT), hexNames=KIT_HEX.map(([n])=>n);
  const roleNames=kitNames.filter(n=>/^var\(/.test(KIT[n])), shapeNames=kitNames.filter(n=>/^--stw-radius-/.test(n)), fontNames=kitNames.filter(n=>/^--stw-font-/.test(n));
  const kitWant=KIT_COLOR_NAMES.map(n=>"--stw-"+n).sort();
  check("self-check: brand/tokens/colors.css defines exactly the 14 kit colors of the plan (cream, white, blush, blush-soft, rose, rose-deep, sage, sage-soft, sage-deep, ink, ink-muted, line, track, wrong-border)",JSON.stringify(hexNames.slice().sort())===JSON.stringify(kitWant),"hex tokens found in the kit file: "+hexNames.join(", "));
  const colorDiff=diffTokens(hexNames);
  check("style.css :root defines each of the 14 kit colors (--stw-cream ... --stw-wrong-border) with EXACTLY the hex of brand/tokens/colors.css",hexNames.length===14&&colorDiff.length===0,hexNames.length!==14?"the kit file could not be read":colorDiff.join("\n   "));
  const roleDiff=diffTokens(roleNames);
  check("style.css :root defines the kit's semantic roles (--stw-bg, --stw-surface, --stw-text, ... --stw-link) exactly as the kit file does",roleNames.length>=19&&roleDiff.length===0,roleNames.length<19?"the kit file has only "+roleNames.length+" roles":roleDiff.join("\n   "));
  const shapeDiff=diffTokens(shapeNames);
  check("style.css :root radii are --stw-radius-sm 14px, -md 16px, -lg 24px, -pill 999px (as in the kit file)",shapeNames.length===4&&shapeDiff.length===0&&["--stw-radius-sm=14px","--stw-radius-md=16px","--stw-radius-lg=24px","--stw-radius-pill=999px"].every(x=>KIT[x.split("=")[0]]===x.split("=")[1]),shapeNames.length!==4?"the kit file has "+shapeNames.length+" radii":shapeDiff.join("\n   "));
  const fontDiff=diffTokens(fontNames);
  check("style.css :root font tokens --stw-font-display (Fredoka, Rubik, ...) and --stw-font-body (Rubik, ...) are exactly the kit's",fontNames.length===2&&fontDiff.length===0,fontNames.length!==2?"the kit file has "+fontNames.length+" font tokens":fontDiff.join("\n   "));
  const extra=Object.keys(rootVars).filter(n=>!(n in KIT)&&!WS_NAMES.has(n));
  check("style.css :root declares nothing but the kit's --stw-* tokens and the 7 word-search tokens --stw-ws-0..6 (no old --purple, --cream, --f0 ... variable is left, no 8th ws token)",extra.length===0&&Object.keys(rootVars).length>0,extra.length?"not in the kit file and not one of the 7 ws tokens: "+extra.join(", "):"there is no :root block with variables");
  // the word-search group: 7 tokens with EXACTLY the owner's hexes, in ONE labeled group (a comment that says what they are)
  const wsDiff=WS_COLORS.filter(([n,h])=>(rootVars[n]||"").toUpperCase()!==h).map(([n,h])=>`${n}: the owner's color is ${h}, style.css :root says ${rootVars[n]===undefined?"nothing (not defined)":rootVars[n]}`);
  check("style.css :root defines --stw-ws-0 .. --stw-ws-6 with EXACTLY the owner's 7 hexes (#C9F2D9 #CFE3FF #FFD9E6 #FFE9BD #E2D6FF #C9F0F2 #E6F0B8)",wsDiff.length===0,wsDiff.join("\n   "));
  const rootText=(CSS.match(/:root\s*\{([\s\S]*?)\n\}/)||[])[1]||"", wsStart=rootText.indexOf("--stw-ws-0");
  const before=wsStart<0?"":rootText.slice(0,wsStart), label=[...before.matchAll(/\/\*([\s\S]*?)\*\//g)].pop(), afterLabel=label?rootText.slice(label.index+label[0].length):"";
  const groupNames=[...afterLabel.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]).slice(0,7);
  check("the 7 ws tokens are ONE labeled group in :root: a comment that says 'word search only' and 'not part of the brand kit', then the 7 tokens one after the other",!!label&&/word search only/i.test(label[1])&&/not part of the (brand )?kit/i.test(label[1])&&JSON.stringify(groupNames)===JSON.stringify(WS_COLORS.map(x=>x[0])),label?`the comment says "${label[1].trim()}", the declarations after it start with ${groupNames.join(", ")}`:"no comment before the ws tokens (or no ws tokens)");
  const wsUse=wsTokenUses(CSS);
  const wantUses=[...Array(7).keys()].flatMap(n=>["cell"+n,"chip"+n]), missingUses=wantUses.filter(u=>!wsUse.uses.has(u));
  check("the ws tokens are used ONLY by the rules .ws.found.wN (optionally :not(.sel):not(.miss)), .chip.done.wN (optionally ::before) and .wsfly.wN (the flying copy of a found word, round 4), each with its own number N (never in .answer.correct, .ws.sel, a :root role or a rule without the number)",wsUse.bad.length===0,wsUse.bad.join("\n   "));
  check("every ws token is used by its cell rule .ws.found.wN and by its chip rule .chip.done.wN (7 + 7 rules; nothing defined and left unused, no number missing)",missingUses.length===0,"missing: "+missingUses.join(", "));
  // every color property outside :root takes its color from a kit token, never from an old variable name
  const badVars=[];
  for(const d of allDecls) if(d.prelude!==":root"&&!d.prop.startsWith("--")&&COLOR_PROPS.test(d.prop)) for(const m of d.value.matchAll(/var\(\s*(--[\w-]+)/g)) if(!(m[1] in KIT)&&!WS_NAMES.has(m[1])) badVars.push(`${fmtDecl(d)}  uses ${m[1]}, which is not a token of the kit file`);
  check("every color property in style.css outside :root uses var(--stw-...) tokens of the kit, or one of the 7 ws tokens (no old variable such as var(--purple) or var(--green); where a ws token may be used is checked above)",badVars.length===0&&allDecls.some(d=>/var\(\s*--stw-/.test(d.value)&&d.prelude!==":root"),badVars.length?badVars.join("\n   "):"no rule uses a --stw- token at all");

  const html=scanHtml(HTML,IDS), htmlBad=html.filter(x=>x.why);
  console.log(`     (index.html: ${html.length} colors read)`);
  check("index.html uses only approved colors (the theme-color tag and any style attribute)",htmlBad.length===0&&html.length>0,htmlBad.length?groupFmt("index.html",htmlBad).join("\n   "):"no colors found at all (the theme-color tag is missing?)");
  const jsBad=[]; let jsFound=0;
  for(const f of APP_JS){ const found=scanJs(read(f),IDS); jsFound+=found.length; jsBad.push(...groupFmt(f,found.filter(o=>o.why))); }
  console.log(`     (${APP_JS.length} app .js files scanned: ${APP_JS.join(" ")}; ${jsFound} colors read)`);
  check("the app's .js files use only approved colors (colors inside strings and templates, such as the meter colors in addwords.js)",jsBad.length===0&&APP_JS.length>=10,jsBad.join("\n   "));
  const varHits=[];
  for(const f of ["index.html",...APP_JS]){ const t=read(f); for(const m of t.matchAll(/var\(\s*(--[\w-]+)/g)) if(!(m[1] in KIT)) varHits.push({file:f,line:lineAt(t,m.index),raw:`var(${m[1]})`}); }
  check("index.html and the app's .js files use no CSS variable that is not a token of the kit file (for example var(--green) in addwords.js)",varHits.length===0,fmtHits(varHits));
  const wsRe=new RegExp(WS_COLORS.map(x=>x[1].slice(1)).join("|")+"|--stw-ws-","i"), wsElsewhere=["index.html","manifest.json",...APP_JS].flatMap(f=>hitsFile(f,wsRe));
  check("the 7 word-search hexes and the --stw-ws- tokens appear in no other file than style.css (index.html, manifest.json and the app's .js files are kit colors only; the class names w0..w6 are fine)",wsElsewhere.length===0,fmtHits(wsElsewhere));
  const kitHasWs=Object.keys(KIT).filter(n=>/-ws-/.test(n)).concat(KIT_HEX.filter(([,v])=>WS_COLORS.some(x=>x[1].toUpperCase()===v.toUpperCase())).map(([n])=>n));
  check("the kit's own token file brand/tokens/colors.css is untouched by the word-search colors (they are not kit colors)",kitHasWs.length===0,kitHasWs.join(", "));
 });

 // =============================================================================================================
 // 4. Fonts are local
 // =============================================================================================================
 await section("4 fonts",async()=>{
  const clean=maskComments(CSS);
  const faces=[...clean.matchAll(/@font-face\s*\{([^}]*)\}/gi)].map(m=>{
   const b=m[1], get=n=>{ const x=b.match(new RegExp("(?:^|[;\\s])"+n+"\\s*:\\s*([^;]+)","i")); return x?x[1].trim():null; };
   return {line:lineAt(clean,m.index),family:(get("font-family")||"").replace(/["']/g,""),weight:get("font-weight"),display:get("font-display"),range:get("unicode-range"),urls:[...(get("src")||"").matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi)].map(u=>u[1]??u[2]??u[3])};
  });
  const fam=n=>faces.filter(f=>f.family===n);
  check("style.css has @font-face rules for Rubik and for Fredoka",fam("Rubik").length>=2&&fam("Fredoka").length>=1,`@font-face families found: ${faces.map(f=>f.family).join(", ")||"none"}`);
  const want={Rubik:["brand/fonts/rubik-latin.woff2","brand/fonts/rubik-hebrew.woff2"],Fredoka:["brand/fonts/fredoka-latin.woff2"]};
  for(const [f,files] of Object.entries(want)){
   const got=fam(f).flatMap(x=>x.urls).sort();
   check(`@font-face ${f} points at ${files.join(" and ")} (and nothing else)`,JSON.stringify(got)===JSON.stringify(files.slice().sort()),"found: "+(got.join(", ")||"none"));
  }
  const all=faces.flatMap(f=>f.urls.map(u=>({line:f.line,u})));
  const badFiles=all.filter(({u})=>!/^brand\/fonts\/[\w.-]+\.woff2$/.test(u)||!exists(u)||fs.readFileSync(path.join(ROOT,u)).toString("latin1",0,4)!=="wOF2");
  check("every @font-face file is a local brand/fonts/*.woff2 that exists and really starts with the bytes wOF2",all.length>=3&&badFiles.length===0,all.length?badFiles.map(x=>`style.css:${x.line}  ${x.u}`).join("\n   "):"no @font-face files at all");
  check("every @font-face has font-display:swap",faces.length>=3&&faces.every(f=>f.display==="swap"),faces.filter(f=>f.display!=="swap").map(f=>`style.css:${f.line}  ${f.family} font-display=${f.display}`).join("\n   ")||"no @font-face at all");
  check("every @font-face has a unicode-range (so the Hebrew and Latin files are only fetched when used)",faces.length>=3&&faces.every(f=>f.range),faces.filter(f=>!f.range).map(f=>`style.css:${f.line}  ${f.family}`).join("\n   ")||"no @font-face at all");
  check("@font-face weights are ranges: Rubik 300 900 and Fredoka 300 700 (one variable file covers every weight)",faces.length>=3&&faces.every(f=>f.weight===(f.family==="Rubik"?"300 900":"300 700")),faces.map(f=>`${f.family}=${f.weight}`).join(", ")||"no @font-face at all");
  const hosts=["index.html","style.css",...APP_JS].flatMap(f=>hitsFile(f,/fonts\.(googleapis|gstatic)\.com/));
  check("no file loads fonts from Google (fonts.googleapis.com and fonts.gstatic.com appear nowhere in index.html, style.css or the app's .js files)",hosts.length===0,fmtHits(hosts));
  // every declaration that mentions Fredoka (outside @font-face) must list Rubik after it
  const masked=maskCss(CSS), noFace=[], ff=[];
  for(const b of declBlocks(masked)){
   if(/^@font-face/i.test(b.prelude)) continue;   // the @font-face rules name the family, they are not uses of it
   const full=clean.slice(b.start,b.end); let pos=0;
   for(const d of masked.slice(b.start,b.end).split(";")){
    const orig=full.slice(pos,pos+d.length);
    if(/fredoka/i.test(orig)) ff.push({line:lineAt(CSS,b.start+pos),text:orig.trim(),prelude:b.prelude});
    pos+=d.length+1;
   }
  }
  for(const x of ff){ const i=x.text.search(/fredoka/i), after=x.text.slice(i); if(!/rubik/i.test(after.replace(/fredoka/i,""))) noFace.push(`style.css:${x.line}  ${x.prelude}{ ${x.text} }`); }
  console.log(`     (${ff.length} declarations mention Fredoka)`);
  check("every rule that uses Fredoka lists Rubik after it (Fredoka has no Hebrew letters), for example font-family:Fredoka,Rubik,system-ui,sans-serif",ff.length>=1&&noFace.length===0,noFace.join("\n   ")||"Fredoka is not used in any rule (fonts are not applied)");
  // font weights: kit rule "Rubik 400 / 500 / 600": those three are used, nothing heavier
  const weightBad=[], weightsUsed=new Set();
  for(const d of declsOf(CSS)){
   if(/^@font-face/i.test(d.prelude)) continue;   // an @font-face weight is the RANGE a font file covers (300 900), not a weight the app uses
   if(d.prop==="font-weight"){ const v=d.value.toLowerCase(); weightsUsed.add(v); if(!["400","500","600","normal","inherit","initial","unset"].includes(v)) weightBad.push(fmtDecl(d)); }
   if(d.prop==="font"){ const m=d.value.match(/(?:^|\s)(bold|bolder|lighter|[1-9]00)(?=\s)/i); if(m){ weightsUsed.add(m[1]); if(!["400","500","600"].includes(m[1])) weightBad.push(fmtDecl(d)); } }
  }
  check("style.css uses the font weights 400, 500 and 600 and nothing heavier (no 700, 800, bold or bolder)",weightBad.length===0&&weightsUsed.has("500")&&weightsUsed.has("600"),weightBad.length?weightBad.join("\n   "):"weights seen in style.css: "+([...weightsUsed].join(", ")||"none")+" (500 and 600 must both be used)");
 });

 // =============================================================================================================
 // 5. In the browser: logo, header, fonts, no outside requests
 // 6. Contrast scan
 // =============================================================================================================
 try{
  step("opening the app in a browser (390 x 800)");
  const requests=[];
  app=await openApp({before:async page=>{ page.on("request",r=>requests.push(r.url())); }});
  const p=app.page; p.setDefaultTimeout(10000);
  const local=new URL(p.url()).host;
  await section("5 browser",async()=>{
   step("5 browser: header logo, icon buttons, fonts, outside requests");
   await p.waitForFunction(()=>{ const i=document.querySelector("img.wordmark"); return !i||i.complete; },null,{timeout:5000}).catch(()=>{});
   const head=await p.evaluate(()=>{
    const own=e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").trim();
    const img=document.querySelector("header img.wordmark"), r=img?img.getBoundingClientRect():null;
    const h1=document.querySelector("h1.sr-only"), h=h1?h1.getBoundingClientRect():null;
    // #acct is hidden unless someone is on a Firebase address: show it for a moment to measure it.
    // Chrome rounds a 1.5px border down to 1px in getComputedStyle; at page zoom 2 it prints 1.5px, so the border width is read at zoom 2.
    const btn=id=>{
     const b=document.getElementById(id); if(!b) return null;
     const was=b.hidden; b.hidden=false;
     const q=b.getBoundingClientRect(), cs=getComputedStyle(b), side=s=>["Top","Right","Bottom","Left"].map(x=>cs["border"+x+s]);
     const o={left:q.left,right:q.right,w:Math.round(q.width*10)/10,h:Math.round(q.height*10)/10,bg:cs.backgroundColor,color:side("Color"),style:side("Style"),radius:["TopLeft","TopRight","BottomRight","BottomLeft"].map(c=>cs["border"+c+"Radius"])};
     document.documentElement.style.zoom=2; o.width=side("Width"); document.documentElement.style.zoom="";
     b.hidden=was; return o;
    };
    return {
     img:img?{loaded:img.complete&&img.naturalWidth>0,natural:img.naturalWidth,width:r.width,height:r.height,left:r.left,right:r.right,alt:img.getAttribute("alt"),src:img.getAttribute("src"),vw:document.documentElement.clientWidth}:null,
     wq:[...document.body.querySelectorAll("*")].filter(e=>own(e)==="WQ").length, logo:!!document.querySelector(".logo"),
     h1:h1?{text:h1.textContent.trim(),w:h.width,h:h.height,pos:getComputedStyle(h1).position}:null,
     title:document.title, mute:btn("mute"), acct:btn("acct"), bodyFont:getComputedStyle(document.body).fontFamily };
   });
   const I=head.img, near=(a,b,t)=>Math.abs(a-b)<=t;
   check("the header has an img.wordmark that loaded (naturalWidth > 0)",!!I&&I.loaded,J(I));
   check("the wordmark src ends with brand/logo/wordmark-header.svg (the kit's header logo, tagline included)",!!I&&/brand\/logo\/wordmark-header\.svg$/.test(I.src||""),J(I));
   check('the wordmark alt is exactly "slay the word. Say it. Play it. Slay it."',!!I&&I.alt==="slay the word. Say it. Play it. Slay it.",J(I));
   check("the wordmark is shown 40 px high (within 0.5 px)",!!I&&near(I.height,40,0.5),J(I));
   check("the wordmark is shown at least 120 px wide (the minimum width of the logo)",!!I&&I.width>=120,J(I));
   check("the wordmark sits at the right: its right edge is the viewport width minus the 16 px page padding (within 1 px)",!!I&&near(I.right,I.vw-16,1),I?`right edge ${I.right}, viewport ${I.vw}, wanted ${I.vw-16}`:J(I));
   check("the old WQ box is gone: no .logo element and no element whose text is WQ",!head.logo&&head.wq===0,`.logo present: ${head.logo}; elements with the text WQ: ${head.wq}`);
   check('there is a visually hidden h1.sr-only with the text "Slay the Word" (screen readers still get a page title)',!!head.h1&&head.h1.text==="Slay the Word"&&head.h1.w<=1&&head.h1.h<=1&&head.h1.pos==="absolute",J(head.h1));
   check("document.title is Slay the Word",head.title==="Slay the Word",JSON.stringify(head.title));
   for(const [id,what] of [["mute","sound button"],["acct","profile button"]]){
    const b=head[id], all4=(arr,v)=>!!arr&&arr.length===4&&arr.every(x=>x===v);
    check(`the ${what} (#${id}) is 40 x 40 px, the height of the header logo (owner rule of 2026-12-18; within 0.5 px)`,!!b&&near(b.w,40,0.5)&&near(b.h,40,0.5),b?`it is ${b.w} x ${b.h} px (want 40 x 40)`:J(b));
    check(`the ${what} (#${id}) is white, with a 1.5px solid border in the --stw-line color and corner radius 14px`,!!b&&b.bg===kitRgb("white")&&all4(b.width,"1.5px")&&all4(b.style,"solid")&&all4(b.color,kitRgb("line"))&&all4(b.radius,"14px"),b?`background ${b.bg} (want ${kitRgb("white")}); border widths ${b.width} (want 1.5px); styles ${b.style}; colors ${b.color} (want ${kitRgb("line")}); radii ${b.radius} (want 14px)`:J(b));
    check(`the ${what} (#${id}) sits to the LEFT of the logo (its right edge is not past the logo's left edge)`,!!b&&!!I&&b.right<=I.left+0.5,b&&I?`button right edge ${b.right}, logo left edge ${I.left}`:!b?`the button #${id} is not in the page`:"the logo img.wordmark is not in the header yet (nothing to compare with)");
   }
   check("the page text font (body font-family) starts with Rubik",/^["']?Rubik["']?\s*(,|$)/i.test(head.bodyFont),head.bodyFont);

   // the English word in the quiz and on a flashcard is Fredoka (with Rubik behind it)
   await p.click("[data-tab=quiz]"); await p.waitForSelector("#qgame .word");
   const quizFont=await p.$eval("#qgame .word",e=>getComputedStyle(e).fontFamily);
   check("quiz: the English word (.word) is set in Fredoka, with Rubik after it for Hebrew letters",/^["']?Fredoka["']?\s*,/i.test(quizFont)&&/rubik/i.test(quizFont.replace(/fredoka/i,"")),quizFont);
   await p.click("[data-tab=cards]"); await p.click("#cdStart"); await p.waitForSelector(".cdcard .word");
   const cardFont=await p.$eval(".cdcard .word",e=>getComputedStyle(e).fontFamily);
   check("flashcard: the English word (.word) is set in Fredoka, with Rubik after it for Hebrew letters",/^["']?Fredoka["']?\s*,/i.test(cardFont)&&/rubik/i.test(cardFont.replace(/fredoka/i,"")),cardFont);
   // the page has now shown Hebrew, English words and a letter keyboard: every font face it needs has to be loaded
   await p.click("[data-tab=hangman]"); await p.click("[data-tab=quiz]");
   await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(400);
   const faces=await p.evaluate(()=>[...document.fonts].map(f=>({family:f.family.replace(/["']/g,""),status:f.status,range:f.unicodeRange,weight:f.weight})));
   // the browser writes unicode-range its own way (U+590-5FF, no leading zeros), so read the ranges as numbers: does the face cover this letter?
   const covers=(range,cp)=>String(range).split(",").some(t=>{ const m=t.trim().match(/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i); if(!m) return false; if(m[1].includes("?")) return cp>=parseInt(m[1].replace(/\?/g,"0"),16)&&cp<=parseInt(m[1].replace(/\?/g,"F"),16); const lo=parseInt(m[1],16), hi=m[2]?parseInt(m[2],16):lo; return cp>=lo&&cp<=hi; });
   const loaded=(fam,cp)=>faces.some(f=>f.family===fam&&f.status==="loaded"&&covers(f.range,cp));
   const dump=faces.map(f=>`${f.family} ${f.weight} ${f.status}  covers: ${covers(f.range,0x05D0)?"Hebrew ":""}${covers(f.range,0x41)?"Latin":""}`).join("\n   ")||"document.fonts is empty (no @font-face rules)";
   check("the Rubik Hebrew font face is loaded (document.fonts status is loaded)",loaded("Rubik",0x05D0),dump);
   check("the Rubik Latin font face is loaded (document.fonts status is loaded)",loaded("Rubik",0x41),dump);
   check("the Fredoka Latin font face is loaded (document.fonts status is loaded)",loaded("Fredoka",0x41),dump);
   const outside=requests.filter(u=>{ try{ const x=new URL(u); return /^https?:$/.test(x.protocol)&&x.host!==local; }catch(e){ return false; } });
   check("while the page loads and is used, no request goes to any host other than the local test server (no Google Fonts, no third party)",outside.length===0&&requests.length>5,outside.length?"outside requests:\n   "+outside.join("\n   "):`only ${requests.length} requests seen`);
   const fontReq=requests.filter(u=>/brand\/fonts\/.*\.woff2/.test(u));
   check("the three font files were fetched from the local brand/fonts/ folder",["rubik-hebrew","rubik-latin","fredoka-latin"].every(n=>fontReq.some(u=>u.includes(n+".woff2"))),"font requests seen: "+(fontReq.join(", ")||"none"));
  });

  // ---- 6. contrast scan ----
  await section("6 contrast",async()=>{
   // runs in the page: every visible element with its own text (a letter or a digit) -> text color against the real background
   const scan=()=>{
    const parse=s=>{
     let m=s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
     if(m) return {r:+m[1],g:+m[2],b:+m[3],a:m[4]===undefined?1:(m[4].endsWith("%")?parseFloat(m[4])/100:parseFloat(m[4]))};
     m=s.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
     if(m) return {r:+m[1]*255,g:+m[2]*255,b:+m[3]*255,a:m[4]===undefined?1:(m[4].endsWith("%")?parseFloat(m[4])/100:parseFloat(m[4]))};
     return null;
    };
    const mix=(a,b,w)=>({r:a.r*(1-w)+b.r*w,g:a.g*(1-w)+b.g*w,b:a.b*(1-w)+b.b*w});
    const lum=c=>{ const f=v=>{ v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); }; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
    const ratio=(a,b)=>{ const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); };
    const hex=c=>"#"+[c.r,c.g,c.b].map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");
    const selector=el=>{ const parts=[]; for(let n=el,d=0;n&&n!==document.body&&d<4;n=n.parentElement,d++){ let s=n.tagName.toLowerCase(); if(n.id) s+="#"+n.id; else if(n.classList.length) s+="."+[...n.classList].slice(0,3).join("."); parts.unshift(s); if(n.id) break; } return parts.join(" > "); };
    const ownText=el=>{
     let t=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("");
     if(el.matches("input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]):not([type=range]),textarea")) t+=" "+el.value;
     if(el.tagName==="SELECT") t+=" "+[...el.selectedOptions].map(o=>o.textContent).join(" ");
     return t.replace(/\s+/g," ").trim();
    };
    const offenders=[]; let scanned=0;
    for(const el of document.body.querySelectorAll("*")){
     if(el.closest("script,style,noscript,template,option,optgroup,svg,.sr-only,[hidden]")) continue;
     if(el.closest("[aria-hidden=true]")) continue;   // decorative marks and icons (the answer is also given in words)
     if(el.closest("button:disabled,input:disabled,select:disabled,textarea:disabled,fieldset:disabled")) continue;   // WCAG exempts inactive controls
     const text=ownText(el); if(!/[\p{L}\p{N}]/u.test(text)) continue;
     const cs=getComputedStyle(el), r=el.getBoundingClientRect();
     if(cs.display==="none"||cs.visibility!=="visible"||r.width<=0||r.height<=0||!el.getClientRects().length) continue;
     const chain=[]; for(let n=el;n;n=n.parentElement) chain.unshift(n);
     const sty=chain.map(n=>getComputedStyle(n)), last=chain.length-1;
     const ops=sty.map(s=>parseFloat(s.opacity)), j=ops.findIndex(o=>o<1);   // outermost element that is see-through
     const O=j<0?1:ops.slice(j).reduce((a,b)=>a*b,1);
     if(O<=0) continue;   // fully transparent: not visible
     const white={r:255,g:255,b:255};
     const flat=(from,to,base)=>{ let c=base, img=null; for(let k=from;k<to;k++){ const b=parse(sty[k].backgroundColor); if(b&&b.a>0) c=mix(c,b,b.a); if(sty[k].backgroundImage!=="none") img=chain[k]; } return {c,img}; };
     const t=parse(sty[last].color);
     const row={sel:selector(el),text:text.slice(0,40)};
     if(!t){ offenders.push({...row,why:"text color cannot be read: "+sty[last].color}); scanned++; continue; }
     let bg, txt, img;
     if(j<0){ const f=flat(0,chain.length,white); bg=f.c; img=f.img; txt=mix(bg,t,t.a); }
     else{ const back=flat(0,j,white).c, f=flat(j,chain.length,back); img=f.img; bg=mix(back,f.c,O); txt=mix(back,mix(f.c,t,t.a),O); }
     if(img){ offenders.push({...row,why:"has a background image ("+selector(img)+"), so the real background cannot be computed"}); scanned++; continue; }
     const size=parseFloat(cs.fontSize), bold=parseInt(cs.fontWeight,10)>=700, large=size>=24||(size>=18.66&&bold);
     const need=large?3:4.5, got=ratio(txt,bg); scanned++;
     if(got<need) offenders.push({...row,ratio:Math.round(got*100)/100,need,fg:hex(txt),bg:hex(bg),size:Math.round(size*10)/10,bold,opacity:O<1?O:undefined});
    }
    return {scanned,offenders};
   };
   const animationsDone=()=>p.evaluate(()=>Promise.race([Promise.all(document.getAnimations().filter(a=>a.effect&&a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))),new Promise(r=>setTimeout(r,3000))])).catch(()=>{});
   // runs in the page: font weights of every text, and Fredoka where it must not be (tab labels, answer buttons, chips, inputs)
   const scanFonts=()=>{
    const selector=el=>{ const parts=[]; for(let n=el,d=0;n&&n!==document.body&&d<4;n=n.parentElement,d++){ let s=n.tagName.toLowerCase(); if(n.id) s+="#"+n.id; else if(n.classList.length) s+="."+[...n.classList].slice(0,3).join("."); parts.unshift(s); if(n.id) break; } return parts.join(" > "); };
    const weights=[], fredoka=[]; let texts=0;
    for(const el of document.body.querySelectorAll("*")){
     if(el.closest("script,style,noscript,template,svg,[hidden]")) continue;
     const cs=getComputedStyle(el), r=el.getBoundingClientRect();
     if(cs.display==="none"||cs.visibility!=="visible"||r.width<=0||r.height<=0) continue;
     const own=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").replace(/\s+/g," ").trim();
     if(/[\p{L}\p{N}]/u.test(own)){ texts++; const w=parseInt(cs.fontWeight,10); if(![400,500,600].includes(w)) weights.push({sel:selector(el),text:own.slice(0,30),weight:cs.fontWeight}); }
     if(el.matches("#tabs button,#tabs button *,.answer,.answer *,.tag,.tag *,.chip,.chip *,.qchip,.qchip *,input,textarea,select")&&/fredoka/i.test(cs.fontFamily)) fredoka.push({sel:selector(el),family:cs.fontFamily});
    }
    return {texts,weights,fredoka};
   };
   const WEIGHT_BAD=new Map(), FREDOKA_BAD=new Map(); let fontTexts=0, stateNo=0;
   const TOTAL_STATES=13;
   const scanState=async(state,minElements=10)=>{
    step(`contrast state ${++stateNo} of ${TOTAL_STATES}: ${state}`);
    await animationsDone(); await p.waitForTimeout(250);
    const f=await p.evaluate(scanFonts); fontTexts+=f.texts;
    for(const o of f.weights){ const k=o.sel+"|"+o.weight; if(!WEIGHT_BAD.has(k)) WEIGHT_BAD.set(k,{...o,states:new Set()}); WEIGHT_BAD.get(k).states.add(state); }
    for(const o of f.fredoka){ const k=o.sel; if(!FREDOKA_BAD.has(k)) FREDOKA_BAD.set(k,{...o,states:new Set()}); FREDOKA_BAD.get(k).states.add(state); }
    const r=await p.evaluate(scan);
    const groups=new Map();
    for(const o of r.offenders){
     if(EXCEPTIONS.some(x=>x.state===state&&x.selector===o.sel)) continue;
     const key=[o.sel,o.fg,o.bg,o.why].join("|"), g=groups.get(key);
     if(g) g.n++; else groups.set(key,{...o,n:1});
    }
    const lines=[...groups.values()].map(o=>o.why?`${o.sel}  "${o.text}"  ${o.why}`:`${o.sel}  "${o.text}"  ratio ${o.ratio} (needs ${o.need})  text ${o.fg} on ${o.bg}  ${o.size}px${o.bold?" bold":""}${o.opacity?"  opacity "+o.opacity:""}${o.n>1?"  x"+o.n:""}`);
    console.log(`     (${state}: ${r.scanned} texts scanned)`);
    check(`contrast, ${state}: every visible text is readable (at least 4.5:1, or 3:1 for large text)`,lines.length===0&&r.scanned>=minElements,lines.length?lines.join("\n   "):`only ${r.scanned} texts were found to scan (expected at least ${minElements})`);
   };
   const tab=async name=>{ await p.click(`[data-tab=${name}]`); await p.waitForTimeout(300); };
   // answer the open quiz question right or wrong (starts new questions until it happened)
   const quizAnswer=async wantRight=>{
    for(let tries=0;tries<40;tries++){
     await p.waitForSelector("#qgame .answer:not([disabled])");
     const info=await p.evaluate(()=>{ const w=document.querySelector("#qgame .word")?.dataset.say; const x=(typeof allWords!=="undefined"?allWords:[]).find(x=>x.w===w); return {he:x?x.he:null,answers:[...document.querySelectorAll("#qgame .answer")].map(b=>b.textContent.trim())}; });
     let idx=info.he===null?0:(wantRight?info.answers.indexOf(info.he):info.answers.findIndex(a=>a!==info.he)); if(idx<0) idx=0;
     const btn=p.locator("#qgame .answer").nth(idx); await btn.click();
     const right=/\bcorrect\b/.test(await btn.getAttribute("class"));
     if(right===wantRight) return true;
     await p.click("#next");
    }
    return false;
   };

   await tab("crossword");  await scanState("the crossword tab");
   await tab("wordsearch"); await scanState("the word search tab");
   await tab("hangman");    await scanState("the hangman tab");
   await tab("quiz");       await scanState("the quiz tab, before an answer");
   const gotRight=await quizAnswer(true);
   check("the scan could answer a quiz question right",gotRight,"no right answer was possible");
   await scanState("the quiz after a right answer");
   await p.click("#next");
   const gotWrong=await quizAnswer(false);
   check("the scan could answer a quiz question wrong",gotWrong,"no wrong answer was possible");
   await scanState("the quiz after a wrong answer");
   await tab("cards");      await scanState("the cards tab");
   await tab("addwords");   await scanState("the words tab");

   // ---- more states of the same screens (extra, same rule) ----
   await tab("cards"); await p.click("#cdStart"); await p.click("#cdShow"); await p.waitForSelector("#cdOk:not([hidden])");
   await scanState("a flashcard with its answer shown (the three answer buttons)");
   await tab("hangman");
   const seen=await (async()=>{
    for(const ch of "ZEATQXJOINSR"){
     const k=p.locator(`#view .key[data-k=${ch}]`); if(!(await k.count())||await k.isDisabled()) continue;
     await k.click();
     const st=await p.evaluate(()=>({hit:!!document.querySelector("#view .key.hit"),miss:!!document.querySelector("#view .key.miss"),done:document.querySelector("#hmNext")&&!document.querySelector("#hmNext").disabled}));
     if((st.hit&&st.miss)||st.done) return st;
    }
    return {};
   })();
   check("the scan could play one hit and one miss in hangman (to see both key colors)",seen.hit===true&&seen.miss===true,JSON.stringify(seen));
   await scanState("hangman after one right and one wrong letter (hit and miss keys)");
   await tab("crossword");
   const forced=await p.evaluate(()=>{ // the five cell looks of the crossword, put on real cells (with a letter) just for this scan
    const cells=[...document.querySelectorAll("#view .cx[data-r]")].filter(c=>!c.classList.contains("off")), want=["in","act","ok","bad","hintd"];
    want.forEach((cl,i)=>{ const c=cells[i]; if(c){ c.classList.add(cl); if(!/[A-Za-z]/.test(c.textContent)) c.append("A"); } });
    return cells.length;
   });
   check("the crossword has enough cells for the scan to show its five cell looks",forced>=5,String(forced));
   await scanState("the crossword with its cell looks (word cell, active cell, right, wrong, hint)");
   await tab("wordsearch");
   await p.evaluate(()=>{ // a selected cell, a hinted cell, a miss, and the 7 found colors on 7 cells and on the chips, put on real cells just for this scan
    const cells=[...document.querySelectorAll("#view .ws")], cls=["sel","hinted","miss"];
    cls.forEach((cl,i)=>cells[i]&&cells[i].classList.add(cl));
    for(let n=0;n<7;n++) if(cells[3+n]) cells[3+n].classList.add("found","w"+n);
    [...document.querySelectorAll("#view .chip")].slice(0,7).forEach((chip,n)=>chip.classList.add("done","w"+n));
   });
   await scanState("the word search with its cell looks (selected, hinted, miss, found chip)");
   await tab("addwords"); await p.click("details.adder:not(.vbox) summary"); await p.click("#awRow");
   await p.fill("#awRows [data-f=en]","quiver"); await p.fill("#awRows [data-f=he]","לרעוד");
   await scanState("the words tab with the add form open and one row typed");
   const fmtFont=m=>[...m.values()].map(o=>`${o.sel}  ${o.text?'"'+o.text+'"  ':""}${o.weight?"font-weight "+o.weight:"font-family "+o.family}  (in: ${[...o.states].join("; ")})`);
   check(`every visible text in the ${TOTAL_STATES} scanned states uses the font weight 400, 500 or 600 (no 700 / bold)`,WEIGHT_BAD.size===0&&fontTexts>=100,WEIGHT_BAD.size?fmtFont(WEIGHT_BAD).join("\n   "):`only ${fontTexts} texts were found to scan (expected at least 100)`);
   check(`Fredoka is on no tab label, answer button, chip or input in the ${TOTAL_STATES} scanned states (Fredoka is only for the big English word, revealed hangman letters and big numbers)`,FREDOKA_BAD.size===0&&fontTexts>=100,FREDOKA_BAD.size?fmtFont(FREDOKA_BAD).join("\n   "):`only ${fontTexts} texts were found to scan (expected at least 100)`);
   check("no page errors in the browser parts",app.errors.length===0,app.errors.join("|"));
  });
 }catch(e){
  check("the browser parts (5 and 6) ran without crashing",false,String(e&&e.stack||e));
 }finally{
  if(app){ try{ await app.close(); }catch(e){} app=null; }
 }

 // =============================================================================================================
 // 7. The old palette is gone (a readable duplicate of section 3, one line per old color)
 // =============================================================================================================
 await section("7 old palette",async()=>{
  const OLD=[["#6c5ce7","the old main purple"],["#a29bfe","the old light purple"],["#5644c5","the old dark purple"],["#eeebff","the old pale purple surface"],["#f0eeff","the old pale purple (help button, sound button)"],["#b9b0ff","the old purple border"],
   ["#22223b","the old dark text"],["#f7f7fb","the old page background"],["#ececf3","the old gray buttons"],["#1f9d62","the old green"],["#d64c57","the old red"],["#e6a100","the old amber"]];
  const files=["style.css","index.html","manifest.json",...APP_JS];
  for(const [hexv,what] of OLD){
   const re=new RegExp(hexv+"(?![0-9a-f])"), hits=files.flatMap(f=>hitsFile(f,re));
   check(`${hexv} (${what}) appears nowhere in style.css, index.html, manifest.json or the app's .js files`,hits.length===0,fmtHits(hits));
  }
  const vars=["--purple","--dark","--muted","--bg","--card","--green","--red"], vhits=vars.flatMap(v=>hitsFile("style.css",new RegExp("var\\(\\s*"+v+"\\b|"+v+"\\s*:")));
  check("the old color variables (--purple --dark --muted --bg --card --green --red) are replaced everywhere in style.css",vhits.length===0,fmtHits(vhits));
  // the first-round (v1) palette: derived tints and the seven word-search tints. The kit v2 replaced it completely.
  const V1=[["#E8DDD6","the first-round border color (the kit line color is #EDE3DC)"],["#E9F0E6","the first-round sage-soft"],["#EBC9C4","the first-round blush-press"],["#F4EBE4","the first-round cream-soft"],["#4A6644","the first-round sage-ink"],
   ["#CFE0CA","the word-search found-word tint f0"],["#F1E3C8","the word-search tint f2"],["#D6E3EA","the word-search tint f3"],["#E4DCEB","the word-search tint f4"],["#F9DCC4","the word-search tint f5"],["#D3E6E0","the word-search tint f6"]];
  for(const [hexv,what] of V1){
   const re=new RegExp(hexv+"(?![0-9a-f])","i"), hits=files.flatMap(f=>hitsFile(f,re));
   check(`${hexv} (${what}) appears nowhere in style.css, index.html, manifest.json or the app's .js files`,hits.length===0,fmtHits(hits));
  }
  const v1names=["cream","blush","blush-press","rose","rose-deep","sage","sage-soft","sage-ink","ink","ink-muted","border","surface","cream-soft","f0","f1","f2","f3","f4","f5","f6","r-sm","r-md","r-lg"];
  const v1hits=v1names.flatMap(v=>["style.css","index.html",...APP_JS].flatMap(f=>hitsFile(f,new RegExp("(?<![\\w-])--"+v+"(?![\\w-])"))));
  check("the first-round variable names (--cream --blush --blush-press --rose --sage --ink --border --surface --f0..--f6 --r-sm --r-md --r-lg ...) are used or declared nowhere (the kit tokens are all --stw-*)",v1hits.length===0,fmtHits(v1hits));
 });

 done();
})().catch(e=>{ check("the brand test itself crashed",false,String(e&&e.stack||e)); done(); });
