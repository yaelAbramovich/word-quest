# Firebase Step 1: The Game on Firebase Hosting — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Tasks 1–2 are code and can go to a fresh agent each. Tasks 3–7 involve the user's Google login, a public deploy and the user's iPhone, so the main session runs them together with the user.**

**Goal:** The same game, unchanged, runs at its own Firebase address (`https://slay-the-word.web.app`, to be confirmed in Task 3) and works as a Home-Screen app on the user's iPhone, with their words restored from the backup. The old GitHub Pages address stays online and untouched.

**Architecture:** No game code changes. A small Node script (`scripts/stage-site.js`) copies **only the files that `index.html` and `manifest.json` actually load** into a git-ignored `dist/` folder. `firebase.json` publishes `dist/` only, with `Cache-Control: no-cache` so a new version shows up at once. Deploy is one command, run only when the user says so.

**Tech Stack:** Firebase Hosting (free Spark plan, no card), `firebase-tools@15.36.0` run through `npx` (pinned, released 2026-11-11, never installed globally), Node 26 (already installed), the existing Node + Playwright test harness.

**Spec:** `docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md` (Step 1 of Phase 1). Decisions there: Google Firebase, no login to play, iPhone is a red light (stop if the game does not work as a Home-Screen app), old address stays until everyone has moved.

## Global Constraints

- Firebase project: ID `slay-the-word`, display name "Slay the Word", project number `217573383868`, plan **Spark** (no card, no billing).
- The Firebase tool is always run as `npx --yes firebase-tools@15.36.0 …`. Never `npm install -g`, never add a `package.json` to the site folder.
- The user logs in themselves in their own Terminal. No key, token or password is ever written to a file, to the chat or to a commit.
- **Deploying publishes the game to the public internet. Deploy only after the user explicitly says so**, and only after showing them the list of files that will go up.
- Only files the page really loads are published. `ai-test/`, `tests/`, `docs/`, `scripts/`, `README.md`, `ordsearch.js` (stray typo duplicate), `.DS_Store`, `firebase.json` and `.firebaserc` must never be in `dist/`.
- No change to any game file. No `?v=` bump (the version stays 57).
- The old GitHub Pages site is not touched. Never merge or push `main` unless the user explicitly says so. Branch: `firebase-hosting`.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- User files (backup files) are read only on this computer, never committed, never sent to an outside service.
- Tests: `node tests/run.js` (all `*.test.js`; takes more than 2 minutes, run it with a long timeout or in the background).
- Explanations to the user: simple English.

## What is NOT in Step 1

Sign-in, AI, Firestore, a new Firebase "web app" registration, renaming the game to "Slay the Word" (an optional separate change if the user asks), deleting the stray `ordsearch.js`, making the repo private.

## File Structure

| File | What it is |
|---|---|
| `scripts/stage-site.js` (new) | Builds `dist/` from the files `index.html` + `manifest.json` load. Exports `referencedFiles(root)` and `stage(root, dest)`. |
| `tests/stage-site.test.js` (new) | Tests the script on the real site and on a made-up folder with private files. |
| `firebase.json` (new) | Hosting config: publish `dist`, `no-cache`, no rewrites. |
| `.firebaserc` (new) | Default project `slay-the-word`. |
| `.gitignore` (new) | `dist/`, `.firebase/`, `node_modules/`, `.DS_Store`. |
| `tests/firebase-config.test.js` (new) | Checks the config files cannot drift into something unsafe. |
| `README.md` (modify, Task 5) | A short Hebrew section about the Firebase address and the deploy command. |

---

### Task 1: The staging script (only the files the page loads)

**Files:**
- Create: `scripts/stage-site.js`
- Create: `tests/stage-site.test.js`

**Interfaces:**
- Produces: `referencedFiles(root: string): string[]` (sorted, relative paths, no query strings), `stage(root: string, dest: string): string[]` (returns the staged file list, sorted). Throws `Error` whose message contains the offending file name on a missing, unsafe or root-absolute reference, and on a `dest` that is the site folder itself or one of its parents. Validates everything **before** it deletes or writes anything. CLI: `node scripts/stage-site.js` stages the repo into `dist/` and prints the list.

