"""
VitalSync ML Microservice - main.py
====================================
FastAPI microservice exposing experimental ML and fallback triage endpoints:
  POST /recommend      - Experimental hospital recommendation score
  POST /classify       - Experimental patient priority classification
  POST /predict-load   - Experimental hospital load prediction (%)
  POST /analyze-text   - Emergency text urgency analysis
  GET  /evaluation     - Held-out synthetic benchmark metrics
  GET  /health         - Liveness probe

Run from repository root:
  uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""

import logging
import os
from typing import List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import analyze_text, classify, predict_load, recommend

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("vitalsync.main")


def get_allowed_origins() -> List[str]:
    """Build explicit CORS origin allowlist from ALLOWED_ORIGINS / VERCEL_URL."""
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip() and o.strip() != "*"]

    vercel_url = os.getenv("VERCEL_URL", "").strip()
    if vercel_url:
        normalized = vercel_url if vercel_url.startswith("http") else f"https://{vercel_url}"
        if normalized not in origins:
            origins.append(normalized)

    return origins or ["http://localhost:3000"]


app = FastAPI(
    title="VitalSync ML Microservice (Experimental)",
    description=(
        "Experimental machine learning and rule-fallback endpoints for VitalSync. "
        "Tabular models are trained on synthetic data and are not clinically validated."
    ),
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
)

app.include_router(recommend.router, prefix="/recommend", tags=["Hospital Recommendation"])
app.include_router(classify.router, prefix="/classify", tags=["Patient Priority"])
app.include_router(predict_load.router, prefix="/predict-load", tags=["Hospital Load"])
app.include_router(analyze_text.router, prefix="/analyze-text", tags=["Text Analysis"])


@app.get("/health", tags=["Health"])
def health_check():
    """Liveness and CORS configuration probe."""
    return {
        "status": "ok",
        "service": "VitalSync ML Microservice",
        "version": "2.0.0",
        "experimental": True,
        "allowed_origins": get_allowed_origins(),
    }


@app.get("/evaluation", tags=["Evaluation"])
def get_evaluation():
    """Return held-out synthetic benchmark metrics for all ML endpoints."""
    return {
        "warning": "All tabular metrics below are evaluated on held-out synthetic splits, not clinical hospital datasets.",
        "recommend": recommend.evaluate_model(),
        "classify": classify.evaluate_model(),
        "predict_load": predict_load.evaluate_model(),
        "analyze_text_fallback": analyze_text.evaluate_keyword_fallback(),
    }


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "VitalSync ML Microservice (Experimental)",
        "docs": "/docs",
        "endpoints": ["/recommend", "/classify", "/predict-load", "/analyze-text", "/evaluation", "/health"],
    }
