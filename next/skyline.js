/* Delhi skyline in three parallax layers, drawn as simple silhouettes.
   Landmarks: Qutub Minar, India Gate, Lotus Temple, Jama Masjid, a Metro viaduct. */

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const f = (n) => Math.round(n * 10) / 10;

function blocks(x0, x1, base, hMin, hMax, wMin, wMax) {
  let d = '', x = x0;
  while (x < x1) {
    const w = wMin + rnd() * (wMax - wMin), h = hMin + rnd() * (hMax - hMin);
    d += `M${f(x)} ${base}V${f(base - h)}H${f(x + w)}V${base}Z`;
    if (rnd() < 0.4) { // rooftop water tank
      const tw = 8 + rnd() * 10, tx = x + rnd() * Math.max(1, w - tw), th = 6 + rnd() * 6;
      d += `M${f(tx)} ${f(base - h)}v${f(-th)}h${f(tw)}v${f(th)}Z`;
    }
    x += w + rnd() * 5;
  }
  return d;
}

function qutub(cx, base, h) {
  const w0 = h * 0.12, w1 = h * 0.05;
  let d = `M${f(cx - w0 / 2)} ${base}L${f(cx - w1 / 2)} ${f(base - h)}H${f(cx + w1 / 2)}L${f(cx + w0 / 2)} ${base}Z`;
  for (const k of [0.3, 0.52, 0.7, 0.86]) {
    const y = base - h * k, w = w0 + (w1 - w0) * k + h * 0.035;
    d += `M${f(cx - w / 2)} ${f(y)}h${f(w)}v${f(h * 0.02)}h${f(-w)}Z`;
  }
  const y = base - h;
  d += `M${f(cx - w1 * 0.35)} ${f(y)}v${f(-h * 0.05)}h${f(w1 * 0.7)}v${f(h * 0.05)}Z`;
  d += `M${f(cx - w1 * 0.45)} ${f(y - h * 0.05)}Q${f(cx)} ${f(y - h * 0.11)} ${f(cx + w1 * 0.45)} ${f(y - h * 0.05)}Z`;
  return d;
}

function indiaGate(cx, base, w, h) {
  const bh = h * 0.72;
  let d = `M${f(cx - w / 2)} ${base}V${f(base - bh)}H${f(cx + w / 2)}V${base}Z`;
  d += `M${f(cx - w * 0.53)} ${f(base - bh)}h${f(w * 1.06)}v${f(-h * 0.05)}h${f(-w * 1.06)}Z`;
  d += `M${f(cx - w * 0.36)} ${f(base - bh - h * 0.05)}v${f(-h * 0.13)}h${f(w * 0.72)}v${f(h * 0.13)}Z`;
  d += `M${f(cx - w * 0.16)} ${f(base - bh - h * 0.18)}v${f(-h * 0.05)}h${f(w * 0.32)}v${f(h * 0.05)}Z`;
  d += `M${f(cx - w * 0.1)} ${f(base - bh - h * 0.23)}Q${f(cx)} ${f(base - bh - h * 0.31)} ${f(cx + w * 0.1)} ${f(base - bh - h * 0.23)}Z`;
  // arches (holes, even-odd)
  const arch = (x, aw, ah) => `M${f(x - aw / 2)} ${base}V${f(base - ah + aw / 2)}A${f(aw / 2)} ${f(aw / 2)} 0 0 1 ${f(x + aw / 2)} ${f(base - ah + aw / 2)}V${base}Z`;
  d += arch(cx, w * 0.38, bh * 0.74);
  d += arch(cx - w * 0.36, w * 0.11, bh * 0.42) + arch(cx + w * 0.36, w * 0.11, bh * 0.42);
  return d;
}

function lotus(cx, base, w, h) {
  const petal = (px, pw, ph) => `M${f(px - pw / 2)} ${base}Q${f(px - pw * 0.56)} ${f(base - ph * 0.55)} ${f(px)} ${f(base - ph)}Q${f(px + pw * 0.56)} ${f(base - ph * 0.55)} ${f(px + pw / 2)} ${base}Z`;
  const tiers = [];
  for (const [n, span, ph] of [[5, 0.5, 1], [7, 0.78, 0.74], [9, 1, 0.46]]) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const px = cx - (w * span) / 2 + ((i + 0.5) / n) * w * span;
      const lean = (px - cx) / (w / 2);
      d += petal(px, (w * span) / n * 1.5, h * ph * (1 - Math.abs(lean) * 0.25));
    }
    tiers.push(d);
  }
  tiers.push(`M${f(cx - w * 0.62)} ${base}v${f(-h * 0.06)}h${f(w * 1.24)}v${f(h * 0.06)}Z`);
  return tiers;
}

function masjid(cx, base, w, h) {
  const bh = h * 0.34;
  let d = `M${f(cx - w / 2)} ${base}V${f(base - bh)}H${f(cx + w / 2)}V${base}Z`;
  const dome = (x, r, y) => `M${f(x - r)} ${f(y)}C${f(x - r)} ${f(y - r * 1.15)} ${f(x - r * 0.2)} ${f(y - r * 1.3)} ${f(x)} ${f(y - r * 1.75)}C${f(x + r * 0.2)} ${f(y - r * 1.3)} ${f(x + r)} ${f(y - r * 1.15)} ${f(x + r)} ${f(y)}Z`
    + `M${f(x - 1.2)} ${f(y - r * 1.74)}v${f(-r * 0.4)}h2.4v${f(r * 0.4)}Z`;
  d += dome(cx, w * 0.17, base - bh) + dome(cx - w * 0.3, w * 0.11, base - bh) + dome(cx + w * 0.3, w * 0.11, base - bh);
  for (const s of [-1, 1]) {
    const x = cx + s * (w / 2 + w * 0.03), mw = w * 0.05;
    d += `M${f(x - mw / 2)} ${base}V${f(base - h)}H${f(x + mw / 2)}V${base}Z`;
    for (const k of [0.45, 0.72]) d += `M${f(x - mw)} ${f(base - h * k)}h${f(mw * 2)}v${f(h * 0.025)}h${f(-mw * 2)}Z`;
    d += dome(x, mw * 0.8, base - h);
  }
  return d;
}

