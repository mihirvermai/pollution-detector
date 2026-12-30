import * as THREE from 'three';

/* ---------- Data for the HTML charts (all figures from the sources on the page) ---------- */
const BARS = [
  { label: 'WHO safe guideline', v: 5, c: '#6fd39b' },
  { label: "India's national standard", v: 40, c: '#c9d36f' },
  { label: 'India average, 2024', v: 50.6, c: '#c9a66b' },
  { label: 'Delhi average, 2024', v: 91.6, c: '#ff7a5c' },
  { label: 'Delhi, bad winter days', v: 250, c: '#ff3b30', more: true },
];
const SOURCES = [
  { label: 'Vehicles', v: 20, c: '#ff7a5c' },
  { label: 'Road and construction dust', v: 20, c: '#c9a66b' },
  { label: 'Industry', v: 20, c: '#8f8a84' },
  { label: 'Open waste and biomass burning', v: 12.5, c: '#e0c38c', note: '10–15%' },
  { label: 'Crop stubble burning', v: 3, c: '#ff3b30', note: '3% (about 30% before winter)' },
  { label: 'Other', v: 24.5, c: '#4a423b', note: 'the rest' },
];
const AQI = [
  ['Good', '0–50', '#55a84f'], ['Satisfactory', '51–100', '#a3c853'], ['Moderate', '101–200', '#fff833'],
  ['Poor', '201–300', '#f29c33'], ['Very poor', '301–400', '#e93f33'], ['Severe', '401–500', '#af2d24'],
];
const DEATHS = [['Heart disease and stroke', 68], ['COPD', 14], ['Lung infections', 14], ['Lung cancer', 4]];

