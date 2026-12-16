// Ambient forest effects: fireflies, drifting petals and leaves, plus petal bursts.
(function () {
  "use strict";
  const canvas = document.getElementById("fx");
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  function resize() {
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  const rand = (a, b) => a + Math.random() * (b - a);
  const PETAL_COLORS = ["#f28bb3", "#ffd36e", "#b89cff", "#f7f0ff", "#ff9ec4"];
  const LEAF_COLORS = ["#4fa64a", "#6cc25a", "#2f7d4a"];

  const flies = Array.from({ length: 40 }, () => ({
    x: rand(0, 1), y: rand(0, 1), r: rand(1.2, 2.8),
    vx: rand(-0.02, 0.02), vy: rand(-0.02, 0.02),
    phase: rand(0, 6.28), speed: rand(0.6, 1.6),
  }));

  const drifters = [];
  function spawnDrifter(top = true) {
    const leaf = Math.random() < 0.45;
    drifters.push({
      x: rand(0, w), y: top ? rand(-40, -10) : rand(0, h),
      vy: rand(15, 40), sway: rand(20, 60), phase: rand(0, 6.28),
      rot: rand(0, 6.28), vr: rand(-1.5, 1.5), size: rand(5, 10),
      color: leaf ? LEAF_COLORS[Math.floor(rand(0, 3))] : PETAL_COLORS[Math.floor(rand(0, 5))],
      leaf,
    });
  }
  for (let i = 0; i < 18; i++) spawnDrifter(false);

  const bursts = [];
  // Called by the game when pieces are cleared (screen coords).
  window.salsaBurst = function (x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), s = rand(60, 200);
      bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 1, rot: a, vr: rand(-6, 6), size: rand(4, 8), color });
    }
  };

  function drawPetal(x, y, size, rot, color, leaf) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (leaf) {
      ctx.ellipse(0, 0, size * 1.2, size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.2)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(size, 0); ctx.stroke();
    } else {
      ctx.moveTo(0, -size);
      ctx.quadraticCurveTo(size * 0.9, 0, 0, size * 0.6);
      ctx.quadraticCurveTo(-size * 0.9, 0, 0, -size);
      ctx.fill();
    }
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);

    // fireflies
    ctx.globalCompositeOperation = "lighter";
    for (const f of flies) {
      f.phase += dt * f.speed;
      f.x += (f.vx + Math.sin(f.phase * 0.7) * 0.01) * dt;
      f.y += (f.vy + Math.cos(f.phase * 0.5) * 0.01) * dt;
      if (f.x < 0) f.x += 1; if (f.x > 1) f.x -= 1;
      if (f.y < 0) f.y += 1; if (f.y > 1) f.y -= 1;
      const glow = 0.35 + 0.65 * Math.max(0, Math.sin(f.phase * 2));
      const X = f.x * w, Y = f.y * h;
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, f.r * 6);
      g.addColorStop(0, `rgba(220,255,140,${0.9 * glow})`);
      g.addColorStop(1, "rgba(220,255,140,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(X, Y, f.r * 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // drifting petals & leaves
    if (drifters.length < 22 && Math.random() < dt * 2) spawnDrifter();
    for (let i = drifters.length - 1; i >= 0; i--) {
      const d = drifters[i];
      d.phase += dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      const x = d.x + Math.sin(d.phase) * d.sway;
      ctx.globalAlpha = 0.8;
      drawPetal(x, d.y, d.size, d.rot, d.color, d.leaf);
      if (d.y > h + 20) drifters.splice(i, 1);
    }
    ctx.globalAlpha = 1;

    // clear bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt * 1.4; b.vy += 300 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      ctx.globalAlpha = b.life;
      drawPetal(b.x, b.y, b.size, b.rot, b.color, false);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
