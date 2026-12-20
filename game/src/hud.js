// hud.js — flight instruments: altitude / speed / heading readouts,
// compass tape, artificial horizon, throttle-fuel-hull bars, minimap,
// objective line, warnings and the off-screen target arrow.

import { clamp, RINGS, RUNWAY, terrainHeight, riverX } from "./world.js";
import { FT, bearingTo, objectiveText } from "./flight.js";

const W = 1280;
const H = 720;
const INK = "#eaf6ff";
const CYAN = "#5ee1ff";
const AMBER = "#ffc45c";
const RED = "#ff6a5e";
const GREEN = "#6effaa";

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(6,22,34,${alpha})`;
  ctx.strokeStyle = "rgba(94,225,255,0.45)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, color = CYAN, size = 15, align = "left") {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
}

function bigNumber(ctx, text, x, y, color = INK, size = 52, align = "left") {
  ctx.fillStyle = color;
  ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.shadowColor = "rgba(94,225,255,0.45)";
  ctx.shadowBlur = 12;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function bar(ctx, x, y, w, frac, color, warnAt = -1) {
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fill();
  const fill = warnAt >= 0 && frac <= warnAt ? RED : color;
  ctx.fillStyle = fill;
  if (frac > 0.005) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(10, w * clamp(frac, 0, 1)), 13, 6);
    ctx.fill();
  }
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function drawCompass(ctx, f) {
  const cx = W / 2;
  const y = 16;
  const w = 540;
  panel(ctx, cx - w / 2, y, w, 64, 0.74);
  const pxPerDeg = 4.4;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - w / 2 + 6, y + 4, w - 12, 56, 9);
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const heading = ((Math.round(f.heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (headingDelta(heading, f.heading)) * pxPerDeg;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? INK : "rgba(234,246,255,0.5)";
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 44);
    ctx.lineTo(x, y + (major ? 28 : 36));
    ctx.stroke();
    if (major) {
      const names = { 0: "N", 30: "03", 60: "06", 90: "E", 120: "12", 150: "15", 180: "S", 210: "21", 240: "24", 270: "W", 300: "30", 330: "33" };
      label(ctx, names[heading] || String(heading / 10), x, y + 24,
        heading % 90 === 0 ? AMBER : INK, 17, "center");
    }
  }
  ctx.restore();
  // Lubber line + numeric heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + 58);
  ctx.lineTo(cx + 9, y + 58);
  ctx.lineTo(cx, y + 46);
  ctx.closePath();
  ctx.fill();
  panel(ctx, cx - 92, y + 84, 184, 62, 0.5);
  label(ctx, "HEADING", cx, y + 78 + 28, CYAN, 13, "center");
  bigNumber(ctx, `${String(Math.round(f.heading) % 360).padStart(3, "0")}°`,
    cx, y + 78 + 62, INK, 40, "center");
}

function headingDelta(target, current) {
  let d = target - current;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function drawAltSpeed(ctx, f) {
  const altFt = Math.max(0, Math.round(f.y * FT));
  const aglFt = Math.max(0, Math.round((f.y - terrainHeight(f.x, f.z)) * FT));
  // Altitude, left.
  panel(ctx, 18, 196, 196, 132);
  label(ctx, "ALTITUDE", 36, 228, CYAN, 16);
  bigNumber(ctx, altFt.toLocaleString("en-US"), 34, 282, INK, 50);
  label(ctx, `ft   AGL ${aglFt.toLocaleString("en-US")} ft`, 36, 310, "rgba(234,246,255,0.75)", 15);
  // Vertical speed arrow.
  const vsFpm = Math.round(f.vspeed * FT * 60 / 50) * 50;
  const vsColor = vsFpm > 60 ? GREEN : vsFpm < -60 ? AMBER : INK;
  panel(ctx, 18, 338, 196, 30, 0.45);
  label(ctx, `${vsFpm >= 0 ? "▲" : "▼"} ${Math.abs(vsFpm)} fpm`, 36, 359, vsColor, 15);
  label(ctx, f.gearDown ? "GEAR ▼" : "GEAR ▲", 198, 359,
    f.gearDown ? GREEN : AMBER, 15, "right");

  // Speed, right.
  panel(ctx, W - 214, 196, 196, 132);
  label(ctx, "SPEED", W - 196, 228, CYAN, 16);
  bigNumber(ctx, String(Math.round(f.speedKt)), W - 198, 282,
    f.stall ? RED : INK, 56);
  label(ctx, "knots", W - 96, 282, "rgba(234,246,255,0.75)", 16);
  label(ctx, f.airborne ? `wind ${Math.round(f.windKt)} kt` : "on ground",
    W - 196, 310, "rgba(234,246,255,0.75)", 15);
  panel(ctx, W - 214, 338, 196, 30, 0.45);
  label(ctx, `THR ${Math.round(f.throttle * 100)}%`, W - 196, 359, AMBER, 16);
  // (gear state is shown in the left strip's second line below)
}

function drawGauges(ctx, f) {
  panel(ctx, 18, H - 158, 250, 140);
  label(ctx, "THROTTLE", 36, H - 126, CYAN, 14);
  bar(ctx, 36, H - 118, 214, f.throttle, AMBER);
  label(ctx, "FUEL", 36, H - 82, CYAN, 14);
  label(ctx, `${Math.round(f.fuel)}%`, 250, H - 82, f.fuel < 22 ? RED : INK, 14, "right");
  bar(ctx, 36, H - 74, 214, f.fuel / 100, CYAN, 0.22);
  label(ctx, "HULL", 36, H - 38, CYAN, 14);
  label(ctx, `${Math.round(f.hull)}%`, 250, H - 38, f.hull < 35 ? RED : INK, 14, "right");
  bar(ctx, 36, H - 30, 214, f.hull / 100, GREEN, 0.35);
}

function drawHorizon(ctx, f) {
  const cx = W / 2;
  const cy = H - 106;
  const r = 58;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-f.roll * Math.PI) / 180);
  const pitchPx = clamp(f.pitch, -30, 30) * 1.7;
  ctx.fillStyle = "#3f83b8";
  ctx.fillRect(-r - 20, -r - 40 + pitchPx, (r + 20) * 2, r + 40);
  ctx.fillStyle = "#8a6a48";
  ctx.fillRect(-r - 20, pitchPx, (r + 20) * 2, r + 40);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 1.6;
  for (const dy of [-28, -14, 14, 28]) {
    ctx.beginPath();
    ctx.moveTo(-16, pitchPx + dy);
    ctx.lineTo(16, pitchPx + dy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(94,225,255,0.7)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy);
  ctx.lineTo(cx - 10, cy);
  ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 10, cy);
  ctx.lineTo(cx + 34, cy);
  ctx.stroke();
  label(ctx, "ATTITUDE", cx, cy + r + 20, CYAN, 12, "center");
}

function drawMinimap(ctx, f) {
  const x = W - 226;
  const y = H - 196;
  const w = 208;
  const h = 178;
  panel(ctx, x, y, w, h, 0.66);
  label(ctx, "VALLEY MAP", x + 14, y + 24, CYAN, 13);
  const scale = 0.026; // px per metre
  const toMap = (wx, wz) => [
    x + w / 2 + (wx - f.x) * scale,
    y + h / 2 + 12 + (wz - f.z) * scale,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 30, w - 12, h - 38, 8);
  ctx.clip();
  ctx.fillStyle = "rgba(38,84,62,0.55)";
  ctx.fillRect(x, y, w, h);
  // River.
  ctx.strokeStyle = "rgba(94,190,255,0.9)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = f.z - 3400; z <= f.z + 3400; z += 170) {
    const [mx, my] = toMap(riverX(z), z);
    if (z === f.z - 3400) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  // Runway.
  const [rx1, ry1] = toMap(RUNWAY.x, RUNWAY.zFar);
  const [rx2, ry2] = toMap(RUNWAY.x, RUNWAY.zNear);
  ctx.strokeStyle = "#f2f5f7";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(rx1, ry1);
  ctx.lineTo(rx2, ry2);
  ctx.stroke();
  // Rings.
  RINGS.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.fillStyle = i < f.ringIndex ? GREEN : i === f.ringIndex ? AMBER : "rgba(94,225,255,0.8)";
    ctx.beginPath();
    ctx.arc(mx, my, i === f.ringIndex ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (i === f.ringIndex) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.restore();
  // Aircraft arrow, always centred, rotated to heading (map is north-up).
  const ax = x + w / 2;
  const ay = y + h / 2 + 12;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate((f.heading * Math.PI) / 180);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#123";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, "N", x + w - 20, y + 24, AMBER, 14, "center");
}

function drawTopBars(ctx, f) {
  // Objective, top-left.
  panel(ctx, 18, 16, 330, 74, 0.6);
  label(ctx, "MISSION", 34, 42, CYAN, 13);
  ctx.fillStyle = INK;
  ctx.font = `700 19px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(objectiveText(f), 34, 70, 302);
  // Score / rings / time, top-right.
  panel(ctx, W - 348, 16, 330, 74, 0.6);
  label(ctx, "SCORE", W - 332, 42, CYAN, 13);
  bigNumber(ctx, f.score.toLocaleString("en-US"), W - 332, 74, INK, 30);
  label(ctx, `RINGS ${f.ringsHit}/${RINGS.length}`, W - 196, 42, CYAN, 13);
  bigNumber(ctx, `${f.ringsHit}/${RINGS.length}`, W - 196, 74, AMBER, 30);
  label(ctx, "TIME", W - 104, 42, CYAN, 13);
  bigNumber(ctx, fmtTime(f.time), W - 104, 74, INK, 30);
}

