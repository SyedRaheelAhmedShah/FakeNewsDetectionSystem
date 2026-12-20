/**
 * Discuss v2 pure-logic tests: radius snapping/slider, approximate distance
 * formatting, language detection, backend-response mapping, comment
 * sorting/validation, backend-pending detection, and the on-device
 * report-summary answers. Fixtures are EXAMPLE shapes from
 * docs/discuss_backend_contract.md — not real users or real results.
 */
import { ApiError } from '../api';
import {
  coarsenCoordinate, countComments, formatDistance, isBackendPendingError,
  localReportAnswer, mapChatReply, mapComments, mapNearbySummary,
  mapTranslation, radiusFromSlider, sliderFromRadius, snapRadiusKm,
  sortComments, validateCommentText,
} from '../discuss';
import { detectLanguage, isRtlText, resolveLanguage } from '../language';
import type { Analysis } from '../../types';
import type { DiscussComment } from '../../types/discuss';

describe('radius helpers', () => {
  it('snaps to supported chips, defaulting to 10 km', () => {
    expect(snapRadiusKm(10)).toBe(10);
    expect(snapRadiusKm(8)).toBe(10);
    expect(snapRadiusKm(2)).toBe(1);
    expect(snapRadiusKm(90)).toBe(50);
    expect(snapRadiusKm(Number.NaN)).toBe(10);
  });

  it('slider round-trips through the chips', () => {
    for (const radius of [1, 5, 10, 25, 50] as const) {
      expect(radiusFromSlider(sliderFromRadius(radius))).toBe(radius);
    }
    expect(radiusFromSlider(-10)).toBe(1);
    expect(radiusFromSlider(500)).toBe(50);
  });

  it('formats only approximate distances', () => {
    expect(formatDistance(0.4)).toBe('<1 km away');
    expect(formatDistance(3.2)).toBe('~3 km away');
    expect(formatDistance(9.6)).toBe('~10 km away');
    expect(formatDistance(null)).toBeNull();
    expect(formatDistance(-1)).toBeNull();
  });

  it('coarsens coordinates to ~1 km precision', () => {
    expect(coarsenCoordinate(33.6007)).toBe(33.6);
    expect(coarsenCoordinate(73.0449)).toBe(73.04);
  });
});

describe('language detection (UX hint only)', () => {
  it('detects scripts', () => {
    expect(detectLanguage('یہ خبر سچ ہے یا جھوٹ؟')).toBe('ur');
    expect(detectLanguage('यह खबर सच है क्या?')).toBe('hi');
  });

  it('detects Roman Urdu and Spanish by stopwords', () => {
    expect(detectLanguage('bhai ye khabar sach hai kya, batao')).toBe('ur-Latn');
    expect(detectLanguage('¿esta noticia es verdad o es falsa?')).toBe('es');
    expect(detectLanguage('gracias, explica la evidencia por favor')).toBe('es');
  });

  it('defaults to English and respects explicit choice', () => {
    expect(detectLanguage('Why was this marked unverified?')).toBe('en');
    expect(resolveLanguage('es', 'hello there')).toBe('es');
    expect(resolveLanguage('auto', 'ye sach hai kya batao')).toBe('ur-Latn');
  });

  it('flags RTL text', () => {
    expect(isRtlText('اردو متن')).toBe(true);
    expect(isRtlText('English text')).toBe(false);
  });
});

const exampleComment = (over: Partial<DiscussComment>): DiscussComment => ({
  id: 'c1', reportId: 'r1', parentId: null, authorName: 'Example User',
  isOwn: false, text: 'Example comment', language: 'en',
  createdAt: '2026-12-21T00:00:00Z', distanceKm: 3, areaLabel: 'Rawalpindi',
  likeCount: 0, likedByMe: false, replyCount: 0, replies: [],
  citesSource: false, status: 'visible', ...over,
});

describe('comment helpers', () => {
  it('validates length', () => {
    expect(validateCommentText('  ')).toBeTruthy();
    expect(validateCommentText('hello')).toBeNull();
    expect(validateCommentText('x'.repeat(1001))).toBeTruthy();
  });

  it('sorts newest and most liked, including replies', () => {
    const a = exampleComment({ id: 'a', likeCount: 1, createdAt: '2026-12-21T01:00:00Z' });
    const b = exampleComment({
      id: 'b', likeCount: 9, createdAt: '2026-12-21T00:00:00Z',
      replies: [exampleComment({ id: 'b1', parentId: 'b' })],
    });
    expect(sortComments([a, b], 'newest').map(c => c.id)).toEqual(['a', 'b']);
    expect(sortComments([a, b], 'most_liked').map(c => c.id)).toEqual(['b', 'a']);
    expect(countComments([a, b])).toBe(3);
  });

  it('recognises backend-pending errors only for 404/501', () => {
    expect(isBackendPendingError(new ApiError('http', 'x', { status: 404 }))).toBe(true);
    expect(isBackendPendingError(new ApiError('http', 'x', { status: 501 }))).toBe(true);
    expect(isBackendPendingError(new ApiError('network', 'x'))).toBe(false);
    expect(isBackendPendingError(new Error('x'))).toBe(false);
  });
});

