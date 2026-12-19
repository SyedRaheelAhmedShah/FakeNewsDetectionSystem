import { dimension, font, radius, space } from '../../theme/tokens';
import React, {useState} from 'react';
import { Alert, Share, Linking, Text, TouchableOpacity, View } from 'react-native';
import {
  Bar,
  Body,
  Btn,
  Card,
  Eyebrow,
  Field,
  Row,
  Screen,
  VerdictBadge,
} from '../../components/common/ui';
import Gauge from '../../components/charts/Gauge';
import { SIGNAL_LABELS } from '../../constants/index';
import { tint, useTheme, verdictColor } from '../../theme/index';
import { Analysis, Weights } from '../../types/index';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {saveFeedback} from '../../store/slices/chatSlice';
import { toggleBookmark } from '../../store/slices/historySlice';

// Splits the text so that detected manipulative phrases can be highlighted
const segments = (text: string, phrases: string[]) => {
  if (!phrases.length) {
    return [{ t: text, hl: false }];
  }
  const esc = phrases.map(p =>
    p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]"),
  );
  const re = new RegExp(`(${esc.join('|')})`, 'gi');
  // split() with one capture group alternates: text, match, text, match...
  return text
    .split(re)
    .map((t, i) => ({ t, hl: i % 2 === 1 }))
    .filter(s => s.t.length > 0);
};

