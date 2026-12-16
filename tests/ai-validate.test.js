const {check,done}=require("./helpers");
const fs=require("fs"), path=require("path");
if(!fs.existsSync(path.join(__dirname,"..","functions","node_modules","zod"))){ check("the server's packages are installed (run: cd functions && npm ci)",false,"functions/node_modules is missing"); done(); }
const v=require("../functions/src/validate");
const {checkWord,checkStory}=require("../functions/src/checks");
const {goodWord,goodStory}=require("./fake-claude");

// ---- cleaning what the app sends ----
check("a word is lower-cased and trimmed",v.cleanWord("  Quiver ")==="quiver");
check("spaces inside a phrase become one space",v.cleanWord("daisy    chain")==="daisy chain");
check("hyphens and apostrophes inside a word are fine",v.cleanWord("Well-known")==="well-known"&&v.cleanWord("don't")==="don't");
check("40 letters are fine, 41 are not",v.cleanWord("a".repeat(40))==="a".repeat(40)&&v.cleanWord("a".repeat(41))===null);
const badWords=["","   ","a/b","../x","quiver1","קיבוץ","'quiver","quiver-","a--b","two  \n words with <b>","__proto__!",null,undefined,5,{},["quiver"]];
check("anything else is refused (empty, digits, slashes, Hebrew, symbols, not a text)",badWords.every((x)=>v.cleanWord(x)===null),badWords.filter((x)=>v.cleanWord(x)!==null).map(String).join("|"));
check("a story takes 1 to 6 words",JSON.stringify(v.cleanWords(["Bark"]))==='["bark"]'&&v.cleanWords(["a","b","c","d","e","f"]).length===6);
check("0 or 7 story words are refused, and so is anything that is not a list",v.cleanWords([])===null&&v.cleanWords(["a","b","c","d","e","f","g"])===null&&v.cleanWords("bark")===null&&v.cleanWords(null)===null);
check("a word given twice counts once",JSON.stringify(v.cleanWords(["Bark","bark"," BARK "]))==='["bark"]');
check("one bad story word refuses the whole group",v.cleanWords(["bark","12"])===null);
check("no topic is fine (empty text)",v.cleanTopic(undefined)===""&&v.cleanTopic(null)===""&&v.cleanTopic("")==="");
check("a topic in English or Hebrew is fine",v.cleanTopic("the  sea")==="the sea"&&v.cleanTopic("הים והחול")==="הים והחול");
check("a topic with quotation marks, symbols or more than 40 characters is refused (it can never break out of the prompt)",
  v.cleanTopic('the "sea"')===null&&v.cleanTopic("a<b>")===null&&v.cleanTopic("x".repeat(41))===null&&v.cleanTopic(7)===null&&v.cleanTopic("x".repeat(40))==="x".repeat(40));
check("control characters in a topic become spaces",v.cleanTopic("the\u0000\nsea")==="the sea");
check("a note is 1 to 200 characters, trimmed",v.cleanNote("  not right  ")==="not right"&&v.cleanNote("")===null&&v.cleanNote("   ")===null&&v.cleanNote("x".repeat(200))!==null&&v.cleanNote("x".repeat(201))===null&&v.cleanNote(3)===null);
check("a note may be in Hebrew with any punctuation",v.cleanNote('התרגום הנכון: "לרעוד"!')==='התרגום הנכון: "לרעוד"!');

