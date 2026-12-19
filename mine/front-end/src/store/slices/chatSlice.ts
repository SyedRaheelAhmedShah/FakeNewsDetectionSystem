import {createSlice,PayloadAction} from '@reduxjs/toolkit';
import type {Message} from '../../services/chatService';
import {deleteScan,clearHistory} from './historySlice';
import {logout} from './authSlice';
const initialState:{messages:Message[];feedback:Record<string,{helpful:boolean;comment:string}>}={messages:[],feedback:{}};
const slice=createSlice({name:'chat',initialState,reducers:{restoreChat:(_s,a:PayloadAction<typeof initialState>)=>a.payload,appendMessages(s,a:PayloadAction<Message[]>){s.messages.push(...a.payload);},clearChat(s,a:PayloadAction<string|undefined>){s.messages=s.messages.filter(m=>m.conversationId!==(a.payload??'general'));},saveFeedback(s,a:PayloadAction<{id:string;helpful:boolean;comment:string}>){s.feedback[a.payload.id]={helpful:a.payload.helpful,comment:a.payload.comment};}},extraReducers:b=>b.addCase(logout,()=>initialState).addCase(deleteScan,(s,a)=>{s.messages=s.messages.filter(m=>m.conversationId!==a.payload&&m.resultId!==a.payload);delete s.feedback[a.payload];}).addCase(clearHistory,()=>initialState)});
export const {restoreChat,appendMessages,clearChat,saveFeedback}=slice.actions;
export default slice.reducer;
