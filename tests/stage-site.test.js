const {check,done}=require("./helpers");
const fs=require("fs"), os=require("os"), path=require("path");
const {stage}=require("../scripts/stage-site");
const root=path.resolve(__dirname,"..");
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),"wq-stage-"));
const walk=(d,base=d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name),base):[path.relative(base,path.join(d,e.name))]).sort();
const put=(d,f,txt)=>{ const p=path.join(d,f); fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,txt); };
const msg=fn=>{ try{ fn(); return ""; }catch(e){ return e.message; } };

(async()=>{
 // ---- the real site ----
 const out=tmp(); const files=stage(root,out);
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const scripts=[...html.matchAll(/<script src="([^"?]+)/g)].map(m=>m[1]);
 check("the real site: all scripts of index.html are staged",scripts.length>=10&&scripts.every(s=>files.includes(s)),scripts.join());
 const need=["style.css","manifest.json","brand/icon/icon-192.png","brand/icon/icon-512.png","brand/icon/icon.svg","brand/icon/apple-touch-icon.png","brand/favicon/favicon.svg","brand/favicon/favicon.ico","brand/logo/wordmark-header.svg","brand/logo/wordmark-tagline.svg","brand/fonts/rubik-latin.woff2","brand/fonts/rubik-hebrew.woff2","brand/fonts/fredoka-latin.woff2"];
 check("the real site: stylesheet, manifest, every icon, the favicons, the logo and the three font files are staged",need.every(f=>files.includes(f)),"missing: "+need.filter(f=>!files.includes(f)).join(", ")+"  | staged: "+files.join());
 const oldIcons=["icon.svg","icon-192.png","icon-512.png","apple-touch-icon.png"];
 check("the real site: the old icon files in the site root (replaced by brand/icon/*) are NOT staged",oldIcons.every(f=>!files.includes(f)),"still staged: "+oldIcons.filter(f=>files.includes(f)).join(", "));
 check("the real site: the staged folder holds exactly the staged files",JSON.stringify(walk(out))===JSON.stringify(files.slice().sort()),walk(out).join());
 check("the real site: the staged copies are identical to the originals",files.every(f=>fs.readFileSync(path.join(out,f)).equals(fs.readFileSync(path.join(root,f)))));
 const bad=files.filter(f=>/^(ai-test|tests|docs|scripts|node_modules|\.git)(\/|$)|(^|\/)\./.test(f)||/README|(^|\/)ordsearch\.js$|firebase|\.gitignore/.test(f));
 check("the real site: no private or development file is staged",bad.length===0,bad.join());

 // ---- a made-up site with private files around it ----
 const src=tmp();
 put(src,"index.html",'<link rel="manifest" href="manifest.json"><link href="style.css?v=3" rel="stylesheet"><a href="https://example.com/x.js">x</a><a href="#top">t</a><script src="app.js?v=3"></script><img src="data:image/png;base64,AAAA"><script src="//cdn.example.com/a.js"></script>');
 put(src,"manifest.json",JSON.stringify({icons:[{src:"icon.png"},{src:"app.js"}]}));
 ["style.css","app.js","icon.png"].forEach(f=>put(src,f,f));
 ["secret.txt","notes.md",".DS_Store","ai-test/results.json","tests/run.js","docs/plan.md"].forEach(f=>put(src,f,"private"));
 const dest=tmp(); put(dest,"old-leftover.txt","old");
 const list=stage(src,dest);
 check("a made-up site: only the files the page and manifest load are staged",JSON.stringify(list)===JSON.stringify(["app.js","icon.png","index.html","manifest.json","style.css"]),list.join());
 check("a made-up site: web addresses, #links and data: images are ignored",!list.some(f=>/example|top|data/.test(f)),list.join());
 check("a made-up site: private files are not copied and an old leftover in dist is removed",JSON.stringify(walk(dest))===JSON.stringify(list.slice().sort()),walk(dest).join());

 // ---- a stylesheet that loads files with url(...) (fonts, images): those files are staged too ----
 const css=tmp();
 put(css,"index.html",'<link href="style.css?v=1" rel="stylesheet"><link href="css/site.css" rel="stylesheet">');
 put(css,"style.css",[
  '@font-face{font-family:A;src:url("fonts/a.woff2") format("woff2")}',
  "@font-face{font-family:B;src:url('fonts/b.woff2?x=1#y') format('woff2')}",
  '@font-face{font-family:C;src:url(fonts/c.woff2)}',
  '.d{background:url(data:image/png;base64,AAAA)}',
  '.e{background:url(https://example.com/i.png)}',
  '.f{fill:url(#frag)}',
  '.g{background:url( "fonts/g.woff2" )}'].join("\n"));
 put(css,"css/site.css",'.h{background:url(../img/h.png)}.i{background:url(i.png)}');
 ["fonts/a.woff2","fonts/b.woff2","fonts/c.woff2","fonts/g.woff2","fonts/unused.woff2","img/h.png","css/i.png"].forEach(f=>put(css,f,f));
 const cssList=stage(css,tmp());
 const wantCss=["css/i.png","css/site.css","fonts/a.woff2","fonts/b.woff2","fonts/c.woff2","fonts/g.woff2","img/h.png","index.html","style.css"];
 check("a stylesheet with url(\"x\"), url('x?query#hash') and url(x) (double, single and no quotes, with spaces): each of those files is staged",["fonts/a.woff2","fonts/b.woff2","fonts/c.woff2","fonts/g.woff2"].every(f=>cssList.includes(f)),cssList.join());
 check("a url(...) in a stylesheet inside a folder is read from that stylesheet's own folder (css/site.css: ../img/h.png and i.png)",cssList.includes("img/h.png")&&cssList.includes("css/i.png"),cssList.join());
 check("url(data:...), url(https://...) and url(#frag) in a stylesheet are ignored (while the real font files next to them are staged)",cssList.includes("fonts/a.woff2")&&!cssList.some(f=>/data|example|frag|AAAA/.test(f)),cssList.join());
 check("a font that no stylesheet or page loads (fonts/unused.woff2) is not staged, and the whole list is exactly right",!cssList.includes("fonts/unused.woff2")&&JSON.stringify(cssList)===JSON.stringify(wantCss),cssList.join());
 put(css,"style.css",'.x{src:url(missing.woff2)}');
 const keepCss=tmp(); put(keepCss,"keep.txt","k");
 const m2=msg(()=>stage(css,keepCss));
 check("a url(missing.woff2) in a stylesheet stops staging, names the file, and deletes nothing",m2.includes("missing.woff2")&&fs.existsSync(path.join(keepCss,"keep.txt")),m2);
 put(css,"style.css",'.x{src:url(../outside.woff2)}');
 check("a url(...) in a stylesheet that leaves the site folder is refused",msg(()=>stage(css,tmp())).includes("outside.woff2"));
 put(css,"style.css",'.x{src:url(/abs.woff2)}');
 check("a root-absolute url(/...) in a stylesheet is refused (it would break on a different address)",msg(()=>stage(css,tmp())).includes("abs.woff2"));

 // ---- things that must stop the staging ----
 put(src,"index.html",'<script src="gone.js"></script>');
 const keep=tmp(); put(keep,"keep.txt","k");
 const m1=msg(()=>stage(src,keep));
 check("a missing file stops staging, names the file, and deletes nothing",m1.includes("gone.js")&&fs.existsSync(path.join(keep,"keep.txt")),m1);
 put(src,"index.html",'<script src="../outside.js"></script>');
 check("a reference that leaves the site folder is refused",msg(()=>stage(src,tmp())).includes("outside.js"));
 put(src,"index.html",'<script src="/abs.js"></script>');
 check("a root-absolute reference is refused (it would break on a different address)",msg(()=>stage(src,tmp())).includes("abs.js"));
 put(src,"index.html",'<script src="app.js"></script>');
 check("staging into the site folder itself is refused",msg(()=>stage(src,src))!==""&&fs.existsSync(path.join(src,"app.js")));
 check("staging into a parent of the site folder is refused",msg(()=>stage(src,path.dirname(src)))!=="");
 done();
})();
