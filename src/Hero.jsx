// 3D-hero: de pasjeshouder zweeft, pasjes vliegen bij scrollen uit in een waaier,
// daarna rijdt de camera langs de details (H3D.details). Port van mockups/pasjes.html.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildHolder } from './three/model.js';
import { buildCard } from './three/cards.js';
import { COLORS, query } from './colors.js';

// ---------- hulpfuncties ----------
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
// cubic-bezier zoals in CSS
function cubicBezier(x1, y1, x2, y2) {
  const B = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  const D = (a, b, t) => 3 * a * (1 - t) * (1 - t) + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;
  return x => { if (x <= 0) return 0; if (x >= 1) return 1; let t = x;
    for (let i = 0; i < 8; i++) { const d = D(x1, x2, t); if (Math.abs(d) < 1e-6) break; t = clamp(t - (B(x1, x2, t) - x) / d); }
    return B(y1, y2, t); };
}
const flyEase = cubicBezier(.42, 0, .12, 1);
const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

// Fasen van de scroll: .012–.17 pasjes vliegen uit · tot .3 waaier staat stil · .3–1 inzoomen langs details
const FLY0 = .012, FLY = .15, STAG = .006, P_TOUR = .3;
// kijkrichting (lokaal) + draai van de houder per detail, zodat het licht over het leer strijkt
const VIEW = {
  logo:    { dir: [0, .32, 1],     yaw: -.12, inkM: 'dark' },
  oog:     { dir: [.42, .12, 1],   yaw: .22, side: 'r' },
  slogan:  { dir: [-.38, -.05, 1], yaw: -.28 },
  stiksel: { dir: [-.3, .2, 1],    yaw: .3, side: 'r', ink: 'dark', inkM: 'light' },
  leer:    { dir: [.55, .45, .75], yaw: .38 },
  all:     { dir: [0, .06, 1],     yaw: 0, ink: 'dark', inkM: 'dark' },   // overzicht aan het einde
};
const FALLBACK = [[0, .3, 1], [.4, .1, 1], [-.4, 0, 1], [.5, .4, .8]];
// placeholderteksten, klant schrijft de echte
const LABEL = { logo: 'Reliëf logo', oog: 'Het oog', slogan: 'Goudopdruk', stiksel: 'Hand gestikt', leer: 'Volnerf leer' };