// ---- the checks on a word answer ----
const W="quiver", good=goodWord(W);
const ok=(r,word)=>checkWord(word||W,r);
check("a good word answer passes every check",ok(good).ok===true&&ok(good).failed.length===0,ok(good).failed.join("|"));
const only=(name,change,word)=>{ const r=ok(goodWord(word||W,change),word); return r.failed.length===1&&r.failed[0].startsWith(name) ? "" : `${name}: failed=[${r.failed.join(" | ")}]`; };
const bad=[
 only("Exactly 3 sentences",{sentences:goodWord(W).sentences.slice(0,2)}),
 only("Every sentence uses the exact word",{sentences:["I can see the quiver in the room now.","She said the shiver was very nice today.","We talked about the quiver for a long time."]}),
 only("Every sentence uses the exact word",{sentences:["I can see the quivers in the room now.","She said the quiver was very nice today.","We talked about the quiver for a long time."]}),
 only("Every sentence has 6 to 12 words",{sentences:["The quiver is here.","She said the quiver was very nice today.","We talked about the quiver for a long time."]}),
 only("Every sentence has 6 to 12 words",{sentences:["I can see the quiver in the big old room now over there today.","She said the quiver was very nice today.","We talked about the quiver for a long time."]}),
 only("Translation is Hebrew only",{translation_he:"לרעוד quiver"}),
 only("Translation is 1 to 3 words",{translation_he:"לרעוד מאוד מאוד חזק"}),
 only("Explanation is in Hebrew",{explanation_he:"to shake a little"}),
 only("Explanation is 1 or 2 short sentences",{explanation_he:"זה קצר. זה גם קצר. וזה עוד אחד."}),
 only("Other meaning, if there is one, is Hebrew only",{other_meaning_he:"also a case for arrows"}),
 only("input_word is the word we gave",{input_word:"shiver"}),
 only("Spelling fields agree",{misspelled:true,did_you_mean:""}),
 only("Spelling fields agree",{misspelled:false,did_you_mean:"quiver2"}),
 only("Spelling fields agree",{misspelled:true,did_you_mean:"quiver"}),
].filter(Boolean);
check("each rule catches its own kind of mistake (and only that one)",bad.length===0,bad.join(" || "));
const typo=goodWord("tittred",{misspelled:true,did_you_mean:"tittered",sentences:["She tittered when the teacher dropped his book.","The children tittered behind their hands.","He tittered because the joke was so silly."]});
check("a misspelled word: the corrected spelling is what the sentences must use",checkWord("tittred",typo).ok===true,checkWord("tittred",typo).failed.join("|"));
check("... and sentences with the misspelled word are refused",checkWord("tittred",{...typo,sentences:goodWord("tittred").sentences}).ok===false);
const phrase=goodWord("daisy chain");
check("a two-word phrase is checked as a phrase",checkWord("daisy chain",phrase).ok===true&&checkWord("daisy chain",{...phrase,sentences:goodWord("daisy").sentences}).ok===false);
check("a word with two meanings may fill other_meaning_he in Hebrew",checkWord("bark",goodWord("bark",{other_meaning_he:"אפשר גם: קליפת עץ."})).ok===true);

// ---- the checks on a story answer ----
const G=["daisy chain","feeble","quiver"], story=goodStory(G);
const sc=(g,r)=>checkStory(g,r);
check("a good story passes every check",sc(G,story).ok===true,sc(G,story).failed.join("|"));
const sonly=(name,r,g)=>{ const x=sc(g||G,r); return x.failed.length===1&&x.failed[0].startsWith(name)?"":`${name}: failed=[${x.failed.join(" | ")}]`; };
const he=(en)=>Array(en.split(/\s+/).length).fill("מילה").join(" ");
const long=story.story_en+" "+Array(9).fill("It was a nice day for all of us.").join(" ");        // too many words, every sentence still short
const short=["Tom went to the park."].concat(G.map((w)=>`Tom saw a ${w} there.`)).join(" ");   // too few words, every group word still used
const sbad=[
 sonly("Story is 80 to 130 words",{...story,story_en:short,story_he:he(short)}),
 sonly("Story is 80 to 130 words",{...story,story_en:long,story_he:he(long)}),
 sonly("Uses every group word",{...story,story_en:story.story_en.replace("feeble","tired")}),
 sonly("Short sentences",{...story,story_en:story.story_en.replace("Tom went to the park with his dog.","Tom went to the park with his dog and his cat and his bird and his fish and his old friend Sam.")}),
 sonly("Hebrew translation is Hebrew only",{...story,story_he:story.story_he+" hello"}),
 sonly("Hebrew translation looks complete",{...story,story_he:"מילה מילה מילה"}),
 sonly("Title is not empty",{...story,title:"  "}),
].filter(Boolean);
check("each story rule catches its own kind of mistake (and only that one)",sbad.length===0,sbad.join(" || "));
check("a story may bend a group word (quiver -> quivered)",sc(["quiver"],goodStory(["quivered"])).ok===true,sc(["quiver"],goodStory(["quivered"])).failed.join("|"));
check("a story for one word is fine",sc(["feeble"],goodStory(["feeble"])).ok===true,sc(["feeble"],goodStory(["feeble"])).failed.join("|"));
check("the checks never crash on a broken answer (missing fields)",(()=>{ try{ return checkWord("a",{}).ok===false&&checkStory(["a"],{}).ok===false; }catch(e){ return false; } })());
done();
