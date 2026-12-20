/**
 * Adapter mapping tests. All fixtures are EXAMPLE payloads in the documented
 * backend shape (docs/api_contract.md) — they are NOT real predictions,
 * metrics, or search results.
 */
import {
  AdapterValidationError, analysisFromHistorySummary, analysisFromReport,
  mapHeadlines, mapHealth, mapHistorySummaries, mapModelAnalysis, mapVerifyReport,
} from '../adapter';

// EXAMPLE shape only.
const EXAMPLE_REPORT = {
  verification_id: 'example-id-1',
  input_text: 'EXAMPLE claim text',
  extracted_claims: [{
    text: 'EXAMPLE claim sentence', claim_type: 'verifiable', verifiable: true,
    entities: ['Example City'], dates: [], numbers: [], keywords: ['example'],
    search_queries: [{ kind: 'support', query: 'example' }], method: 'regex-heuristic',
  }],
  model_analysis: {
    status: 'available', predicted_label: 'REAL', real_probability: 0.8,
    fake_probability: 0.2, confidence: 0.8, model_name: 'EXAMPLE model',
    model_version: '0', latency_ms: 12, detail: null, basis: 'full_text',
  },
  original_prediction: {
    traditional: { status: 'available', predicted_label: 'REAL', confidence: 0.8 },
    distilbert: {
      status: 'unavailable', predicted_label: null, real_probability: null,
      fake_probability: null, confidence: null, model_name: null,
      model_version: null, latency_ms: null,
      detail: 'EXAMPLE: DL model not exported yet', basis: 'full_text',
    },
  },
  evidence: [{
    title: 'EXAMPLE source', publisher: 'example.org', url: 'https://example.org/a',
    published_at: null, snippet: 'EXAMPLE snippet', relation: 'SUPPORTS',
    relation_confidence: null, relation_method: 'heuristic-example',
    credibility: 0.9, credibility_category: 'known_news_or_institution',
    credibility_reasons: ['EXAMPLE reason'], relevance: 0.7, claim_index: 0,
    domain: 'example.org', provider: 'example', source_type: 'fact_check',
    headline_only: false, fact_check_rating: 'EXAMPLE rating',
    evidence_text: 'EXAMPLE evidence text', is_primary_source: false,
    is_syndicated_copy: false,
  }],
  verdict: 'LIKELY_REAL',
  verdict_label: 'Likely Real',
  explanation: 'EXAMPLE explanation',
  sources: ['https://example.org/a'],
  search_status: 'ok',
  decision_scores: {
    support_score: 0.85, contradict_score: 0.05, strong_threshold: 0.7,
    supporting_domains: ['example.org'], contradicting_domains: [],
  },
  timings: { total_ms: 1234 },
  created_at: '2026-01-01T00:00:00Z',
  extraction: null,
};

describe('mapVerifyReport (EXAMPLE fixture)', () => {
  it('maps verdict, model, DL model, evidence and decision scores', () => {
    const report = mapVerifyReport(EXAMPLE_REPORT);
    expect(report.verificationId).toBe('example-id-1');
    expect(report.verdict).toBe('LIKELY_REAL');
    expect(report.verdictLabel).toBe('Likely Real');
    expect(report.model.predictedLabel).toBe('REAL');
    expect(report.model.confidence).toBe(0.8);
    expect(report.dlModel?.status).toBe('unavailable');
    expect(report.dlModel?.confidence).toBeNull(); // null stays null
    expect(report.evidence).toHaveLength(1);
    expect(report.evidence[0].relationConfidence).toBeNull(); // never invented
    expect(report.evidence[0].factCheckRating).toBe('EXAMPLE rating');
    expect(report.supportScore).toBe(0.85);
    expect(report.contradictScore).toBe(0.05);
    expect(report.strongThreshold).toBe(0.7);
    expect(report.claims[0].entities).toEqual(['Example City']);
  });

  it('rejects malformed payloads instead of guessing a verdict', () => {
    expect(() => mapVerifyReport(null)).toThrow(AdapterValidationError);
    expect(() => mapVerifyReport({ verdict: 'LIKELY_REAL' })).toThrow(AdapterValidationError);
    expect(() => mapVerifyReport({ verification_id: 'x', verdict: 'MAYBE' })).toThrow(AdapterValidationError);
  });

  it('drops evidence items without title/url and defaults relation to NEUTRAL', () => {
    const report = mapVerifyReport({
      ...EXAMPLE_REPORT,
      evidence: [{ title: '', url: 'https://example.org' }, { title: 'T', url: 'https://example.org/b', relation: '???' }],
    });
    expect(report.evidence).toHaveLength(1);
    expect(report.evidence[0].relation).toBe('NEUTRAL');
  });
});

