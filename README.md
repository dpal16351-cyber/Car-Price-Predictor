# Car Price Predictor – FastAPI

Estimate a used car’s price in Indian rupees from its make, model, year, kilometres driven, and fuel type. For example, the model estimates ₹3,85,133 for a 2019 Maruti Suzuki Swift with a petrol engine and 40,000 km on the odometer.

The FastAPI app serves a scikit-learn linear regression model trained on 815 cleaned listings from `quicker_car.csv`, covering model years 1995–2019. The web form and `POST /predict` use the same model. The app runs in Docker on Render’s Free plan (0.1 CPU, 512 MB RAM).

**Live on Render** · [Web UI](https://dpal16351-car-price-predictor.onrender.com/) · [Swagger](https://dpal16351-car-price-predictor.onrender.com/docs)

## Local run

From the repository root, use a Python 3.12 virtual environment.

    python -m pip install -r requirements.txt
    python train.py
    python -m uvicorn main:app --host 0.0.0.0 --port 8000

Training reads `quicker_car.csv` and writes `model.joblib` and `meta.json` next to `main.py`. Run it once after setup and again whenever the training data or dependencies change. On Linux x86_64, add `-c constraints-linux-py312.txt` to the install command to reproduce the Docker package versions.

After Uvicorn starts, open `http://localhost:8000/` for the web form or `http://localhost:8000/docs` for Swagger on the same computer.

## Docker

    docker build -t car-price-api .
    docker run --rm -p 8000:8000 car-price-api

The image trains the model during the build. It copies the API and static UI after training, so UI-only changes can reuse the training layer. Run this command to check a platform-assigned port locally.

    docker run --rm -e PORT=10000 -p 10000:10000 car-price-api

Open `http://localhost:10000/health`. For a Render Docker web service, use the repository root, the default Docker command, and `/health` as the health check path.

## API

- `GET /health` returns `{"status":"ok"}` once the app has loaded.
- `GET /options` returns the supported companies, models by company, fuel types and year range. The supplied training data covers model years 1995–2019.
- `GET /docs` opens Swagger UI. Open `POST /predict` and choose **Try it out** to test this payload.

    ```json
    {"name":"Maruti Suzuki Swift","company":"Maruti","year":2019,"kms_driven":40000,"fuel_type":"Petrol"}
    ```

Successful predictions include `predicted_price_inr` (rounded rupees) and the submitted `input`. Unsupported company/model selections, fuel types, out-of-range years and negative mileage return HTTP 422.

### Car photos

`POST /predict` also returns `car_image`. Resolve its `url` against the API origin to fetch the WebP photo. For the Swift example, the path is [`/static/cars/maruti-suzuki-swift.webp`](https://dpal16351-car-price-predictor.onrender.com/static/cars/maruti-suzuki-swift.webp). The object includes `pictured`, `author`, `source_url`, `license` and `license_url`. If no image is available, `car_image` is `null` and the price still works.

The [photo catalog](static/cars/catalog.json) matches exact listing names to representative photos. Related trims share an image. The pictured year, colour, trim or regional badge can differ. The web form labels the pictured vehicle and links to the source and license.

Photos were sourced through the Wikimedia Commons API and converted to WebP. The Tata Venture image is a still from the credited video. Each image retains the terms of the license listed in the catalog. The app serves the images locally and fetches only the selected image after prediction. No image service key is required.
