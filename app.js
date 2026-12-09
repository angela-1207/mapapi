const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY_MS = 400;
const REQUEST_INTERVAL_MS = 1100;

const locations = {
  origin: null,
  destination: null,
};

const searchStates = new Map();
let nextRequestAt = 0;

function getFieldElements(name) {
  const field = document.querySelector(`[data-field="${name}"]`);
  return {
    field,
    input: field.querySelector("input"),
    list: field.querySelector(".suggestions"),
    message: field.querySelector(".field-message"),
    clearButton: field.querySelector(".clear-button"),
  };
}

function cancelSearch(name) {
  const previous = searchStates.get(name);
  if (!previous) {
    return;
  }

  window.clearTimeout(previous.timer);
  previous.controller.abort();
  searchStates.delete(name);
}

function setFieldMessage(name, message, isError) {
  const { message: messageElement } = getFieldElements(name);
  messageElement.textContent = message;
  messageElement.classList.toggle("is-error", Boolean(isError));
}

function closeSuggestions(name) {
  const { input, list } = getFieldElements(name);
  list.hidden = true;
  list.replaceChildren();
  input.setAttribute("aria-expanded", "false");
}

function formatPlace(result) {
  const mainName = result.name || result.display_name.split(",")[0];
  const detail = result.display_name;
  const secondary = detail.startsWith(mainName)
    ? detail.slice(mainName.length).replace(/^,\s*/, "")
    : detail;

  return {
    label: mainName,
    detail: secondary,
    lat: Number(result.lat),
    lon: Number(result.lon),
  };
}

function addSuggestion(name, place, index) {
  const { list } = getFieldElements(name);
  const item = document.createElement("li");
  const button = document.createElement("button");
  const title = document.createElement("span");
  const detail = document.createElement("span");

  item.setAttribute("role", "option");
  button.type = "button";
  button.className = "suggestion-option";
  button.setAttribute("aria-selected", "false");
  button.dataset.index = String(index);
  title.className = "suggestion-title";
  title.textContent = place.label;
  detail.className = "suggestion-detail";
  detail.textContent = place.detail;
  button.append(title, detail);
  item.append(button);
  list.append(item);
}

function renderSuggestions(name, places) {
  const { input, list } = getFieldElements(name);
  list.replaceChildren();

  places.forEach((place, index) => addSuggestion(name, place, index));
  list.hidden = places.length === 0;
  input.setAttribute("aria-expanded", String(places.length > 0));
}

function reserveRequestSlot(signal) {
  const requestAt = Math.max(Date.now(), nextRequestAt);
  nextRequestAt = requestAt + REQUEST_INTERVAL_MS;
  const wait = requestAt - Date.now();

  if (wait <= 0) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, wait);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("검색이 취소되었습니다.", "AbortError"));
      },
      { once: true },
    );
  });
}

async function searchPlaces(query, signal) {
  await reserveRequestSlot(signal);
  if (signal.aborted) {
    throw new DOMException("검색이 취소되었습니다.", "AbortError");
  }

  const url = new URL(NOMINATIM_URL);
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    limit: "5",
    "accept-language": "ko",
  });

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`장소 검색에 실패했습니다. (${response.status})`);
  }

  return response.json();
}

function scheduleSearch(name, query) {
  cancelSearch(name);
  closeSuggestions(name);

  const controller = new AbortController();
  const state = { controller, timer: null };
  searchStates.set(name, state);

  state.timer = window.setTimeout(async () => {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      closeSuggestions(name);
      setFieldMessage(
        name,
        trimmedQuery ? "두 글자 이상 입력해 주세요." : "",
        false,
      );
      return;
    }

    setFieldMessage(name, "장소를 찾고 있어요...", false);
    try {
      const results = await searchPlaces(trimmedQuery, controller.signal);
      if (searchStates.get(name) !== state) {
        return;
      }

      const places = results
        .map(formatPlace)
        .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lon));
      state.places = places;
      renderSuggestions(name, places);
      setFieldMessage(
        name,
        places.length ? "검색 결과에서 장소를 선택해 주세요." : "검색 결과가 없습니다.",
        false,
      );
    } catch (error) {
      if (
        (error instanceof Error && error.name === "AbortError") ||
        searchStates.get(name) !== state
      ) {
        return;
      }

      closeSuggestions(name);
      const detail = error instanceof Error ? error.message : "알 수 없는 오류";
      setFieldMessage(name, `검색 중 문제가 발생했어요. ${detail}`, true);
    }
  }, SEARCH_DELAY_MS);
}

