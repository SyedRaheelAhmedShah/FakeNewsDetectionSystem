import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, Share, Text, View } from 'react-native';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Landmark,
  MessageCircle,
  Scale,
  Share2,
  TriangleAlert,
} from 'lucide-react-native';
import {
  Banner,
  Bar,
  Body,
  Btn,
  Card,
  Chip,
  Divider,
  EmptyState,
  Eyebrow,
  Field,
  IconButton,
  Row,
  Screen,
  VerdictBadge,
} from '../../components/common/ui';
import {
  SectionCard,
  formatDateTime,
  formatDurationMs,
  formatPercent,
  formatScore,
  humanize,
  relativeTime,
} from '../../components/common/sections';
import Gauge, { EvidenceMeter } from '../../components/charts/Gauge';
import { VerdictIcon } from '../../components/common/Icons';
import { SIGNAL_LABELS } from '../../constants/index';
import { relationColor, relationSoft, space, tint, tokens, typeScale, useTheme, verdictColor, verdictSoft } from '../../theme';
import type { Analysis, EvidenceRelation, EvidenceUI, ModelAnalysisUI, Weights } from '../../types/index';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { saveFeedback } from '../../store/slices/chatSlice';
import { toggleBookmark } from '../../store/slices/historySlice';
import { buildTextReport, requestReportPdf } from '../../services/featuresApi';
import { isBackendPendingError } from '../../services/discuss';

/**
 * Result / evidence report.
 *
 * Honesty rules enforced here:
 *  - The verdict is the backend evidence verdict (Likely Real / Likely False /
 *    Unverified). ML output is shown separately as a writing-style signal.
 *  - Null confidence/probability is rendered as "unavailable", never as %.
 *  - Demo and legacy records are labelled as such; legacy scores are never
 *    presented as backend evidence scores.
 */

// Splits text so detected manipulative phrases can be highlighted (legacy/demo).
const segments = (text: string, phrases: string[]) => {
  if (!phrases.length) return [{ t: text, hl: false }];
  const esc = phrases.map(p =>
    p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]"),
  );
  const re = new RegExp(`(${esc.join('|')})`, 'gi');
  return text
    .split(re)
    .map((t, i) => ({ t, hl: i % 2 === 1 }))
    .filter(s => s.t.length > 0);
};

const RELATION_ORDER: { relation: EvidenceRelation; title: string; empty: string }[] = [
  { relation: 'SUPPORTS', title: 'Supports the claim', empty: 'No supporting evidence was retrieved.' },
  { relation: 'CONTRADICTS', title: 'Contradicts the claim', empty: 'No contradicting evidence was retrieved.' },
  { relation: 'NEUTRAL', title: 'Neutral / related', empty: 'No neutral related sources.' },
];

function buildShareText(a: Analysis): string {
  const r = a.report;
  const lines: string[] = [
    'VeriCheck evidence report',
    `Verdict: ${r?.verdictLabel ?? a.verdict}${a.status === 'demo' ? ' (demo record — not verified)' : ''}`,
    '',
    `Claim: ${a.text}`,
    '',
    `Why: ${r?.explanation ?? a.explanation}`,
  ];
  if (r) {
    const support = formatScore(r.supportScore);
    const contradict = formatScore(r.contradictScore);
    if (support || contradict) {
      lines.push(
        '',
        `Weighted evidence scores — supporting: ${support ?? 'not scored'}, contradicting: ${contradict ?? 'not scored'} (not percentages).`,
      );
    }
    if (r.model.status === 'available' && r.model.predictedLabel) {
      lines.push(
        `Writing-style model signal: resembles ${r.model.predictedLabel === 'REAL' ? 'real' : 'fake'} news` +
          `${r.model.confidence != null ? ` (model confidence ${formatPercent(r.model.confidence)})` : ''} — a style signal, not the verdict.`,
      );
    }
    if (r.evidence.length) {
      lines.push('', 'Evidence:');
      for (const e of r.evidence.slice(0, 8)) {
        lines.push(`- [${e.relation}] ${e.title}${e.publisher ? ` (${e.publisher})` : ''} ${e.url}`);
      }
    } else {
      lines.push('', 'Evidence: none retrieved.');
    }
  } else if (a.sources.length) {
    lines.push('', 'Sources:');
    for (const s of a.sources.slice(0, 8)) lines.push(`- ${s.title} ${s.url}`);
  }
  lines.push('', formatDateTime(a.ts));
  return lines.join('\n');
}

