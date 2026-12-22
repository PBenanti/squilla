/* Archivio finto per le schermate della guida: sostituisce vendor/firebase.js, non tocca la rete. */
const L=[];let auth={cb:null};const D=self.__D={};
export const initializeApp=c=>c,getAuth=()=>auth;
export class GoogleAuthProvider{addScope(s){(self.__amb||=[]).push(s)}setCustomParameters(){}static credentialFromResult(){return{accessToken:'tok'}}}
export const signInWithPopup=async()=>{const user={email:self.__chi||'capo@example.org'};setTimeout(()=>auth.cb(user));return{user}};
export const onAuthStateChanged=(a,f)=>{auth.cb=f;setTimeout(()=>f(null))},signOut=async()=>{};
export const initializeFirestore=()=>({}),persistentLocalCache=()=>0,persistentMultipleTabManager=()=>0;
export const collection=(d,n)=>({n}),doc=(d,n,id)=>({n,id}),query=c=>c,orderBy=()=>0,limit=()=>0,serverTimestamp=()=>'TS';
const snap=n=>({docs:Object.entries(D[n]||{}).map(([id,x])=>({id,data:()=>({...x,...(x.quando?{quando:{toDate:()=>new Date()}}:{})})}))});
export const onSnapshot=(c,o,f)=>{const l=()=>f(snap(c.n));L.push([c.n,l]);setTimeout(l);return()=>{}};
const notif=()=>L.forEach(([,l])=>l());self.__notif=notif;
export const writeBatch=()=>{const o=[];return{set:(r,x,p)=>o.push(()=>{(D[r.n]||={})[r.id]={...(p?.merge?D[r.n][r.id]:{}),...x};for(const k in x)if(x[k]===undefined)throw Error('undefined '+k)}),delete:r=>o.push(()=>delete D[r.n]?.[r.id]),commit:async()=>{o.forEach(f=>f());notif()}}};
const neg=()=>Promise.reject({code:'permission-denied'});export const getDocsFromServer=neg,deleteDoc=neg,terminate=async()=>{},clearIndexedDbPersistence=async()=>{};
export const getDocFromServer=async r=>({exists:()=>!!D[r.n]?.[r.id]});
export const where=()=>0,getMessaging=()=>({}),isSupported=async()=>true,onRegistered=(m,f)=>{m;self.__reg=f;return()=>{}},register=async()=>{self.__reg('FID1')},unregister=async()=>{self.__un=1};
