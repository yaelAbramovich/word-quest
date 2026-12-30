const {check,done}=require("./helpers");
// Daily report, step 2: the small pure helpers that sort a problem into a KIND (functions/src/incidents.js).
// No database, no AI: only text in, text out. The kinds are what the report turns into plain words later.
const inc=require("../functions/src/incidents");

// ---- the kinds, and which of them count as an "error" in the report ----
check("there are 9 kinds of problem",Array.isArray(inc.KINDS)&&inc.KINDS.length===9&&new Set(inc.KINDS).size===9,String(inc.KINDS));
const ERR=["ai-busy","ai-error","story-missing-words","story-bad","word-bad","unexpected"], OK=["daily-limit","daily-limit-all","no-sign-in"];
check("6 kinds are errors (they count in the Errors number)",ERR.every((k)=>inc.isError(k)),ERR.filter((k)=>!inc.isError(k)).join());
check("3 kinds are NOT errors: the daily limit, the limit for everybody, a call without sign-in",OK.every((k)=>inc.isError(k)===false),OK.filter((k)=>inc.isError(k)).join());
check("an unknown kind is not an error and not a known kind",inc.isError("nonsense")===false&&!inc.KINDS.includes("nonsense"));
check("every kind is either an error kind or one of the 3 others (nothing is lost)",inc.KINDS.every((k)=>ERR.includes(k)||OK.includes(k))&&ERR.concat(OK).every((k)=>inc.KINDS.includes(k)));

// ---- an AI call that failed: busy (our fault: no) or some other error ----
const busy=['529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',"529 Overloaded","429 Too Many Requests","429 rate limit exceeded","503 Service Unavailable","The API is overloaded right now"];
const other=["Request timed out.","Connection error.","401 invalid x-api-key","boom","The answer was cut off or not valid (stop reason: max_tokens).","The AI declined this request.","",undefined,null,42];
check("an overloaded / rate-limited / unavailable AI is 'ai-busy' (the AI was too busy)",busy.every((m)=>inc.classifyAiFailure(m)==="ai-busy"),busy.filter((m)=>inc.classifyAiFailure(m)!=="ai-busy").join(" | "));
check("a timeout, a lost connection, a wrong key, a cut-off answer, a refusal, or no message at all is 'ai-error'",other.every((m)=>inc.classifyAiFailure(m)==="ai-error"),other.filter((m)=>inc.classifyAiFailure(m)!=="ai-error").map(String).join(" | "));
check("an Error object works like its message",inc.classifyAiFailure(new Error("529 Overloaded"))==="ai-busy"&&inc.classifyAiFailure(new Error("boom"))==="ai-error");
check("a number inside another number is not a status ('1529 items' is not a 529)",inc.classifyAiFailure("1529 items broke")==="ai-error"&&inc.classifyAiFailure("error 5291")==="ai-error");

// ---- an answer that failed the checks ----
check("a story that left out a group word is 'story-missing-words' (even if other checks failed too)",inc.classifyChecks("story",["Story is 70 to 140 words","Uses every group word"])==="story-missing-words"&&inc.classifyChecks("story",["Uses every group word"])==="story-missing-words");
check("a story that failed for another reason is 'story-bad'",inc.classifyChecks("story",["Story is 70 to 140 words"])==="story-bad"&&inc.classifyChecks("story",[])==="story-bad"&&inc.classifyChecks("story",undefined)==="story-bad");
check("a word that failed the checks is 'word-bad'",inc.classifyChecks("word",["Exactly 3 sentences"])==="word-bad"&&inc.classifyChecks("word",["Uses every group word"])==="word-bad");

// ---- cutting a text short ----
check("cut: spaces and new lines are squeezed into single spaces and the ends are trimmed",inc.cut("  a   b\n c  ",50)==="a b c");
check("cut: a long text is cut at the given length",inc.cut("x".repeat(500),100).length===100&&inc.cut("abcdef",3)==="abc");
check("cut: anything that is not text becomes an empty text",inc.cut(undefined,10)===""&&inc.cut(null,10)===""&&inc.cut(7,10)==="");

// ---- the name of a record: one record per day, kind and person (and, for some kinds, the start of the detail) ----
check("docId: day, kind and person id, joined; for a kind like ai-busy the detail is NOT part of the name",inc.docId("2026-12-16","ai-busy","u1")==="2026-12-16_ai-busy_u1"&&inc.docId("2026-12-16","ai-busy","u1","529 Overloaded")==="2026-12-16_ai-busy_u1"&&inc.docId("2026-12-16","story-missing-words","u1","Uses every group word")==="2026-12-16_story-missing-words_u1");
check("docId: a call with no person is 'none'",inc.docId("2026-12-16","no-sign-in",null)==="2026-12-16_no-sign-in_none"&&inc.docId("2026-12-16","no-sign-in",undefined)==="2026-12-16_no-sign-in_none"&&inc.docId("2026-12-16","no-sign-in","")==="2026-12-16_no-sign-in_none");
check("docId: characters that are not allowed in a record name become '_' (a '/' can never open another folder)",inc.docId("2026-12-16","ai-busy","a/b c")==="2026-12-16_ai-busy_a_b_c"&&!inc.docId("2026-12-16","ai-busy","../x").includes("/"));
check("which kinds are told apart by their detail: the limits, other AI errors, unexpected errors, bad stories and bad words",["daily-limit","daily-limit-all","ai-error","unexpected","story-bad","word-bad"].every((k)=>inc.BY_DETAIL.includes(k))&&["ai-busy","story-missing-words","no-sign-in"].every((k)=>!inc.BY_DETAIL.includes(k)));
check("docId: the daily limit of words and of stories get different records (so the report can say which one)",inc.docId("2026-12-16","daily-limit","u1","words")==="2026-12-16_daily-limit_u1_words"&&inc.docId("2026-12-16","daily-limit","u1","stories")==="2026-12-16_daily-limit_u1_stories");
check("docId: a wrong-key error and a timeout are different records (a serious error is never hidden behind a harmless one)",inc.docId("2026-12-16","ai-error","u1","401 invalid x-api-key")==="2026-12-16_ai-error_u1_401_invalid_x-api-key"&&inc.docId("2026-12-16","ai-error","u1","Request timed out.")!==inc.docId("2026-12-16","ai-error","u1","401 invalid x-api-key"));
check("docId: the same detail gives the same record; an empty detail adds nothing; a long detail is cut at 24 characters",inc.docId("2026-12-16","ai-error","u1","boom")===inc.docId("2026-12-16","ai-error","u1","boom")&&inc.docId("2026-12-16","ai-error","u1","")==="2026-12-16_ai-error_u1"&&inc.docId("2026-12-16","ai-error","u1","x".repeat(100))==="2026-12-16_ai-error_u1_"+"x".repeat(24));
check("docId: a detail can never add a '/' to the name",!inc.docId("2026-12-16","ai-error","u1","a/b/../c").includes("/"));

done();
