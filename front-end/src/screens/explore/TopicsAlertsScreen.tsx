/**
 * Topics & alerts — follow subjects/areas, read the alerts inbox.
 *
 * Following works today and offline: choices persist on-device in
 * AsyncStorage ('@vericheck/followed-topics/v1') and sync to the backend
 * best-effort (followTopic) once that endpoint exists. The alerts inbox is
 * backend-fed, so until then it shows an explicit pending/empty state —
 * no alerts are ever fabricated locally.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
  Bell, BellRing, CheckCheck, ChevronRight, Hash, MapPin, Megaphone,
  MessageCircle, RefreshCw, Search, Settings as SettingsIcon, Siren, Tags,
} from 'lucide-react-native';
import {
  Banner, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, Pill, PillRow,
  Row, Screen, SegmentedControl,
} from '../../components/common/ui';
import { errorMessage, formatDateTime, relativeTime } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import {
  DEFAULT_TOPICS, followTopic, getAlerts, getTopics, markAlertRead,
} from '../../services/featuresApi';
import { isBackendPendingError } from '../../services/discuss';
import { AREA_PRESETS } from '../../services/location';
import type { AlertItem, AlertKind, Topic } from '../../types/features';

const FOLLOWED_KEY = '@vericheck/followed-topics/v1';

type Tab = 'topics' | 'alerts';
type LoadState = 'loading' | 'live' | 'pending' | 'error';

const ALERT_ICONS: Record<AlertKind, typeof Bell> = {
  topic: Hash,
  area: MapPin,
  'report-update': RefreshCw,
  community: MessageCircle,
  system: Megaphone,
};

async function loadFollowedIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(FOLLOWED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

export default function TopicsAlertsScreen() {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const user = useAppSelector(s => s.auth.user);
  const followedReportIds = useAppSelector(s => s.settings.followedReportIds);
  const displayName = user?.name ?? 'VeriCheck user';

  const [tab, setTab] = useState<Tab>(route?.name === 'Alerts' ? 'alerts' : 'topics');
  const [topics, setTopics] = useState<Topic[]>(() => [...DEFAULT_TOPICS]);
  const [topicsState, setTopicsState] = useState<LoadState>('loading');
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [followedLoaded, setFollowedLoaded] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [alertsState, setAlertsState] = useState<LoadState>('loading');
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /* ------------------------------- topics -------------------------------- */

  useEffect(() => {
    let cancelled = false;
    void loadFollowedIds().then(ids => {
      if (cancelled) return;
      setFollowedIds(ids);
      setFollowedLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadTopics = useCallback(async () => {
    try {
      const remote = await getTopics({ displayName });
      if (!mounted.current) return;
      if (Array.isArray(remote) && remote.length > 0) {
        // Backend list wins; keep any built-in topics it does not know yet.
        const remoteIds = new Set(remote.map(t => t.id));
        setTopics([...remote, ...DEFAULT_TOPICS.filter(t => !remoteIds.has(t.id))]);
      }
      setTopicsState('live');
    } catch (e) {
      if (!mounted.current) return;
      // Built-in list + local follows keep working either way.
      setTopicsState(isBackendPendingError(e) ? 'pending' : 'error');
    }
  }, [displayName]);

  const loadAlerts = useCallback(async () => {
    try {
      const remote = await getAlerts({ displayName });
      if (!mounted.current) return;
      setAlerts(Array.isArray(remote) ? remote : []);
      setAlertsState('live');
      setAlertsError(null);
    } catch (e) {
      if (!mounted.current) return;
      if (isBackendPendingError(e)) {
        setAlertsState('pending');
        setAlertsError(null);
      } else {
        setAlertsState('error');
        setAlertsError(errorMessage(e, 'Could not load alerts.'));
      }
    }
  }, [displayName]);

  useEffect(() => {
    void loadTopics();
    void loadAlerts();
  }, [loadTopics, loadAlerts]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadTopics(), loadAlerts()]);
    if (mounted.current) setRefreshing(false);
  }, [loadTopics, loadAlerts]);

  const persistFollowed = useCallback(async (ids: string[]) => {
    try {
      await AsyncStorage.setItem(FOLLOWED_KEY, JSON.stringify(ids));
    } catch {
      setSyncNote('Could not save follows on this device. They will reset when the app restarts.');
    }
  }, []);

  const toggleFollow = useCallback(
    (topic: Topic) => {
      const following = !followedIds.includes(topic.id);
      const next = following
        ? [topic.id, ...followedIds]
        : followedIds.filter(id => id !== topic.id);
      setFollowedIds(next);
      void persistFollowed(next);
      // Best-effort backend sync; local choice stands regardless.
      followTopic(topic.id, following, { displayName })
        .then(result => {
          if (!mounted.current || !result) return;
          setTopics(prev =>
            prev.map(t =>
              t.id === topic.id
                ? { ...t, followers: result.followers ?? t.followers, followed: result.following }
                : t,
            ),
          );
          setSyncNote(null);
        })
        .catch(e => {
          if (!mounted.current) return;
          setSyncNote(
            isBackendPendingError(e)
              ? 'Saved on this device. Backend sync for follows is pending — alerts for followed topics start when it lands.'
              : 'Saved on this device, but backend sync failed. Your local follows still apply here.',
          );
        });
    },
    [followedIds, persistFollowed, displayName],
  );

  // Area presets are followable too, unless the topic list already has them.
  const areaTopics = useMemo<Topic[]>(() => {
    const existing = new Set(
      topics.map(t => t.label.trim().toLowerCase().replace(/^local:\s*/, '')),
    );
    return AREA_PRESETS.filter(p => !existing.has(p.label.toLowerCase())).map(p => ({
      id: `area-${p.id}`,
      label: p.label,
      kind: 'area' as const,
      followers: null,
    }));
  }, [topics]);

  const q = query.trim().toLowerCase();
  const matches = (t: Topic) => !q || t.label.toLowerCase().includes(q);
  const subjectTopics = topics.filter(t => t.kind !== 'area' && matches(t));
  const listedAreas = [...topics.filter(t => t.kind === 'area'), ...areaTopics].filter(matches);
  const unreadCount = alerts.filter(a => !a.read).length;

  const renderTopic = (topic: Topic) => {
    const following = followedIds.includes(topic.id);
    const Icon = topic.kind === 'area' ? MapPin : Hash;
    return (
      <Row
        key={topic.id}
        style={{ gap: space(12), paddingVertical: space(8), minHeight: tokens.touch + 8 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: tokens.radius.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: following ? c.primarySoft : c.soft,
          }}>
          <Icon color={following ? c.pri : c.muted} size={tokens.size.icon} />
        </View>
        <View style={{ flex: 1, gap: space(2) }}>
          <Body style={typeScale.bodyStrong}>{topic.label}</Body>
          <Body muted style={typeScale.caption}>
            {topic.kind === 'area' ? 'Area' : 'Topic'}
            {topic.followers != null
              ? ` · ${topic.followers.toLocaleString()} follower${topic.followers === 1 ? '' : 's'}`
              : ''}
            {following ? ' · Following on this device' : ''}
          </Body>
        </View>
        <Pill
          label={following ? 'Following' : 'Follow'}
          selected={following}
          onPress={() => toggleFollow(topic)}
        />
      </Row>
    );
  };

  /* -------------------------------- alerts -------------------------------- */

  const openAlert = useCallback(
    (alert: AlertItem) => {
      if (!alert.read) {
        setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, read: true } : a)));
        markAlertRead(alert.id, { displayName }).catch(() => {
          // Read state stays applied locally; backend catches up later.
        });
      }
      if (alert.reportId) nav.navigate('ScanResult', { resultId: alert.reportId });
    },
    [displayName, nav],
  );

  const markAllRead = useCallback(() => {
    const unread = alerts.filter(a => !a.read);
    if (unread.length === 0) return;
    setAlerts(prev => prev.map(a => ({ ...a, read: true })));
    for (const alert of unread) {
      markAlertRead(alert.id, { displayName }).catch(() => undefined);
    }
  }, [alerts, displayName]);

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Topics & alerts</Eyebrow>
        <H2>Follow what matters</H2>
        <Body muted>
          Follow topics and areas to get alerted about new checks. Follows are
          saved on this device now; alert delivery starts with the backend
          phase.
        </Body>
      </View>

      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        options={[
          {
            value: 'topics',
            label: followedLoaded && followedIds.length > 0
              ? `Topics (${followedIds.length})`
              : 'Topics',
            iconNode: <Tags color={tab === 'topics' ? c.pri : c.muted} size={16} />,
          },
          {
            value: 'alerts',
            label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts',
            iconNode: <BellRing color={tab === 'alerts' ? c.pri : c.muted} size={16} />,
          },
        ]}
      />

      {tab === 'topics' ? (
        <>
          {topicsState === 'pending' ? (
            <Banner
              tone="info"
              title="Backend topics pending"
              message="Showing the built-in topic and area list. Following works and is saved on this device; server-side follows and alerts arrive with the backend phase."
            />
          ) : null}
          {syncNote ? (
            <Banner tone="warning" message={syncNote} onDismiss={() => setSyncNote(null)} />
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space(8),
              minHeight: tokens.touch,
              paddingHorizontal: space(14),
              borderRadius: tokens.radius.md,
              borderWidth: tokens.border.thin,
              borderColor: c.line,
              backgroundColor: c.surf,
            }}>
            <Search color={c.muted} size={tokens.size.icon} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search topics and areas"
              placeholderTextColor={c.muted}
              accessibilityLabel="Search topics and areas"
              returnKeyType="search"
              style={{ flex: 1, color: c.text, ...typeScale.body, paddingVertical: space(10) }}
            />
          </View>

          {followedLoaded && followedIds.length > 0 ? (
            <Card animate={false} style={{ gap: space(8) }}>
              <Row style={{ gap: space(10) }}>
                <Bell color={c.pri} size={tokens.size.icon} />
                <Body style={typeScale.h3}>You follow {followedIds.length}</Body>
              </Row>
              <PillRow>
                {[...topics, ...areaTopics]
                  .filter(t => followedIds.includes(t.id))
                  .map(t => (
                    <Chip key={t.id} label={t.label} color={c.pri} />
                  ))}
              </PillRow>
              <Body muted style={typeScale.caption}>
                Saved on this device (offline-safe). Tap Following on any row
                below to unfollow.
              </Body>
            </Card>
          ) : null}

          <Card animate={false} style={{ gap: space(2) }}>
            <Body style={{ ...typeScale.h3, paddingBottom: space(4) }}>Topics</Body>
            {subjectTopics.length === 0 ? (
              <Body muted style={typeScale.bodySmall}>
                {q ? `No topics match "${query.trim()}".` : 'No topics available yet.'}
              </Body>
            ) : (
              subjectTopics.map(renderTopic)
            )}
          </Card>

          <Card animate={false} style={{ gap: space(2) }}>
            <Body style={{ ...typeScale.h3, paddingBottom: space(4) }}>Areas</Body>
            <Body muted style={{ ...typeScale.caption, paddingBottom: space(4) }}>
              Coarse city areas only — following an area never shares your
              exact location.
            </Body>
            {listedAreas.length === 0 ? (
              <Body muted style={typeScale.bodySmall}>
                {q ? `No areas match "${query.trim()}".` : 'No areas available yet.'}
              </Body>
            ) : (
              listedAreas.map(renderTopic)
            )}
          </Card>
        </>
      ) : (
        <>
          {alertsState === 'pending' ? (
            <Card animate={false}>
              <EmptyState
                title="Alerts: backend update pending"
                message={`Your follows (${followedIds.length} topic${followedIds.length === 1 ? '' : 's'}/area${followedIds.length === 1 ? '' : 's'}${followedReportIds.length > 0 ? `, ${followedReportIds.length} report${followedReportIds.length === 1 ? '' : 's'}` : ''}) are saved on this device. The inbox fills when the backend alerts endpoint is implemented — no alerts are invented in the meantime.`}
                iconNode={<Siren color={c.pri} size={26} />}
                actionTitle="Follow topics"
                onAction={() => setTab('topics')}
              />
            </Card>
          ) : alertsState === 'error' ? (
            <Banner
              tone="error"
              title="Could not load alerts"
              message={alertsError ?? 'Please retry.'}
              actionTitle="Retry"
              onAction={() => void loadAlerts()}
            />
          ) : alertsState === 'loading' ? (
            <View accessibilityLiveRegion="polite">
              <Body muted>Loading alerts…</Body>
            </View>
          ) : alerts.length === 0 ? (
            <Card animate={false}>
              <EmptyState
                title="No alerts yet"
                message="When a followed topic, area, or report gets a new check or update, it will appear here."
                iconNode={<Bell color={c.pri} size={26} />}
                actionTitle="Follow topics"
                onAction={() => setTab('topics')}
              />
            </Card>
          ) : (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={typeScale.h3}>
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                </Body>
                {unreadCount > 0 ? (
                  <Pressable
                    onPress={markAllRead}
                    accessibilityRole="button"
                    accessibilityLabel="Mark all alerts as read"
                    hitSlop={6}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space(6),
                      minHeight: 40,
                      opacity: pressed ? tokens.opacity.pressed : 1,
                    })}>
                    <CheckCheck color={c.pri} size={16} />
                    <Body style={{ ...typeScale.caption, fontWeight: '700', color: c.pri }}>
                      Mark all read
                    </Body>
                  </Pressable>
                ) : null}
              </Row>
              <Card animate={false} style={{ gap: space(2) }}>
                {[...alerts]
                  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
                  .map(alert => {
                    const Icon = ALERT_ICONS[alert.kind] ?? Bell;
                    return (
                      <Pressable
                        key={alert.id}
                        onPress={() => openAlert(alert)}
                        accessibilityRole="button"
                        accessibilityLabel={`${alert.read ? '' : 'Unread. '}${alert.title}. ${alert.body}. ${formatDateTime(alert.at)}${alert.reportId ? '. Opens the report.' : ''}`}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          gap: space(12),
                          paddingVertical: space(10),
                          minHeight: tokens.touch + 8,
                          opacity: pressed ? tokens.opacity.pressed : 1,
                        })}>
                        <View
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: tokens.radius.md,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: alert.read ? c.soft : c.primarySoft,
                          }}>
                          <Icon color={alert.read ? c.muted : c.pri} size={tokens.size.icon} />
                        </View>
                        <View style={{ flex: 1, gap: space(2) }}>
                          <Row style={{ gap: space(8) }}>
                            <Body
                              style={{
                                ...typeScale.bodyStrong,
                                flex: 1,
                                ...(alert.read ? { color: c.muted } : null),
                              }}>
                              {alert.title}
                            </Body>
                            {!alert.read ? (
                              <View
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: 5,
                                  backgroundColor: c.pri,
                                }}
                              />
                            ) : null}
                          </Row>
                          <Body muted style={typeScale.bodySmall}>
                            {alert.body}
                          </Body>
                          <Body muted style={typeScale.caption}>
                            {relativeTime(alert.at)} · {formatDateTime(alert.at)}
                          </Body>
                        </View>
                        {alert.reportId ? (
                          <ChevronRight color={c.muted} size={tokens.size.icon} />
                        ) : null}
                      </Pressable>
                    );
                  })}
              </Card>
            </>
          )}
        </>
      )}

      <Card animate={false} style={{ gap: space(8) }}>
        <Row style={{ gap: space(10) }}>
          <SettingsIcon color={c.pri} size={tokens.size.icon} />
          <Body style={typeScale.h3}>Notification preferences</Body>
        </Row>
        <Body muted style={typeScale.bodySmall}>
          Which alerts can notify you — verification completed, saved-report
          updates, fact-check alerts and more — is controlled in Profile
          settings (Notifications). Push delivery itself arrives with the
          backend phase; in-app alerts above work independently of it.
        </Body>
      </Card>

      {tab === 'topics' ? (
        <Btn
          title="Open alerts inbox"
          variant="secondary"
          iconNode={<BellRing color={c.text} size={tokens.size.icon} />}
          onPress={() => setTab('alerts')}
        />
      ) : null}
    </Screen>
  );
}
