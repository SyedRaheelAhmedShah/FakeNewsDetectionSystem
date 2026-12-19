import {appConfig} from '../config/app';
import {verifyText,demoAnalysis} from './verificationService';
import type {Analysis,PickedFile,Weights} from '../types';
export function validateFile(file:PickedFile){
 if (!file.name || !file.uri || typeof file.size !== 'number' || !Number.isFinite(file.size) || file.size<=0 || file.size>appConfig.limits.fileBytes) throw new Error('Select a non-empty file with a known size up to 25 MB.');
 if (!/\.(jpg|jpeg|png|webp|heic|gif|mp4|mov|webm|pdf|doc|docx|txt|rtf)$/i.test(file.name)) throw new Error('Unsupported file format.');
 return {...file,size:file.size};
}
export async function submitClaim(text:string,weights:Weights,category:string,file?:PickedFile):Promise<Analysis>{
 const attachment=file?validateFile(file):undefined;
 const unsupported=!!attachment || /^https?:\/\//i.test(text.trim());
 const result=unsupported?demoAnalysis(text.trim() || (attachment?.name ?? '')):await verifyText(text.trim(),weights);
 if(attachment || /^https?:\/\//i.test(text.trim())) return {...result,status:'insufficient-evidence',category,attachment:attachment?{name:attachment.name,type:attachment.type,size:attachment.size}:undefined,phrases:[],signals:{source:0,factdb:0,linguistic:0,clickbait:0},explanation:attachment?'File selected locally. Its contents were not read or uploaded; authenticity analysis requires a backend.':'URL recorded locally. The page was not fetched or verified; evidence retrieval requires a backend.'};
 return {...result,category};
}
