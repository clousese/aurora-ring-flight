// main.js — boot, game-state machine and the frame loop for
// Aurora Ring Run. Wires input -> flight model -> renderer -> HUD.

import { freshFlight, stepFlight, say } from "./flight.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { createRenderer } from "./render.js";
import { drawHud } from "./hud.js";
import { drawTitle, drawPause, drawResults, drawCrash } from "./screens.js";
import { applyShot, SHOT_NAMES } from "./shots.js";
import { RINGS } from "./world.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shotName = params.get("shot");
const shotMode = SHOT_NAMES.includes(shotName);

const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

let flight = freshFlight();
let state = "title"; // title | playing | paused | crashed | results
let cameraMode = "chase";
let crashTimer = 0;
let exhaustTimer = 0;
let best = 0;
try {
  best = Number(localStorage.getItem("aurora-ring-run-best")) || 0;
} catch {
  best = 0;
}

if (shotMode) {
  applyShot(flight, shotName);
  state = "playing";
}

function saveBest() {
  if (flight.score > best) {
    best = flight.score;
    try {
      localStorage.setItem("aurora-ring-run-best", String(best));
    } catch {
      // Private browsing: the score simply does not persist.
    }
  }
}

function startRun() {
  flight = freshFlight();
  state = "playing";
  cameraMode = "chase";
  audio.unlock();
  audio.click();
  say(flight, "Runway 36 — throttle up with Shift, rotate at 56 kt", 4.5);
}

const events = {
  onTakeoff() {
    renderer.burst(flight.x, flight.y - 3, flight.z, "rgba(235,225,200,A)", 14, 12);
  },
  onRing(f) {
    const ring = RINGS[f.ringIndex - 1];
    if (ring) {
      renderer.burst(ring.x, ring.y, ring.z, "rgba(255,205,92,A)", 42, 34);
      renderer.burst(ring.x, ring.y, ring.z, "rgba(110,255,190,A)", 22, 22);
    }
    audio.ring();
  },
  onLand(f, kind) {
    renderer.burst(f.x, f.y - 2, f.z, "rgba(220,205,175,A)", kind === "belly" ? 40 : 20, 16);
    audio.thud(kind === "belly" || kind === "field");
  },
  onCrash(f) {
    renderer.burst(f.x, f.y, f.z, "rgba(255,140,80,A)", 54, 30);
    renderer.burst(f.x, f.y, f.z, "rgba(90,90,96,A)", 34, 20);
    audio.crash();
    crashTimer = 1.15;
    saveBest();
  },
  onFinish() {
    audio.fanfare();
    saveBest();
    state = "results";
  },
  onStallWarn() {
    audio.warn();
  },
};

function handleActions() {
  for (const action of input.drainActions()) {
    if (action === "mute") {
      const muted = audio.toggleMute();
      if (state === "playing") say(flight, muted ? "Sound muted" : "Sound on", 1.6);
      continue;
    }
    if (state === "title") {
      if (action === "confirm" || action === "pointer") startRun();
      continue;
    }
    if (state === "results" || state === "crashed") {
      if (action === "confirm" || action === "pointer") startRun();
      continue;
    }
    if (action === "pause") {
      state = state === "paused" ? "playing" : "paused";
      audio.click();
      continue;
    }
    if (action === "restart" && state !== "title") {
      startRun();
      continue;
    }
    if (state !== "playing") continue;
    if (action === "gear") {
      if (!flight.airborne) {
        say(flight, "Gear stays down on the ground", 1.8);
      } else {
        flight.gearDown = !flight.gearDown;
        say(flight, flight.gearDown ? "Gear down" : "Gear up — cleaner, faster", 1.8);
        audio.click();
      }
    } else if (action === "flaps") {
      flight.flaps = !flight.flaps;
      say(flight, flight.flaps ? "Flaps out — slower stall, more drag" : "Flaps up", 1.8);
      audio.click();
    } else if (action === "camera") {
      cameraMode = cameraMode === "chase" ? "cockpit" : "chase";
      say(flight, cameraMode === "cockpit" ? "Cockpit view" : "Chase view", 1.4);
      audio.click();
    } else if (action === "pointer") {
      audio.unlock();
    }
  }
}

let last = performance.now();
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  elapsed += dt;

  handleActions();

  if (state === "playing" && !shotMode) {
    const sample = input.sample();
    flight.brakes = sample.brakes;
    stepFlight(flight, sample, dt, events);
    if (flight.crashed && state === "playing") {
      state = "crashed-pending";
    }
    // Exhaust puffs at high power.
    exhaustTimer -= dt;
    if (flight.throttle > 0.55 && exhaustTimer <= 0 && !flight.crashed) {
      exhaustTimer = 0.09;
      const rad = (flight.heading * Math.PI) / 180;
      renderer.burst(
        flight.x - Math.sin(rad) * 9,
        flight.y - 1,
        flight.z + Math.cos(rad) * 9,
        "rgba(240,230,215,A)",
        1,
        2.5,
      );
    }
  } else if (state === "crashed-pending") {
    crashTimer -= dt;
    flight.propAngle += dt * 2;
    if (crashTimer <= 0) state = "crashed";
  } else if (state === "title") {
    // Idle prop turning over on the apron of the dawn.
    flight.propAngle += dt * 3.2;
    flight.throttle = 0.08;
  }
  if (shotMode) {
    flight.propAngle += dt * 34;
  }

  audio.engine(
    flight.throttle,
    flight.speedKt,
    state === "playing" || state === "crashed-pending",
  );

  renderer.draw(flight, cameraMode, elapsed, dt);

  if (state === "title") {
    drawTitle(ctx, elapsed, best);
  } else {
    drawHud(ctx, flight, renderer.project, elapsed);
    if (state === "paused") drawPause(ctx);
    else if (state === "results") drawResults(ctx, flight, best);
    else if (state === "crashed") drawCrash(ctx, flight);
  }
}

requestAnimationFrame(frame);
