import type {Analysis} from '../types';
export interface Message {id:string; conversationId:string; role:'user'|'assistant'; text:string; ts:number; resultId?:string}
export interface Reply {text:string; resultId?:string}
const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function retrieveReply(question:string, results:Analysis[], messages:Message[]):Reply {
 const q=normalize(question); if(!q)return {text:'Enter a question.'};
 const explicit=results.filter(r=>question.includes(r.id)|| (normalize(r.text).length>0 && q.includes(normalize(r.text))));
 const words=q.split(' ').filter(w=>w.length>3 && !['what','that','news','about','this','previous','result','marked','tell','explain','misleading','verified','false'].includes(w));
 const ranked=results.map(r=>({r,score:words.filter(w=>normalize(r.text).split(' ').includes(w)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 let matches=explicit.length?explicit:ranked.filter(x=>x.score===ranked[0]?.score).map(x=>x.r);
 if(!matches.length && /\b(that|previous|it|this|last)\b/.test(q)){const last=[...messages].reverse().find(m=>m.resultId); if(last)matches=results.filter(r=>r.id===last.resultId); else if(results.length===1)matches=results; else if(results.length>1)matches=results;}
 if(matches.length>1)return {text:'Which saved claim do you mean? Enter its result ID:\n'+matches.slice(0,8).map(r=>`${r.id}: ${r.text.slice(0,100)}`).join('\n')};
 const r=matches[0]; if(!r)return {text:'No matching local verification found. Scan a claim first or enter its result ID. Live AI is not connected.'};
 return {resultId:r.id,text:`Local record • ${new Date(r.ts).toLocaleString()}\n${r.verdict}: ${r.explanation}\nClaim: ${r.text}\nSources: ${r.sources.length?r.sources.map(s=>s.title+' — '+s.url).join('\n'):'No evidence available.'}\nThis is a retrieved record, not a new fact-check.`};
}