- [ ] **Step 1: Write the failing test** — create `tests/stage-site.test.js`:

```js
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
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd /Users/yael_a/codeProjects/word-quest && node tests/stage-site.test.js`
Expected: crashes with `Cannot find module '../scripts/stage-site'`.

- [ ] **Step 3: Write the script** — create `scripts/stage-site.js`:

```js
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
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `cd /Users/yael_a/codeProjects/word-quest && node tests/stage-site.test.js`
Expected: every line `PASS`, then `ALL PASS`. Then `node scripts/stage-site.js` prints **17 files**: `addwords.js, apple-touch-icon.png, backup.js, cards.js, common.js, crossword.js, hangman.js, icon-192.png, icon-512.png, icon.svg, index.html, legacy-words.js, manifest.json, quiz.js, style.css, words.js, wordsearch.js` (no `ordsearch.js`). The generated `dist/` stays in place (Task 2 git-ignores it).

- [ ] **Step 5: Commit**

```bash
cd /Users/yael_a/codeProjects/word-quest
git add scripts/stage-site.js tests/stage-site.test.js
git commit -m "Hosting: a script that stages only the files the page loads

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Firebase config files and their test

**Files:**
- Create: `firebase.json`, `.firebaserc`, `.gitignore`
- Create: `tests/firebase-config.test.js`

**Interfaces:**
- Consumes: the `dist/` folder name from Task 1.
- Produces: a repo on which `npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word` publishes `dist/` and nothing else.

- [ ] **Step 1: Write the failing test** — create `tests/firebase-config.test.js`:

```js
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
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd /Users/yael_a/codeProjects/word-quest && node tests/firebase-config.test.js`
Expected: first check `FAIL` (files do not exist), later checks `FAIL`, `done` reports failures, exit code 1.

- [ ] **Step 3: Create the three files**

`firebase.json`:
```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "headers": [
      {
        "source": "**",
        "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
      }
    ]
  }
}
```

`.firebaserc`:
```json
{
  "projects": {
    "default": "slay-the-word"
  }
}
```