function drawTargetMarker(ctx, f, project, time) {
  let target;
  let text;
  if (f.ringIndex < RINGS.length) {
    target = RINGS[f.ringIndex];
    text = `RING ${f.ringIndex + 1}`;
  } else {
    target = { x: RUNWAY.x, y: 22, z: 190 };
    text = "RUNWAY 36";
  }
  const p = project(target.x, target.y, target.z);
  const dist = Math.round(Math.hypot(target.x - f.x, target.z - f.z));
  const bearing = Math.round(bearingTo(f, target.x, target.z));
  const onScreen = !p.behind && p.x > 70 && p.x < W - 70 && p.y > 120 && p.y < H - 90;
  if (onScreen) {
    const pulse = 3 + Math.sin(time * 4.2) * 1.6;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    label(ctx, `${text} · ${dist} m · ${String(bearing).padStart(3, "0")}°`,
      p.x, p.y - 34, AMBER, 16, "center");
    return;
  }
  // Off-screen: clamp an arrow to the frame edge, pointing the way.
  const rel = headingDelta(bearing, f.heading);
  const ang = (rel * Math.PI) / 180;
  const ex = clamp(W / 2 + Math.sin(ang) * 520, 64, W - 64);
  const ey = clamp(H / 2 - Math.cos(ang) * 250, 150, H - 120);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(ang);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(14, 12);
  ctx.lineTo(0, 4);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  label(ctx, `${text} ${dist} m`, ex, ey + 38, AMBER, 15, "center");
}

