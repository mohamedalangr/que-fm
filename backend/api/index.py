import sys
import traceback
from pathlib import Path
from fastapi import FastAPI

# Ensure backend/ is on sys.path so `from app.main import app` resolves on Vercel Python runtime
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

app = FastAPI()

try:
    from app.main import app as _voxa_app  # noqa: E402
    app = _voxa_app
except Exception:
    _boot_err = traceback.format_exc()

    @app.get("/{full_path:path}")
    @app.post("/{full_path:path}")
    async def _boot_error(full_path: str = ""):
        return {"status": "boot_error", "traceback": _boot_err}
