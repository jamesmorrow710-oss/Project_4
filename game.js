// Use a website-restricted Maps JavaScript API key for your local and submitted URLs.
const MAPS_API_KEY = "AIzaSyCuCvvZoiJ1iVYC5rQCQ1DR80OHdF3Y_5U";

// Rectangular answer areas based on OpenStreetMap building outlines.
// Each bounds object is used for both grading and drawing the answer.
const locations = [
  {
    name: "University Library",
    bounds: { north: 34.2403377, south: 34.239868, east: -118.5286959, west: -118.5299599 },
  },
  {
    name: "Charles H. Noski Auditorium",
    bounds: { north: 34.2423674, south: 34.2421252, east: -118.5311323, west: -118.5314248 },
  },
  {
    name: "The Soraya",
    bounds: { north: 34.2366605, south: 34.2357755, east: -118.5274795, west: -118.5287462 },
  },
  {
    name: "Student Recreation Center",
    bounds: { north: 34.2406193, south: 34.2393274, east: -118.5246751, west: -118.5251707 },
  },
  {
    name: "Jacaranda Hall",
    bounds: { north: 34.2420796, south: 34.2410138, east: -118.5278471, west: -118.529453 },
  },
];

const progress = document.querySelector("#progress");
const prompt = document.querySelector("#prompt");
const feedback = document.querySelector("#feedback");
const scoreDisplay = document.querySelector("#score");
const bestDisplay = document.querySelector("#best");
const next = document.querySelector("#next");
const restart = document.querySelector("#restart");
const bestKey = "csun-map-quiz-best";
let bestScore = readBest();
let roundIndex = 0;
let score = 0;
let phase = "loading";
const answerAreas = [];

// A missing or invalid saved score is treated as a first visit.
function readBest() {
  try {
    const saved = localStorage.getItem(bestKey);
    if (saved === null) return null;
    const value = Number(saved);
    return Number.isInteger(value) && value >= 0 && value <= locations.length ? value : null;
  } catch {
    return null;
  }
}

function displayScores() {
  scoreDisplay.textContent = `Score: ${score} / ${locations.length}`;
  bestDisplay.textContent = bestScore === null
    ? "Best score: —"
    : `Best score: ${bestScore} / ${locations.length}`;
}

function showRound(shouldFocus = false) {
  phase = "guessing";
  progress.textContent = `Round ${roundIndex + 1} of ${locations.length}`;
  prompt.textContent = locations[roundIndex].name;
  feedback.textContent = "";
  delete feedback.dataset.result;
  next.hidden = true;
  restart.hidden = true;
  displayScores();
  if (shouldFocus) prompt.focus();
}

function celebratePerfectScore() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const confetti = document.createElement("div");
  confetti.className = "confetti";
  confetti.setAttribute("aria-hidden", "true");
  const colors = ["#a71930", "#f3b61f", "#17804a", "#296bcc"];

  for (let i = 0; i < 48; i += 1) {
    const piece = document.createElement("span");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 350}ms`;
    confetti.append(piece);
  }

  document.body.append(confetti);
  // Let the last pieces finish falling before removing the overlay.
  window.setTimeout(() => confetti.remove(), 2200);
}

function gradeGuess({ latLng }) {
  // Once the answer is revealed, extra double-clicks can’t score again.
  if (phase !== "guessing" || !latLng) return;
  phase = "revealed";

  // Check the clicked coordinates against the same rectangle we show as the answer.
  const { bounds } = locations[roundIndex];
  const correct = new google.maps.LatLngBounds(bounds).contains(latLng);
  const color = correct ? "#148540" : "#c61e35";
  if (correct) score += 1;

  answerAreas[roundIndex].setOptions({ strokeColor: color, fillColor: color, visible: true });
  feedback.textContent = correct ? "Correct!" : "Incorrect. The correct area is highlighted in red.";
  feedback.dataset.result = correct ? "correct" : "incorrect";
  displayScores();

  if (roundIndex < locations.length - 1) {
    next.hidden = false;
    return;
  }

  phase = "finished";
  if (bestScore === null || score > bestScore) {
    bestScore = score;
    try {
      localStorage.setItem(bestKey, String(bestScore));
    } catch {
      // The current session still retains the best score if storage is unavailable.
    }
  }
  progress.textContent = "Quiz complete";
  feedback.textContent += ` You got ${score} out of ${locations.length} correct.`;
  displayScores();
  restart.hidden = false;
  if (score === locations.length) celebratePerfectScore();
}

next.addEventListener("click", () => {
  if (phase !== "revealed") return;
  roundIndex += 1;
  showRound(true);
});

restart.addEventListener("click", () => {
  if (phase !== "finished") return;
  // Keep revealed boxes between rounds and clear them when a new game starts.
  for (const area of answerAreas) area.setVisible(false);
  roundIndex = 0;
  score = 0;
  showRound(true);
});

window.initMap = function () {
  if (phase !== "loading") return;
  const mapElement = document.querySelector("#map");
  const map = new google.maps.Map(mapElement, {
    center: { lat: 34.23925, lng: -118.52712 },
    zoom: 16,
    mapTypeId: "roadmap",
    isFractionalZoomEnabled: true,
    //
    //
    //
    // Turn off Google Maps gestures, including the default double-click zoom.
    gestureHandling: "none",
    keyboardShortcuts: false,
    //
    //
    // Turn off Google Maps UI elements, including the default zoom control.
    disableDefaultUI: true,
    zoomControl: false,
    clickableIcons: false,
    //
    //
    // Turn off Google Maps labels and points of interest.
    styles: [
      { elementType: "labels", stylers: [{ visibility: "off" }] },
      { featureType: "poi", stylers: [{ visibility: "off" }] },
    ],
    draggableCursor: "crosshair",
  });

  // Fit the fixed view once so the outermost answers remain visible on narrow screens.
  const campus = new google.maps.LatLngBounds();
  for (const { bounds } of locations) {
    campus.union(new google.maps.LatLngBounds(bounds));
    answerAreas.push(new google.maps.Rectangle({
      map,
      bounds,
      // Let clicks on a revealed box reach the map during later rounds.
      clickable: false,
      fillOpacity: 0.48,
      strokeWeight: 3,
      visible: false,
    }));
  }
  map.fitBounds(campus, 12);
  //
  //
  // Google Maps still fires dblclick with the latitude and longitude of the guess.
  // gradeGuess uses those coordinates to score the current round.
  map.addListener("dblclick", gradeGuess);
  showRound();
};

function mapError(message) {
  phase = "error";
  prompt.textContent = "Map unavailable";
  progress.textContent = "Setup required";
  feedback.textContent = message;
  next.hidden = true;
  restart.hidden = true;
}

window.gm_authFailure = () => {
  mapError("Check the API key, billing, Maps JavaScript API access, and website restrictions.");
};

displayScores();
if (MAPS_API_KEY === "YOUR_GOOGLE_MAPS_API_KEY") {
  mapError("Add your Google Maps API key at the top of game.js, then refresh.");
} else {
  const script = document.createElement("script");
  const params = new URLSearchParams({ key: MAPS_API_KEY, callback: "initMap", loading: "async" });
  script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
  script.async = true;
  script.onerror = () => mapError("Google Maps could not be reached. Check your connection and refresh.");
  document.head.append(script);
}
