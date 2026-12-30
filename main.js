import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* PM2.5 µg/m³ from the page's sources. Berkeley Earth: 22 µg/m³ for a day ≈ 1 cigarette. */
const BARS = [];
const CIGS_PER_DAY = 91.6 / 22;
const cigsFor = (y) => Math.round((y * 365 * CIGS_PER_DAY) / 100) * 100;
const dmgFor = (y) => Math.min(1, Math.max(0, y) / 30) ** 0.75;

{
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const revealer = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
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
    out.innerHTML = `<strong>≈ ${cigs} cigarettes</strong> worth of harm, from ${years} year${years > 1 ? 's' : ''} of Delhi air. You never lit one.`;
  };
  yearsIn.addEventListener('input', () => { years = +yearsIn.value; showYears(); });
  $('#breathe').addEventListener('click', () => { years = Math.min(40, years + 1); pulse = 1; showYears(); });
  $('#reset').addEventListener('click', () => { years = 0; showYears(); });
  showYears();

  const hudYear = $('#hudYear'), hudCigs = $('#hudCigs');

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
    scene.fog = new THREE.FogExp2(CLEAN_BG.clone(), 0.01);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight('#ffe9e0', '#26140f', 0.6));
    const key = new THREE.DirectionalLight('#fff3ea', 2.4); key.position.set(3, 4, 6); scene.add(key);
    const rim = new THREE.DirectionalLight('#ff6f6f', 2.2); rim.position.set(-5, 2, -4); scene.add(rim);
    const under = new THREE.PointLight('#ff9b8a', 6, 10); under.position.set(0, 1.0, 2.5); scene.add(under);

    const human = new THREE.Group();
    scene.add(human);
    const body = new THREE.Group();          // the lungs and airways
    body.scale.setScalar(0.3);
    body.position.set(0, 1.8, 0);
    human.add(body);

    /* ---- See-through human: glowing edges, glassy body ---- */
    const uSkinDmg = { value: 0 };
    const skinMat = new THREE.ShaderMaterial({
      uniforms: { uDamage: uSkinDmg, uClean: { value: new THREE.Color('#ffd8cc') }, uDirty: { value: new THREE.Color('#8a7a68') } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uDamage; uniform vec3 uClean; uniform vec3 uDirty; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
          vec3 c = mix(uClean, uDirty, uDamage);
          gl_FragColor = vec4(c*(0.35+1.1*f), 0.035 + f*0.6); }`,
      transparent: true, depthWrite: false, side: THREE.FrontSide,
    });
    const skin = new THREE.Group(); human.add(skin);
    const torso = (() => {
      const prof = [[0, -0.12], [0.5, -0.05], [0.6, 0.3], [0.5, 0.75], [0.55, 1.1], [0.66, 1.5], [0.72, 1.9], [0.73, 2.18], [0.64, 2.36], [0.34, 2.47], [0.17, 2.52]]
        .map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(prof, 64);
      const m = new THREE.Mesh(g, skinMat);
      m.scale.z = 0.56;
      return m;
    })();
    skin.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.35, 32, 1, true), skinMat);
    neck.position.y = 2.62; skin.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 64, 48), skinMat);
    head.position.y = 3.02; head.scale.set(0.84, 1.06, 0.95); skin.add(head);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 16), skinMat);
    nose.position.set(0, 2.98, 0.39); nose.rotation.x = Math.PI / 2.4; skin.add(nose);
    const limb = (a, b, r) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 10, 28), skinMat);
      m.position.copy(A).add(B).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      skin.add(m);
    };
    for (const s of [-1, 1]) {
      limb([s * 0.8, 2.2, 0], [s * 0.98, 1.15, 0.02], 0.13);       // upper arm
      limb([s * 0.98, 1.15, 0.02], [s * 1.06, 0.15, 0.12], 0.105); // forearm
      limb([s * 1.07, 0.05, 0.13], [s * 1.08, -0.25, 0.15], 0.085); // hand
      limb([s * 0.3, -0.05, 0], [s * 0.33, -1.55, 0.02], 0.22);    // thigh
      limb([s * 0.33, -1.55, 0.02], [s * 0.35, -3.05, -0.02], 0.16); // shin
      limb([s * 0.35, -3.2, -0.02], [s * 0.36, -3.22, 0.3], 0.09); // foot
    }
    skin.renderOrder = 2;
    skin.traverse((o) => { o.renderOrder = 2; });

    /* ---- Air entering through the nose on every breath ---- */
    const airPath = (s) => new THREE.CatmullRomCurve3([
      [0, 3.0, 1.4], [0, 2.98, 0.45], [0, 2.82, 0.08], [0, 2.56, 0], [0, 2.1, 0], [s * 0.22, 1.95, 0.01], [s * 0.36, 1.7, 0.03],
    ].map((p) => new THREE.Vector3(...p)));
    const paths = [airPath(-1), airPath(1)];
    const AN = 420;
    const aPos = new Float32Array(AN * 3), aOff = new Float32Array(AN), aJit = new Float32Array(AN * 3);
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
    for (const s of [-1, 1]) {
      const hilum = new THREE.Vector3(s * 0.62, 0.3, 0);
      airways.add(tubeR(carina, hilum, 0.11, 0.09));
    }

    for (let i = 0; i < AN; i++) { aOff[i] = rand(); aJit.set([(rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06], i * 3); }
    const aGeo = new THREE.BufferGeometry();
    aGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
    const dot = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const aMat = new THREE.PointsMaterial({ size: 0.045, map: dot, color: '#c9a66b', transparent: true, opacity: 0.8, depthWrite: false });
    const airPts = new THREE.Points(aGeo, aMat); airPts.renderOrder = 3; human.add(airPts);
    const tmp = new THREE.Vector3();

    /* ---- Smog hanging in the air around you ---- */
    const N = matchMedia('(max-width: 700px)').matches ? 1800 : 3500;
    const sPos = new Float32Array(N * 3), sBase = new Float32Array(N * 3), sPh = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 1.6 + rand() * 9, a = rand() * Math.PI * 2;
      sBase.set([Math.cos(a) * r, (rand() - 0.5) * 9, Math.sin(a) * r - 1.5], i * 3);
      sPh[i] = rand() * 100;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = new THREE.PointsMaterial({ size: 0.06, map: dot, color: '#a88f6c', transparent: true, opacity: 0.2, depthWrite: false });
    scene.add(new THREE.Points(sGeo, sMat));

    /* ---- The journey: a camera stop and a year for each section ---- */
    const STOPS = [
      [[0, 0.4, 12.5], [0, 0.2, 0]],
      [[2.6, 1.9, 7.0], [0, 1.6, 0]],
      [[-2.2, 2.0, 5.2], [0, 1.75, 0]],
      [[1.6, 2.0, 4.0], [0, 1.8, 0]],
      [[-1.1, 1.9, 3.3], [0, 1.8, 0]],
      [[0, 1.85, 2.9], [0, 1.8, 0]],
      [[0, 1.6, 5.4], [0, 1.6, 0]],
      [[-2.6, 1.2, 10], [0, 0.6, 0]],
      [[0, 0.4, 13.5], [0, 0.2, 0]],
    ];
    const sections = [...document.querySelectorAll('section[data-step]')];
    const YEARS = sections.map((s) => (s.dataset.year === undefined ? null : +s.dataset.year));
    const TRY = sections.findIndex((s) => s.id === 'try');
    const fill = $('#meterFill');
    const A = new THREE.Vector3(), B = new THREE.Vector3(), look = new THREE.Vector3();
    let stepF = 0, smooth = 0, mx = 0, my = 0, paused = reduce, userD = 0, lastHud = '';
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
      camera.fov = w < 700 ? 50 : 38;
      camera.setViewOffset(w, h, w > 820 ? -w * 0.2 : 0, w > 820 ? 0 : h * 0.14, w, h);
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(document.body);
    resize(); readScroll();

    const yearAt = (f) => {
      const i0 = Math.floor(f), i1 = Math.min(sections.length - 1, i0 + 1), k = f - i0;
      const y = (i) => (YEARS[i] === null ? (i === TRY ? years : 30) : YEARS[i]);
      return y(i0) + (y(i1) - y(i0)) * k;
    };

    const clock = new THREE.Clock();
    let t = 0;
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!paused) t += dt;
      smooth += (stepF - smooth) * (reduce ? 1 : Math.min(1, dt * 3));
      userD += (dmgFor(years) - userD) * Math.min(1, dt * 2.5);
      pulse = Math.max(0, pulse - dt * 0.9);

      const i0 = Math.floor(smooth), i1 = Math.min(STOPS.length - 1, i0 + 1), k = smooth - i0, e = k * k * (3 - 2 * k);
      A.fromArray(STOPS[i0][0]).lerp(B.fromArray(STOPS[i1][0]), e);
      camera.position.copy(A).add(B.set(mx * 0.5, -my * 0.35, 0));
      look.fromArray(STOPS[i0][1]).lerp(B.fromArray(STOPS[i1][1]), e);
      camera.lookAt(look);

      // years lived so far drive the damage; in "see your own lungs" the slider takes over
      const yr = yearAt(smooth);
      const tryW = THREE.MathUtils.clamp(1 - Math.abs(smooth - TRY) * 1.6, 0, 1);
      const d = THREE.MathUtils.clamp(dmgFor(yr) + (userD - dmgFor(yr)) * tryW, 0, 1);

      const hud = tryW > 0.5 ? (years ? `Year ${years}` : 'Day 1') : (yr < 0.5 ? 'Day 1' : `Year ${Math.round(yr)}`);
      const hudY = tryW > 0.5 ? years : Math.round(yr);
      const hudText = hud + '|' + (hudY ? `≈ ${cigsFor(hudY).toLocaleString('en-IN')} cigarettes' worth` : 'in Delhi');
      if (hudText !== lastHud) { lastHud = hudText; const [a, b] = hudText.split('|'); hudYear.textContent = a; hudCigs.textContent = b; }

      uDamage.value = d;
      uSkinDmg.value = d * 0.8;
      lungMat.roughness = 0.42 + d * 0.4;
      lungMat.clearcoat = 0.55 - d * 0.45;
      lungMat.sheenColor.set('#ffc4c4').lerp(AIR_DIRTY, d);
      lungMat.emissiveIntensity = 0.6 * (1 - d);
      lungMat.opacity = 1; lungMat.depthWrite = true;
      airMat.color.copy(AIR_CLEAN).lerp(AIR_DIRTY, d * 0.8);
      scene.background.copy(CLEAN_BG).lerp(SMOG_BG, d * 0.75);
      scene.fog.color.copy(scene.background);
      scene.fog.density = 0.01 + d * 0.035;
      fill.style.width = `${Math.round(d * 100)}%`;

      // breathing: chest rises, lungs fill; shallower and slower as damage grows. Breathe = one deep breath.
      const rate = 1.5 - d * 0.55, amp = 0.05 - d * 0.03;
      const phase = Math.sin(t * rate);
      const deep = pulse > 0 ? Math.sin((1 - pulse) * Math.PI) * 0.09 : 0;
      const br = phase * amp + deep;
      for (const L of [lungL, lungR]) L.scale.set(1 + br * 0.7, 1 + br, 1 + br * 0.8);
      torso.scale.set(1 + br * 0.25, 1, 0.56 * (1 + br * 0.45));
      human.rotation.y = Math.sin(t * 0.15) * 0.22 + mx * 0.3;

      // air particles stream in through the nose while breathing in
      const inhale = Math.max(0, Math.cos(t * rate)) + pulse;
      aMat.opacity = Math.min(0.95, (0.25 + d * 0.7) * Math.min(1, inhale + 0.15));
      aMat.color.set('#e9d7c0').lerp(new THREE.Color('#6b5640'), d);
      for (let n = 0; n < AN; n++) {
        const u = (aOff[n] + t * rate * 0.16 * (1 + pulse * 2)) % 1;
        paths[n & 1].getPointAt(u, tmp);
        const j = n * 3, spread = 1 - u * 0.6;
        aPos[j] = tmp.x + aJit[j] * spread; aPos[j + 1] = tmp.y + aJit[j + 1] * spread; aPos[j + 2] = tmp.z + aJit[j + 2] * spread;
      }
      aGeo.attributes.position.needsUpdate = true;

      sMat.opacity = 0.12 + d * 0.6;
      sMat.size = 0.05 + d * 0.04;
      for (let n = 0; n < N; n++) {
        const j = n * 3, ph = sPh[n];
        sPos[j] = sBase[j] + Math.sin(t * 0.3 + ph) * 0.35;
        sPos[j + 1] = sBase[j + 1] + Math.cos(t * 0.22 + ph * 1.3) * 0.35;
        sPos[j + 2] = sBase[j + 2] + Math.sin(t * 0.18 + ph * 0.7) * 0.35;
      }
      sGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
