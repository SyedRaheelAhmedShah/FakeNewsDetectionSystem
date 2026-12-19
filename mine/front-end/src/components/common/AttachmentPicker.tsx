import React from 'react';
import {Alert} from 'react-native';
import {Btn,Body} from './ui';
import {pickDocument,pickImageOrVideo} from '../../services/pickerService';
import {validateFile} from '../../services/submissionService';
import type {PickedFile} from '../../types';
export default function AttachmentPicker({file,onChange,disabled}:{file?:PickedFile;onChange:(f:PickedFile|undefined)=>void;disabled?:boolean}){
 const pick=async(kind:'document'|'photo'|'video')=>{try{const f=await(kind==='document'?pickDocument():pickImageOrVideo(kind));if(f)onChange(validateFile(f));}catch(e){Alert.alert('File selection failed',e instanceof Error?e.message:'Please retry.');}};
 return <>{file?<><Body>{file.name}</Body><Btn title="Remove attachment" variant="ghost" disabled={disabled} onPress={()=>onChange(undefined)}/></>:<Btn title="Attach file" variant="secondary" disabled={disabled} onPress={()=>pick('document')}/>}<Body muted>File selection only. Content analysis is not connected.</Body></>;
}
