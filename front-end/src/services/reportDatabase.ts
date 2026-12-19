import {USE_MOCK} from '../config';
import {api} from './api';
import {getStorage} from './sessionStorage';
import {store} from '../store';
import type {Analysis} from '../types';
let pending: Promise<string> | undefined;
let pendingEmail: string | undefined;
export async function reportToken(email = store.getState().auth.user?.email): Promise<string> {
  if (!email) throw new Error('Sign in before verifying.');
  if (pending && pendingEmail === email) return pending;
  pendingEmail=email;
  const task=(async()=>{
    const storage=await getStorage();
    const key='@vericheck/report-token/'+encodeURIComponent(email.toLowerCase());
    const existing=await storage.getItem(key); if(existing)return existing;
    const {data}=await api.post<{token:string}>('/api/v1/session');
    if(!/^[a-f0-9]{64}$/.test(data.token))throw new Error('Invalid report session.');
    await storage.setItem(key,data.token);return data.token;
  })();
  pending=task;
  try{return await task;}finally{if(pending===task){pending=undefined;pendingEmail=undefined;}}
}
export async function reportHeaders(email?:string){return USE_MOCK ? {'X-Report-Token':await reportToken(email)} : {};}
export async function fetchReports(email:string){
  const headers=await reportHeaders(email);const all:Analysis[]=[];
  for(let offset=0;offset<10000;offset+=100){const {data}=await api.get<Analysis[]>('/api/v1/history',{headers,params:{offset,limit:100}});all.push(...data);if(data.length<100)break;}
  return all;
}
export async function removeReport(id?:string){await api.delete(id?'/api/v1/history/'+encodeURIComponent(id):'/api/v1/history',{headers:await reportHeaders()});}
