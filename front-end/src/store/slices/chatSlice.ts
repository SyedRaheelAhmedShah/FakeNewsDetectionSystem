import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Message } from '../../services/chatService';
import { deleteScan, clearHistory } from './historySlice';
import { logout } from './authSlice';

type ChatState = {
  messages: Message[];
  feedback: Record<string, { helpful: boolean; comment: string }>;
  drafts: Record<string, string>;
};
const initialState: ChatState = { messages: [], feedback: {}, drafts: {} };
export const draftKey = (conversationId: string) => 'thread:' + conversationId;

const slice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    restoreChat(_s, a: PayloadAction<Omit<ChatState, 'drafts'> & Partial<Pick<ChatState, 'drafts'>>>) {
      return { ...initialState, ...a.payload };
    },
    appendMessages(s, a: PayloadAction<Message[]>) { s.messages.push(...a.payload); },
    setChatDraft(s, a: PayloadAction<{ conversationId: string; text: string }>) {
      const key = draftKey(a.payload.conversationId);
      if (a.payload.text) s.drafts[key] = a.payload.text;
      else delete s.drafts[key];
    },
    clearChat(s, a: PayloadAction<string | undefined>) {
      const id = a.payload ?? 'general';
      s.messages = s.messages.filter(m => m.conversationId !== id);
      delete s.drafts[draftKey(id)];
    },
    saveFeedback(s, a: PayloadAction<{ id: string; helpful: boolean; comment: string }>) {
      s.feedback[a.payload.id] = { helpful: a.payload.helpful, comment: a.payload.comment };
    },
  },
  extraReducers: b => b
    .addCase(logout, () => initialState)
    .addCase(deleteScan, (s, a) => {
      s.messages = s.messages.filter(m => m.conversationId !== a.payload && m.resultId !== a.payload);
      delete s.feedback[a.payload];
      delete s.drafts[draftKey(a.payload)];
    })
    .addCase(clearHistory, () => initialState),
});
export const { restoreChat, appendMessages, setChatDraft, clearChat, saveFeedback } = slice.actions;
export default slice.reducer;
