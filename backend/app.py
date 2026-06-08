from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import joblib
import pandas as pd

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = joblib.load("multi_class_ids.pkl")


selector = joblib.load("selector.pkl")
feature_columns = joblib.load("feature_columns.pkl")
label_encoder = joblib.load("label_encoder.pkl")

data = pd.read_parquet("unsw_test.parquet")

@app.get("/predict")
def predict():
    try:
        row = data.sample(1)

        print("ROW:", row.columns)

        X = row.drop(columns=['label', 'attack_cat'], errors='ignore')

        print("AFTER DROP:", X.shape)

        X = pd.get_dummies(X)
        X = X.reindex(columns=feature_columns, fill_value=0)

        print("AFTER ENCODING:", X.shape)

        X = selector.transform(X)

        pred = model.predict(X)[0]
        probs = model.predict_proba(X)[0]

        attack_type = label_encoder.inverse_transform([pred])[0]

        return {
            "result": int(pred),
            "confidence": float(max(probs)),
            "attack_type": attack_type,
            "proto": row['proto'].values[0] if 'proto' in row.columns else None,
        }

    except Exception as e:
        print("ERROR:", str(e))
        return {"error": str(e)}