"""Tests for VitalSync Python ML microservice structure, CORS, honesty, and evaluation."""

import os
import unittest

os.environ["ALLOWED_ORIGINS"] = "https://vitalsync-0-2.vercel.app, http://localhost:3000, *"

import main  # noqa: E402
from routers import analyze_text, classify, predict_load, recommend  # noqa: E402


class TestMLService(unittest.TestCase):
    def test_router_routes_registered(self):
        paths = {route.path for route in main.app.routes}
        self.assertIn("/recommend/", paths)
        self.assertIn("/classify/", paths)
        self.assertIn("/predict-load/", paths)
        self.assertIn("/analyze-text/", paths)
        self.assertIn("/evaluation", paths)
        self.assertIn("/health", paths)

    def test_cors_allowlist_strips_wildcard_and_preserves_prod(self):
        origins = main.get_allowed_origins()
        self.assertIn("https://vitalsync-0-2.vercel.app", origins)
        self.assertIn("http://localhost:3000", origins)
        self.assertNotIn("*", origins)

    def test_health_payload(self):
        body = main.health_check()
        self.assertEqual(body["status"], "ok")
        self.assertTrue(body["experimental"])
        self.assertIn("https://vitalsync-0-2.vercel.app", body["allowed_origins"])

    def test_recommend_marked_experimental(self):
        out = recommend.recommend_hospital(
            recommend.RecommendInput(distance=4.5, hospital_capacity=80, patient_severity=9)
        )
        self.assertTrue(out.experimental)
        self.assertEqual(out.trained_on, "synthetic_data")
        self.assertGreaterEqual(out.score, 0)
        self.assertLessEqual(out.score, 100)

    def test_classify_never_claims_calibrated_confidence(self):
        out = classify.classify_patient(
            classify.ClassifyInput(heart_rate=150, oxygen_level=82, injury_severity=9)
        )
        self.assertEqual(out.priority, "Critical")
        self.assertFalse(out.calibrated)
        self.assertTrue(out.experimental)

    def test_analyze_text_fallback_no_fake_1_0_confidence(self):
        original_key = analyze_text.HF_API_KEY
        analyze_text.HF_API_KEY = ""
        try:
            out = analyze_text.analyze_emergency_text(
                analyze_text.TextInput(message="Patient has severe bleeding and chest pain")
            )
        finally:
            analyze_text.HF_API_KEY = original_key
        self.assertEqual(out.urgency, "high")
        self.assertIsNone(out.experimental_score)
        self.assertFalse(out.calibrated)
        self.assertEqual(out.source, "keyword_fallback")

    def test_predict_load_experimental(self):
        out = predict_load.predict_hospital_load(
            predict_load.LoadInput(current_patients=80, available_beds=40, incoming_cases_per_hour=12)
        )
        self.assertTrue(out.experimental)
        self.assertEqual(out.trained_on, "synthetic_data")
        self.assertGreaterEqual(out.predicted_load_percent, 0)
        self.assertLessEqual(out.predicted_load_percent, 100)

    def test_evaluation_endpoint(self):
        data = main.get_evaluation()
        self.assertIn("accuracy", data["classify"])
        self.assertIn("r2", data["recommend"])
        self.assertIn("r2", data["predict_load"])
        self.assertEqual(data["analyze_text_fallback"]["correct"], 10)


if __name__ == "__main__":
    unittest.main()
