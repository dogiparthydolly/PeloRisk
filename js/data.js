// ─── Stage & weather metadata ────────────────────────────────────────────────
const STAGE = {
  name: 'Stage 12: Nice → Valberg',
  distance: 191,
  category: 'Mountain',
  weather: {
    conditions: 'Partly Cloudy',
    tempC: 18,
    windKph: 22,
    windDir: 'NW',
    humidity: 68,
    precipChance: 35,
  },
};

// ─── Risk factor display metadata ────────────────────────────────────────────
const FACTOR_META = {
  weather:    { label: 'Weather',          icon: '🌧️', color: '#60a5fa' },
  gradient:   { label: 'Gradient',         icon: '⛰️',  color: '#34d399' },
  speed:      { label: 'Past Speed',       icon: '💨', color: '#fb923c' },
  peloton:    { label: 'Peloton Density',  icon: '🚴', color: '#a78bfa' },
  spectators: { label: 'Spectator Crowd',  icon: '👥', color: '#f472b6' },
  turns:      { label: 'Turn Sharpness',   icon: '↩️',  color: '#facc15' },
};

// ─── Default weights (must stay in 0-1 range each; normalised internally) ───
const DEFAULT_WEIGHTS = {
  weather:    0.15,
  gradient:   0.25,
  speed:      0.20,
  peloton:    0.15,
  spectators: 0.10,
  turns:      0.15,
};

// ─── Route waypoints ─────────────────────────────────────────────────────────
// r = raw risk scores 0–100 per factor
const RAW_WAYPOINTS = [
  { km: 0,   lat: 43.7102, lng: 7.2620, elev: 5,    name: 'Nice (Départ)',               r: { weather: 20, gradient:  5, speed: 82, peloton: 95, spectators: 92, turns: 12 } },
  { km: 7,   lat: 43.7500, lng: 7.2480, elev: 22,   name: 'Cagnes-sur-Mer',              r: { weather: 22, gradient:  8, speed: 80, peloton: 90, spectators: 85, turns: 15 } },
  { km: 15,  lat: 43.8000, lng: 7.2350, elev: 125,  name: 'La Gaude',                   r: { weather: 26, gradient: 20, speed: 70, peloton: 82, spectators: 72, turns: 28 } },
  { km: 24,  lat: 43.8470, lng: 7.2100, elev: 330,  name: 'Vence',                      r: { weather: 30, gradient: 28, speed: 62, peloton: 76, spectators: 68, turns: 35 } },
  { km: 35,  lat: 43.8900, lng: 7.1700, elev: 685,  name: 'Coursegoules',               r: { weather: 38, gradient: 40, speed: 50, peloton: 65, spectators: 45, turns: 50 } },
  { km: 47,  lat: 43.9400, lng: 7.1400, elev: 920,  name: 'Gréolières',                 r: { weather: 42, gradient: 46, speed: 44, peloton: 58, spectators: 38, turns: 58 } },
  { km: 58,  lat: 43.9800, lng: 7.1800, elev: 1055, name: 'Entrevaux Valley',           r: { weather: 38, gradient: 28, speed: 57, peloton: 62, spectators: 32, turns: 35 } },
  { km: 70,  lat: 44.0200, lng: 7.2200, elev: 985,  name: 'Roquebillière',              r: { weather: 43, gradient: 33, speed: 50, peloton: 58, spectators: 40, turns: 42 } },
  { km: 82,  lat: 44.0670, lng: 7.2530, elev: 1005, name: 'St-Martin-Vésubie',          r: { weather: 48, gradient: 40, speed: 42, peloton: 55, spectators: 48, turns: 50 } },
  { km: 92,  lat: 44.0900, lng: 7.1800, elev: 1185, name: 'La Colmiane',               r: { weather: 54, gradient: 54, speed: 35, peloton: 50, spectators: 38, turns: 62 } },
  { km: 102, lat: 44.1060, lng: 7.1200, elev: 1455, name: 'Valdeblore',                r: { weather: 60, gradient: 63, speed: 28, peloton: 46, spectators: 32, turns: 70 } },
  { km: 113, lat: 44.1450, lng: 7.0700, elev: 1855, name: 'Col Lombarde (base)',        r: { weather: 68, gradient: 74, speed: 22, peloton: 42, spectators: 28, turns: 80 } },
  { km: 124, lat: 44.1790, lng: 7.0190, elev: 2350, name: 'Col de la Lombarde ★',      r: { weather: 80, gradient: 70, speed: 18, peloton: 38, spectators: 22, turns: 65 } },
  { km: 130, lat: 44.1900, lng: 7.0400, elev: 1900, name: 'Descent – Isola (top)',     r: { weather: 65, gradient: 88, speed: 80, peloton: 52, spectators: 28, turns: 92 } },
  { km: 140, lat: 44.1880, lng: 7.0600, elev: 1195, name: 'Mid-descent hairpins',      r: { weather: 62, gradient: 85, speed: 76, peloton: 55, spectators: 35, turns: 88 } },
  { km: 150, lat: 44.1800, lng: 7.0300, elev: 875,  name: 'Isola Village',             r: { weather: 45, gradient: 22, speed: 60, peloton: 62, spectators: 45, turns: 28 } },
  { km: 160, lat: 44.0740, lng: 6.9890, elev: 485,  name: 'St-Sauveur-sur-Tinée',     r: { weather: 40, gradient: 15, speed: 66, peloton: 68, spectators: 50, turns: 20 } },
  { km: 170, lat: 44.1100, lng: 6.9400, elev: 855,  name: 'Beuil',                     r: { weather: 50, gradient: 48, speed: 40, peloton: 70, spectators: 55, turns: 56 } },
  { km: 180, lat: 44.1400, lng: 6.8950, elev: 1455, name: 'Col de la Couillole',       r: { weather: 62, gradient: 72, speed: 28, peloton: 75, spectators: 65, turns: 72 } },
  { km: 186, lat: 44.1200, lng: 6.9100, elev: 1605, name: 'Valberg Approach',          r: { weather: 58, gradient: 66, speed: 25, peloton: 80, spectators: 78, turns: 63 } },
  { km: 191, lat: 44.0900, lng: 6.9300, elev: 1669, name: 'Valberg (Arrivée) ★',      r: { weather: 55, gradient: 60, speed: 22, peloton: 88, spectators: 90, turns: 58 } },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function calcTotalRisk(r, w) {
  const sum = w.weather + w.gradient + w.speed + w.peloton + w.spectators + w.turns;
  const norm = sum > 0 ? 1 / sum : 1;
  return Math.round(
    (r.weather    * w.weather    +
     r.gradient   * w.gradient   +
     r.speed      * w.speed      +
     r.peloton    * w.peloton    +
     r.spectators * w.spectators +
     r.turns      * w.turns) * norm
  );
}

function getRiskLevel(score) {
  if (score < 30) return { level: 'LOW',      color: '#10b981', bg: '#10b98120' };
  if (score < 55) return { level: 'MEDIUM',   color: '#f59e0b', bg: '#f59e0b20' };
  if (score < 75) return { level: 'HIGH',     color: '#f97316', bg: '#f9731620' };
  return               { level: 'CRITICAL', color: '#ef4444', bg: '#ef444420' };
}

function buildRoute(weights) {
  return RAW_WAYPOINTS.map((wp) => ({
    ...wp,
    risk: { ...wp.r, total: calcTotalRisk(wp.r, weights) },
  }));
}
