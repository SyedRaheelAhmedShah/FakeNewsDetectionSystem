import { dimension, font, radius, space } from '../../theme/tokens';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  Bar,
  Body,
  Btn,
  Card,
  Eyebrow,
  H1,
  Screen,
} from '../../components/common/ui';
import { QUIZ } from '../../fixtures/mock';
import { tint, useTheme } from '../../theme/index';

export default function LearnScreen() {
  const { c } = useTheme();
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState<'real' | 'fake' | null>(null);
  const [done, setDone] = useState(false);

  const reset = () => {
    setI(0);
    setScore(0);
    setAnswered(null);
    setDone(false);
  };
  const answer = (a: 'real' | 'fake') => {
    setAnswered(a);
    if (a === QUIZ[i].answer) {
      setScore(s => s + 1);
    }
  };
  const next = () => {
    if (i + 1 === QUIZ.length) {
      setDone(true);
    } else {
      setI(i + 1);
      setAnswered(null);
    }
  };

  if (done) {
    return (
      <Screen>
        <View
          style={{
            alignItems: 'center',
            gap: space(14),
            paddingTop: space(36),
          }}
        >
          <View
            style={{
              width: dimension(84),
              height: dimension(84),
              borderRadius: radius(26),
              backgroundColor: tint(c.pri2, '22'),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: font(40) }}>🏆</Text>
          </View>
          <H1>
            {score} / {QUIZ.length}
          </H1>
          <Body muted style={{ textAlign: 'center' }}>
            {score >= 3
              ? 'Sharp eyes on these hypothetical headlines — keep checking real claims against evidence.'
              : 'Keep practising — patterns get easier to spot.'}
          </Body>
          <Btn
            title="Play again"
            icon="↻"
            onPress={reset}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      </Screen>
    );
  }

  const q = QUIZ[i];
  const right = answered === q.answer;
  return (
    <Screen>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
        }}
      >
        <View style={{ gap: space(4) }}>
          <Eyebrow>Hypothetical practice quiz — illustrative only</Eyebrow>
          <H1>Real or Fake?</H1>
        </View>
        <View
          style={{
            backgroundColor: tint(c.pri2, '22'),
            borderRadius: radius(999),
            paddingHorizontal: space(10),
            paddingVertical: space(4),
          }}
        >
          <Text
            style={{ color: c.pri2, fontWeight: '800', fontSize: font(12) }}
          >
            Score {score}
          </Text>
        </View>
      </View>
      <Card style={{ gap: space(8) }}>
        <Body>
          Misinformation is inaccurate information, regardless of intent. Fake
          news is fabricated content presented as news.
        </Body>
        <Body>
          Misleading headlines may omit context. Check the full article, author,
          date, original evidence and independent reliable sources.
        </Body>
        <Body>
          Source credibility depends on transparent evidence and correction
          practices. AI can make mistakes; independently verify important
          claims.
        </Body>
      </Card>
      <Card style={{ gap: space(8) }}>
        <Body style={{ fontWeight: '800' }}>How verification works</Body>
        <Body>
          1. Claims — your text is split into checkable claims.{'\n'}
          2. Model — ML models score the writing style (real-looking vs
          fake-looking). That score is not proof of truth.{'\n'}
          3. Evidence — the backend searches news and fact-check sources for
          evidence supporting or contradicting each claim.{'\n'}
          4. Verdict — reliable evidence outweighs the model. Strong support
          gives Likely Real, strong contradiction Likely False, and weak or
          conflicting evidence gives Unverified instead of a forced answer.
        </Body>
      </Card>
      <Card style={{ gap: space(8) }}>
        <Body style={{ fontWeight: '800' }}>Honest limits</Body>
        <Body>
          Models are trained on past datasets (ISOT and WELFake) and tested on
          a separate dataset (LIAR) to measure generalisation. Performance on
          new topics, languages or short claims can be much lower than on the
          training data, so treat model scores as a signal — and read the
          linked evidence before sharing anything.
        </Body>
        <Body>
          Source credibility guide: prefer primary sources and outlets that
          name authors, cite documents, correct mistakes openly and are
          corroborated independently. Be wary of anonymous pages, recycled
          photos, emotional headlines and claims with no link to evidence.
        </Body>
      </Card>
      <Body muted>
        The quiz below uses invented, hypothetical headlines for practice. It
        is not live news and its answers are part of the scenario.
      </Body>
      <Bar
        value={((i + (answered ? 1 : 0)) / QUIZ.length) * 100}
        color={c.pri2}
      />
      <Card style={{ gap: space(8) }}>
        <Body muted style={{ fontSize: font(12) }}>
          Headline {i + 1} of {QUIZ.length}
        </Body>
        <Text
          style={{
            fontSize: font(19),
            fontWeight: '800',
            lineHeight: font(26),
            color: c.text,
          }}
        >
          “{q.headline}”
        </Text>
      </Card>
      {answered ? (
        <>
          <Card style={{ borderColor: right ? c.ok : c.bad, gap: space(4) }}>
            <Text style={{ color: right ? c.ok : c.bad, fontWeight: '800' }}>
              {right ? 'Correct!' : 'Not quite.'}
            </Text>
            <Body>{q.explain}</Body>
          </Card>
          <Btn
            title={i + 1 === QUIZ.length ? 'See result' : 'Next headline'}
            onPress={next}
          />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: space(12) }}>
          <Btn
            title="Real"
            icon="✅"
            variant="secondary"
            style={{ flex: 1, height: dimension(56) }}
            onPress={() => answer('real')}
          />
          <Btn
            title="Fake"
            icon="❌"
            variant="secondary"
            style={{ flex: 1, height: dimension(56) }}
            onPress={() => answer('fake')}
          />
        </View>
      )}
    </Screen>
  );
}
