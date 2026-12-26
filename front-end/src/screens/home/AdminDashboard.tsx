import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Banner, Bar, Body, Row, Skeleton } from '../../components/common/ui';
import {
  SectionCard,
  StatGrid,
  StatTile,
  relativeTime,
} from '../../components/common/sections';
import { space, typeScale, useTheme } from '../../theme';
import { fetchAdminOverview, type AdminOverview } from '../../services/authService';

/**
 * Admin Dashboard — Admin role only. HomeScreen mounts this only for
 * Admin, so Guest/User Home is unchanged. This component keeps its own
 * hooks, so switching role in one session never changes Home's hooks.
 *
 * Every number comes from GET /admin/overview (real database counts).
 * If the backend is old or unreachable we show "—" or an error message,
 * never an invented count. "Active" means logged in inside the time
 * window, not live online right now.
 */

// Missing value (old backend) shows as a dash, not zero.
const show = (value: number | null | undefined): number | string =>
  value == null ? '—' : value;

function VerdictBar({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <View style={{ gap: space(4) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body style={{ ...typeScale.bodySmall, fontWeight: '700' }}>{label}</Body>
        <Body muted style={typeScale.bodySmall}>
          {count} ({percent}%)
        </Body>
      </Row>
      <Bar value={percent} color={color} label={`${label}: ${count} of ${total}`} />
    </View>
  );
}

export default function AdminDashboard({
  onRegisterRefresh,
}: {
  onRegisterRefresh?: (refresh: () => Promise<void>) => void;
}) {
  const { c } = useTheme();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const overview = await fetchAdminOverview();
      if (!mounted.current) return;
      setData(overview);
      setError(null);
    } catch {
      if (!mounted.current) return;
      setError(
        'Could not load admin numbers. Check the backend is running, then pull down to refresh.',
      );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // Home pull-to-refresh calls this too.
  useEffect(() => {
    onRegisterRefresh?.(load);
  }, [load, onRegisterRefresh]);

  const verdictTotal = data?.verdicts
    ? data.verdicts.real + data.verdicts.fake + data.verdicts.unverified
    : 0;

  return (
    <View style={{ gap: space(14) }}>
      <SectionCard title="App users">
        {loading && !data ? (
          <View accessible accessibilityLabel="Loading admin numbers" style={{ gap: space(8) }}>
            <Skeleton height={15} width="70%" />
            <Skeleton height={15} width="52%" />
          </View>
        ) : error && !data ? (
          <Banner tone="error" title="Admin numbers unavailable" message={error} />
        ) : data ? (
          <View style={{ gap: space(10) }}>
            <StatGrid>
              <StatTile label="Total users" color={c.pri} value={show(data.totalUsers ?? data.users)} />
              <StatTile
                label="Active users (7 days)"
                color={c.ok}
                value={show(data.activeUsers7d)}
              />
              <StatTile label="Active today" color={c.ok} value={show(data.activeToday)} />
              <StatTile label="Active users (30 days)" color={c.pri} value={show(data.activeUsers30d)} />
              <StatTile label="New users (7 days)" color={c.pri2} value={show(data.newUsers7d)} />
              <StatTile label="Normal users" color={c.pri} value={show(data.normalUsers)} />
              <StatTile label="Admins" color={c.warn} value={data.admins} />
              <StatTile
                label="Guest searches"
                color={c.pri2}
                value={show(data.guestSearches)}
                hint={
                  data.guestDevices == null
                    ? undefined
                    : `${data.guestDevices} guest device${data.guestDevices === 1 ? '' : 's'}`
                }
              />
            </StatGrid>
            {error ? <Body muted style={typeScale.caption}>{error}</Body> : null}
          </View>
        ) : null}
      </SectionCard>

      {data ? (
        <SectionCard title="Reports">
          <View style={{ gap: space(12) }}>
            <StatGrid>
              <StatTile label="Total reports" color={c.pri} value={show(data.totalReports ?? data.reports)} />
              <StatTile label="Reports today" color={c.ok} value={show(data.reportsToday)} />
              <StatTile label="Reports (7 days)" color={c.pri2} value={show(data.reports7d)} />
            </StatGrid>
            {data.verdicts ? (
              <View style={{ gap: space(10) }}>
                <VerdictBar label="Likely Real" count={data.verdicts.real} total={verdictTotal} color={c.likelyReal} />
                <VerdictBar label="Likely False" count={data.verdicts.fake} total={verdictTotal} color={c.likelyFalse} />
                <VerdictBar label="Unverified" count={data.verdicts.unverified} total={verdictTotal} color={c.unverified} />
              </View>
            ) : (
              <Body muted style={typeScale.caption}>
                Verdict breakdown needs the updated backend.
              </Body>
            )}
          </View>
        </SectionCard>
      ) : null}

      {data && data.recentUsers.length > 0 ? (
        <SectionCard title="Recent users">
          <View style={{ gap: space(10) }}>
            {data.recentUsers.map((user, i) => (
              <View
                key={`${user.email}-${i}`}
                style={{
                  gap: space(2),
                  paddingBottom: space(8),
                  borderBottomWidth: i === data.recentUsers.length - 1 ? 0 : 1,
                  borderBottomColor: c.line,
                }}>
                <Row style={{ gap: space(8), justifyContent: 'space-between' }}>
                  <Body style={{ flex: 1, ...typeScale.bodySmall, fontWeight: '700' }}>
                    {user.displayName || user.email}
                  </Body>
                  <Body
                    style={{
                      ...typeScale.caption,
                      fontWeight: '800',
                      color: user.role === 'admin' ? c.warn : c.muted,
                    }}>
                    {user.role === 'admin' ? 'ADMIN' : 'USER'}
                  </Body>
                </Row>
                <Body muted style={typeScale.caption}>{user.email}</Body>
                <Body muted style={typeScale.caption}>
                  Joined {relativeTime(user.createdAt) || '—'}
                  {' · Last login '}
                  {user.lastLoginAt ? relativeTime(user.lastLoginAt) : 'never'}
                </Body>
              </View>
            ))}
          </View>
        </SectionCard>
      ) : null}

    </View>
  );
}
