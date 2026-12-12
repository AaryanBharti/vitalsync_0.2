"""
routers/classify.py
===================
Experimental Patient Priority Classification
Input:  heart_rate (bpm), oxygen_level (%), injury_severity (1-10)
Output: "Critical" | "Moderate" | "Normal"

Note: Trained on synthetic data. Does NOT emit fake 1.0 confidence on heuristic fallbacks
and explicitly marks probability scores as uncalibrated/experimental.
"""

import logging
import os
from typing import Dict, Optional

import joblib
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger("vitalsync.classify")
router = APIRouter()

LABELS = ["Normal", "Moderate", "Critical"]
CLINICAL_WARNING = (
    "Experimental triage model trained on synthetic data; probabilities are uncalibrated. "
    "Licensed clinician assessment is required."
)


def _build_training_data():
    """Generate synthetic vitals dataset with realistic boundary overlap."""
    np.random.seed(7)
    n = 600

    hr_normal = np.random.normal(78, 10, n // 3).clip(55, 110)
    ox_normal = np.random.normal(97.5, 1.5, n // 3).clip(93, 100)
    inj_normal = np.random.uniform(1, 3.5, n // 3)
    y_normal = np.zeros(n // 3)

    hr_mod = np.random.normal(112, 12, n // 3).clip(85, 140)
    ox_mod = np.random.normal(92, 2.2, n // 3).clip(86, 97)
    inj_mod = np.random.uniform(3.5, 6.8, n // 3)
    y_mod = np.ones(n // 3)

    hr_crit = np.random.normal(148, 18, n // 3).clip(115, 210)
    ox_crit = np.random.normal(82, 5.0, n // 3).clip(65, 92)
    inj_crit = np.random.uniform(6.5, 10, n // 3)
    y_crit = np.full(n // 3, 2)

    X = np.column_stack(
        [
            np.concatenate([hr_normal, hr_mod, hr_crit]),
            np.concatenate([ox_normal, ox_mod, ox_crit]),
            np.concatenate([inj_normal, inj_mod, inj_crit]),
        ]
    )
    y = np.concatenate([y_normal, y_mod, y_crit]).astype(int)
    return X, y


MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "classify_lr.pkl")
SCALER_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "classify_scaler.pkl")


def _train_or_load():
    if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
        try:
            logger.info("Loading cached classify model...")
            return joblib.load(MODEL_PATH), joblib.load(SCALER_PATH)
        except Exception as exc:
            logger.warning("Failed to load cached classify model (%s); retraining...", exc)

    logger.info("Training experimental classify model...")
    X, y = _build_training_data()
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    scaler = StandardScaler()
    X_s = scaler.fit_transform(X_train)
    model = LogisticRegression(max_iter=1000, random_state=42)
    model.fit(X_s, y_train)
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    joblib.dump(scaler, SCALER_PATH)
    return model, scaler


_lr_model, _scaler = _train_or_load()


def evaluate_model() -> Dict[str, object]:
    """Evaluate classification metrics on a stratified 80/20 held-out synthetic split."""
    X, y = _build_training_data()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)
    model = LogisticRegression(max_iter=1000, random_state=42)
    model.fit(X_train_s, y_train)
    preds = model.predict(X_test_s)
    probs = model.predict_proba(X_test_s)

    # Multi-class Brier score
    y_one_hot = np.eye(len(LABELS))[y_test]
    brier = float(np.mean(np.sum((probs - y_one_hot) ** 2, axis=1)))
    report = classification_report(y_test, preds, target_names=LABELS, output_dict=True)

    return {
        "model": "LogisticRegression",
        "dataset": "synthetic (n=600, stratified 80/20 split)",
        "experimental": True,
        "calibrated": False,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "accuracy": round(float(accuracy_score(y_test, preds)), 4),
        "macro_f1": round(float(f1_score(y_test, preds, average="macro")), 4),
        "multiclass_brier_score": round(brier, 4),
        "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
        "per_class": {
            label: {
                "precision": round(float(report[label]["precision"]), 4),
                "recall": round(float(report[label]["recall"]), 4),
                "f1": round(float(report[label]["f1-score"]), 4),
            }
            for label in LABELS
        },
    }


def _fallback_classify(hr: float, ox: float, inj: float) -> str:
    if hr > 130 or ox < 88 or inj >= 7:
        return "Critical"
    if hr > 100 or ox < 95 or inj >= 4:
        return "Moderate"
    return "Normal"


class ClassifyInput(BaseModel):
    heart_rate: float = Field(..., ge=20, le=300, description="Heart rate in BPM")
    oxygen_level: float = Field(..., ge=50, le=100, description="Blood oxygen level (%)")
    injury_severity: float = Field(..., ge=1, le=10, description="Injury severity score (1-10)")


class ClassifyOutput(BaseModel):
    priority: str
    experimental_score: Optional[float]
    calibrated: bool
    confidence_note: str
    source: str
    experimental: bool
    trained_on: str
    clinical_warning: str


@router.post("/", response_model=ClassifyOutput)
def classify_patient(data: ClassifyInput):
    """Classify patient priority without presenting uncalibrated or fallback scores as clinical certainty."""
    logger.info("Classify request: %s", data.model_dump())
    try:
        X = np.array([[data.heart_rate, data.oxygen_level, data.injury_severity]])
        X_s = _scaler.transform(X)
        pred_class = int(_lr_model.predict(X_s)[0])
        proba = float(_lr_model.predict_proba(X_s)[0][pred_class])
        priority = LABELS[pred_class]
        return ClassifyOutput(
            priority=priority,
            experimental_score=round(proba, 3),
            calibrated=False,
            confidence_note=(
                "Uncalibrated synthetic-model softmax score; do not treat as clinical probability."
            ),
            source="ml_model_experimental",
            experimental=True,
            trained_on="synthetic_data",
            clinical_warning=CLINICAL_WARNING,
        )
    except Exception as exc:
        logger.warning("Classify model failed, using rule fallback: %s", exc)
        priority = _fallback_classify(data.heart_rate, data.oxygen_level, data.injury_severity)
        return ClassifyOutput(
            priority=priority,
            experimental_score=None,
            calibrated=False,
            confidence_note="Deterministic ESI-like rule fallback; no probabilistic confidence applies.",
            source="rule_fallback",
            experimental=True,
            trained_on="synthetic_data",
            clinical_warning=CLINICAL_WARNING,
        )
