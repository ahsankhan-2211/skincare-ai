"""
Multilingual Retrieval-Augmented Generation (RAG) Skin Health Assistant.

Features:
- Vector retrieval via scikit-learn TF-IDF + cosine similarity over medically-reviewed KB.
- Supports English ('en'), Urdu ('ur'), and Roman Urdu ('roman_ur').
- Cross-lingual keyword normalization so Urdu/Roman Urdu queries retrieve accurately.
- Strict safety guardrails: refuses diagnosis or prescribing medications.
- Urgent symptom triage detector that escalates red flags to immediate professional care.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


KB_PATH = Path(__file__).resolve().parents[1] / "data" / "knowledge_base.json"

URGENT_PATTERNS = [
    r"\b(bleeding|blood|oozing|pus|fever|chills|swelling of face|lip swelling|difficulty breathing|trouble breathing|anaphylaxis|blistering|rapidly growing|changing mole|severe pain|spreading fast|infection)\b",
    r"(khoon|khun|bukhar|sujan|saans|chhaale|peep|jaldi barh|dard shadeed)",
    r"(خون|بخار|سوجن|سانس|چھالے|پیپ|شدید درد)",
]

DIAGNOSIS_OR_RX_PATTERNS = [
    r"\b(diagnose me|what disease do i have|do i have cancer|prescribe|prescription|which antibiotic|which steroid|dosage|tablet|medicine name)\b",
    r"(dawai bata|konsi dawai|tablet bata|goli|steroid cream|diagnose kar|bimari bata)",
    r"(دوائی|نسخہ|تشخیص کریں|کون سی بیماری)",
]

CROSS_LINGUAL_EXPANSIONS = {
    "khushk": "dry skin xerosis flaky",
    "khushki": "dry skin dandruff flaky",
    "kharish": "eczema itchy irritation",
    "khujli": "eczema itchy irritation",
    "daane": "acne pimples breakouts",
    "keel": "acne blackheads whiteheads",
    "muhase": "acne pimples",
    "dhoop": "sun protection spf sunscreen uv",
    "sunblock": "sun protection spf sunscreen",
    "jalan": "irritation burning contact sensitivity",
    "surkhi": "redness irritation",
    "safai": "hygiene clean wash",
    "til": "mole changing spot dermatologist",
    "baal": "hair scalp dandruff",
    "jhuriyan": "aging wrinkles photoaging",
    "خشک": "dry skin xerosis",
    "ایگزیما": "eczema atopic dermatitis",
    "خارش": "eczema itchy irritation",
    "دانے": "acne pimples",
    "مہاسے": "acne pimples",
    "دھوپ": "sun protection spf sunscreen",
    "جلن": "irritation burning",
    "صفائی": "hygiene clean",
    "ڈاکٹر": "dermatologist consult",
    "بال": "hair scalp",
}

LANGUAGE_RESPONSES = {
    "urgent": {
        "en": (
            "URGENT CARE GUIDANCE: The symptoms you mentioned (such as bleeding, rapid changes, "
            "severe swelling, blistering, fever, pus, or breathing difficulty) can require prompt medical evaluation. "
            "Please seek in-person care from a qualified doctor, dermatologist, or urgent medical service right away. "
            "An educational AI cannot assess urgent medical situations."
        ),
        "ur": (
            "فوری طبی رہنمائی: آپ نے جن علامات کا ذکر کیا ہے (مثلاً خون آنا، تیزی سے تبدیلی، شدید سوجن، چھالے، بخار، پیپ یا سانس لینے میں دشواری) "
            "ان کے لیے فوری طبی معائنہ ضروری ہو سکتا ہے۔ براہِ کرم فوراً قریبی ڈاکٹر، ماہرِ امراضِ جلد یا ایمرجنسی سروس سے رابطہ کریں۔"
        ),
        "roman_ur": (
            "FORI TIBBI RAHNUMAI: Aap ne jin alamaat ka zikar kiya hai (jaise khoon aana, tezi se tabdeeli, shadeed sujan, chhaale, bukhar, peep ya saans mein mushkil) "
            "un ke liye fori doctor ya dermatologist ka muaina zaroori ho sakta hai. Meherbani farma kar foran qareebi doctor ya emergency service se rujoo karein."
        ),
    },
    "boundary": {
        "en": (
            "Educational Boundary Note: I cannot diagnose a medical condition or prescribe medications, "
            "antibiotics, or steroid treatments. Only a licensed dermatologist or physician can evaluate your skin "
            "and recommend safe treatment. Here is general educational context from verified sources:"
        ),
        "ur": (
            "تعلیمی وضاحت: میں کسی بیماری کی تشخیص نہیں کر سکتا اور نہ ہی کوئی دوائی یا اسٹیرائیڈ کریم تجویز کر سکتا ہوں۔ "
            "محفوظ علاج صرف مستند ڈاکٹر یا ماہرِ امراضِ جلد ہی تجویز کر سکتے ہیں۔ عمومی تعلیمی معلومات درج ذیل ہیں:"
        ),
        "roman_ur": (
            "Taleemi Wazaahat: Main kisi bimari ki tashkhees nahi kar sakta aur na hi koi dawai ya prescription cream tajweez kar sakta hoon. "
            "Mehfooz ilaj sirf qualified dermatologist ya doctor hi bata sakte hain. Aam taleemi maloomat ye hain:"
        ),
    },
    "fallback": {
        "en": (
            "I can explain general skin-health topics such as dry skin, eczema, acne, skin irritation, "
            "daily skin hygiene, SPF sun protection, hair/scalp care, and when to see a dermatologist. "
            "Could you share which general skin-health topic you would like to learn about?"
        ),
        "ur": (
            "میں جلد کی عمومی صحت کے موضوعات مثلاً خشک جلد، ایگزیما، کیل مہاسے، جلن، صفائی، سن اسکرین (SPF)، "
            "بالوں کی دیکھ بھال اور ڈاکٹر سے کب رجوع کرنا چاہیے، کے بارے میں تعلیمی معلومات فراہم کر سکتا ہوں۔ آپ کس موضوع کے بارے میں جاننا چاہیں گے؟"
        ),
        "roman_ur": (
            "Main skin health ke aam topics jaise khushk jild, eczema, acne, skin irritation, rozana safai, SPF sunscreen, "
            "baalon ki hifazat aur dermatologist se kab milna chahiye par taleemi maloomat de sakta hoon. Aap kis topic ke bare mein janna chahte hain?"
        ),
    },
    "disclaimer": {
        "en": "Educational guidance only — not a medical diagnosis or prescription. Consult a qualified dermatologist for personal care.",
        "ur": "صرف تعلیمی معلومات — یہ طبی تشخیص یا نسخہ نہیں ہے۔ ذاتی مشورے کے لیے ماہرِ امراضِ جلد سے رابطہ کریں۔",
        "roman_ur": "Sirf taleemi maloomat — ye tibbi tashkhees ya nuskha nahi hai. Zaati mashware ke liye dermatologist se rujoo karein.",
    },
}


@dataclass
class RAGReply:
    answer: str
    language: str
    sources: list[dict[str, str]]
    urgent_flag: bool
    disclaimer: str


class SkinHealthRAG:
    """In-memory TF-IDF Vector RAG over medically-reviewed dermatology educational entries."""

    def __init__(self, entries: list[dict]) -> None:
        self.entries = entries
        corpus = [
            " ".join([
                e["topic"],
                " ".join(e.get("keywords", [])),
                e["en"],
                e.get("roman_ur", ""),
            ])
            for e in entries
        ]
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
        self.matrix = self.vectorizer.fit_transform(corpus)

    def _expand_query(self, query: str) -> str:
        lowered = query.lower()
        extras = [v for k, v in CROSS_LINGUAL_EXPANSIONS.items() if k in lowered]
        return f"{query} {' '.join(extras)}".strip()

    def _detect_language(self, query: str, requested_lang: str) -> str:
        if requested_lang in {"en", "ur", "roman_ur"}:
            return requested_lang
        # Auto-detect Urdu script
        if re.search(r"[\u0600-\u06FF]", query):
            return "ur"
        roman_markers = ["kya", "hai", "hain", "mein", "kaise", "jild", "kharish", "daane", "dhoop", "kab"]
        if any(re.search(rf"\b{m}\b", query.lower()) for m in roman_markers):
            return "roman_ur"
        return "en"

    def answer_question(self, query: str, requested_lang: str = "en", top_k: int = 2) -> RAGReply:
        lang = self._detect_language(query, requested_lang)
        q_lower = query.lower()

        urgent_flag = any(re.search(pat, q_lower) for pat in URGENT_PATTERNS)
        boundary_flag = any(re.search(pat, q_lower) for pat in DIAGNOSIS_OR_RX_PATTERNS)

        expanded = self._expand_query(query)
        q_vec = self.vectorizer.transform([expanded])
        sims = cosine_similarity(q_vec, self.matrix).flatten()

        # Combine TF-IDF similarity with direct keyword overlap boost
        boosted_scores: list[tuple[int, float]] = []
        for idx, entry in enumerate(self.entries):
            kw_hits = sum(1 for kw in entry.get("keywords", []) if kw in q_lower or kw in expanded.lower())
            score = float(sims[idx]) + 0.18 * min(kw_hits, 3)
            boosted_scores.append((idx, score))

        boosted_scores.sort(key=lambda pair: pair[1], reverse=True)
        selected = [self.entries[i] for i, s in boosted_scores[:top_k] if s > 0.08]

        parts: list[str] = []
        if urgent_flag:
            parts.append(LANGUAGE_RESPONSES["urgent"][lang])
        if boundary_flag:
            parts.append(LANGUAGE_RESPONSES["boundary"][lang])

        sources: list[dict[str, str]] = []
        if selected:
            for item in selected:
                text = item.get(lang) or item["en"]
                parts.append(f"**{item['topic']}**: {text}")
                sources.append({"topic": item["topic"], "source": item["source"]})
        elif not urgent_flag:
            parts.append(LANGUAGE_RESPONSES["fallback"][lang])

        return RAGReply(
            answer="\n\n".join(parts),
            language=lang,
            sources=sources,
            urgent_flag=urgent_flag,
            disclaimer=LANGUAGE_RESPONSES["disclaimer"][lang],
        )


@lru_cache
def get_rag_engine() -> SkinHealthRAG:
    entries = json.loads(KB_PATH.read_text(encoding="utf-8"))
    return SkinHealthRAG(entries)
