/**
 * Feature contract tests: response mappers, on-device helpers
 * (timelineFromAnalysis, sourceProfileFromAnalyses, buildTextReport),
 * and pure helpers (reputationLevel, votePercentages, zoneIntensity).
 * All fixtures are EXAMPLE shapes from docs/frontend_backend_contract.md
 * — not real users, reports, or results.
 */
import type { Analysis, EvidenceUI } from '../../types';
import {
  buildTextReport, DEFAULT_TOPICS, heatColorIntensity, mapAlerts,
  mapCommunityVote, mapHeatZones, mapReputation, mapReportPdf,
  mapSourceProfile, mapTimeline, mapTopics, mergeFollowState,
  normalizeDomain, reputationLevel, sourceProfileFromAnalyses,
  timelineFromAnalysis, votePercentages, zoneIntensity,
} from '../featuresApi';
import {
  getVoiceAvailability, speak, startListening, stopSpeaking,
  VOICE_LANGUAGES, VoiceUnavailableError,
} from '../voice';

/* --------------------------- EXAMPLE fixtures ------------------------------ */

const exampleEvidence = (over: Partial<EvidenceUI>): EvidenceUI => ({
  title: 'Example story',
  publisher: 'Example News',
  url: 'https://example.com/story',
  publishedAt: '2026-12-20T09:00:00Z',
  snippet: '',
  evidenceText: '',
  relation: 'SUPPORTS',
  relationConfidence: null,
  relationMethod: 'heuristic',
  credibility: 0.8,
  credibilityCategory: 'high',
  credibilityReasons: [],
  relevance: 0.9,
  claimIndex: 0,
  domain: 'example.com',
  provider: 'example-provider',
  sourceType: 'news',
  headlineOnly: false,
  factCheckRating: null,
  isPrimarySource: false,
  isSyndicatedCopy: false,
  ...over,
});

const exampleAnalysis = (over: Partial<Analysis> = {}): Analysis => ({
  id: 'r-example-1',
  text: 'Example claim text',
  score: 0,
  verdict: 'Likely Real',
  signals: { source: 0, factdb: 0, linguistic: 0, clickbait: 0 },
  phrases: [],
  sources: [],
  ts: Date.parse('2026-12-21T10:00:00Z'),
  status: 'verified',
  explanation: 'Example explanation.',
  confidence: null,
  report: {
    verificationId: 'r-example-1',
    inputText: 'Example claim text',
    claims: [],
    model: {
      status: 'available', predictedLabel: 'REAL', realProbability: 0.7,
      fakeProbability: 0.3, confidence: 0.7, modelName: 'Linear SVM',
      modelVersion: null, latencyMs: 10, detail: null, basis: 'writing-style',
    },
    dlModel: null,
    evidence: [
      exampleEvidence({}),
      exampleEvidence({
        title: 'Example fact check',
        url: 'https://factcheck.example.org/check',
        domain: 'factcheck.example.org',
        publisher: 'Example Fact Check',
        publishedAt: '2026-12-20T12:00:00Z',
        relation: 'NEUTRAL',
        sourceType: 'fact_check',
        factCheckRating: 'Mostly True',
      }),
      exampleEvidence({
        title: 'Undated example item',
        url: 'https://example.com/undated',
        publishedAt: null,
        relation: 'CONTRADICTS',
      }),
    ],
    verdict: 'LIKELY_REAL',
    verdictLabel: 'Likely Real',
    explanation: 'Example explanation.',
    sources: [],
    searchStatus: 'ok',
    supportScore: null,
    contradictScore: null,
    strongThreshold: null,
    supportingDomains: [],
    contradictingDomains: [],
    totalMs: null,
    createdAt: '2026-12-21T10:00:00Z',
    extraction: null,
  },
  ...over,
});

/* --------------------------------- voice ---------------------------------- */

