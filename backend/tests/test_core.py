import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("FIREBASE_USER_STORE_ENABLED", "false")

from app.services.firebase_user_store import compute_next_streak
from app.services.vibe_shield import evaluate_question_vibe


class CoreSystemTests(unittest.TestCase):
    def test_compute_next_streak_same_day_does_not_inflate(self):
        streak, date = compute_next_streak(5, "2026-12-03", "2026-12-03", "2026-12-02")
        self.assertEqual(streak, 5)
        self.assertEqual(date, "2026-12-03")

    def test_compute_next_streak_consecutive_day_increments(self):
        streak, date = compute_next_streak(5, "2026-12-02", "2026-12-03", "2026-12-02")
        self.assertEqual(streak, 6)
        self.assertEqual(date, "2026-12-03")

    def test_compute_next_streak_missed_day_resets_to_one(self):
        streak, date = compute_next_streak(5, "2026-11-30", "2026-12-03", "2026-12-02")
        self.assertEqual(streak, 1)
        self.assertEqual(date, "2026-12-03")

    def test_vibe_shield_allows_friendly_question(self):
        res = evaluate_question_vibe("What inspired your latest design?", "balanced")
        self.assertTrue(res.allowed)


if __name__ == "__main__":
    unittest.main()
