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
 check("the real site: stylesheet, manifest and every icon are staged",["style.css","manifest.json","icon-192.png","icon-512.png","icon.svg","apple-touch-icon.png"].every(f=>files.includes(f)),files.join());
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