function haversineDistance(first, second) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.lat - first.lat);
  const longitudeDifference = radians(second.lon - first.lon);
  const firstLatitude = radians(first.lat);
  const secondLatitude = radians(second.lat);
  const haversine = Math.min(
    1,
    Math.sin(latitudeDifference / 2) ** 2 +
      Math.cos(firstLatitude) *
        Math.cos(secondLatitude) *
        Math.sin(longitudeDifference / 2) ** 2,
  );

  return 6371.0088 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function updateResult() {
  const result = document.querySelector("#result");
  const origin = locations.origin;
  const destination = locations.destination;

  if (!origin || !destination) {
    result.hidden = true;
    return;
  }

  const distance = haversineDistance(origin, destination);
  document.querySelector("#distance-value").textContent = distance.toLocaleString(
    "ko-KR",
    { maximumFractionDigits: 1 },
  );
  document.querySelector("#origin-result").textContent = origin.label;
  document.querySelector("#destination-result").textContent = destination.label;

  const mapUrl = new URL("https://www.openstreetmap.org/directions");
  mapUrl.searchParams.set("engine", "fossgis_osrm_car");
  mapUrl.searchParams.set(
    "route",
    `${origin.lat},${origin.lon};${destination.lat},${destination.lon}`,
  );
  document.querySelector("#map-link").href = mapUrl.toString();
  result.hidden = false;
}

function selectPlace(name, index) {
  const state = searchStates.get(name);
  const place = state && state.places && state.places[index];
  if (!place) {
    return;
  }

  const { input, clearButton } = getFieldElements(name);
  locations[name] = place;
  input.value = place.label;
  clearButton.hidden = false;
  setFieldMessage(name, place.detail, false);
  closeSuggestions(name);
  updateResult();
}

for (const name of ["origin", "destination"]) {
  const { input, list, clearButton } = getFieldElements(name);

  input.addEventListener("input", () => {
    locations[name] = null;
    clearButton.hidden = input.value.length === 0;
    document.querySelector("#result").hidden = true;
    scheduleSearch(name, input.value);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSuggestions(name);
    } else if (event.key === "ArrowDown" && !list.hidden) {
      event.preventDefault();
      list.querySelector("button")?.focus();
    }
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-index]");
    if (button) {
      selectPlace(name, Number(button.dataset.index));
    }
  });

  list.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSuggestions(name);
      input.focus();
    }
  });

  clearButton.addEventListener("click", () => {
    cancelSearch(name);
    locations[name] = null;
    input.value = "";
    clearButton.hidden = true;
    closeSuggestions(name);
    setFieldMessage(name, "", false);
    updateResult();
    input.focus();
  });
}

document.querySelector(".swap-button").addEventListener("click", () => {
  for (const name of ["origin", "destination"]) {
    cancelSearch(name);
  }

  const origin = locations.origin;
  const destination = locations.destination;
  locations.origin = destination;
  locations.destination = origin;

  for (const name of ["origin", "destination"]) {
    const { input, clearButton } = getFieldElements(name);
    input.value = locations[name] ? locations[name].label : "";
    clearButton.hidden = !locations[name];
    closeSuggestions(name);
    setFieldMessage(name, locations[name] ? locations[name].detail : "", false);
  }

  updateResult();
});

document.addEventListener("click", (event) => {
  for (const name of ["origin", "destination"]) {
    const { field } = getFieldElements(name);
    if (!field.contains(event.target)) {
      closeSuggestions(name);
    }
  }
});
