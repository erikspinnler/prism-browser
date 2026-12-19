/*
  Prism – die Prisma-Figur (Hairline)
  -----------------------------------
  Ein Glasprisma aus Linien auf einer dünnen Platte: ein Strahl kommt von links und fächert sich in fünf.
  Die Maus dreht das Prisma, der Fächer schwenkt mit, der Strahl unter der Maus leuchtet.
  Läuft auf dem Hairline-Kernel (ui/vendor/hairline-kernel.js, MIT) und rechnet nur, solange sich
  etwas bewegt (eine gemeinsame Bildschleife, schläft ausserhalb des Bildschirms).

  Prism.motion.figure(el) setzt sie ein; Farben kommen aus dem Theme (--hairline-* in base.css).
*/
(function (global) {
  'use strict';
  if (!global.HL) return;
  const HL = global.HL;
  let spec = null;
  const define = (s) => { spec = s; };

/**
 * Prism: a glass prism with rounded edges on a thin plate. One ray comes in
 * from the left, enters the back face and leaves the front face as a fan of
 * five. The pointer's distance across the beam turns the prism on its axis
 * (a spring); the fan swings with it, and the ray nearest the pointer lights.
 * The slider is the largest turn, in degrees.
 */
const {
  Cam, clamp, facing, fit, open, poly, prism, proj, rad, rings, ringAt, run, seg,
  spring, stepS, unproj, disposer, mk, pointer, register,
} = HL;

const R = 36, CR = 4, B = 1.4, PZ = 4, H = 40, ZR = PZ + H * 0.5; // prism circumradius, corner, crease inset, plate top, height, beam height
const IN = 120, OUT = 112, N = 5, SPREAD = rad(4.2), REST = rad(22);
const A = Math.atan2(-0.42, 1); // the beam's world direction: left to right on screen, slightly down
const T = [Math.cos(A), Math.sin(A)], NRM = [-T[1], T[0]];
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const add = (p, q, s = 1) => [p[0] + q[0] * s, p[1] + q[1] * s];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1];

/** A rounded triangle as a ring {u, v, nu, nv}, turned by a; inset by b for the crease. */
function tri(a, b) {
  const ring = [], r = CR - b, Rb = R - b * 2;
  for (const av of [30, 150, 270]) {
    const v = [Math.cos(rad(av)) * Rb, Math.sin(rad(av)) * Rb], c = add(v, v, -(2 * r) / Rb);
    for (let k = 0; k <= 5; k++) {
      const th = rad(av - 60 + (120 * k) / 5), n = [Math.cos(th), Math.sin(th)];
      const p = rot(add(c, n, r), a), nn = rot(n, a);
      ring.push({ u: p[0], v: p[1], nu: nn[0], nv: nn[1] });
    }
  }
  return ring;
}

/** Where a ray from o along d meets the segment p-q, as a distance along d (or null). */
function meet(o, d, p, q) {
  const e = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(den) < 1e-9) return null;
  const w = [p[0] - o[0], p[1] - o[1]], s = (w[0] * e[1] - w[1] * e[0]) / den, u = (w[0] * d[1] - w[1] * d[0]) / den;
  return u >= -0.05 && u <= 1.05 ? s : null;
}