`.gitignore`:
```
dist/
.firebase/
node_modules/
.DS_Store
```
(`.firebase/` was added after the first deploy, which creates it as Firebase's local upload record.)

- [ ] **Step 4: Run it to make sure it passes, then the whole suite**

Run: `node tests/firebase-config.test.js` → `ALL PASS`.
Run (long timeout or background): `node tests/run.js` → `ALL TEST FILES PASS` (the two new files are picked up automatically).
Run: `git status -sb` → `.DS_Store` is no longer listed as untracked.

- [ ] **Step 5: Commit**

```bash
cd /Users/yael_a/codeProjects/word-quest
git add firebase.json .firebaserc .gitignore tests/firebase-config.test.js
git commit -m "Hosting: Firebase config for the slay-the-word project (publishes dist only, no-cache)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Log in and check the project (main session + user)

No files change. **Who:** the user logs in; the main session then runs read-only checks.

- [ ] **Step 1: The user logs in, in their own Terminal window** (opens their browser; use the Google account that created the project):

```bash
npx --yes firebase-tools@15.36.0 login
```
If it asks whether Firebase may collect usage data, answer `n`. Expected: "Success! Logged in as …". The login is stored in the user's own computer settings, not in the repo.

- [ ] **Step 2: Check the project is visible** (main session):

```bash
cd /Users/yael_a/codeProjects/word-quest
npx --yes firebase-tools@15.36.0 projects:list
```
Expected: a row with `slay-the-word` / `217573383868`.

- [ ] **Step 3: Check the Hosting site exists** (main session):

```bash
npx --yes firebase-tools@15.36.0 hosting:sites:list --project slay-the-word
```
Expected: a site `slay-the-word` with the address `https://slay-the-word.web.app`. **Write the real address from this output into the notes; use it everywhere below.**
If the list is empty or says Hosting is not set up (the official pages do not say whether the default site is created with the project): the user opens the Firebase console → Build → Hosting → **Get started**, clicks through the screens (skipping the install-CLI instructions), and the main session runs the list command again.

- [ ] **Step 4: Confirm the plan is Spark** — the project page in the console shows "Spark". Hosting on Spark is free up to 10 GB storage and 10 GB data transfer per month (official usage page); if the transfer limit were ever passed on Spark, Google disables the site after a grace period. For a family game this is far away.

---

### Task 4: Stage, show the file list, deploy (main session, only with the user's go)

- [ ] **Step 1: Stage**

```bash
cd /Users/yael_a/codeProjects/word-quest
node scripts/stage-site.js
find dist -type f | sort | wc -l      # expected: 17
find dist -type f | sort
du -sh dist                          # expected: well under 1 MB
```
Expected list = the 17 files named in Task 1 Step 4. Anything else (especially `ai-test`, `tests`, `docs`, `scripts`, `README`, `ordsearch.js`, `firebase.json`, a dotfile) means **stop**.

- [ ] **Step 2: Show the user the list and ask for the go.** Wording: "These 17 files will be published to a public address anyone can open. Nothing else leaves this computer. Deploy?" **Do not continue without an explicit yes.**

- [ ] **Step 3: Deploy**

```bash
npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word
```
Expected: "Deploy complete!" and `Hosting URL: https://slay-the-word.web.app` (and the file count: 17).

---

### Task 5: Verify the live site from this computer (main session)

Replace `$URL` with the real address from Task 3. All checks are read-only.

- [ ] **Step 1: Everything the page loads is there, and it is the same content as the repo**

```bash
cd /Users/yael_a/codeProjects/word-quest/dist
for f in $(find . -type f | sed 's|^\./||' | sort); do
  code=$(curl -s -o /private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad/wq-live.bin -w "%{http_code}" "$URL/$f")
  same=$(cmp -s /private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad/wq-live.bin "$f" && echo same || echo DIFFERENT)
  echo "$code $same $f"
done; rm -f /private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad/wq-live.bin
```
Expected: 17 lines, all `200 same`. Also `curl -s $URL/ | grep -o 'v=57' | wc -l` → 11.

- [ ] **Step 2: Private things are NOT published** — each must answer **404** (not 200):

```bash
for p in ai-test/results.json ai-test/rules.js tests/run.js docs/superpowers/plans/2026-12-15-firebase-phase1-roadmap.md scripts/stage-site.js README.md ordsearch.js firebase.json .firebaserc .gitignore; do
  echo "$(curl -s -o /dev/null -w '%{http_code}' "$URL/$p") $p"
done
```
Expected: `404` for every line. Any `200` → **stop and tell the user at once**, then redeploy after fixing.

- [ ] **Step 3: Cache header** — `curl -sI $URL/index.html | grep -i -E 'cache-control|etag'` shows `cache-control: no-cache` and an `etag`. (Found on the live site: a repeat request with `-H 'If-None-Match: <that etag>'` still answers `200`, not `304`, so each visit downloads the roughly 200 KB again. That is harmless for a family game and well inside the free 10 GB a month, so the config was left as it is.)

- [ ] **Step 4: The real backup, through the live address, in a headless browser** — a throwaway script in the scratchpad (not in the repo), based on the earlier `check-real-iphone.js`, that opens `$URL` in Chromium, goes to the Words tab, sets the real backup file (`/Users/yael_a/Downloads/word-quest-backup-2026-12-15 (1).json`) into `#bkFile`, presses **♻️ החלפת הכול**, and checks after the reload that every saved value equals the file (28 keys), 109 words in total, 18 active, all 6 tabs open without page errors. The file is read only on this computer and goes only into the headless browser's own storage.
Expected: all OK. (WebKit/Safari is not installed in the local Playwright, so this is Chromium only; the iPhone test in Task 6 covers Safari.)

- [ ] **Step 5: README** — add a short Hebrew section to `README.md` (after the "גיבוי והעברה" section), with the real address from Task 3:

```markdown
## אחסון ב-Firebase

המשחק מתפרסם גם ב-Firebase Hosting (פרויקט `slay-the-word`): <REAL ADDRESS FROM TASK 3>

רק הקבצים שהדף באמת טוען עולים לשם (לא `ai-test`, לא הבדיקות ולא המסמכים):

    node scripts/stage-site.js
    npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word

הכתובת הישנה ב-GitHub Pages ממשיכה לעבוד. בכל כתובת (ובכל אייקון במסך הבית) המילים נשמרות בנפרד, ולכן מעבירים אותן עם 💾 גיבוי והעברה.
```
(Write the real address in place of the marker; no marker may remain in the file.) Commit:

```bash
git add README.md
git commit -m "README: the Firebase address and how to deploy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The iPhone red-light test (the user, with the main session helping)

The main session gives the user this checklist in simple English and waits for the answers. **Any "No" below: stop here and tell me exactly what you see. Nothing else changes; the old address keeps working.**

1. **Safari first.** On the iPhone open Safari and go to the Firebase address. Does the game load, right-to-left, with all tabs? Does a crossword round work? Does sound work?
2. **Add to Home Screen.** Share button → **Add to Home Screen**. Change the name to something different from the old icon (for example `Slay the Word`) so you can tell the two apart. Tap **Add**.
3. **Open it from the new icon (not from Safari).** Does it open full screen, with no Safari bars, and show the 10 starter words (a clean start)?
4. **Get the backup file onto the iPhone.** Easiest: on the Mac, AirDrop `word-quest-backup-2026-12-15 (1).json` to the iPhone and choose **Save to Files**. Fallback: open the file in TextEdit on the Mac, copy all the text, and paste it into the app's paste box (Universal Clipboard).
5. **Restore inside the Home-Screen app** (the Safari tab and the Home-Screen icon keep their words separately): Words tab → **💾 גיבוי והעברה** → choose the file (or paste the text) → the window opens → **♻️ החלפת הכול**.
6. **Look.** The app reloads on the Words tab. Do you see your words, translations, explanations, sentences? Score 4380 and streak 22? About 18 active words? Do the crossword, quiz and flashcards work with them?
7. **Does it stay?** Swipe the app away completely, wait a minute, open it again from the icon. Are the words still there?
8. **Does saving work there too?** In the Home-Screen app press **📤 שמירת גיבוי** and save the file. Does it save/share without an error?

If all 8 are "Yes": **green light for Step 2.** Until Step 6, keep playing on the old address as usual, or take a new backup and use **➕ הוספה למילים הקיימות** later, so progress made in between is not lost.

---

### Task 7: Merge (only when the user says so)

- [ ] **Step 1:** The user says to merge. Run `node tests/run.js` one more time on the branch (must be `ALL TEST FILES PASS`), then:

```bash
cd /Users/yael_a/codeProjects/word-quest
git checkout main && git merge --ff-only firebase-hosting && git push origin main
```
The new files also appear on the GitHub Pages site (harmless: no secrets in them). Wait about a minute and check that the old address still serves version 57 and the game works.

- [ ] **Step 2:** Report the result. Offer (do not do) deleting merged branches, stopping the test server on port 8791, and removing the stray `ordsearch.js`.

---

## Self-Review

- **Spec coverage:** Roadmap Step 1 asks for the game on Firebase Hosting, the iPhone red light, the user restoring words and adding to Home Screen, and the old address staying online: Tasks 3–6. "A device with nothing imported keeps today's default (10 starter words)": checked in Task 6 step 3. Nothing private is published: Task 1 (allow-list, tested) and Task 5 step 2 (live 404 checks).
- **Placeholders:** the only substituted values are `$URL` (the real address, printed by Task 3 Step 3) and the README address (Task 5 Step 5 says no marker may remain).
- **Names:** `stage`, `referencedFiles`, `dist`, `slay-the-word`, `firebase-tools@15.36.0` are written identically everywhere.
- **Known unknowns, handled by checks and not by assumptions:** whether the default Hosting site exists already (Task 3 Step 3); the exact default cache header (replaced by an explicit one and checked in Task 5 Step 3); Safari/WebKit behaviour (Task 6 on the real iPhone).
