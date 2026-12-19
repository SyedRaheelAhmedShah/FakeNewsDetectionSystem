import {Alert} from 'react-native';
import {getStorage} from './sessionStorage';
import {restoreChat} from '../store/slices/chatSlice';
import {store} from '../store';
import {restoreHistory} from '../store/slices/historySlice';
import {restorePreferences} from '../store/slices/settingsSlice';
import {fetchReports} from './reportDatabase';
import type {Analysis} from '../types';
const PREF='@vericheck/preferences/v1';
const historyKey=(email:string)=>'@vericheck/history/v1/'+encodeURIComponent(email.trim().toLowerCase());
const chatKey=(email:string)=>historyKey(email)+'/chat';
let pending=Promise.resolve();
let failure: unknown;
function enqueue(task:()=>Promise<void>){ pending=pending.then(task).catch(e=>{failure=e; console.warn('Local persistence failed',e); Alert.alert('Storage error','Recent changes may not be saved.');}); }
export async function flushPersistence(){await pending; if(failure){const e=failure; failure=undefined; throw e;}}
export async function loadPreferences(){
 const storage=await getStorage(); const raw=await storage.getItem(PREF); if(!raw)return;
 try{const p=JSON.parse(raw); if(p && ['light','dark','system'].includes(p.theme)&&typeof p.language==='string')store.dispatch(restorePreferences({theme:p.theme,language:p.language,notifications:p.notifications===true,city:typeof p.city==='string'?p.city:'All',autoVerify:p.autoVerify===true}));}catch{console.warn('Invalid preferences');}
}
export async function clearStoredHistory(email:string){const storage=await getStorage();await storage.removeItem(historyKey(email));await storage.removeItem(chatKey(email));}
export async function loadHistory(email:string){
 const storage=await getStorage(); const raw=await storage.getItem(historyKey(email));
 let items:Analysis[]=[]; let bookmarkIds:string[]=[];
 if(raw)try{const p=JSON.parse(raw); if(Array.isArray(p.items))items=p.items.filter((i:Analysis)=>i && typeof i.id==='string' && typeof i.text==='string' && typeof i.ts==='number' && ['demo','classified','verified','insufficient-evidence'].includes(i.status) && ['Verified','Likely False','Misleading','Unverified'].includes(i.verdict) && i.confidence===null && typeof i.explanation==='string' && Array.isArray(i.phrases)&&i.phrases.every(x=>typeof x==='string')&&Array.isArray(i.sources)&&i.sources.every(s=>typeof s.title==='string'&&typeof s.note==='string'&&/^https:\/\//i.test(s.url))&&i.signals&&typeof i.signals.clickbait==='number'); items=items.filter((i,n)=>items.findIndex(x=>x.id===i.id)===n); if(Array.isArray(p.bookmarkIds))bookmarkIds=[...new Set<string>(p.bookmarkIds.filter((id:string)=>items.some(i=>i.id===id)))];}catch{console.warn('Invalid history');}
 try {const remote=await fetchReports(email); const ids=new Set(remote.map(i=>i.id)); items=[...remote,...items.filter(i=>!ids.has(i.id)&&!i.researchStatus)];} catch {console.warn('Server history unavailable; using local cache');}
 store.dispatch(restoreHistory({items,bookmarkIds}));
 const chatRaw=await storage.getItem(chatKey(email));
 let chat:ReturnType<typeof store.getState>['chat']={messages:[],feedback:{}};
 if(chatRaw)try{const p=JSON.parse(chatRaw);if(Array.isArray(p.messages))chat.messages=p.messages.filter((m: import('./chatService').Message)=>m && typeof m.id==='string'&&typeof m.conversationId==='string'&&typeof m.text==='string'&&typeof m.ts==='number'&&['user','assistant'].includes(m.role));if(p.feedback&&typeof p.feedback==='object'&&!Array.isArray(p.feedback))chat.feedback=p.feedback;}catch{console.warn('Invalid chat data');}
 chat.messages=chat.messages.map(m=>({...m,conversationId:items.some(i=>i.id===m.conversationId)?m.conversationId:items.some(i=>i.id===m.resultId)?m.resultId!:'general'}));
 store.dispatch(restoreChat(chat));
}
export function startPersistence(){
 let prev=store.getState();
 return store.subscribe(()=>{const next=store.getState(); const old=prev; prev=next;
 if(!next.auth.hydrated)return;
 const {theme,language,notifications,city,autoVerify}=next.settings;
 if(theme!==old.settings.theme||language!==old.settings.language||notifications!==old.settings.notifications||city!==old.settings.city||autoVerify!==old.settings.autoVerify)enqueue(async()=>{const storage=await getStorage();await storage.setItem(PREF,JSON.stringify({theme,language,notifications,city,autoVerify}));});
 const email=next.auth.user?.email;
 if(email && email===old.auth.user?.email && next.chat!==old.chat){const chat=next.chat;enqueue(async()=>{const storage=await getStorage();await storage.setItem(chatKey(email),JSON.stringify(chat));});}
 if(email && email===old.auth.user?.email && (next.history.items!==old.history.items||next.history.bookmarkIds!==old.history.bookmarkIds)){
 const {items,bookmarkIds}=next.history; enqueue(async()=>{const storage=await getStorage();await storage.setItem(historyKey(email),JSON.stringify({items,bookmarkIds}));});}
 });
}