describe('backend response mapping (EXAMPLE contract shapes)', () => {
  it('maps chat replies and drops unsafe citations', () => {
    const reply = mapChatReply({
      answer: 'Because evidence was insufficient.',
      language: 'en',
      detected_language: 'ur-Latn',
      message_id: 'm1',
      citations: [
        { title: 'Example', url: 'https://example.com/a', publisher: 'Example News', relation: 'SUPPORTS' },
        { title: 'Bad', url: 'javascript:alert(1)' },
      ],
    });
    expect(reply.language).toBe('en');
    expect(reply.detectedLanguage).toBe('ur-Latn');
    expect(reply.citations).toHaveLength(1);
    expect(() => mapChatReply({})).toThrow();
  });

  it('maps comments with rounded distance and nested replies', () => {
    const comments = mapComments({
      comments: [{
        id: 'c1', report_id: 'r1', parent_id: null, author_name: 'Example',
        is_own: true, text: 'Salaam', language: 'ur-Latn',
        created_at: '2026-12-21T00:00:00Z', distance_km: 3, area_label: 'Rawalpindi',
        like_count: 5, liked_by_me: true, reply_count: 1, cites_source: true,
        status: 'visible',
        replies: [{
          id: 'c2', report_id: 'r1', parent_id: 'c1', author_name: 'Other',
          text: 'Reply', language: 'en', created_at: '2026-12-21T01:00:00Z',
          distance_km: 4, like_count: 0, reply_count: 0, replies: [],
        }],
      }, { junk: true }],
    });
    expect(comments).toHaveLength(1);
    expect(comments[0].isOwn).toBe(true);
    expect(comments[0].distanceKm).toBe(3);
    expect(comments[0].replies[0].parentId).toBe('c1');
  });

  it('maps nearby summary and translation', () => {
    expect(mapNearbySummary(
      { report_id: 'r1', radius_km: 10, comment_count: 7, participant_count: 4, latest_activity_at: null },
      'r1', 10,
    ).commentCount).toBe(7);
    const t = mapTranslation({
      translated_text: 'Hola', source_language: 'en', target_language: 'es', provider: 'libretranslate',
    });
    expect(t.translatedText).toBe('Hola');
    expect(() => mapTranslation({})).toThrow();
  });
});

describe('on-device report summary (never live AI)', () => {
  const analysis = {
    id: 'r1', text: 'Example claim', score: 0, verdict: 'Unverified',
    signals: { source: 0, factdb: 0, linguistic: 0, clickbait: 0 },
    phrases: [], sources: [], ts: Date.now(), status: 'insufficient-evidence',
    explanation: 'Evidence was insufficient to verify this claim.',
    confidence: null,
    report: {
      verificationId: 'r1', inputText: 'Example claim', claims: [],
      model: {
        status: 'available', predictedLabel: 'FAKE', realProbability: 0.4,
        fakeProbability: 0.6, confidence: 0.6, modelName: 'Linear SVM',
        modelVersion: null, latencyMs: 10, detail: null, basis: 'writing-style',
      },
      dlModel: null,
      evidence: [{
        title: 'Example story', publisher: 'Example News', url: 'https://example.com/x',
        publishedAt: null, snippet: '', evidenceText: '', relation: 'NEUTRAL',
        relationConfidence: null, relationMethod: 'heuristic', credibility: 0.5,
        credibilityCategory: 'medium', credibilityReasons: [], relevance: 0.5,
        claimIndex: 0, domain: 'example.com', provider: 'test', sourceType: 'news',
        headlineOnly: false, factCheckRating: null, isPrimarySource: false,
        isSyndicatedCopy: false,
      }],
      verdict: 'UNVERIFIED', verdictLabel: 'Unverified',
      explanation: 'Evidence was insufficient to verify this claim.',
      sources: [], searchStatus: 'ok', supportScore: null, contradictScore: null,
      strongThreshold: null, supportingDomains: [], contradictingDomains: [],
      totalMs: null, createdAt: new Date().toISOString(), extraction: null,
    },
  } as unknown as Analysis;

  it('answers why/evidence/unverified from the report only', () => {
    expect(localReportAnswer(analysis, 'Why this verdict?')?.text).toContain('Unverified');
    expect(localReportAnswer(analysis, 'Show the evidence')?.citations).toHaveLength(1);
    expect(localReportAnswer(analysis, 'Which sources disagree?')?.text)
      .toContain('No retrieved source directly contradicts');
    expect(localReportAnswer(undefined, 'Why?')).toBeNull();
  });
});