describe('voice interface (honest not-installed state)', () => {
  it('maps languages to locale tags', () => {
    expect(VOICE_LANGUAGES).toEqual({ en: 'en-US', ur: 'ur-PK', es: 'es-ES' });
  });

  it('reports not-installed and throws VoiceUnavailableError', async () => {
    const availability = await getVoiceAvailability();
    expect(availability.speechToText).toBe('not-installed');
    expect(availability.textToSpeech).toBe('not-installed');
    expect(availability.note).toContain('Voice is not available yet');
    await expect(startListening('ur')).rejects.toBeInstanceOf(VoiceUnavailableError);
    await expect(speak('Salaam', 'ur')).rejects.toBeInstanceOf(VoiceUnavailableError);
    await expect(stopSpeaking()).resolves.toBeUndefined();
  });
});

/* -------------------------------- mappers --------------------------------- */

describe('backend response mapping (EXAMPLE contract shapes)', () => {
  it('maps timeline events, drops invalid ones, sorts chronologically', () => {
    const events = mapTimeline({
      events: [
        { id: 'e2', at: '2026-12-21T10:00:00Z', title: 'Verdict: Likely Real', detail: 'Why', kind: 'verdict', url: null, publisher: null },
        { id: 'e1', at: '2026-12-20T09:00:00Z', title: 'Example story', detail: 'Supports', kind: 'evidence', url: 'https://example.com/story', publisher: 'Example News' },
        { id: 'bad', at: 'not-a-date', title: 'Broken' },
        // eslint-disable-next-line no-script-url -- unsafe-URL fixture
        { id: 'e3', at: '2026-12-20T10:00:00Z', title: 'Mystery', kind: 'nonsense', url: 'javascript:alert(1)' },
      ],
    });
    expect(events.map(e => e.id)).toEqual(['e1', 'e3', 'e2']);
    expect(events[1].kind).toBe('update');
    expect(events[1].url).toBeNull();
    expect(() => mapTimeline({ nope: true })).toThrow();
  });

  it('maps a source profile and keeps unknown score null', () => {
    const profile = mapSourceProfile({
      domain: 'www.example.com',
      publisher: 'Example News',
      credibility_score: 0.82,
      credibility_category: 'high',
      summary: 'Example summary.',
      total_reports: 12,
      supports_count: 20,
      contradicts_count: 3,
      neutral_count: 5,
      history: [
        { at: '2026-12-01T00:00:00Z', score: 0.8 },
        { at: 'bad', score: 0.9 },
      ],
      recent_reports: [
        { report_id: 'r1', title: 'Example claim', verdict_label: 'Likely Real', at: '2026-12-21T00:00:00Z' },
      ],
    });
    expect(profile.domain).toBe('example.com');
    expect(profile.credibilityScore).toBe(0.82);
    expect(profile.origin).toBe('backend');
    expect(profile.history).toHaveLength(1);
    expect(mapSourceProfile({ domain: 'example.com' }).credibilityScore).toBeNull();
    expect(() => mapSourceProfile({})).toThrow();
  });

  it('maps topics/alerts with null followers when unreported', () => {
    const topics = mapTopics({
      topics: [
        { id: 'politics', label: 'Politics', kind: 'topic', followers: 120, followed: true },
        { id: 'local-rawalpindi', label: 'Local: Rawalpindi', kind: 'area' },
        { junk: true },
      ],
    });
    expect(topics).toHaveLength(2);
    expect(topics[0].followers).toBe(120);
    expect(topics[1].followers).toBeNull();

    const alerts = mapAlerts({
      alerts: [
        { id: 'a1', title: 'New check', body: 'Example', at: '2026-12-21T09:00:00Z', report_id: 'r1', read: false, kind: 'topic' },
        { id: 'a2', title: 'Older', at: '2026-12-20T09:00:00Z', kind: 'weird' },
      ],
    });
    expect(alerts.map(a => a.id)).toEqual(['a1', 'a2']);
    expect(alerts[1].kind).toBe('system');
    expect(alerts[1].reportId).toBeNull();
  });

  it('maps community vote, reputation, heat zones and PDF link', () => {
    const vote = mapCommunityVote({ real: 7, fake: 2, unsure: 1, my_vote: 'real', total: 999 });
    expect(vote.total).toBe(10); // derived from counts, never inconsistent
    expect(vote.myVote).toBe('real');
    expect(mapCommunityVote({ real: 0, fake: 0, unsure: 0 }).myVote).toBeNull();

    const reputation = mapReputation({ points: 160, badges: ['First comment', 42] });
    expect(reputation.level).toBe(3);
    expect(reputation.title).toBe('Trusted Contributor');
    expect(reputation.badges).toEqual(['First comment']);

    const zones = mapHeatZones({
      zones: [
        { id: 'z1', area_label: 'Rawalpindi', distance_km: 2, claim_count: 10, likely_false_count: 6, unverified_count: 3 },
        { id: 'z2', area_label: 'Islamabad', distance_km: 14, claim_count: 5, likely_false_count: 1, unverified_count: 2, intensity: 0.4 },
      ],
    });
    expect(zones[0].intensity).toBe(1); // busiest zone, computed
    expect(zones[1].intensity).toBe(0.4); // backend-reported

    expect(mapReportPdf({ url: 'https://example.com/r.pdf', expires_at: null }))
      .toEqual({ url: 'https://example.com/r.pdf', expiresAt: null });
    // eslint-disable-next-line no-script-url -- unsafe-URL fixture
    expect(() => mapReportPdf({ url: 'javascript:alert(1)' })).toThrow();
  });
});

