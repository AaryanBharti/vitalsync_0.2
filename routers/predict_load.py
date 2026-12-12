"""
routers/predict_load.py
=======================
Experimental Hospital Load Prediction
Input:  current_patients (int), available_beds (int), incoming_cases_per_hour (float)
Output: predicted_load_percent (0-100), load_status, experimental metadata
"""

import logging
import os
from typing import Dict

import joblib
import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger("vitalsync.predict_load")
router = APIRouter()

CLINICAL_WARNING = (
    "Experimental capacity estimator trained on synthetic data; "
    "verify actual live bed counts with the receiving hospital."
)


def _build_training_data():
    """Generate synthetic hospital load training samples."""
    np.random.seed(21)
    n = 400

    current_patients = np.random.randint(0, 200, n).astype(float)
    available_beds = np.random.randint(10, 300, n).astype(float)
    incoming = np.random.uniform(0, 30, n)

    total_beds = current_patients + available_beds
    patients_next_hour = current_patients + incoming
    load = (patients_next_hour / (total_beds + 1)) * 100
    load = (load.clip(0, 100) + np.random.normal(0, 2, n)).clip(0, 100)

    X = np.column_stack([current_patients, available_beds, incoming])
    return X, load


MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "load_lr.pkl")
SCALER_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "load_scaler.pkl")


def _train_or_load():
    if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
        try:
            logger.info("Loading cached load-prediction model...")
            return joblib.load(MODEL_PATH), joblib.load(SCALER_PATH)
        except Exception as exc:
            logger.warning("Failed to load cached load model (%s); retraining...", exc)

    logger.info("Training experimental load-prediction model...")
    X, y = _build_training_data()
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42)
    scaler = StandardScaler()
    X_s = scaler.fit_transform(X_train)
    model = LinearRegression()
    model.fit(X_s, y_train)
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    joblib.dump(scaler, SCALER_PATH)
    return model, scaler


_lin_model, _scaler = _train_or_load()


def evaluate_model() -> Dict[str, object]:
    """Evaluate load regression on an 80/20 held-out synthetic split."""
    X, y = _build_training_data()
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)
    model = LinearRegression()
    model.fit(X_train_s, y_train)
    preds = np.clip(model.predict(X_test_s), 0, 100)
    return {
        "model": "LinearRegression",
        "dataset": "synthetic (n=400, 80/20 split)",
        "experimental": True,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "mae": round(float(mean_absolute_error(y_test, preds)), 3),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, preds))), 3),
        "r2": round(float(r2_score(y_test, preds)), 4),
    }


def _fallback_load(current: float, beds: float, incoming: float) -> float:
    total = current + beds + 1
    future = current + incoming
    return round(min(100.0, (future / total) * 100), 2)


class LoadInput(BaseModel):
    current_patients: int = Field(..., ge=0, description="Current number of patients in hospital")
    available_beds: int = Field(..., ge=0, description="Number of available (empty) beds")
    incoming_cases_per_hour: float = Field(..., ge=0, description="Expected new cases in next hour")


class LoadOutput(BaseModel):
    predicted_load_percent: float
    load_status: str
    source: str
    experimental: bool
    trained_on: str
    clinical_warning: str


@router.post("/", response_model=LoadOutput)
def predict_hospital_load(data: LoadInput):
    """Predict next-hour hospital load percentage (experimental)."""
    logger.info("Predict-load request: %s", data.model_dump())
    try:
        X = np.array([[data.current_patients, data.available_beds, data.incoming_cases_per_hour]])
        X_s = _scaler.transform(X)
        load = float(_lin_model.predict(X_s)[0])
        load = round(max(0.0, min(100.0, load)), 2)
        source = "ml_model_experimental"
    except Exception as exc:
        logger.warning("Load model failed, using fallback: %s", exc)
        load = _fallback_load(data.current_patients, data.available_beds, data.incoming_cases_per_hour)
        source = "rule_fallback"

    if load < 50:
        status = "Low"
    elif load < 70:
        status = "Moderate"
    elif load < 90:
        status = "High"
    else:
        status = "Critical"

    return LoadOutput(
        predicted_load_percent=load,
        load_status=status,
        source=source,
        experimental=True,
        trained_on="synthetic_data",
        clinical_warning=CLINICAL_WARNING,
    )
