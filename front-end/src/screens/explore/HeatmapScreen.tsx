/**
 * Misinformation heatmap — where checked false claims cluster, coarsely.
 *
 * Frontend-first: zones come from the backend heatmap endpoint
 * (getHeatmap) once it exists. Until then the screen shows an explicit
 * pending state, plus an opt-in DEMO preview (sample zones, labelled DEMO
 * everywhere) purely to show the layout. Demo numbers are never presented
 * as real data, and real zones are aggregated coarse areas only — never
 * exact locations or individuals.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { Eye, EyeOff, Flame, Lock, MapPin } from 'lucide-react-native';
import {
  Banner, Bar, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, Pill,
  PillRow, Row, Screen,
} from '../../components/common/ui';
import { errorMessage } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import { getHeatmap } from '../../services/featuresApi';
import { formatDistance, isBackendPendingError } from '../../services/discuss';
import { AREA_PRESETS, locationFromPreset } from '../../services/location';
import { RADIUS_OPTIONS_KM } from '../../types/discuss';
import type { RadiusKm } from '../../types/discuss';
import type { HeatZone } from '../../types/features';

type LoadState = 'loading' | 'live' | 'pending' | 'error';

/** Sample zones for the opt-in layout preview only. Generic labels, round
 *  numbers, DEMO chips — deliberately not tied to any real place. */
const DEMO_ZONES: HeatZone[] = [
  { id: 'demo-a', areaLabel: 'Demo area A', distanceKm: 2, claimCount: 42, likelyFalseCount: 21, unverifiedCount: 9, intensity: 0.92 },
  { id: 'demo-b', areaLabel: 'Demo area B', distanceKm: 4, claimCount: 35, likelyFalseCount: 14, unverifiedCount: 11, intensity: 0.74 },
  { id: 'demo-c', areaLabel: 'Demo area C', distanceKm: 6, claimCount: 27, likelyFalseCount: 9, unverifiedCount: 8, intensity: 0.55 },
  { id: 'demo-d', areaLabel: 'Demo area D', distanceKm: 8, claimCount: 18, likelyFalseCount: 4, unverifiedCount: 6, intensity: 0.36 },
  { id: 'demo-e', areaLabel: 'Demo area E', distanceKm: 9, claimCount: 11, likelyFalseCount: 2, unverifiedCount: 4, intensity: 0.2 },
  { id: 'demo-f', areaLabel: 'Demo area F', distanceKm: 10, claimCount: 6, likelyFalseCount: 0, unverifiedCount: 2, intensity: 0.08 },
];

function intensityColor(
  intensity: number,
  c: ReturnType<typeof useTheme>['c'],
): { fill: string; opacity: number } {
  const t = Math.max(0, Math.min(1, intensity));
  if (t >= 0.66) return { fill: c.bad, opacity: 0.35 + t * 0.6 };
  if (t >= 0.33) return { fill: c.warn, opacity: 0.3 + t * 0.55 };
  return { fill: c.ok, opacity: 0.22 + t * 0.5 };
}

/** Choropleth-style SVG grid: one rounded cell per zone, coloured by
 *  intensity, claim count inside. A schematic — not a geographic map. */
