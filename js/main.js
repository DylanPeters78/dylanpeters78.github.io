/* =========================================
   TRAJECTORY ARC SIMULATION
   Based on Perihelion flight data:
   - Apogee ~3,200m at ~15% of flight time
   - Rapid powered ascent, long parachute descent
   ========================================= */
const trajCanvas = document.getElementById('traj');
if (trajCanvas) {
  const ctx     = trajCanvas.getContext('2d');
  const altEl   = document.getElementById('traj-alt');
  const velEl   = document.getElementById('traj-vel');
  const phaseEl = document.getElementById('traj-phase');

  // ── Flight model ──────────────────────────────
  const FLIGHT_TIME   = 14;     // animation seconds (maps to ~200s real flight)
  const MAX_ALT       = 3200;   // metres (actual Perihelion apogee)
  const APOGEE_FRAC   = 0.15;   // apogee happens at 15% of total flight time
  const T_APOGEE      = FLIGHT_TIME * APOGEE_FRAC;   // ~2.1 anim-seconds
  const REAL_SCALE    = 200 / FLIGHT_TIME;            // real-seconds per anim-second

  const ANIM_RATE     = 1.85;   // anim-seconds advanced per real-clock-second

  // Steep quadratic ascent, linear parachute descent
  function getAlt(t) {
    if (t <= 0 || t >= FLIGHT_TIME) return 0;
    if (t <= T_APOGEE) {
      const p = t / T_APOGEE;            // 0→1 over ascent
      return MAX_ALT * (2 * p - p * p);  // starts steep, levels at apogee
    }
    const p = (t - T_APOGEE) / (FLIGHT_TIME - T_APOGEE); // 0→1 over descent
    return MAX_ALT * (1 - p);            // linear descent under chute
  }

  // Velocity in real m/s (numerical derivative scaled to real time)
  function getVel(t) {
    const dt   = 0.005;
    const dalt = (getAlt(t + dt) - getAlt(t - dt)) / (2 * dt);
    return dalt / REAL_SCALE;
  }

  function getPhase(t) {
    if (t < T_APOGEE * 0.52) return 'BOOST';
    if (t < T_APOGEE * 0.96) return 'COAST';
    if (t < T_APOGEE * 1.12) return 'APOGEE';
    return 'DESCENT';
  }

  // ── Layout ────────────────────────────────────
  const PAD = { top: 28, right: 24, bottom: 38, left: 54 };

  function resizeTraj() {
    const w = trajCanvas.parentElement.clientWidth;
    trajCanvas.width  = w;
    trajCanvas.height = Math.round(w * 0.46);
  }
  resizeTraj();
  window.addEventListener('resize', () => { resizeTraj(); animT = 0; }, { passive: true });

  function toXY(t, alt) {
    const W = trajCanvas.width, H = trajCanvas.height;
    const pw = W - PAD.left - PAD.right;
    const ph = H - PAD.top  - PAD.bottom;
    return {
      x: PAD.left + (t / FLIGHT_TIME) * pw,
      y: PAD.top  + ph * (1 - alt / MAX_ALT)
    };
  }

  // ── Rocket icon ───────────────────────────────
  function drawRocketIcon(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = '#ff5200';
    ctx.shadowBlur  = 10;
    ctx.fillStyle   = '#ff5200';
    ctx.beginPath();
    ctx.moveTo( 7, 0);
    ctx.lineTo(-5, -4);
    ctx.lineTo(-3,  0);
    ctx.lineTo(-5,  4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ── Draw frame ────────────────────────────────
  function drawFrame() {
    const W = trajCanvas.width, H = trajCanvas.height;
    const pw = W - PAD.left - PAD.right;
    const ph = H - PAD.top  - PAD.bottom;
    const fs = Math.max(8, W * 0.018);

    ctx.fillStyle = '#050a10';
    ctx.fillRect(0, 0, W, H);

    // Grid
    const COLS = 6, ROWS = 4;
    ctx.strokeStyle = 'rgba(0,200,232,0.07)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= COLS; i++) {
      const gx = PAD.left + pw / COLS * i;
      ctx.beginPath(); ctx.moveTo(gx, PAD.top); ctx.lineTo(gx, PAD.top + ph); ctx.stroke();
    }
    for (let i = 0; i <= ROWS; i++) {
      const gy = PAD.top + ph / ROWS * i;
      ctx.beginPath(); ctx.moveTo(PAD.left, gy); ctx.lineTo(PAD.left + pw, gy); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = 'rgba(0,200,232,0.22)';
    ctx.lineWidth   = 1;
    ctx.beginPath(); ctx.moveTo(PAD.left, PAD.top); ctx.lineTo(PAD.left, PAD.top + ph); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(PAD.left, PAD.top + ph); ctx.lineTo(PAD.left + pw, PAD.top + ph); ctx.stroke();

    // Axis labels
    ctx.fillStyle  = 'rgba(0,200,232,0.4)';
    ctx.font       = `${fs}px DM Mono, monospace`;
    ctx.textAlign  = 'center';
    ctx.fillText('TIME (s)', PAD.left + pw / 2, H - 6);
    ctx.save();
    ctx.translate(13, PAD.top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('ALT (m)', 0, 0);
    ctx.restore();

    // Y ticks
    ctx.font      = `${Math.max(7, W * 0.015)}px DM Mono, monospace`;
    ctx.fillStyle = 'rgba(0,200,232,0.28)';
    ctx.textAlign = 'right';
    for (let i = 0; i <= ROWS; i++) {
      const val = Math.round(MAX_ALT * (1 - i / ROWS));
      const gy  = PAD.top + ph / ROWS * i;
      ctx.fillText(val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val, PAD.left - 6, gy + 4);
    }

    // X ticks
    ctx.textAlign = 'center';
    for (let i = 0; i <= COLS; i++) {
      const val = Math.round(200 / COLS * i); // real seconds shown
      const gx  = PAD.left + pw / COLS * i;
      ctx.fillText(val + 's', gx, PAD.top + ph + 15);
    }

    if (animT <= 0) return;

    const steps = Math.ceil(animT / FLIGHT_TIME * 240);

    // Ghost arc (full trajectory, faint preview)
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(0,200,232,0.06)';
    ctx.lineWidth   = 1.5;
    for (let i = 0; i <= 240; i++) {
      const t  = i / 240 * FLIGHT_TIME;
      const pt = toXY(t, getAlt(t));
      i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Glow pass (drawn arc)
    ctx.save();
    ctx.shadowColor = '#00c8e8';
    ctx.shadowBlur  = 14;
    ctx.strokeStyle = 'rgba(0,200,232,0.2)';
    ctx.lineWidth   = 5;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t  = i / 240 * FLIGHT_TIME;
      const pt = toXY(t, getAlt(t));
      i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();

    // Main arc
    ctx.save();
    ctx.shadowColor = '#00c8e8';
    ctx.shadowBlur  = 4;
    ctx.strokeStyle = '#00c8e8';
    ctx.lineWidth   = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t  = i / 240 * FLIGHT_TIME;
      const pt = toXY(t, getAlt(t));
      i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();

    // Rocket icon at leading edge
    const curPt  = toXY(animT, getAlt(animT));
    const vel    = getVel(animT);
    const dxNorm = pw / FLIGHT_TIME;
    const dyNorm = -(vel / (MAX_ALT / REAL_SCALE)) * ph;
    drawRocketIcon(ctx, curPt.x, curPt.y, Math.atan2(dyNorm, dxNorm));

    // Vertical drop line to x-axis
    ctx.strokeStyle = 'rgba(255,82,0,0.15)';
    ctx.lineWidth   = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(curPt.x, curPt.y);
    ctx.lineTo(curPt.x, PAD.top + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    // Burnout marker (end of boost)
    const T_BURNOUT = T_APOGEE * 0.52;
    if (animT >= T_BURNOUT) {
      const bpt = toXY(T_BURNOUT, getAlt(T_BURNOUT));
      ctx.fillStyle = 'rgba(255,82,0,0.55)';
      ctx.beginPath(); ctx.arc(bpt.x, bpt.y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.font      = `${Math.max(7, W * 0.015)}px DM Mono, monospace`;
      ctx.fillStyle = 'rgba(255,82,0,0.45)';
      ctx.textAlign = 'left';
      ctx.fillText('MECO', bpt.x + 5, bpt.y - 5);
    }

    // Apogee marker
    if (animT >= T_APOGEE) {
      const apt = toXY(T_APOGEE, MAX_ALT);
      ctx.save();
      ctx.shadowColor = '#00c8e8';
      ctx.shadowBlur  = 8;
      ctx.fillStyle   = '#00c8e8';
      ctx.beginPath(); ctx.arc(apt.x, apt.y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.font      = `${Math.max(7, W * 0.015)}px DM Mono, monospace`;
      ctx.fillStyle = 'rgba(0,200,232,0.55)';
      ctx.textAlign = 'right';
      ctx.fillText('APOGEE / DEPLOY', apt.x - 6, apt.y - 7);
    }

    // Data readouts
    if (altEl)   altEl.textContent   = Math.max(0, Math.round(getAlt(animT))).toLocaleString() + ' m';
    if (velEl)   velEl.textContent   = Math.round(Math.abs(vel)) + ' m/s';
    if (phaseEl) phaseEl.textContent = getPhase(animT);
  }

  // ── Animation loop ────────────────────────────
  let animT     = 0;
  let pausing   = false;
  let pauseTimer = 0;
  let lastTime  = null;

  function animate(ts) {
    if (!lastTime) lastTime = ts;
    const dt = (ts - lastTime) / 1000;
    lastTime = ts;

    if (pausing) {
      pauseTimer -= dt;
      if (pauseTimer <= 0) {
        pausing = false;
        animT   = 0;
        if (altEl)   altEl.textContent   = '— m';
        if (velEl)   velEl.textContent   = '— m/s';
        if (phaseEl) phaseEl.textContent = 'STANDBY';
      }
    } else {
      animT += dt * ANIM_RATE;
      if (animT >= FLIGHT_TIME) {
        animT      = FLIGHT_TIME;
        pausing    = true;
        pauseTimer = 2.4;
      }
    }

    drawFrame();
    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

/* =========================================
   NAV scroll
   ========================================= */
const nav = document.getElementById('nav');
if (nav) {
  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });
}

/* =========================================
   PROJECT FILTER
   ========================================= */
const filterBtns   = document.querySelectorAll('.filter-btn');
const projectCards = document.querySelectorAll('.project-card');

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    const filter = btn.dataset.filter;
    projectCards.forEach(card => {
      card.classList.toggle('is-hidden', filter !== 'all' && card.dataset.category !== filter);
    });
  });
});

/* =========================================
   SCROLL REVEAL
   ========================================= */
const revealObserver = new IntersectionObserver(
  entries => entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('is-visible'); }),
  { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
);
document.querySelectorAll('.project-card').forEach(c => revealObserver.observe(c));