export default function ResultView({ a, onBack, onDiscuss }: { a: Analysis; onBack: () => void; onDiscuss?:()=>void }) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const saved = useAppSelector(s => s.history.bookmarkIds.includes(a.id));
  const feedback=useAppSelector(s=>s.chat.feedback[a.id]);
  const [comment,setComment]=useState(feedback?.comment??'');
  const share=()=>Share.share({message:`VeriCheck evidence report\n${a.verdict}\n${a.text}\n${a.explanation}\n${new Date(a.ts).toLocaleString()}`}).catch(()=>Alert.alert('Share failed','Please retry.'));
  const col = verdictColor(c, a.verdict);
  const keys = Object.keys(SIGNAL_LABELS) as (keyof Weights)[];

  return (
    <Screen>
      {onDiscuss && <Card><Body>Would you like to discuss this result with AI Assistant?</Body><Btn title="Discuss result" onPress={onDiscuss}/></Card>}
      {a.attachment && <Card><Body>{a.attachment.name}</Body><Body muted>Selected file metadata only; contents not analysed.</Body></Card>}
      <Row style={{ justifyContent: 'space-between' }}>
        <Btn
          title="Back"
          variant="ghost"
          icon="←"
          onPress={onBack}
          style={{ paddingHorizontal: space(4) }}
        />
        <Btn
          title={saved ? 'Saved' : 'Save'}
          variant="secondary"
          icon={saved ? '🔖' : '🏷️'}
          onPress={() => dispatch(toggleBookmark(a.id))}
          style={{ height: dimension(40) }}
        />
      </Row>

      <Card style={{ alignItems: 'center', paddingVertical: space(22), gap: space(14) }}>
        {a.confidence !== null && <Gauge score={a.score} color={col} />}
        <Body>{a.modelPrediction ? `Traditional ML classification: ${a.modelPrediction} (not a fact-check)` : `Traditional ML classification: ${a.modelPredictions?.some(m => m.status === 'classified') ? 'No majority prediction' : (a.modelPredictions?.[0]?.status ?? 'unavailable')}`}</Body>
        {a.modelPredictions?.[0]?.status === 'limited-text' && <Body muted>Short or unfamiliar text: prediction may be unreliable.</Body>}
        <Body>Internet verification: {a.verdict}</Body>
        <Body>{a.explanation}</Body>
        {a.agentTrace?.map(step => <Body key={step.agent} muted>{step.agent}: {step.status}</Body>)}
        {a.researchStatus && <Body muted>Web: {a.researchStatus.web} · Fact-check: {a.researchStatus.factcheck} · Public sources: {a.researchStatus.public ?? "not run"}</Body>}
        <Body muted>{a.confidence === null ? "Confidence unavailable" : `Confidence ${a.confidence}%`} · {new Date(a.ts).toLocaleString()}</Body>
        <VerdictBadge verdict={a.verdict} />
      </Card>

      <Card style={{ gap: space(6) }}>
        <Eyebrow>Analysed text</Eyebrow>
        <Text style={{ fontSize: font(14), lineHeight: font(21), color: c.text }}>
          {segments(a.text, a.phrases).map((s, i) => (
            <Text
              key={i}
              style={
                s.hl
                  ? { backgroundColor: tint(c.bad, '38'), fontWeight: '700' }
                  : undefined
              }
            >
              {s.t}
            </Text>
          ))}
        </Text>
      </Card>

      {!!a.modelPredictions?.length && (
        <Card style={{gap:space(8)}}>
          <Eyebrow>Traditional Machine Learning</Eyebrow>
          {a.modelPredictions.map(m => (
            <Row key={m.name} style={{justifyContent:'space-between', flexWrap:'wrap'}}>
              <Body>{m.name}</Body>
              <Body style={{color:m.prediction === 'Real' ? c.ok : m.prediction === 'Fake' ? c.bad : c.muted, fontWeight:'700'}}>
                {m.prediction ?? m.status}
              </Body>
            </Row>
          ))}
        </Card>
      )}
      {!!a.transformerPredictions?.length && (
        <Card style={{gap:space(10)}}>
          <Eyebrow>Transformer-Based Deep Learning</Eyebrow>
          {a.transformerPredictions.map(m => (
            <View key={m.kind} style={{gap:space(4)}}>
              <Row style={{justifyContent:'space-between',flexWrap:'wrap'}}>
                <Body style={{fontWeight:'700'}}>{m.name}</Body>
                <Body style={{fontWeight:'700', color:m.prediction === 'Real' || m.prediction === 'True' ? c.ok :
                  m.prediction === 'Fake' || m.prediction === 'False' || m.prediction === 'Pants on Fire' ? c.bad :
                  m.prediction ? c.warn : c.muted}}>{m.prediction ?? 'Unavailable'}</Body>
              </Row>
              {m.probability != null && <Body muted>Model score: {m.probability.toFixed(1)}% (not factual confidence)</Body>}
              {m.truncated && <Body muted>Only the first {m.tokenLimit} tokens were analysed.</Body>}
              {m.reason && <Body muted>{m.reason}</Body>}
              {m.kind === 'liar' && <Body muted>Six-class prediction trained on English claims; excluded from binary voting.</Body>}
            </View>
          ))}
        </Card>
      )}
      {a.binaryModelsAvailable != null && (
        <Card style={{gap:space(6)}}>
          <Eyebrow>Binary Ensemble</Eyebrow>
          <Body style={{fontWeight:'700',color:a.binaryEnsemblePrediction === 'Real' ? c.ok : a.binaryEnsemblePrediction === 'Fake' ? c.bad : c.muted}}>
            {a.binaryModelsAvailable === 0 ? 'No models available' : a.binaryEnsemblePrediction ?? 'No majority prediction'}
          </Body>
          <Body muted>{a.binaryModelsAvailable}/5 binary models available · {a.binaryEnsembleVotes?.Real ?? 0} Real · {a.binaryEnsembleVotes?.Fake ?? 0} Fake</Body>
          <Body muted>LIAR is reported separately. Model agreement does not establish factual accuracy.</Body>
        </Card>
      )}
      {!!a.modelPredictions?.length && !a.transformerPredictions && <Card><Eyebrow>Transformer-Based Deep Learning</Eyebrow><Body muted>No transformer results saved in this report. Run a new text verification after updating the backend.</Body></Card>}
      {(a.modelMargin != null || !!a.modelTerms?.length) && <Card><Eyebrow>Model signals</Eyebrow>{a.modelMargin != null && <Body>Signed SVM margin: {a.modelMargin.toFixed(3)} (not a probability)</Body>}{a.modelTerms?.map(t=><Body key={t.term}>{t.term}: {t.weight.toFixed(3)}</Body>)}</Card>}
      {a.status === 'demo' && <Card style={{ gap: space(14) }}>
        <Eyebrow>Illustrative wording signals (not evidence)</Eyebrow>
        {keys.filter(k => a.status !== 'demo' || k === 'clickbait').map(k => {
          const v = a.signals[k];
          const sc = v >= 70 ? c.ok : v >= 45 ? c.warn : c.bad;
          return (
            <View key={k} style={{ gap: space(6) }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={{ fontWeight: '700', fontSize: 12.5 }}>
                  {SIGNAL_LABELS[k]}{' '}
                  <Text style={{ color: c.muted, fontWeight: '400' }}>
                    
                  </Text>
                </Body>
                <Text style={{ color: sc, fontWeight: '800', fontSize: 12.5 }}>
                  {v}
                </Text>
              </Row>
              <Bar value={v} color={sc} />
            </View>
          );
        })}
      </Card>

      }
      {a.phrases.length ? (
        <Card style={{ gap: space(10) }}>
          <Eyebrow>Manipulative language detected</Eyebrow>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(6) }}>
            {a.phrases.map(p => (
              <View
                key={p}
                style={{
                  backgroundColor: tint(c.bad, '24'),
                  borderRadius: radius(999),
                  paddingHorizontal: space(10),
                  paddingVertical: space(5),
                }}
              >
                <Text style={{ color: c.bad, fontWeight: '700', fontSize: font(12) }}>
                  {p}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <Card style={{gap:space(8)}}><Eyebrow>Why this verdict?</Eyebrow><Body>{a.explanation}</Body><Btn title="Share result" onPress={share}/></Card>
      <Card style={{gap:space(8)}}><Eyebrow>Was this result helpful?</Eyebrow><Field label="Optional comment" value={comment} onChangeText={setComment} maxLength={500}/><Row><Btn title="Helpful" variant="secondary" onPress={()=>dispatch(saveFeedback({id:a.id,helpful:true,comment}))}/><Btn title="Not helpful" variant="secondary" onPress={()=>dispatch(saveFeedback({id:a.id,helpful:false,comment}))}/></Row>{feedback&&<Body muted>Feedback saved locally: {feedback.helpful?'Helpful':'Not helpful'}</Body>}</Card>
      <Card style={{ gap: space(4) }}>
        <Eyebrow>Retrieved sources and search leads</Eyebrow>
        {!a.sources.length && <Body muted>No evidence or source credibility assessment available.</Body>}
        {a.sources.map(s => (
          <TouchableOpacity
            key={s.url}
            onPress={() => { if (/^https:\/\//i.test(s.url)) Linking.openURL(s.url).catch(() => {}); }}
            accessibilityRole="link"
            accessibilityLabel={`Open ${s.title}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space(12),
              paddingVertical: space(9),
            }}
          >
            <View
              style={{
                width: dimension(40),
                height: dimension(40),
                borderRadius: radius(13),
                backgroundColor: tint(c.pri2, '22'),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: font(16) }}>🔗</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: '700' }}>{s.title}</Body>
              <Body muted style={{ fontSize: font(12) }}>
                {s.url} · {s.note}
              </Body>
            </View>
            <Text style={{ color: c.muted }}>↗</Text>
          </TouchableOpacity>
        ))}
      </Card>
    </Screen>
  );
}
