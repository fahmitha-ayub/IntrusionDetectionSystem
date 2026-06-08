# NetSentinel IDS Dashboard

A clean, minimal cybersecurity dashboard UI for a machine learning-based
intrusion detection system trained on the UNSW-NB15 dataset.

---

## File Structure

```
netsentinel-ids/
├── index.html   ← Markup & layout
├── style.css    ← All styling (variables, components, animations)
├── app.js       ← Simulation logic, chart, API calls, UI updates
└── README.md    ← This file
```

---

## How to Run Locally

### Option 1 — VS Code Live Server (recommended)
1. Open the `netsentinel-ids/` folder in VS Code
2. Install the **Live Server** extension (ritwickdey.LiveServer)
3. Right-click `index.html` → **Open with Live Server**
4. Dashboard opens at `http://127.0.0.1:5500`

### Option 2 — Python HTTP server
```bash
cd netsentinel-ids
python -m http.server 5500
# Open http://localhost:5500
```

### Option 3 — Node http-server
```bash
npm install -g http-server
cd netsentinel-ids
http-server -p 5500
# Open http://localhost:5500
```

> **Note:** You must serve via a local server (not `file://`) because
> `fetch()` calls require HTTP. Double-clicking `index.html` directly
> will not work.

---

## Connecting Your Backend

The `callPredict()` function in `app.js` targets:
```
GET http://localhost:8000/predict
```

Expected response format:
```json
{ "result": 0, "confidence": 0.85 }
```
- `result`: `0` = Normal, `1` = Attack
- `confidence`: float between 0.0 and 1.0

If the API is unreachable (CORS error, server down), the dashboard
automatically falls back to a **mock simulator** with ~30% attack rate,
so you can demo the UI without a running backend.

### FastAPI example (minimal backend)
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import random

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

@app.get("/predict")
def predict():
    # Replace this with your actual ML model inference
    result = random.choice([0, 1])
    return {"result": result, "confidence": round(random.uniform(0.65, 0.99), 2)}
```

Run with:
```bash
uvicorn main:app --reload --port 8000
```

---

## Dashboard Features

| Feature | Details |
|---|---|
| Metric cards | Total / Attacks / Normal / Attack Rate with animated progress bars |
| Trend chart | Line chart of last 30 events (Chart.js) |
| Distribution donut | Live SVG donut showing attack vs normal split |
| Threat meter | Dynamic level: Low → Moderate → High → Critical |
| Activity log | Last 20 events with timestamp, IP, protocol, badge, confidence bar |
| Toast alerts | Red notification on every attack (rate-limited to 1 per 1.2s) |
| Pause / Resume | Freeze and resume simulation mid-run |
| Mock fallback | Auto-activates if backend is unreachable |

---

## Customisation

| What | Where |
|---|---|
| Simulation speed | `SIM_INTERVAL_MS` constant in `app.js` |
| Attack probability (mock) | `Math.random() < 0.3` in `callPredict()` |
| Max log rows | `MAX_LOG` constant in `app.js` |
| Trend window | `MAX_TREND` constant in `app.js` |
| Colors / theme | CSS variables in `:root` block in `style.css` |
| API endpoint | `fetch('http://localhost:8000/predict')` in `app.js` |
