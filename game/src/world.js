// world.js — the Aurora valley: terrain heightfield, river, runway,
// village, trees, clouds and the ring course. Pure data + maths, no drawing.
//
// Coordinate system: x = east (m), y = up (m), z = south (m).
// Heading 0 faces north (-z), 90 faces east (+x). The runway runs
// north-south at the origin, threshold at z = +430, far end z = -470.

export const RUNWAY = {
  x: 0,
  zNear: 430, // south threshold (you start here, facing north)
  zFar: -470, // north end
  halfWidth: 34,
  elevation: 6,
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic hash noise so every pilot flies the same valley.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, z, scale) {
  const gx = x / scale;
  const gz = z / scale;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sz);
}

// The river bends through the valley floor west of the runway, then
// swings east past the village. Returns the river centre x for a given z.
export function riverX(z) {
  return -420 + 330 * Math.sin(z / 1150) + 120 * Math.sin(z / 430 + 1.7);
}

export function terrainHeight(x, z) {
  const rx = riverX(z);
  const distRiver = Math.abs(x - rx);
  // Valley walls rise away from the river; east wall is the taller range.
  const wall = Math.pow(clamp((distRiver - 260) / 1500, 0, 1.6), 1.7);
  let h = 4 + wall * (x > rx ? 620 : 470);
  h += valueNoise(x, z, 620) * 150 * clamp(distRiver / 700, 0, 1);
  h += valueNoise(x + 900, z - 400, 210) * 46 * clamp(distRiver / 420, 0, 1);
  h += valueNoise(x - 300, z + 800, 90) * 9;
  // Gentle farmland undulation on the valley floor.
  h += valueNoise(x, z, 340) * 10 * (1 - clamp(distRiver / 600, 0, 1));
  // Flatten the airfield plateau, including the approach corridor to
  // the south and the departure corridor to the north, so final
  // approach is a clean glide over fields rather than a hillside.
  const field = (1 - smoothstep(150, 420, Math.abs(x - 30))) *
    (1 - smoothstep(1050, 1650, Math.abs(z + 20)));
  h = lerp(h, RUNWAY.elevation, field);
  // Flatten the village bench east of the river, north of the field.
  const village = (1 - smoothstep(260, 520, Math.hypot(x - 560, z + 1250)));
  h = lerp(h, 26, village * 0.9);
  // Carve the river channel last so it stays wet through the flats.
  const channel = 1 - smoothstep(26, 120, distRiver);
  h = lerp(h, -3.5, channel * 0.92);
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - riverX(z)) < 44 && terrainHeight(x, z) < 1.5;
}

export function onRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + margin &&
    z <= RUNWAY.zNear + margin && z >= RUNWAY.zFar - margin;
}

// The eight-ring dawn course. Rings face the direction of travel so a
// pilot threads them in order, then returns south to land on runway 36.
export const RINGS = [
  { x: -60, y: 150, z: -760, r: 62, label: "Field gate" },
  { x: -520, y: 210, z: -1250, r: 60, label: "River bend" },
  { x: -180, y: 300, z: -1850, r: 58, label: "Pine climb" },
  { x: 520, y: 235, z: -1180, r: 58, label: "Village roofline" },
  { x: 650, y: 380, z: -1600, r: 62, label: "East shoulder" },
  { x: 600, y: 475, z: -850, r: 64, label: "Snowline" },
  { x: 620, y: 380, z: -80, r: 62, label: "Hangar turn" },
  { x: 240, y: 250, z: 620, r: 66, label: "Home gate" },
];

// Direction each ring faces (unit vector in xz), from course geometry.
for (let i = 0; i < RINGS.length; i++) {
  const prev = i === 0 ? { x: 0, z: 430 } : RINGS[i - 1];
  const next = i === RINGS.length - 1 ? { x: 0, z: 430 } : RINGS[i + 1];
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  RINGS[i].fx = dx / len;
  RINGS[i].fz = dz / len;
}

// --- Scenery placement (deterministic, built once) -----------------------

function scatter(count, seed, place) {
  const out = [];
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const item = place(rnd, i);
    if (item) out.push(item);
  }
  return out;
}

export const TREES = scatter(900, 1234567, (rnd) => {
  const x = (rnd() - 0.5) * 5200;
  const z = (rnd() - 0.5) * 6200 - 700;
  const h = terrainHeight(x, z);
  if (h < 2 || h > 330) return null;
  if (onRunway(x, z, 130)) return null;
  if (Math.abs(x) < 170 && z > -1050 && z < 1650) return null; // approach/departure corridor
  if (Math.abs(x - riverX(z)) < 70) return null;
  if (Math.hypot(x - 560, z + 1250) < 240) return null; // village clearing
  return { x, z, y: h, s: 0.75 + rnd() * 0.9, tone: rnd() };
});

const ROOFS = ["#b8543f", "#8a4a52", "#c47a45", "#6d5a7a", "#a03e35"];
const WALLS = ["#f2e3c8", "#e8d5b5", "#f6ead6", "#dfc9a8", "#efe0cc"];

export const HOUSES = scatter(64, 987654, (rnd, i) => {
  // Two loose streets on the village bench plus a few farmsteads.
  let x, z;
  if (i < 46) {
    const street = i % 2;
    x = 560 + (street ? 95 : -95) + (rnd() - 0.5) * 70;
    z = -1520 + Math.floor(i / 2) * 42 + (rnd() - 0.5) * 22;
  } else {
    x = 190 + rnd() * 380;
    z = -500 + rnd() * 1300;
    if (onRunway(x, z, 220)) return null;
  }
  const y = terrainHeight(x, z);
  if (y < 2 || y > 85) return null; // farmsteads sit on the valley floor
  return {
    x, z, y,
    w: 22 + rnd() * 16,
    d: 26 + rnd() * 18,
    h: 13 + rnd() * 9,
    rot: (rnd() - 0.5) * 0.5,
    roof: ROOFS[Math.floor(rnd() * ROOFS.length)],
    wall: WALLS[Math.floor(rnd() * WALLS.length)],
    lit: rnd() > 0.35,
  };
});

export const CLOUDS = scatter(34, 24680, (rnd) => ({
  x: (rnd() - 0.5) * 9000,
  y: 980 + rnd() * 520,
  z: (rnd() - 0.5) * 9000 - 800,
  s: 210 + rnd() * 380,
  drift: 2 + rnd() * 4,
}));

export const BIRDS = scatter(14, 13579, (rnd) => ({
  x: (rnd() - 0.5) * 1600,
  y: 190 + rnd() * 220,
  z: -400 - rnd() * 1600,
  phase: rnd() * Math.PI * 2,
  speed: 9 + rnd() * 7,
}));

// Airfield buildings: tower, hangars, fuel drums, windsock pole.
export const BUILDINGS = [
  { x: 150, z: 120, w: 34, d: 34, h: 74, wall: "#e9e2d2", roof: "#3d5a6e", tower: true },
  { x: 190, z: -160, w: 110, d: 80, h: 34, wall: "#9db3a8", roof: "#54686a", hangar: true },
  { x: 205, z: -330, w: 96, d: 72, h: 30, wall: "#b6a58c", roof: "#6e5a4a", hangar: true },
  { x: -170, z: 260, w: 70, d: 52, h: 24, wall: "#c9b896", roof: "#7a4a3a" },
  { x: -150, z: -60, w: 54, d: 44, h: 20, wall: "#e2d4ba", roof: "#8a5540" },
];
for (const b of BUILDINGS) b.y = terrainHeight(b.x, b.z);

export const WINDSOCK = { x: 86, z: 330, y: terrainHeight(86, 330) };
