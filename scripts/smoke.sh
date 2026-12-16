#!/usr/bin/env bash
set -euo pipefail

base=${1:?Pass the running service URL}
base=${base%/}

health=$(curl -fsS --retry 30 --retry-delay 2 --retry-all-errors --max-time 15 --retry-max-time 120 "$base/health")
jq -e '.status == "ok"' <<< "$health" >/dev/null

curl -fsS --max-time 15 "$base/options" | jq -e '
  (.models_by_company.Maruti | index("Maruti Suzuki Swift") != null)
  and (.fuel_types | index("Petrol") != null)
  and (.year_min <= 2019 and .year_max >= 2019)' >/dev/null
curl -fsS --max-time 15 "$base/docs" | grep -i 'swagger-ui' >/dev/null
curl -fsS --max-time 15 "$base/openapi.json" | jq -e '.paths["/predict"].post' >/dev/null
curl -fsS --max-time 15 "$base/" | grep -F 'car-form' >/dev/null

car='{"name":"Maruti Suzuki Swift","company":"Maruti","year":2019,"kms_driven":40000,"fuel_type":"Petrol"}'
response=$(curl -fsS --max-time 15 --json "$car" "$base/predict")
jq -e --argjson car "$car" '
  .input == $car and (.predicted_price_inr | type == "number" and . >= 0)
  and .car_image.url == "/static/cars/maruti-suzuki-swift.webp"
  and (.car_image.author | length > 0)
  and (.car_image.source_url | startswith("https://commons.wikimedia.org/wiki/File:"))' <<< "$response" >/dev/null
photo=$(jq -r '.car_image.url' <<< "$response")
media_type=$(curl -fsS --max-time 15 -o /dev/null --write-out '%{content_type}' "$base$photo")
if [[ "$media_type" != "image/webp" ]]; then
  printf 'Expected image/webp for %s, received %s\n' "$photo" "$media_type" >&2
  exit 1
fi
printf 'POST /predict returned INR %s\n' "$(jq -r '.predicted_price_inr' <<< "$response")"

for invalid in '.year = 2030' '.company = "Honda"' '.kms_driven = -1'; do
  payload=$(jq "$invalid" <<< "$car")
  status=$(curl -sS --max-time 15 --output /dev/null --write-out '%{http_code}' --json "$payload" "$base/predict")
  if [[ "$status" != 422 ]]; then
    printf 'Expected 422 for %s, received %s\n' "$invalid" "$status" >&2
    exit 1
  fi
done
printf 'HTTP checks passed on %s\n' "$base"
