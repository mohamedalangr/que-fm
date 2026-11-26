# Start Voxa.fm Full-Stack Platform (FastAPI on :8000 + Next.js on :3000)
Write-Host "Starting Voxa.fm FastAPI Backend on http://localhost:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$env:PYTHONPATH='backend'; python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"

Write-Host "Starting Voxa.fm Next.js Web App on http://localhost:3000 ..." -ForegroundColor Magenta
npm run dev:web
