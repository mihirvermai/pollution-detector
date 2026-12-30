import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* PM2.5 in µg/m³, from the sources listed on the page */
const BARS = [
  { label: 'Safe (WHO)', v: 5, c: '#6fd39b' },
  { label: 'Delhi, 2024', v: 91.6, c: '#ff7a5c' },
  { label: 'Worst winter days', v: 250, c: '#ff3b30', more: true },
];
const CIGS_PER_DAY = 91.6 / 22; // Berkeley Earth: 22 µg/m³ for a day ≈ 1 cigarette

{
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $('#bars').innerHTML = BARS.map((b) => `
    <div class="brow"><span class="lab">${b.label}</span>
      <span class="trk"><span class="fill" style="background:${b.c}" data-w="${(b.v / 255) * 100}"></span>
      <span class="val">${b.more ? 'over ' : ''}${b.v}${b.v > 5 ? ` · ${Math.round(b.v / 5)}×` : ''}</span></span>
    </div>`).join('');
  document.querySelectorAll('.row').forEach((r) => {
    r.innerHTML = Array.from({ length: +r.dataset.n }, (_, i) => `<i style="transition-delay:${i * 150}ms"></i>`).join('');
  });

  const revealer = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
      en.target.querySelectorAll('[data-w]').forEach((f) => { f.style.width = f.dataset.w + '%'; });
      revealer.unobserve(en.target);
    }
  }, { threshold: 0.3 });
  document.querySelectorAll('.reveal').forEach((el) => revealer.observe(el));

  /* ---------- Interactive: years in Delhi ---------- */
  const yearsIn = $('#years'), yearsVal = $('#yearsVal'), out = $('#yearsOut');
  let years = 0, pulse = 0;
  const showYears = () => {
    yearsIn.value = years;
    yearsVal.textContent = `${years} yrs`;
    if (years === 0) { out.textContent = 'Your lungs are still clean.'; return; }
    const cigs = Math.round(years * 365 * CIGS_PER_DAY).toLocaleString('en-IN');
    out.innerHTML = `<strong>≈ ${cigs} cigarettes</strong>worth of harm, from ${years} year${years > 1 ? 's' : ''} of Delhi air. You never lit one.`;
  };
  yearsIn.addEventListener('input', () => { years = +yearsIn.value; showYears(); });
  $('#breathe').addEventListener('click', () => { years = Math.min(40, years + 1); pulse = 1; showYears(); });
  $('#reset').addEventListener('click', () => { years = 0; showYears(); });
  showYears();

  /* ---------- Three.js ---------- */
  const canvas = $('#scene');
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  catch (err) { canvas.parentElement.style.background = 'radial-gradient(circle at 70% 45%, #4a2a2a, #120f0d)'; }

  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const CLEAN_BG = new THREE.Color('#120f0d'), SMOG_BG = new THREE.Color('#3a2f24');
    scene.background = CLEAN_BG.clone();
    scene.fog = new THREE.FogExp2(CLEAN_BG.clone(), 0.015);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight('#ffe9e0', '#26140f', 0.6));
    const key = new THREE.DirectionalLight('#fff3ea', 2.4); key.position.set(3, 4, 6); scene.add(key);
    const rim = new THREE.DirectionalLight('#ff6f6f', 2.2); rim.position.set(-5, 2, -4); scene.add(rim);
    const under = new THREE.PointLight('#ff9b8a', 8, 12); under.position.set(0, -3, 2); scene.add(under);

    const body = new THREE.Group();
    body.position.y = -0.15;
    scene.add(body);

    /* ---- Procedural textures ---- */
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bumpTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const x = c.getContext('2d');
      x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600; i++) { // small lobules
        const r = 3 + rand() * 9, px = rand() * 512, py = rand() * 512;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
        x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
      return t;
    })();

    /* ---- Lung material with spreading soot patches ---- */
    const uDamage = { value: 0 };
    const uSoot = { value: new THREE.Color('#1b1512') };
    const lungMat = new THREE.MeshPhysicalMaterial({
      color: '#f08a8e', roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.35,
      sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffc4c4'),
      bumpMap: bumpTex, bumpScale: 1.2, envMapIntensity: 0.7,
      emissive: new THREE.Color('#3d0a0c'), emissiveIntensity: 0.6, transparent: true,
    });
    lungMat.onBeforeCompile = (sh) => {
      sh.uniforms.uDamage = uDamage; sh.uniforms.uSoot = uSoot;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vObj; uniform float uDamage; uniform vec3 uSoot;
float h3(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int k=0;k<5;k++){s+=a*vn(p);p*=2.03;a*=.5;}return s;}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float lob = fbm(vObj*5.0);
diffuseColor.rgb *= 0.78 + 0.38*lob;
float web = abs(vn(vObj*26.0)-0.5);
diffuseColor.rgb *= 0.86 + 0.14*smoothstep(0.0,0.06,web);
float n = fbm(vObj*3.0+7.0) + 0.18*fbm(vObj*15.0);
float th = 1.02 - uDamage*1.15;
float spot = smoothstep(th, th+0.07, n);
vec3 soot = uSoot*(0.5+1.0*fbm(vObj*20.0));
diffuseColor.rgb = mix(diffuseColor.rgb, soot, spot*0.96);
diffuseColor.rgb = mix(diffuseColor.rgb, uSoot*1.8, uDamage*uDamage*0.45);`);
    };

    /* ---- Lung geometry: apex, diaphragm base, hilum, fissures, cardiac notch ---- */
    const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const makeLung = (side) => {
      const g = new THREE.SphereGeometry(1, 180, 180);
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const { x, y, z } = v;
        const h = (y + 1) / 2;
        const s = 0.6 + 0.42 * (1 - h) ** 0.8;
        let X = x * s * 0.88, Z = z * s * 0.72, Y = y * 1.55;
        const b = sstep(-0.25, -1, y);
        Y += b * 0.55 * (1 - (x * x + z * z));             // concave base on the diaphragm
        const medial = X * side < 0;
        if (medial) {
          X *= 0.48;                                         // flat side facing the heart
          X += side * 0.14 * Math.exp(-(((Y - 0.1) / 0.38) ** 2)) * Math.exp(-((Z / 0.32) ** 2)); // hilum
          if (side > 0 && Z > -0.05 && Y < 0.25) X += side * 0.24 * sstep(-0.05, 0.35, Z) * sstep(0.25, -0.35, Y) * sstep(-1.4, -0.9, Y); // cardiac notch
        }
        if (Z > 0) Z *= 0.86;                                // thinner front edge
        // fissures between lobes
        const yo = 0.2 - 1.35 * Z;
        let groove = 0.075 * Math.exp(-(((Y - yo) / 0.05) ** 2));
        if (side < 0 && Y > yo) groove += 0.06 * Math.exp(-(((Y - 0.42) / 0.045) ** 2)) * sstep(-0.1, 0.1, Z);
        const ripple = 0.012 * Math.sin(X * 13 + Y * 9) * Math.sin(Z * 11 - Y * 6);
        const k = 1 - groove + ripple;
        p.setXYZ(i, X * k, Y, Z * k);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, lungMat);
      m.position.set(side * 1.02, -0.35, 0);
      return m;
    };
    const lungL = makeLung(1), lungR = makeLung(-1);
    body.add(lungL, lungR);

    /* ---- Airways: trachea with cartilage rings, bronchi, inner tree ---- */
    const AIR_CLEAN = new THREE.Color('#f4d6cc'), AIR_DIRTY = new THREE.Color('#3a2f2a');
    const airMat = new THREE.MeshPhysicalMaterial({ color: AIR_CLEAN.clone(), roughness: 0.38, clearcoat: 0.5, envMapIntensity: 0.6 });
    const ringMat = new THREE.MeshPhysicalMaterial({ color: '#fbe9e2', roughness: 0.3, clearcoat: 0.7, envMapIntensity: 0.6 });
    const tubeR = (a, b, r0, r1) => {
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.04));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const geo = new THREE.TubeGeometry(curve, 12, 1, 10, false);
      const pos = geo.attributes.position;
      // taper the tube from r0 to r1 by rebuilding around the curve
      const P = new THREE.Vector3(), C = new THREE.Vector3();
      const segs = 13;
      for (let i = 0; i < pos.count; i++) {
        const ring = Math.floor(i / 11);
        const t = ring / (segs - 1);
        curve.getPointAt(Math.min(1, t), C);
        P.fromBufferAttribute(pos, i).sub(C);
        P.multiplyScalar(r0 + (r1 - r0) * t);
        pos.setXYZ(i, C.x + P.x, C.y + P.y, C.z + P.z);
      }
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, airMat);
    };
    const airways = new THREE.Group(); body.add(airways);
    const top = new THREE.Vector3(0, 2.55, 0), carina = new THREE.Vector3(0, 1.0, 0);
    airways.add(tubeR(top, carina, 0.14, 0.13));
    for (let yy = 1.12; yy < 2.5; yy += 0.11) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.026, 10, 40), ringMat);
      ring.rotation.x = Math.PI / 2; ring.position.set(0, yy, 0); airways.add(ring);
    }
    const inner = new THREE.Group(); body.add(inner);
    const branch = (from, dir, len, r, depth, side) => {
      const to = from.clone().addScaledVector(dir, len);
      inner.add(tubeR(from, to, r, r * 0.78));
      if (depth === 0) return;
      for (let k = 0; k < 2; k++) {
        const d = dir.clone()
          .applyAxisAngle(new THREE.Vector3(0, 0, 1), (k ? 1 : -1) * (0.3 + rand() * 0.4))
          .applyAxisAngle(new THREE.Vector3(1, 0, 0), (rand() - 0.5) * 1.0)
          .normalize();
        branch(to, d, len * (0.7 + rand() * 0.1), r * 0.7, depth - 1, side);
      }
    };
    for (const s of [-1, 1]) {
      const hilum = new THREE.Vector3(s * 0.62, 0.3, 0);
      airways.add(tubeR(carina, hilum, 0.11, 0.09));
      branch(hilum, new THREE.Vector3(s * 0.45, 0.85, 0).normalize(), 0.42, 0.07, 4, s);
      branch(hilum, new THREE.Vector3(s * 0.55, -0.8, 0.05).normalize(), 0.5, 0.075, 5, s);
    }

    /* ---- Smog particles that end up lodged inside the lungs ---- */
    const lobePoint = () => {
      const s = rand() < 0.5 ? -1 : 1;
      const u = rand() * Math.PI * 2, w = Math.acos(2 * rand() - 1), r = Math.cbrt(rand()) * 0.85;
      return [s * 1.1 + r * Math.sin(w) * Math.cos(u) * 0.5, -0.15 + r * Math.cos(w) * 1.05, r * Math.sin(w) * Math.sin(u) * 0.42];
    };
    const N = matchMedia('(max-width: 700px)').matches ? 2500 : 5000;
    const start = new Float32Array(N * 3), target = new Float32Array(N * 3), pos = new Float32Array(N * 3);
    const gate = new Float32Array(N), phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 2.8 + rand() * 9, a = rand() * Math.PI * 2;
      start.set([Math.cos(a) * r, (rand() - 0.5) * 9, Math.sin(a) * r - 2], i * 3);
      target.set(lobePoint(), i * 3);
      gate[i] = rand(); phase[i] = rand() * 100;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const pMat = new THREE.PointsMaterial({ size: 0.055, map: dot, color: '#a88f6c', transparent: true, opacity: 0, depthWrite: false });
    body.add(new THREE.Points(pGeo, pMat));

    /* ---- Camera stops, one per section ---- */
    const STOPS = [
      [[0, 0.2, 8.2], [0, 0, 0]],
      [[3.0, 0.6, 6.4], [0.3, 0.1, 0]],
      [[-3.2, 0.9, 6.2], [-0.2, 0.1, 0]],
      [[1.7, 0.2, 3.6], [0.8, -0.2, 0]],
      [[-2.5, -0.3, 5.6], [0, -0.2, 0]],
      [[2.6, 0.5, 5.8], [0, 0, 0]],
      [[0, 0.2, 6.6], [0, 0, 0]],
      [[0, 0.4, 6.0], [0, 0, 0]],
      [[-1.3, 1.0, 8.6], [0, 0.1, 0]],
      [[0, 0.3, 10], [0, 0.1, 0]],
    ];
    const sections = [...document.querySelectorAll('section[data-step]')];
    const fill = $('#meterFill');
    const A = new THREE.Vector3(), B = new THREE.Vector3(), look = new THREE.Vector3();
    let stepF = 0, smooth = 0, mx = 0, my = 0, paused = reduce, userD = 0;
    const motionBtn = $('#motion');
    const syncBtn = () => { motionBtn.textContent = paused ? 'Play motion' : 'Pause motion'; motionBtn.setAttribute('aria-pressed', String(paused)); };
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
      camera.fov = w < 700 ? 52 : 38;
      camera.setViewOffset(w, h, w > 820 ? -w * 0.2 : 0, w > 820 ? 0 : h * 0.14, w, h);
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(document.body);
    resize(); readScroll();

    const clock = new THREE.Clock();
    let t = 0;
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!paused) t += dt;
      smooth += (stepF - smooth) * (reduce ? 1 : Math.min(1, dt * 3));
      userD += (Math.min(1, years / 30) - userD) * Math.min(1, dt * 2.5);
      pulse = Math.max(0, pulse - dt * 0.9);

      const i0 = Math.floor(smooth), i1 = Math.min(STOPS.length - 1, i0 + 1), k = smooth - i0, e = k * k * (3 - 2 * k);
      A.fromArray(STOPS[i0][0]).lerp(B.fromArray(STOPS[i1][0]), e);
      camera.position.copy(A).add(B.set(mx * 0.5, -my * 0.35, 0));
      look.fromArray(STOPS[i0][1]).lerp(B.fromArray(STOPS[i1][1]), e);
      camera.lookAt(look);

      // damage: builds through the story, follows the slider in "your turn", maxes out at "8.2 years"
      const story = THREE.MathUtils.smoothstep(smooth, 0.8, 5.2) * 0.7;
      const tryW = THREE.MathUtils.clamp(1 - Math.abs(smooth - 6) * 1.6, 0, 1);
      const late = THREE.MathUtils.smoothstep(smooth, 6.6, 7.2);
      const hope = THREE.MathUtils.smoothstep(smooth, 8.0, 9.0) * 0.2;
      let d = story + (userD - story) * tryW;
      d = Math.max(d, late * 0.97) - hope;
      d = THREE.MathUtils.clamp(d, 0, 1);

      uDamage.value = d;
      lungMat.roughness = 0.42 + d * 0.4;
      lungMat.clearcoat = 0.55 - d * 0.45;
      lungMat.sheenColor.set('#ffc4c4').lerp(AIR_DIRTY, d);
      lungMat.emissiveIntensity = 0.6 * (1 - d);
      airMat.color.copy(AIR_CLEAN).lerp(AIR_DIRTY, d * 0.8);
      scene.background.copy(CLEAN_BG).lerp(SMOG_BG, d * 0.8);
      scene.fog.color.copy(scene.background);
      scene.fog.density = 0.015 + d * 0.055;
      fill.style.width = `${Math.round(d * 100)}%`;

      // see-through at "It doesn't stay in your lungs" to show the airways inside
      const xray = THREE.MathUtils.clamp(1 - Math.abs(smooth - 3) * 1.4, 0, 1);
      lungMat.opacity = 1 - xray * 0.72;
      lungMat.depthWrite = lungMat.opacity > 0.97;
      inner.visible = xray > 0.02;

      // breathing gets shallow and laboured as the lungs darken; a press of Breathe is one deep breath
      const rate = 1.6 - d * 0.6, amp = 0.05 - d * 0.032;
      const deep = Math.sin(Math.min(1, (1 - pulse) * 1.2) * Math.PI) * (pulse > 0 ? 0.08 : 0);
      const br = Math.sin(t * rate) * amp + deep;
      for (const L of [lungL, lungR]) L.scale.set(1 + br * 0.7, 1 + br, 1 + br * 0.8);
      body.rotation.y = Math.sin(t * 0.15) * 0.3 + mx * 0.25;

      const storyIn = THREE.MathUtils.smoothstep(smooth, 1.2, 5.5);
      const inhaled = Math.max(storyIn + (userD - storyIn) * tryW + pulse * 0.15 * tryW, late);
      pMat.opacity = Math.min(0.85, 0.2 + smooth * 0.2);
      pMat.size = 0.045 + d * 0.03;
      for (let n = 0; n < N; n++) {
        const j = n * 3, ph = phase[n], sway = 0.2 + (1 - inhaled) * 0.3;
        const sx = start[j] + Math.sin(t * 0.3 + ph) * sway;
        const sy = start[j + 1] + Math.cos(t * 0.25 + ph * 1.3) * sway;
        const sz = start[j + 2] + Math.sin(t * 0.2 + ph * 0.7) * sway;
        const g = THREE.MathUtils.clamp((inhaled - gate[n] * 0.9) * 4, 0, 1), q = g * g * (3 - 2 * g);
        pos[j] = sx + (target[j] * (1 + br * 0.7) - sx) * q;
        pos[j + 1] = sy + (target[j + 1] * (1 + br) - sy) * q;
        pos[j + 2] = sz + (target[j + 2] * (1 + br * 0.8) - sz) * q;
      }
      pGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
