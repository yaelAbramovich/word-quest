const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const {checkStory}=require("../functions/src/checks");
const {goodStory}=require("./fake-claude");

// The checks on a story answer: { title, sentences: [{ en, he }, ...] }. Nothing here talks to the AI.
// Every check has a name (below). A story may be shown only when none of them fails.
const N={
 words:"Story is 70 to 140 words",
 count:"Has 6 to 25 sentences",
 uses:"Uses every group word",
 short:"Short sentences (longest 14 words or less, average 10 or less)",
 title:"Title is not empty",
 en:"Every English sentence is English only and not empty",
 he:"Every Hebrew sentence is Hebrew only and not empty",
 per:"Each Hebrew sentence is about as long as its English sentence",
 total:"Hebrew translation looks complete (similar length)",
};
const G=["daisy chain","feeble","quiver"];

// ---- helpers: stories with exactly the number of words and sentences we want ----
const EN=["Tom","saw","a","big","red","kite","and","ran","to","the","park","with","his","dog","today","it","was","warm","soft","blue","sky"];
const HE=["תום","ראה","עפיפון","גדול","ואדום","ורץ","אל","הפארק","עם","הכלב","שלו","היום","היה","חם","ורך","כחול","השמיים"];
const pick=(pool,i,k)=>Array.from({length:k},(_,j)=>pool[(i*5+j)%pool.length]);
// sentence i has k English words; the first sentences carry the group words (so k must be at least as long as the word)
const enSentence=(i,k,group)=>{ if(k===0) return ""; const w=i<group.length?group[i].split(" "):[]; return w.concat(pick(EN,i,Math.max(0,k-w.length))).join(" ")+"."; };
const heSentence=(i,k)=>k>0?pick(HE,i,k).join(" ")+".":"";
const build=(enCounts,heCounts,group,change)=>({title:"Tom and the Kite",sentences:enCounts.map((k,i)=>({en:enSentence(i,k,group||G),he:heSentence(i,heCounts[i])})),...(change||{})});
const spread=(total,n)=>Array.from({length:n},(_,i)=>Math.floor(total/n)+(i<total%n?1:0));   // n counts that add up to total
const ratio=(counts,r)=>counts.map((k)=>Math.max(1,Math.round(k*r)));                         // Hebrew counts, r times the English counts
const std=(total,n,group,change)=>{ const e=spread(total,n); return build(e,ratio(e,0.8),group,change); };
// the base story: 12 sentences of 8 English words (96) and 7 Hebrew words each (84), and a change to one sentence's counts
const mod=(f,change)=>{ const e=Array(12).fill(8), h=Array(12).fill(7); f(e,h); return build(e,h,G,change); };
const patch=(a,i,p)=>({...a,sentences:a.sentences.map((s,j)=>(j===i?{...s,...p}:s))});
const total=(a)=>a.sentences.map((s)=>s.en).join(" ").match(/[A-Za-z][A-Za-z'-]*/g).length;

const run=(group,a)=>{ try{ return {r:checkStory(group,a)}; }catch(e){ return {threw:e}; } };
const names=(x)=>x.r?x.r.failed.join(" | "):"threw: "+x.threw.message;
// passes every check
const passes=(label,group,a)=>{ const x=run(group,a); check(label,!!x.r&&x.r.ok===true&&x.r.failed.length===0,names(x)); };
// fails the named check; `also` lists the checks that cannot be avoided in that case (they may fail too, nothing else may)
const fails=(label,group,a,name,also)=>{
 const x=run(group,a), f=x.r?x.r.failed:[], extra=f.filter((n)=>n!==name&&!(also||[]).includes(n));
 check(label,!!x.r&&x.r.ok===false&&f.includes(name)&&!extra.length,
  x.r?(f.includes(name)?`other checks failed too: ${extra.join(" | ")}`:`"${name}" is not in failed=[${f.join(" | ")}]`):names(x));
};
const passedCheck=(x,name)=>{ const c=x.r&&x.r.checks.find((c)=>c.name===name); return !!c&&c.pass===true; };

// ---- the good story ----
const good=goodStory(G);
{
 const x=run(G,good);
 check("a good story (the pretend one) passes every check: ok, and nothing failed",!!x.r&&x.r.ok===true&&x.r.failed.length===0,names(x));
 check("... it is in the new shape: a title and a list of 12 to 16 {en, he} sentences, 80 to 130 English words",typeof good.title==="string"&&Array.isArray(good.sentences)&&good.sentences.length>=12&&good.sentences.length<=16&&good.sentences.every((s)=>typeof s.en==="string"&&typeof s.he==="string")&&total(good)>=80&&total(good)<=130&&good.story_en===undefined&&good.story_he===undefined,`${good.sentences&&good.sentences.length} sentences, ${good.sentences&&total(good)} words`);
 const cs=x.r?x.r.checks:[];
 check("... there are exactly these 9 checks, each as { name, pass, detail }",JSON.stringify(cs.map((c)=>c.name).sort())===JSON.stringify(Object.values(N).sort())&&cs.every((c)=>typeof c.name==="string"&&typeof c.pass==="boolean"&&typeof c.detail==="string"),cs.map((c)=>c.name).join(" | "));
 for(const g of [["feeble"],["daisy chain","feeble"],["latitude","custard","thump","ignorant","saucer","hedge"],["daisy chain","feeble","quiver","tittered","antipathy","doze off"]])
  passes(`a good story for ${g.length} word${g.length>1?"s":""} (${g.join(", ")}) passes`,g,goodStory(g));
}

// ---- check 1: 70 to 140 English words (all the `en` joined). The rulebook asks for 80 to 130; the check leaves room because an AI cannot count exactly ----
passes("70 words is enough",G,std(70,12));
fails("69 words is too few",G,std(69,12),N.words);
passes("80 words is fine too (the rulebook's own lower limit)",G,std(80,12));
passes("130 words is fine too (the rulebook's own upper limit)",G,std(130,14));
passes("140 words is the most allowed",G,std(140,15));
fails("141 words is too many",G,std(141,15),N.words);

// ---- check 2: 6 to 25 sentences ----
fails("5 sentences are too few",G,std(90,5),N.count,[N.short]);
check("6 sentences are enough for this check (it passes; the long sentences are caught by another check)",passedCheck(run(G,std(84,6)),N.count)&&!!run(G,std(84,6)).r.failed.includes(N.short),names(run(G,std(84,6))));
passes("25 sentences are the most allowed",G,std(100,25));
fails("26 sentences are too many",G,std(104,26),N.count);

// ---- check 3: every group word is used (the exact word, or the word with another ending) ----
fails("a missing group word is caught",[...G,"zebra"],good,N.uses);
fails("a different word is not the group word (tired for feeble)",["feeble"],goodStory(["tired"]),N.uses);
passes("a bent word is fine: quivered for quiver",["quiver"],goodStory(["quivered"]));
passes("a bent word is fine: quivering for quiver",["quiver"],goodStory(["quivering"]));
passes("a bent phrase is fine: daisy chains for daisy chain",["daisy chain"],goodStory(["daisy chains"]));
passes("a bent phrase: 'dozed off' for the group word 'doze off' (the first word of a phrase may change too)",["doze off"],goodStory(["dozed off"]));
passes("a bent phrase: 'dozing off' for 'doze off'",["doze off"],goodStory(["dozing off"]));
passes("a bent phrase: 'dozes off' for 'doze off'",["doze off"],goodStory(["dozes off"]));
passes("a bent word: 'curtsied' for 'curtsey'",["curtsey"],goodStory(["curtsied"]));
passes("a bent word: 'curtsies' for 'curtsey'",["curtsey"],goodStory(["curtsies"]));
fails("a different word is still not the group word ('offer' for 'doze off')",["doze off"],goodStory(["offer"]),N.uses);
fails("a short word is not matched by a different word ('keen' for 'key')",["key"],goodStory(["keen"]),N.uses);
fails("a phrase needs all its words ('doze' alone is not 'doze off')",["doze off"],goodStory(["doze"]),N.uses);
passes("the group word may be in capital letters in the story",["feeble"],goodStory(["Feeble"]));

// ---- check 4: short sentences (none over 14 words, average 10 or less) ----
fails("one sentence of 15 words is too long",G,mod((e,h)=>{ e[6]=15; h[6]=12; }),N.short);
passes("a sentence of 14 words is fine",G,mod((e,h)=>{ e[6]=14; h[6]=11; }));
fails("an average of 11 words is too long (9 sentences of 11 words)",G,build(Array(9).fill(11),Array(9).fill(9),G),N.short);
passes("an average of exactly 10 words is fine (10 sentences of 10 words)",G,build(Array(10).fill(10),Array(10).fill(8),G));

// ---- check 5: a title ----
fails("an empty title is caught",G,goodStory(G,{title:""}),N.title);
fails("a title of only spaces is caught",G,goodStory(G,{title:"   "}),N.title);
fails("a missing title is caught",G,goodStory(G,{title:undefined}),N.title);

// ---- check 6: every English sentence is English only and not empty ----
fails("a Hebrew letter inside an English sentence is caught",G,patch(good,4,{en:good.sentences[4].en+" שלום"}),N.en);
fails("an empty English sentence is caught",G,mod((e,h)=>{ e[8]=0; }),N.en,[N.per]);

// ---- check 7: every Hebrew sentence is Hebrew letters only (not one English letter) and not empty ----
fails("one English word inside a Hebrew sentence is caught",G,patch(good,3,{he:good.sentences[3].he+" hello"}),N.he);
fails("a word that is half English and half Hebrew (the garbled 'wags' line) is caught",G,patch(good,3,{he:good.sentences[3].he+" וזנבו מwags"}),N.he);
fails("a single English letter in a Hebrew sentence is caught",G,patch(good,3,{he:good.sentences[3].he+" a"}),N.he);
fails("an English sentence given as the 'Hebrew' is caught",G,patch(good,3,{he:good.sentences[3].en}),N.he,[N.per]);
fails("a Hebrew sentence that is mostly English letters is caught",G,patch(good,3,{he:"א "+good.sentences[3].en}),N.he,[N.per]);
fails("an empty Hebrew sentence is caught",G,patch(good,5,{he:""}),N.he,[N.per]);
fails("a Hebrew sentence of only spaces is caught",G,patch(good,5,{he:"   "}),N.he,[N.per]);

// ---- check 8: each Hebrew sentence about as long as its English sentence (0.3 to 3 times) ----
fails("1 Hebrew word against a 12-word English sentence is caught",G,mod((e,h)=>{ e[8]=12; h[8]=1; }),N.per);
passes("5 Hebrew words against a 12-word English sentence is fine",G,mod((e,h)=>{ e[8]=12; h[8]=5; }));
fails("30 Hebrew words against an 8-word English sentence is caught (more than 3 times)",G,mod((e,h)=>{ h[8]=30; }),N.per);

// ---- check 9: the whole Hebrew is about as long as the whole English (0.6 to 1.4 times) ----
fails("the whole Hebrew only half as long as the English is caught",G,build(Array(12).fill(8),Array(12).fill(4),G),N.total);
fails("the whole Hebrew one and a half times as long as the English is caught",G,build(Array(12).fill(8),Array(12).fill(12),G),N.total);
passes("a Hebrew a little shorter than the English (0.75) is fine",G,build(Array(12).fill(8),Array(12).fill(6),G));

// ---- a story in the wrong shape fails safely: no crash, not ok, and the sentence check says so ----
{
 const oldShape={title:good.title,story_en:good.sentences.map((s)=>s.en).join(" "),story_he:good.sentences.map((s)=>s.he).join(" ")};
 const odd=[
  ["the old shape { title, story_en, story_he }",oldShape],
  ["an empty object",{}],
  ["only a title",{title:"A Day in the Park"}],
  ["sentences that is a text, not a list",{title:"x",sentences:good.sentences.map((s)=>s.en).join(" ")}],
  ["sentences that are not objects",{title:"x",sentences:[null,5,"Tom ran.",["a","b"]]}],
  ["sentences without a Hebrew part",{title:"x",sentences:good.sentences.map((s)=>({en:s.en}))}],
  ["sentences whose parts are not texts",{title:"x",sentences:good.sentences.map(()=>({en:5,he:true}))}],
 ];
 for(const [what,a] of odd){
  const x=run(G,a);
  check(`${what}: fails safely (no crash, not ok, and "${N.count}" is among the failed checks)`,!!x.r&&x.r.ok===false&&Array.isArray(x.r.failed)&&x.r.failed.every((n)=>typeof n==="string")&&x.r.failed.includes(N.count)&&Array.isArray(x.r.checks),names(x));
 }
}

// ---- phrases with a stand-in (round 4): "take something off" is written with a real thing in a story ----
{
 const {exactRe,looseRe,checkWord}=require("../functions/src/checks");
 const P="take something off", Q="look for someone", R="lose one's temper";
 check("a stand-in phrase matches a real thing in its place (loose): 'takes his hat off', 'taking the old red coat off'",looseRe(P).test("Tim takes his hat off today.")&&looseRe(P).test("She is taking the old red coat off.")&&looseRe(Q).test("He looks for his friend.")&&looseRe(R).test("Dad will lose his temper."),"");
 check("... and in a sentence of the word job (exact): 'Please take your coat off.'",exactRe(P).test("Please take your coat off.")&&exactRe(P).test("take something off")&&exactRe(Q).test("Mia will look for her friend Sam.")&&exactRe(R).test("Never lose one's temper."),"");
 check("... the other words keep their order and nothing is missing: 'take off the hat', 'take the hat' and 5 words in the middle do NOT match",!looseRe(P).test("Please take off the hat.")&&!looseRe(P).test("Take the hat.")&&!exactRe(P).test("take a very big red old hat off")&&!exactRe(Q).test("look for"),"");
 check("a plain word is unchanged: 'strike' does not match 'struck', 'doze off' matches 'dozed off'",!looseRe("strike").test("He struck the ball.")&&looseRe("doze off").test("She dozed off.")&&exactRe("feeble").test("A feeble idea.")&&!exactRe("feeble").test("feebler"),"");
 const G2=["take something off","feeble","quiver"], base=goodStory(G2);
 passes("a story with 'takes his hat off' for 'take something off' passes the checks",G2,patch(base,1,{en:"Tom saw a boy who takes his hat off near the old tree."}));
 fails("a story that never says the phrase fails 'Uses every group word'",G2,patch(base,1,{en:"Tom saw a boy who waves his hat near the old tree."}),N.uses);
 const w=checkWord("take something off",{input_word:"take something off",misspelled:false,did_you_mean:"",translation_he:"להסיר",explanation_he:"להוריד בגד.",other_meaning_he:"",sentences:["Please take your coat off now.","I take my shoes off at home.","Tom will take his hat off soon."]});
 check("a word answer whose sentences put a real thing in place of 'something' passes the word checks",w.ok===true,JSON.stringify(w.failed));
}
done();
