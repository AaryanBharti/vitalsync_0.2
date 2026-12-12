"""
routers/analyze_text.py
=======================
Emergency Text Analysis — urgency classification
Input:  emergency message text
Output: "high" | "medium" | "low" urgency level

Primary approach: Hugging Face Inference API (when HUGGINGFACE_API_KEY is configured)
Fallback:         Deterministic keyword rule engine (never returns fake 1.0 confidence)
"""

import logging
import os
from typing import Dict, List, Optional

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

logger = logging.getLogger("vitalsync.analyze_text")
router = APIRouter()

HF_API_KEY = os.getenv("HUGGINGFACE_API_KEY", "")
HF_MODEL = "facebook/bart-large-mnli"
HF_API_URL = f"https://api-inference.huggingface.co/models/{HF_MODEL}"
CANDIDATE_LABELS = ["high urgency emergency", "medium urgency situation", "low urgency inquiry"]

CLINICAL_WARNING = (
    "Automated text triage is assistive only; clinician review is required before dispatch."
)

HIGH_KEYWORDS = [
    "cardiac arrest", "not breathing", "unconscious", "choking", "severe bleeding",
    "stroke", "chest pain", "critical", "dying", "heart attack", "unresponsive",
    "seizure", "code blue", "trauma", "fatal", "crush injury", "anaphylaxis",
]

MEDIUM_KEYWORDS = [
    "injured", "bleeding", "accident", "broken bone", "fracture", "moderate",
    "pain", "fever", "difficulty breathing", "dizzy", "vomiting", "sprain",
    "burn", "allergic", "concussion",
]


def _keyword_urgency(text: str) -> str:
    """Rule-based urgency detector when Hugging Face API is unavailable."""
    text_lower = text.lower()
    if any(kw in text_lower for kw in HIGH_KEYWORDS):
        return "high"
    if any(kw in text_lower for kw in MEDIUM_KEYWORDS):
        return "medium"
    return "low"


def evaluate_keyword_fallback() -> Dict[str, object]:
    """Evaluate the deterministic keyword engine on a curated synthetic benchmark set."""
    benchmark: List[tuple[str, str]] = [
        ("Patient unconscious and not breathing after highway collision", "high"),
        ("58yo male with crushing chest pain and diaphoresis", "high"),
        ("Suspected acute stroke with left-sided weakness", "high"),
        ("Child experiencing anaphylaxis and airway swelling", "high"),
        ("Severe bleeding from industrial crush injury", "high"),
        ("Cyclist with forearm fracture and moderate pain", "medium"),
        ("Patient dizzy with persistent vomiting after minor fall", "medium"),
        ("Second-degree kitchen burn on hand, alert and oriented", "medium"),
        ("Routine follow-up appointment inquiry for physical therapy", "low"),
        ("Requesting discharge paperwork copy from last month", "low"),
    ]
    correct = sum(1 for text, expected in benchmark if _keyword_urgency(text) == expected)
    return {
        "model": "keyword_rule_engine",
        "dataset": "curated_triage_phrases (n=10)",
        "experimental": True,
        "accuracy": round(correct / len(benchmark), 4),
        "correct": correct,
        "total": len(benchmark),
    }


class TextInput(BaseModel):
    message: str = Field(..., min_length=3, max_length=2000, description="Emergency message text to analyze")


class TextOutput(BaseModel):
    urgency: str
    experimental_score: Optional[float]
    calibrated: bool
    confidence_note: str
    source: str
    model: str
    experimental: bool
    clinical_warning: str


@router.post("/", response_model=TextOutput)
def analyze_emergency_text(data: TextInput):
    """Analyze emergency text and classify urgency without fabricating fallback confidence."""
    logger.info("Text analysis request (len=%d)", len(data.message))

    if HF_API_KEY:
        try:
            headers = {"Authorization": f"Bearer {HF_API_KEY}"}
            payload = {
                "inputs": data.message,
                "parameters": {"candidate_labels": CANDIDATE_LABELS},
            }
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(HF_API_URL, headers=headers, json=payload)
            resp.raise_for_status()
            result = resp.json()

            top_label: str = result["labels"][0]
            top_score: float = float(result["scores"][0])

            if "high" in top_label:
                urgency = "high"
            elif "medium" in top_label:
                urgency = "medium"
            else:
                urgency = "low"

            return TextOutput(
                urgency=urgency,
                experimental_score=round(top_score, 3),
                calibrated=False,
                confidence_note="Zero-shot NLI label score from Hugging Face; uncalibrated for clinical triage.",
                source="huggingface_zeroshot",
                model=HF_MODEL,
                experimental=True,
                clinical_warning=CLINICAL_WARNING,
            )
        except Exception as exc:
            logger.warning("Hugging Face API failed, falling back to keyword engine: %s", exc)

    urgency = _keyword_urgency(data.message)
    return TextOutput(
        urgency=urgency,
        experimental_score=None,
        calibrated=False,
        confidence_note="Deterministic keyword match; no probabilistic confidence score applies.",
        source="keyword_fallback",
        model="rule_engine",
        experimental=True,
        clinical_warning=CLINICAL_WARNING,
    )
