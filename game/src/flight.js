// flight.js — aircraft state and the flight model: throttle, pitch,
// banked turns, stall, wind, fuel, damage, takeoff and landing rules.

import { clamp, lerp, terrainHeight, isWater, onRunway, RINGS, RUNWAY } from "./world.js";

export const KT = 0.514444; // knots -> m/s
export const FT = 3.28084; // metres -> feet

export function freshFlight() {
  return {
    // Position / attitude
    x: 0, y: RUNWAY.elevation + 3.2, z: 360,
    heading: 0, // degrees, 0 = north
    pitch: 0, // degrees, + nose up
    roll: 0, // degrees, + right bank
    speedKt: 0,
    vspeed: 0, // m/s, + climbing
    throttle: 0, // 0..1
    gearDown: true,
    flaps: false,
    brakes: false,
    airborne: false,
    // Mission
    ringIndex: 0,
    ringsHit: 0,
    score: 0,
    fuel: 100,
    hull: 100,
    time: 0,
    smoothBonus: 0,
    landingGrade: "",
    // Transient feel
    propAngle: 0,
    shake: 0,
    stall: false,
    windKt: 6,
    gust: 0,
    message: "",
    messageT: 0,
    touchdownVspeed: 0,
    landed: false,
    crashed: false,
    crashReason: "",
    finished: false,
  };
}

export function say(f, text, seconds = 3.2) {
  f.message = text;
  f.messageT = seconds;
}

