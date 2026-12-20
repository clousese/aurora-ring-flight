// render.js — hand-written pseudo-3D canvas renderer: dawn sky with
// aurora ribbons, heightfield valley, river, runway, village, rings,
// clouds, and the aircraft in chase / cockpit view. Painter's sort
// throughout; no libraries, no images.

import {
  clamp, lerp, terrainHeight, riverX, hash2,
  TREES, HOUSES, BUILDINGS, CLOUDS, BIRDS, RINGS, RUNWAY, WINDSOCK,
} from "./world.js";

const W = 1280;
const H = 720;
const FOCAL = 600;
const SUN = normalize({ x: 0.72, y: 0.30, z: -0.62 });

function normalize(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  let cam = { x: 0, y: 100, z: 500 };
  let fwd = { x: 0, y: 0, z: -1 };
  let right = { x: 1, y: 0, z: 0 };
  let up = { x: 0, y: 1, z: 0 };
  const particles = [];

  function project(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * up.x + dy * up.y + dz * up.z;
    if (cz < 2) return { x: W / 2 + cx * 4, y: H / 2 - cy * 4, depth: cz, behind: true, cx, cy };
    return {
      x: W / 2 + (cx / cz) * FOCAL,
      y: H / 2 - (cy / cz) * FOCAL,
      depth: cz,
      behind: false,
      cx, cy,
    };
  }

  function setupCamera(f, cameraMode, time) {
    const yaw = (f.heading * Math.PI) / 180;
    const chase = cameraMode === "chase";
    const dist = chase ? 46 : 4;
    const height = chase ? 13.5 : 4.6;
    const back = {
      x: -Math.sin(yaw) * dist,
      z: Math.cos(yaw) * dist,
    };
    const shakeAmp = f.shake * 0.55;
    cam = {
      x: f.x + back.x + Math.sin(time * 39) * shakeAmp,
      y: f.y + height - Math.sin((f.pitch * Math.PI) / 180) * dist * 0.55 +
        Math.cos(time * 47) * shakeAmp,
      z: f.z + back.z,
    };
    // Never let the camera sink into a hillside.
    const floor = terrainHeight(cam.x, cam.z) + 4;
    if (cam.y < floor) cam.y = floor;

    const camPitch = ((f.pitch * 0.52 - (chase ? 5.5 : 1.5)) * Math.PI) / 180;
    fwd = normalize({
      x: Math.sin(yaw) * Math.cos(camPitch),
      y: Math.sin(camPitch),
      z: -Math.cos(yaw) * Math.cos(camPitch),
    });
    right = normalize(cross(fwd, { x: 0, y: 1, z: 0 }));
    up = cross(right, fwd);
    const rollRad = ((f.roll * (chase ? 0.42 : 0.72)) * Math.PI) / 180;
    const r2 = {
      x: right.x * Math.cos(rollRad) - up.x * Math.sin(rollRad),
      y: right.y * Math.cos(rollRad) - up.y * Math.sin(rollRad),
      z: right.z * Math.cos(rollRad) - up.z * Math.sin(rollRad),
    };
    const u2 = {
      x: right.x * Math.sin(rollRad) + up.x * Math.cos(rollRad),
      y: right.y * Math.sin(rollRad) + up.y * Math.cos(rollRad),
      z: right.z * Math.sin(rollRad) + up.z * Math.cos(rollRad),
    };
    right = r2;
    up = u2;
  }

  // --- Sky ---------------------------------------------------------------
  function drawSky(time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1d4e79");
    g.addColorStop(0.34, "#4f8fc0");
    g.addColorStop(0.58, "#9fc8e2");
    g.addColorStop(0.72, "#f6cf9e");
    g.addColorStop(0.8, "#f2b183");
    g.addColorStop(1, "#d98d68");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Aurora ribbons: the valley's namesake, fading as dawn breaks.
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 32) {
        const y = 58 + band * 34 +
          Math.sin(x / 260 + time * 0.12 + band * 1.6) * 26 +
          Math.sin(x / 97 - time * 0.07) * 9;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band === 1
        ? "rgba(255,150,190,0.20)"
        : "rgba(110,255,190,0.22)";
      ctx.lineWidth = 22 - band * 5;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // Sun disc + glow, projected from its world direction.
    const sp = project(cam.x + SUN.x * 9000, cam.y + SUN.y * 9000, cam.z + SUN.z * 9000);
    if (!sp.behind && sp.x > -300 && sp.x < W + 300 && sp.y > -300 && sp.y < H) {
      const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 260);
      glow.addColorStop(0, "rgba(255,244,200,0.95)");
      glow.addColorStop(0.16, "rgba(255,214,140,0.55)");
      glow.addColorStop(1, "rgba(255,190,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sp.x - 260, sp.y - 260, 520, 520);
      ctx.fillStyle = "#fff3cf";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Terrain -------------------------------------------------------------
  function terrainColor(x, z, h, slope, haze) {
    let r, g, b;
    const cell = hash2(Math.floor(x / 190), Math.floor(z / 190));
    const patch = hash2(Math.floor(x / 64), Math.floor(z / 64));
    if (h < 0.5) { r = 196; g = 178; b = 128; } // sandy banks
    else if (h > 565) { r = 238; g = 243; b = 250; } // snow
    else if (h > 435 || slope > 0.95) { r = 146; g = 130; b = 116; } // rock
    else if (h > 300) { r = 104; g = 128; b = 86; } // high pasture / pine
    else if (h > 95) { r = 104; g = 148; b = 82; } // foothills
    else if (cell < 0.30) { r = 206; g = 176; b = 96; } // wheat fields
    else if (cell < 0.52) { r = 126; g = 172; b = 84; } // young crops
    else if (cell < 0.72) { r = 92; g = 150; b = 78; } // meadow
    else { r = 150; g = 166; b = 92; } // fallow
    if (patch > 0.86 && h < 300) { r *= 0.72; g *= 0.8; b *= 0.7; } // tree clumps
    // Sun shading from the east-facing slope.
    const shade = clamp(1 + slope * 0.55, 0.68, 1.22);
    r *= shade; g *= shade; b *= shade;
    // Dawn haze toward the horizon.
    r = lerp(r, 196, haze);
    g = lerp(g, 205, haze);
    b = lerp(b, 222, haze);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function drawTerrainGrid(cx, cz, step, range, hazeBase) {
    const n = Math.floor((range * 2) / step);
    const x0 = Math.round((cx - range) / step) * step;
    const z0 = Math.round((cz - range) / step) * step;
    const verts = [];
    for (let j = 0; j <= n; j++) {
      const row = [];
      for (let i = 0; i <= n; i++) {
        const x = x0 + i * step;
        const z = z0 + j * step;
        const h = terrainHeight(x, z);
        row.push({ x, z, h, p: project(x, h, z) });
      }
      verts.push(row);
    }
    const quads = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = verts[j][i];
        const b = verts[j][i + 1];
        const c = verts[j + 1][i + 1];
        const d = verts[j + 1][i];
        const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
        if (depth < 6) continue;
        if (a.p.behind && b.p.behind && c.p.behind && d.p.behind) continue;
        const mx = (a.x + c.x) / 2;
        const mz = (a.z + c.z) / 2;
        // Skip the far grid where the fine grid will paint over it.
        if (step > 120 && Math.abs(mx - cx) < 1750 && Math.abs(mz - cz) < 1750) continue;
        quads.push({ a, b, c, d, depth, mx, mz });
      }
    }
    quads.sort((p, q) => q.depth - p.depth);
    for (const q of quads) {
      const h = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
      const slope = ((q.b.h + q.c.h) - (q.a.h + q.d.h)) / (2 * step);
      const haze = clamp(hazeBase + q.depth / 9000, 0, 0.72);
      ctx.fillStyle = terrainColor(q.mx, q.mz, h, slope, haze);
      ctx.beginPath();
      ctx.moveTo(q.a.p.x, q.a.p.y);
      ctx.lineTo(q.b.p.x, q.b.p.y);
      ctx.lineTo(q.c.p.x, q.c.p.y);
      ctx.lineTo(q.d.p.x, q.d.p.y);
      ctx.closePath();
      ctx.fill();
      // Hairline stroke in the same colour hides seams between quads.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawRiver() {
    const segs = [];
    const zStart = Math.floor((cam.z - 3000) / 140) * 140;
    for (let z = zStart; z < cam.z + 3000; z += 140) {
      const pts = [];
      for (const zz of [z, z + 140]) {
        const rx = riverX(zz);
        pts.push([rx - 46, zz], [rx + 46, zz]);
      }
      const p = pts.map(([x, zz]) => project(x, 0.4, zz));
      const depth = (p[0].depth + p[3].depth) / 2;
      if (depth > 8 && !p.every((q) => q.behind)) segs.push({ p, depth, z });
    }
    segs.sort((a, b) => b.depth - a.depth);
    for (const s of segs) {
      const shimmer = 0.5 + 0.5 * Math.sin(s.z / 90);
      ctx.fillStyle = `rgb(${64 + shimmer * 26 | 0},${138 + shimmer * 30 | 0},${186 + shimmer * 34 | 0})`;
      ctx.beginPath();
      ctx.moveTo(s.p[0].x, s.p[0].y);
      ctx.lineTo(s.p[1].x, s.p[1].y);
      ctx.lineTo(s.p[3].x, s.p[3].y);
      ctx.lineTo(s.p[2].x, s.p[2].y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // --- Runway & airfield ---------------------------------------------------
  function quad3(points, fill) {
    const p = points.map(([x, y, z]) => project(x, y, z));
    if (p.every((q) => q.behind)) return null;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.closePath();
    ctx.fill();
    return p;
  }

  function drawRunway(time) {
    const y = RUNWAY.elevation + 0.35;
    const hw = RUNWAY.halfWidth;
    // Apron east of the strip.
    quad3([[hw, y - 0.1, 300], [hw + 132, y - 0.1, 300],
           [hw + 132, y - 0.1, -420], [hw, y - 0.1, -420]], "#8b9299");
    // Asphalt in segments so perspective bends it naturally.
    for (let z = RUNWAY.zNear; z > RUNWAY.zFar; z -= 75) {
      quad3([[-hw, y, z], [hw, y, z], [hw, y, z - 75], [-hw, y, z - 75]], "#3c4249");
    }
    // Threshold piano keys, both ends.
    for (const zc of [RUNWAY.zNear - 26, RUNWAY.zFar + 26]) {
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const x = i * 8.4;
        quad3([[x - 2.6, y + 0.06, zc + 17], [x + 2.6, y + 0.06, zc + 17],
               [x + 2.6, y + 0.06, zc - 17], [x - 2.6, y + 0.06, zc - 17]],
              "rgba(245,248,250,0.92)");
      }
    }
    // Centreline dashes + edge stripes.
    for (let z = RUNWAY.zNear - 70; z > RUNWAY.zFar + 60; z -= 62) {
      quad3([[-1.7, y + 0.06, z], [1.7, y + 0.06, z],
             [1.7, y + 0.06, z - 34], [-1.7, y + 0.06, z - 34]],
            "rgba(250,252,252,0.95)");
    }
    for (const sx of [-hw + 2.4, hw - 2.4]) {
      for (let z = RUNWAY.zNear; z > RUNWAY.zFar; z -= 75) {
        quad3([[sx - 1.1, y + 0.05, z], [sx + 1.1, y + 0.05, z],
               [sx + 1.1, y + 0.05, z - 75], [sx - 1.1, y + 0.05, z - 75]],
              "rgba(240,244,246,0.8)");
      }
    }
    // Edge lights, glowing amber at dawn.
    for (let z = RUNWAY.zNear; z >= RUNWAY.zFar; z -= 90) {
      for (const sx of [-hw - 5, hw + 5]) {
        const p = project(sx, y + 1.6, z);
        if (p.behind || p.depth > 2600) continue;
        const r = clamp(320 / p.depth, 1.4, 5);
        const pulse = 0.75 + 0.25 * Math.sin(time * 3 + z / 90);
        ctx.fillStyle = `rgba(255,196,92,${0.95 * pulse})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,170,70,0.25)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Windsock: pole + striped cone streaming with the breeze.
    const ws = WINDSOCK;
    const base = project(ws.x, ws.y, ws.z);
    const top = project(ws.x, ws.y + 13, ws.z);
    const tip = project(ws.x + 13, ws.y + 11.4, ws.z + 3);
    if (!base.behind) {
      ctx.strokeStyle = "#e8ecee";
      ctx.lineWidth = clamp(160 / base.depth, 1, 3);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      ctx.fillStyle = "#f2762e";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 3);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(top.x, top.y + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  // --- Buildings & trees -----------------------------------------------------
  function drawBox(b) {
    const c = Math.cos(b.rot || 0);
    const s = Math.sin(b.rot || 0);
    const corner = (lx, ly, lz) => [
      b.x + lx * c - lz * s,
      b.y + ly,
      b.z + lx * s + lz * c,
    ];
    const hw = b.w / 2;
    const hd = b.d / 2;
    const v = [
      corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd),
      corner(-hw, b.h, -hd), corner(hw, b.h, -hd), corner(hw, b.h, hd), corner(-hw, b.h, hd),
    ].map(([x, y, z]) => project(x, y, z));
    if (v.every((p) => p.behind)) return;
    const faces = [
      { idx: [0, 1, 5, 4], fill: shade(b.wall, 0.82) },
      { idx: [1, 2, 6, 5], fill: shade(b.wall, 1.0) },
      { idx: [2, 3, 7, 6], fill: shade(b.wall, 0.92) },
      { idx: [3, 0, 4, 7], fill: shade(b.wall, 0.74) },
    ];
    faces.sort((fa, fb) =>
      avgDepth(fb, v) - avgDepth(fa, v));
    for (const face of faces) {
      ctx.fillStyle = face.fill;
      ctx.beginPath();
      face.idx.forEach((i, k) => {
        if (k === 0) ctx.moveTo(v[i].x, v[i].y);
        else ctx.lineTo(v[i].x, v[i].y);
      });
      ctx.closePath();
      ctx.fill();
    }
    // Pitched roof: two slabs meeting at a ridge.
    const ridgeY = b.h + Math.min(b.w, b.d) * 0.34;
    const r1 = project(...corner(0, ridgeY, -hd - 2));
    const r2 = project(...corner(0, ridgeY, hd + 2));
    const roofFaces = [
      [v[4], v[5], r2, r1],
      [v[6], v[7], r1, r2],
    ];
    // Draw the far slab first.
    roofFaces.sort((fa, fb) =>
      (fb[0].depth + fb[2].depth) - (fa[0].depth + fa[2].depth));
    for (const rf of roofFaces) {
      ctx.fillStyle = b.roof;
      ctx.beginPath();
      rf.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
    }
    if (b.tower) {
      // Glass cab on top of the control tower.
      const cab = { ...b, w: b.w * 1.12, d: b.d * 1.12, h: 12, y: b.y + b.h + 7, wall: "#2c4a5e", roof: "#22303c", tower: false, hangar: false, lit: false };
      drawBox(cab);
    }
    if (b.hangar) {
      // Big door facing the apron.
      const d1 = project(...corner(-hw - 0.4, 2, -hd * 0.7));
      const d2 = project(...corner(-hw - 0.4, 2, hd * 0.7));
      const d3 = project(...corner(-hw - 0.4, b.h * 0.78, hd * 0.7));
      const d4 = project(...corner(-hw - 0.4, b.h * 0.78, -hd * 0.7));
      ctx.fillStyle = "rgba(38,48,54,0.85)";
      ctx.beginPath();
      [d1, d2, d3, d4].forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
    }
    if (b.lit && v[0].depth < 1500) {
      // Warm windows glowing in the dawn.
      ctx.fillStyle = "rgba(255,205,110,0.95)";
      for (let i = 0; i < 3; i++) {
        const wx = lerp(v[3].x, v[2].x, 0.22 + i * 0.28);
        const wy = lerp(v[3].y, v[7].y, 0.45);
        const s2 = clamp(260 / v[0].depth, 1, 4.5);
        ctx.fillRect(wx - s2 / 2, wy - s2 / 2, s2, s2 * 1.3);
      }
    }
  }

  function avgDepth(face, v) {
    return face.idx.reduce((sum, i) => sum + v[i].depth, 0) / face.idx.length;
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
    const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
    const b = clamp((n & 255) * f, 0, 255) | 0;
    return `rgb(${r},${g},${b})`;
  }

  function drawTree(t) {
    const base = project(t.x, t.y, t.z);
    if (base.behind || base.depth > 2400) return;
    const hgt = (26 * t.s * FOCAL) / base.depth;
    if (hgt < 2.5) return;
    const wid = hgt * 0.34;
    ctx.fillStyle = "#5a4230";
    ctx.fillRect(base.x - wid * 0.07, base.y - hgt * 0.16, wid * 0.14, hgt * 0.16);
    const greens = ["#2e5d3a", "#38683f", "#27512f", "#41744a"];
    ctx.fillStyle = greens[Math.floor(t.tone * greens.length) % greens.length];
    for (let tier = 0; tier < 3; tier++) {
      const ty = base.y - hgt * (0.14 + tier * 0.27);
      const tw = wid * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - tw / 2, ty);
      ctx.lineTo(base.x + tw / 2, ty);
      ctx.lineTo(base.x, ty - hgt * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  // --- Rings -----------------------------------------------------------------
  function drawRing(ring, state, time) {
    const side = { x: -ring.fz, z: ring.fx };
    const pts = [];
    const SEG = 40;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const x = ring.x + side.x * Math.cos(a) * ring.r;
      const y = ring.y + Math.sin(a) * ring.r;
      const z = ring.z + side.z * Math.cos(a) * ring.r;
      pts.push(project(x, y, z));
    }
    const centre = project(ring.x, ring.y, ring.z);
    if (centre.behind) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    let stroke;
    let width;
    if (state === "next") {
      stroke = `rgba(255,${196 + pulse * 40 | 0},64,0.98)`;
      width = clamp(1500 / centre.depth, 2.5, 13);
    } else if (state === "done") {
      stroke = "rgba(110,255,170,0.28)";
      width = clamp(800 / centre.depth, 1.5, 6);
    } else {
      stroke = "rgba(94,225,255,0.55)";
      width = clamp(900 / centre.depth, 1.5, 7);
    }
    // Glow pass, then core pass.
    for (const [wMul, alpha] of [[3.1, 0.16], [1.7, 0.3], [1, 1]]) {
      ctx.strokeStyle = stroke.replace(/[\d.]+\)$/, `${alpha})`);
      ctx.lineWidth = width * wMul;
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    // Chevrons on the next ring point the way through.
    if (state === "next" && centre.depth < 2200) {
      ctx.fillStyle = "rgba(255,220,110,0.95)";
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + time * 0.9;
        const px = ring.x + side.x * Math.cos(a) * ring.r;
        const py = ring.y + Math.sin(a) * ring.r;
        const pz = ring.z + side.z * Math.cos(a) * ring.r;
        const p = project(px, py, pz);
        const s = clamp(900 / centre.depth, 3, 12);
        ctx.beginPath();
        ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Light pillar so the target reads from across the valley.
      const ground = terrainHeight(ring.x, ring.z);
      const gp = project(ring.x, ground, ring.z);
      const grad = ctx.createLinearGradient(0, centre.y, 0, gp.y);
      grad.addColorStop(0, "rgba(255,205,80,0.34)");
      grad.addColorStop(1, "rgba(255,205,80,0)");
      ctx.fillStyle = grad;
      const pw = clamp(2600 / centre.depth, 3, 26);
      ctx.fillRect(centre.x - pw / 2, centre.y, pw, Math.max(gp.y - centre.y, 0));
    }
  }

  // --- Clouds & birds ----------------------------------------------------------
  function drawCloud(c, time) {
    const driftX = ((c.x + time * c.drift + 4500) % 9000) - 4500;
    const p = project(driftX, c.y, c.z);
    if (p.behind || p.depth > 7000) return;
    const w = (c.s * FOCAL) / p.depth;
    if (w < 24) return;
    ctx.fillStyle = "rgba(255,246,238,0.62)";
    const puffs = [[0, 0, 0.5], [-0.34, 0.06, 0.36], [0.34, 0.05, 0.4], [0.08, -0.12, 0.34]];
    for (const [ox, oy, s] of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, w * s, w * s * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(240,190,170,0.35)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.07, w * 0.46, w * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBird(b, time) {
    const x = b.x + Math.sin(time * 0.11 + b.phase) * 260;
    const z = b.z + Math.cos(time * 0.09 + b.phase) * 260;
    const y = b.y + Math.sin(time * 0.7 + b.phase) * 9;
    const p = project(x, y, z);
    if (p.behind || p.depth > 1600) return;
    const s = clamp(1500 / p.depth, 2, 13);
    const flap = Math.sin(time * 9 + b.phase * 7) * 0.55;
    ctx.strokeStyle = "rgba(30,42,54,0.85)";
    ctx.lineWidth = Math.max(1.4, s * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + flap * s);
    ctx.quadraticCurveTo(p.x - s * 0.4, p.y - s * 0.3, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y - s * 0.3, p.x + s, p.y + flap * s);
    ctx.stroke();
  }

  // --- Aircraft ------------------------------------------------------------------
  function drawShadow(f) {
    const gy = terrainHeight(f.x, f.z);
    const p = project(f.x, gy + 0.6, f.z);
    if (p.behind) return;
    const agl = f.y - gy;
    const scale = clamp(1 - agl / 900, 0.25, 1);
    const w = (17 * FOCAL) / Math.max(p.depth, 30) * scale;
    ctx.fillStyle = `rgba(20,34,28,${0.34 * scale})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w, w * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlaneChase(f, time) {
    const cx = W / 2;
    const cy = H * 0.60 + f.pitch * 1.15 + Math.sin(time * 2.1) * 2;
    const bank = ((f.roll * 0.58) * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bank);
    const s = 1.06;

    // Landing gear (drawn first, hangs below the wing).
    if (f.gearDown) {
      ctx.strokeStyle = "#2c343c";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * 62 * s, 16 * s);
        ctx.lineTo(sx * 76 * s, 74 * s);
        ctx.stroke();
        ctx.fillStyle = "#171d23";
        ctx.beginPath();
        ctx.ellipse(sx * 78 * s, 84 * s, 13 * s, 17 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#9fb2bd";
        ctx.beginPath();
        ctx.arc(sx * 78 * s, 84 * s, 5.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, -58 * s);
      ctx.lineTo(0, -6 * s);
      ctx.stroke();
    }

    // Main wing: tapered, cream with coral tips and dark walkway.
    const wing = (dir) => {
      ctx.beginPath();
      ctx.moveTo(dir * 18 * s, -26 * s);
      ctx.lineTo(dir * 238 * s, -2 * s);
      ctx.quadraticCurveTo(dir * 252 * s, 3 * s, dir * 246 * s, 14 * s);
      ctx.lineTo(dir * 24 * s, 30 * s);
      ctx.closePath();
    };
    for (const dir of [-1, 1]) {
      wing(dir);
      const wg = ctx.createLinearGradient(0, -30 * s, 0, 34 * s);
      wg.addColorStop(0, "#fdf6e7");
      wg.addColorStop(1, "#e3d3b4");
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = "rgba(90,70,50,0.35)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Coral tip + teal stripe.
      ctx.save();
      wing(dir);
      ctx.clip();
      ctx.fillStyle = "#e85d4a";
      ctx.fillRect(dir > 0 ? 196 * s : -252 * s, -34 * s, 56 * s, 72 * s);
      ctx.fillStyle = "#177e89";
      ctx.fillRect(dir > 0 ? 178 * s : -196 * s, -34 * s, 15 * s, 72 * s);
      ctx.fillStyle = "rgba(60,52,44,0.55)";
      ctx.fillRect(dir > 0 ? 20 * s : -78 * s, -8 * s, 58 * s, 34 * s);
      ctx.restore();
      // Aileron hinge line.
      ctx.strokeStyle = "rgba(90,70,50,0.4)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dir * 120 * s, 18 * s);
      ctx.lineTo(dir * 232 * s, 9 * s);
      ctx.stroke();
    }
    // Navigation lights.
    const blink = Math.sin(time * 5.2) > 0.55;
    ctx.fillStyle = "#ff4444";
    ctx.beginPath(); ctx.arc(-248 * s, 6 * s, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#39e07a";
    ctx.beginPath(); ctx.arc(248 * s, 6 * s, 5, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath(); ctx.arc(0, 96 * s, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Tailplane + fin (closest to camera, low in frame).
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 8 * s, 78 * s);
      ctx.lineTo(dir * 96 * s, 92 * s);
      ctx.lineTo(dir * 92 * s, 104 * s);
      ctx.lineTo(dir * 10 * s, 98 * s);
      ctx.closePath();
      ctx.fillStyle = "#f4e8cf";
      ctx.fill();
      ctx.strokeStyle = "rgba(90,70,50,0.35)";
      ctx.stroke();
      ctx.fillStyle = "#e85d4a";
      ctx.beginPath();
      ctx.moveTo(dir * 74 * s, 89 * s);
      ctx.lineTo(dir * 96 * s, 92 * s);
      ctx.lineTo(dir * 92 * s, 104 * s);
      ctx.lineTo(dir * 72 * s, 101 * s);
      ctx.closePath();
      ctx.fill();
    }

    // Fuselage: nose away at top, tail toward camera at bottom.
    const body = ctx.createLinearGradient(-34 * s, 0, 34 * s, 0);
    body.addColorStop(0, "#d9c8a6");
    body.addColorStop(0.32, "#fdf6e7");
    body.addColorStop(0.55, "#fffaf0");
    body.addColorStop(1, "#cdb894");
    ctx.beginPath();
    ctx.moveTo(0, -104 * s);
    ctx.quadraticCurveTo(27 * s, -92 * s, 30 * s, -44 * s);
    ctx.quadraticCurveTo(31 * s, 6 * s, 19 * s, 58 * s);
    ctx.quadraticCurveTo(13 * s, 92 * s, 0, 102 * s);
    ctx.quadraticCurveTo(-13 * s, 92 * s, -19 * s, 58 * s);
    ctx.quadraticCurveTo(-31 * s, 6 * s, -30 * s, -44 * s);
    ctx.quadraticCurveTo(-27 * s, -92 * s, 0, -104 * s);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = "rgba(90,70,50,0.4)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Cheatline stripes running down the spine sides.
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = "#177e89";
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(dir * 24 * s, -52 * s);
      ctx.quadraticCurveTo(dir * 27 * s, 8 * s, dir * 13 * s, 82 * s);
      ctx.stroke();
      ctx.strokeStyle = "#e85d4a";
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(dir * 18 * s, -54 * s);
      ctx.quadraticCurveTo(dir * 21 * s, 8 * s, dir * 9 * s, 84 * s);
      ctx.stroke();
    }

    // Vertical fin with sun-roundel.
    ctx.beginPath();
    ctx.moveTo(0, 34 * s);
    ctx.quadraticCurveTo(4 * s, 66 * s, 3 * s, 100 * s);
    ctx.lineTo(-3 * s, 100 * s);
    ctx.quadraticCurveTo(-4 * s, 66 * s, 0, 34 * s);
    ctx.closePath();
    ctx.fillStyle = "#177e89";
    ctx.fill();
    ctx.fillStyle = "#ffb84d";
    ctx.beginPath();
    ctx.arc(0, 72 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();

    // Canopy: glossy teal glass with a dawn highlight and pilot silhouette.
    const canopy = ctx.createLinearGradient(-20 * s, -78 * s, 20 * s, -18 * s);
    canopy.addColorStop(0, "#9fd8e8");
    canopy.addColorStop(0.45, "#2e7d99");
    canopy.addColorStop(1, "#173f57");
    ctx.beginPath();
    ctx.ellipse(0, -46 * s, 19 * s, 34 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = canopy;
    ctx.fill();
    ctx.strokeStyle = "rgba(20,50,66,0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.ellipse(-7 * s, -62 * s, 5 * s, 15 * s, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(24,36,46,0.8)";
    ctx.beginPath();
    ctx.arc(0, -34 * s, 7.5 * s, 0, Math.PI * 2);
    ctx.fill();
    // Canopy frame bars.
    ctx.strokeStyle = "rgba(23,63,87,0.85)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-18 * s, -46 * s);
    ctx.lineTo(18 * s, -46 * s);
    ctx.stroke();

    // Propeller blur disc + spinner at the nose.
    const propR = 74 * s;
    ctx.fillStyle = "rgba(40,48,56,0.16)";
    ctx.beginPath();
    ctx.ellipse(0, -102 * s, propR, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(40,48,56,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -102 * s, propR, 13 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = f.propAngle + (i * Math.PI * 2) / 3;
      ctx.strokeStyle = "rgba(52,40,34,0.55)";
      ctx.lineWidth = 6 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -102 * s);
      ctx.lineTo(Math.cos(a) * propR * 0.94, -102 * s + Math.sin(a) * 12 * s);
      ctx.stroke();
    }
    ctx.fillStyle = "#e85d4a";
    ctx.beginPath();
    ctx.ellipse(0, -102 * s, 9 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawCockpit(f, time) {
    // Nose cowl + prop arc.
    ctx.fillStyle = "rgba(40,48,56,0.14)";
    ctx.beginPath();
    ctx.ellipse(W / 2, H * 0.52, 330, 92, 0, 0, Math.PI * 2);
    ctx.fill();
    const cowl = ctx.createLinearGradient(0, H * 0.6, 0, H);
    cowl.addColorStop(0, "#fdf6e7");
    cowl.addColorStop(1, "#d9c8a6");
    ctx.fillStyle = cowl;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 150, H);
    ctx.quadraticCurveTo(W / 2 - 96, H * 0.66, W / 2, H * 0.635);
    ctx.quadraticCurveTo(W / 2 + 96, H * 0.66, W / 2 + 150, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#177e89";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(W / 2, H * 0.64);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    // Dashboard coaming + pillars.
    ctx.fillStyle = "#14222e";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.86);
    ctx.quadraticCurveTo(W / 2, H * 0.74, W, H * 0.86);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(20,34,46,0.92)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir < 0 ? 0 : W, 0);
      ctx.lineTo(dir < 0 ? 66 : W - 66, 0);
      ctx.lineTo(dir < 0 ? 150 : W - 150, H * 0.84);
      ctx.lineTo(dir < 0 ? 0 : W, H * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    // A few lit dials on the panel.
    for (let i = 0; i < 5; i++) {
      const x = W / 2 + (i - 2) * 118;
      const y = H * 0.9;
      ctx.fillStyle = "#0a1620";
      ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3d6a80";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      const a = -2.2 + ((f.throttle + i * 0.13) % 1) * 3.6;
      ctx.strokeStyle = "#ffc45c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26);
      ctx.stroke();
    }
    void time;
  }

  // --- Particles ---------------------------------------------------------------
  function burst(x, y, z, color, count = 26, spread = 26) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.5) * 1.6;
      particles.push({
        x, y, z,
        vx: Math.cos(a) * spread * (0.4 + Math.random()),
        vy: Math.sin(e) * spread * 0.7 + 6,
        vz: Math.sin(a) * spread * (0.4 + Math.random()),
        life: 0.9 + Math.random() * 0.7,
        age: 0,
        color,
        size: 2 + Math.random() * 3.4,
      });
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age > p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 9 * dt;
      const sp = project(p.x, p.y, p.z);
      if (sp.behind) continue;
      const alpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color.replace("A", alpha.toFixed(2));
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.size * clamp(240 / sp.depth, 0.4, 2.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Main draw -----------------------------------------------------------------
  function draw(f, cameraMode, time, dt) {
    setupCamera(f, cameraMode, time);
    drawSky(time);
    drawTerrainGrid(f.x, f.z, 340, 5100, 0.34);
    drawTerrainGrid(f.x, f.z, 78, 1872, 0.02);
    drawRiver();
    drawRunway(time);

    // Everything standing on the ground, far to near.
    const items = [];
    for (const t of TREES) {
      const d = Math.hypot(t.x - cam.x, t.z - cam.z);
      if (d < 2400) items.push({ d, kind: "tree", o: t });
    }
    for (const h of HOUSES) {
      const d = Math.hypot(h.x - cam.x, h.z - cam.z);
      if (d < 3400) items.push({ d, kind: "box", o: h });
    }
    for (const b of BUILDINGS) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z);
      if (d < 3800) items.push({ d, kind: "box", o: b });
    }
    items.sort((a, b) => b.d - a.d);
    for (const item of items) {
      if (item.kind === "tree") drawTree(item.o);
      else drawBox(item.o);
    }

    // Rings: farthest first so the next ring's glow sits on top.
    const ringOrder = RINGS.map((ring, i) => ({
      ring, i, d: Math.hypot(ring.x - cam.x, ring.z - cam.z),
    })).sort((a, b) => b.d - a.d);
    for (const { ring, i } of ringOrder) {
      const state = i < f.ringIndex ? "done" : i === f.ringIndex ? "next" : "later";
      if (state !== "next" && Math.hypot(ring.x - cam.x, ring.z - cam.z) > 2000) continue;
      drawRing(ring, state, time);
    }

    for (const c of CLOUDS) drawCloud(c, time);
    for (const b of BIRDS) drawBird(b, time);

    drawShadow(f);
    drawParticles(dt);
    if (cameraMode === "cockpit") drawCockpit(f, time);
    else drawPlaneChase(f, time);
  }

  return { draw, project, burst };
}
