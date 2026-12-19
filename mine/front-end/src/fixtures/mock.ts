export const SAMPLES = {
  science: 'Researchers at Oxford published a peer-reviewed study in Nature showing a new malaria vaccine reached 77% efficacy in phase 3 trials, according to Reuters.',
  hoax: 'SHOCKING!!! Miracle cure the government doesn’t want you to know about: 5G towers secretly implant microchips — SHARE before it’s deleted!!!',
  click: 'You won’t believe what this celebrity did next! Doctors hate this one weird trick to look 20 years younger',
};

export const QUIZ: { headline: string; answer: 'real' | 'fake'; explain: string }[] = [
  { headline: 'Hypothetical: a headline accurately summarizes a published report with a link to its evidence.', answer: 'real', explain: 'In this scenario the headline matches its evidence. Check the original report.' },
  { headline: 'Hypothetical: a fabricated quote is attributed to an official who never said it.', answer: 'fake', explain: 'The quote is invented in this scenario. Check the original recording or transcript.' },
  { headline: 'Hypothetical: a report accurately describes a publicly documented council vote.', answer: 'real', explain: 'The scenario specifies matching public records. Verify the record independently.' },
  { headline: 'Hypothetical: an old photograph is knowingly presented as a current event.', answer: 'fake', explain: 'The image is used with false context. Check its original date and location.' },
];

export const ONBOARDING = [
  { icon: '🛡️', title: 'Meet VeriCheck', body: 'Paste a headline, article or link and prepare content for future verification.' },
  { icon: '🔎', title: 'Four-signal analysis', body: 'Source credibility, fact-check database, linguistic neutrality and clickbait detection.' },
  { icon: '🌍', title: 'Multi-language', body: 'Language preferences are available; multilingual analysis is planned.' },
  { icon: '✅', title: 'How it works', body: '1. Paste content  2. Tap Verify  3. Review evidence when the verification service is connected.' },
];
