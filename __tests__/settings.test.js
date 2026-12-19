import React from 'react';
import { act, create } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { Switch } from 'react-native';
import { store } from '../front-end/src/store';
import { ProfileScreen } from '../front-end/src/screens/settings/SettingsScreens';
import { loginSuccess, hydrationFinished } from '../front-end/src/store/slices/authSlice';
import { setNotifications, setNotificationPref, DEFAULT_NOTIFICATION_PREFS, restorePreferences } from '../front-end/src/store/slices/settingsSlice';
import { startPersistence, loadPreferences, flushPersistence, parseNotificationPrefs } from '../front-end/src/services/localPersistence';
import { getStorage } from '../front-end/src/services/sessionStorage';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-permissions', () => { throw new Error('Missing native permissions module'); });
jest.mock('react-native-device-info', () => { throw new Error('Missing native device module'); });
jest.mock('../front-end/src/services/sessionStorage', () => ({
  getStorage: jest.fn(),
  saveSession: jest.fn(),
  clearSession: jest.fn(),
}));
jest.mock('../front-end/src/services/reportDatabase', () => ({ fetchReports: jest.fn(async () => []) }));

// Render every section without depending on device screen measurements.
jest.mock('react-native/Libraries/Lists/SectionList', () => {
  const React = require('react');
  return { __esModule: true, default: function MockSectionList(props) {
    return React.createElement(React.Fragment, null,
      props.ListHeaderComponent,
      ...props.sections.map(section => React.createElement(React.Fragment, { key: section.key },
        props.renderSectionHeader({ section }),
        ...section.data.map(item => props.renderItem({ item }))
      )),
      props.ListFooterComponent,
    );
  } };
});

let data;
beforeEach(() => {
  data = new Map();
  getStorage.mockResolvedValue({
    setItem: async (key, value) => { data.set(key, value); },
    getItem: async key => data.get(key) ?? null,
    removeItem: async key => { data.delete(key); },
  });
  store.dispatch(restorePreferences({ theme: 'light', language: 'en', notifications: false, city: 'All', autoVerify: false, notificationPrefs: DEFAULT_NOTIFICATION_PREFS }));
  store.dispatch(loginSuccess({ name: 'Test User', email: 'test@example.com', role: 'user' }));
  store.dispatch(hydrationFinished());
});

test('notification preferences survive a save and reload, including paused choices', async () => {
  const stop = startPersistence();
  try {
    store.dispatch(setNotificationPref({ key: 'productUpdates', value: true }));
    store.dispatch(setNotificationPref({ key: 'accountSecurity', value: false }));
    store.dispatch(setNotifications(false));
    await flushPersistence();
    // Stop listening before hydration, just like a new application instance.
    stop();
    store.dispatch(restorePreferences({ theme: 'light', language: 'en', notifications: true, city: 'All', autoVerify: false, notificationPrefs: DEFAULT_NOTIFICATION_PREFS }));
    await loadPreferences();
    expect(store.getState().settings.notifications).toBe(false);
    expect(store.getState().settings.notificationPrefs.productUpdates).toBe(true);
    expect(store.getState().settings.notificationPrefs.accountSecurity).toBe(false);
  } finally { stop(); }
});

test('older or invalid saved preferences receive safe defaults', () => {
  expect(parseNotificationPrefs(undefined)).toEqual(DEFAULT_NOTIFICATION_PREFS);
  expect(parseNotificationPrefs({ productUpdates: true, verificationCompleted: 'false', bogus: true })).toEqual({ ...DEFAULT_NOTIFICATION_PREFS, productUpdates: true });
});

test('profile renders even when optional native modules are unavailable', async () => {
  let tree;
  await act(async () => { tree = create(<Provider store={store}><ProfileScreen /></Provider>); });
  const switches = tree.root.findAllByType(Switch);
  expect(switches.length).toBe(6);
  expect(switches[1].props.disabled).toBe(true);
  await act(async () => { switches[0].props.onValueChange(false); });
  expect(store.getState().settings.notifications).toBe(true);
  await act(async () => { tree.root.findAllByType(Switch)[1].props.onValueChange(false); });
  expect(store.getState().settings.notificationPrefs.verificationCompleted).toBe(false);
  await act(async () => { tree.unmount(); });
});

test('drafts, filters, downloaded reports and bookmarks survive rehydration and remain per account', async () => {
  const { logout } = require('../front-end/src/store/slices/authSlice');
  const { addScan, toggleBookmark, setDraft, setCategory, setHistoryFilter } = require('../front-end/src/store/slices/historySlice');
  const { setChatDraft, draftKey } = require('../front-end/src/store/slices/chatSlice');
  const { loadHistory, clearStoredHistory } = require('../front-end/src/services/localPersistence');
  const { fetchReports } = require('../front-end/src/services/reportDatabase');
  const report = { id: 'report-1', text: 'Test claim', ts: 123, score: 50, verdict: 'Unverified', confidence: 42, status: 'verified', explanation: 'Sample', phrases: [], sources: [], signals: { source: 0, factdb: 0, linguistic: 0, clickbait: 0 }, researchStatus: { web: 'complete', factcheck: 'complete' } };
  const stop = startPersistence();
  try {
    store.dispatch(addScan(report));
    store.dispatch(toggleBookmark(report.id));
    store.dispatch(setDraft('unfinished claim'));
    store.dispatch(setCategory('Politics'));
    store.dispatch(setHistoryFilter('Saved'));
    store.dispatch(setChatDraft({ conversationId: report.id, text: 'unfinished question' }));
    await flushPersistence();
    store.dispatch(logout());
    fetchReports.mockRejectedValueOnce(new Error('offline'));
    await loadHistory('test@example.com');
    expect(store.getState().history.items).toEqual([report]);
    expect(store.getState().history.bookmarkIds).toEqual([report.id]);
    expect(store.getState().history.draft).toBe('unfinished claim');
    expect(store.getState().history.category).toBe('Politics');
    expect(store.getState().history.filter).toBe('Saved');
    expect(store.getState().chat.drafts[draftKey(report.id)]).toBe('unfinished question');
    await loadHistory('other@example.com');
    expect(store.getState().history.items).toEqual([]);
    expect(store.getState().history.draft).toBe('');
    expect(store.getState().chat.drafts).toEqual({});
    await clearStoredHistory('test@example.com');
    expect([...data.keys()].filter(key => key.includes('test%40example.com'))).toEqual([]);
  } finally { stop(); }
});

test('downloaded reports are cached at the initial login and remote-only bookmarks restore', async () => {
  const { logout } = require('../front-end/src/store/slices/authSlice');
  const { fetchReports } = require('../front-end/src/services/reportDatabase');
  const { loadHistory } = require('../front-end/src/services/localPersistence');
  const remote = { id: 'remote-1', text: 'From server', ts: 123, score: 0, verdict: 'Unverified', confidence: null, status: 'classified', explanation: 'Sample', phrases: [], sources: [], signals: { source: 0, factdb: 0, linguistic: 0, clickbait: 0 } };
  const email = 'remote@example.com';
  const key = '@vericheck/history/v1/remote%40example.com';
  data.set(key, JSON.stringify({ items: [], bookmarkIds: [remote.id] }));
  store.dispatch(logout());
  fetchReports.mockResolvedValueOnce([remote]);
  const stop = startPersistence();
  try {
    await loadHistory(email);
    store.dispatch(loginSuccess({ name: 'Remote', email, role: 'user' }));
    await flushPersistence();
    expect(JSON.parse(data.get(key))).toEqual({ items: [remote], bookmarkIds: [remote.id] });
  } finally { stop(); }
});
