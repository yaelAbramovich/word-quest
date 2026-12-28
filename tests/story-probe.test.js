const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path"), {spawnSync}=require("child_process");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const Anthropic=require("../functions/node_modules/@anthropic-ai/sdk");
const rules=require("../functions/src/rules");
const P=require("../scripts/story-probe.js");
const {goodStory}=require("./fake-claude");
const EFFORT_AT_START=rules.EFFORT.story;   // whatever the server uses now: the script must put it back
// scripts/story-probe.js (27 December): measures how often the AI writes a story that passes the app's own checks, per "effort" level.
// Here the AI is a pretend internet (the real Anthropic library, a fake fetch): no key, no cost. The script itself is run as a program for the command-line parts.

const msg=(obj,tokens=600)=>({id:"msg_test",type:"message",role:"assistant",model:"claude-test",content:[{type:"text",text:JSON.stringify(obj)}],stop_reason:"end_turn",stop_sequence:null,usage:{input_tokens:1000,output_tokens:tokens}});
const wordsOf=(body)=>{ const t=body.messages[0].content; const s=typeof t==="string"?t:t.map(b=>b.text||"").join(""); return [...s.split("\n")[0].matchAll(/"([^"]+)"/g)].map(m=>m[1]); };
const SHORT={title:"Tiny",sentences:[{en:"Tom ran.",he:"תום רץ."}]};   // fails the checks (13 to 22 words, as in the server log)
// a pretend internet: reply(body, nthCallForThisGroupAndEffort) -> an answer object, or {status} to fail the call
function pretend(reply){
 const seen=[], count={};
 const fetch=async(url,init)=>{
  const body=JSON.parse(init.body); seen.push(body);
  const key=body.output_config.effort+"|"+wordsOf(body).join(","); count[key]=(count[key]||0)+1;
  const r=reply(body,count[key]);
  if(r&&r.status) return new Response(JSON.stringify({type:"error",error:{type:"authentication_error",message:"invalid x-api-key"}}),{status:r.status,headers:{"content-type":"application/json"}});
  return new Response(JSON.stringify(r),{status:200,headers:{"content-type":"application/json"}});
 };
 return {seen,makeClient:()=>new Anthropic({apiKey:"test-key-not-real",fetch,maxRetries:0})};
}
const cli=(args,env)=>spawnSync(process.execPath,[path.join(__dirname,"..","scripts","story-probe.js"),...args],{encoding:"utf8",env:{PATH:process.env.PATH,HOME:process.env.HOME,...(env||{})}});

(async()=>{
 // ---- A. the word groups ----
 const G=P.GROUPS, okWord=(w)=>/^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/.test(w)&&w.length<=40;
 check("A1. there are 8 groups of 6 different words (the most one story takes)",G.length===8&&G.every(g=>g.length===6&&new Set(g).size===6),JSON.stringify(G.map(g=>g.length)));
 check("A2. every word is one the server accepts (English letters, a short phrase at most)",G.every(g=>g.every(okWord)),"");

 // ---- B. the plan and the cost, without a key ----
 {
  const r=cli(["--dry-run"],{});
  check("B1. --dry-run needs no key: it ends well and says nothing was asked",r.status===0&&/Dry run: nothing was asked/.test(r.stdout),r.stdout+r.stderr);
  check("B2. it says what the plan is (16 stories: 8 groups x 2 efforts, up to 3 tries, the story model)",/16 stories/.test(r.stdout)&&/medium, high/.test(r.stdout)&&/up to 3 tries/.test(r.stdout)&&r.stdout.includes(rules.MODELS.story.id),r.stdout);
  const worst=P.worstCase({variants:["medium","high"],groups:G,runs:1,attempts:3});
  check("B3. the highest cost is worked out from the real prices and the real answer limit (16 x 3 tries x (1000 in + 6000 out)) = $2.98",Math.abs(worst-2.976)<1e-9&&r.stdout.includes("$2.98"),worst+" | "+r.stdout);
  const k=cli(["--dry-run"],{ANTHROPIC_API_KEY:"sk-ant-fake-key-for-the-test-123"});
  check("B4. a key in the environment is never printed",!(k.stdout+k.stderr).includes("sk-ant-fake-key-for-the-test-123"),k.stdout);
 }
 // ---- C. no key, a wrong option ----
 {
  const r=cli(["--yes"],{});
  check("C1. a real run without a key does not start: it ends with code 2 and says how to give the key without showing it",r.status===2&&/read -rs ANTHROPIC_API_KEY/.test(r.stdout)&&!/Type yes/.test(r.stdout),r.stdout+r.stderr);
  const b=cli(["--variants","turbo","--dry-run"],{});
  check("C2. an effort that does not exist is refused (code 2, the list of real ones)",b.status===2&&/low, medium, high/.test(b.stdout),b.stdout);
  const c=cli(["--runs","9","--dry-run"],{}), d=cli(["--attempts","0","--dry-run"],{}), e=cli(["--what"],{});
  check("C3. --runs 9, --attempts 0 and an unknown option are all refused",c.status===2&&d.status===2&&e.status===2,[c.status,d.status,e.status].join());
 }
 // ---- D. a measurement with a pretend AI: "medium" fails twice and passes on the third try, "high" passes at once ----
 {
  const sent=[];
  const {seen,makeClient}=pretend((body,n)=>{
   sent.push(body);
   if(body.output_config.effort==="medium") return n<3?msg(SHORT,150):msg(goodStory(wordsOf(body)),900);
   return msg(goodStory(wordsOf(body)),2000);
  });
  const lines=[]; const res=await P.runProbe({makeClient,variants:["medium","high"],log:s=>lines.push(s)});
  const sm=P.summarize(res,3);
  check("D1. 16 stories were measured: 8 at each effort",sm.medium.stories===8&&sm.high.stories===8,JSON.stringify([sm.medium.stories,sm.high.stories]));
  check("D2. medium: 0 passed on the first try, 0 within two, all 8 within three",sm.medium.ok1===0&&sm.medium.ok2===0&&sm.medium.ok3===8,JSON.stringify(sm.medium));
  check("D3. high: all 8 passed on the first try",sm.high.ok1===8&&sm.high.ok2===8&&sm.high.ok3===8,JSON.stringify(sm.high));
  check("D4. the tokens, the cost and the checks that failed are counted (medium: the same checks failed again and again)",sm.medium.avgTokens>0&&sm.high.avgTokens===2000&&sm.medium.costPerStory>0&&sm.high.costPerStory>sm.medium.costPerStory&&"Story is 70 to 140 words" in sm.medium.failedNames&&Object.keys(sm.high.failedNames).length===0,JSON.stringify(sm.medium.failedNames));
  const effs=seen.map(b=>b.output_config.effort);
  check("D5. every question carried the effort of its variant, and the stories alternate (group 1 at medium with its 3 tries, group 1 at high, group 2 at medium ...) so a slow hour hits both",effs.slice(0,5).join()==="medium,medium,medium,high,medium"&&new Set(effs).size===2&&seen.length===8*3+8,effs.slice(0,6).join());
  check("D6. the AI is asked exactly like the app does: the story model, the story rulebook, the same answer limit, the group words as the question",seen.every(b=>b.model===rules.MODELS.story.id&&b.max_tokens===rules.MAX_TOKENS.story&&(typeof b.system==="string"?b.system:b.system.map(x=>x.text).join(""))===rules.STORY_SYSTEM)&&wordsOf(seen[0]).join()===P.GROUPS[0].join(),"");
  const second=seen.find((b,i)=>i>=2&&b.output_config.effort==="medium"&&JSON.stringify(b.messages).includes("broke these rules"));
  check("D7. the second try is told what was wrong with the first, like the server does",!!second&&JSON.stringify(second.messages).includes("Story is 70 to 140 words"),"");
  check("D8. the effort setting of the server is put back after the measurement (it is still what the server uses)",rules.EFFORT.story===EFFORT_AT_START,rules.EFFORT.story);
  const tbl=P.format(sm);
  check("D9. the table has a row for each effort and a line with the checks that failed",/^medium\s+8\s+0\/8\s+0\/8\s+8\/8/m.test(tbl)&&/^high\s+8\s+8\/8/m.test(tbl)&&/checks that failed at effort medium: Story is 70 to 140 words x\d+/.test(tbl),tbl);
  check("D10. the log lines say, for every try, if it passes or what failed, how it stopped and how long it wrote",lines.some(l=>/try 1: FAILS: .*\[end_turn, 150 tokens/.test(l))&&lines.some(l=>/try 3: passes\s+\[end_turn, 900 tokens/.test(l)),lines.slice(0,5).join(" | "));
 }
 // ---- E. a wrong key stops everything; a try that gets no answer is only a failed try ----
 {
  const {makeClient}=pretend(()=>({status:401}));
  let err=null; try{ await P.runProbe({makeClient,variants:["medium"]}); }catch(e){ err=e; }
  check("E1. a refused key stops the measurement at once with a clear message (and the key is not in it)",!!err&&err.fatal===true&&/key was not accepted/.test(err.message)&&!err.message.includes("test-key-not-real"),err&&err.message);
  check("E2. ... and the effort setting of the server is still put back",rules.EFFORT.story===EFFORT_AT_START,rules.EFFORT.story);
  const {makeClient:m2}=pretend((body,n)=>n===1?{status:500}:msg(goodStory(wordsOf(body))));
  const res=await P.runProbe({makeClient:m2,variants:["high"],groups:[P.GROUPS[0]],log:()=>{}});
  check("E3. a try that gets no answer counts as a failed try; the next try can still pass (passes within 2, not on the first)",P.summarize(res,3).high.ok1===0&&P.summarize(res,3).high.ok2===1,JSON.stringify(P.summarize(res,3).high));
 }
 done();
})().catch((e)=>{ check("the test ran to the end without a crash",false,e&&e.stack?String(e.stack).split("\n").slice(0,3).join(" / "):String(e)); done(); });