function drawWarnings(ctx, f, time) {
  const warnings = [];
  if (f.stall && f.airborne) warnings.push(["STALL — NOSE DOWN, ADD POWER", RED]);
  if (f.fuel < 22 && f.fuel > 0) warnings.push(["LOW FUEL", AMBER]);
  if (f.fuel <= 0) warnings.push(["FUEL EMPTY — GLIDE HOME", RED]);
  if (f.airborne && f.ringIndex >= RINGS.length && !f.gearDown) {
    warnings.push(["GEAR UP — PRESS G TO LAND", AMBER]);
  }
  if (f.hull < 35) warnings.push(["AIRFRAME CRITICAL", RED]);
  warnings.forEach(([text, color], i) => {
    if (Math.sin(time * 6) < -0.55 && color === RED) return; // blink
    const y = 252 + i * 38;
    const w = ctx.measureText(text).width;
    panel(ctx, W / 2 - 190, y - 26, 380, 34, 0.72);
    label(ctx, text, W / 2, y, color, 18, "center");
    void w;
  });
  if (f.messageT > 0 && f.message) {
    panel(ctx, W / 2 - 330, 172, 660, 40, 0.66);
    label(ctx, f.message, W / 2, 198, INK, 19, "center");
  }
}

export function drawHud(ctx, f, project, time) {
  ctx.save();
  drawTopBars(ctx, f);
  drawCompass(ctx, f);
  drawAltSpeed(ctx, f);
  drawGauges(ctx, f);
  drawHorizon(ctx, f);
  drawMinimap(ctx, f);
  drawTargetMarker(ctx, f, project, time);
  drawWarnings(ctx, f, time);
  ctx.restore();
}