/* ----------------------------- local helpers ------------------------------- */

describe('timelineFromAnalysis (local report only)', () => {
  it('uses dated evidence + verdict date, omits undated evidence', () => {
    const events = timelineFromAnalysis(exampleAnalysis());
    expect(events.map(e => e.kind)).toEqual(['evidence', 'factcheck', 'verdict']);
    expect(events[0].publisher).toBe('Example News');
    expect(events[1].detail).toContain('Mostly True');
    expect(events[2].title).toBe('Verdict: Likely Real');
    expect(events.some(e => e.title.includes('Undated'))).toBe(false);
  });

  it('returns [] without an analysis and verdict-only without a report', () => {
    expect(timelineFromAnalysis(undefined)).toEqual([]);
    const bare = exampleAnalysis({ report: undefined });
    const events = timelineFromAnalysis(bare);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('verdict');
  });
});

describe('sourceProfileFromAnalyses (local history only)', () => {
  it('aggregates only matching-domain evidence and labels itself local', () => {
    const second = exampleAnalysis({ id: 'r-example-2' });
    if (second.report) {
      second.report = {
        ...second.report,
        verificationId: 'r-example-2',
        createdAt: '2026-12-21T11:00:00Z',
        evidence: [
          exampleEvidence({
            url: 'https://www.example.com/other',
            domain: 'www.example.com',
            relation: 'CONTRADICTS',
            credibility: 0.6,
          }),
        ],
      };
    }
    const profile = sourceProfileFromAnalyses('https://www.Example.com/news', [
      exampleAnalysis(),
      second,
    ]);
    expect(profile.domain).toBe('example.com');
    expect(profile.origin).toBe('local-history');
    expect(profile.summary).toContain('Local history only');
    expect(profile.totalReports).toBe(2);
    expect(profile.supportsCount).toBe(1);
    expect(profile.contradictsCount).toBe(2); // incl. undated item
    expect(profile.neutralCount).toBe(0);
    expect(profile.publisher).toBe('Example News');
    expect(profile.credibilityScore).toBeCloseTo((0.8 + 0.8 + 0.6) / 3);
    expect(profile.recentReports[0].reportId).toBe('r-example-2');
  });

  it('reports honestly when the source never appears locally', () => {
    const profile = sourceProfileFromAnalyses('unknown.example.net', [exampleAnalysis()]);
    expect(profile.totalReports).toBe(0);
    expect(profile.credibilityScore).toBeNull();
    expect(profile.summary).toContain('No reports saved on this device');
  });

  it('normalises domains', () => {
    expect(normalizeDomain('https://www.Example.com:443/a?b=1')).toBe('example.com');
    expect(normalizeDomain('not a domain')).toBe('');
    expect(normalizeDomain('')).toBe('');
  });
});

