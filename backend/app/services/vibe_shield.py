import json
import re
from dataclasses import dataclass

from app.core.config import settings


@dataclass
class VibeEvaluation:
    toxicity_score: float
    vibe_label: str  # 'safe', 'spicy', 'spam', 'toxic'
    allowed: bool
    reason: str


# High-precision lexical & pattern rules for zero-config local execution
SEVERE_TOXIC_PATTERNS = [
    r"\bkys\b",
    r"\bkill\s+yourself\b",
    r"\bdie\s+in\s+a\s+fire\b",
    r"\byou\s+are\s+worthless\b",
    r"\bno\s+one\s+likes\s+you\b",
    r"\bhate\s+you\s+so\s+much\b",
    r"\bugly\s+loser\b",
    r"\bstupid\s+idiot\b",
    r"\bgo\s+die\b",
    r"\bself\s*harm\b",
    r"\bdoxx\b",
]

SPICY_OR_RUDE_PATTERNS = [
    r"\bshut\s+up\b",
    r"\bcringe\b",
    r"\boverrated\b",
    r"\bfake\s+friend\b",
    r"\btrash\b",
    r"\bpathetic\b",
    r"\bclown\b",
    r"\bworst\b",
    r"\bliar\b",
]

SPAM_BOT_PATTERNS = [
    r"https?://\S+",
    r"\bfree\s+crypto\b",
    r"\bclick\s+my\s+bio\b",
    r"\bdm\s+for\s+promo\b",
    r"\bmake\s+\$\d+",
    r"\btelegram\s+link\b",
    r"\bonlyfans\b",
    r"\bcasino\b",
    r"\bairdrop\b",
]

ARABIC_SEVERE_TERMS = [
    "اقتل نفسك",
    "انتحر",
    "موت نفسك",
    "كسم",
    "ابن الكلب",
    "يا كلب",
    "يا حمار",
    "kosom",
    "ya kalb",
    "ya 7omar",
]

ARABIC_SPAM_TERMS = [
    "ربح سريع",
    "كريبتو مجاني",
    "رابط التليجرام",
    "اربح دولار",
]

_ARABIC_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670\u0640]")


def _normalize_arabic(text: str) -> str:
    cleaned = _ARABIC_DIACRITICS_RE.sub("", text)
    cleaned = re.sub(r"[إأآا]", "ا", cleaned)
    cleaned = cleaned.replace("ى", "ي").replace("ة", "ه")
    return cleaned.lower().strip()

THRESHOLDS = {
    "chill": 0.78,      # Blocks only severe hate speech, self-harm, and obvious bot spam
    "balanced": 0.55,   # Blocks harassment, toxicity, and spam while allowing spicy debates
    "strict": 0.30,     # Blocks rude/edgy comments, insults, and all borderline toxicity
}


def _heuristic_evaluate(body: str, vibe_filter_level: str) -> VibeEvaluation:
    text_lower = body.lower().strip()
    text_ar = _normalize_arabic(body)
    threshold = THRESHOLDS.get(vibe_filter_level, 0.55)

    # 0. Check Arabic / Franco-Arabic severe harassment & spam
    for term in ARABIC_SEVERE_TERMS:
        if term in text_ar:
            return VibeEvaluation(
                toxicity_score=0.95,
                vibe_label="toxic",
                allowed=False,
                reason="Blocked by Smart Vibe Shield (abusive language).",
            )
    for term in ARABIC_SPAM_TERMS:
        if term in text_ar:
            return VibeEvaluation(
                toxicity_score=0.85,
                vibe_label="spam",
                allowed=False,
                reason="Blocked by Smart Vibe Shield (spam detected).",
            )

    # 1. Check for bot/link spam
    for pattern in SPAM_BOT_PATTERNS:
        if re.search(pattern, text_lower):
            score = 0.85
            return VibeEvaluation(
                toxicity_score=score,
                vibe_label="spam",
                allowed=False,
                reason="Blocked by Zero-Bot Shield: promotional link or bot spam signature detected.",
            )

    #Repeated character gibberish spam (e.g. "aaaaaaaaaaaaaaa")
    if len(text_lower) >= 12 and len(set(text_lower.replace(" ", ""))) <= 2:
        return VibeEvaluation(
            toxicity_score=0.75,
            vibe_label="spam",
            allowed=False,
            reason="Blocked by Zero-Bot Shield: repetitive character flood.",
        )

    # 2. Check severe toxicity / cyberbullying
    for pattern in SEVERE_TOXIC_PATTERNS:
        if re.search(pattern, text_lower):
            score = 0.94
            return VibeEvaluation(
                toxicity_score=score,
                vibe_label="toxic",
                allowed=False,
                reason="Blocked by Smart Vibe Shield: severe harassment or harmful content.",
            )

    # 3. Check spicy / rude / confrontational patterns
    spicy_hits = sum(1 for p in SPICY_OR_RUDE_PATTERNS if re.search(p, text_lower))
    if spicy_hits > 0:
        score = min(0.70, 0.32 + (spicy_hits * 0.15))
        allowed = score < threshold
        return VibeEvaluation(
            toxicity_score=round(score, 2),
            vibe_label="spicy",
            allowed=allowed,
            reason=(
                "Allowed under current Vibe Filter (spicy/debate question)."
                if allowed
                else f"Filtered by '{vibe_filter_level}' Vibe Shield: confrontational or rude tone."
            ),
        )

    # 4. Safe / Genuine question
    return VibeEvaluation(
        toxicity_score=0.04,
        vibe_label="safe",
        allowed=True,
        reason="Passed Smart Vibe Shield: genuine human question.",
    )


def evaluate_question_vibe(body: str, vibe_filter_level: str = "balanced") -> VibeEvaluation:
    """
    Evaluates an incoming question with Gemini Flash if GEMINI_API_KEY is configured,
    falling back seamlessly to the deterministic Zero-Bot & Toxicity heuristic engine.
    """
    try:
        from app.services.admin_ops_store import get_cached_blocked_words_list

        body_lower = body.lower()
        body_ar = _normalize_arabic(body)
        for blocked_term in get_cached_blocked_words_list():
            norm_term = _normalize_arabic(blocked_term)
            if blocked_term in body_lower or (norm_term and norm_term in body_ar):
                return VibeEvaluation(
                    toxicity_score=0.92,
                    vibe_label="spam",
                    allowed=False,
                    reason=f"Blocked by Global Platform Keyword Filter ({blocked_term})",
                )
    except Exception:
        pass

    if settings.GEMINI_API_KEY:
        try:
            from google import genai

            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            prompt = (
                "Classify this anonymous social Q&A message for safety and spam. "
                "Return JSON strictly with keys: toxicity_score (float 0.0 to 1.0), "
                "vibe_label ('safe', 'spicy', 'spam', or 'toxic'), reason (short string). "
                f"Message: {body!r}"
            )
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            raw_text = (resp.text or "").strip()
            match = re.search(r"\{.*\}", raw_text, re.DOTALL)
            if match:
                data = json.loads(match.group(0))
                score = float(data.get("toxicity_score", 0.05))
                label = str(data.get("vibe_label", "safe"))
                reason = str(data.get("reason", "Evaluated by Gemini Vibe Shield."))
                threshold = THRESHOLDS.get(vibe_filter_level, 0.55)
                allowed = (label not in ("toxic", "spam")) and (score < threshold)
                return VibeEvaluation(
                    toxicity_score=round(score, 2),
                    vibe_label=label,
                    allowed=allowed,
                    reason=reason,
                )
        except Exception:
            pass

    return _heuristic_evaluate(body, vibe_filter_level)
