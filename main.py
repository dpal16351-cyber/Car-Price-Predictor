import json
from pathlib import Path
from typing import Self

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

BASE = Path(__file__).resolve().parent
model = joblib.load(BASE / "model.joblib")
meta = json.loads((BASE / "meta.json").read_text(encoding="utf-8"))

app = FastAPI(title="Car Price Predictor", version="1.0.0")
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


class CarInput(BaseModel):
    name: str = Field(..., examples=["Maruti Suzuki Swift"])
    company: str = Field(..., examples=["Maruti"])
    year: int = Field(..., ge=meta["year_min"], le=meta["year_max"], examples=[2019])
    kms_driven: int = Field(..., ge=0, examples=[40000])
    fuel_type: str = Field(..., examples=["Petrol"])

    @model_validator(mode="after")
    def check_supported_car(self) -> Self:
        models = meta["models_by_company"].get(self.company)
        if models is None:
            raise ValueError("Choose a company listed in /options.")
        if self.name not in models:
            raise ValueError("Choose a model listed for that company in /options.")
        if self.fuel_type not in meta["fuel_types"]:
            raise ValueError("Choose a fuel type listed in /options.")
        return self


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(BASE / "static" / "index.html")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/options")
def options():
    return meta


@app.post("/predict")
def predict(car: CarInput):
    df = pd.DataFrame([car.model_dump()],
                      columns=["name", "company", "year", "kms_driven", "fuel_type"])
    price = float(model.predict(df)[0])
    price = max(price, 0.0)
    return {"predicted_price_inr": round(price), "input": car.model_dump()}
