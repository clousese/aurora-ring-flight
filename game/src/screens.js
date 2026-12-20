// screens.js — title / briefing, pause, crash and results overlays.
// All drawn over the live 3D scene so the valley is always in frame.

import { RINGS } from "./world.js";
import { gradeFor } from "./flight.js";

const W = 1280;
const H = 720;

function dim(ctx, alpha = 0.34) {
  ctx.fillStyle = `rgba(4,16,26,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function card(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(6,24,38,0.88)";
  ctx.strokeStyle = "rgba(94,225,255,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = "left", weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

const CONTROLS = [
  ["Shift / W", "throttle up"],
  ["Ctrl / S", "throttle down"],
  ["↑ ↓", "nose down / up"],
  ["← → or A D", "bank"],
  ["Hold mouse", "drag to steer"],
  ["Q / E", "rudder"],
  ["G", "landing gear"],
  ["F", "flaps"],
  ["B", "wheel brakes"],
  ["C", "camera view"],
  ["P", "pause"],
  ["M", "mute"],
  ["R", "restart run"],
];

export function drawTitle(ctx, time, best) {
  dim(ctx, 0.22);
  const x = 56;
  const y = 52;
  card(ctx, x, y, 560, 616);
  text(ctx, "AURORA", x + 40, y + 84, 64, "#ffffff", "left", 900);
  text(ctx, "RING RUN", x + 40, y + 146, 64, "#ffc45c", "left", 900);
  text(ctx, "A dawn flight over the river valley", x + 42, y + 182, 20, "#9fd8e8", "left", 600);
  const brief = [
    "Take off from runway 36, thread all eight glowing",
    "rings — river bend, village roofline, snowline —",
    "then bring her home and land gently. Watch your",
    "fuel, mind the stall, and keep the hull in one piece.",
  ];
  brief.forEach((line, i) =>
    text(ctx, line, x + 42, y + 222 + i * 27, 18.5, "#eaf6ff", "left", 500));

  text(ctx, "CONTROLS", x + 42, y + 356, 15, "#5ee1ff");
  CONTROLS.forEach(([key, what], i) => {
    const col = i < 7 ? 0 : 1;
    const row = i < 7 ? i : i - 7;
    const cx = x + 42 + col * 272;
    const cy = y + 384 + row * 27;
    text(ctx, key, cx, cy, 16.5, "#ffc45c");
    text(ctx, what, cx + 118, cy, 15.5, "rgba(234,246,255,0.85)", "left", 500);
  });

  const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
  ctx.fillStyle = `rgba(255,196,92,${pulse})`;
  ctx.beginPath();
  ctx.roundRect(x + 42, y + 548, 476, 48, 12);
  ctx.fill();
  text(ctx, "PRESS ENTER OR CLICK TO FLY", x + 280, y + 580, 21, "#23180a", "center", 900);
  if (best > 0) {
    text(ctx, `Best score ${best.toLocaleString("en-US")}`, x + 42, y + 634 - 22, 15, "#9fd8e8", "left", 600);
  }
}

export function drawPause(ctx) {
  dim(ctx, 0.45);
  card(ctx, W / 2 - 240, H / 2 - 130, 480, 260);
  text(ctx, "PAUSED", W / 2, H / 2 - 52, 46, "#ffffff", "center", 900);
  text(ctx, "P or Esc — resume", W / 2, H / 2 + 6, 20, "#eaf6ff", "center", 600);
  text(ctx, "R — restart run", W / 2, H / 2 + 42, 20, "#eaf6ff", "center", 600);
  text(ctx, "M — mute", W / 2, H / 2 + 78, 20, "#eaf6ff", "center", 600);
}

function statRows(ctx, f, cx, top) {
  const rows = [
    ["Rings threaded", `${f.ringsHit} / ${RINGS.length}`],
    ["Flight time", `${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, "0")}`],
    ["Fuel remaining", `${Math.round(f.fuel)}%`],
    ["Hull remaining", `${Math.round(f.hull)}%`],
    ["Landing", f.landingGrade || "—"],
  ];
  if (f.breakdown) {
    rows.push(["Smooth-flying bonus", `+${f.breakdown.smooth}`]);
    rows.push(["Fuel bonus", `+${f.breakdown.fuelBonus}`]);
    rows.push(["Hull bonus", `+${f.breakdown.hullBonus}`]);
    rows.push(["Time bonus", `+${f.breakdown.timeBonus}`]);
  }
  rows.forEach(([k, v], i) => {
    const y = top + i * 31;
    text(ctx, k, cx - 210, y, 18, "rgba(234,246,255,0.8)", "left", 500);
    text(ctx, v, cx + 210, y, 18, "#ffffff", "right", 800);
  });
  return top + rows.length * 31;
}

export function drawResults(ctx, f, best) {
  dim(ctx, 0.4);
  const w = 620;
  const h = 596;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  card(ctx, x, y, w, h);
  text(ctx, "HOME SAFE", W / 2, y + 70, 48, "#6effaa", "center", 900);
  text(ctx, "Eight rings, one gentle landing, dawn earned.", W / 2, y + 104, 18, "#9fd8e8", "center", 600);
  const grade = gradeFor(f.score, f.ringsHit);
  ctx.fillStyle = "#ffc45c";
  ctx.beginPath();
  ctx.arc(W / 2, y + 176, 46, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, grade, W / 2, y + 194, 52, "#23180a", "center", 900);
  text(ctx, f.score.toLocaleString("en-US"), W / 2, y + 268, 44, "#ffffff", "center", 900);
  text(ctx, best >= f.score && best > 0 ? `Best ${best.toLocaleString("en-US")}` : "New best score!",
    W / 2, y + 298, 16, "#9fd8e8", "center", 600);
  statRows(ctx, f, W / 2, y + 340);
  text(ctx, "ENTER — FLY AGAIN", W / 2, y + h - 28, 21, "#ffc45c", "center", 900);
}

export function drawCrash(ctx, f) {
  dim(ctx, 0.46);
  const w = 620;
  const h = 520;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  card(ctx, x, y, w, h);
  text(ctx, "AIRCRAFT DOWN", W / 2, y + 72, 46, "#ff6a5e", "center", 900);
  // Wrap the reason over two lines if needed.
  const words = f.crashReason.split(" ");
  let line = "";
  let ly = y + 116;
  for (const word of words) {
    if ((line + " " + word).trim().length > 46) {
      text(ctx, line.trim(), W / 2, ly, 19, "#eaf6ff", "center", 600);
      ly += 28;
      line = "";
    }
    line += " " + word;
  }
  if (line.trim()) text(ctx, line.trim(), W / 2, ly, 19, "#eaf6ff", "center", 600);
  statRows(ctx, f, W / 2, ly + 56);
  text(ctx, `Score ${f.score.toLocaleString("en-US")}`, W / 2, y + h - 72, 26, "#ffffff", "center", 900);
  text(ctx, "ENTER — TRY AGAIN", W / 2, y + h - 32, 21, "#ffc45c", "center", 900);
}
