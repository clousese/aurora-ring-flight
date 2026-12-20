// input.js — keyboard + mouse flight controls. Produces one normalised
// control sample per frame and queues discrete actions (gear, camera…).

export function createInput(canvas) {
  const keys = new Set();
  const actions = [];
  const mouse = { x: 0.5, y: 0.5, active: false, down: false, seen: false };
  let mouseSteer = true;

  const GAME_KEYS = new Set([
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space",
    "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyG", "KeyF",
    "KeyB", "KeyC", "KeyM", "KeyP", "KeyR", "Enter",
    "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
  ]);

  window.addEventListener("keydown", (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    const map = {
      KeyG: "gear", KeyF: "flaps", KeyC: "camera", KeyM: "mute",
      KeyP: "pause", KeyR: "restart", Enter: "confirm", Space: "confirm",
      Escape: "pause",
    };
    if (map[e.code]) actions.push(map[e.code]);
    if (e.code === "KeyT") mouseSteer = !mouseSteer;
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / r.width;
    mouse.y = (e.clientY - r.top) / r.height;
    mouse.seen = true;
  }
  canvas.addEventListener("pointermove", pointerPos);
  canvas.addEventListener("pointerdown", (e) => {
    pointerPos(e);
    mouse.down = true;
    mouse.active = true;
    actions.push("pointer");
  });
  window.addEventListener("pointerup", () => {
    mouse.down = false;
    mouse.active = false;
  });

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    mouse,
    get mouseSteer() { return mouseSteer; },
    drainActions() {
      const out = actions.slice();
      actions.length = 0;
      return out;
    },
    sample() {
      let pitchIn = 0;
      let rollIn = 0;
      let throttleIn = 0;
      let rudderIn = 0;
      if (held("ArrowUp")) pitchIn -= 1; // stick forward = nose down
      if (held("ArrowDown")) pitchIn += 1; // stick back = nose up
      if (held("ArrowLeft", "KeyA")) rollIn -= 1;
      if (held("ArrowRight", "KeyD")) rollIn += 1;
      if (held("ShiftLeft", "ShiftRight", "KeyW")) throttleIn += 1;
      if (held("ControlLeft", "ControlRight", "KeyS")) throttleIn -= 1;
      if (held("KeyQ")) rudderIn -= 1;
      if (held("KeyE")) rudderIn += 1;

      // Mouse steering: pointer offset from centre is the stick. Only
      // while the button is held, so reading the HUD never banks you.
      if (mouseSteer && mouse.down) {
        const dx = (mouse.x - 0.5) * 2;
        const dy = (mouse.y - 0.5) * 2;
        if (Math.abs(dx) > 0.06) rollIn = clampUnit(dx * 1.5);
        if (Math.abs(dy) > 0.06) pitchIn = clampUnit(-dy * 1.4);
      }
      return {
        pitchIn: clampUnit(pitchIn),
        rollIn: clampUnit(rollIn),
        throttleIn: clampUnit(throttleIn),
        rudderIn: clampUnit(rudderIn),
        brakes: held("KeyB"),
      };
    },
  };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
