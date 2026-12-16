"use strict";

const byId = (id) => document.getElementById(id);
const form = byId("car-form");
const company = byId("company");
const model = byId("name");
const year = byId("year");
const kms = byId("kms");
const distance = new Intl.NumberFormat("en-IN");
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
});
let options;

byId("how").addEventListener("click", () => byId("guide").showModal());
byId("retry").addEventListener("click", loadOptions);
byId("reset").addEventListener("click", resetDetails);

function setBusy(message) {
  byId("fields").disabled = Boolean(message);
  byId("reset").disabled = Boolean(message);
  byId("action").textContent = message || "Predict price";
  form.setAttribute("aria-busy", String(Boolean(message)));
}

function clearResult() {
  byId("out").hidden = true;
  byId("photo").hidden = true;
  byId("photo").replaceChildren();
  byId("photo-credit").hidden = true;
  byId("error").hidden = true;
}

function showPhoto(photo) {
  if (!photo?.url) return;
  const frame = byId("photo");
  const image = new Image();
  image.alt = `Reference photo of ${photo.pictured}`;
  image.decoding = "async";
  // Reserve room for the caption before scrolling to the result on small screens.
  byId("pictured").textContent = `Pictured · ${photo.pictured}`;
  byId("source").textContent = photo.author;
  byId("source").href = photo.source_url;
  byId("license").textContent = photo.license;
  byId("license").href = photo.license_url || photo.source_url;
  byId("photo-credit").hidden = false;
  image.onload = () => {
    // An earlier request can finish after reset or after another prediction.
    if (image.parentNode !== frame) return;
    frame.classList.remove("loading");
  };
  image.onerror = () => {
    if (image.parentNode !== frame) return;
    byId("photo-credit").hidden = true;
    frame.hidden = true;
    frame.replaceChildren();
  };
  frame.classList.add("loading");
  frame.replaceChildren(image);
  frame.hidden = false;
  image.src = photo.url;
}

function showError(message, retry = false) {
  byId("message").textContent = message;
  byId("retry").hidden = !retry;
  byId("error").hidden = false;
}

function setModels(preferred) {
  const names = options.models_by_company[company.value];
  // Keep the API's full listing names as values, even when the brand is shown separately.
  const prefix = company.selectedOptions[0].text + " ";
  model.replaceChildren(...names.map((name) =>
    new Option(name.startsWith(prefix) ? name.slice(prefix.length) : name, name)
  ));
  if (names.includes(preferred)) model.value = preferred;
}

function fuelChoice(fuel) {
  const label = document.createElement("label");
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "fuel_type";
  radio.value = fuel;
  radio.required = true;
  radio.className = "sr-only";
  const text = document.createElement("span");
  text.textContent = fuel;
  label.append(radio, text);
  return label;
}

function resetDetails() {
  clearResult();
  // Start with the example in the API documentation, if supported.
  company.value = options.companies.includes("Maruti") ? "Maruti" : options.companies[0];
  setModels("Maruti Suzuki Swift");
  year.value = options.year_max;
  kms.value = distance.format(40000);
  kms.setCustomValidity("");
  byId("fuel").querySelector("input").checked = true;
}

async function loadOptions() {
  clearResult();
  setBusy("Loading options…");
  try {
    const response = await fetch("/options", { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error();
    options = await response.json();
    company.replaceChildren(...options.companies.map((brand) =>
      new Option(brand === "Maruti" ? "Maruti Suzuki" : brand, brand)
    ));
    const years = [];
    for (let y = options.year_max; y >= options.year_min; y--) years.push(new Option(y, y));
    year.replaceChildren(...years);
    byId("years").textContent = ` for model years ${options.year_min}–${options.year_max}`;
    const fuels = [...options.fuel_types].sort((a, b) => Number(b === "Petrol") - Number(a === "Petrol"));
    byId("fuel").replaceChildren(...fuels.map(fuelChoice));
    resetDetails();
    setBusy("");
  } catch {
    byId("action").textContent = "Predict price";
    form.setAttribute("aria-busy", "false");
    showError("Unable to load the car options.", true);
  }
}

function kilometres() {
  const value = kms.value.trim();
  // Accept ungrouped digits and both Indian and international thousands separators.
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(value)) return NaN;
  return Number(value.replaceAll(",", ""));
}

company.addEventListener("change", () => setModels());
form.addEventListener("input", clearResult);
form.addEventListener("change", clearResult);
kms.addEventListener("input", () => kms.setCustomValidity(""));
kms.addEventListener("blur", () => {
  if (Number.isSafeInteger(kilometres())) kms.value = distance.format(kilometres());
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (byId("fields").disabled) return;
  clearResult();
  const km = kilometres();
  if (!Number.isSafeInteger(km)) {
    kms.setCustomValidity("Enter a whole number of kilometres, such as 40,000.");
    kms.reportValidity();
    return;
  }

  const car = {
    company: company.value,
    name: model.value,
    year: Number(year.value),
    kms_driven: km,
    fuel_type: form.querySelector("input[name=fuel_type]:checked").value
  };
  setBusy("Estimating…");
  try {
    const response = await fetch("/predict", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(car), signal: AbortSignal.timeout(30000)
    });
    if (response.status === 422) {
      showError("Check your car details and try again.");
      return;
    }
    if (!response.ok) throw new Error();
    const { predicted_price_inr: price, car_image: photo } = await response.json();
    if (!Number.isFinite(price)) throw new Error();
    byId("price").textContent = rupees.format(price);
    byId("vehicle").textContent = `${car.year} ${car.name}`;
    byId("specs").textContent = `${distance.format(km)} km · ${car.fuel_type}`;
    byId("out").hidden = false;
    showPhoto(photo);
  } catch {
    showError("Couldn’t get an estimate. Please try again.");
  } finally {
    setBusy("");
    const result = byId("out").hidden ? byId("error") : byId("out");
    result.scrollIntoView({ block: "nearest" });
  }
});

loadOptions();
