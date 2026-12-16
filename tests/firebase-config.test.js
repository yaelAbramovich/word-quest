const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
const root=path.resolve(__dirname,"..");
const read=f=>{ try{ return fs.readFileSync(path.join(root,f),"utf8"); }catch(e){ return ""; } };
(async()=>{
 let cfg=null, rc=null;
 try{ cfg=JSON.parse(read("firebase.json")); rc=JSON.parse(read(".firebaserc")); }catch(e){}
 check("firebase.json and .firebaserc are valid JSON",!!cfg&&!!rc);
 const h=cfg&&cfg.hosting;
 check("hosting publishes the staged folder 'dist', never the repo root",!!h&&h.public==="dist",JSON.stringify(h&&h.public));
 const all=h&&(h.headers||[]).find(x=>x.source==="**");
 check("every file is revalidated (Cache-Control: no-cache), so a new version shows up at once",!!all&&all.headers.some(k=>k.key==="Cache-Control"&&k.value==="no-cache"));
 check("no rewrites or redirects (a missing file must stay a 404, not turn into the home page)",!!h&&!h.rewrites&&!h.redirects);
 check("the default ignore list is kept",!!h&&["firebase.json","**/.*","**/node_modules/**"].every(x=>(h.ignore||[]).includes(x)));
 check("only hosting is configured in Step 1 (no functions, firestore or storage yet)",!!cfg&&Object.keys(cfg).join()==="hosting",Object.keys(cfg||{}).join());
 check("the default project is slay-the-word",!!rc&&rc.projects&&rc.projects.default==="slay-the-word");
 check("no key or token in the config files",!/AIza|sk-ant|-----BEGIN|ya29\./.test(read("firebase.json")+read(".firebaserc")));
 const gi=fs.existsSync(path.join(root,".gitignore"))?read(".gitignore").split(/\r?\n/):[];
 check(".gitignore keeps dist/, .firebase/, node_modules/ and .DS_Store out of git",["dist/",".firebase/","node_modules/",".DS_Store"].every(x=>gi.includes(x)),gi.join("|"));
 done();
})();