describe('topics local helpers', () => {
  it('default topics have unknown (null) follower counts', () => {
    expect(DEFAULT_TOPICS.map(t => t.id)).toContain('local-rawalpindi');
    expect(DEFAULT_TOPICS.every(t => t.followers === null)).toBe(true);
  });

  it('mergeFollowState accepts a Set, array, or record', () => {
    const fromSet = mergeFollowState(DEFAULT_TOPICS, new Set(['health']));
    expect(fromSet.find(t => t.id === 'health')?.followed).toBe(true);
    expect(fromSet.find(t => t.id === 'politics')?.followed).toBe(false);
    const fromRecord = mergeFollowState(DEFAULT_TOPICS, { sports: true, health: false });
    expect(fromRecord.find(t => t.id === 'sports')?.followed).toBe(true);
    expect(fromRecord.find(t => t.id === 'health')?.followed).toBe(false);
  });
});

/* ------------------------------ pure helpers ------------------------------- */

describe('votePercentages / reputationLevel / zoneIntensity', () => {
  it('percentages sum to exactly 100', () => {
    expect(votePercentages({ real: 1, fake: 1, unsure: 1 }))
      .toEqual({ real: 34, fake: 33, unsure: 33, total: 3 });
    expect(votePercentages({ real: 7, fake: 2, unsure: 1 }))
      .toEqual({ real: 70, fake: 20, unsure: 10, total: 10 });
    expect(votePercentages({ real: 0, fake: 0, unsure: 0 }))
      .toEqual({ real: 0, fake: 0, unsure: 0, total: 0 });
  });

  it('reputation thresholds are exact at boundaries', () => {
    expect(reputationLevel(0)).toEqual({
      level: 1, title: 'Newcomer', points: 0, nextLevelPoints: 50,
    });
    expect(reputationLevel(49).level).toBe(1);
    expect(reputationLevel(50).level).toBe(2);
    expect(reputationLevel(150).title).toBe('Trusted Contributor');
    expect(reputationLevel(1000).nextLevelPoints).toBeNull();
    expect(reputationLevel(-5).points).toBe(0);
  });

  it('zone intensity is linear and clamped; heat colour follows it', () => {
    expect(zoneIntensity(5, 10)).toBe(0.5);
    expect(zoneIntensity(20, 10)).toBe(1);
    expect(zoneIntensity(0, 10)).toBe(0);
    expect(zoneIntensity(5, 0)).toBe(0);
    expect(heatColorIntensity(0)).toBe('rgba(220, 38, 38, 0)');
    expect(heatColorIntensity(1)).toBe('rgba(220, 38, 38, 0.90)');
  });
});

describe('buildTextReport (on-device export)', () => {
  it('contains verdict, claim, evidence and the writing-style caveat', () => {
    const text = buildTextReport(exampleAnalysis());
    expect(text).toContain('Verdict: Likely Real');
    expect(text).toContain('Example claim text');
    expect(text).toContain('https://example.com/story');
    expect(text).toContain('[SUPPORTS]');
    expect(text).toContain('writing-style signal: REAL');
    expect(text).toContain('evidence outweighs it');
    expect(text).toContain('Exported on-device');
  });

  it('says plainly when no evidence was retrieved', () => {
    const bare = exampleAnalysis({ report: undefined, verdict: 'Unverified' });
    const text = buildTextReport(bare);
    expect(text).toContain('Verdict: Unverified');
    expect(text).toContain('No evidence was retrieved');
  });
});
