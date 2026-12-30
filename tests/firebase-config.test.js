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
 check("only hosting, functions and firestore are configured (no storage, realtime database or emulators)",!!cfg&&Object.keys(cfg).sort().join()==="firestore,functions,hosting",Object.keys(cfg||{}).join());
 const fn=cfg&&Array.isArray(cfg.functions)&&cfg.functions[0];
 check("the AI server lives in the folder functions/ (one codebase) and its packages are never uploaded from this computer",!!fn&&cfg.functions.length===1&&fn.source==="functions"&&fn.codebase==="default"&&(fn.ignore||[]).includes("node_modules"),JSON.stringify(cfg&&cfg.functions));
 const rules=read("firestore.rules");
 check("the database rules say no to everybody: exactly one rule, and it is \"allow read, write: if false\"",(rules.match(/allow /g)||[]).length===1&&/allow read, write: if false;/.test(rules)&&!!cfg&&cfg.firestore&&cfg.firestore.rules==="firestore.rules",rules.replace(/\s+/g," ").slice(0,200));
 let pkg=null; try{ pkg=JSON.parse(read("functions/package.json")); }catch(e){}
 const deps=pkg&&pkg.dependencies||{};
 check("the server runs on Node 24 and has exactly the five packages it needs (the fifth, nodemailer, sends the daily report email)",!!pkg&&pkg.engines&&pkg.engines.node==="24"&&Object.keys(deps).sort().join()==="@anthropic-ai/sdk,firebase-admin,firebase-functions,nodemailer,zod"&&pkg.main==="index.js",JSON.stringify(pkg&&[pkg.engines,Object.keys(deps)]));
 check("every package version is exact (no ^, ~, * or latest), so a deploy can never pick up a surprise update",!!pkg&&Object.values(deps).every((v)=>/^\d+\.\d+\.\d+$/.test(v)),JSON.stringify(deps));
 check("the packages are locked (functions/package-lock.json is committed)",fs.existsSync(path.join(root,"functions","package-lock.json")));
 check("the default project is slay-the-word",!!rc&&rc.projects&&rc.projects.default==="slay-the-word");
 check("no key or token in the config files",!/AIza|sk-ant|-----BEGIN|ya29\./.test(read("firebase.json")+read(".firebaserc")));
 const gi=fs.existsSync(path.join(root,".gitignore"))?read(".gitignore").split(/\r?\n/):[];
 check(".gitignore keeps dist/, .firebase/, node_modules/ and .DS_Store out of git",["dist/",".firebase/","node_modules/",".DS_Store"].every(x=>gi.includes(x)),gi.join("|"));
 done();
})();
