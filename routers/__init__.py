"""VitalSync ML Microservice FastAPI routers package."""

from . import analyze_text, classify, predict_load, recommend

__all__ = ["recommend", "classify", "predict_load", "analyze_text"]