// input: { pitchIn, rollIn, throttleIn, rudderIn } each -1..1
// events: callbacks { onRing, onLand, onCrash, onStallWarn }
export function stepFlight(f, input, dt, events) {
  if (f.crashed || f.finished) return;
  f.time += dt;
  if (f.messageT > 0) f.messageT -= dt;
  f.propAngle += dt * (4 + f.throttle * 46 + f.speedKt * 0.05);
  f.shake = Math.max(0, f.shake - dt * 2.2);

  // --- Throttle & fuel -------------------------------------------------
  f.throttle = clamp(f.throttle + input.throttleIn * dt * 0.55, 0, 1);
  if (f.fuel > 0) {
    f.fuel = Math.max(0, f.fuel - dt * (0.10 + f.throttle * f.throttle * 0.85));
  } else {
    f.throttle = Math.max(0, f.throttle - dt * 0.8);
  }

  // --- Wind: a steady valley breeze plus slow gusts -------------------
  f.gust = Math.sin(f.time * 0.37) * 0.5 + Math.sin(f.time * 1.13 + 2) * 0.5;
  f.windKt = 6 + f.gust * 4;

  const speedMs = f.speedKt * KT;
  const groundY = terrainHeight(f.x, f.z);
  const gearHeight = 3.2;

  if (!f.airborne) {
    // --- Ground roll ---------------------------------------------------
    const accel = f.throttle * 6.8 - f.speedKt * 0.032 - (f.brakes ? 14 : 0);
    f.speedKt = clamp(f.speedKt + accel * dt * 1.94, 0, 190);
    if (f.speedKt < 0.4 && f.throttle < 0.05) f.speedKt = 0;
    // Steering on the ground: rudder / roll keys taxi the nose.
    const steer = (input.rollIn * 0.7 + input.rudderIn) * clamp(f.speedKt / 26, 0, 1);
    f.heading = (f.heading + steer * 26 * dt + 360) % 360;
    f.roll = lerp(f.roll, input.rollIn * 3, dt * 4);
    f.pitch = lerp(f.pitch, 0, dt * 4);
    const rad = (f.heading * Math.PI) / 180;
    f.x += Math.sin(rad) * speedMs * dt;
    f.z -= Math.cos(rad) * speedMs * dt;
    f.y = terrainHeight(f.x, f.z) + gearHeight;
    f.vspeed = 0;
    f.stall = false;

    const rotateSpeed = f.flaps ? 46 : 56;
    if (f.speedKt >= rotateSpeed && input.pitchIn > 0.25) {
      f.airborne = true;
      f.landed = false;
      f.pitch = 9;
      say(f, "Airborne — climb to the first ring");
      events.onTakeoff?.();
    } else if (f.speedKt > 30 && !onRunway(f.x, f.z, 26) && groundY > RUNWAY.elevation + 16) {
      crash(f, events, "You ran off the airfield into rising ground.");
    } else if (f.landed && f.speedKt < 6 && f.ringsHit >= RINGS.length &&
      onRunway(f.x, f.z, 30)) {
      finish(f, events);
    }
    return;
  }

  // --- Airborne ---------------------------------------------------------
  // Pitch and roll respond slower at low speed (mushy controls).
  const authority = clamp(f.speedKt / 78, 0.32, 1.15);
  const targetRoll = input.rollIn * 58;
  f.roll = lerp(f.roll, targetRoll, dt * 2.6 * authority);
  if (Math.abs(input.rollIn) < 0.05) f.roll = lerp(f.roll, 0, dt * 1.1);

  let pitchRate = input.pitchIn * 26 * authority;
  if (f.stall && pitchRate > 0) pitchRate *= 0.3; // stalled wing ignores pull
  f.pitch = clamp(f.pitch + pitchRate * dt, -38, 34);
  if (Math.abs(input.pitchIn) < 0.05) {
    // Gentle pitch stability toward a cruise attitude.
    f.pitch = lerp(f.pitch, clamp((f.throttle - 0.55) * 10, -6, 7), dt * 0.55);
  }

  // Banked turn: heading rate grows with bank and shrinks with speed.
  const turnRate = (Math.tan((f.roll * Math.PI) / 180) * 9.81) /
    Math.max(speedMs, 18) * (180 / Math.PI);
  f.heading = (f.heading + turnRate * dt + input.rudderIn * 7 * dt + 360) % 360;

  // Speed: thrust vs drag vs gravity along the flight path.
  // Drag tuned so full throttle cruises ~130 kt clean, ~95 kt dirty.
  const drag = 0.000032 * f.speedKt * f.speedKt * (f.gearDown ? 1.25 : 1) *
    (f.flaps ? 1.35 : 1);
  const thrust = f.throttle * 0.62;
  const gravity = Math.sin((f.pitch * Math.PI) / 180) * 0.52;
  f.speedKt = clamp(f.speedKt + (thrust - drag - gravity) * dt * 22, 0, 215);

  // Stall: below the wing's limit the nose drops and lift fades.
  const stallSpeed = f.flaps ? 38 : 48;
  f.stall = f.speedKt < stallSpeed;
  let liftFactor = 1;
  if (f.stall) {
    liftFactor = clamp(f.speedKt / stallSpeed, 0.25, 1);
    f.pitch = clamp(f.pitch - dt * 16, -38, 34);
    f.shake = Math.max(f.shake, 0.35);
    events.onStallWarn?.(f);
  }

  const rad = (f.heading * Math.PI) / 180;
  let climb = Math.sin((f.pitch * Math.PI) / 180) * speedMs * liftFactor -
    (f.stall ? (1 - liftFactor) * 13 : 0);
  // Ground effect: the wing floats in the last metres, so a proper
  // flare settles gently instead of dropping through.
  const agl = f.y - groundY;
  if (agl < 15 && f.pitch > -7 && (!f.stall || agl < 8)) {
    climb = Math.max(climb, -0.35 - 1.5 * (agl / 15));
  }
  f.vspeed = lerp(f.vspeed, climb, dt * 2.4);
  const horiz = Math.cos((f.pitch * Math.PI) / 180) * speedMs;
  // Wind pushes the airframe sideways a little; gusts nudge the wings.
  const windMs = f.windKt * KT;
  f.x += (Math.sin(rad) * horiz + windMs * 0.55) * dt;
  f.z += (-Math.cos(rad) * horiz + windMs * 0.18) * dt;
  f.y += f.vspeed * dt;
  if (Math.abs(f.roll) > 42) f.shake = Math.max(f.shake, 0.12);

  // Smooth-flying bonus ticks while the ride is gentle.
  if (Math.abs(f.roll) < 24 && !f.stall && f.speedKt > 62) {
    f.smoothBonus += dt * 1.6;
  }

  // --- Rings -------------------------------------------------------------
  if (f.ringIndex < RINGS.length) {
    const ring = RINGS[f.ringIndex];
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < ring.r * 0.92) {
      const centreBonus = Math.round((1 - d / (ring.r * 0.92)) * 160);
      f.ringsHit += 1;
      f.ringIndex += 1;
      f.score += 400 + centreBonus;
      say(f, f.ringIndex >= RINGS.length
        ? "Course complete — bring her home to runway 36"
        : `Ring ${f.ringsHit}/${RINGS.length} — ${ring.label} +${400 + centreBonus}`);
      events.onRing?.(f);
    }
  }

  // --- Ground contact -----------------------------------------------------
  const floorY = groundY + gearHeight;
  if (f.y <= floorY) {
    f.touchdownVspeed = f.vspeed;
    const overRunway = onRunway(f.x, f.z, 8);
    const headingErr = Math.min(
      Math.abs(((f.heading % 360) + 360) % 360),
      Math.abs((((f.heading % 360) + 360) % 360) - 360),
    );
    const aligned = headingErr < 24 || Math.abs(headingErr - 180) < 24;
    if (isWater(f.x, f.z)) {
      crash(f, events, "You ditched in the river.");
    } else if (!f.gearDown) {
      if (overRunway && f.vspeed > -3.2 && f.speedKt < 92) {
        f.hull -= 34;
        f.shake = 1;
        say(f, "Belly landing! The airframe is bent but rolling.");
        touchdown(f, events, "belly");
      } else {
        crash(f, events, "Gear-up impact tore the airframe apart.");
      }
    } else if (overRunway && aligned) {
      if (f.vspeed < -7.5 || f.speedKt > 128) {
        crash(f, events, "You slammed onto the runway far too hard.");
      } else {
        const gentleness = clamp(1 - Math.abs(f.vspeed) / 6, 0, 1);
        f.landingGrade = f.vspeed > -1.4 ? "Feather" : f.vspeed > -3 ? "Smooth" : "Firm";
        if (f.vspeed < -4.2) {
          f.hull -= 18;
          f.shake = 0.9;
          say(f, "Heavy arrival — gear took the punishment.");
        }
        f.score += Math.round(gentleness * 500);
        touchdown(f, events, f.landingGrade.toLowerCase());
      }
    } else if (overRunway && !aligned) {
      crash(f, events, "You touched down across the runway and ground-looped.");
    } else if (f.vspeed > -3.4 && f.speedKt < 84 && groundY < 60) {
      f.hull -= 22;
      f.shake = 0.8;
      say(f, "Rough-field landing. Throttle up to fly again.");
      touchdown(f, events, "field");
    } else {
      crash(f, events, groundY > 300
        ? "You flew into the mountainside."
        : "Terrain impact at flying speed.");
    }
  }

  // Ceiling and valley bounds keep the mission in the bowl.
  if (f.y > 1500) {
    f.y = 1500;
    f.pitch = Math.min(f.pitch, 0);
    say(f, "Thin air up here — descend back into the valley.");
  }
  const distHome = Math.hypot(f.x, f.z + 400);
  if (distHome > 4200) {
    say(f, "Turn back — the course stays in the Aurora valley.");
    f.heading = (f.heading + 22 * dt) % 360;
  }
  if (f.hull <= 0 && !f.crashed) {
    crash(f, events, "The airframe gave up from accumulated damage.");
  }
}

