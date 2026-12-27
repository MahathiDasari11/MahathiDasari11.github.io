// The candy machine. Scrolling a .drop section tumbles the candies, turns the handle,
// and rolls one candy out. Then its section fades in and stays while you keep scrolling.
// Colours come from style.css; the word on each candy comes from data-label in index.html.
{
  const root = document.documentElement;
  const canvas = document.getElementById('machine');
  const drops = [...document.querySelectorAll('.drop')].map((el) => ({
    el, stage: el.querySelector('.stage'), say: el.querySelector('.say'), open: el.querySelector('.open'), landing: el.querySelector('.landing'),
    label: el.dataset.label, colour: el.dataset.colour, p: 0, g: 0, on: false, seen: false,
  }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const glide = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };   // like step, with an even softer start and stop
  const mix = (a, b, t) => a + (b - a) * t;

  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) {
    // No 3D on this device: show a still picture and let the page scroll normally
    root.classList.add('calm', 'flat'); canvas.remove();
    for (const s of drops) s.say.querySelector('.turn').addEventListener('click', () => s.open.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }));
  }
  if (renderer) build();

  function build() {
    // ---------- Scene and light ----------
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const night = new THREE.Color(css('--scene'));
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(night, 11, 24);
    const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);

    // A little photo studio, used only for reflections
    const studio = new THREE.Scene();
    studio.background = new THREE.Color('#4a4262');
    const panel = (w, h, x, y, z, power) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * .97), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
    };
    panel(4, 6, -6, 4, 4, 5); panel(2, 7, 7, 2, 2, 2.4); panel(7, 3, 0, 8, 0, 3); panel(3, 3, 2, 3, -7, 1.5);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const sky = new THREE.HemisphereLight('#ffffff', css('--table'), 1.2); scene.add(sky);
    scene.environment = pmrem.fromScene(studio, .02).texture;

    const sun = new THREE.DirectionalLight('#ffffff', 2.7);
    sun.position.set(-4, 8.5, 6); sun.target.position.set(0, 1, 1);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -4, near: 1, far: 22 });
    scene.add(sun, sun.target);

    const table = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: css('--table'), roughness: .75, envMapIntensity: .25 }));
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);

    // ---------- The machine ----------
    const R = 1.32, GLOBE_Y = 3.02, r = .215;    // globe radius, globe centre, candy radius
    const machine = new THREE.Group(); scene.add(machine);
    const plastic = new THREE.MeshPhysicalMaterial({ color: css('--machine'), roughness: .32, clearcoat: .8, clearcoatRoughness: .18, envMapIntensity: .55 });
    const trim = new THREE.MeshPhysicalMaterial({ color: css('--machine-trim'), roughness: .3, clearcoat: .8, clearcoatRoughness: .15, envMapIntensity: .55 });
    const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--night')).multiplyScalar(.5), roughness: 1, envMapIntensity: 0 });
    const add = (geo, mat, x = 0, y = 0, z = 0, parent = machine) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    };
    // Turn a list of [radius, height] corners into a lathe with softened edges
    const lathe = (pts, soft = .045) => {
      const path = new THREE.Path(); path.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]].map((q) => new THREE.Vector2(...q));
        const u = b.clone().add(a.clone().sub(b).setLength(Math.min(soft, a.distanceTo(b) / 2)));
        const v = b.clone().add(c.clone().sub(b).setLength(Math.min(soft, c.distanceTo(b) / 2)));
        path.lineTo(u.x, u.y); path.quadraticCurveTo(b.x, b.y, v.x, v.y);
      }
      path.lineTo(...pts[pts.length - 1]);
      return new THREE.LatheGeometry(path.getPoints(8), 72);
    };
    add(lathe([[0, 0], [1.36, 0], [1.36, .14], [1.24, .2], [1.2, .32], [1.1, .38], [1.02, 1.5], [1.1, 1.54], [1.1, 1.66], [.98, 1.72], [.98, 1.84], [.86, 1.9], [.84, 2.02], [.6, 2.02]]), plastic);
    const cap = GLOBE_Y + R;
    add(lathe([[.66, cap - .2], [.74, cap - .2], [.74, cap - .06], [.64, cap + .04], [.3, cap + .13], [0, cap + .15]]), plastic);
    add(lathe([[0, cap + .1], [.17, cap + .12], [.15, cap + .2], [.24, cap + .27], [.2, cap + .38], [0, cap + .41]]), trim);

    // Front plate and handle
    const round = (w, h, c) => {
      const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
      s.moveTo(x + c, y); s.lineTo(x + w - c, y); s.quadraticCurveTo(x + w, y, x + w, y + c); s.lineTo(x + w, y + h - c); s.quadraticCurveTo(x + w, y + h, x + w - c, y + h);
      s.lineTo(x + c, y + h); s.quadraticCurveTo(x, y + h, x, y + h - c); s.lineTo(x, y + c); s.quadraticCurveTo(x, y, x + c, y); return s;
    };
    const solid = (shape, depth, bevel = .03) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
    add(solid(round(.98, .56, .1), .3), plastic, 0, 1.22, .82);
    const handle = new THREE.Group(); handle.position.set(0, 1.22, 1.16); machine.add(handle);
    const disc = add(new THREE.CylinderGeometry(.23, .25, .08, 40), trim, 0, 0, .03, handle); disc.rotation.x = Math.PI / 2;
    add(solid(round(.15, .56, .07), .11, .025), trim, 0, 0, .07, handle);

    // Chute: an arch with a dark opening and a small lip
    const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.absarc(0, h, w, 0, Math.PI); s.lineTo(-w, 0); return s; };
    const archway = arch(.42, .42); archway.holes.push(arch(.3, .4));
    add(solid(archway, .42, .025), plastic, 0, .1, .92);
    add(new THREE.ShapeGeometry(arch(.31, .4), 20), dark, 0, .11, 1.1).castShadow = false;
    const tongue = new THREE.Shape(); tongue.moveTo(-.4, 0); tongue.lineTo(.4, 0); tongue.absarc(0, 0, .4, 0, Math.PI, true);
    const lip = add(solid(tongue, .06, .02), plastic.clone(), 0, .13, 1.36);
    lip.rotation.x = -Math.PI / 2; lip.scale.y = .75;       // lies flat, rounded end towards you
    lip.material.side = THREE.DoubleSide;

    // Glass: a faint rim you can see through, plus reflections added on top
    const globe = new THREE.SphereGeometry(R, 64, 48);
    const rim = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color(css('--glass')) } },
      vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform vec3 tint;varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(tint,.05+.6*pow(f,3.2));}',
    });
    const glass = add(globe, rim, 0, GLOBE_Y); glass.renderOrder = 3;
    const shine = add(globe, new THREE.MeshStandardMaterial({ color: '#000', roughness: .04, envMapIntensity: .9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, GLOBE_Y); shine.renderOrder = 4;
    glass.castShadow = glass.receiveShadow = shine.castShadow = shine.receiveShadow = false;

    // ---------- Textures drawn in the site's own typeface ----------
    const paint = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const flower = (g, x, y, s, petal, eye) => {
      g.fillStyle = petal;
      for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; g.beginPath(); g.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * .72, 0, 7); g.fill(); }
      g.fillStyle = eye; g.beginPath(); g.arc(x, y, s * .55, 0, 7); g.fill();
    };
    const sticker = () => paint(1024, 460, (g, w, h) => {
      g.fillStyle = css('--machine'); g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 210); g.fill();
      g.fillStyle = '#f9f4f6'; g.beginPath(); g.roundRect(38, 38, w - 76, h - 76, 184); g.fill();
      g.fillStyle = css('--plum'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `150px ${css('--serif')}`;
      const fits = Math.min(1, 800 / g.measureText(canvas.dataset.name).width);     // long names get smaller
      g.font = `${150 * fits}px ${css('--serif')}`;
      g.fillText(canvas.dataset.name, w / 2, h / 2 + 6);
      const a = css('--candy-art'), b = css('--candy-projects');
      flower(g, 250, 98, 20, a, b); flower(g, 790, 362, 20, a, b); flower(g, 722, 378, 13, b, a); flower(g, 316, 88, 12, b, a);
    });
    const w = 1.02, hgt = w * 460 / 1024 / R;   // sticker size, as angles on the globe
    const patch = new THREE.SphereGeometry(R + .012, 40, 20, Math.PI / 2 - w / 2 / R * 1.3, w / R * 1.3, Math.PI / 2 - hgt * .65 - .12, hgt * 1.3);
    const badge = add(patch, new THREE.MeshStandardMaterial({ transparent: true, roughness: .5, envMapIntensity: .4 }), 0, GLOBE_Y);
    badge.castShadow = false; badge.renderOrder = 5;

    // Candies carry a pale band so that you can see them roll
    const pale = '#fbf6f8';
    const candySkin = (colour, word) => paint(1024, 512, (g, W, H) => {
      const c = css(colour); g.fillStyle = c; g.fillRect(0, 0, W, H);
      g.fillStyle = c.toLowerCase() === css('--candy-extra-1').toLowerCase() ? css('--candy-about') : pale;
      if (!word) { g.fillRect(0, H * .455, W, H * .09); return; }
      g.fillRect(0, H * .32, W, H * .36);
      g.fillStyle = css('--night'); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${word.length > 7 ? 74 : 88}px ${css('--serif')}`;
      g.fillText(word, W * .25, H / 2 + 4); g.fillText(word, W * .75, H / 2 + 4);
    });
    const gloss = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: .3, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .6 });

    // ---------- Candies in the globe: simple ball physics ----------
    const ball = new THREE.SphereGeometry(r, 28, 20);
    const names = [...drops.map((s) => s.colour), '--candy-extra-1'];
    const skins = names.map((n) => gloss(null));
    const COUNT = 40, IN = R - r - .02, FLOOR = -.98;
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const candies = Array.from({ length: COUNT }, (_, i) => {
      const mesh = add(ball, skins[i % 5], 0, 0, 0);
      const pos = new THREE.Vector3(rnd() - .5, rnd() * 1.4 - .6, rnd() - .5);
      mesh.quaternion.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
      return { mesh, pos, vel: new THREE.Vector3(), size: 1, want: 1 };
    });
    const d = new THREE.Vector3(), axis = new THREE.Vector3(), turn = new THREE.Quaternion();
    let stir = 0, spin = 1, moving = 1, spare = 0;
    const TICK = 1 / 120;
    function shake(dt) {
      spare = Math.min(spare + dt, TICK * 5);        // steady steps, whatever the screen's refresh rate
      const n = Math.floor(spare / TICK), h = TICK; spare -= n * TICK;
      if (!n) return;
      dt = n * TICK;
      for (let s = 0; s < n; s++) {
        for (const c of candies) {
          c.vel.y -= 9 * h;
          if (stir > .01) {                      // the handle pushes the pile round and up
            const low = clamp(.5 - c.pos.y);
            c.vel.x += (-c.pos.z * 9 * spin + (rnd() - .5) * 16) * stir * h;
            c.vel.z += (c.pos.x * 9 * spin + (rnd() - .5) * 16) * stir * h;
            c.vel.y += (6 + rnd() * 22) * low * stir * h;
          }
          c.vel.multiplyScalar(1 - .9 * h);
          c.pos.addScaledVector(c.vel, h);
        }
        for (let k = 0; k < 3; k++) {
          for (let i = 0; i < COUNT; i++) for (let j = i + 1; j < COUNT; j++) {
            const a = candies[i], b = candies[j]; if (a.size < .05 || b.size < .05) continue;
            d.subVectors(b.pos, a.pos); const L = d.length(), gap = r * (a.size + b.size) - L;
            if (gap <= 0 || !L) continue;
            d.divideScalar(L);
            a.pos.addScaledVector(d, -gap * .5); b.pos.addScaledVector(d, gap * .5);
            const hit = (b.vel.x - a.vel.x) * d.x + (b.vel.y - a.vel.y) * d.y + (b.vel.z - a.vel.z) * d.z;
            if (hit < 0) { a.vel.addScaledVector(d, hit * .62); b.vel.addScaledVector(d, -hit * .62); }
          }
          for (const c of candies) {
            const L = c.pos.length();
            if (L > IN) { d.copy(c.pos).divideScalar(L); c.pos.copy(d).multiplyScalar(IN); const o = c.vel.dot(d); if (o > 0) c.vel.addScaledVector(d, -1.3 * o); c.vel.multiplyScalar(.995); }
            if (c.pos.y < FLOOR + r) { c.pos.y = FLOOR + r; if (c.vel.y < 0) c.vel.y *= -.2; c.vel.x *= .98; c.vel.z *= .98; }
          }
        }
      }
      moving = 0;
      for (const c of candies) {
        const v = c.vel.length(); moving = Math.max(moving, v);
        if (v > .06) { axis.set(c.vel.z, c.vel.y * .2, -c.vel.x).normalize(); c.mesh.quaternion.premultiply(turn.setFromAxisAngle(axis, v * dt / r)); }
        else if (stir < .01) c.vel.multiplyScalar(.8);
        c.mesh.position.set(c.pos.x, c.pos.y + GLOBE_Y, c.pos.z);
        if (c.size !== c.want) { c.size += clamp(c.want - c.size, -dt * 5, dt * 5); moving = Math.max(moving, .1); }
        c.mesh.visible = c.size > 0; c.mesh.scale.setScalar(Math.max(.001, c.size));
      }
    }
    for (let i = 0; i < 200; i++) { stir = i < 40 ? .8 : 0; shake(1 / 60); }
    candies.forEach((c) => c.vel.set(0, 0, 0));

    const white = new THREE.Color('#fff');
    // ---------- The wall: big candies drawn in dots, like a stippled ink drawing ----------
    // The first page has the deep wall; the later stops have a light one. They change places while a page covers the machine.
    const looks = [{ scene: '--scene', table: '--table', dots: '--glass' }, { scene: '--stop', table: '--stop-table', dots: '--plum' }];
    let wall = null, wallShape = 0;
    function mixPaint(look) { look.wall = new THREE.Color(css(look.scene)); look.top = new THREE.Color(css(look.table)); }
    function decorate(index) {
      const look = looks[index > 0 ? 1 : 0]; if (scene.background === look.paper) return;
      scene.background = look.paper; scene.fog.color.copy(look.wall); table.material.color.copy(look.top); sky.groundColor.copy(look.top).lerp(white, .5);
    }
    function paintWall(shape, look) {                // shape = width / height of the window
      const c = document.createElement('canvas'), h = c.height = shape > 1 ? 1000 : 1500, w = c.width = Math.round(h * Math.min(2.6, Math.max(.4, shape)));
      const g = c.getContext('2d'), base = look.wall.getStyle(), dots = look.wall.clone().lerp(new THREE.Color(css(look.dots)), .2).getStyle();
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const u = Math.min(w, h), balls = shape > 1
        ? [[w * .49, h * .3, u * .25], [w * .985, h * .3, u * .25], [w * .03, h * .13, u * .17], [w * .29, h * .1, u * .075]]
        : [[w * .97, h * .23, u * .3], [w * .02, h * .43, u * .24], [w * .97, h * .55, u * .17]];
      const taken = new Uint8Array(w * h);
      let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;   // the same wall every time
      g.fillStyle = dots; g.beginPath();
      for (const [cx, cy, r] of balls) for (let i = r * r * .5 | 0; i--;) {
        const a = rnd() * 2 - 1, b = rnd() * 2 - 1, q = a * a + b * b; if (q >= 1) continue;
        const x = cx + a * r | 0, y = cy + b * r | 0; if (x < 0 || y < 0 || x >= w || y >= h || taken[y * w + x]) continue;
        const z = Math.sqrt(1 - q), light = Math.min(1, Math.max(0, -.5 * a - .6 * b + .62 * z));
        const band = Math.abs((b * .94 + a * .32) * .94 + z * .34 - .18);
        if (Math.abs(band - .34) < .025) continue;
        const tone = band < .34 ? .12 + .85 * light : .05 + .4 * light, gap = Math.round(4 + 13 * (1 - tone) ** 1.6);
        for (let v = Math.max(0, y - gap); v <= Math.min(h - 1, y + gap); v++) {
          const s = Math.sqrt(gap * gap - (v - y) ** 2) | 0; taken.fill(1, v * w + Math.max(0, x - s), v * w + Math.min(w - 1, x + s) + 1);
        }
        const d = 1 + 1.1 * tone; g.moveTo(x + d, y); g.arc(x, y, d, 0, 7);
      }
      g.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    }
    function hangWall() {                        // redraw only when the window changes shape a lot, otherwise crop
      const shape = W / H;
      if (!wall || shape / wallShape > 1.2 || wallShape / shape > 1.2) {
        for (const look of looks) { if (look.paper) look.paper.dispose(); mixPaint(look); look.paper = paintWall(shape, look); renderer.initTexture(look.paper); }
        wall = looks[0].paper; wallShape = wall.image.width / wall.image.height; scene.background = null; decorate(shown);
      }
      const k = shape / wallShape;
      for (const { paper } of looks) { paper.repeat.set(Math.min(1, k), Math.min(1, 1 / k)); paper.offset.set((1 - paper.repeat.x) / 2, 1 - paper.repeat.y); }
    }

    // ---------- The candy that comes out: two shells that open ----------
    const hero = new THREE.Group(); scene.add(hero);
    const inside = new THREE.MeshStandardMaterial({ side: THREE.BackSide, roughness: .6, envMapIntensity: .4 });
    const shell = (top, parent, lining) => {
      const g = new THREE.SphereGeometry(r, 56, 28, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2);
      const uv = g.attributes.uv;                // each half shows its own half of the skin
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 2 + (top ? .5 : 0));
      const m = new THREE.Mesh(g, gloss(null)); m.castShadow = true;
      m.add(new THREE.Mesh(g, lining)); parent.add(m); return m;
    };
    const lid = shell(true, hero, inside), cup = shell(false, hero, inside);
    // The candies you have already opened. They close again and rest beside the machine.
    const BIG = 1.5;                             // a little larger than in the globe, so the names can be read
    const kept = drops.slice(0, -1).map(() => {
      const body = new THREE.Group(), lining = inside.clone(); scene.add(body); body.visible = false;
      return { body, lining, lid: shell(true, body, lining), cup: shell(false, body, lining), spot: new THREE.Vector3() };
    });
    let words = [], insides = [];
    function dress() {                           // (re)draw everything that uses type or colour
      wall = null; refit = true; rim.uniforms.tint.value.set(css('--glass'));
      for (const m of [plastic, lip.material]) m.color.set(css('--machine'));
      trim.color.set(css('--machine-trim'));
      dark.color.set(css('--night')).multiplyScalar(.5);
      badge.material.map = sticker(); badge.material.needsUpdate = true;
      names.forEach((n, i) => { skins[i].map = candySkin(n); skins[i].needsUpdate = true; });
      words = drops.map((s) => candySkin(s.colour, s.label));
      insides = drops.map((s) => new THREE.Color(getComputedStyle(s.open).getPropertyValue('--fill').trim()).lerp(white, .35));
      kept.forEach((k, i) => { for (const m of [k.lid, k.cup]) { m.material.map = words[i]; m.material.needsUpdate = true; } k.lining.color.copy(insides[i]); });
      drops.forEach((s) => { s.ink = null; });
      dirty = true;
    }
    function wear(index) { for (const s of [lid, cup]) s.material.map = words[index]; inside.color.copy(insides[index]); }
    // Draw every candy once out of sight, so nothing has to load in the middle of a scroll
    function warmUp() {
      hero.visible = true; for (const k of kept) k.body.visible = true;
      for (const m of [lid, cup]) { m.material.map = words[0]; m.material.needsUpdate = true; }
      words.forEach((t, i) => { renderer.initTexture(t); wear(i); renderer.render(scene, camera); });
      hero.visible = false; for (const k of kept) k.body.visible = false; dirty = true;
    }

    // ---------- Fit the camera to the window ----------
    let shown = null;                            // the section drawn last
    let spot = .77;   // where the machine stands on a wide screen: 0 is the left edge, 1 the right
    let W = 0, H = 0, wide = true, dirty = true, sharp = 2, slow = .016, refit = true, view = 1;
    const finish = new THREE.Vector3();          // where the candy stops: in the middle, close to you
    function fit() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (cw === W && ch === H && !refit) return;
      refit = false;
      W = cw; H = ch; wide = W > 860; spot = W < 1100 ? .74 : .77;   // a little less far on narrow windows, so the handle's label fits
      sharp = Math.min(sharp, devicePixelRatio || 1, wide ? 1.75 : 2);
      renderer.setPixelRatio(sharp);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      // Wide: machine on the right. Narrow: machine under the words.
      const lastWord = drops[0].say.lastElementChild, top = (lastWord.getBoundingClientRect().bottom - drops[0].stage.getBoundingClientRect().top + 8) / H;
      const tall = wide ? Math.max(5.7, 3.1 * H / (W * .5)) : Math.max(4.75 / Math.max(.3, .95 - top), 3 * H / W);
      const middle = wide ? 2.47 : 4.75 - tall * (.5 - top), dist = tall / 2 / Math.tan(Math.PI / 12);
      camera.position.set(0, middle + .8, dist);
      camera.lookAt(0, middle, 0);
      scene.fog.near = dist - 1; scene.fog.far = dist + 13;
      camera.setViewOffset(W, H, wide ? -W * (spot - .5) : 0, 0, W, H);
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      placeKnobs();
      // Where the opened candies rest: in a row on the left, or either side of the machine when there is no room
      const unit = H / tall, room = (wide ? W * spot : W / 2) / unit, y0 = r * BIG;
      const spots = room > 3.3 ? [[-1.75, .75], [-2.45, .6], [-3.1, .8]] : [[-1.42, 1.3], [1.42, 1.3], [-.82, 1.95]];
      kept.forEach((k, i) => k.spot.set(spots[i][0], y0, spots[i][1]));
      finish.set(0, 0, .5).unproject(camera).sub(camera.position).normalize().multiplyScalar(2.6 * Math.max(1, .62 * H / W)).add(camera.position);
      hangWall();
      dirty = true;
    }

    // Where each section sits on the page. Read once per layout change, not on every frame.
    function measure() {
      view = innerHeight;
      for (const d of drops) {
        d.top = d.el.getBoundingClientRect().top + scrollY; d.height = d.el.offsetHeight;
        d.len = Math.max(1, still ? d.height - d.stage.offsetHeight : d.landing.offsetTop);   // the wait and the candy's roll, without the reading time after them
        d.wait = still ? 0 : parseFloat(getComputedStyle(d.el, '::before').height) || 0;       // how long the machine waits for someone to turn the handle
      }
      dirty = true;
    }
    const target = (d, y) => still ? 0 : clamp((y - d.top - d.wait) / (d.len - d.wait));

    // ---------- One frame of the story, for p from 0 to 1 ----------
    const at = new THREE.Vector3(), front = new THREE.Quaternion(), facing = new THREE.Quaternion(), roll = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), m4 = new THREE.Matrix4();
    const OUT = .72, LIP = 1.62, STOP = 2.5;      // chute, edge of the lip, end of the roll
    const LIP_Y = .24 + r;
    const height = (z) => mix(LIP_Y, r, step(0, .6, z - LIP));      // rests on the lip, then rolls softly down to the table
    let nudge = 0, hand = 1;                     // a small wiggle that invites a turn; hand: 1 clockwise, -1 the other way
    // Closing a page plays the opening backwards: the colour clears, the shells shut, and the candy floats down to its place.
    // The steps overlap, so it never stops halfway. The path is worked out as you see it on screen (angle and size),
    // because an even move in 3D looks like a sudden rush when it starts this close to the camera.
    const seenAt = (v) => { at.copy(v).applyMatrix4(camera.matrixWorldInverse); return [at.x / -at.z, at.y / -at.z, 1 / -at.z]; };
    function onView(from, to, u, across) {       // puts `at` part of the way between two such places
      const far = 1 / mix(from[2], to[2], u);
      at.set(mix(from[0], to[0], across) * far, mix(from[1], to[1], u) * far, -far).applyMatrix4(camera.matrixWorld);
    }
    function putBack(index, back) {
      kept.forEach((k, j) => {
        const b = j < index - 1 ? 1 : j === index - 1 ? back : 0;
        k.body.visible = b > 0; if (!b) return;
        const crack = 1 - glide(.03, .5, b), u = glide(.16, .97, b), from = seenAt(finish), to = seenAt(k.spot);
        onView(from, to, u, glide(.16, .9, b));
        k.body.position.copy(at); k.body.scale.setScalar(mix(1, BIG, u));
        m4.lookAt(camera.position, at, camera.up);
        k.body.quaternion.setFromRotationMatrix(m4).multiply(roll.setFromAxisAngle(X, glide(.26, .97, b) * 2 * Math.PI));   // one full turn on the way, ending with its name to the front
        k.lid.position.y = crack * r * 1.5; k.cup.position.y = -k.lid.position.y;
        k.lid.rotation.x = -crack * .9; k.cup.rotation.x = crack * .9;
      });
    }
    function pose(index, p, g = 0) {             // the 3D part
      decorate(index);
      putBack(index, still ? 1 : drops[index].back);
      handle.rotation.z = -Math.PI * (2 * step(.02, .36, p) * hand + index) + nudge;
      candies.forEach((c, i) => { c.want = i < drops.length && (i < index || (i === index && p > .3)) ? 0 : 1; if (c.want !== c.size) moving = Math.max(moving, .1); });
      hero.visible = p > .34;
      if (!hero.visible) return;
      const k = clamp((p - .34) / .27), z = mix(OUT, STOP, k * k * (2 - k)), rise = glide(.43, .83, p);
      at.set(0, height(z), z);
      if (rise) onView(seenAt(at), seenAt(finish), rise, rise);
      hero.position.copy(at);
      m4.lookAt(camera.position, at, camera.up); front.setFromRotationMatrix(m4);
      facing.identity().slerp(front, rise);
      hero.quaternion.copy(facing).multiply(roll.setFromAxisAngle(X, (z - STOP) / r - (1 - rise) * Math.PI));
      const crack = step(0, .6, g);
      lid.position.y = crack * r * 1.5; cup.position.y = -lid.position.y;
      lid.rotation.x = -crack * .9; cup.rotation.x = crack * .9;
      wear(index);
    }
    // The page part. Opening runs on time, not on the scroll wheel, so a quick scroll can never make it flash:
    // the colour fades in first, then the words. Only opacity changes, which phones can do without repainting.
    const OPEN_AT = .8, CLOSE_AT = .6;           // where the candy has arrived, and how far back one has to scroll to close it
    const ROLLING = [2.4, 1.7];                    // seconds the candy takes at least, on the first page and at the later stops
    const OPENING = 1.1, CLOSING = 1;            // seconds
    function unfold(d, t, real, jumped) {
      d.on = t > CLOSE_AT && (d.on || d.p >= OPEN_AT);
      const to = d.on ? 1 : 0;
      d.g = jumped ? to : d.on ? Math.min(1, d.g + real / OPENING) : Math.max(0, d.g - real / CLOSING);
      d.isOpen = d.g === 1;
    }
    // The end of a page, also on time: once the next stop is almost in place, the last page goes back into its candy
    const BACK = 1.8, UNDO = 1.3;                  // seconds
    function tidy(d, y, way, real, jumped) {
      const away = (d.top - y) / view;
      // the words of the old page fade while it moves up; its colour stays until the candy takes over
      const left = 1 - step(.35, .72, away);
      d.left = jumped ? left : mix(d.left, left, 1 - Math.exp(-real * 9));
      if (Math.abs(d.left - left) < .002) d.left = left;
      if (jumped || away <= .02 || (away < .42 && way > 0)) d.home = away < .42;
      else if (away > .7 || (away > .12 && way < 0)) d.home = false;      // scrolling back up: the candy opens into its page again
      const to = d.home ? 1 : 0;
      if (d === drops[0] || jumped) { d.back = to; d.flow = 0; return; }
      d.flow = mix(d.flow, d.home ? 1 / BACK : -1 / UNDO, 1 - Math.exp(-real * 9));      // turning round halfway slows down first
      d.back = clamp(d.back + d.flow * real);
      if (d.back === to) d.flow = 0;
    }
    const lift = (d) => 1 - glide(0, .32, d.back);   // the colour of the old page, over both sections at once so no edge shows
    function paper(d, p, y) {
      const g = d.g, near = d === drops[0] ? 1 : (1 - step(.04, .3, (d.top - y) / view)) * step(.55, .85, d.back);   // words appear as the machine settles into place
      const next = d.next, words = next ? (1 - next.left) * (1 - step(0, .2, next.back)) : 1, colour = next ? lift(next) : 1;
      const key = `${p.toFixed(4)} ${near.toFixed(3)} ${g} ${d.back} ${d.left} ${words} ${colour}`;
      if (d.ink === key) return;
      d.ink = key;
      const fade = near * (1 - step(.4, .56, p)) * (1 - step(0, .3, g));
      d.say.style.opacity = fade; d.say.style.visibility = fade ? '' : 'hidden';
      // the handle can be turned as soon as the candy is out of the way, and until its own turn is well under way
      const hint = (d === drops[0] ? 1 : step(.4, .62, d.back)) * (1 - step(.14, .26, p)) * (1 - step(.04, .2, (d.top - y) / view));
      d.knob.style.opacity = hint; d.knob.style.visibility = hint || d === held ? '' : 'hidden';
      if (d.cover) d.cover.style.opacity = lift(d);
      if (d.plain) {                             // an ordinary section comes before this stop: it leaves in the same way
        d.plain.style.opacity = d.back ? lift(d) : '';
        for (const part of d.plain.children) part.style.opacity = d.left ? (1 - d.left) * (1 - step(0, .2, d.back)) : '';
      }
      d.tint.style.opacity = step(0, .75, g) * colour;
      d.open.style.opacity = step(.4, 1, g) * words;
      d.open.style.pointerEvents = g > .7 && words > .3 ? '' : 'none';
    }

    // Reading time. However fast someone scrolls, a stop waits until its handle has been in view for a moment, and a page
    // waits until its title has been readable for a moment. The section is pinned there, so the wait itself does not show.
    // One long scroll always ends at the handle; the next scroll, or about two more seconds of it, goes on.
    const LOOK = .6, LONG = 2.2, READ = 1.6;                 // seconds
    function patience(y, leap, real) {
      let most = Infinity;
      for (const d of drops) {
        const top = d.top + d.len, end = d.top + d.height - d.stage.offsetHeight;
        if (d.wait && !d.back) { d.looked = 0; d.used = d.free = false; }                 // seen again from above: it waits again
        if (d.back > .85 && d.top <= y) d.looked += real;
        if (d.looked > LONG || (d.looked > LOOK && calmFor > .2)) d.free = true;
        d.read = d.g > .8 ? d.read + real : d.g ? d.read : 0;
        if (leap || held || lastY > end + 2) continue;
        if (!d.used && d.p < .05 && !d.free && y > d.top) most = Math.min(most, d.top + d.wait * .9);
        else if (y > d.top && d.read < READ && d !== drops[drops.length - 1]) most = Math.min(most, Math.max(top, Math.min(end, top + view * .12)));
      }
      return most;
    }

    // Nobody is left with a candy halfway out: a little after the scrolling stops, it goes on into its page,
    // or, if the handle had hardly turned, back to where the handle can be turned.
    function finishIt(y) {
      if (still || held || touching || riding) return;
      const d = drops.find((s) => { const t = target(s, y); return s.seen && t > .01 && t < .97 && y < s.top + s.len; });
      if (!d) return;
      calmFor = 0;
      if (target(d, y) < (heading < 0 ? .75 : .3)) { d.used = false; glideTo(d.top + d.wait * .9, 700); } else dispense(d);
    }

    // ---------- Scroll ----------
    let held = null;                             // the section whose handle is being turned
    let since = 0, tried = 0, settled = false;
    let last = 0, lastY = scrollY, jump = false, calmFor = 0, heading = 1, touching = false, pace = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      const real = clamp((now - last) / 1000, .001, .12); last = now;
      let y = scrollY;
      const leap = shown === null || jump || Math.abs(y - lastY) > view * 1.2;      // a jump from the menu
      jump = false; calmFor = y === lastY ? calmFor + real : 0;
      if (calmFor > .4) finishIt(y);
      if (!still) { const most = patience(y, leap, real); if (y > most && y > lastY) { y = Math.max(most, Math.min(y, lastY)); goTo(y); } }
      const way = Math.sign(y - lastY); if (way) heading = way;
      pace = mix(pace, Math.abs(y - lastY) / view / real, 1 - Math.exp(-real * 14)); lastY = y;
      fit();
      root.classList.toggle('lit', y > drops[0].top + drops[0].height || drops[0].g > .35);      // the header is light over light pages
      // Each section glides to where the scroll bar is; far off screen it just goes there
      let index = -1;
      drops.forEach((d, i) => {
        const t = target(d, y), seen = d.top < y + view && d.top + d.height > y;
        const past = Math.max(d.top - y, y - d.top - d.height + d.stage.offsetHeight);
        // a soft spring, so the steps of a mouse wheel melt into one movement
        const off = d.p - t;
        if (d === held || leap || !seen || past > view * .5 || (Math.abs(off) < .0004 && Math.abs(d.v) < .002)) { d.p = t; d.v = 0; }
        else {
          const from = d.p, most = real / ROLLING[i ? 1 : 0], pull = (d.v + 13 * off) * real, ease = Math.exp(-13 * real); d.p = clamp(t + (off + pull) * ease); d.v = (d.v - 13 * pull) * ease;
          if (Math.abs(d.p - from) > most) { d.v = Math.sign(d.p - from) * most / real; d.p = from + d.v * real; }      // a quick scroll never makes it rush
        }
        if (!still) { const jumped = leap || !d.seen || !seen || past > view * .5; unfold(d, t, real, jumped); tidy(d, y, way, real, leap && !(d.seen && seen)); }
        if (d.g > .02 && !leap && seen) { if (d.p < OPEN_AT) { d.p = OPEN_AT; d.v = 0; } }      // the candy shuts before it goes back
        d.seen = seen;
        // once a section has fully opened, the machine behind it gets ready for the next one
        // (when scrolling back up, its last candy may still be opening just after it has left the screen)
        const near = seen || (!still && d.back > 0 && d.top > y && d.top < y + view * 2.5);
        if (near && (index < 0 || drops[index].isOpen)) index = i;
      });
      if (!still) for (const d of drops) paper(d, d.p, y);      // after every section has moved, so two neighbours never disagree
      if (index < 0) { shown = -1; return; }
      const d = drops[index];
      if (!still && d.cover && d.back === 0) return;      // the machine is still hidden behind the last page: save the work
      if (!still && pace > .02 && d.p < .62) { stir += (Math.min(1, .3 + pace * .45) - stir) * (1 - Math.exp(-real * 16)); if (way) spin = way; }
      else stir *= Math.exp(-real * 3.2);
      // At every stop, until it has been turned, the handle wiggles every few seconds to show that it moves
      const beat = (now / 1000) % 4, swing = !still && !d.used && !held && d.back > .7 && d.p < .005 && beat < 1.2 ? -.5 * Math.sin(beat / 1.2 * Math.PI) ** 2 : 0;
      if (swing !== nudge) { nudge = swing; dirty = true; d.knob.style.setProperty('--nudge', `${-nudge}rad`); }
      const busy = moving >= .05 || stir >= .01;
      if (!busy && !dirty && index === shown && d.p === d.drawn && d.g === d.drawnG && d.back === d.drawnBack) return;
      if (d.isOpen && !dirty && index === shown) { d.drawn = d.p; d.drawnG = d.g; return; }   // fully covered: nothing to draw
      pose(index, d.p, d.g);
      if (busy || moving >= .05) shake(real);
      // On a slow graphics chip, draw fewer pixels. Changed just before drawing, so it never flashes.
      if (index === shown) slow = mix(slow, real, .05);
      // If that does not help (some screens simply run at 30), it goes back to sharp and stays there.
      if (++since > 45 && slow > .021 && sharp > .75 && !settled) {
        if (tried && slow > tried * .92) { sharp = Math.min(devicePixelRatio || 1, sharp / .8); settled = true; } else { tried = slow; sharp = Math.max(.75, sharp * .8); }
        since = 0; renderer.setPixelRatio(sharp); renderer.setSize(W, H, false);
      }
      renderer.render(scene, camera);
      d.drawn = d.p; d.drawnG = d.g; d.drawnBack = d.back; shown = index; dirty = false;
    }

    // ---------- Handle: turn it by hand, or click the machine or the button ----------
    let ride = 0;
    const goTo = (top) => scrollTo({ top, behavior: 'instant' });
    function dispense(d) {
      if (still) { d.open.scrollIntoView(); return; }
      d.used = true;
      const from = Math.max(scrollY, d.top + d.wait + (d.len - d.wait) * .02), to = d.top + d.len;
      glideTo(to, (d === drops[0] ? 3600 : 2600) * clamp((to - from) / (d.len - d.wait), .25, 1), from);
    }
    let riding = false;
    const stopRide = () => { cancelAnimationFrame(ride); riding = false; };
    function glideTo(to, ms, from = scrollY) {
      stopRide(); riding = true;
      const start = performance.now();
      const go = (now) => {
        const k = clamp((now - start) / ms);
        goTo(mix(from, to, mix(k, k * k * (3 - 2 * k), .5)));      // answers at once, stops gently
        if (k < 1) ride = requestAnimationFrame(go); else riding = false;
      };
      ride = requestAnimationFrame(go);
    }
    // A round grip sits over the 3D handle. Dragging it round moves the page by the same turn, so the handle stays under the finger.
    const tip = new THREE.Vector3();
    function placeKnobs() {
      const onScreen = (x) => { tip.set(x, 1.22, 1.27).project(camera); return [(tip.x + 1) / 2 * W, (1 - tip.y) / 2 * H]; };
      const [x, y] = onScreen(0), size = Math.max(64, 2.3 * (onScreen(.4)[0] - x));
      for (const d of drops) d.knob.style.cssText += `;left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
    }
    const FULL = 2 * Math.PI;
    function grip(d) {
      let angle = 0, turned = 0, travel = 0, px = 0, py = 0;
      const reading = (e) => {
        const b = d.knob.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
        return Math.hypot(x, y) < 6 ? null : Math.atan2(y, x);
      };
      d.knob.addEventListener('pointerdown', (e) => {
        if (still || e.button || d.p > .3) return;
        e.preventDefault();
        held = d; d.used = true; travel = 0; px = e.clientX; py = e.clientY;
        angle = reading(e); turned = hand * step(.02, .36, d.p) * FULL;
        d.knob.setPointerCapture(e.pointerId); d.stage.classList.add('turning');
      });
      d.knob.addEventListener('pointermove', (e) => {
        if (held !== d) return;
        travel += Math.hypot(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY;
        const now = reading(e); if (now === null) return;
        if (angle !== null) turned += Math.atan2(Math.sin(now - angle), Math.cos(now - angle));
        angle = now; hand = turned < 0 ? -1 : 1;
        const part = Math.min(1, Math.abs(turned) / FULL), t = .5 - Math.sin(Math.asin(1 - 2 * part) / 3);   // undoes step()
        goTo(d.top + d.wait + (d.len - d.wait) * (part ? .02 + .34 * t : 0));
        if (part === 1) letGo();
      });
      const letGo = () => {
        if (held !== d) return;
        held = null; d.stage.classList.remove('turning');
        if (travel < 8 || Math.abs(turned) > .35) dispense(d);              // a tap or a real turn: out comes the candy
        else scrollTo({ top: d.top + d.wait, behavior: 'smooth' });                  // only a touch of a turn: it swings back
      };
      d.knob.addEventListener('pointerup', letGo);
      d.knob.addEventListener('pointercancel', letGo);
      d.knob.addEventListener('click', (e) => e.stopPropagation());
    }
    // Long jumps from the menu fade through the colour of the page they lead to, instead of flying past every candy
    const veil = document.createElement('div'); veil.className = 'veil'; document.body.append(veil);
    const colourOf = (el) => {
      const d = drops.find((s) => s.landing === el), part = d ? d.tint : el.closest('.night, .band');
      return part ? getComputedStyle(part).backgroundColor : css('--scene');
    };
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]'), el = link && document.getElementById(link.hash.slice(1));
      if (!el || still || e.ctrlKey || e.metaKey || e.shiftKey || (!drops.some((d) => d.landing === el) && Math.abs(el.getBoundingClientRect().top) < view * 1.6)) return;
      e.preventDefault(); stopRide();
      veil.style.backgroundColor = colourOf(el); veil.classList.add('on');
      setTimeout(() => {
        root.style.scrollBehavior = 'auto'; jump = true;
        if (location.hash === link.hash) el.scrollIntoView(); else location.hash = link.hash;
        const page = drops.find((d) => d.landing === el), part = page ? page.open : el;      // the keyboard goes on from here
        part.tabIndex = -1; part.focus({ preventScroll: true });
        requestAnimationFrame(() => requestAnimationFrame(() => { root.style.scrollBehavior = ''; veil.classList.remove('on'); }));
      }, 480);
    });
    for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, stopRide, { passive: true });
    addEventListener('touchstart', () => { touching = true; }, { passive: true });
    for (const type of ['touchend', 'touchcancel']) addEventListener(type, (e) => { touching = e.touches.length > 0; calmFor = 0; }, { passive: true });
    for (const s of drops) {
      const onMachine = (e) => !still && s.p < .3 && (e.target === s.say || !e.target.closest('.say')) && (wide ? Math.abs(e.clientX - W * spot) < W * .16 : e.clientY > H * .4);
      s.stage.addEventListener('pointermove', (e) => {
        const on = onMachine(e); s.stage.classList.toggle('over-machine', on);
        if (on) { stir = Math.max(stir, Math.min(.5, Math.hypot(e.movementX, e.movementY) * .012)); spin = Math.sign(e.movementX) || spin; }
      });
      s.stage.addEventListener('click', (e) => { if (e.target.closest('.turn') || onMachine(e)) dispense(s); });
      s.open.addEventListener('focusin', () => { if (!still && target(s, scrollY) < .97) { jump = true; goTo(s.top + s.len); } });
    }

    // ---------- Start ----------
    let still = false;
    function motion() {
      still = calm.matches;
      root.classList.toggle('rolls', !still); root.classList.toggle('calm', still);
      for (const s of drops) {
        s.p = 0; s.ink = null; s.g = 0; s.back = s.flow = s.v = s.left = s.looked = s.read = 0; s.used = s.free = s.on = s.home = s.seen = s.isOpen = false;
        if (s.plain) for (const part of [s.plain, ...s.plain.children]) part.style.opacity = '';
        s.say.style.opacity = s.say.style.visibility = s.open.style.opacity = s.open.style.pointerEvents = '';
      }
      measure();
      // the page just changed height, so go back to the section named in the address
      const id = location.hash.slice(1), el = id && document.getElementById(id); if (el) el.scrollIntoView();
    }
    for (const s of drops) { s.tint = document.createElement('div'); s.tint.className = 'tint'; s.tint.style.setProperty('--fill', getComputedStyle(s.open).getPropertyValue('--fill')); s.open.before(s.tint);
      s.knob = document.createElement('div'); s.knob.className = 'knob'; s.knob.setAttribute('aria-hidden', 'true');   // the button does the same for keyboards and screen readers
      s.knob.innerHTML = '<svg viewBox="0 0 100 100"><path d="M22 22A40 40 0 0 1 89 42M78 78A40 40 0 0 1 11 58"/><path d="M76 34l14 10 7-16M24 66l-14-10-7 16"/></svg><span></span>';
      s.tint.before(s.knob); grip(s);
      // Until the candy is ready to close, the next stop wears the colour of the page before it
      const before = s.el.previousElementSibling;
      if (s !== drops[0]) { s.cover = document.createElement('div'); s.cover.className = 'cover'; s.cover.style.background = getComputedStyle(before.querySelector('.tint') || before).backgroundColor; s.tint.before(s.cover);
        const prev = drops.find((d) => d.el === before); if (prev) prev.next = s; else s.plain = before; }
    }
    // The visitor may have scrolled on while the machine was loading: stay at the same place in the taller page
    const place = scrollY > 40 && [...document.querySelectorAll('.drop, article, #fit')].filter((el) => el.getBoundingClientRect().top <= 120).pop();
    const from = place && place.getBoundingClientRect().top;
    motion(); dress(); fit(); warmUp();
    if (place && !still) {
      const d = drops.find((s) => s.el === place);
      goTo(d ? (d !== drops[0] || from < -innerHeight * .5 ? d.top + d.len : 0) : scrollY + place.getBoundingClientRect().top - from);
    }
    calm.addEventListener('change', motion);
    const layout = new ResizeObserver(measure); layout.observe(document.body);
    addEventListener('resize', () => { if (canvas.clientWidth !== W) refit = true; measure(); });
    if (document.fonts) document.fonts.load('88px "Hedvig Letters Serif"').then(() => { dress(); refit = true; fit(); warmUp(); }, () => {});
    requestAnimationFrame(frame);
  }
}
