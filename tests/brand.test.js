"use strict";
// The "Slay the Word" brand guard: head and manifest, untouched kit files, approved colors only, local fonts,
// the logo and fonts in a real browser, readable contrast, and the old purple palette gone.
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
// The approved color list (plan: "The approved color list"). Six hex digits, upper case. Change a color of the look
// = change it here AND in the :root block of style.css.
const APPROVED=new Set([
 "FBF6F0","F4D9D5","D9837E","A4524D","A9C2A3","3A3548","5E5870","E8DDD6","FFFFFF",   // brand: cream, blush, rose, rose deep, sage, ink, ink muted, border, white surface
 "E9F0E6","EBC9C4","F4EBE4","4A6644",                                                 // derived: sage-soft, blush-press, cream-soft, sage-ink
 "CFE0CA","F4D9D5","F1E3C8","D6E3EA","E4DCEB","F9DCC4","D3E6E0"                       // the seven word-search found-word tints
]);
// A translucent color (alpha below 1) may only be ink or white: rgba(58,53,72,a) or rgba(255,255,255,a).
const TRANSLUCENT_BASES=new Set(["3A3548","FFFFFF"]);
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
// -> {colors:[{index,line,raw,why,inRoot}], named:[{line,raw}]}
function scanCss(css){
 const masked=maskCss(css), colors=[], named=[];
 for(const b of declBlocks(masked)){
  const body=masked.slice(b.start,b.end), root=b.prelude===":root";
  for(const t of colorTokens(body,"css")) colors.push({index:b.start+t.index,line:lineAt(css,b.start+t.index),raw:t.raw,why:judgeColor(t.raw),inRoot:root});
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

let app=null;
setTimeout(async()=>{ check("the whole brand test finishes within 4 minutes (no hang)",false,"timed out"); try{ if(app) await app.close(); }catch(e){} done(); },240000).unref();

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
   "brand/favicon/favicon.svg":"53ee3506edef","brand/favicon/favicon.ico":"6a16cf80c267"};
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
  let j=scanJs('const col=t.pct>=80?"#1f9d62":"#E9F0E6";const u="http://x.y/#abc",c="#654321";',sampleIds);
  check('scanner self-check (JS): a color in a string ("#1f9d62", "#654321") is found, an approved one is fine, "//" inside a string is not a comment, "/#abc" in a web address is not a color',JSON.stringify(j.filter(x=>x.why).map(x=>x.raw))==='["#1f9d62","#654321"]',JSON.stringify(j));
  j=scanJs('// color #123456\nconst a=1; /* "#abcdef" */ const re=/["\']#bad["\']/g; $("#add").x=1; document.querySelector("#bad .y"); const b=`<a href="#bad" id="acct">x</a><i style="color:#FFFFFF">y</i>`;',sampleIds);
  check("scanner self-check (JS): comments, regex literals, $(\"#add\"), querySelector(\"#bad ...\"), href=\"#bad\" and an approved color inside a template are not offenders",j.filter(x=>x.why).length===0,JSON.stringify(j));
  j=scanJs('const a=`<b style="color:${x}">#abc</b><i style="background:#123456;">`; const q=el("#bad"); setC("#abc");',new Set());
  check("scanner self-check (JS): inside a template with ${...} the style color #123456 is found; text like >#abc< is not; a hex passed to a function that is not a selector call (setC(\"#abc\")) is found, and so is el(\"#bad\") when no element has that id",JSON.stringify(j.filter(x=>x.why).map(x=>x.raw))==='["#123456","#bad","#abc"]',JSON.stringify(j));
  const h=scanHtml('<!-- #123456 --><meta name="theme-color" content="#6c5ce7"><a href="#bad">x</a><div id="add"></div><a href="#add">y</a><i style="color:#FBF6F0">z</i>',sampleIds);
  check("scanner self-check (HTML): a wrong theme-color is found; comments, href=\"#bad\", href=\"#add\" and an approved color are not offenders",JSON.stringify(h.filter(x=>x.why).map(x=>x.raw))==='["#6c5ce7"]',JSON.stringify(h));

  // ---- the real files ----
  const css=scanCss(CSS);
  const bad=css.colors.filter(c=>c.why);
  console.log(`     (style.css: ${css.colors.length} colors read)`);
  check("style.css uses only approved colors (every # color, rgb(), rgba() and hsl() in a rule is on the list; offenders are listed with their line)",bad.length===0&&css.colors.length>0,bad.length?groupFmt("style.css",bad).join("\n   "):"no colors found at all");
  check("style.css uses no CSS color names (red, black, gray ...) in color properties; white, transparent and currentColor are allowed",css.named.length===0,groupFmt("style.css",css.named.map(n=>({line:n.line,raw:n.raw,why:"is a CSS color name"}))).join("\n   "));
  const outRoot=css.colors.filter(c=>c.raw[0]==="#"&&!c.inRoot);
  check("style.css writes hex colors only inside the :root block; every other rule uses var(--name), so one edit in :root can change the whole look",outRoot.length===0&&css.colors.some(c=>c.inRoot),outRoot.length?groupFmt("style.css",outRoot.map(o=>({line:o.line,raw:o.raw,why:"is a hex color written outside :root"}))).join("\n   "):"there is no :root block with colors");
  const grad=hitsIn("style.css",maskComments(CSS),/[\w-]*gradient\([^)]*\)?/);
  check("style.css has no gradient",grad.length===0,fmtHits(grad));
  // box-shadow: only "none" or a focus ring "0 0 0 Npx <approved color>" (a color is a hex / rgba, or var(--x) of a :root color that is approved)
  const maskedCss=maskCss(CSS), cleanCss=maskComments(CSS), rootVars={};
  for(const b of declBlocks(maskedCss)) if(b.prelude===":root") for(const d of cleanCss.slice(b.start,b.end).split(";")){ const m=d.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]*?)\s*$/); if(m) rootVars[m[1]]=m[2]; }
  const colorOk=v=>{ v=v.trim(); const m=v.match(/^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/); if(m) return rootVars[m[1]]!==undefined&&colorOk(rootVars[m[1]]); return /^(#|rgba?\(|hsla?\()/i.test(v)&&!judgeColor(v); };
  const shadows=[];
  for(const b of declBlocks(maskedCss)){
   const body=cleanCss.slice(b.start,b.end), mbody=maskedCss.slice(b.start,b.end); let pos=0;
   for(const d of mbody.split(";")){
    const m=d.match(/^(\s*(?:-webkit-)?box-shadow\s*:)([\s\S]*)$/i);
    if(m){
     const value=body.slice(pos+m[1].length,pos+d.length).replace(/!important/i,"").trim();
     const layers=[]; let depth=0, cur="";
     for(const ch of value){ if(ch==="(") depth++; if(ch===")") depth--; if(ch===","&&depth===0){ layers.push(cur); cur=""; } else cur+=ch; }
     layers.push(cur);
     for(const layer of layers){
      const L=layer.trim(), ring=L.match(/^0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+(\d+(?:\.\d+)?)px\s+([\s\S]+)$/);
      if(!(L==="none"||(ring&&colorOk(ring[2])))) shadows.push(`style.css:${lineAt(CSS,b.start+pos)}  box-shadow: ${L}`);
     }
    }
    pos+=d.length+1;
   }
  }
  check("every box-shadow in style.css is 'none' or a focus ring of the form: 0 0 0 Npx <approved color>",shadows.length===0,shadows.join("\n   "));
  const vars=["cream","blush","blush-press","rose","rose-deep","sage","sage-soft","sage-ink","ink","ink-muted","border","surface","cream-soft","f0","f1","f2","f3","f4","f5","f6","r-sm","r-md","r-lg"];
  const missing=vars.filter(v=>rootVars["--"+v]===undefined);
  check("style.css :root defines every brand variable (--cream --blush --blush-press --rose --rose-deep --sage --sage-soft --sage-ink --ink --ink-muted --border --surface --cream-soft --f0..--f6 --r-sm --r-md --r-lg)",missing.length===0,"missing: "+missing.join(", "));
  check("style.css :root radii are --r-sm:10px, --r-md:16px, --r-lg:24px",rootVars["--r-sm"]==="10px"&&rootVars["--r-md"]==="16px"&&rootVars["--r-lg"]==="24px",`--r-sm=${rootVars["--r-sm"]} --r-md=${rootVars["--r-md"]} --r-lg=${rootVars["--r-lg"]}`);

  const html=scanHtml(HTML,IDS), htmlBad=html.filter(x=>x.why);
  console.log(`     (index.html: ${html.length} colors read)`);
  check("index.html uses only approved colors (the theme-color tag and any style attribute)",htmlBad.length===0&&html.length>0,htmlBad.length?groupFmt("index.html",htmlBad).join("\n   "):"no colors found at all (the theme-color tag is missing?)");
  const jsBad=[]; let jsFound=0;
  for(const f of APP_JS){ const found=scanJs(read(f),IDS); jsFound+=found.length; jsBad.push(...groupFmt(f,found.filter(o=>o.why))); }
  console.log(`     (${APP_JS.length} app .js files scanned: ${APP_JS.join(" ")}; ${jsFound} colors read)`);
  check("the app's .js files use only approved colors (colors inside strings and templates, such as the meter colors in addwords.js)",jsBad.length===0&&APP_JS.length>=10,jsBad.join("\n   "));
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
 });

 // =============================================================================================================
 // 5. In the browser: logo, header, fonts, no outside requests
 // 6. Contrast scan
 // =============================================================================================================
 try{
  const requests=[];
  app=await openApp({before:async page=>{ page.on("request",r=>requests.push(r.url())); }});
  const p=app.page; p.setDefaultTimeout(10000);
  const local=new URL(p.url()).host;
  await section("5 browser",async()=>{
   await p.waitForFunction(()=>{ const i=document.querySelector("img.wordmark"); return !i||i.complete; },null,{timeout:5000}).catch(()=>{});
   const head=await p.evaluate(()=>{
    const own=e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join("").trim();
    const img=document.querySelector("header img.wordmark"), r=img?img.getBoundingClientRect():null;
    const h1=document.querySelector("h1.sr-only"), h=h1?h1.getBoundingClientRect():null;
    // #acct is hidden unless someone is on a Firebase address: show it for a moment to measure it
    const size=id=>{ const b=document.getElementById(id); if(!b) return null; const was=b.hidden; b.hidden=false; const q=b.getBoundingClientRect(); b.hidden=was; return {w:Math.round(q.width*10)/10,h:Math.round(q.height*10)/10}; };
    return {
     img:img?{loaded:img.complete&&img.naturalWidth>0,natural:img.naturalWidth,width:r.width,alt:img.getAttribute("alt"),src:img.getAttribute("src")}:null,
     wq:[...document.body.querySelectorAll("*")].filter(e=>own(e)==="WQ").length, logo:!!document.querySelector(".logo"),
     h1:h1?{text:h1.textContent.trim(),w:h.width,h:h.height,pos:getComputedStyle(h1).position}:null,
     title:document.title, mute:size("mute"), acct:size("acct"), bodyFont:getComputedStyle(document.body).fontFamily };
   });
   check("the header has an img.wordmark that loaded (naturalWidth > 0)",!!head.img&&head.img.loaded,J(head.img));
   check("the wordmark is shown at least 120 px wide (the minimum width of the logo)",!!head.img&&head.img.width>=120,J(head.img));
   check('the wordmark has alt="Slay the Word"',!!head.img&&head.img.alt==="Slay the Word",J(head.img));
   check("the wordmark is the kit file brand/logo/wordmark.svg",!!head.img&&head.img.src==="brand/logo/wordmark.svg",J(head.img));
   check("the old WQ box is gone: no .logo element and no element whose text is WQ",!head.logo&&head.wq===0,`.logo present: ${head.logo}; elements with the text WQ: ${head.wq}`);
   check('there is a visually hidden h1.sr-only with the text "Slay the Word" (screen readers still get a page title)',!!head.h1&&head.h1.text==="Slay the Word"&&head.h1.w<=1&&head.h1.h<=1&&head.h1.pos==="absolute",J(head.h1));
   check("document.title is Slay the Word",head.title==="Slay the Word",JSON.stringify(head.title));
   check("the mute button (#mute) is at least 44 x 44 px",!!head.mute&&head.mute.w>=44&&head.mute.h>=44,J(head.mute));
   check("the account button (#acct) is at least 44 x 44 px",!!head.acct&&head.acct.w>=44&&head.acct.h>=44,J(head.acct));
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
   const scanState=async(state,minElements=10)=>{
    await animationsDone(); await p.waitForTimeout(250);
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
   await p.evaluate(()=>{ // the seven found-word tints, a selected cell, a hinted cell, a miss, and a done chip, put on real cells just for this scan
    const cells=[...document.querySelectorAll("#view .ws")], cls=["f0","f1","f2","f3","f4","f5","f6","sel","hinted","miss"];
    cls.forEach((cl,i)=>cells[i]&&cells[i].classList.add(cl));
    const chip=document.querySelector("#view .chip"); if(chip) chip.classList.add("done");
   });
   await scanState("the word search with its cell looks (seven found-word tints, selected, hinted, miss, found chip)");
   await tab("addwords"); await p.click("details.adder:not(.vbox) summary"); await p.click("#awRow");
   await p.fill("#awRows [data-f=en]","quiver"); await p.fill("#awRows [data-f=he]","לרעוד");
   await scanState("the words tab with the add form open and one row typed");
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
 });

 done();
})().catch(e=>{ check("the brand test itself crashed",false,String(e&&e.stack||e)); done(); });
