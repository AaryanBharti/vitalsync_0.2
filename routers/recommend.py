"""
routers/recommend.py
====================
Experimental Hospital Recommendation Score Model
Input:  distance (km), hospital_capacity (0-100), patient_severity (1-10)
Output: score (0-100), label, source, experimental metadata

Note: Trained on synthetic data for prototyping/benchmarking only.
Clinical eligibility filtering is enforced separately in the Next.js TypeScript layer.
"""

import logging
import os
from typing import Dict

import joblib
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger("vitalsync.recommend")
router = APIRouter()

CLINICAL_WARNING = (
    "Experimental model trained on synthetic data; not clinically validated. "
    "Use only alongside Stage-1 eligibility checks and clinician oversight."
)


def _build_training_data():
    """Generate synthetic (X, y) pairs for prototype benchmarking."""
    np.random.seed(42)
    n = 500

    distance = np.random.uniform(1, 50, n)
    capacity = np.random.uniform(10, 100, n)
    severity = np.random.uniform(1, 10, n)

    score = (
        (1 - distance / 50) * 40
        + (capacity / 100) * 35
        + (severity / 10) * 25
        + np.random.normal(0, 3, n)
    ).clip(0, 100)

    X = np.column_stack([distance, capacity, severity])
    return X, score


MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "recommend_rf.pkl")
SCALER_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "recommend_scaler.pkl")


def _train_or_load_model():
    if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
        try:
            logger.info("Loading cached recommend model from disk...")
            return joblib.load(MODEL_PATH), joblib.load(SCALER_PATH)
        except Exception as exc:
            logger.warning(f"Failed to load cached recommend model ({exc}); retraining...")

    logger.info("Training experimental recommend model...")
    X, y = _build_training_data()
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_train)
    model = RandomForestRegressor(n_estimators=100, random_state=42)
    model.fit(X_scaled, y_train)
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    joblib.dump(scaler, SCALER_PATH)
    return model, scaler


_rf_model, _scaler = _train_or_load_model()


def evaluate_model() -> Dict[str, object]:
    """Evaluate the regressor on an 80/20 held-out synthetic split."""
    X, y = _build_training_data()
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)
    model = RandomForestRegressor(n_estimators=100, random_state=42)
    model.fit(X_train_s, y_train)
    preds = model.predict(X_test_s)
    return {
        "model": "RandomForestRegressor",
        "dataset": "synthetic (n=500, 80/20 split)",
        "experimental": True,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "mae": round(float(mean_absolute_error(y_test, preds)), 3),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, preds))), 3),
        "r2": round(float(r2_score(y_test, preds)), 4),
    }


def _fallback_score(distance: float, capacity: float, severity: float) -> float:
    """Deterministic rule-based score when the ML model is unavailable."""
    clamped_dist = min(max(distance, 0.0), 50.0)
    score = (1 - clamped_dist / 50.0) * 40.0 + (capacity / 100.0) * 35.0 + (severity / 10.0) * 25.0
    return round(float(max(0.0, min(100.0, score))), 2)


class RecommendInput(BaseModel):
    distance: float = Field(..., ge=0, description="Distance from patient to hospital in km")
    hospital_capacity: float = Field(..., ge=0, le=100, description="Available capacity of hospital (0-100)")
    patient_severity: float = Field(..., ge=1, le=10, description="Patient severity score (1-10)")


class RecommendOutput(BaseModel):
    score: float
    label: str
    source: str
    experimental: bool
    trained_on: str
    clinical_warning: str


@router.post("/", response_model=RecommendOutput)
def recommend_hospital(data: RecommendInput):
    """Return an experimental hospital score from synthetic-trained RF or deterministic fallback."""
    logger.info("Recommend request: %s", data.model_dump())
    try:
        X = np.array([[data.distance, data.hospital_capacity, data.patient_severity]])
        X_scaled = _scaler.transform(X)
        score = float(_rf_model.predict(X_scaled)[0])
        score = round(max(0.0, min(100.0, score)), 2)
        source = "ml_model_experimental"
    except Exception as exc:
        logger.warning("ML model failed, using deterministic fallback: %s", exc)
        score = _fallback_score(data.distance, data.hospital_capacity, data.patient_severity)
        source = "rule_fallback"

    if score >= 70:
        label = "Highly Recommended"
    elif score >= 45:
        label = "Recommended"
    else:
        label = "Not Recommended"

    return RecommendOutput(
        score=score,
        label=label,
        source=source,
        experimental=True,
        trained_on="synthetic_data",
        clinical_warning=CLINICAL_WARNING,
    )
