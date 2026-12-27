// BareMax drive: a small first-person night drive.
// The warning distances and light patterns match the project's own firmware.
{
  const ADVISORY_M = 600;
  const CRITICAL_M = 150;
  const SPEED = 80 / 3.6;           // 80 km/h in metres per second
  const FAST = 60;                  // sped-up approach until the last 200 m
  const BRAKING = 0.7 * 9.81;       // standard estimate for a dry road
  const STOP_M = Math.round(SPEED ** 2 / (2 * BRAKING)); // about 36 m
  const VISIBLE_M = 85;             // where the headlights start to pick out the deer (demo assumption)

  const $ = (id) => document.getElementById(id);
  const canvas = $('scene'), ctx = canvas.getContext('2d');
  const button = $('go'), slider = $('distance'), reading = $('reading'), status = $('status');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let state = 'idle';               // idle, driving or braking
  let metres = 320, speed = 0, travelled = 0, brakedAt = null;
  let mode = 'light', visible = false, frame = 0, last = 0, W = 0, H = 0;

  const stage = () => metres <= CRITICAL_M ? 'critical' : metres <= ADVISORY_M ? 'advisory' : 'clear';
  const alertOn = () => mode !== 'none' && stage() !== 'clear';

  // Scenery: fixed pseudo-random trees that repeat every LOOP metres.
  const LOOP = 180;
  const rand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const trees = Array.from({ length: 110 }, (_, i) => ({
    z: rand(i + 1) * LOOP, side: i % 2 ? 1 : -1, x: 6.5 + rand(i + 300) * 16, h: 5 + rand(i + 600) * 5,
  }));

  function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

  function drawDeer(x, y, h, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(h, h);
    ctx.globalAlpha = light;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ellipse(0, 0, .5, .05);
    ctx.fillStyle = '#7d573b';
    for (const [lx, w] of [[-.3, .05], [-.2, .045], [.2, .045], [.29, .05]]) ctx.fillRect(lx, -.5, w, .5);
    ctx.fillStyle = '#b07f55';
    ellipse(0, -.58, .38, .17);
    ctx.beginPath(); ctx.moveTo(.18, -.66); ctx.quadraticCurveTo(.32, -.78, .36, -1.02); ctx.lineTo(.48, -.98); ctx.quadraticCurveTo(.46, -.7, .36, -.5); ctx.fill();
    ctx.beginPath(); ctx.ellipse(.46, -1.03, .13, .07, .25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(.33, -1.12, .035, .08, -.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8d2b4';
    ellipse(-.02, -.45, .26, .035);
    for (let i = 0; i < 9; i++) ellipse(-.27 + i * .06, -.66 + (i % 3) * .06, .013, .013);
    ctx.strokeStyle = '#d9c3a0'; ctx.lineWidth = .022; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(.38, -1.08); ctx.quadraticCurveTo(.26, -1.3, .36, -1.5); ctx.moveTo(.32, -1.27); ctx.lineTo(.44, -1.36);
    ctx.moveTo(.42, -1.09); ctx.quadraticCurveTo(.42, -1.3, .54, -1.46); ctx.stroke();
    ctx.restore();
    // Eye shine shows before the body does.
    const ex = x + .47 * h, ey = y - 1.05 * h, r = Math.max(1.3, h * .018);
    ctx.globalAlpha = Math.min(1, light * 1.6);
    ctx.fillStyle = '#f4ffe9';
    ellipse(ex, ey, r, r);
    ctx.globalAlpha = 1;
  }

  function lightLevel(now) {        // same shapes as the ESP32 code, 0 to 1
    if (calm.matches) return .85;
    const t = now / 1000;
    if (stage() === 'critical') return .63 + .37 * (Math.sin(t * 4 * Math.PI) + 1) / 2;
    return .45 + .55 * (Math.exp(Math.sin(t * Math.PI)) - .368) / 2.35;
  }

  function draw(now) {
    const cx = W / 2, horizon = H * .4, dash = H * .82, f = H * 1.6, cam = 1.2;
    const X = (x, z) => cx + x * f / z, Y = (z) => horizon + cam * f / z;
    const near = cam * f / (H - horizon);
    ctx.globalAlpha = 1;

    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#17122c'); sky.addColorStop(.55, '#3d2d58'); sky.addColorStop(1, '#94628c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon + 1);
    ctx.fillStyle = '#e9e2f0';
    for (let i = 0; i < 40; i++) { ctx.globalAlpha = .25 + rand(i) * .5; ctx.fillRect(rand(i + 40) * W, rand(i + 80) * horizon * .55, 1.4, 1.4); }
    ctx.globalAlpha = 1;
    ellipse(W * .78, H * .13, H * .035, H * .035);

    for (const [base, amp, colour, k] of [[.07, .05, '#5d4270', 2.1], [.035, .035, '#3a2b52', 3.7]]) {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(0, horizon + 1);
      for (let i = 0; i <= 40; i++) ctx.lineTo(W * i / 40, horizon - H * (base + amp * Math.sin(i / 40 * k * 3 + k)));
      ctx.lineTo(W, horizon + 1); ctx.fill();
    }

    // Ground, road and headlights
    ctx.fillStyle = '#1a1530'; ctx.fillRect(0, horizon, W, H - horizon);
    const quad = (x1, x2, z1, z2) => { ctx.beginPath(); ctx.moveTo(X(x1, z1), Y(z1)); ctx.lineTo(X(x2, z1), Y(z1)); ctx.lineTo(X(x2, z2), Y(z2)); ctx.lineTo(X(x1, z2), Y(z2)); ctx.fill(); };
    ctx.fillStyle = '#2b2542'; quad(-3.6, 3.6, near, 400);
    const beam = ctx.createLinearGradient(0, horizon, 0, H);
    beam.addColorStop(0, 'rgba(255,240,205,0)'); beam.addColorStop(.12, 'rgba(255,240,205,.10)'); beam.addColorStop(.45, 'rgba(255,240,205,.34)'); beam.addColorStop(1, 'rgba(255,240,205,.16)');
    ctx.fillStyle = beam; quad(-4.6, 4.6, near, 90);
    ctx.fillStyle = 'rgba(240,235,225,.75)';
    quad(-3.35, -3.2, near, 160); quad(3.2, 3.35, near, 160);
    for (let z = 9 - travelled % 9; z < 150; z += 9) if (z + 3 > near) quad(-.08, .08, Math.max(z, near), z + 3);

    // Trees and the deer, far to near
    const items = trees.map((t) => ({ ...t, z: ((t.z - travelled) % LOOP + LOOP) % LOOP + 3 }));
    const deerZ = Math.max(metres, 7);
    if (metres < VISIBLE_M) items.push({ deer: true, z: deerZ });
    items.sort((a, b) => b.z - a.z);
    for (const t of items) {
      if (t.deer) { drawDeer(X(.7, t.z), Y(t.z), 1.15 * f / t.z, Math.min(1, .3 + (VISIBLE_M - metres) / 45)); continue; }
      const x = X(t.side * t.x, t.z), y = Y(t.z), h = t.h * f / t.z;
      if (x < -h || x > W + h) continue;
      const depth = Math.min(1, t.z / 130);
      ctx.fillStyle = `rgb(${26 + depth * 34},${20 + depth * 24},${42 + depth * 44})`;
      ctx.fillRect(x - h * .025, y - h * .5, h * .05, h * .5);
      ellipse(x, y - h * .68, h * .26, h * .28);
      ellipse(x - h * .17, y - h * .52, h * .18, h * .17);
      ellipse(x + h * .18, y - h * .55, h * .19, h * .18);
    }

    // Light strip reflecting on the lower windshield
    const lit = mode === 'light' && alertOn(), level = lit ? lightLevel(now) : 0;
    const rgb = stage() === 'critical' ? '226,72,60' : '242,160,61';
    if (lit) {
      const glow = ctx.createLinearGradient(0, dash, 0, H * .52);
      glow.addColorStop(0, `rgba(${rgb},${.62 * level})`); glow.addColorStop(.35, `rgba(${rgb},${.22 * level})`); glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow; ctx.fillRect(0, H * .52, W, dash - H * .52 + H * .04);
    }

    // Dashboard, strip, wheel and speed
    const lip = (x) => dash + H * .035 * ((x - cx) / cx) ** 2;
    ctx.fillStyle = '#0d0a1a'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, lip(0));
    ctx.quadraticCurveTo(cx, dash - H * .035, W, lip(W)); ctx.lineTo(W, H); ctx.fill();
    const span = W * .84, gap = span / 16;
    for (let i = 0; i < 16; i++) {
      const x = cx - span / 2 + gap * i + gap * .12;
      ctx.fillStyle = lit ? `rgba(${rgb},${level})` : '#2a2440';
      ctx.fillRect(x, lip(x + gap * .4) + H * .012, gap * .76, Math.max(4, H * .014));
    }
    ctx.strokeStyle = '#231d38'; ctx.lineWidth = H * .035;
    ctx.beginPath(); ctx.arc(cx, H * 1.2, H * .3, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#cfc6dd'; ctx.textAlign = 'center';
    ctx.font = `600 ${Math.max(14, H * .034)}px "Hanken Grotesk", sans-serif`;
    ctx.fillText(`${Math.round((state === 'idle' ? SPEED : speed) * 3.6)} km/h`, cx, H * .985);

    // Phone on its mount
    if (mode !== 'none') {
      const pw = Math.max(62, H * .15), ph = pw * 1.55, px = Math.max(12, cx - W * .36), py = H - ph * .92, on = alertOn();
      ctx.fillStyle = '#05040b'; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, pw * .13); ctx.fill();
      ctx.fillStyle = on ? (stage() === 'critical' ? '#e2483c' : '#f2a03d') : '#241d3a';
      ctx.beginPath(); ctx.roundRect(px + 4, py + 4, pw - 8, ph - 8, pw * .1); ctx.fill();
      ctx.fillStyle = on ? '#1e1931' : '#8f86a5';
      ctx.font = `600 ${pw * .165}px "Hanken Grotesk", sans-serif`;
      const words = on ? (stage() === 'critical' ? ['Slow', 'down'] : ['Animals', 'ahead']) : ['Route', 'clear'];
      ctx.fillText(words[0], px + pw / 2, py + ph * .42); ctx.fillText(words[1], px + pw / 2, py + ph * .55);
    }
  }

  function describe() {
    const words = { clear: 'no warning', advisory: 'amber, ease off', critical: 'red, slow down' };
    reading.textContent = state === 'idle' ? `${Math.round(metres)} m: ${mode === 'none' ? 'no warning' : words[stage()]}` : 'eyes on the road';
    slider.disabled = state !== 'idle';
    for (const r of document.getElementsByName('mode')) r.disabled = state !== 'idle';
    button.textContent = state === 'idle' ? (brakedAt === null ? 'Start driving' : 'Drive again') : state === 'driving' ? 'Brake' : 'Braking';
    button.classList.toggle('brake', state !== 'idle');
  }

  function finish(message, record) {
    state = 'idle';
    if (record) {
      const row = document.querySelector(`#runs [data-mode="${mode}"]`);
      row.querySelector('i').style.width = `${Math.min(100, brakedAt / ADVISORY_M * 100)}%`;
      row.querySelector('b').textContent = brakedAt ? `${brakedAt} m before the crossing` : 'Did not brake';
    }
    slider.value = metres;
    status.textContent = message;
    describe();
  }

  function start() {
    state = 'driving'; speed = SPEED; brakedAt = null;
    metres = 760 + Math.random() * 240;
    status.textContent = 'Press Brake, or tap the scene, when you know an animal is ahead.';
    describe(); wake();
    $('drive').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  }

  function brake() {
    if (state !== 'driving') return;
    brakedAt = Math.round(metres);
    if (metres > (mode === 'none' ? VISIBLE_M : ADVISORY_M)) {
      finish('That was early: there was nothing to react to yet. Try again.', false);
      return;
    }
    state = 'braking';
    describe();
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(.25, (now - last) / 1000 || 0);
    last = now;
    if (state === 'driving') {
      travelled += SPEED * dt;
      metres -= (metres > 200 ? FAST : SPEED) * dt;
      if (metres <= 0) { metres = 0; brakedAt = 0; finish(`You reached the deer without braking. ${mode === 'none' ? 'Now try it with a warning.' : 'Try again.'}`, true); }
    } else if (state === 'braking') {
      speed = Math.max(0, speed - BRAKING * dt);
      travelled += speed * dt;
      metres = Math.max(0, metres - speed * dt);
      if (speed === 0 || metres === 0) {
        const spare = brakedAt - STOP_M;
        finish(spare > 0
          ? `You braked ${brakedAt} m before the crossing and stopped with about ${spare} m to spare.`
          : `You braked ${brakedAt} m before the crossing. At 80 km/h you needed about ${STOP_M} m.`, true);
      }
    }
    draw(now);
    if (visible && (state !== 'idle' || (mode === 'light' && alertOn() && !calm.matches))) wake();
  }

  function wake() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  // Brake on press, not release, so the reaction is measured fairly.
  let pressedAt = 0;
  const press = () => { if (state === 'driving') { pressedAt = performance.now(); brake(); wake(); } };
  button.addEventListener('pointerdown', press);
  canvas.addEventListener('pointerdown', press);
  button.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(); });
  button.addEventListener('click', () => { if (state === 'idle' && performance.now() - pressedAt > 600) start(); });

  slider.addEventListener('input', () => { metres = Number(slider.value); describe(); wake(); });
  for (const r of document.getElementsByName('mode')) r.addEventListener('change', () => { mode = r.value; describe(); wake(); });

  const sizer = new ResizeObserver(() => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  });
  sizer.observe(canvas);

  // Pause when the scene is off screen; end a run if the visitor scrolls away.
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
    else if (state !== 'idle') { metres = 320; finish('Drive stopped. Start again when you are ready.', false); }
  });
  watcher.observe($('drive'));

  mode = document.querySelector('[name="mode"]:checked').value; // browsers may restore an earlier choice
  metres = Number(slider.value);
  describe();
}