function metro(x0, x1, base, deckY) {
  let d = `M${x0} ${deckY}H${x1}v14H${x0}Z`;
  for (let x = x0 + 40; x < x1; x += 150) d += `M${x} ${deckY + 14}h14v${base - deckY - 14}h-14Z`;
  // a train on the deck
  d += `M${x0 + 1350} ${deckY}v-20q0-6 6-6h560q12 0 18 14l4 12Z`;
  return d;
}

function trees(x0, x1, base) {
  let d = '';
  for (let x = x0; x < x1; x += 30 + rnd() * 70) {
    const r = 12 + rnd() * 16, y = base - r * 1.4;
    d += `M${f(x - 2)} ${base}v${f(-r * 0.8)}h4v${f(r * 0.8)}Z`;
    d += `M${f(x - r)} ${f(y)}a${f(r)} ${f(r * 0.85)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r * 0.85)} 0 1 0 ${f(-r * 2)} 0Z`;
  }
  return d;
}

const W = 3200, H = 420, B = H;
const svg = (inner) => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMax meet" xmlns="http://www.w3.org/2000/svg" focusable="false">${inner}</svg>`;

export function buildSkyline(root) {
  const far = blocks(0, W, B, 30, 90, 30, 80);
  const lot = lotus(2150, B, 300, 150);
  const farSvg = svg(`<path d="${far}"/><path d="${qutub(520, B, 360)}"/>`
    + lot.map((d) => `<path d="${d}"/>`).join('')
    + lot.slice(0, 3).map((d) => `<path d="${d}" fill="none" class="petal-line"/>`).join(''));
  const midSvg = svg(`<path d="${blocks(0, W, B, 20, 70, 40, 110)}"/><path fill-rule="evenodd" d="${indiaGate(1250, B, 230, 300)}"/><path d="${masjid(2780, B, 360, 260)}"/>`);
  const nearSvg = svg(`<path d="${metro(-10, W + 10, B, 250)}"/><path d="${trees(0, W, B)}"/><path d="${blocks(0, W, B, 10, 60, 50, 140)}"/>`);
  root.innerHTML = `
    <div class="sun"></div>
    <div class="layer far">${farSvg}</div>
    <div class="smog s1"></div>
    <div class="layer mid">${midSvg}</div>
    <div class="smog s2"></div>
    <div class="layer near">${nearSvg}</div>
    <div class="smog s3"></div>`;

  const L = {
    far: root.querySelector('.far'), mid: root.querySelector('.mid'), near: root.querySelector('.near'),
    s1: root.querySelector('.s1'), s2: root.querySelector('.s2'), s3: root.querySelector('.s3'), sun: root.querySelector('.sun'),
  };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const C = {
    top: [[205, 226, 238], [178, 165, 136]], bottom: [[247, 243, 236], [222, 207, 172]],
    far: [[176, 186, 194], [170, 154, 122]], mid: [[146, 156, 164], [138, 120, 92]], near: [[120, 128, 134], [104, 90, 70]],
  };
  let lastD = -1, spans = [0, 0, 0];
  const layers = [L.far, L.mid, L.near];
  const measure = () => { spans = layers.map((el) => Math.max(0, el.firstElementChild.getBoundingClientRect().width - innerWidth)); };
  addEventListener('resize', measure);
  measure();

  return function update(d, p, mx, my) {
    if (Math.abs(d - lastD) > 0.004) {
      lastD = d;
      root.style.background = `linear-gradient(${rgb(mix(...C.top, d))}, ${rgb(mix(...C.bottom, d))} 70%)`;
      L.far.style.color = rgb(mix(...C.far, d));
      L.mid.style.color = rgb(mix(...C.mid, d));
      L.near.style.color = rgb(mix(...C.near, d));
      L.far.style.opacity = (0.85 - d * 0.5).toFixed(3);
      L.mid.style.opacity = (0.92 - d * 0.3).toFixed(3);
      L.s1.style.opacity = (0.15 + d * 0.85).toFixed(3);
      L.s2.style.opacity = (0.1 + d * 0.8).toFixed(3);
      L.s3.style.opacity = (0.05 + d * 0.7).toFixed(3);
      L.sun.style.opacity = (0.95 - d * 0.45).toFixed(3);
      L.sun.style.background = `radial-gradient(circle, ${rgb(mix([255, 252, 236], [236, 150, 80], d))} 0 38%, rgba(255,240,200,${(0.5 - d * 0.35).toFixed(2)}) 40%, transparent 70%)`;
    }
    for (const [i, k, dy] of [[0, 0.45, 10], [1, 0.7, 24], [2, 1, 44]]) {
      const el = layers[i], span = spans[i];
      el.style.transform = `translate3d(${(-span * p * k - mx * 14 * k).toFixed(1)}px, ${(p * dy - my * 6 * k).toFixed(1)}px, 0)`;
    }
  };
}
