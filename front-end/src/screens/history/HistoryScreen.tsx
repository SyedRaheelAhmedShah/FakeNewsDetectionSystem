import React,{useMemo,useState} from 'react';
import {Alert,FlatList,View,TouchableOpacity,TextInput,Modal,StyleSheet} from 'react-native';
import {MoreVertical,Trash2} from 'lucide-react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {RootParamList} from '../../navigation/types';
import {Body,Btn,Card} from '../../components/common/ui';
import {useTheme,verdictColor,tokens} from '../../theme';
import {useAppDispatch,useAppSelector} from '../../store/hooks';
import {removeReport} from '../../services/reportDatabase';
import {deleteScan,clearHistory,HISTORY_FILTERS,setHistoryFilter} from '../../store/slices/historySlice';
import {useResponsive} from '../../utils/responsive';

export default function HistoryScreen(){
 const {c}=useTheme();const {contentMaxWidth}=useResponsive();const nav=useNavigation<NativeStackNavigationProp<RootParamList>>();const dispatch=useAppDispatch();const {items,bookmarkIds,filter}=useAppSelector(s=>s.history);const messages=useAppSelector(s=>s.chat.messages);const [query,setQuery]=useState('');const [menu,setMenu]=useState(false);
 const list=useMemo(()=>items.filter(i=>(filter==='All'||(filter==='Saved'?bookmarkIds.includes(i.id):i.verdict===filter))&&[i.text,i.attachment?.name??'',...messages.filter(m=>m.conversationId===i.id||m.resultId===i.id).map(m=>m.text)].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[items,bookmarkIds,filter,query,messages]);
 const remove=async(id?:string)=>{try{await removeReport(id);if(id)dispatch(deleteScan(id));else dispatch(clearHistory());}catch{Alert.alert('Delete failed','Connect to the backend and retry.');}};
 const confirm=(action:()=>void)=>Alert.alert('Delete history?','Related discussions will also be deleted.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:action}]);
 return <View style={{flex:1,backgroundColor:c.bg}}><View style={styles.toolbar}><TextInput value={query} onChangeText={setQuery} placeholder="Search reports and conversations" placeholderTextColor={c.muted} style={[styles.search,{color:c.text,borderColor:c.line}]}/><TouchableOpacity accessibilityLabel="History filters" onPress={()=>setMenu(true)} style={styles.touch}><MoreVertical color={c.text}/></TouchableOpacity></View><Body muted>Filter: {filter}</Body><Modal visible={menu} transparent onRequestClose={()=>setMenu(false)}><View style={[styles.modal,{backgroundColor:c.bg}]}><Card>{HISTORY_FILTERS.map(f=><Btn key={f} title={f} variant="ghost" onPress={()=>{dispatch(setHistoryFilter(f));setMenu(false);}}/>)}<Btn title="Clear all" variant="danger" onPress={()=>{setMenu(false);confirm(()=>{void remove();});}}/><Btn title="Close" onPress={()=>setMenu(false)}/></Card></View></Modal><FlatList data={list} keyExtractor={i=>i.id} contentContainerStyle={{width:'100%',maxWidth:contentMaxWidth,alignSelf:'center',padding:tokens.spacing.sm}} ListEmptyComponent={<Body muted>No matching reports.</Body>} renderItem={({item})=><View style={[styles.row,{borderColor:c.line}]}><TouchableOpacity style={{flex:1}} accessibilityRole="button" onPress={()=>nav.navigate('ScanResult',{resultId:item.id})}><Body numberOfLines={1}>{item.attachment?.name??item.text}</Body><Body style={{color:verdictColor(c,item.verdict)}}>{item.verdict} · {new Date(item.ts).toLocaleDateString()}</Body></TouchableOpacity><TouchableOpacity style={styles.touch} accessibilityLabel="Delete report" onPress={()=>confirm(()=>{void remove(item.id);})}><Trash2 color={c.bad} size={20}/></TouchableOpacity></View>}/></View>;
}
const styles=StyleSheet.create({toolbar:{flexDirection:'row',alignItems:'center',padding:tokens.spacing.sm,gap:tokens.spacing.sm},search:{flex:1,borderWidth:1,borderRadius:tokens.radius.md,padding:tokens.spacing.sm,minHeight:tokens.touch},touch:{minWidth:tokens.touch,minHeight:tokens.touch,alignItems:'center',justifyContent:'center'},row:{flexDirection:'row',alignItems:'center',borderBottomWidth:StyleSheet.hairlineWidth,padding:tokens.spacing.sm},modal:{flex:1,justifyContent:'center',padding:tokens.spacing.md}});
