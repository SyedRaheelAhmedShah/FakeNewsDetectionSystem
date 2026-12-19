import { store } from '../../store';
import { appConfig } from '../../config/app';
import { dimension } from '../../theme/tokens';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {RootParamList} from '../../navigation/types';
import AttachmentPicker from '../../components/common/AttachmentPicker';
import type {PickedFile} from '../../types';
import {submitClaim} from '../../services/submissionService';
import {addScan} from '../../store/slices/historySlice';
import React,{useState,useRef} from 'react';
import {FlatList,View,TextInput,StyleSheet,Alert} from 'react-native';
import {Body,Btn,Card} from '../../components/common/ui';
import {useAppDispatch,useAppSelector} from '../../store/hooks';
import {appendMessages,clearChat,setChatDraft,draftKey} from '../../store/slices/chatSlice';
import {retrieveReply,Message} from '../../services/chatService';
import {useTheme,tokens} from '../../theme';
import {USE_MOCK} from '../../config';
let sequence=0;
export default function ChatScreen(){return <Conversation/>;}
export function ResultChatScreen({route}:NativeStackScreenProps<RootParamList,'ResultChat'>){return <Conversation resultId={route.params.resultId}/>;}
function Conversation({resultId}:{resultId?:string}){
 const nav=useNavigation<NativeStackNavigationProp<RootParamList>>();const {c}=useTheme(); const dispatch=useAppDispatch(); const allMessages=useAppSelector(s=>s.chat.messages); const conversationId=resultId??'general'; const messages=allMessages.filter(m=>m.conversationId===conversationId); const weights=useAppSelector(s=>s.settings.weights); const [file,setFile]=useState<PickedFile>(); const results=useAppSelector(s=>s.history.items);
 const sending=useRef(false);
 const draft=useAppSelector(s=>s.chat.drafts[draftKey(conversationId)]??''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
 const send=async()=>{const text=draft.trim();if((!text&&!file)||sending.current||!USE_MOCK)return;sending.current=true;setBusy(true);const generation=store.getState().auth.sessionGeneration;setError('');try{const created=file?await submitClaim(text,weights,'All',file):undefined;if(store.getState().auth.sessionGeneration!==generation)return;if(created)dispatch(addScan(created));const target=created??results.find(r=>r.id===resultId);const reply=retrieveReply(target?target.id:text,created?[created]:target?[target]:results,messages);const ts=Date.now();const id=`${ts}-${++sequence}`;const thread=created?.id??resultId??reply.resultId??conversationId;const pair:Message[]=[{id:id+'-u',conversationId:thread,role:'user',text:text||file?.name||'',ts,resultId:created?.id??resultId??reply.resultId},{id:id+'-a',conversationId:thread,role:'assistant',text:reply.text,ts,resultId:reply.resultId}];dispatch(appendMessages(pair));dispatch(setChatDraft({conversationId,text:''}));setFile(undefined);if(thread!==conversationId)nav.navigate('ResultChat',{resultId:thread});}catch{setError('Could not retrieve the record. Retry.');}finally{sending.current=false;setBusy(false);}};
 return <View style={[styles.root,{backgroundColor:c.bg}]}><Body>Local demo assistant — no live AI or new verification.</Body><Btn title="Clear conversation" variant="ghost" onPress={()=>Alert.alert('Clear conversation?','Local messages and draft will be removed.',[{text:'Cancel'},{text:'Clear',onPress:()=>dispatch(clearChat(conversationId))}])}/><FlatList data={messages} initialNumToRender={12} windowSize={7} keyExtractor={m=>m.id} renderItem={({item})=><Card style={styles.message}><Body muted>{item.role==='user'?'You':'Local assistant'}</Body><Body>{item.text}</Body></Card>} ListEmptyComponent={<Body muted>Ask about a saved claim or enter its result ID.</Body>} keyboardShouldPersistTaps="handled"/><AttachmentPicker file={file} onChange={setFile} disabled={busy}/><TextInput accessibilityLabel="Chat question" value={draft} onChangeText={text=>dispatch(setChatDraft({conversationId,text}))} editable={!busy} maxLength={appConfig.limits.chat} multiline placeholder="Ask about a saved claim" placeholderTextColor={c.muted} style={[styles.input,{color:c.text,borderColor:c.line,backgroundColor:c.surf}]}/>{error?<Body>{error}</Body>:null}<Btn title={error?'Retry':'Send'} loading={busy} disabled={!USE_MOCK||(!draft.trim()&&!file)} onPress={send}/></View>;
}
const styles=StyleSheet.create({root:{flex:1,padding:tokens.spacing.md,gap:tokens.spacing.sm},message:{marginBottom:tokens.spacing.sm},input:{borderWidth:1,borderRadius:tokens.radius.md,padding:tokens.spacing.md,minHeight:dimension(48),maxHeight:dimension(120)}});
