import { store } from '../../store';
import React,{useCallback,useEffect,useRef,useState} from 'react';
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
import {addScan,setDraft,setCategory} from '../../store/slices/historySlice';
import {submitClaim} from '../../services/submissionService';
import type {PickedFile} from '../../types';
export default function ScannerScreen(){
 const {c}=useTheme();const nav=useNavigation<NativeStackNavigationProp<RootParamList>>();const route=useRoute<RouteProp<MainTabParamList,'Scanner'>>();const dispatch=useAppDispatch();const {weights,autoVerify}=useAppSelector(s=>s.settings);
 const {draft,category}=useAppSelector(s=>s.history);const [file,setFile]=useState<PickedFile>();const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const consumed=useRef<number|string|null>(null);
 const run=useCallback(async(text:string,attachment?:PickedFile)=>{if(lock.current)return;lock.current=true;setBusy(true);const generation=store.getState().auth.sessionGeneration;setError('');try{const result=await submitClaim(text,weights,category,attachment);if(store.getState().auth.sessionGeneration!==generation)return;dispatch(addScan(result));dispatch(setDraft(''));setFile(undefined);nav.navigate('ScanResult',{resultId:result.id});}catch(e){setError(e instanceof Error?e.message:'Unable to submit.');}finally{lock.current=false;setBusy(false);}},[weights,category,dispatch,nav]);
 useEffect(()=>{if(route.params?.claim && consumed.current!==(route.params.requestId??route.params.claim)){consumed.current=route.params.requestId??route.params.claim;const claim=route.params.claim;dispatch(setDraft(claim));if(autoVerify)void run(claim);}},[route.params,autoVerify,run,dispatch]);
 return <Screen><SectionCard title="Verify a claim"><PillRow>{appConfig.categories.map(v=><Pill key={v} label={v} selected={category===v} onPress={()=>dispatch(setCategory(v))}/>)}</PillRow><TextInput multiline editable={!busy} value={draft} onChangeText={text=>dispatch(setDraft(text))} maxLength={appConfig.limits.claim} placeholder="Enter a claim or URL" placeholderTextColor={c.muted} style={[styles.input,{color:c.text,backgroundColor:c.soft,borderColor:c.line}]}/><Body muted>Draft text is saved on this device.</Body><Body muted>{draft.length} / {appConfig.limits.claim}</Body><AttachmentPicker file={file} onChange={setFile} disabled={busy}/>{file||/^https?:\/\//i.test(draft.trim())?<Notice tone="warning" message="Links and files are only recorded for now. Their contents are not analyzed."/>:null}{error?<Notice tone="error" message={error}/>:null}<Btn title="Verify Now" loading={busy} disabled={!draft.trim()&&!file} onPress={()=>run(draft,file)}/><Btn title="Clear" variant="ghost" disabled={busy} onPress={()=>{dispatch(setDraft(''));setFile(undefined);setError('');}}/></SectionCard></Screen>;
}
const styles=StyleSheet.create({input:{minHeight:tokens.touch*4,borderWidth:1,borderRadius:tokens.radius.md,padding:tokens.spacing.md,fontSize:tokens.type.body,textAlignVertical:'top'}});
