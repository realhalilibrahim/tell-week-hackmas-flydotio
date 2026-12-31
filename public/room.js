// The room on screen: lamp, dial, snow and the houses across the street. One lit window is one week told.
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-aspect-ratio: 1/1)');
export const ANGLES = [-64, -32, 0, 32, 64];

// Window places, in percent of each picture.
const HOUSES = {
  tall: [[30.4, 49.4], [44.7, 49.2], [57, 46.4], [35.2, 49.4], [65.1, 48.2], [49.6, 49.4], [30, 43.3], [60.6, 46.4], [40, 49.2], [56.8, 49.3], [70.2, 46.6], [70.2, 49.4]],
  wide: [[12.2, 49.6], [28, 54.2], [20.1, 49], [35.8, 50.2], [16.2, 53.4], [23.7, 48.7], [30.5, 51], [38, 53.4], [13.8, 52.9], [25.6, 53.6], [33.2, 53.8], [41, 54]],
};
const windows = Array.from({ length: 12 }, () => $('houses').appendChild(document.createElement('i')));
function place() {
  HOUSES[wide.matches ? 'wide' : 'tall'].forEach(([x, y], n) => Object.assign(windows[n].style, { left: `${x}%`, top: `${y}%` }));
}
place();
wide.addEventListener('change', place);

/** Lights the windows of the weeks told so far. After twelve weeks the street starts again. */
export function light(weeks, now = null) {
  const shown = weeks > 12 ? ((weeks - 1) % 12) + 1 : weeks;
  windows.forEach((w, n) => { w.classList.toggle('lit', n < shown); w.classList.toggle('now', now !== null && n === (now - 1) % 12); });
}

$('marks').innerHTML = ANGLES.map((a) => `<path d="M50 5v9" transform="rotate(${a} 50 50)"/>`).join('');
export const lamp = (on) => document.body.classList.toggle('night', !on);
export const dial = (on) => document.body.classList.toggle('off', !on);
export const needle = (angle) => { $('needle').style.transform = `rotate(${angle}deg)`; };
let swing = 0;
export function listenNeedle(level) {
  document.body.classList.add('live');
  swing += (level - swing) * 0.35;
  needle(-64 + swing * 128);
}
export const restNeedle = (angle = 0) => { document.body.classList.remove('live'); swing = 0; needle(angle); };

const canvas = $('snow');
const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 2, v: 0.0005 + Math.random() * 0.0011 }));
let last = 0;
function snow(time) {
  const { clientWidth: w, clientHeight: h } = canvas;
  const scale = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
  const step = Math.min(3, (time - last) / 16.7 || 1);
  last = time;
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#fff';
  for (const f of flakes) {
    c.globalAlpha = 0.3 + f.r / 5;
    c.beginPath();
    c.arc((f.x + Math.sin(f.y * 9 + f.r * 7) * 0.012) * w, f.y * h, f.r, 0, 7);
    c.fill();
    f.y += f.v * step;
    if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
  }
  if (!calm.matches) requestAnimationFrame(snow);
}
requestAnimationFrame(snow);
