import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootParamList } from '../../navigation/types';
import { useAppSelector } from '../../store/hooks';
import { Screen, Body, Btn } from '../../components/common/ui';
import ResultView from './ResultView';
export default function ScanResultScreen({route,navigation}: NativeStackScreenProps<RootParamList,'ScanResult'>) {
 const result = useAppSelector(s=>s.history.items.find(i=>i.id===route.params.resultId));
 return result ? <ResultView a={result} onBack={()=>navigation.goBack()} onDiscuss={()=>navigation.navigate('ResultChat',{resultId:result.id})}/> : <Screen><Body>Result unavailable.</Body><Btn title="Back" onPress={()=>navigation.goBack()}/></Screen>;
}
