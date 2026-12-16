"use strict";
// A pretend Firebase Auth for the tests, so the sign-in screens can be tested without the internet and without a real account.
// It runs before the page's own scripts (page.addInitScript). Tests steer it through window.__fa:
//   __fa.user   the signed-in user (or null)      __fa.calls   what the page asked for, in order
//   __fa.fail   { signIn|reset|signOut: "auth/some-code" } makes that call fail with that code
// fake("mom@example.com") starts with that person already signed in (like a restored session); fake() starts signed out.
const BODY=`
(function(){
 window.WQ_ACCOUNT_FORCE=true;
 const mk=e=>({email:e,uid:"u-"+e,getIdToken:()=>Promise.resolve("tok-"+e)});
 const fa=window.__fa={user:window.__faUser?mk(window.__faUser):null,calls:[],fail:{},cb:null};
 const fire=()=>{ if(fa.cb) fa.cb(fa.user); };
 const failed=name=>fa.fail[name]?Promise.reject({code:fa.fail[name]}):null;
 const auth={
  languageCode:"",
  onAuthStateChanged(cb){ fa.cb=cb; setTimeout(fire,0); return ()=>{}; },
  signInWithEmailAndPassword(e,p){ fa.calls.push(["signIn",e,p]); const f=failed("signIn"); if(f) return f; fa.user=mk(e); setTimeout(fire,0); return Promise.resolve({user:fa.user}); },
  sendPasswordResetEmail(e){ fa.calls.push(["reset",e]); return failed("reset")||Promise.resolve(); },
  signOut(){ fa.calls.push(["signOut"]); const f=failed("signOut"); if(f) return f; fa.user=null; setTimeout(fire,0); return Promise.resolve(); }
 };
 Object.defineProperty(auth,"currentUser",{get:()=>fa.user});
 window.firebase={apps:[{}],auth:()=>auth};
})();`;
const fake=signedInAs=>(signedInAs?`window.__faUser=${JSON.stringify(signedInAs)};`:"")+BODY;
module.exports={fake};