function touchdown(f, events, kind) {
  f.airborne = false;
  f.landed = true;
  f.y = terrainHeight(f.x, f.z) + 3.2;
  f.pitch = 0;
  f.roll = 0;
  f.vspeed = 0;
  events.onLand?.(f, kind);
  if (f.ringsHit >= RINGS.length && onRunway(f.x, f.z, 8)) {
    say(f, "Home. Brake to a stop to finish the run.");
  }
}

function finish(f, events) {
  f.finished = true;
  const fuelBonus = Math.round(f.fuel * 6);
  const hullBonus = Math.round(f.hull * 4);
  const timeBonus = Math.max(0, Math.round(900 - f.time * 2.2));
  f.score += fuelBonus + hullBonus + timeBonus + Math.round(f.smoothBonus);
  f.breakdown = { fuelBonus, hullBonus, timeBonus, smooth: Math.round(f.smoothBonus) };
  events.onFinish?.(f);
}

function crash(f, events, reason) {
  if (f.crashed) return;
  f.crashed = true;
  f.crashReason = reason;
  f.hull = Math.min(f.hull, 12);
  f.shake = 1.4;
  events.onCrash?.(f, reason);
}

export function gradeFor(score, ringsHit) {
  if (ringsHit < RINGS.length) return "—";
  if (score >= 6200) return "S";
  if (score >= 5200) return "A";
  if (score >= 4200) return "B";
  if (score >= 3200) return "C";
  return "D";
}

// Bearing from the aircraft to a point, in degrees (0 = north).
export function bearingTo(f, x, z) {
  const deg = Math.atan2(x - f.x, -(z - f.z)) * 180 / Math.PI;
  return (deg + 360) % 360;
}

export function objectiveText(f) {
  if (f.crashed) return "Aircraft down";
  if (f.finished) return "Run complete";
  if (!f.airborne && f.ringsHit === 0 && f.time < 2) {
    return "Throttle up (Shift), rotate at 56 kt";
  }
  if (f.ringIndex < RINGS.length) {
    const ring = RINGS[f.ringIndex];
    return `Ring ${f.ringIndex + 1}/${RINGS.length}: ${ring.label}`;
  }
  return f.airborne ? "Land on runway 36 — gear down, gentle descent" : "Brake to a stop";
}