function bounds(T) {
  let x0 = -1.85, x1 = 1.85, y0 = -1.3, y1 = 1.35;
  if (T) T.forEach(t => { x0 = Math.min(x0, t.p.x - 1.7); x1 = Math.max(x1, t.p.x + 1.7); y1 = Math.max(y1, t.p.y + 1.3); });
  return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
function fit(cam, b, pad) {
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  return { d: Math.max(b.h * pad / (2 * tan), b.w * pad / (2 * tan * cam.aspect)), cy: b.cy };
}

export default function Hero({ color, refs }) {
  const { gl, scene, camera } = useThree();
  const [ready, setReady] = useState(false);

  // model + pasjes eenmalig opbouwen
  const H = useMemo(() => {
    if (query.has('perf')) console.log(`PERF build-start ${Math.round(performance.now())}`);
    const H3D = buildHolder({ leather: COLORS[0].leather, metal: COLORS[0].metal });
    const CH = H3D.card.H, Y1 = H3D.size.H / 2, SLOTS = H3D.slots;
    const cards = SLOTS.map((s, i) => {
      const g = buildCard(i, H3D.card);
      g.userData.start = new THREE.Vector3(s.x, s.top - CH / 2, s.z);
      g.userData.lift = Math.max(0, Y1 + .06 - (s.top - CH));   // recht omhoog tot vrij van het leer
      g.userData.curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
      H3D.group.add(g);
      return g;
    });
    // volgorde in de waaier = volgorde in diepte, zodat pasjes nooit door elkaar gaan
    const order = cards.map((_, i) => i).sort((a, b) => SLOTS[a].z - SLOTS[b].z);
    if (query.has('perf')) console.log(`PERF build-end ${Math.round(performance.now())}`);
    // laatste "detail" = overzicht: de camera zoomt aan het einde van de tour uit naar de hele houder
    const details = [...H3D.details, { name: 'all', position: new THREE.Vector3(0, 0, 0), distance: 1 }];
    return { ...H3D, details, cards, order };
  }, []);

  // omgevingslicht voor reflecties
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    scene.environment = env; scene.environmentIntensity = .9;
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);

  // shaders vooraf en parallel compileren (anders blokkeert de eerste render seconden lang)
  useEffect(() => {
    let live = true;
    gl.compileAsync(H.group, camera, scene).catch(() => {}).then(() => {
      if (!live) return;
      if (query.has('perf')) console.log(`PERF compiled ${Math.round(performance.now())} programs ${gl.info.programs.length}`);
      setReady(true);
      // loader pas weg als de houder getekend is, en minimaal 2,5s zichtbaar zodat de hele knipperreeks speelt
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => document.body.classList.add('loaded'), Math.max(0, 2500 - performance.now()))));
    });
    return () => { live = false; };
  }, [gl, camera, scene, H]);

  // kleurwissel: doelkleur, wordt in de loop gelerpt
  const target = useRef({ leather: new THREE.Color(color.leather), metal: new THREE.Color(color.metal) });
  useEffect(() => { target.current.leather.set(color.leather); target.current.metal.set(color.metal); }, [color]);
  useEffect(() => {   // startkleur uit ?c= direct zetten
    H.leather.color.set(color.leather); H.metal.color.set(color.metal);
  }, []); // eslint-disable-line

  // slepen om te draaien (alleen bovenaan)
  const st = useRef({ rot: query.has('r') ? parseFloat(query.get('r')) : .5, vel: 0, dragging: false, lastX: 0, pS: 0, sh: 0, shown: -1 });
  useEffect(() => {
    const el = gl.domElement, s = st.current;
    const down = e => { s.dragging = true; s.lastX = e.clientX; };
    const move = e => { if (!s.dragging) return; s.vel = (e.clientX - s.lastX) * .01; s.rot += s.vel; s.lastX = e.clientX; };
    const up = () => { s.dragging = false; };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
  }, [gl]);

  const tmp = useMemo(() => ({ v: new THREE.Vector3(), QI: new THREE.Quaternion(), baseM: new THREE.Matrix4(), invM: new THREE.Matrix4(), eul: new THREE.Euler() }), []);
  const forcedP = query.has('p') ? parseFloat(query.get('p')) : null;

  const firstFrame = useRef(true);
  useFrame(({ camera: cam, clock, size, setSize }, dt) => {
    if (ready && firstFrame.current) { firstFrame.current = false; if (query.has('perf')) requestAnimationFrame(() => console.log(`PERF model-frame ${Math.round(performance.now())}`)); }
    // canvas altijd exact schermvullend (R3F mist soms een resize, o.a. bij laden in een iframe)
    if (size.width !== innerWidth || size.height !== innerHeight) setSize(innerWidth, innerHeight);
    const s = st.current, t = clock.elapsedTime, holder = H.group, DETAILS = H.details || [], N = DETAILS.length;
    const yawOf = i => { const v = VIEW[DETAILS[i].name]; return v ? v.yaw : (i % 2 ? .25 : -.2); };
    const baseMatrix = (yaw, front, out) => out.makeRotationFromEuler(tmp.eul.set(-.08, front + yaw, 0));

    // p = voortgang van de details-tour (eigen scroller, alleen als de tour open is); anders staat de hero stil
    const R = refs, TS = R.tour.current;
    // tour-voortgang; is de tour net gesloten (scroller verborgen) dan blijft de laatste stand staan tot de hero uit beeld is
    if (!R.mode.current) s.lastP = 0;
    else if (TS && TS.clientHeight) s.lastP = clamp(TS.scrollTop / Math.max(1, TS.scrollHeight - TS.clientHeight));
    const p = forcedP ?? (R.mode.current ? s.lastP || 0 : 0);
    s.sh = lerp(s.sh, !R.mode.current && innerWidth > 700 ? R.h.current : 0, .1);   // hero: houder schuift naar rechts naast het logo
    s.pS = forcedP ?? lerp(s.pS, p, .08);
    const pS = s.pS;
    const sT = N ? clamp((pS - P_TOUR) / (.97 - P_TOUR)) : 0;      // tour-voortgang
    // stappen met rustpunten: per segment 65% bewegen, 35% stilstaan op het detail
    const x = sT * N, seg = Math.min(Math.floor(x), Math.max(N - 1, 0)), fr = ease(clamp((x - seg) / .65));
    const pos = seg + fr;                                           // 0 = waaier, i+1 = detail i
    const zoomIn = clamp(pos);

    // zweven: ademen, licht kantelen; rustiger als je dichtbij bent
    const calm = 1 - .7 * zoomIn;
    const k = ease(clamp(pS / .06));
    if (pS < .002 && !s.dragging && !query.has('r')) { s.vel *= .94; s.rot += s.vel + dt * .45; }
    const front = Math.round(s.rot / (Math.PI * 2)) * Math.PI * 2;
    const yawAt = v => { const i = Math.floor(v), u = v - i, A = i < 1 ? 0 : yawOf(i - 1), B = i + 1 > N ? A : yawOf(i); return lerp(A, B, u); };
    const yaw = N ? yawAt(pos) : 0;
    holder.rotation.y = lerp(s.rot, front, k) + yaw + Math.sin(t * .5) * .1 * k * calm;
    holder.rotation.x = -.08 + Math.sin(t * .6) * .035 * calm;
    holder.rotation.z = Math.sin(t * .43 + 1) * .025 * calm;
    holder.position.y = Math.sin(t * .9) * .07 * calm;
    holder.position.x = Math.sin(t * .37) * .02 * calm;
    H.leather.color.lerp(target.current.leather, .06); H.metal.color.lerp(target.current.metal, .06);

    // waaier-doelen
    const spread = cam.aspect < .8 ? .2 : .26;
    const T = H.order.map((_, n) => { const a = (n - 1) * spread; return { p: new THREE.Vector3(Math.sin(a) * 3.1, -.5 + Math.cos(a) * 3.1, .3 + n * .04), q: E(0, 0, -a) }; });

    // pasjes: in één beweging uit hun vak naar de waaier (recht omhoog, dan een boog)
    const gone = ease(clamp(pos / .6));
    H.order.forEach((ci, n) => {
      const card = H.cards[ci], st0 = card.userData.start, lift = card.userData.lift, tg = T[n], cv = card.userData.curve;
      const e = flyEase(clamp((pS - FLY0 - (H.order.length - 1 - n) * STAG) / FLY));
      cv.v0.copy(st0); cv.v0.y += lift;
      const dy = Math.max(.5, tg.p.y - cv.v0.y);
      cv.v1.copy(cv.v0); cv.v1.y += dy * .8;
      cv.v2.copy(tg.p); cv.v2.y -= dy * .25;
      cv.v3.copy(tg.p);
      cv.needsUpdate = true;
      const L = cv.getLength(), dist = e * (lift + L);
      if (dist <= lift) {
        card.position.copy(st0); card.position.y += dist; card.quaternion.copy(tmp.QI);
      } else {
        const v = Math.min(1, (dist - lift) / L);
        cv.getPointAt(v, card.position);
        card.position.z += Math.sin(v * Math.PI) * (.3 + .18 * n);
        card.quaternion.slerpQuaternions(tmp.QI, tg.q, smooth(v));
      }
      if (gone > 0) {
        card.position.x += (n - 1) * 2.2 * gone; card.position.y += 2.6 * gone; card.position.z += .8 * gone;
        card.rotateZ(-(n - 1) * .35 * gone);
      }
      card.visible = gone < .999;
      card.traverse(o => o.isMesh && (o.material.opacity = 1 - gone));
    });

    // camera: van houder naar waaier, daarna camerarit langs de details
    const a = fit(cam, bounds(null), cam.aspect < .8 ? 1.3 : 2.0), b = fit(cam, bounds(T), 1.5);
    const c = flyEase(clamp((pS - FLY0) / (FLY + 2 * STAG)));
    const d = lerp(a.d, b.d, c), cy = lerp(a.cy, b.cy, c);
    cam.position.set(0, cy + .7, d);
    tmp.v.set(0, cy, 0);
    if (pos > 0) {
      baseMatrix(0, front, tmp.invM).invert();
      const camPts = [cam.position.clone().applyMatrix4(tmp.invM)], lookPts = [tmp.v.clone().applyMatrix4(tmp.invM)];
      const mob = cam.aspect < 1 ? Math.pow(1 / cam.aspect, .68) : 1;   // smal scherm: iets verder weg
      DETAILS.forEach((dd, i) => {
        const v = VIEW[dd.name], dir = new THREE.Vector3(...(v ? v.dir : FALLBACK[i % 4])).normalize();
        if (dd.name === 'all') {   // zelfde afstand en blik als het beginbeeld: hele houder in beeld
          const c0 = new THREE.Vector3(0, a.cy, 0);
          camPts.push(c0.clone().addScaledVector(dir, a.d)); lookPts.push(c0);
          return;
        }
        camPts.push(dd.position.clone().addScaledVector(dir, dd.distance * 1.25 * mob));
        lookPts.push(dd.position.clone());
      });
      const u = pos / N;
      const cp = new THREE.CatmullRomCurve3(camPts, false, 'centripetal').getPoint(u);
      const lp = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal').getPoint(u);
      baseMatrix(yaw, front, tmp.baseM);
      cam.position.copy(cp.applyMatrix4(tmp.baseM));
      tmp.v.copy(lp.applyMatrix4(tmp.baseM));
    }
    if (s.sh > .001) {   // beeld naar links schuiven = houder staat rechts op het scherm
      const off = s.sh * .21 * 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * Math.abs(cam.position.z) * cam.aspect;
      cam.position.x -= off; tmp.v.x -= off;
    }
    cam.lookAt(tmp.v);

    // labels en UI (direct op de DOM, geen React-rerender per frame)
    const near = Math.round(pos), di = near - 1;
    const alpha = di >= 0 && di < N && DETAILS[di].name !== 'all' ? clamp(1 - Math.abs(pos - near) * 6) : 0;
    if (di !== s.shown && di >= 0 && di < N) {
      s.shown = di; const nm = DETAILS[di].name;
      R.dt.current.textContent = LABEL[nm] || nm.charAt(0).toUpperCase() + nm.slice(1);
    }
    R.detail.current.style.opacity = alpha.toFixed(3);
    const uiA = clamp(1 - pos / .35);
    R.ui.current.style.opacity = uiA.toFixed(3);
    R.swatches.current.style.pointerEvents = uiA > .5 ? 'auto' : 'none';
    const vw = di >= 0 && di < N ? VIEW[DETAILS[di].name] || {} : {};
    const light = pos > .7 && ((innerWidth <= 700 && vw.inkM) || vw.ink) !== 'dark';
    document.body.classList.toggle('zoom', light);
    document.body.classList.toggle('uil', pos > .7 && vw.ink !== 'dark');
    R.detail.current.classList.toggle('right', vw.side === 'r');
  });

  return (
    <>
      <directionalLight color="#fff4e6" intensity={2.4} position={[3, 8, 7]} />
      <hemisphereLight args={['#ffffff', '#d9cfc0', .6]} />
      {ready && <primitive object={H.group} />}
    </>
  );
}
