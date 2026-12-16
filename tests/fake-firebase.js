"use strict";
// A pretend Firebase Auth for the tests, so the sign-in screens can be tested without the internet and without a real account.
// It runs before the page's own scripts (page.addInitScript). Tests steer it through window.__fa:
//   __fa.user   the signed-in user (or null)      __fa.calls   what the page asked for, in order
//   __fa.fail   { signIn|reset|signOut: "auth/some-code" } makes that call fail with that code
// fake("mom@example.com") starts with that person already signed in (like a restored session); fake() starts signed out.
// fake(null,true) is a Firebase that never answers (the connection hangs).
const BODY=`
(function(){
 window.WQ_ACCOUNT_FORCE=true;
 const mk=e=>({email:e,uid:"u-"+e,getIdToken:()=>Promise.resolve("tok-"+e)});
 const fa=window.__fa={user:window.__faUser?mk(window.__faUser):null,calls:[],fail:{},cb:null};
 const fire=()=>{ if(fa.cb) fa.cb(fa.user); };
 const failed=name=>fa.fail[name]?Promise.reject({code:fa.fail[name]}):null;
 const auth={
  languageCode:"",
  onAuthStateChanged(cb){ fa.cb=cb; if(!window.__faHang) setTimeout(fire,0); return ()=>{}; },
  signInWithEmailAndPassword(e,p){ fa.calls.push(["signIn",e,p]); const f=failed("signIn"); if(f) return f; fa.user=mk(e); setTimeout(fire,0); return Promise.resolve({user:fa.user}); },
  sendPasswordResetEmail(e){ fa.calls.push(["reset",e]); return failed("reset")||Promise.resolve(); },
  signOut(){ fa.calls.push(["signOut"]); const f=failed("signOut"); if(f) return f; fa.user=null; setTimeout(fire,0); return Promise.resolve(); }
 };
 Object.defineProperty(auth,"currentUser",{get:()=>fa.user});
 window.firebase={apps:[{}],auth:()=>auth};
})();`;
const fake=(signedInAs,hang)=>(signedInAs?`window.__faUser=${JSON.stringify(signedInAs)};`:"")+(hang?"window.__faHang=true;":"")+BODY;
// A pretend on-screen keyboard: the page sees window.visualViewport shrink when a test calls __kb(height).
// __pan(y) pretends the phone has scrolled the visible area down by y pixels (an iPhone does this while its keyboard is open).
const KEYBOARD=`
(function(){
 const vv=new EventTarget(); vv.width=window.innerWidth; vv.height=window.innerHeight; vv.offsetTop=0; vv.offsetLeft=0; vv.scale=1;
 Object.defineProperty(window,"visualViewport",{value:vv,configurable:true});
 window.__kb=h=>{ vv.height=window.innerHeight-h; vv.dispatchEvent(new Event("resize")); };
 window.__pan=y=>{ vv.offsetTop=y; vv.dispatchEvent(new Event("scroll")); };
})();`;
module.exports={fake,keyboard:KEYBOARD};
