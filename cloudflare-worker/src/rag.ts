/** Multilingual RAG AI Skin Health Assistant (English, Urdu, Roman Urdu). */
import kbEntries from '../../backend/app/data/knowledge_base.json';

type KBEntry = (typeof kbEntries)[number];

const URGENT_PATTERNS = [
  /\b(bleeding|blood|oozing|pus|fever|chills|swelling of face|lip swelling|difficulty breathing|trouble breathing|anaphylaxis|blistering|rapidly growing|changing mole|severe pain|spreading fast|infection)\b/i,
  /(khoon|khun|bukhar|sujan|saans|chhaale|peep|jaldi barh|dard shadeed)/i,
  /(خون|بخار|سوجن|سانس|چھالے|پیپ|شدید درد)/,
];

const DIAGNOSIS_PATTERNS = [
  /\b(diagnose me|what disease do i have|do i have cancer|prescribe|prescription|which antibiotic|which steroid|dosage|tablet|medicine name)\b/i,
  /(dawai bata|konsi dawai|tablet bata|goli|steroid cream|diagnose kar|bimari bata)/i,
  /(دوائی|نسخہ|تشخیص کریں|کون سی بیماری)/,
];

const CROSS_LINGUAL: Record<string, string> = {
  khushk: 'dry skin xerosis flaky',
  khushki: 'dry skin dandruff flaky',
  kharish: 'eczema itchy irritation',
  khujli: 'eczema itchy irritation',
  daane: 'acne pimples breakouts',
  keel: 'acne blackheads whiteheads',
  muhase: 'acne pimples',
  dhoop: 'sun protection spf sunscreen uv',
  sunblock: 'sun protection spf sunscreen',
  jalan: 'irritation burning contact sensitivity',
  surkhi: 'redness irritation',
  safai: 'hygiene clean wash',
  til: 'mole changing spot dermatologist',
  baal: 'hair scalp dandruff',
  jhuriyan: 'aging wrinkles photoaging',
  'خشک': 'dry skin xerosis',
  'ایگزیما': 'eczema atopic dermatitis',
  'خارش': 'eczema itchy irritation',
  'دانے': 'acne pimples',
  'مہاسے': 'acne pimples',
  'دھوپ': 'sun protection spf sunscreen',
  'جلن': 'irritation burning',
  'صفائی': 'hygiene clean',
  'ڈاکٹر': 'dermatologist consult',
  'بال': 'hair scalp',
};

const TEXTS = {
  urgent: {
    en: 'URGENT CARE GUIDANCE: The symptoms you mentioned can require prompt medical evaluation. Please seek in-person care from a qualified doctor, dermatologist, or urgent medical service right away.',
    ur: 'فوری طبی رہنمائی: آپ نے جن علامات کا ذکر کیا ہے ان کے لیے فوری طبی معائنہ ضروری ہو سکتا ہے۔ براہِ کرم فوراً قریبی ڈاکٹر یا ایمرجنسی سروس سے رابطہ کریں۔',
    roman_ur: 'FORI TIBBI RAHNUMAI: Aap ne jin alamaat ka zikar kiya hai un ke liye fori doctor ka muaina zaroori ho sakta hai. Foran qareebi doctor ya emergency service se rujoo karein.',
  },
  boundary: {
    en: 'Educational Boundary Note: I cannot diagnose a medical condition or prescribe medications. Here is general educational context from verified sources:',
    ur: 'تعلیمی وضاحت: میں بیماری کی تشخیص نہیں کر سکتا اور نہ ہی دوائی تجویز کر سکتا ہوں۔ عمومی تعلیمی معلومات درج ذیل ہیں:',
    roman_ur: 'Taleemi Wazaahat: Main kisi bimari ki tashkhees nahi kar sakta aur na hi dawai tajweez kar sakta hoon. Aam taleemi maloomat ye hain:',
  },
  fallback: {
    en: 'I can explain general skin-health topics such as dry skin, eczema, acne, skin irritation, skin hygiene, SPF sun protection, hair/scalp care, and when to see a dermatologist.',
    ur: 'میں خشک جلد، ایگزیما، کیل مہاسے، جلن، صفائی، سن اسکرین (SPF)، بالوں کی دیکھ بھال اور ڈاکٹر سے کب ملنا چاہیے، کے بارے میں تعلیمی معلومات فراہم کر سکتا ہوں۔',
    roman_ur: 'Main khushk jild, eczema, acne, skin irritation, safai, SPF sunscreen, baalon ki hifazat aur dermatologist se kab milna chahiye par taleemi maloomat de sakta hoon.',
  },
  disclaimer: {
    en: 'Educational guidance only — not a medical diagnosis or prescription. Consult a qualified dermatologist for personal care.',
    ur: 'صرف تعلیمی معلومات — یہ طبی تشخیص یا نسخہ نہیں ہے۔ ذاتی مشورے کے لیے ماہرِ امراضِ جلد سے رابطہ کریں۔',
    roman_ur: 'Sirf taleemi maloomat — ye tibbi tashkhees ya nuskha nahi hai. Zaati mashware ke liye dermatologist se rujoo karein.',
  },
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

export function answerSkinQuestion(query: string, requestedLang: string) {
  const qLower = query.toLowerCase();
  let lang: 'en' | 'ur' | 'roman_ur' = 'en';
  if (requestedLang === 'en' || requestedLang === 'ur' || requestedLang === 'roman_ur') {
    lang = requestedLang;
  } else if (/[\u0600-\u06FF]/.test(query)) {
    lang = 'ur';
  } else if (/\b(kya|hai|hain|mein|kaise|jild|kharish|daane|dhoop|kab)\b/.test(qLower)) {
    lang = 'roman_ur';
  }

  const urgentFlag = URGENT_PATTERNS.some((re) => re.test(query));
  const boundaryFlag = DIAGNOSIS_PATTERNS.some((re) => re.test(query));

  const extras = Object.entries(CROSS_LINGUAL)
    .filter(([k]) => qLower.includes(k))
    .map(([, v]) => v);
  const qTokens = tokenize(`${query} ${extras.join(' ')}`);
  const qSet = new Set(qTokens);

  const scored = (kbEntries as KBEntry[]).map((entry) => {
    const docTokens = tokenize(`${entry.topic} ${entry.keywords.join(' ')} ${entry.en} ${entry.roman_ur}`);
    const overlap = docTokens.filter((t) => qSet.has(t)).length;
    const kwHits = entry.keywords.filter((kw) => qLower.includes(kw) || extras.join(' ').includes(kw)).length;
    const score = overlap / Math.sqrt(Math.max(1, docTokens.length * Math.max(1, qSet.size))) + 0.18 * Math.min(kwHits, 3);
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = scored.filter((s) => s.score > 0.08).slice(0, 2).map((s) => s.entry);

  const parts: string[] = [];
  if (urgentFlag) parts.push(TEXTS.urgent[lang]);
  if (boundaryFlag) parts.push(TEXTS.boundary[lang]);

  const sources: { topic: string; source: string }[] = [];
  if (selected.length > 0) {
    for (const item of selected) {
      parts.push(`**${item.topic}**: ${item[lang] || item.en}`);
      sources.push({ topic: item.topic, source: item.source });
    }
  } else if (!urgentFlag) {
    parts.push(TEXTS.fallback[lang]);
  }

  return {
    answer: parts.join('\n\n'),
    language: lang,
    sources,
    urgentFlag,
    disclaimer: TEXTS.disclaimer[lang],
  };
}
