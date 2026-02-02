(() => {
  "use strict";

  // === Simple Flappy-style clone ===
  // Neutral, cartoon-like labels (no realistic likeness).
  const PLAYER_NAME = "";
  const PIPE_LABEL = "";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const ui = {
    hiscore: document.getElementById("hiscore"),
    status: document.getElementById("status"),
    btnStart: document.getElementById("btnStart"),
    btnRestart: document.getElementById("btnRestart"),
  };

  // Retina-friendly scaling
  function setupCanvasDPI() {
    const ratio = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const cssW = 420, cssH = 640;
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = cssW * ratio;
    canvas.height = cssH * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); // draw in CSS pixels
  }
  setupCanvasDPI();
  window.addEventListener("resize", setupCanvasDPI);

  // Game constants (tweakable)
  const W = 420;
  const H = 640;
  const GROUND_H = 110;

  const GRAVITY = 1400;          // px/s^2
  const FLAP_VELOCITY = -430;    // px/s
  const PIPE_SPEED = 180;        // px/s
  const PIPE_W = 72;
  const PIPE_GAP = 175;
  const PIPE_SPAWN_EVERY = 1.35; // seconds

  const PLAYER_R = 18;
  const PLAYER_X = 130;

  // Audio (tiny procedurally generated beeps)
  let muted = false;
  const audioCtx = (() => {
    try { return new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  })();

  function beep(freq = 880, duration = 0.06, type = "sine", gain = 0.04) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // State
  const state = {
    running: false,
    started: false, // has the first flap happened?
    gameOver: false,
    t: 0,
    last: 0,
    spawnT: 0,
    score: 0,
    hiscore: loadHiscore(),
    player: { y: H / 2, vy: 0, rot: 0 },
    pipes: [],
    stars: [],
    shake: 0,
    wingFlap: 0, // for wing animation
  };

  ui.hiscore.textContent = String(state.hiscore);

  function loadHiscore() {
    const v = Number(localStorage.getItem("flappy_hiscore") || "0");
    return Number.isFinite(v) ? v : 0;
  }
  function saveHiscore(v) {
    localStorage.setItem("flappy_hiscore", String(v));
  }

  // Background particles
  function initStars() {
    state.stars = [];
    for (let i = 0; i < 50; i++) {
      state.stars.push({
        x: Math.random() * W,
        y: Math.random() * (H - GROUND_H),
        r: Math.random() * 2 + 0.5,
        s: Math.random() * 20 + 10,
      });
    }
  }
  initStars();

  function reset() {
    state.running = false;
    state.started = false;
    state.gameOver = false;
    state.t = 0;
    state.last = 0;
    state.spawnT = 0;
    state.score = 0;
    state.player.y = H / 2;
    state.player.vy = 0;
    state.player.rot = 0;
    state.pipes = [];
    state.shake = 0;
    state.wingFlap = 0;
    state.introAlpha = 1;
    ui.status.textContent = "Ready";
    draw(0);
  }

  function start() {
    if (state.running) return;
    state.running = true;
    ui.status.textContent = "Playing";
    requestAnimationFrame(loop);
  }

  function flap() {
    if (state.gameOver) {
      restart();
      return;
    }
    if (!state.running) start();
    if (!state.started) state.started = true;
    state.player.vy = FLAP_VELOCITY;
    beep(990, 0.06, "triangle", 0.05);
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => { });
  }

  function restart() {
    reset();
    start();
  }

  function spawnPipe() {
    const topMin = 70;
    const topMax = H - GROUND_H - PIPE_GAP - 70;
    const topH = Math.floor(topMin + Math.random() * (topMax - topMin));
    const x = W + 30;

    state.pipes.push({
      x,
      topH,
      passed: false,
    });
  }

  function rectsIntersect(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function die() {
    if (state.gameOver) return;
    state.gameOver = true;
    state.running = false;
    state.shake = 10;
    ui.status.textContent = "Game Over — press R / click to restart";
    beep(220, 0.15, "sawtooth", 0.06);
    beep(150, 0.18, "sawtooth", 0.06);

    if (state.score > state.hiscore) {
      state.hiscore = state.score;
      saveHiscore(state.hiscore);
      ui.hiscore.textContent = String(state.hiscore);
    }
  }

  function update(dt) {
    // dt in seconds
    state.t += dt;

    // Animate wing flapping (continuous cycle)
    state.wingFlap += dt * 10; // Speed of wing flapping

    // Stars drift
    for (const st of state.stars) {
      st.x -= st.s * dt;
      if (st.x < -10) {
        st.x = W + 10;
        st.y = Math.random() * (H - GROUND_H);
        st.r = Math.random() * 2 + 0.5;
        st.s = Math.random() * 20 + 10;
      }
    }

    // If not started, keep gentle bob
    if (!state.started) {
      const bob = Math.sin(state.t * 2.2) * 7;
      state.player.y = H / 2 + bob;
      state.player.rot = Math.sin(state.t * 2.2) * 0.15;
      state.player.vy = 0;
      return;
    }

    if (state.started && state.introAlpha > 0) {
      state.introAlpha = Math.max(0, state.introAlpha - dt * 1.5);
    }

    // Physics
    state.player.vy += GRAVITY * dt;
    state.player.y += state.player.vy * dt;

    // Rotation based on velocity
    state.player.rot = clamp(state.player.vy / 700, -0.6, 1.1);

    // Spawn pipes
    state.spawnT += dt;
    if (state.spawnT >= PIPE_SPAWN_EVERY) {
      state.spawnT = 0;
      spawnPipe();
    }

    // Move pipes
    for (const p of state.pipes) {
      p.x -= PIPE_SPEED * dt;
      // scoring when player passes center of pipe
      if (!p.passed && p.x + PIPE_W < PLAYER_X - PLAYER_R) {
        p.passed = true;
        state.score++;
        beep(660, 0.07, "square", 0.05);
      }
    }
    // remove offscreen
    state.pipes = state.pipes.filter(p => p.x > -PIPE_W - 20);

    // Collisions
    const px = PLAYER_X;
    const py = state.player.y;
    const pbox = { x: px - PLAYER_R, y: py - PLAYER_R, w: PLAYER_R * 2, h: PLAYER_R * 2 };

    // Bounds
    if (py - PLAYER_R < 0) die();
    if (py + PLAYER_R > H - GROUND_H) die();

    for (const p of state.pipes) {
      const topRect = { x: p.x, y: 0, w: PIPE_W, h: p.topH };
      const botY = p.topH + PIPE_GAP;
      const botRect = { x: p.x, y: botY, w: PIPE_W, h: (H - GROUND_H) - botY };

      if (
        rectsIntersect(pbox.x, pbox.y, pbox.w, pbox.h, topRect.x, topRect.y, topRect.w, topRect.h) ||
        rectsIntersect(pbox.x, pbox.y, pbox.w, pbox.h, botRect.x, botRect.y, botRect.w, botRect.h)
      ) {
        die();
        break;
      }
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - 40 * dt);
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function draw(dt) {
    ctx.save();

    // Screen shake on death
    if (state.shake > 0) {
      const s = state.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    // Clear (background already via CSS, but we paint sky for consistency)
    ctx.clearRect(0, 0, W, H);

    // Sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#67c1ff");
    g.addColorStop(0.55, "#a6ddff");
    g.addColorStop(0.56, "#6bdc7a");
    g.addColorStop(1, "#46b85c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Stars (subtle)
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffffff";
    for (const st of state.stars) {
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ground
    ctx.fillStyle = "#1f7a3a";
    ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    for (let x = 0; x < W; x += 34) {
      ctx.fillRect(x, H - GROUND_H + 10, 18, 10);
    }

    // Pipes
    for (const p of state.pipes) {
      drawPipePair(p);
    }

    // Player
    drawPlayer();

    // HUD
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.roundRect(14, 14, 120, 44, 12);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 18px system-ui, sans-serif";
    ctx.fillText("Score: " + state.score, 26, 42);

    // Start text
    if (state.introAlpha > 0 && !state.gameOver) {
      ctx.save();
      ctx.globalAlpha = state.introAlpha;

      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.roundRect(34, 220, W - 68, 170, 18);
      ctx.fill();

      ctx.fillStyle = "#fff";
      ctx.font = "800 24px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Tap / Click / Space", W / 2, 260);
      ctx.font = "600 16px system-ui, sans-serif";
      ctx.fillText("to fly", W / 2, 290);
      ctx.font = "600 14px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText("Avoid the pipes", W / 2, 320);

      ctx.fillStyle = "#FFD700"; // Gold color for credits
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText("A game by Shardul Laad", W / 2, 360);

      ctx.restore();
    }

    if (state.gameOver) {
      ctx.fillStyle = "rgba(0,0,0,0.44)";
      ctx.roundRect(34, 210, W - 68, 170, 18);
      ctx.fill();

      ctx.fillStyle = "#fff";
      ctx.font = "900 28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Game Over", W / 2, 258);
      ctx.font = "700 18px system-ui, sans-serif";
      ctx.fillText("Score: " + state.score, W / 2, 292);
      ctx.font = "600 14px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillText("Press R or click/tap to restart", W / 2, 330);
      ctx.textAlign = "left";
    }

    ctx.restore();
  }

  // Canvas roundRect polyfill for older browsers
  if (!ctx.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      this.beginPath();
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
      return this;
    };
  }

  function drawPipePair(p) {
    const x = p.x;
    const topH = p.topH;
    const botY = topH + PIPE_GAP;
    const botH = (H - GROUND_H) - botY;

    // Pipe body
    const grad = ctx.createLinearGradient(x, 0, x + PIPE_W, 0);
    grad.addColorStop(0, "#1b7a3a");
    grad.addColorStop(0.5, "#2bd66d");
    grad.addColorStop(1, "#167137");

    // Top pipe
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, PIPE_W, topH);
    // Rim
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x, topH - 18, PIPE_W, 18);

    // Bottom pipe
    ctx.fillStyle = grad;
    ctx.fillRect(x, botY, PIPE_W, botH);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x, botY, PIPE_W, 18);
  }

  function drawPlayer() {
    const x = PLAYER_X;
    const y = state.player.y;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.player.rot);

    // Simple Bird Body (Yellow)
    ctx.fillStyle = "#F4D03F";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_R + 5, PLAYER_R, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye (White with black pupil)
    // Eye white
    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(8, -8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pupil
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(10, -8, 3, 0, Math.PI * 2);
    ctx.fill();

    // Beak (Orange)
    ctx.fillStyle = "#E67E22";
    ctx.beginPath();
    ctx.moveTo(10, 2);
    ctx.lineTo(24, 8);
    ctx.lineTo(10, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing (White/Cream, animated)
    ctx.fillStyle = "#FDFefe";
    ctx.save();
    // Animate wing flapping
    const wingY = Math.sin(state.wingFlap) * 5;
    ctx.translate(-5, 0); // Wing center position
    ctx.beginPath();
    ctx.ellipse(0, 2 + wingY, 10, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function loop(ts) {
    if (!state.running) {
      draw(0);
      return;
    }
    const t = ts / 1000;
    if (!state.last) state.last = t;
    const dt = Math.min(0.033, t - state.last); // cap dt
    state.last = t;

    update(dt);
    draw(dt);

    if (state.running) requestAnimationFrame(loop);
  }

  // Inputs
  function onPointer() { flap(); }
  function onKey(e) {
    const k = e.key.toLowerCase();
    if (k === " " || k === "arrowup") flap();
    if (k === "r") restart();
    if (k === "m") {
      muted = !muted;
      ui.status.textContent = muted ? "Muted" : (state.gameOver ? "Game Over — press R / click to restart" : (state.running ? "Playing" : "Ready"));
    }
  }

  canvas.addEventListener("pointerdown", onPointer);
  window.addEventListener("keydown", onKey);

  ui.btnStart.addEventListener("click", () => { start(); });
  ui.btnRestart.addEventListener("click", () => { restart(); });

  reset();
})();