describe('analysisFromReport (EXAMPLE fixture)', () => {
  it('derives legacy fields only from real report fields', () => {
    const analysis = analysisFromReport(mapVerifyReport(EXAMPLE_REPORT), 'Politics', undefined, 'text');
    expect(analysis.verdict).toBe('Likely Real');
    expect(analysis.status).toBe('verified');
    expect(analysis.score).toBe(85); // decision-score strength, documented
    expect(analysis.confidence).toBe(80); // ML confidence %, not certainty
    expect(analysis.signals.source).toBe(90); // mean credibility %
    expect(analysis.signals.factdb).toBe(100); // 1/1 fact_check evidence
    expect(analysis.signals.clickbait).toBe(0); // not measured by backend
    expect(analysis.report?.verificationId).toBe('example-id-1');
    expect(analysis.category).toBe('Politics');
    expect(analysis.inputKind).toBe('text');
    expect(analysis.sources[0].url).toBe('https://example.org/a');
  });

  it('UNVERIFIED maps to insufficient-evidence with null ML confidence kept null', () => {
    const report = mapVerifyReport({
      ...EXAMPLE_REPORT,
      verdict: 'UNVERIFIED', verdict_label: 'Unverified',
      model_analysis: { status: 'unavailable', predicted_label: null, confidence: null, detail: 'EXAMPLE' },
      decision_scores: {},
      evidence: [],
    });
    const analysis = analysisFromReport(report);
    expect(analysis.verdict).toBe('Unverified');
    expect(analysis.status).toBe('insufficient-evidence');
    expect(analysis.confidence).toBeNull();
    expect(analysis.score).toBe(0); // no decision scores reported
    expect(report.supportScore).toBeNull();
  });
});

describe('mapModelAnalysis', () => {
  it('nulls out-of-range probabilities rather than clamping/inventing', () => {
    const model = mapModelAnalysis({ status: 'available', predicted_label: 'FAKE', confidence: 1.5, real_probability: -0.2 });
    expect(model.confidence).toBeNull();
    expect(model.realProbability).toBeNull();
    expect(mapModelAnalysis(undefined).status).toBe('unavailable');
  });
});

describe('headlines / health / history (EXAMPLE fixtures)', () => {
  it('maps headlines and filters invalid items', () => {
    const headlines = mapHeadlines({
      status: 'ok',
      results: [
        { title: 'EXAMPLE headline', url: 'https://example.org/h', publisher: 'Example', published_at: null },
        { title: '', url: 'https://example.org/x' },
      ],
    });
    expect(headlines).toEqual([{
      title: 'EXAMPLE headline', url: 'https://example.org/h',
      publisher: 'Example', publishedAt: null,
    }]);
    expect(() => mapHeadlines({ nope: true })).toThrow(AdapterValidationError);
  });

  it('maps health booleans only', () => {
    const health = mapHealth({
      status: 'ok', model_available: true, search_configured: false,
      providers: { tavily: false, google_news_rss: true, bogus: 'yes' },
    });
    expect(health.modelAvailable).toBe(true);
    expect(health.searchConfigured).toBe(false);
    expect(health.providers).toEqual({ tavily: false, google_news_rss: true });
  });

  it('history summaries become report-less Analyses', () => {
    const summaries = mapHistorySummaries({
      count: 1,
      items: [{
        verification_id: 'example-id-2', input_text_preview: 'EXAMPLE preview',
        verdict: 'UNVERIFIED', verdict_label: 'Unverified',
        created_at: '2026-01-01T00:00:00Z',
      }],
    });
    const analysis = analysisFromHistorySummary(summaries[0]);
    expect(analysis.report).toBeUndefined();
    expect(analysis.confidence).toBeNull();
    expect(analysis.status).toBe('insufficient-evidence');
    expect(analysis.verdict).toBe('Unverified');
  });
});
