// Copies ONLY the files the game page really loads into dist/, so nothing else can ever be published.
// What counts as "loaded": every local src/href in index.html, plus the icons listed in manifest.json.
// Usage: node scripts/stage-site.js   (works from any folder; stages the repo into <repo>/dist)
const fs=require("fs"), path=require("path");

const OUTSIDE=/^([a-z][a-z0-9+.-]*:|\/\/|#)/i; // web addresses, data: images, protocol-relative links, #anchors

function referencedFiles(root){
 const found=new Set(["index.html"]);
 const add=ref=>{
  if(!ref||OUTSIDE.test(ref)) return;
  const clean=ref.split("#")[0].split("?")[0];
  if(clean) found.add(clean);
 };
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 for(const m of html.matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/gi)) add(m[1]);
 const mp=path.join(root,"manifest.json");
 if(found.has("manifest.json")&&fs.existsSync(mp)){
  for(const i of JSON.parse(fs.readFileSync(mp,"utf8")).icons||[]) add(i.src);
 }
 return [...found].sort();
}

function stage(root,dest){
 const r=path.resolve(root), d=path.resolve(dest);
 if(d===r||r.startsWith(d+path.sep)) throw new Error("refusing to stage into the site folder or one of its parents: "+d);
 const files=referencedFiles(r);
 for(const f of files){ // check everything first, so a mistake never leaves a half-empty dist
  const from=path.resolve(r,f);
  if(f.startsWith("/")||!from.startsWith(r+path.sep)) throw new Error("unsafe file reference: "+f);
  if(!fs.existsSync(from)||!fs.statSync(from).isFile()) throw new Error("index.html or manifest.json refers to a missing file: "+f);
 }
 fs.rmSync(d,{recursive:true,force:true});
 for(const f of files){
  const to=path.join(d,f);
  fs.mkdirSync(path.dirname(to),{recursive:true});
  fs.copyFileSync(path.join(r,f),to);
 }
 return files;
}

module.exports={referencedFiles,stage};

if(require.main===module){
 const root=path.resolve(__dirname,".."), dest=path.join(root,"dist");
 const files=stage(root,dest);
 console.log(files.length+" files staged in dist/:\n"+files.map(f=>" "+f).join("\n"));
}
