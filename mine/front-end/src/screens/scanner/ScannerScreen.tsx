import React,{useEffect,useRef,useState} from 'react';
import {TextInput,StyleSheet} from 'react-native';
import {useNavigation,useRoute,RouteProp} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {RootParamList,MainTabParamList} from '../../navigation/types';
import {Screen,Body,Btn,Pill,PillRow} from '../../components/common/ui';
import AttachmentPicker from '../../components/common/AttachmentPicker';
import {Notice,SectionCard} from '../../components/common/sections';
import {appConfig} from '../../config/app';
import {useTheme,tokens} from '../../theme';
import {useAppDispatch,useAppSelector} from '../../store/hooks';
import {addScan} from '../../store/slices/historySlice';
import {submitClaim} from '../../services/submissionService';
import type {PickedFile} from '../../types';
export default function ScannerScreen(){
 const {c}=useTheme();const nav=useNavigation<NativeStackNavigationProp<RootParamList>>();const route=useRoute<RouteProp<MainTabParamList,'Scanner'>>();const dispatch=useAppDispatch();const {weights,autoVerify}=useAppSelector(s=>s.settings);
 const [draft,setDraft]=useState('');const [category,setCategory]=useState<string>('All');const [file,setFile]=useState<PickedFile>();const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const consumed=useRef<number|undefined>(undefined);
 const run=async(text:string,attachment?:PickedFile)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const result=await submitClaim(text,weights,category,attachment);dispatch(addScan(result));setDraft('');setFile(undefined);nav.navigate('ScanResult',{resultId:result.id});}catch(e){setError(e instanceof Error?e.message:'Unable to submit.');}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{if(route.params?.claim && consumed.current!==route.params.requestId){consumed.current=route.params.requestId;const claim=route.params.claim;setDraft(claim);if(autoVerify)void run(claim);}},[route.params]);
 return <Screen><SectionCard title="Verify a claim"><PillRow>{appConfig.categories.map(v=><Pill key={v} label={v} selected={category===v} onPress={()=>setCategory(v)}/>)}</PillRow><TextInput multiline editable={!busy} value={draft} onChangeText={setDraft} maxLength={appConfig.limits.claim} placeholder="Enter a claim or URL" placeholderTextColor={c.muted} style={[styles.input,{color:c.text,backgroundColor:c.soft,borderColor:c.line}]}/><Body muted>{draft.length} / {appConfig.limits.claim}</Body><AttachmentPicker file={file} onChange={setFile} disabled={busy}/>{file||/^https?:\/\//i.test(draft.trim())?<Notice tone="warning" message="Links and files are only recorded for now. Their contents are not analyzed."/>:null}{error?<Notice tone="error" message={error}/>:null}<Btn title="Verify Now" loading={busy} disabled={!draft.trim()&&!file} onPress={()=>run(draft,file)}/><Btn title="Clear" variant="ghost" disabled={busy} onPress={()=>{setDraft('');setFile(undefined);setError('');}}/></SectionCard></Screen>;
}
const styles=StyleSheet.create({input:{minHeight:tokens.touch*4,borderWidth:1,borderRadius:tokens.radius.md,padding:tokens.spacing.md,fontSize:tokens.type.body,textAlignVertical:'top'}});