export default function ResultView({
  a,
  onBack,
  onDiscuss,
  onTimeline,
  topNotice,
}: {
  a: Analysis;
  onBack: () => void;
  onDiscuss?: () => void;
  onTimeline?: () => void;
  /** Optional status banner (e.g. full report loading/failed) under the header. */
  topNotice?: React.ReactNode;
}) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const saved = useAppSelector(s => s.history.bookmarkIds.includes(a.id));
  const displayName = useAppSelector(s => s.auth.user?.name ?? 'VeriCheck user');
  const feedback = useAppSelector(s => s.chat.feedback[a.id]);
  const [comment, setComment] = useState(feedback?.comment ?? '');

  const report = a.report;
  const col = verdictColor(c, a.verdict);
  const isDemo = a.status === 'demo';
  const shareText = useMemo(() => buildShareText(a), [a]);

  const share = () =>
    Share.share({ title: 'VeriCheck evidence report', message: shareText }).catch(() =>
      Alert.alert('Share failed', 'Please retry.'),
    );
  // No clipboard dependency: copying goes through the system share sheet,
  // which includes Copy on both platforms. Labelled honestly in the UI.
  const copyReport = () =>
    Share.share({ title: 'Copy VeriCheck report', message: shareText }).catch(() =>
      Alert.alert('Copy failed', 'Please retry.'),
    );

  const exportText = () =>
    Share.share({ title: 'VeriCheck report (text)', message: buildTextReport(a) }).catch(() =>
      Alert.alert('Export failed', 'Please retry.'),
    );
  const exportPdf = async () => {
    try {
      const pdf = await requestReportPdf(a.id, { displayName });
      await Linking.openURL(pdf.url);
    } catch (e) {
      Alert.alert(
        isBackendPendingError(e) ? 'PDF export: backend update pending' : 'PDF export unavailable',
        'The formatted text report export works now; server-generated PDF arrives with the backend phase.',
      );
    }
  };

  const openUrl = (url: string) => {
    if (!/^https?:\/\//i.test(url)) {
      Alert.alert('Link unavailable', 'This source link is not a valid web address.');
      return;
    }
    Linking.openURL(url).catch(() =>
      Alert.alert('Could not open link', 'The source could not be opened on this device.'),
    );
  };

  const evidenceByRelation = useMemo(() => {
    const grouped: Record<EvidenceRelation, EvidenceUI[]> = {
      SUPPORTS: [],
      CONTRADICTS: [],
      NEUTRAL: [],
    };
    for (const e of report?.evidence ?? []) grouped[e.relation]?.push(e);
    return grouped;
  }, [report]);

  const searchStatusNote = (() => {
    switch (report?.searchStatus) {
      case 'ok':
        return null;
      case 'unavailable':
        return 'Evidence search was unavailable (no provider configured or reachable), so the verdict is Unverified rather than guessed.';
      case 'error':
        return 'Evidence search hit an error, so treat this verdict with caution and retry when the backend is healthy.';
      case 'not_run':
        return 'Evidence search was not run for this input (for example, no verifiable claim was extracted).';
      default:
        return report?.searchStatus ? `Search status: ${report.searchStatus}.` : null;
    }
  })();

  const extractionNote = (() => {
    const ex = report?.extraction;
    if (!ex) return null;
    const parts = ['kind', 'method', 'status', 'filename', 'file_name']
      .map(k => (typeof ex[k] === 'string' ? `${humanize(k)}: ${ex[k] as string}` : null))
      .filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
  })();

  return (
    <Screen>
      {/* Header actions */}
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton label="Back" variant="soft" onPress={onBack}>
          <ArrowLeft color={c.text} size={tokens.size.icon} />
        </IconButton>
        <Row style={{ gap: space(8) }}>
          <IconButton
            label={saved ? 'Remove bookmark' : 'Bookmark this report'}
            variant="soft"
            onPress={() => dispatch(toggleBookmark(a.id))}>
            <Bookmark
              color={saved ? c.pri : c.muted}
              fill={saved ? c.pri : 'transparent'}
              size={tokens.size.icon}
            />
          </IconButton>
          <IconButton label="Share report" variant="soft" onPress={share}>
            <Share2 color={c.text} size={tokens.size.icon} />
          </IconButton>
        </Row>
      </Row>

      {topNotice}

      {isDemo ? (
        <Banner
          tone="warning"
          title="Demo record — not verified"
          message="This record was created in demo mode. No evidence was retrieved and no model was run, so it has no real verdict."
        />
      ) : null}

      {!report && !isDemo ? (
        <Banner
          tone="info"
          title="Saved summary"
          message="This is a locally saved or legacy record without the full backend evidence report. Run a new verification for current evidence."
        />
      ) : null}

      {/* Verdict hero */}
      <Card
        style={{
          gap: space(12),
          backgroundColor: verdictSoft(c, a.verdict),
          borderColor: tint(col, '59'),
          paddingVertical: space(20),
        }}>
        <Row style={{ gap: space(14), alignItems: 'flex-start' }}>
          <View
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tint(col, '26'),
              borderWidth: tokens.border.thin,
              borderColor: tint(col, '59'),
            }}>
            <VerdictIcon verdict={a.verdict} color={col} size={32} />
          </View>
          <View style={{ flex: 1, gap: space(6) }}>
            <Eyebrow>Evidence verdict</Eyebrow>
            <Body style={{ ...typeScale.h1, color: col }}>
              {report?.verdictLabel ?? a.verdict}
            </Body>
            <Body style={typeScale.bodySmall}>{report?.explanation ?? a.explanation}</Body>
          </View>
        </Row>

        {report ? (
          <EvidenceMeter
            supportScore={report.supportScore}
            contradictScore={report.contradictScore}
            strongThreshold={report.strongThreshold}
          />
        ) : a.confidence !== null ? (
          <View style={{ alignItems: 'center', gap: space(4) }}>
            <Gauge score={a.score} color={col} label="saved legacy score" size={140} />
            <Body muted style={typeScale.caption}>
              Legacy record: saved confidence {a.confidence}%. This is not a backend evidence
              score.
            </Body>
          </View>
        ) : (
          <Body muted style={typeScale.caption}>
            Confidence unavailable — no score is shown rather than a guessed one.
          </Body>
        )}

        <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
          <VerdictBadge verdict={a.verdict} label={report?.verdictLabel} />
          {a.inputKind ? <Chip label={`Input: ${a.inputKind}`} color={c.pri} /> : null}
          {a.category && a.category !== 'All' ? <Chip label={a.category} color={c.muted} /> : null}
          {report?.searchStatus ? (
            <Chip
              label={`Search: ${report.searchStatus}`}
              color={report.searchStatus === 'ok' ? c.ok : c.warn}
            />
          ) : null}
          {report && formatDurationMs(report.totalMs) ? (
            <Chip label={`Took ${formatDurationMs(report.totalMs)}`} color={c.muted} />
          ) : null}
        </Row>
        <Body muted style={typeScale.caption}>
          {formatDateTime(a.ts)} · {relativeTime(a.ts)}
          {saved ? ' · Saved' : ''}
        </Body>
        {searchStatusNote ? <Banner tone="warning" message={searchStatusNote} /> : null}
      </Card>

      {onDiscuss ? (
        <Card style={{ gap: space(10) }}>
          <Body style={typeScale.bodyStrong}>Discuss this result</Body>
          <Body muted style={typeScale.bodySmall}>
            Ask the assistant about this report and its evidence.
          </Body>
          <Btn
            title="Discuss result"
            variant="secondary"
            iconNode={<MessageCircle color={c.text} size={tokens.size.icon} />}
            onPress={onDiscuss}
          />
          {onTimeline ? (
            <Btn title="Claim timeline" variant="ghost" onPress={onTimeline} />
          ) : null}
          <Btn title="Export report (text)" variant="ghost" onPress={exportText} />
          <Btn title="Export report (PDF)" variant="ghost" onPress={() => void exportPdf()} />
        </Card>
      ) : null}

      {/* Analysed text / attachment */}
      <SectionCard title="Analysed text">
        {a.attachment ? (
          <Row style={{ gap: space(10) }}>
            <FileText color={c.pri} size={tokens.size.icon} />
            <View style={{ flex: 1 }}>
              <Body style={{ ...typeScale.bodySmall, fontWeight: '700' }}>{a.attachment.name}</Body>
              <Body muted style={typeScale.caption}>
                {report
                  ? 'Text was extracted by the backend and verified below.'
                  : 'Selected file metadata only; contents were not analysed in this record.'}
              </Body>
            </View>
          </Row>
        ) : null}
        {extractionNote ? (
          <Body muted style={typeScale.caption}>
            Extraction — {extractionNote}
          </Body>
        ) : null}
        <Text style={{ ...typeScale.body, color: c.text }}>
          {segments(a.text, a.phrases).map((s, i) => (
            <Text
              key={i}
              style={s.hl ? { backgroundColor: tint(c.bad, '38'), fontWeight: '700' } : undefined}>
              {s.t}
            </Text>
          ))}
        </Text>
        {a.phrases.length ? (
          <>
            <Divider label="Flagged wording" />
            <Row style={{ flexWrap: 'wrap', gap: space(6) }}>
              {a.phrases.map(p => (
                <Chip key={p} label={p} color={c.bad} />
              ))}
            </Row>
            <Body muted style={typeScale.caption}>
              Manipulative wording patterns are a style signal only — they do not prove a claim
              false.
            </Body>
          </>
        ) : null}
      </SectionCard>

      {/* Claim breakdown */}
      {report ? (
        <SectionCard
          title="Claims extracted"
          subtitle="The backend breaks the input into checkable claims before searching.">
          {report.claims.length === 0 ? (
            <EmptyState
              title="No verifiable claims extracted"
              message="The input may be opinion, too short, or contain no checkable factual claim — so the verdict stays Unverified."
            />
          ) : (
            report.claims.map((claim, i) => (
              <View
                key={`${claim.text}-${i}`}
                style={{
                  gap: space(6),
                  paddingVertical: space(10),
                  borderBottomWidth: i === report.claims.length - 1 ? 0 : 1,
                  borderBottomColor: c.line,
                }}>
                <Body style={{ ...typeScale.bodySmall, fontWeight: '600' }}>{claim.text}</Body>
                <Row style={{ flexWrap: 'wrap', gap: space(6) }}>
                  <Chip
                    label={claim.verifiable ? 'Verifiable' : 'Not verifiable'}
                    color={claim.verifiable ? c.ok : c.warn}
                  />
                  {claim.claimType ? <Chip label={humanize(claim.claimType)} color={c.muted} /> : null}
                  {claim.entities.slice(0, 4).map(e => (
                    <Chip key={`e-${e}`} label={e} color={c.pri} />
                  ))}
                  {claim.dates.slice(0, 3).map(d => (
                    <Chip key={`d-${d}`} label={d} color={c.muted} />
                  ))}
                  {claim.numbers.slice(0, 3).map(n => (
                    <Chip key={`n-${n}`} label={n} color={c.muted} />
                  ))}
                </Row>
                {claim.method ? (
                  <Body muted style={typeScale.caption}>
                    Extraction method: {claim.method}
                  </Body>
                ) : null}
              </View>
            ))
          )}
        </SectionCard>
      ) : null}

      {/* Model analysis */}
      {report ? (
        <SectionCard
          title="Model analysis"
          subtitle="Writing-style signal only — not the verdict. Retrieved evidence outweighs this signal.">
          <ModelBlock title="Traditional model" model={report.model} />
          {report.dlModel ? (
            <>
              <Divider />
              <ModelBlock title="Deep-learning model" model={report.dlModel} />
            </>
          ) : (
            <Body muted style={typeScale.caption}>
              No deep-learning model result in this report.
            </Body>
          )}
        </SectionCard>
      ) : null}

      {/* Legacy model cards (only when there is no backend report) */}
      {!report && a.modelPredictions?.length ? (
        <SectionCard title="Traditional Machine Learning" subtitle="Saved legacy results.">
          {a.modelPredictions.map(m => (
            <Row key={m.name} style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Body style={typeScale.bodySmall}>{m.name}</Body>
              <Body
                style={{
                  ...typeScale.bodySmall,
                  fontWeight: '700',
                  color: m.prediction === 'Real' ? c.ok : m.prediction === 'Fake' ? c.bad : c.muted,
                }}>
                {m.prediction ?? m.status}
              </Body>
            </Row>
          ))}
        </SectionCard>
      ) : null}
      {!report && a.transformerPredictions?.length ? (
        <SectionCard title="Transformer-Based Deep Learning" subtitle="Saved legacy results.">
          {a.transformerPredictions.map(m => (
            <View key={m.kind} style={{ gap: space(4) }}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Body style={{ ...typeScale.bodySmall, fontWeight: '700' }}>{m.name}</Body>
                <Body
                  style={{
                    ...typeScale.bodySmall,
                    fontWeight: '700',
                    color:
                      m.prediction === 'Real' || m.prediction === 'True'
                        ? c.ok
                        : m.prediction === 'Fake' ||
                            m.prediction === 'False' ||
                            m.prediction === 'Pants on Fire'
                          ? c.bad
                          : m.prediction
                            ? c.warn
                            : c.muted,
                  }}>
                  {m.prediction ?? 'Unavailable'}
                </Body>
              </Row>
              {m.probability != null ? (
                <Body muted style={typeScale.caption}>
                  Model score: {m.probability.toFixed(1)}% (not factual confidence)
                </Body>
              ) : null}
              {m.truncated ? (
                <Body muted style={typeScale.caption}>
                  Only the first {m.tokenLimit} tokens were analysed.
                </Body>
              ) : null}
              {m.reason ? (
                <Body muted style={typeScale.caption}>
                  {m.reason}
                </Body>
              ) : null}
              {m.kind === 'liar' ? (
                <Body muted style={typeScale.caption}>
                  Six-class prediction trained on English claims; excluded from binary voting.
                </Body>
              ) : null}
            </View>
          ))}
        </SectionCard>
      ) : null}
      {!report && a.binaryModelsAvailable != null ? (
        <SectionCard title="Binary Ensemble" subtitle="Saved legacy results.">
          <Body
            style={{
              fontWeight: '700',
              color:
                a.binaryEnsemblePrediction === 'Real'
                  ? c.ok
                  : a.binaryEnsemblePrediction === 'Fake'
                    ? c.bad
                    : c.muted,
            }}>
            {a.binaryModelsAvailable === 0
              ? 'No models available'
              : (a.binaryEnsemblePrediction ?? 'No majority prediction')}
          </Body>
          <Body muted style={typeScale.bodySmall}>
            {a.binaryModelsAvailable}/5 binary models available · {a.binaryEnsembleVotes?.Real ?? 0}{' '}
            Real · {a.binaryEnsembleVotes?.Fake ?? 0} Fake
          </Body>
          <Body muted style={typeScale.caption}>
            LIAR is reported separately. Model agreement does not establish factual accuracy.
          </Body>
        </SectionCard>
      ) : null}
      {!report && (a.modelMargin != null || a.modelTerms?.length) ? (
        <SectionCard title="Model signals" subtitle="Saved legacy results.">
          {a.modelMargin != null ? (
            <Body style={typeScale.bodySmall}>
              Signed SVM margin: {a.modelMargin.toFixed(3)} (not a probability)
            </Body>
          ) : null}
          {a.modelTerms?.map(t => (
            <Body key={t.term} style={typeScale.bodySmall}>
              {t.term}: {t.weight.toFixed(3)}
            </Body>
          ))}
        </SectionCard>
      ) : null}
      {!report && (a.agentTrace?.length || a.researchStatus) ? (
        <SectionCard title="Research trace" subtitle="Saved legacy record.">
          {a.agentTrace?.map(step => (
            <Body key={step.agent} muted style={typeScale.bodySmall}>
              {step.agent}: {step.status}
            </Body>
          ))}
          {a.researchStatus ? (
            <Body muted style={typeScale.bodySmall}>
              Web: {a.researchStatus.web} · Fact-check: {a.researchStatus.factcheck} · Public
              sources: {a.researchStatus.public ?? 'not run'}
            </Body>
          ) : null}
        </SectionCard>
      ) : null}

      {/* Demo wording signals */}
      {isDemo ? (
        <SectionCard
          title="Illustrative wording signals (not evidence)"
          subtitle="Demo-only pattern scan. These numbers cannot establish truth.">
          {(Object.keys(SIGNAL_LABELS) as (keyof Weights)[])
            .filter(k => k === 'clickbait')
            .map(k => {
              const v = a.signals[k];
              const sc = v >= 70 ? c.ok : v >= 45 ? c.warn : c.bad;
              return (
                <View key={k} style={{ gap: space(6) }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Body style={{ ...typeScale.caption, fontWeight: '700' }}>{SIGNAL_LABELS[k]}</Body>
                    <Body style={{ ...typeScale.caption, fontWeight: '800', color: sc }}>{v}</Body>
                  </Row>
                  <Bar value={v} color={sc} label={`${SIGNAL_LABELS[k]} ${v} of 100 (demo)`} />
                </View>
              );
            })}
        </SectionCard>
      ) : null}

      {/* Evidence */}
      {report ? (
        <SectionCard
          title="Evidence"
          subtitle={`${report.evidence.length} source${report.evidence.length === 1 ? '' : 's'} retrieved. Headline-only items never decide a verdict on their own.`}>
          {report.evidence.length === 0 ? (
            <EmptyState
              title="No evidence retrieved"
              message="No sources were found or search was unavailable, so the claim is Unverified — not assumed true or false."
              iconNode={<Globe color={c.muted} size={26} />}
            />
          ) : (
            RELATION_ORDER.map(({ relation, title, empty }) => {
              const items = evidenceByRelation[relation];
              const rc = relationColor(c, relation);
              return (
                <View key={relation} style={{ gap: space(10) }}>
                  <Row style={{ gap: space(8) }}>
                    <Scale color={rc} size={tokens.size.iconSmall} />
                    <Body style={{ ...typeScale.bodyStrong, color: rc }}>
                      {title} ({items.length})
                    </Body>
                  </Row>
                  {items.length === 0 ? (
                    <Body muted style={typeScale.caption}>
                      {empty}
                    </Body>
                  ) : (
                    items.map((e, i) => (
                      <EvidenceCard key={`${e.url}-${i}`} evidence={e} onOpen={() => openUrl(e.url)} />
                    ))
                  )}
                </View>
              );
            })
          )}
          {report.supportingDomains.length || report.contradictingDomains.length ? (
            <>
              <Divider label="Independent domains" />
              {report.supportingDomains.length ? (
                <Body style={typeScale.bodySmall}>
                  Supporting: {report.supportingDomains.join(', ')}
                </Body>
              ) : null}
              {report.contradictingDomains.length ? (
                <Body style={typeScale.bodySmall}>
                  Contradicting: {report.contradictingDomains.join(', ')}
                </Body>
              ) : null}
            </>
          ) : null}
        </SectionCard>
      ) : a.sources.length ? (
        <SectionCard title="Retrieved sources and search leads" subtitle="Saved legacy record.">
          {a.sources.map(s => (
            <Pressable
              key={s.url}
              onPress={() => openUrl(s.url)}
              accessibilityRole="link"
              accessibilityLabel={`Open ${s.title}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space(12),
                minHeight: tokens.touch,
                paddingVertical: space(9),
                opacity: pressed ? tokens.opacity.pressed : 1,
              })}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: tokens.radius.sm + 2,
                  backgroundColor: c.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Globe color={c.pri} size={tokens.size.icon} />
              </View>
              <View style={{ flex: 1, gap: space(2) }}>
                <Body style={{ ...typeScale.bodySmall, fontWeight: '700' }}>{s.title}</Body>
                <Body muted numberOfLines={2} style={typeScale.caption}>
                  {s.url} · {s.note}
                </Body>
              </View>
              <ExternalLink color={c.muted} size={tokens.size.iconSmall} />
            </Pressable>
          ))}
        </SectionCard>
      ) : !isDemo ? (
        <SectionCard title="Evidence">
          <Body muted style={typeScale.bodySmall}>
            No evidence or source credibility assessment is available for this record.
          </Body>
        </SectionCard>
      ) : null}

      {/* Share / copy / bookmark */}
      <SectionCard title="Share this report">
        <Btn
          title="Share report"
          iconNode={<Share2 color={c.onPrimary} size={tokens.size.icon} />}
          onPress={share}
        />
        <Btn
          title="Copy report (via share sheet)"
          variant="secondary"
          iconNode={<Copy color={c.text} size={tokens.size.icon} />}
          onPress={copyReport}
        />
        <Btn
          title={saved ? 'Saved to bookmarks' : 'Bookmark report'}
          variant="ghost"
          iconNode={
            <Bookmark color={saved ? c.pri : c.muted} fill={saved ? c.pri : 'transparent'} size={tokens.size.icon} />
          }
          onPress={() => dispatch(toggleBookmark(a.id))}
        />
      </SectionCard>

      {/* Feedback (preserved) */}
      <SectionCard title="Was this result helpful?">
        <Field
          label="Optional comment"
          value={comment}
          onChangeText={setComment}
          maxLength={500}
        />
        <Row>
          <Btn
            title="Helpful"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => dispatch(saveFeedback({ id: a.id, helpful: true, comment }))}
          />
          <Btn
            title="Not helpful"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => dispatch(saveFeedback({ id: a.id, helpful: false, comment }))}
          />
        </Row>
        {feedback ? (
          <Body muted style={typeScale.caption}>
            Feedback saved locally: {feedback.helpful ? 'Helpful' : 'Not helpful'}
          </Body>
        ) : null}
      </SectionCard>
    </Screen>
  );
}

/* ------------------------------ Model block ------------------------------- */

function ModelBlock({ title, model }: { title: string; model: ModelAnalysisUI }) {
  const { c } = useTheme();
  const available = model.status === 'available';
  const realPct = formatPercent(model.realProbability);
  const fakePct = formatPercent(model.fakeProbability);
  const confidencePct = formatPercent(model.confidence);
  return (
    <View style={{ gap: space(8) }}>
      <Row style={{ gap: space(8), flexWrap: 'wrap' }}>
        <Cpu color={c.pri} size={tokens.size.iconSmall} />
        <Body style={typeScale.bodyStrong}>{title}</Body>
        <Chip
          label={available ? 'Available' : 'Unavailable'}
          color={available ? c.ok : c.warn}
        />
        {model.basis === 'headline_only' ? (
          <Chip label="Headline text only" color={c.warn} />
        ) : null}
      </Row>

      {available && model.predictedLabel ? (
        <Body style={typeScale.bodySmall}>
          Writing style resembles{' '}
          <Body
            style={{
              ...typeScale.bodySmall,
              fontWeight: '800',
              color: model.predictedLabel === 'REAL' ? c.likelyReal : c.likelyFalse,
            }}>
            {model.predictedLabel === 'REAL' ? 'real news' : 'fake news'}
          </Body>{' '}
          — a style signal, not a fact-check.
        </Body>
      ) : (
        <Body muted style={typeScale.bodySmall}>
          {model.detail ??
            'This model did not produce a prediction for this input. No score is shown rather than a guessed one.'}
        </Body>
      )}

      {available && (model.realProbability != null || model.fakeProbability != null) ? (
        <View style={{ gap: space(8) }}>
          {model.realProbability != null ? (
            <View style={{ gap: space(4) }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={{ ...typeScale.caption, fontWeight: '700', color: c.likelyReal }}>
                  Real-style probability
                </Body>
                <Body muted style={typeScale.caption}>
                  {realPct}
                </Body>
              </Row>
              <Bar
                value={(model.realProbability <= 1 ? model.realProbability * 100 : model.realProbability)}
                color={c.likelyReal}
                label={`Real-style probability ${realPct}`}
              />
            </View>
          ) : null}
          {model.fakeProbability != null ? (
            <View style={{ gap: space(4) }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={{ ...typeScale.caption, fontWeight: '700', color: c.likelyFalse }}>
                  Fake-style probability
                </Body>
                <Body muted style={typeScale.caption}>
                  {fakePct}
                </Body>
              </Row>
              <Bar
                value={(model.fakeProbability <= 1 ? model.fakeProbability * 100 : model.fakeProbability)}
                color={c.likelyFalse}
                label={`Fake-style probability ${fakePct}`}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <Body muted style={typeScale.caption}>
        {[
          model.modelName ? `Model: ${model.modelName}${model.modelVersion ? ` (${model.modelVersion})` : ''}` : null,
          confidencePct ? `Model confidence: ${confidencePct} (style certainty, not factual certainty)` : 'Model confidence: unavailable',
          formatDurationMs(model.latencyMs) ? `Latency: ${formatDurationMs(model.latencyMs)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Body>
      {available && model.detail ? (
        <Body muted style={typeScale.caption}>
          {model.detail}
        </Body>
      ) : null}
    </View>
  );
}

/* ----------------------------- Evidence card ------------------------------ */

function EvidenceCard({ evidence: e, onOpen }: { evidence: EvidenceUI; onOpen: () => void }) {
  const { c } = useTheme();
  const rc = relationColor(c, e.relation);
  const credibility = formatScore(e.credibility);
  const relationPct = formatPercent(e.relationConfidence);
  const snippet = (e.snippet || e.evidenceText || '').trim();
  return (
    <View
      style={{
        gap: space(8),
        padding: tokens.spacing.regular,
        borderRadius: tokens.radius.md,
        borderWidth: tokens.border.thin,
        borderColor: tint(rc, '59'),
        backgroundColor: relationSoft(c, e.relation),
      }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="link"
        accessibilityLabel={`Open source: ${e.title}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          gap: space(10),
          minHeight: tokens.touch,
          alignItems: 'flex-start',
          opacity: pressed ? tokens.opacity.pressed : 1,
        })}>
        <View style={{ flex: 1, gap: space(3) }}>
          <Body style={{ ...typeScale.bodySmall, fontWeight: '700' }}>{e.title}</Body>
          <Body muted numberOfLines={1} style={typeScale.caption}>
            {[e.publisher ?? e.domain, e.publishedAt ? relativeTime(e.publishedAt) : null]
              .filter(Boolean)
              .join(' · ')}
          </Body>
        </View>
        <ExternalLink color={rc} size={tokens.size.iconSmall} />
      </Pressable>

      {snippet ? (
        <Body numberOfLines={4} style={typeScale.bodySmall}>
          {snippet}
        </Body>
      ) : null}

      <Row style={{ flexWrap: 'wrap', gap: space(6) }}>
        <Chip
          label={`${humanize(e.credibilityCategory) || 'Unknown source'}${credibility ? ` · credibility ${credibility}` : ''}`}
          color={c.pri}
          iconNode={<Landmark color={c.pri} size={12} />}
        />
        {e.factCheckRating ? (
          <Chip
            label={`Fact-check rating: ${e.factCheckRating}`}
            color={c.info}
            iconNode={<BadgeCheck color={c.info} size={12} />}
          />
        ) : null}
        {e.isPrimarySource ? <Chip label="Primary source" color={c.ok} /> : null}
        {e.headlineOnly ? (
          <Chip
            label="Headline only"
            color={c.warn}
            iconNode={<TriangleAlert color={c.warn} size={12} />}
          />
        ) : null}
        {e.isSyndicatedCopy ? <Chip label="Syndicated copy" color={c.muted} /> : null}
        {relationPct ? (
          <Chip label={`Relation confidence ${relationPct}`} color={rc} />
        ) : null}
      </Row>

      <Body muted style={typeScale.caption}>
        {[
          e.provider ? `Via ${humanize(e.provider)}` : null,
          e.sourceType ? humanize(e.sourceType) : null,
          e.relationMethod ? `Relation: ${e.relationMethod}` : null,
          e.domain,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Body>
      {e.credibilityReasons.length ? (
        <Body muted style={typeScale.caption}>
          Credibility: {e.credibilityReasons.join('; ')}
        </Body>
      ) : null}
    </View>
  );
}
