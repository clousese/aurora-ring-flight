// shots.js — deterministic screenshot poses (?shot=cover etc.).
// Each pose drops the real aircraft into a real moment of the mission
// and freezes the flight model there, so screenshots show exactly
// what a pilot sees: same renderer, same HUD, same world.

export const SHOT_NAMES = ["cover", "takeoff", "rings", "landing"];

export function applyShot(f, name) {
  const base = {
    airborne: true,
    gearDown: false,
    flaps: false,
    brakes: false,
    fuel: 82,
    hull: 100,
    time: 96,
    score: 0,
    ringIndex: 0,
    ringsHit: 0,
    message: "",
    messageT: 0,
    shake: 0,
    stall: false,
  };
  Object.assign(f, base);

  if (name === "cover") {
    // Banking over the airfield toward the first glowing ring, river
    // and runway below, snow peaks beyond.
    Object.assign(f, {
      x: 118, y: 118, z: -298,
      heading: 350, pitch: 3, roll: -15,
      speedKt: 112, vspeed: 3.4, throttle: 0.78,
      fuel: 88, time: 74, score: 0,
    });
  } else if (name === "takeoff") {
    // Just rotated off runway 36, gear still down, climbing away.
    Object.assign(f, {
      x: 2, y: 34, z: 96,
      heading: 1, pitch: 11, roll: 4,
      speedKt: 72, vspeed: 6.8, throttle: 1,
      gearDown: true, fuel: 97, time: 21,
    });
  } else if (name === "rings") {
    // Hard bank along the east shoulder, lining up the snowline ring
    // with the white peaks beyond and the village far below.
    Object.assign(f, {
      x: 424, y: 438, z: -1246,
      heading: 156, pitch: 3, roll: -32,
      speedKt: 121, vspeed: 2.2, throttle: 0.84,
      fuel: 63, time: 214, score: 2860,
      ringIndex: 5, ringsHit: 5,
    });
  } else if (name === "landing") {
    // Final approach to runway 36 after the home gate: gear down,
    // flaps out, threshold lights ahead.
    Object.assign(f, {
      x: 6, y: 54, z: 706,
      heading: 359, pitch: -3, roll: -3,
      speedKt: 74, vspeed: -2.4, throttle: 0.34,
      gearDown: true, flaps: true, fuel: 46, hull: 94,
      time: 286, score: 4710, ringIndex: 8, ringsHit: 8,
    });
  }
  return f;
}
