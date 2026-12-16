const {check,done}=require("./helpers");
const {parseArgs,getApiKey,signIn,callServer,SIGN_IN,SERVER}=require("../scripts/try-ai");
const fs=require("fs"), path=require("path");

// a pretend internet that writes down every request
function pretend(routes){
 const seen=[];
 const fetchFn=async(url,init)=>{ seen.push({url:String(url),init:init||{}}); const hit=routes(String(url),init||{}); return { ok:hit.status<400, status:hit.status, json:async()=>hit.body }; };
 return {fetchFn,seen};
}

check("word: email, job and one word",JSON.stringify(parseArgs(["a@b.c","word","quiver"]))==='{"email":"a@b.c","job":"word","data":{"job":"word","word":"quiver"}}');
check("story: several words and an optional topic",JSON.stringify(parseArgs(["a@b.c","story","daisy chain","feeble","--topic","the sea"]).data)==='{"job":"story","words":["daisy chain","feeble"],"topic":"the sea"}'&&JSON.stringify(parseArgs(["a@b.c","story","bark"]).data)==='{"job":"story","words":["bark"]}');
check("report: a word and a note",JSON.stringify(parseArgs(["a@b.c","report","quiver","not right"]).data)==='{"job":"report","word":"quiver","note":"not right"}');
check("anything else prints how to use it",["","a@b.c","a@b.c word","a@b.c dance x","nomail word quiver","a@b.c word one two","a@b.c report quiver"].every((s)=>!!parseArgs(s.split(" ").filter(Boolean)).error));

(async()=>{
 const PW="very-secret-password-123";
 const {fetchFn,seen}=pretend((url,init)=>{
  if(url.endsWith("/__/firebase/init.json")) return {status:200,body:{apiKey:"WEB-KEY-1",projectId:"slay-the-word"}};
  if(url.startsWith(SIGN_IN)) return JSON.parse(init.body).password===PW?{status:200,body:{idToken:"ID-TOKEN-1"}}:{status:400,body:{error:{message:"INVALID_LOGIN_CREDENTIALS"}}};
  if(url===SERVER) return init.headers.authorization==="Bearer ID-TOKEN-1"?{status:200,body:{result:{source:"ai",word:"quiver"}}}:{status:401,body:{error:{status:"UNAUTHENTICATED",message:"no"}}};
  return {status:404,body:{}};
 });
 const key=await getApiKey(fetchFn);
 check("the web key is read from the project's own settings address",key==="WEB-KEY-1"&&seen[0].url==="https://slay-the-word.web.app/__/firebase/init.json");
 const tok=await signIn(fetchFn,key,"a@b.c",PW);
 const s=seen[1];
 check("sign-in goes to Google's sign-in address with the key, and asks for a token",tok==="ID-TOKEN-1"&&s.url==="https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=WEB-KEY-1"&&s.init.method==="POST"&&JSON.parse(s.init.body).returnSecureToken===true&&JSON.parse(s.init.body).email==="a@b.c");
 const r=await callServer(fetchFn,tok,{job:"word",word:"quiver"});
 const c=seen[2];
 check("the server is called in Tel Aviv with the token and the request wrapped as {data: ...}",c.url==="https://me-west1-slay-the-word.cloudfunctions.net/askAI"&&c.init.method==="POST"&&c.init.headers.authorization==="Bearer ID-TOKEN-1"&&JSON.parse(c.init.body).data.word==="quiver"&&r.ok===true&&r.result.word==="quiver");
 check("the password is sent only to the sign-in address (never to the server or the settings address)",seen.filter((x)=>JSON.stringify(x).includes(PW)).map((x)=>x.url.split("?")[0]).join()===SIGN_IN);
 const e=await signIn(fetchFn,key,"a@b.c","wrong").then(()=>null,(x)=>x);
 check("a wrong password gives a clear error that does not repeat the password",!!e&&e.message==="Sign-in failed: INVALID_LOGIN_CREDENTIALS"&&!e.message.includes("wrong"));
 const no=await callServer(fetchFn,"bad-token",{job:"word",word:"x"});
 check("a refusal from the server is reported with its status",no.ok===false&&no.status==="UNAUTHENTICATED");
 const lim=pretend(()=>({status:429,body:{error:{status:"RESOURCE_EXHAUSTED",message:"הגעת למגבלה"}}}));
 const l=await callServer(lim.fetchFn,"t",{job:"word",word:"x"});
 check("a limit message from the server is passed on as it is",l.ok===false&&l.status==="RESOURCE_EXHAUSTED"&&l.message==="הגעת למגבלה");
 const src=fs.readFileSync(path.join(__dirname,"..","scripts","try-ai.js"),"utf8");
 check("the tool never writes or prints the password (no console output or file write mentions it)",!/console\.(log|error)\([^)]*password/i.test(src)&&!/writeFile|appendFile/.test(src));
 done();
})();