/** The beam for a turn of phi: where it starts, enters, leaves, and the five directions out. */
function beam(phi) {
  const a = A + phi, V = (deg) => rot([Math.cos(rad(deg)) * R, Math.sin(rad(deg)) * R], a);
  const o = add(add([0, 0], NRM, -R * 0.12), T, -IN);
  const sIn = meet(o, T, V(150), V(270)) ?? IN - R * 0.5;
  const entry = add(o, T, sIn);
  const dIn = rot(T, rad(10) + phi * 0.5), sOut = meet(entry, dIn, V(270), V(390)) ?? R;
  const exit = add(entry, dIn, sOut), dev = rad(22) + phi * 0.7;
  const dirs = [];
  for (let i = 0; i < N; i++) dirs.push(rot(T, dev + (i - (N - 1) / 2) * SPREAD));
  return { o, entry, exit, dirs };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let max = rad(value);

  const C = Cam(45, 0.5, 1.5), ext = [];
  for (const ph of [REST - rad(24), REST + rad(24), REST]) {
    const b = beam(ph);
    ext.push([...b.o, ZR]);
    for (const d of b.dirs) ext.push([...add(b.exit, d, OUT), ZR]);
  }
  ext.push([-46, -46, 0], [46, 46, 0], [46, -46, 0], [-46, 46, 0], [0, 0, PZ + H]);
  fit(C, ext, 200, 166);
  const P = proj(C), front = facing(C), at = (p) => P(p[0], p[1], ZR);

  // the plate, which never moves
  const [pr, pi] = rings(-46, -46, 46, 46, 12, 2);
  const plate = prism(P, front, pr, pi, 0, PZ);
  const g = mk("g", {}, svg);
  mk("path", { d: plate.sil, class: "sil" }, g);
  mk("path", { d: plate.crease, class: "nf lo" }, g);
  mk("path", { d: open(ringAt(P, run(pi, front), PZ)), class: "nf lo" }, g);

  // the ray in is painted before the glass, which covers where it enters the far face
  const ray = mk("path", { class: "nf" }, g);
  const body = mk("path", { class: "sil" }, g), crease = mk("path", { class: "nf lo" }, g);
  const fan = [];
  for (let i = 0; i < N; i++) fan.push(mk("path", { class: "nf" + (i === 2 ? " hi" : "") }, g));

  const turn = spring(REST);
  let last = null, lit = 2;

  function draw(phi) {
    if (phi === last) return;
    last = phi;
    const s = prism(P, front, tri(A + phi, 0), tri(A + phi, B), PZ, PZ + H);
    body.setAttribute("d", s.sil);
    crease.setAttribute("d", s.crease);
    const b = beam(phi);
    ray.setAttribute("d", seg(at(b.o), at(b.entry)));
    b.dirs.forEach((d, i) => fan[i].setAttribute("d", seg(at(b.exit), at(add(b.exit, d, OUT)))));
  }
  draw(REST);

  const loop = register(stage, (dt) => { const moving = stepS(turn, dt); draw(turn.x); return moving; });
  bag.add(loop.unregister);

  function light(i) {
    if (i === lit) return;
    lit = i;
    fan.forEach((el, k) => el.classList.toggle("hi", k === (i < 0 ? 2 : i)));
  }

  // the pointer lands on the beam's own plane, which never moves; the ray is picked from the target pose
  function move(p) {
    const q = unproj(C, p[0], p[1], ZR);
    turn.t = REST + clamp(dot(q, NRM) / 70, -1, 1) * max;
    const b = beam(turn.t), rel = [q[0] - b.exit[0], q[1] - b.exit[1]];
    let pick = -1;
    if (dot(rel, T) > 12) {
      const ang = Math.atan2(rel[1], rel[0]);
      let best = Infinity;
      b.dirs.forEach((d, i) => { const e = Math.abs(Math.atan2(Math.sin(ang - Math.atan2(d[1], d[0])), Math.cos(ang - Math.atan2(d[1], d[0])))); if (e < best) { best = e; pick = i; } });
      if (best > SPREAD * 1.6) pick = -1;
    }
    light(pick);
    const deg = Math.round(((turn.t - REST) * 180) / Math.PI);
    read.textContent = (deg > 0 ? "+" : "") + deg + "°" + (pick >= 0 ? " · " + (pick + 1) : "");
    loop.wake();
  }
  function leave() { turn.t = REST; light(-1); lit = 2; read.textContent = "rest"; loop.wake(); }

  bag.add(pointer(stage, { move, leave }));
  bag.add(() => svg.replaceChildren());
  read.textContent = "rest";

  return {
    set: (v) => { max = rad(v); },
    destroy: bag.dispose,
  };
}

define({
  name: "prism",
  means: "A glass prism splits one ray into five; the pointer turns it on its axis and the fan swings with it.",
  rules: [1, 3, 4, 5, 8],
  range: [6, 14, 24],
  tour: [[150, 120], [290, 190], [320, 230], [250, 260], null],
  mount,
});

  /** In ein Element setzen: { destroy } */
  function place(el, opts = {}) {
    HL.inject(el.ownerDocument);
    if (opts.still) HL.setReducedMotion(true);
    el.setAttribute('data-hairline', spec.name);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', opts.label || spec.means);
    const svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, el);
    const out = opts.readout || null;
    const read = { set textContent(v) { if (out) out.textContent = v === 'rest' ? '' : String(v); }, get textContent() { return out ? out.textContent : ''; } };
    const handle = spec.mount({ stage: el, svg, read }, spec.range[1]);
    return { destroy() { handle.destroy(); el.removeAttribute('data-hairline'); } };
  }

  global.PrismFigure = { mount: place };
})(this);
