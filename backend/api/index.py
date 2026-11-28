import sys
import traceback
from pathlib import Path

# Ensure backend/ is on sys.path so `from app.main import app` resolves on Vercel Python runtime
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

try:
    from app.main import app  # noqa: E402, F401
except Exception:
    from fastapi import FastAPI

    _boot_err = traceback.format_exc()
    app = FastAPI()

    @app.get("/{full_path:path}")
    @app.post("/{full_path:path}")
    async def _boot_error(full_path: str = ""):
        return {"status": "boot_error", "traceback": _boot_err}
