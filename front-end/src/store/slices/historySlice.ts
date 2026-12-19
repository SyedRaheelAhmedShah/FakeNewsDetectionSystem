import { logout } from './authSlice';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Analysis } from '../../types/index';

export const HISTORY_FILTERS = ['All', 'Verified', 'Misleading', 'Likely False', 'Unverified', 'Saved'] as const;
export type HistoryFilter = typeof HISTORY_FILTERS[number];

interface ScansState {
  items: Analysis[];
  bookmarkIds: string[];
  currentId: string | null; // analysis shown in the Scanner result view
  draft: string;
  category: string;
  filter: HistoryFilter;
  pending: string | null; // text queued to be analysed when Scanner opens (Trending → "Test in Scanner")
}


const initialState: ScansState = { items: [], bookmarkIds: [], currentId: null, draft: '', category: 'All', filter: 'All', pending: null };

const slice = createSlice({
  name: 'history',
  initialState,
  extraReducers: builder => builder.addCase(logout, () => initialState),
  reducers: {
    restoreHistory(_s, a: PayloadAction<{items: Analysis[]; bookmarkIds: string[]; draft?: string; category?: string; filter?: HistoryFilter}>) { return { ...initialState, ...a.payload }; },
    deleteScan(s, a: PayloadAction<string>) { s.items = s.items.filter(i=>i.id!==a.payload); s.bookmarkIds = s.bookmarkIds.filter(i=>i!==a.payload); },
    clearHistory(s) { s.items=[]; s.bookmarkIds=[]; s.currentId=null; },
    setCategory(s, a: PayloadAction<string>) { s.category = a.payload; },
    setHistoryFilter(s, a: PayloadAction<HistoryFilter>) { s.filter = a.payload; },
    setDraft(s, a: PayloadAction<string>) { s.draft = a.payload; },
    addScan(s, a: PayloadAction<Analysis>) { if (!s.items.some(i => i.id === a.payload.id)) s.items.unshift(a.payload); s.currentId = a.payload.id; },
    openScan(s, a: PayloadAction<string>) { s.currentId = a.payload; },
    closeResult(s) { s.currentId = null; },
    toggleBookmark(s, a: PayloadAction<string>) {
      if (!s.items.some(i=>i.id===a.payload)) return;
      s.bookmarkIds = s.bookmarkIds.includes(a.payload) ? s.bookmarkIds.filter(i => i !== a.payload) : [a.payload, ...s.bookmarkIds];
    },
    queueScan(s, a: PayloadAction<string>) { s.pending = a.payload; s.draft = a.payload; s.currentId = null; },
    clearPending(s) { s.pending = null; },
  },
});
export const { restoreHistory, deleteScan, clearHistory, setDraft, setCategory, setHistoryFilter, addScan, openScan, closeResult, toggleBookmark, queueScan, clearPending } = slice.actions;
export default slice.reducer;
