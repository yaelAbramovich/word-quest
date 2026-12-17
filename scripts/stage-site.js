// Copies ONLY the files the game page really loads into dist/, so nothing else can ever be published.
// What counts as "loaded": every local src/href in index.html, plus the icons listed in manifest.json,
// plus every file a loaded stylesheet names with url(...) (fonts, images), found relative to that stylesheet.
// Usage: node scripts/stage-site.js   (works from any folder; stages the repo into <repo>/dist)
const fs=require("fs"), path=require("path");

const OUTSIDE=/^([a-z][a-z0-9+.-]*:|\/\/|#)/i; // web addresses, data: images, protocol-relative links, #anchors

// Every local file that the text of a stylesheet names with url(...), as a path from the site root.
// cssFile is the stylesheet's own path from the site root, written with "/".
function cssReferences(cssText,cssFile){
 const dir=path.posix.dirname(cssFile), out=[];
 const text=cssText.replace(/\/\*[\s\S]*?\*\//g,""); // a url(...) inside a comment loads nothing
 for(const m of text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']*))\s*\)/gi)){
  const ref=(m[1]??m[2]??m[3]??"").trim();
  if(!ref||OUTSIDE.test(ref)) continue;
  const clean=ref.split("#")[0].split("?")[0];
  if(!clean) continue;
  out.push(clean.startsWith("/")?clean:path.posix.join(dir,clean)); // a root-absolute one stays as it is: stage() refuses it
 }
 return out;
}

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
 // follow url(...) in every stylesheet found so far (also in a stylesheet that a stylesheet loads)
 const base=path.resolve(root), queue=[...found].filter(f=>/\.css$/i.test(f));
 while(queue.length){
  const css=queue.shift(), p=path.resolve(base,css);
  // a missing, unsafe or outside file is not read here: stage() stops and names it
  if(css.startsWith("/")||!p.startsWith(base+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()) continue;
  for(const ref of cssReferences(fs.readFileSync(p,"utf8"),css)){
   if(found.has(ref)) continue;
   found.add(ref);
   if(/\.css$/i.test(ref)) queue.push(ref);
  }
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
  if(!fs.existsSync(from)||!fs.statSync(from).isFile()) throw new Error("index.html, manifest.json or a stylesheet refers to a missing file: "+f);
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