function ZoneGrid({ zones, demo }: { zones: HeatZone[]; demo: boolean }) {
  const { c } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.max(240, Math.min(windowWidth - 96, 560));
  const cols = zones.length <= 4 ? 2 : 3;
  const gap = 8;
  const cellW = (width - gap * (cols - 1)) / cols;
  const cellH = 76;
  const rows = Math.ceil(zones.length / cols);
  const height = rows * cellH + (rows - 1) * gap;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${demo ? 'Demo heatmap preview. ' : ''}${zones
        .map(
          z =>
            `${z.areaLabel}: ${z.claimCount} checked claims, ${z.likelyFalseCount} likely false, intensity ${Math.round(z.intensity * 100)} percent`,
        )
        .join('. ')}`}>
      <Svg width={width} height={height}>
        {zones.map((zone, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = col * (cellW + gap);
          const y = row * (cellH + gap);
          const { fill, opacity } = intensityColor(zone.intensity, c);
          return (
            <React.Fragment key={zone.id}>
              <Rect
                x={x}
                y={y}
                width={cellW}
                height={cellH}
                rx={14}
                fill={fill}
                opacity={opacity}
                stroke={c.line}
                strokeWidth={1}
              />
              <SvgText
                x={x + cellW / 2}
                y={y + 32}
                textAnchor="middle"
                fontSize={20}
                fontWeight="800"
                fill={c.text}>
                {zone.claimCount}
              </SvgText>
              <SvgText
                x={x + cellW / 2}
                y={y + 52}
                textAnchor="middle"
                fontSize={11}
                fill={c.text}>
                {demo ? 'DEMO claims' : 'checked claims'}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export default function HeatmapScreen() {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const user = useAppSelector(s => s.auth.user);
  const defaultRadiusKm = useAppSelector(s => s.settings.defaultRadiusKm);
  const displayName = user?.name ?? 'VeriCheck user';

  const [radiusKm, setRadiusKm] = useState<RadiusKm>(defaultRadiusKm);
  const [presetId, setPresetId] = useState<string>(AREA_PRESETS[0].id);
  const [zones, setZones] = useState<HeatZone[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const preset = useMemo(
    () => AREA_PRESETS.find(p => p.id === presetId) ?? AREA_PRESETS[0],
    [presetId],
  );

  const load = useCallback(
    async (manual: boolean) => {
      if (manual) setRefreshing(true);
      else setState('loading');
      try {
        const remote = await getHeatmap(radiusKm, locationFromPreset(preset), {
          displayName,
        });
        if (!mounted.current) return;
        setZones(Array.isArray(remote) ? remote : []);
        setState('live');
        setError(null);
        setShowDemo(false);
      } catch (e) {
        if (!mounted.current) return;
        setZones([]);
        if (isBackendPendingError(e)) {
          setState('pending');
          setError(null);
        } else {
          setState('error');
          setError(errorMessage(e, 'Could not load the heatmap.'));
        }
      } finally {
        if (mounted.current) setRefreshing(false);
      }
    },
    [radiusKm, preset, displayName],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const demoActive = state !== 'live' && showDemo;
  const sortedZones = useMemo(() => {
    const visible = state === 'live' ? zones : demoActive ? DEMO_ZONES : [];
    return [...visible].sort((a, b) => b.intensity - a.intensity);
  }, [state, zones, demoActive]);

  return (
    <Screen refreshing={refreshing} onRefresh={() => void load(true)}>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Misinformation heatmap</Eyebrow>
        <H2>Where false claims cluster</H2>
        <Body muted>
          Aggregated counts of checked claims in coarse areas around a place
          you pick. A heat zone shows where misinformation is being checked —
          it never labels a place or its people, and it is not a verdict.
        </Body>
      </View>

      <Card animate={false} style={{ gap: space(12) }}>
        <View style={{ gap: space(8) }}>
          <Body style={typeScale.bodyStrong}>Area</Body>
          <PillRow>
            {AREA_PRESETS.map(p => (
              <Pill
                key={p.id}
                label={p.label}
                selected={p.id === presetId}
                iconNode={
                  <MapPin
                    color={p.id === presetId ? c.onPrimary : c.muted}
                    size={14}
                  />
                }
                onPress={() => setPresetId(p.id)}
              />
            ))}
          </PillRow>
        </View>
        <View style={{ gap: space(8) }}>
          <Body style={typeScale.bodyStrong}>Radius</Body>
          <PillRow>
            {RADIUS_OPTIONS_KM.map(r => (
              <Pill
                key={r}
                label={`${r} km`}
                selected={r === radiusKm}
                onPress={() => setRadiusKm(r)}
              />
            ))}
          </PillRow>
        </View>
        <Body muted style={typeScale.caption}>
          Showing coarse zones within {radiusKm} km of {preset.label} (city
          centre). Your exact location is never used or shown.
        </Body>
      </Card>

      {state === 'loading' ? (
        <View accessibilityLiveRegion="polite">
          <Body muted>Loading heatmap zones…</Body>
        </View>
      ) : null}

      {state === 'pending' && !demoActive ? (
        <Card animate={false}>
          <EmptyState
            title="Heatmap: backend update pending"
            message="The zone aggregation endpoint is not implemented yet, so there is no real heatmap data to show. You can preview the layout with clearly labelled demo zones, or follow this area to be alerted when it goes live."
            iconNode={<Flame color={c.pri} size={26} />}
            actionTitle="Preview demo layout"
            onAction={() => setShowDemo(true)}
          />
        </Card>
      ) : null}

      {state === 'error' && !demoActive ? (
        <Banner
          tone="error"
          title="Could not load the heatmap"
          message={error ?? 'Please retry.'}
          actionTitle="Retry"
          onAction={() => void load(true)}
        />
      ) : null}

      {demoActive ? (
        <Banner
          tone="warning"
          title="DEMO preview — sample data"
          message="These zones and numbers are invented for layout preview only and say nothing about any real place. Real zones appear when the backend heatmap endpoint is implemented."
          actionTitle="Hide demo"
          onAction={() => setShowDemo(false)}
        />
      ) : null}

      {state === 'live' && zones.length === 0 ? (
        <Card animate={false}>
          <EmptyState
            title="No zones in this radius yet"
            message={`No checked claims are aggregated within ${radiusKm} km of ${preset.label} yet. Try a wider radius, or verify a claim from this area to start the picture.`}
            iconNode={<Flame color={c.pri} size={26} />}
            actionTitle="Verify a claim"
            onAction={() => nav.navigate('Scanner')}
          />
        </Card>
      ) : null}

      {sortedZones.length > 0 ? (
        <>
          <Card animate={false} style={{ gap: space(12) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Body style={typeScale.h3}>
                {demoActive ? 'Demo zones' : `Zones near ${preset.label}`}
              </Body>
              {demoActive ? <Chip label="DEMO" color={c.warn} /> : null}
            </Row>
            <ZoneGrid zones={sortedZones} demo={demoActive} />
            {/* Legend */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space(8),
                flexWrap: 'wrap',
              }}
              accessible
              accessibilityLabel="Legend: green low intensity, amber medium, red high intensity of likely false claims">
              <Body muted style={typeScale.caption}>
                Intensity
              </Body>
              {[
                { label: 'Low', color: c.ok },
                { label: 'Medium', color: c.warn },
                { label: 'High', color: c.bad },
              ].map(item => (
                <Row key={item.label} style={{ gap: space(5) }}>
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 5,
                      backgroundColor: item.color,
                      opacity: 0.75,
                    }}
                  />
                  <Body muted style={typeScale.caption}>
                    {item.label}
                  </Body>
                </Row>
              ))}
              <Body muted style={typeScale.caption}>
                = share/severity of likely-false checked claims
              </Body>
            </View>
          </Card>

          <Card animate={false} style={{ gap: space(14) }}>
            <Body style={typeScale.h3}>Zone details</Body>
            {sortedZones.map(zone => {
              const distance = formatDistance(zone.distanceKm);
              return (
                <View key={zone.id} style={{ gap: space(6) }}>
                  <Row style={{ justifyContent: 'space-between', gap: space(10) }}>
                    <Row style={{ gap: space(8), flex: 1 }}>
                      <Body style={typeScale.bodyStrong}>{zone.areaLabel}</Body>
                      {demoActive ? <Chip label="DEMO" color={c.warn} /> : null}
                    </Row>
                    {distance ? (
                      <Body muted style={typeScale.caption}>
                        {distance}
                      </Body>
                    ) : null}
                  </Row>
                  <Bar
                    value={Math.max(0, Math.min(1, zone.intensity)) * 100}
                    color={intensityColor(zone.intensity, c).fill}
                    label={`${zone.areaLabel} intensity ${Math.round(zone.intensity * 100)} percent`}
                  />
                  <Body muted style={typeScale.caption}>
                    {zone.claimCount} checked claim{zone.claimCount === 1 ? '' : 's'} ·{' '}
                    {zone.likelyFalseCount} likely false · {zone.unverifiedCount}{' '}
                    unverified
                  </Body>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {(state === 'pending' || state === 'error') && !demoActive ? (
        <Btn
          title="Preview demo layout"
          variant="secondary"
          iconNode={<Eye color={c.text} size={tokens.size.icon} />}
          onPress={() => setShowDemo(true)}
        />
      ) : null}
      {demoActive ? (
        <Btn
          title="Hide demo preview"
          variant="secondary"
          iconNode={<EyeOff color={c.text} size={tokens.size.icon} />}
          onPress={() => setShowDemo(false)}
        />
      ) : null}

      <Card animate={false} style={{ gap: space(8) }}>
        <Row style={{ gap: space(10) }}>
          <Lock color={c.pri} size={tokens.size.icon} />
          <Body style={typeScale.h3}>Privacy</Body>
        </Row>
        <Body muted style={typeScale.bodySmall}>
          Zones are aggregated over coarse areas and whole kilometres only.
          Exact coordinates, individual users, and single reports are never
          shown on the heatmap, and small counts are the backend's job to
          suppress before anything is returned.
        </Body>
      </Card>

      <Btn
        title={`Follow ${preset.label} for alerts`}
        variant="secondary"
        iconNode={<MapPin color={c.text} size={tokens.size.icon} />}
        onPress={() => nav.navigate('Topics')}
      />
    </Screen>
  );
}