{
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $('#bars').innerHTML = BARS.map((b) => `
    <div class="brow"><span class="lab">${b.label}</span>
      <span class="trk"><span class="fill" style="background:${b.c}" data-w="${(b.v / 260) * 100}"></span>
      <span class="val">${b.more ? 'over ' : ''}${b.v} µg/m³${b.v > 5 && !b.more ? ` · ${(b.v / 5).toFixed(0)}× WHO` : ''}</span></span>
    </div>`).join('');
  $('#sources').innerHTML = SOURCES.map((s) => `<span style="background:${s.c}" data-w="${s.v}"></span>`).join('');
  $('#sourceLegend').innerHTML = SOURCES.map((s) => `<li><i style="background:${s.c}"></i>${s.label}: ${s.note || s.v + '%'}</li>`).join('');
  $('#aqi').innerHTML = AQI.map((a, i) => `<div style="background:${a[2]};transition-delay:${i * 90}ms">${a[0]}<small>${a[1]}</small></div>`).join('');
  $('#deaths').innerHTML = DEATHS.map((d) => `<div style="--w:${d[1]}"><strong>${d[1]}%</strong>${d[0]}</div>`).join('');
  document.querySelectorAll('.row').forEach((r) => {
    r.innerHTML = Array.from({ length: +r.dataset.n }, (_, i) => `<i style="transition-delay:${i * 80}ms"></i>`).join('');
  });

  /* ---------- Reveal + count-up ---------- */
  const countUp = (el) => {
    const end = +el.dataset.count, dec = +el.dataset.dec || 0;
    if (reduce) { el.textContent = end.toFixed(dec); return; }
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 1400), e = 1 - (1 - k) ** 3;
      el.textContent = (end * e).toFixed(dec);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const revealer = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const el = en.target;
      el.classList.add('in');
      el.querySelectorAll('[data-w]').forEach((f) => { f.style.width = f.dataset.w + '%'; });
      el.querySelectorAll('[data-count]').forEach(countUp);
      revealer.unobserve(el);
    }
  }, { threshold: 0.25 });
  document.querySelectorAll('.reveal, .aqi').forEach((el) => revealer.observe(el));

  /* ---------- Three.js scene ---------- */
  const canvas = $('#scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch (err) {
    canvas.parentElement.style.background = 'radial-gradient(circle at 70% 40%, #3a2a24, #14110f)';
    renderer = null;
  }

  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const CLEAN_BG = new THREE.Color('#14110f');
    const SMOG_BG = new THREE.Color('#3b3024');
    scene.background = CLEAN_BG.clone();
    scene.fog = new THREE.FogExp2(CLEAN_BG.clone(), 0.02);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.3, 8);

    scene.add(new THREE.HemisphereLight('#ffe8dc', '#2a1d18', 1.1));
    const key = new THREE.DirectionalLight('#fff1e8', 2.2); key.position.set(3, 4, 5); scene.add(key);
    const rim = new THREE.DirectionalLight('#ff8a7a', 1.6); rim.position.set(-4, 1, -3); scene.add(rim);

    const body = new THREE.Group();
    scene.add(body);

    /* Lungs: deformed spheres */
    const HEALTHY = new THREE.Color('#ff8f9a');
    const DAMAGED = new THREE.Color('#4a3f3a');
    const lungMat = new THREE.MeshPhysicalMaterial({
      color: HEALTHY.clone(), roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.5,
      transparent: true, opacity: 0.82, sheen: 1, sheenColor: new THREE.Color('#ffd0d0'),
    });
    const makeLobe = (side) => {
      const g = new THREE.SphereGeometry(1, 96, 96);
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        let { x, y, z } = v;
        const taper = 0.55 + 0.45 * (1 - (y + 1) / 2) ** 0.6; // narrow apex, wide base
        x *= 0.78 * taper; z *= 0.62 * taper; y *= 1.45;
        if (y < -1.1) y = -1.1 + (y + 1.1) * 0.35; // flat-ish diaphragm base
        const medial = x * side < 0; // side facing the heart
        if (medial) x *= 0.55;
        if (side > 0 && medial && y < 0.1 && y > -1.0 && z > -0.1) x *= 0.55; // cardiac notch on left lung
        const n = 0.035 * Math.sin(x * 9 + y * 7) * Math.sin(z * 8 - y * 5);
        v.set(x, y, z).multiplyScalar(1 + n);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, lungMat);
      m.position.set(side * 0.95, -0.35, 0);
      return m;
    };
    const lungL = makeLobe(1), lungR = makeLobe(-1);
    body.add(lungL, lungR);

    /* Airways: trachea + recursive bronchial tree */
    const airMat = new THREE.MeshStandardMaterial({ color: '#ffe3dc', roughness: 0.6 });
    const AIR_CLEAN = new THREE.Color('#ffe3dc'), AIR_DIRTY = new THREE.Color('#3a302a');
    const tubes = new THREE.Group(); body.add(tubes);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const addTube = (a, b, r) => {
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.05));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      tubes.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, r, 8, false), airMat));
    };
    const branch = (from, dir, len, r, depth) => {
      const to = from.clone().addScaledVector(dir, len);
      addTube(from, to, r);
      if (depth === 0) return;
      for (let k = 0; k < 2; k++) {
        const d = dir.clone()
          .applyAxisAngle(new THREE.Vector3(0, 0, 1), (k ? 1 : -1) * (0.35 + rand() * 0.35))
          .applyAxisAngle(new THREE.Vector3(1, 0, 0), (rand() - 0.5) * 0.9)
          .normalize();
        branch(to, d, len * 0.72, r * 0.68, depth - 1);
      }
    };
    const top = new THREE.Vector3(0, 2.4, 0), carina = new THREE.Vector3(0, 0.95, 0);
    addTube(top, carina, 0.12);
    for (const s of [-1, 1]) {
      const dir = new THREE.Vector3(s * 0.75, -0.6, 0).normalize();
      branch(carina, dir, 0.55, 0.085, 5);
    }

    /* Points inside each lobe, used as resting places for inhaled particles */
    const lobeTarget = () => {
      const s = rand() < 0.5 ? -1 : 1;
      const u = rand() * Math.PI * 2, w = Math.acos(2 * rand() - 1), r = Math.cbrt(rand()) * 0.85;
      return new THREE.Vector3(
        s * 0.95 + r * Math.sin(w) * Math.cos(u) * 0.55,
        -0.35 + r * Math.cos(w) * 1.25,
        r * Math.sin(w) * Math.sin(u) * 0.5,
      );
    };

    /* Smog particles */
    const N = matchMedia('(max-width: 700px)').matches ? 2200 : 4500;
    const start = new Float32Array(N * 3), target = new Float32Array(N * 3), pos = new Float32Array(N * 3);
    const gate = new Float32Array(N), phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 3 + rand() * 9, a = rand() * Math.PI * 2, y = (rand() - 0.5) * 9;
      start.set([Math.cos(a) * r, y, Math.sin(a) * r - 2], i * 3);
      target.set(lobeTarget().toArray(), i * 3);
      gate[i] = rand();
      phase[i] = rand() * 100;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dotTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const pMat = new THREE.PointsMaterial({
      size: 0.06, map: dotTex, color: '#b59a74', transparent: true, opacity: 0.0, depthWrite: false,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    /* Camera path, one stop per section */
    const STOPS = [
      { p: [0, 0.3, 8.0], l: [0, 0.2, 0] },
      { p: [3.2, 0.8, 6.2], l: [0.4, 0.2, 0] },
      { p: [-3.4, 1.0, 6.0], l: [-0.3, 0.2, 0] },
      { p: [0, 2.6, 7.2], l: [0, 0, 0] },
      { p: [1.1, 0.0, 3.0], l: [0.9, -0.3, 0] },
      { p: [-2.6, -0.2, 5.4], l: [0, -0.2, 0] },
      { p: [2.8, 0.4, 5.6], l: [0, 0, 0] },
      { p: [0, 0.3, 6.4], l: [0, 0, 0] },
      { p: [-1.5, 1.2, 8.5], l: [0, 0.2, 0] },
      { p: [0, 0.3, 10], l: [0, 0.2, 0] },
    ];
    const sections = [...document.querySelectorAll('section[data-step]')];

    const fill = $('#meterFill');
    const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3(), lookAt = new THREE.Vector3();
    let stepF = 0, smooth = 0, mx = 0, my = 0, paused = reduce;
    const motionBtn = $('#motion');
    const syncBtn = () => {
      motionBtn.textContent = paused ? 'Play motion' : 'Pause motion';
      motionBtn.setAttribute('aria-pressed', String(paused));
    };
    syncBtn();
    motionBtn.addEventListener('click', () => { paused = !paused; syncBtn(); });

    const readScroll = () => {
      const mid = innerHeight / 2;
      let f = 0;
      for (let i = 0; i < sections.length; i++) {
        const r = sections[i].getBoundingClientRect();
        if (r.top <= mid) f = i + Math.min(1, (mid - r.top) / Math.max(1, r.height));
      }
      stepF = Math.min(sections.length - 1, Math.max(0, f - 0.5));
    };
    addEventListener('scroll', readScroll, { passive: true });
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });

    const resize = () => {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < 700 ? 52 : 40;
      // keep lungs to the right of the text on wide screens
      camera.setViewOffset(w, h, w > 820 ? -w * 0.18 : 0, w > 820 ? 0 : h * 0.12, w, h);
      camera.updateProjectionMatrix();
    };
    const sizer = new ResizeObserver(resize);
    sizer.observe(document.body);
    resize(); readScroll();

    const clock = new THREE.Clock();
    let t = 0;
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!paused) t += dt;
      smooth += (stepF - smooth) * (reduce ? 1 : Math.min(1, dt * 3));

      const i0 = Math.floor(smooth), i1 = Math.min(STOPS.length - 1, i0 + 1), k = smooth - i0;
      const e = k * k * (3 - 2 * k);
      tmpP.fromArray(STOPS[i0].p).lerp(tmpL.fromArray(STOPS[i1].p), e);
      camera.position.copy(tmpP).add(new THREE.Vector3(mx * 0.6, -my * 0.4, 0));
      lookAt.fromArray(STOPS[i0].l).lerp(tmpL.fromArray(STOPS[i1].l), e);
      camera.lookAt(lookAt);

      // damage grows from the "Delhi" section onward and peaks around the life-years section
      const dmg = THREE.MathUtils.smoothstep(smooth, 1.2, 7.2);
      const recover = THREE.MathUtils.smoothstep(smooth, 8.0, 9.0) * 0.25; // a hint of hope at the end
      const d = Math.max(0, dmg - recover);

      lungMat.color.copy(HEALTHY).lerp(DAMAGED, d * 0.92);
      lungMat.sheenColor.set('#ffd0d0').lerp(DAMAGED, d);
      airMat.color.copy(AIR_CLEAN).lerp(AIR_DIRTY, d * 0.85);
      scene.background.copy(CLEAN_BG).lerp(SMOG_BG, d * 0.85);
      scene.fog.color.copy(scene.background);
      scene.fog.density = 0.02 + d * 0.06;
      fill.style.width = `${Math.round(d * 100)}%`;

      // breathing slows and gets shallower as damage grows
      const rate = 1.7 - d * 0.7, amp = 0.045 - d * 0.03;
      const breath = 1 + Math.sin(t * rate) * amp;
      lungL.scale.setScalar(breath); lungR.scale.setScalar(breath);
      body.rotation.y = Math.sin(t * 0.15) * 0.25 + mx * 0.2;

      // particles: drift in the air, then get pulled in and lodge inside the lungs
      pMat.opacity = Math.min(0.9, 0.15 + smooth * 0.25);
      pMat.size = 0.05 + d * 0.03;
      const inhaled = THREE.MathUtils.smoothstep(smooth, 1.5, 7.5);
      for (let n = 0; n < N; n++) {
        const j = n * 3, ph = phase[n];
        const sway = 0.25 + (1 - inhaled) * 0.3;
        const sx = start[j] + Math.sin(t * 0.3 + ph) * sway;
        const sy = start[j + 1] + Math.cos(t * 0.25 + ph * 1.3) * sway;
        const sz = start[j + 2] + Math.sin(t * 0.2 + ph * 0.7) * sway;
        const g = THREE.MathUtils.clamp((inhaled - gate[n] * 0.9) * 4, 0, 1);
        const q = g * g * (3 - 2 * g);
        pos[j] = sx + (target[j] * breath - sx) * q;
        pos[j + 1] = sy + (target[j + 1] * breath - sy) * q;
        pos[j + 2] = sz + (target[j + 2] * breath - sz) * q;
      }
      pGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
