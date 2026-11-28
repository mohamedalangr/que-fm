import sys
from pathlib import Path

# Ensure backend/ is on sys.path so `from app.main import app` resolves on Vercel Python runtime
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402, F401
