import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildSkyline } from './skyline.js?v=5.1';

/* Berkeley Earth: 22 µg/m³ for a day ≈ 1 cigarette. Delhi 2024 average: 91.6 µg/m³ (IQAir). */
const CIGS_PER_DAY = 91.6 / 22;
const cigsFor = (y) => Math.round((y * 365 * CIGS_PER_DAY) / 100) * 100;
const dmgFor = (y) => Math.min(1, Math.max(0, y) / 30) ** 0.75;

const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;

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
const updateSky = buildSkyline($('#sky'));
updateSky(0, 0, 0, 0);   // clean sky until the 3D scene takes over (and as the look when WebGL is missing)
const frontHaze = $('#stage .haze');
const loading = $('#loading');
const DEBUG = /[?&]debug/.test(location.search);
const say = (m) => { if (!DEBUG) return; loading.hidden = false; loading.textContent += ' | ' + m; };
if (DEBUG) addEventListener('error', (e) => say('ERR ' + e.message));

/* ---------- Three.js ---------- */
const canvas = $('#scene');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' }); }
catch (err) { loading.hidden = true; say('no WebGL: ' + err.message); }

if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  if (DEBUG) renderer.debug.onShaderError = (gl, prog, vs, fs) => say('SHADER ' + (gl.getShaderInfoLog(vs) || '') + (gl.getShaderInfoLog(fs) || '').slice(0, 300));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const FOG_CLEAN = new THREE.Color('#eef0ee'), FOG_SMOG = new THREE.Color('#cdbd98');
  scene.fog = new THREE.FogExp2(FOG_CLEAN.clone(), 0.012);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  scene.add(new THREE.HemisphereLight('#ffffff', '#a8957f', 1.1));
  const key = new THREE.DirectionalLight('#fff1e2', 2.3); key.position.set(3, 5, 6); scene.add(key);
  const fillL = new THREE.DirectionalLight('#e3ebff', 0.8); fillL.position.set(-4, 2, 3); scene.add(fillL);
  const rim = new THREE.DirectionalLight('#ffd9c4', 1.6); rim.position.set(-2, 4, -6); scene.add(rim);

  /* The person: model units are centimetres, 181 cm tall, facing +z. */
  const S = 0.025, FEET = -2.25;
  const person = new THREE.Group();
  person.scale.setScalar(S);
  person.position.y = FEET;
  scene.add(person);

  // soft contact shadow under the feet
  {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(40,30,20,.55)'); g.addColorStop(1, 'rgba(40,30,20,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = FEET + 0.005; scene.add(m);
  }

  /* ---- Procedural textures ---- */
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bumpTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const r = 3 + rand() * 9, px = rand() * 512, py = rand() * 512;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
    return t;
  })();

  /* ---- Lungs: pink, then soot patches, then fully black ---- */
  const uDamage = { value: 0 };
  const lungMat = new THREE.MeshPhysicalMaterial({
    color: '#f2878c', roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.35,
    sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffc4c4'),
    bumpMap: bumpTex, bumpScale: 1.2, envMapIntensity: 0.8,
    emissive: new THREE.Color('#3d0a0c'), emissiveIntensity: 0.6, fog: false,
  });
  lungMat.onBeforeCompile = (sh) => {
    sh.uniforms.uDamage = uDamage;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObj; uniform float uDamage;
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
float th = 1.02 - uDamage*1.25;
float spot = smoothstep(th, th+0.07, n);
vec3 soot = vec3(0.03,0.025,0.022)*(0.6+0.8*fbm(vObj*20.0));
diffuseColor.rgb = mix(diffuseColor.rgb, soot, spot*0.97);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.01,0.009)*(0.6+0.8*fbm(vObj*9.0)), smoothstep(0.45,0.95,uDamage));`);
  };

  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const SEG = mobile ? 96 : 150;
  const makeLung = (side) => {
    const g = new THREE.SphereGeometry(1, SEG, SEG);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const { x, y, z } = v;
      const h = (y + 1) / 2;
      const s = 0.6 + 0.42 * (1 - h) ** 0.8;
      let X = x * s * 0.88, Z = z * s * 0.72, Y = y * 1.55;
      const b = sstep(-0.25, -1, y);
      Y += b * 0.55 * (1 - (x * x + z * z));
      if (X * side < 0) {
        X *= 0.48;
        X += side * 0.14 * Math.exp(-(((Y - 0.1) / 0.38) ** 2)) * Math.exp(-((Z / 0.32) ** 2));
        if (side > 0 && Z > -0.05 && Y < 0.25) X += side * 0.24 * sstep(-0.05, 0.35, Z) * sstep(0.25, -0.35, Y) * sstep(-1.4, -0.9, Y);
      }
      if (Z > 0) Z *= 0.86;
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
    m.renderOrder = 1;
    return m;
  };
  // lungs in centimetres inside the chest: about 25 cm tall and 29 cm across
  const lungs = new THREE.Group();
  lungs.scale.set(8.4, 7.6, 10.5);
  lungs.position.set(0, 129.5, -0.5);
  person.add(lungs);
  const lungL = makeLung(1), lungR = makeLung(-1);
  lungs.add(lungL, lungR);

  const AIR_CLEAN = new THREE.Color('#f4d6cc'), AIR_DIRTY = new THREE.Color('#2a2220');
  const airMat = new THREE.MeshPhysicalMaterial({ color: AIR_CLEAN.clone(), roughness: 0.38, clearcoat: 0.5, envMapIntensity: 0.6, fog: false });
  const ringMat = new THREE.MeshPhysicalMaterial({ color: '#fbe9e2', roughness: 0.3, clearcoat: 0.7, envMapIntensity: 0.6, fog: false });
  const tubeR = (a, b, r0, r1) => {
    const curve = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5), b);
    const geo = new THREE.TubeGeometry(curve, 12, 1, 10, false);
    const pos = geo.attributes.position, P = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.floor(i / 11) / 12;
      curve.getPointAt(Math.min(1, t), C);
      P.fromBufferAttribute(pos, i).sub(C).multiplyScalar(r0 + (r1 - r0) * t);
      pos.setXYZ(i, C.x + P.x, C.y + P.y, C.z + P.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, airMat); m.renderOrder = 1; return m;
  };
  const carina = new THREE.Vector3(0, 1.0, 0);
  lungs.add(tubeR(new THREE.Vector3(0, 2.55, 0), carina, 0.14, 0.13));
  for (let yy = 1.12; yy < 2.5; yy += 0.11) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.026, 8, 32), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(0, yy, 0); ring.renderOrder = 1; lungs.add(ring);
  }
  for (const s of [-1, 1]) lungs.add(tubeR(carina, new THREE.Vector3(s * 0.62, 0.3, 0), 0.11, 0.09));


  /* ---- Real anatomy: lobes, bronchial tree, vessels, heart (BodyParts3D, CC BY-SA 2.1 JP) ---- */
  const lobeMat = new THREE.MeshPhysicalMaterial({
    color: '#ee8f93', roughness: 0.45, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.3,
    sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffd0d0'), envMapIntensity: 0.9,
    emissive: new THREE.Color('#3a0a0c'), emissiveIntensity: 0.5, transparent: true, opacity: 0.8, fog: false,
  });
  lobeMat.onBeforeCompile = (sh) => {
    sh.uniforms.uDamage = uDamage;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position * 0.14;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObj; uniform float uDamage;
float h3(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int k=0;k<5;k++){s+=a*vn(p);p*=2.03;a*=.5;}return s;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float lob = fbm(vObj*5.0);
diffuseColor.rgb *= 0.8 + 0.34*lob;
float cell = abs(vn(vObj*30.0)-0.5);
diffuseColor.rgb *= 0.82 + 0.18*smoothstep(0.0,0.05,cell);
float n = fbm(vObj*3.0+7.0) + 0.18*fbm(vObj*15.0);
float th = 1.02 - uDamage*1.25;
float spot = smoothstep(th, th+0.07, n);
vec3 soot = vec3(0.03,0.025,0.022)*(0.6+0.8*fbm(vObj*20.0));
diffuseColor.rgb = mix(diffuseColor.rgb, soot, spot*0.97);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.01,0.009)*(0.6+0.8*fbm(vObj*9.0)), smoothstep(0.45,0.95,uDamage));
diffuseColor.a = mix(diffuseColor.a, 1.0, max(spot, smoothstep(0.3,0.7,uDamage)));`);
  };
  const organMats = {
    airway: new THREE.MeshPhysicalMaterial({ color: '#f1e4d6', roughness: 0.4, clearcoat: 0.5, envMapIntensity: 0.7, fog: false }),
    artery: new THREE.MeshPhysicalMaterial({ color: '#4d6fc0', roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.7, fog: false }),
    vein: new THREE.MeshPhysicalMaterial({ color: '#c23a3e', roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.7, fog: false }),
    heart: new THREE.MeshPhysicalMaterial({ color: '#8f2b2b', roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.8, fog: false }),
  };
  const ORGAN_BASE = Object.fromEntries(Object.entries(organMats).map(([k, m]) => [k, m.color.clone()]));
  const ORGAN_SOOT = new THREE.Color('#2a2420');
  const organs = new THREE.Group();     // pivot at the middle of the lungs, for breathing
  organs.position.set(0, 126, 0);
  organs.visible = false;
  person.add(organs);
  let organsReady = false;
  new GLTFLoader().load(`${document.documentElement.dataset.organs || 'assets/organs/'}lungs.glb`, (g) => {
    g.scene.position.set(0, -126, 0);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.name;
      o.material = n.startsWith('lobe') ? lobeMat
        : /trachea|bronchi/.test(n) ? organMats.airway
        : /artery/.test(n) ? organMats.artery
        : /vein/.test(n) ? organMats.vein : organMats.heart;
      o.renderOrder = n.startsWith('lobe') ? 1.5 : 1;
    });
    organs.add(g.scene);
    organs.visible = true;
    lungs.visible = false;     // the drawn lungs were the stand-in until the real ones load
    organsReady = true;
  });
  // light the organs from the front of the chest
  const chestLight = new THREE.PointLight('#fff2ea', 2.2, 2.2, 2);
  chestLight.position.set(0, 128, 45);
  person.add(chestLight);

  /* ---- Air entering through the nose on every breath (cm, person space) ---- */
  const airPath = (s) => new THREE.CatmullRomCurve3([
    [0, 166, 42], [0, 165.3, 17], [0, 163.5, 9], [0, 156, 2], [0, 146, -0.6], [0, 134, -0.8], [s * 4, 130, -0.8], [s * 7.5, 125, 0],
  ].map((q) => new THREE.Vector3(...q)));
  const paths = [airPath(-1), airPath(1)];
  const AN = mobile ? 260 : 420;
  const aPos = new Float32Array(AN * 3), aOff = new Float32Array(AN), aJit = new Float32Array(AN * 3);
  for (let i = 0; i < AN; i++) { aOff[i] = rand(); aJit.set([(rand() - 0.5) * 2.2, (rand() - 0.5) * 2.2, (rand() - 0.5) * 2.2], i * 3); }
  const aGeo = new THREE.BufferGeometry();
  aGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const aMat = new THREE.PointsMaterial({ size: 0.028, map: dot, color: '#7a6a55', transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const airPts = new THREE.Points(aGeo, aMat); airPts.renderOrder = 4; airPts.frustumCulled = false; person.add(airPts);
  const tmp = new THREE.Vector3();
  const DUST_CLEAN = new THREE.Color('#9c8a70'), DUST_DIRTY = new THREE.Color('#2b2218');

  /* ---- Smog hanging in the air ---- */
  const N = mobile ? 1400 : 3200;
  const sPos = new Float32Array(N * 3), sBase = new Float32Array(N * 3), sPh = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = 1.4 + rand() * 9, a = rand() * Math.PI * 2;
    sBase.set([Math.cos(a) * r, (rand() - 0.5) * 8, Math.sin(a) * r - 1.5], i * 3);
    sPh[i] = rand() * 100;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sMat = new THREE.PointsMaterial({ size: 0.06, map: dot, color: '#6f5e46', transparent: true, opacity: 0.15, depthWrite: false });
  const smogPts = new THREE.Points(sGeo, sMat); smogPts.frustumCulled = false; scene.add(smogPts);

  /* ---- The realistic human (Microsoft Rocketbox avatar, MIT License) ---- */
  const uXray = { value: 0.6 }, uBreath = { value: 0 }, uSkinD = { value: 0 };
  const bones = {};
  const rest = new Map();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
  const rotW = (bone, axis, ang) => {
    bone.parent.getWorldQuaternion(qa);
    bone.getWorldQuaternion(qb);
    bone.quaternion.copy(qa.invert().multiply(qc.setFromAxisAngle(axis, ang)).multiply(qb));
    bone.updateMatrixWorld(true);
  };
  const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);

  // W is the posed vertex in person space (cm). The chest window and the breath both use it.
  const WIN = `
float xwin(vec3 W){ vec2 q = (W.xy - vec2(0.0,127.0)) / vec2(17.0,19.5); return (1.0 - smoothstep(0.8,1.0,length(q))) * smoothstep(-4.0,4.0,W.z); }`;
  const patchVertex = (sh) => {
    sh.uniforms.uBreath = uBreath;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uBreath;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vW = vec3(transformed.x, transformed.z, -transformed.y);
float cw = exp(-pow((vW.y-125.0)/15.0,2.0)) * smoothstep(-6.0,8.0,vW.z) * exp(-pow(vW.x/19.0,2.0));
transformed += normalize(objectNormal) * uBreath * cw;
vW = vec3(transformed.x, transformed.z, -transformed.y);`);
  };
  const greyDamage = `#include <color_fragment>
float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum)*vec3(.95,.92,.86), uSkinD*0.5);
diffuseColor.rgb *= 1.0 - uSkinD*0.12;`;

  const texLoader = new THREE.TextureLoader();
  const RES = 2048, RES_ROUGH = mobile ? 1024 : 2048;
  const ASSETS = document.documentElement.dataset.assets || 'assets/human/';
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (name, srgb) => {
    const t = texLoader.load(`${ASSETS}${name}_${/rough/.test(name) ? RES_ROUGH : RES}.jpg`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const skinMat = (part) => {
    const m = new THREE.MeshPhysicalMaterial({
      map: tex(`${part}_color`, true), normalMap: tex(`${part}_normal`), roughnessMap: tex(`${part}_rough`),
      roughness: 1, metalness: 0, sheen: part === 'head' ? 0.35 : 0.12, sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#ffcfb3'), envMapIntensity: 0.45, specularIntensity: 0.6,
      transparent: part === 'body', depthWrite: true,
    });
    m.onBeforeCompile = (sh) => {
      patchVertex(sh);
      sh.uniforms.uXray = uXray; sh.uniforms.uSkinD = uSkinD;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uXray; uniform float uSkinD;${WIN}`)
        .replace('#include <color_fragment>', greyDamage);
      if (part === 'body') {
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
float xw = xwin(vW) * uXray;
gl_FragColor.a *= 1.0 - 0.97*xw;
float edge = xw * (1.0 - xw) * 4.0;
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.75,0.2,0.2), edge*0.1*uXray);`);
      }
    };
    return m;
  };

  const mgr = new THREE.LoadingManager();
  mgr.addHandler(/\.tga$/i, { setPath() { return this; }, setCrossOrigin() { return this; }, load() { return new THREE.Texture(); } });
  new FBXLoader(mgr).load(`${ASSETS}human.fbx`, (obj) => {
    const drop = [];
    obj.traverse((o) => { if (o.isLight) drop.push(o); if (o.isBone) bones[o.name] = o; });
    drop.forEach((o) => o.parent.remove(o));
    const skin = obj.getObjectByProperty('isSkinnedMesh', true);
    person.add(obj);
    obj.updateMatrixWorld(true);

    // relaxed arms instead of the A-pose
    rotW(bones.Bip01_L_UpperArm, AZ, -0.66); rotW(bones.Bip01_R_UpperArm, AZ, 0.66);
    rotW(bones.Bip01_L_Forearm, AX, -0.2); rotW(bones.Bip01_R_Forearm, AX, -0.2);
    for (const n of ['Bip01_L_Clavicle', 'Bip01_R_Clavicle', 'Bip01_Neck']) rest.set(n, bones[n].quaternion.clone());
    rest.set('noseScale', bones.Bip01_MNose.scale.clone());

    const old = Array.isArray(skin.material) ? skin.material : [skin.material];
    const mats = old.map((m) => skinMat(/head/i.test(m.name) ? 'head' : 'body'));
    old.forEach((m) => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); });
    skin.material = mats;
    skin.frustumCulled = false;
    skin.renderOrder = 3;

    // inside of the chest, seen through the window
    const cavMat = new THREE.MeshStandardMaterial({ color: '#4a2320', emissive: new THREE.Color('#2a0e0c'), roughness: 0.9, side: THREE.BackSide, fog: false });
    cavMat.onBeforeCompile = (sh) => {
      patchVertex(sh);
      sh.uniforms.uXray = uXray;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uXray;${WIN}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (xwin(vW)*uXray < 0.04) discard;');
    };
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const cavity = new THREE.SkinnedMesh(skin.geometry, old.map((m) => (/head/i.test(m.name) ? hidden : cavMat)));
    cavity.bind(skin.skeleton, skin.bindMatrix);
    cavity.position.copy(skin.position); cavity.quaternion.copy(skin.quaternion); cavity.scale.copy(skin.scale);
    cavity.frustumCulled = false; cavity.renderOrder = 2;
    skin.parent.add(cavity);

    loading.hidden = true;
    say('model ok, verts ' + skin.geometry.attributes.position.count);
  }, undefined, (err) => { loading.hidden = true; say('model failed ' + (err && err.message)); });

  /* ---- The journey: a camera stop and a year for each section ---- */
  const STOPS = [
    [[0, 0.35, 8.2], [0, 0.2, 0]],
    [[1.05, 1.95, 2.2], [0, 1.82, 0.2]],
    [[-1.5, 1.35, 3.3], [0, 1.05, 0]],
    [[1.25, 1.1, 2.8], [0, 1.0, 0]],
    [[-0.85, 1.0, 2.2], [0, 0.92, 0]],
    [[0, 0.95, 2.05], [0, 0.92, 0]],
    [[0, 0.8, 4.1], [0, 0.8, 0]],
    [[-2.1, 0.4, 7.2], [0, 0.15, 0]],
    [[0, 0.3, 7.8], [0, 0.1, 0]],
  ];
  const sections = [...document.querySelectorAll('section[data-step]')];
  const YEARS = sections.map((s) => (s.dataset.year === undefined ? null : +s.dataset.year));
  const TRY = sections.findIndex((s) => s.id === 'try');
  const fill = $('#meterFill');
  const A = new THREE.Vector3(), B = new THREE.Vector3(), look = new THREE.Vector3();
  let narrow = innerWidth < 820;
  let stepF = 0, smooth = 0, mx = 0, my = 0, paused = reduce, userD = 0, lastHud = '', prog = 0;
  const motionBtn = $('#motion');
  const syncBtn = () => { motionBtn.textContent = paused ? 'Play motion' : 'Pause motion'; motionBtn.setAttribute('aria-pressed', String(paused)); };
  syncBtn();
  motionBtn.addEventListener('click', () => { paused = !paused; syncBtn(); });

  const readScroll = () => {
    const mid = narrow ? innerHeight * 0.78 : innerHeight / 2;   // on phones the text sits under the pinned body
    let f = 0;
    for (let i = 0; i < sections.length; i++) {
      const r = sections[i].getBoundingClientRect();
      if (r.top <= mid) f = i + Math.min(1, (mid - r.top) / Math.max(1, r.height));
    }
    stepF = Math.min(sections.length - 1, Math.max(0, f - 0.5));
    prog = Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
  };
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; } });

  const resize = () => {
    narrow = innerWidth < 820;
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = narrow ? 40 : 38;
    if (narrow) camera.clearViewOffset();
    else camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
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
    if (narrow) {
      // phones: the body stays pinned and framed the same way; only the years change
      look.set(0, 1.18, 0);
      camera.position.set(0, 1.3, 3.9 * Math.max(1, 0.62 / camera.aspect));
    } else {
      look.fromArray(STOPS[i0][1]).lerp(B.fromArray(STOPS[i1][1]), e);
      A.fromArray(STOPS[i0][0]).lerp(B.fromArray(STOPS[i1][0]), e);
      camera.position.copy(A).add(B.set(mx * 0.4, -my * 0.3, 0));
    }
    camera.lookAt(look);

    const yr = yearAt(smooth);
    const tryW = THREE.MathUtils.clamp(1 - Math.abs(smooth - TRY) * 1.6, 0, 1);
    const d = THREE.MathUtils.clamp(dmgFor(yr) + (userD - dmgFor(yr)) * tryW, 0, 1);

    const hud = tryW > 0.5 ? (years ? `Year ${years}` : 'Day 1') : (yr < 0.5 ? 'Day 1' : `Year ${Math.round(yr)}`);
    const hudY = tryW > 0.5 ? years : Math.round(yr);
    const hudText = hud + '|' + (hudY ? `≈ ${cigsFor(hudY).toLocaleString('en-IN')} cigarettes' worth` : 'in Delhi');
    if (hudText !== lastHud) { lastHud = hudText; const [a, b] = hudText.split('|'); hudYear.textContent = a; hudCigs.textContent = b; }

    uDamage.value = d;
    uSkinD.value = d;
    uXray.value = Math.min(1, 0.6 + smooth * 0.4);
    lungMat.roughness = 0.42 + d * 0.4;
    lungMat.clearcoat = 0.55 - d * 0.4;
    lungMat.envMapIntensity = 0.8 * (1 - d * 0.75);
    lungMat.sheen = 1 - d * 0.85;
    lungMat.specularIntensity = 1 - d * 0.75;
    lungMat.sheenColor.set('#ffc4c4').lerp(AIR_DIRTY, d);
    lungMat.emissiveIntensity = 0.6 * (1 - d);
    airMat.color.copy(AIR_CLEAN).lerp(AIR_DIRTY, d * 0.85);
    lobeMat.roughness = 0.45 + d * 0.4;
    lobeMat.clearcoat = 0.6 - d * 0.45;
    lobeMat.envMapIntensity = 0.9 * (1 - d * 0.75);
    lobeMat.sheen = 1 - d * 0.85;
    lobeMat.specularIntensity = 1 - d * 0.75;
    lobeMat.emissiveIntensity = 0.5 * (1 - d);
    for (const k in organMats) organMats[k].color.copy(ORGAN_BASE[k]).lerp(ORGAN_SOOT, d * (k === 'airway' ? 0.85 : 0.35));
    scene.fog.color.copy(FOG_CLEAN).lerp(FOG_SMOG, d);
    scene.fog.density = 0.012 + d * 0.03;
    fill.style.width = `${Math.round(d * 100)}%`;
    frontHaze.style.opacity = (d * 0.55).toFixed(3);
    updateSky(d, prog, mx, my);

    // breathing: chest rises, lungs fill; shallower and faster as damage grows. Breathe = one deep breath.
    const rate = 1.4 + d * 0.5, amp = 1 - d * 0.55;
    const deep = pulse > 0 ? Math.sin((1 - pulse) * Math.PI) * 1.8 : 0;
    const br = Math.sin(t * rate) * amp + deep;          // about -1 .. 2.8
    const inhale = Math.max(0, Math.cos(t * rate)) + pulse;
    uBreath.value = (br + 1) * 0.75;                     // cm of chest rise
    for (const L of [lungL, lungR]) { const s = 1 + br * 0.035; L.scale.set(s, 1 + br * 0.05, s); }
    { const s = 1 + br * 0.03; organs.scale.set(s, 1 + br * 0.04, s); }
    if (bones.Bip01_Neck) {
      const lift = (br + 1) * 0.018;
      for (const [n, sgn] of [['Bip01_L_Clavicle', 1], ['Bip01_R_Clavicle', -1]]) {
        bones[n].quaternion.copy(rest.get(n)); bones[n].updateMatrixWorld(true);
        rotW(bones[n], AZ, lift * sgn);
      }
      bones.Bip01_Neck.quaternion.copy(rest.get('Bip01_Neck')); bones.Bip01_Neck.updateMatrixWorld(true);
      rotW(bones.Bip01_Neck, AX, d * 0.16 - (br + 1) * 0.01);   // the head droops a little more each year
      const ns = rest.get('noseScale');
      bones.Bip01_MNose.scale.set(ns.x * (1 + inhale * 0.07), ns.y, ns.z * (1 + inhale * 0.03));
    }
    person.rotation.y = narrow ? Math.sin(t * 0.15) * 0.08 : Math.sin(t * 0.15) * 0.16 + mx * 0.25;

    // air particles stream in through the nose while breathing in
    aMat.opacity = Math.min(0.95, (0.35 + d * 0.6) * Math.min(1, inhale + 0.15));
    aMat.color.copy(DUST_CLEAN).lerp(DUST_DIRTY, d);
    for (let n = 0; n < AN; n++) {
      const u = (aOff[n] + t * rate * 0.14 * (1 + pulse * 2)) % 1;
      paths[n & 1].getPointAt(u, tmp);
      const j = n * 3, spread = 1 - u * 0.7;
      aPos[j] = tmp.x + aJit[j] * spread; aPos[j + 1] = tmp.y + aJit[j + 1] * spread; aPos[j + 2] = tmp.z + aJit[j + 2] * spread;
    }
    aGeo.attributes.position.needsUpdate = true;

    sMat.opacity = 0.1 + d * 0.5;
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
