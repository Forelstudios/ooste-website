// Oosté pasjeshouder — 3D-model.
//
// CONTRACT (pasjes.html leunt hierop, niet breken):
//   buildHolder({ leather: '#hex', metal: '#hex' }) → {
//     group:   THREE.Group, gecentreerd op (0,0,0), voorkant kijkt naar +z, landscape
//     leather: material (kleur wordt van buitenaf gelerpt via leather.color)
//     metal:   material (idem, via metal.color; alle metallic print volgt deze kleur)
//     size:    { W, H }   buitenmaat in wereld-eenheden
//     card:    { W, H }   maat van een pasje dat in een vak past
//     slots:   [{ x, top, z }]  startplek per pasje (bovenrand y, diepte z), achterste eerst
//     details: [{ name, position: Vector3, distance }]  punten (lokaal) waar de camera
//              op kan inzoomen bij het scrollen; distance = voorgestelde camera-afstand
//   }
//
// Opbouw (naar de video van het echte product, 1 eenheid ≈ 31 mm):
//   middenpaneel P0 (volle maat) met aan elke kant twee steekvakken.
//   Voor:  F1 (rechte opening, ~1/4 van boven) en F2 (opening met S-trede).
//          Print: "Oosté" op de band van P0, metalen oog links op F1,
//          "j'adore les accessoires" rechts op F1.
//   Achter: B1 + B2 (opening met schuine trede), blind geslagen oog op P0.
//   Alle lagen zijn langs zijkanten en onderkant aan elkaar gestikt (rondom stiksel),
//   in het midden bollen de vakken iets op; openingen hebben geverfde snijranden.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- procedurele texturen ----------
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

// tegelbare value-noise op een rooster van L cellen over N pixels
function valueNoise(N, L, rand) {
  const g = new Float32Array(L * L).map(() => rand());
  const out = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N * L, y = j / N * L, x0 = Math.floor(x), y0 = Math.floor(y);
    let fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = g[(y0 % L) * L + x0 % L], b = g[(y0 % L) * L + (x0 + 1) % L];
    const c = g[((y0 + 1) % L) * L + x0 % L], d = g[((y0 + 1) % L) * L + (x0 + 1) % L];
    out[j * N + i] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }
  return out;
}

function heightToNormal(h, N, M, strength, wrap) {
  const data = new Uint8Array(N * M * 4);
  const at = (i, j) => {
    if (wrap) { i = (i + N) % N; j = (j + M) % M; } else { i = Math.min(N - 1, Math.max(0, i)); j = Math.min(M - 1, Math.max(0, j)); }
    return h[j * N + i];
  };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (j * N + i) * 4;
    data[k] = (-dx / l * .5 + .5) * 255; data[k + 1] = (-dy / l * .5 + .5) * 255; data[k + 2] = (1 / l * .5 + .5) * 255; data[k + 3] = 255;
  }
  return data;
}

function dataTex(data, w, h, repeat) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Nappa-nerf: fijne, zachte korrels (Worley) met ondiepe groefjes en poriën. Bewust zonder
// grote vormen, zodat de tegel (0,6 eenheid) op afstand niet als patroon herhaalt.
// Wordt vooraf gebakken naar public/textures/grain-normal.webp (scripts/bake.html); runtime laadt het plaatje.
export function grainNormalData(N = 1024) {
  const rand = rng(7), C = 60, cs = N / C;
  const px = new Float32Array(C * C), py = new Float32Array(C * C);
  for (let k = 0; k < C * C; k++) { px[k] = .15 + .7 * rand(); py[k] = .15 + .7 * rand(); }
  const h = new Float32Array(N * N);
  const pores = valueNoise(N, 300, rand), fine = valueNoise(N, 120, rand);
  for (let j = 0; j < N; j++) {
    const cy = Math.floor(j / cs);
    for (let i = 0; i < N; i++) {
      const cx = Math.floor(i / cs);
      let f1 = 1e9, f2 = 1e9;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const gx = cx + dx, gy = cy + dy, k = ((gy + C) % C) * C + (gx + C) % C;
        const ex = (gx + px[k]) * cs - i, ey = (gy + py[k]) * cs - j, d = ex * ex + ey * ey;
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      const e = (Math.sqrt(f2) - Math.sqrt(f1)) / cs, p = j * N + i;
      h[p] = smooth(0, .5, e) * .3 - Math.sqrt(f1) / cs * .3 - Math.max(0, pores[p] - .76) * 1.2 + fine[p] * .35;
    }
  }
  return heightToNormal(h, N, N, .9, true);
}
function grainNormalMap() {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/grain-normal.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8;   // flipY uit: zelfde oriëntatie als de oude DataTexture
  return t;
}

// Niet-herhalend over het hele paneel: kleur-/glansvlekken en zachte kreukels (clearcoat-normal).
function panelMaps() {
  const N = 512, rand = rng(31);
  const a = valueNoise(N, 5, rand), b = valueNoise(N, 11, rand), c = valueNoise(N, 23, rand);
  const k1 = valueNoise(N, 6, rand), k2 = valueNoise(N, 10, rand), k3 = valueNoise(N, 17, rand);
  const col = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  for (let p = 0; p < N * N; p++) {
    const v = a[p] * .55 + b[p] * .3 + c[p] * .15;
    const cv = Math.min(255, (.94 + v * .06) * 255), rv = Math.min(255, (.7 + v * .3) * 255);
    col.set([cv, cv, cv, 255], p * 4); rough.set([rv, rv, rv, 255], p * 4);
    const r1 = 1 - Math.abs(k1[p] * 2 - 1), r2 = 1 - Math.abs(k2[p] * 2 - 1), r3 = 1 - Math.abs(k3[p] * 2 - 1);
    h[p] = a[p] * .6 + b[p] * .25 - Math.pow(r1, 8) * .08 - Math.pow(r2, 8) * .05 - Math.pow(r3, 8) * .03;
  }
  return { color: dataTex(col, N, N, false), rough: dataTex(rough, N, N, false), crease: dataTex(heightToNormal(h, N, N, 4, false), N, N, false) };
}

function grayTex(v) { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; }

// Eén steek als echte geometrie: tweedraads getwijnd garen (spiraal-reliëf + fijne vezels),
// licht platgedrukt, dat aan beide uiteinden schuin het leer in duikt.
// Lokaal: x langs de steek, z uit het leer. Vertexkleur = schaduw in de groef tussen de strengen.
function stitchGeo(L, R) {
  const NS = 56, NR = 22, pos = [], col = [], idx = [], lay = R * 4.4;   // ~2 slagen per steek
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, x = (t - .5) * L, e = Math.abs(2 * t - 1);
    const zc = R * .3 - R * 1.9 * Math.pow(e, 3.2);       // midden licht verzonken, uiteinden het gaatje in
    const rr = R * (1 - .2 * Math.pow(e, 6));             // in het gaatje iets samengeknepen
    const ph = x / lay * Math.PI * 2;
    for (let j = 0; j < NR; j++) {
      const th = j / NR * Math.PI * 2, c = Math.pow(Math.abs(Math.cos(th - ph)), .55);
      const ply = .72 + .28 * c;                                   // twee strengen om elkaar heen
      const fib = .035 * Math.sin(18 * th + 2.6 * ph) * c;         // vezels, andere spoed dan de strengen
      const r = rr * (ply + fib);
      pos.push(x, Math.cos(th) * r, zc + Math.sin(th) * r * .8);
      const ao = .42 + .5 * smooth(.72, 1, ply) + .08 * smooth(-.03, .03, fib);
      col.push(ao, ao, ao);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * NR + j, b = i * NR + (j + 1) % NR, c = a + NR, d = b + NR;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Stikbaan: één steekperiode (P × Wr, tegelt langs de naad). Ingedrukte naadgroef, kanaal onder
// de schuine steek, schuine steekgaatjes met het leer er trechtervormig in getrokken.
// Kleur: iets donkerder/glanziger waar het leer samengedrukt is; alpha loopt zacht uit naar de rand.
function seamMaps(P, L, al) {
  const NU = 256, NV = 192, px = P / NU, Wr = NV * px, rand = rng(53);
  const nz = valueNoise(NU, 32, rand);
  const ca = Math.cos(al), sa = Math.sin(al);
  const ends = [[P / 2 - L / 2 * ca, -L / 2 * sa], [P / 2 + L / 2 * ca, L / 2 * sa]];
  const h = new Float32Array(NU * NV), col = new Uint8Array(NU * NV * 4), rough = new Uint8Array(NU * NV * 4);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const u = (i + .5) * px, v = ((j + .5) / NV - .5) * Wr, p = j * NU + i;
    const groove = Math.exp(-((v / .011) ** 2));
    let chan = 0, dimple = 0, hole = 0;
    for (const sh of [-P, 0, P]) {
      // afstand tot de steek (lijnstuk tussen de gaatjes)
      const ax = ends[0][0] + sh, ay = ends[0][1], bx = ends[1][0] + sh, by = ends[1][1];
      const t = Math.min(1, Math.max(0, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      chan = Math.max(chan, Math.exp(-((Math.hypot(u - ax - t * (bx - ax), v - ay - t * (by - ay)) / .0068) ** 2)));
      for (const [ex, ey] of ends) {
        const dx = u - ex - sh, dy = v - ey, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        const d = Math.hypot(lx / 1.45, ly);                       // schuin, langgerekt gaatje (ruitbeitel)
        dimple = Math.max(dimple, smooth(.014, 0, d));
        hole = Math.max(hole, 1 - smooth(.0032, .0066, d));
      }
    }
    h[p] = -.0009 * groove - .0011 * chan - .0026 * dimple * dimple - .0022 * hole + .00012 * (nz[(j % NU) * NU + i] - .5);
    const c = .97 * (1 - .1 * groove - .1 * chan) * (1 - .78 * hole) * 255;
    const a = (1 - smooth(.62, 1, Math.abs(v) / (Wr / 2))) * 255;
    col.set([c, c, c, a], p * 4);
    const r = Math.min(1, .6 - .15 * groove - .08 * chan + .35 * hole) * 255;
    rough.set([r, r, r, 255], p * 4);
  }
  return { Wr, color: dataTex(col, NU, NV, true), rough: dataTex(rough, NU, NV, true), normal: dataTex(heightToNormal(h, NU, NV, 1 / (2 * px), true), NU, NV, true) };
}

export function buildHolder({ leather: leatherHex, metal: metalHex }) {
  // ---------- maten ----------
  const W = 3.4, H = 2.26, X0 = -W / 2, X1 = W / 2, Y0 = -H / 2, Y1 = H / 2, R = .17;
  const T = .028;                       // dikte van één laag leer (~0,9 mm)
  const BT = .004, BS = .003, DEPTH = T - 2 * BT;  // snijrand nauwelijks afgerond: de lagen vormen langs de rand één dichte, gestikte kant
  const OPEN1 = .55;                    // opening vak 1 (voor en achter)
  const front2 = x => .09 + (-.1 - .09) * smooth(-.12, .32, x);                       // S-trede
  const back2 = x => -.12 + (.08 + .12) * Math.min(1, Math.max(0, (x + .16) / .32));  // schuine trede (gespiegeld)
  const G1 = .01, G2 = .002, GB1 = .005, GB2 = .003;   // luchtruimte (bolling) in de lege vakken

  // afstand tot de gestikte rand (zijkanten + onderkant, met ronde hoeken)
  function dEdge(x, y) {
    const qx = Math.abs(x) - (W / 2 - R), qy = (Y0 + R) - y;
    if (qx > 0 && qy > 0) return R - Math.hypot(qx, qy);
    return Math.min(W / 2 - Math.abs(x), y - Y0);
  }
  // zelfde, maar met ruimer afgeronde hoeken: geen knik waar zij- en onderrand samenkomen
  function dSoft(x, y, rr = .4) {
    const dx = W / 2 - Math.abs(x), dy = y - Y0;
    if (dx < rr && dy < rr) return rr - Math.hypot(rr - dx, rr - dy);
    return Math.min(dx, dy);
  }
  // 0 = platgestikt, 1 = vol open: het vak loopt binnen ~8 mm van het stiksel op, daarna vlak (pasje erin)
  const f = (x, y) => smooth(.08, .36, dSoft(x, y));
  const pill = (x, y) => smooth(.1, .9, dSoft(x, y));              // zachte bolling (achtervak)

  const smax = (a, b, k = .003) => { const h = Math.min(1, Math.max(0, .5 + .5 * (b - a) / k)); return a + (b - a) * h + k * h * (1 - h); };
  const smin = (a, b, k) => -smax(-a, -b, k);

  // ---------- pasjes: elk in een eigen vak ----------
  // Een pasje zakt tot net boven het onderste stiksel (y = Y0 + 0,1) en heeft speling opzij,
  // vandaar de kleine x-verschuivingen. Achterste eerst.
  //   B2 = buitenste vak achterkant (schuine trede), B1 = bovenste vak achterkant, F1 = bovenste vak voor.
  // Vak F2 (voor, S-trede) blijft leeg: een pasje daarin zou het oog en de slogan op F1 afdekken.
  const card = { W: 2.62, H: 1.65 }, CT = .006, CM = .0015;   // pasdikte (cards.js) + speling
  const ST_R = .0058, THR_TOP = ST_R * 1.15;                   // garen ligt ~1,15·r boven het leer
  const SL = [
    { x: -.09, top: .65, side: 'back' },
    { x: .1, top: .66, side: 'back' },
    { x: 0, top: .65, side: 'front' },
  ];
  const rect = s => ({ x0: s.x - card.W / 2, x1: s.x + card.W / 2, y0: s.top - card.H, y1: s.top });
  const [rB2, rB1, rF1] = SL.map(rect);
  // 1 waar het pasje ligt (+4 mm), daarbuiten sluit het leer binnen ~0,02 om de pasrand heen
  // Het leer drapeert zacht over de pasrand: ruim langs de zijkanten en boven, krap onderin (daar trekt het stiksel het strak).
  const cush = (r, x, y) => {
    const dx = Math.max(r.x0 - x, 0, x - r.x1) / .17, dyUp = Math.max(y - r.y1, 0) / .11, dyDn = Math.max(r.y0 - y, 0) / .035;
    const d = Math.hypot(dx, dyUp, dyDn);
    return 1 - smooth(.02, 1, d);
  };

  // z van voor-/achtervlak per laag als functie van (x,y); een vak met pasje wijkt minstens
  // pasdikte + speling, een leeg vak bolt alleen zacht op.
  const P0F = T / 2, P0B = -T / 2;
  const zF1 = P0F + THR_TOP + .001 + CT / 2;      // pasjes op P0 liggen vrij van het stiksel: glijden er zo overheen
  const zB1 = P0B - THR_TOP - .001 - CT / 2;
  const F1b = (x, y) => smax(P0F + G1 * f(x, y), P0F + (zF1 + CT / 2 + CM - P0F) * cush(rF1, x, y));
  const F2b = (x, y) => F1b(x, y) + T + G2 * f(x, y);
  const B1f = (x, y) => smin(P0B - GB1 * f(x, y), P0B - (P0B - (zB1 - CT / 2 - CM)) * cush(rB1, x, y));
  const B1b = (x, y) => B1f(x, y) - T;
  // pasje in B2 ligt plat tegen het diepste punt van B1 binnen zijn vlak
  let lowB1 = 0;
  for (let y = rB2.y0; y <= OPEN1; y += .01) for (let x = rB2.x0; x <= rB2.x1; x += .01) lowB1 = Math.min(lowB1, B1b(x, y));
  const zB2 = lowB1 - CM - CT / 2;
  const B2f = (x, y) => { const b = B1b(x, y); return smin(b - GB2 * f(x, y), b - Math.max(0, b - (zB2 - CT / 2 - CM)) * cush(rB2, x, y)); };
  const Z = {
    P0: { b: () => P0B, f: () => P0F },
    F1: { b: F1b, f: (x, y) => F1b(x, y) + T },
    F2: { b: F2b, f: (x, y) => F2b(x, y) + T },
    B1: { f: B1f, b: B1b },
    B2: { f: B2f, b: (x, y) => B2f(x, y) - T - .005 * pill(x, y) },
  };
  // bovenste leer aan de voor-/achterkant op (x,y)
  const frontZ = (x, y) => y < front2(x) ? Z.F2.f(x, y) : y < OPEN1 ? Z.F1.f(x, y) : P0F;
  const backZ = (x, y) => y < back2(x) ? Z.B2.b(x, y) : y < OPEN1 ? Z.B1.b(x, y) : P0B;

  // ---------- materialen ----------
  const grain = grainNormalMap();
  grain.repeat.set(1 / .6, 1 / .6);     // één tegel = 0,6 eenheid (≈ 19 mm)
  const panel = panelMaps();
  for (const t of [panel.color, panel.rough, panel.crease]) { t.repeat.set(1 / (W + .1), 1 / (H + .1)); t.offset.set(.5, .5); }

  const leather = new THREE.MeshPhysicalMaterial({
    color: leatherHex, map: panel.color, roughness: .6, roughnessMap: panel.rough,
    normalMap: grain, normalScale: new THREE.Vector2(.3, .3),
    specularIntensity: .5,
    clearcoat: .22, clearcoatRoughness: .42, clearcoatNormalMap: panel.crease, clearcoatNormalScale: new THREE.Vector2(.18, .18),
    sheen: .12, sheenRoughness: .6, sheenColor: new THREE.Color('#3a2a2a'),
  });
  // geverfde snijrand: zelfde kleur (gedeeld Color-object), iets donkerder en glanzender
  const edge = new THREE.MeshPhysicalMaterial({ map: grayTex(150), roughness: .38, clearcoat: .6, clearcoatRoughness: .28 });
  edge.color = leather.color;
  // garen: toon-op-toon, donkerder dan het leer
  // garen: toon-op-toon, iets donkerder en glanziger dan het leer (gewaxt); reliëf zit in de geometrie
  const thread = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .4, sheen: .6, sheenRoughness: .3, sheenColor: new THREE.Color('#6b625c'), clearcoat: .35, clearcoatRoughness: .35 });
  thread.color = leather.color;
  const metal = new THREE.MeshPhysicalMaterial({ color: metalHex, metalness: 1, roughness: .22, clearcoat: .3, clearcoatRoughness: .2 });

  const group = new THREE.Group();

  // ---------- lagen ----------
  // dichte polylijn, zodat de vervorming ook langs de randen klopt
  function densify(pts, step = .02) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(a.distanceTo(b) / step));
      for (let k = 0; k < n; k++) out.push(new THREE.Vector2().lerpVectors(a, b, k / n));
    }
    return out;
  }
  function arc(cx, cy, r, a0, a1, n = 10) {
    const p = [];
    for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; p.push(new THREE.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
    return p;
  }
  const IN = BS;                         // bevel groeit naar buiten → vorm zoveel kleiner
  const x0 = X0 + IN, x1 = X1 - IN, y0 = Y0 + IN, y1 = Y1 - IN, r = R - IN;
  // kolommen: dicht in de ronde hoeken (per hoekgraad), daartussen elke ~0,02
  const cols = [];
  for (let k = 0; k < 14; k++) cols.push(x0 + r - r * Math.cos(k / 14 * Math.PI / 2));
  for (let k = 0, n = Math.ceil((x1 - x0 - 2 * r) / .02); k < n; k++) cols.push(x0 + r + (x1 - x0 - 2 * r) * k / n);
  for (let k = 14; k >= 0; k--) cols.push(x1 - r + r * Math.cos(k / 14 * Math.PI / 2));
  // extra kolommen waar het leer om de zijrand van een pasje sluit
  for (const s of SL) for (const e of [s.x - card.W / 2, s.x + card.W / 2]) for (let k = -6; k <= 6; k++) cols.push(e + k * .006);
  cols.sort((a, b) => a - b);
  for (let i = cols.length - 1; i > 0; i--) if (cols[i] - cols[i - 1] < .003) cols.splice(cols[i] === x1 ? i - 1 : i, 1);
  const roundY = x => { const c = Math.min(r, Math.max(0, x - x0), Math.max(0, x1 - x)); return r - Math.sqrt(Math.max(0, r * r - (r - c) * (r - c))); };
  const bottomY = x => y0 + roundY(x), fullTop = x => y1 - roundY(x);

  function sliceGeo(src, start, count) {
    const g = new THREE.BufferGeometry(), a = src.attributes.position;
    g.setAttribute('position', new THREE.BufferAttribute(a.array.slice(start * 3, (start + count) * 3), 3));
    return g;
  }
  // Eén leren laag: eigen raster voor voor- en achtervlak (zodat het kan bollen),
  // afgeronde geverfde snijrand uit ExtrudeGeometry langs exact dezelfde omtrek.
  const LAYERS = [];
  function layer(topY, zs) {
    LAYERS.push({ topY, zs });
    // rijen: fijn onderin (stiksel + onderrand van de pasjes), daarboven elke ~0,03
    const hRef = topY(0) - bottomY(0), ROWS = [0];
    for (let y = 0; y < hRef - .02;) { y += y < .22 ? .006 : .03; ROWS.push(Math.min(1, y / hRef)); }
    if (ROWS[ROWS.length - 1] < 1) ROWS.push(1);
    const n = cols.length, m = ROWS.length - 1;
    const loop = [];
    cols.forEach(x => loop.push(new THREE.Vector2(x, bottomY(x))));
    for (let j = 1; j < m; j++) loop.push(new THREE.Vector2(x1, bottomY(x1) + (topY(x1) - bottomY(x1)) * ROWS[j]));
    for (let i = n - 1; i >= 0; i--) loop.push(new THREE.Vector2(cols[i], topY(cols[i])));
    for (let j = m - 1; j > 0; j--) loop.push(new THREE.Vector2(x0, bottomY(x0) + (topY(x0) - bottomY(x0)) * ROWS[j]));

    // z ∈ [-BT, DEPTH+BT] → [achtervlak(x,y), voorvlak(x,y)]
    const map = (x, y, z) => { const b = zs.b(x, y); return b + (z + BT) / T * (zs.f(x, y) - b); };
    const cnt = n * (m + 1), pos = new Float32Array(cnt * 6), nor = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), e = .003;
    for (let side = 0; side < 2; side++) {
      const zc = side ? -BT : DEPTH + BT, sg = side ? -1 : 1;
      for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) {
        const x = cols[i], yb = bottomY(x), y = yb + (topY(x) - yb) * ROWS[j], k = side * cnt + j * n + i;
        const a = (map(x + e, y, zc) - map(x - e, y, zc)) / (2 * e), b = (map(x, y + e, zc) - map(x, y - e, zc)) / (2 * e);
        const l = Math.hypot(a, b, 1);
        pos.set([x, y, map(x, y, zc)], k * 3); nor.set([-a * sg / l, -b * sg / l, sg / l], k * 3); uv.set([x, y], k * 2);
      }
    }
    const idx = [];
    for (let side = 0; side < 2; side++) for (let j = 0; j < m; j++) for (let i = 0; i < n - 1; i++) {
      const a = side * cnt + j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (side) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    cap.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    cap.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    cap.setIndex(idx);

    const ext = new THREE.ExtrudeGeometry(new THREE.Shape(loop), { depth: DEPTH, bevelEnabled: true, bevelThickness: BT, bevelSize: BS, bevelSegments: 4, curveSegments: 1 });
    let side = mergeVertices(sliceGeo(ext, ext.groups[1].start, ext.groups[1].count), 1e-5);
    ext.dispose();
    const sp = side.attributes.position;
    for (let i = 0; i < sp.count; i++) sp.setZ(i, map(sp.getX(i), sp.getY(i), sp.getZ(i)));
    side.computeVertexNormals();
    const m1 = new THREE.Mesh(cap, leather), m2 = new THREE.Mesh(side, edge);
    for (const o of [m1, m2]) { o.castShadow = o.receiveShadow = true; group.add(o); }
  }
  layer(fullTop, Z.P0);
  layer(() => OPEN1 - IN, Z.F1);
  layer(x => front2(x) - IN, Z.F2);
  layer(() => OPEN1 - IN, Z.B1);
  layer(x => back2(x) - IN, Z.B2);

  // ---------- stiksels: echte draadjes ----------
  const SI = .1, SR = R - SI, ST_LEN = .062, ST_PITCH = .08, ST_AL = .16;   // fijn, bijna recht stiksel (ST_AL ≈ 9° schuin)
  const path = densify([
    ...arc(X0 + R, Y0 + R, SR, Math.PI, Math.PI * 1.5, 16), ...arc(X1 - R, Y0 + R, SR, -Math.PI / 2, 0, 16),
    ...arc(X1 - R, Y1 - R, SR, 0, Math.PI / 2, 16), ...arc(X0 + R, Y1 - R, SR, Math.PI / 2, Math.PI, 16),
  ], .005);
  const cum = [0]; for (let i = 1; i <= path.length; i++) cum.push(cum[i - 1] + path[i - 1].distanceTo(path[i % path.length]));
  const total = cum[path.length], nSt = Math.round(total / ST_PITCH), stitches = [];
  for (let k = 0, i = 0; k < nSt; k++) {
    const sMid = (k + .5) * total / nSt;
    while (cum[i + 1] < sMid) i++;
    const a = path[i], b = path[(i + 1) % path.length], t = (sMid - cum[i]) / (cum[i + 1] - cum[i]);
    stitches.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  // Zadelsteek: elke steek staat schuin (ST_AL) op de naad, met lichte variatie in spanning,
  // lengte en hoek. Garen = echte getwijnde geometrie (InstancedMesh, 1 draw call voor alles).
  const PP = total / nSt;                                   // werkelijke steekafstand
  const inst = new THREE.InstancedMesh(stitchGeo(ST_LEN, ST_R), thread, stitches.length * 2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QT = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const FLIPX = new THREE.Quaternion().setFromAxisAngle(AX, Math.PI), jr = rng(97);
  stitches.forEach((s, k) => {
    for (const [sg, zf] of [[1, frontZ], [-1, backZ]]) {
      const j1 = jr() - .5, j2 = jr() - .5, j3 = jr();
      const a = s.ang + sg * (ST_AL + j1 * .05), dx = Math.cos(a) * ST_LEN / 2, dy = Math.sin(a) * ST_LEN / 2;
      const za = zf(s.x - dx, s.y - dy), zb = zf(s.x + dx, s.y + dy), zc = zf(s.x, s.y);
      const step = Math.abs(za - zb) > .008;                // steek over een vakrand: niet kantelen, bovenop leggen
      const tilt = step ? 0 : Math.atan2(zb - za, ST_LEN);
      Q.setFromAxisAngle(AZ, a).multiply(QT.setFromAxisAngle(AY, -tilt));
      if (sg < 0) Q.multiply(FLIPX);
      const top = step ? (sg > 0 ? Math.max(za, zb, zc) : Math.min(za, zb, zc)) : zc;
      P.set(s.x, s.y, top - sg * j3 * .0007);               // strakker aangetrokken = dieper in de groef
      S.set(1 + j2 * .04, 1, 1 - j3 * .15);
      inst.setMatrixAt(k * 2 + (sg > 0 ? 0 : 1), M.compose(P, Q, S));
    }
  });
  inst.castShadow = true; inst.receiveShadow = true;
  group.add(inst);

  // stikbaan over het leer: groef, steekgaatjes, indrukking (één transparante strook per kant)
  const seam = seamMaps(PP, ST_LEN, ST_AL);
  const seamMat = new THREE.MeshPhysicalMaterial({
    map: seam.color, roughness: 1, roughnessMap: seam.rough, normalMap: seam.normal, normalScale: new THREE.Vector2(1, 1),
    transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    clearcoat: .25, clearcoatRoughness: .5, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color('#6a5a58'),
  });
  seamMat.color = leather.color;
  function seamStrip(surf, sg) {
    const NV = 9, n = path.length, pos = [], nor = [], uv = [], col = [], idx = [], e = .002;
    for (let i = 0; i <= n; i++) {
      const p = path[i % n], tn = new THREE.Vector2().subVectors(path[(i + 1) % n], path[(i - 1 + n) % n]).normalize();
      // bij een vakrand (trede in het leer) de strook laten uitfaden
      const dz = Math.abs(surf(p.x + tn.x * .03, p.y + tn.y * .03) - surf(p.x - tn.x * .03, p.y - tn.y * .03));
      const fade = 1 - smooth(.004, .01, dz);
      for (let k = 0; k < NV; k++) {
        const v = (k / (NV - 1) - .5) * seam.Wr, x = p.x - tn.y * v, y = p.y + tn.x * v;
        const z = surf(x, y), ga = (surf(x + e, y) - surf(x - e, y)) / (2 * e), gb = (surf(x, y + e) - surf(x, y - e)) / (2 * e), l = Math.hypot(ga, gb, 1);
        pos.push(x, y, z + sg * .0002); nor.push(-ga * sg / l, -gb * sg / l, sg / l);
        uv.push(cum[i] / PP, sg > 0 ? v / seam.Wr + .5 : .5 - v / seam.Wr); col.push(1, 1, 1, fade);
      }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < NV - 1; k++) {
      const a = i * NV + k, b = a + 1, c = a + NV, d = c + 1;
      if (sg > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, seamMat); m.receiveShadow = true; group.add(m);
  }
  seamStrip(frontZ, 1); seamStrip(backZ, -1);

  // ---------- metallic print (volgt metal.color) ----------
  function printTex(text, family, w, h, align) {
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.round(2048 * h / w);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8;
    const draw = () => {
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      let size = cv.height * .62; c.font = `${size}px ${family}`;
      const mw = c.measureText(text).width; if (mw > cv.width * .96) { size *= cv.width * .96 / mw; c.font = `${size}px ${family}`; }
      c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = align;
      c.fillText(text, align === 'right' ? cv.width * .98 : align === 'left' ? cv.width * .02 : cv.width / 2, cv.height * .52);
      tex.needsUpdate = true;
    };
    draw(); document.fonts?.load(`64px ${family}`).then(draw).catch(() => {});
    return tex;
  }
  function print(text, family, w, h, cx, cy, align, surf) {
    const tex = printTex(text, family, w, h, align);
    const mat = new THREE.MeshPhysicalMaterial({ alphaMap: tex, transparent: true, depthWrite: false, metalness: 1, roughness: .3, emissiveMap: tex, emissiveIntensity: .22, polygonOffset: true, polygonOffsetFactor: -2 });
    mat.color = metal.color; mat.emissive = metal.color;
    const g = new THREE.PlaneGeometry(w, h, 48, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, surf(cx + p.getX(i), cy + p.getY(i)) + .0006);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.position.set(cx, cy, 0); m.receiveShadow = true;
    group.add(m); return m;
  }
  const LOGO = new THREE.Vector2(-.05, .83), SLOGAN = new THREE.Vector2(.86, .02), EYE = new THREE.Vector2(-1.1, .3);
  print('Oosté', '"Pinyon Script", cursive', .95, .5, LOGO.x, LOGO.y, 'center', () => P0F);
  print('j’adore les accessoires', '"Pinyon Script", cursive', 1.3, .2, SLOGAN.x, SLOGAN.y, 'right', Z.F1.f);

  // ---------- metalen oog (voorkant) ----------
  const EA = .29, EB = .13;
  function lens(a, b, n = 40) {
    const pts = [];
    for (let k = 0; k <= n; k++) { const t = -1 + 2 * k / n; pts.push(new THREE.Vector2(a * t, b * Math.pow(1 - t * t, .8))); }
    for (let k = n - 1; k > 0; k--) { const t = -1 + 2 * k / n; pts.push(new THREE.Vector2(a * t, -b * Math.pow(1 - t * t, .8))); }
    return pts;
  }
  const eyeShape = new THREE.Shape(lens(EA, EB));
  eyeShape.holes.push(new THREE.Path(lens(EA - .045, EB - .03).reverse()));
  const eye = new THREE.Group();
  eye.add(new THREE.Mesh(new THREE.ExtrudeGeometry(eyeShape, { depth: .004, bevelEnabled: true, bevelThickness: .009, bevelSize: .007, bevelSegments: 4, curveSegments: 2 }), metal));
  const iris = new THREE.Mesh(new THREE.TorusGeometry(.058, .015, 16, 48), metal); iris.position.z = .006; iris.scale.z = .7;
  eye.add(iris);
  eye.traverse(o => o.isMesh && (o.castShadow = true));
  const eyeZ = Z.F1.f(EYE.x, EYE.y);
  eye.position.set(EYE.x, EYE.y, eyeZ + .004);
  group.add(eye);

  // ---------- blind geslagen oog (achterkant, op P0) ----------
  {
    const w = .62, h = .3, N = 512, M2 = 248;
    // amandel = doorsnede van twee cirkels (punten op ±EA2), plus iris-ring; afstandsveld → zachte groef
    const EA2 = .24, EB2 = .105, cc = (EA2 * EA2 - EB2 * EB2) / (2 * EB2), RR = cc + EB2, HW = .0095;
    const hgt = new Float32Array(N * M2), col = new Uint8Array(N * M2 * 4);
    for (let j = 0; j < M2; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1) - .5) * w, y = (j / (M2 - 1) - .5) * h, p = j * N + i;
      const dl = Math.max(Math.hypot(x, y + cc) - RR, Math.hypot(x, y - cc) - RR), di = Math.abs(Math.hypot(x, y) - .05);
      const v = 1 - smooth(HW * .3, HW * 1.7, Math.min(Math.abs(dl), di));
      hgt[p] = -v; const g = 255 - v * 110;
      col.set([g, g, g, Math.min(255, v * 600)], p * 4);
    }
    const mat = new THREE.MeshPhysicalMaterial({
      map: dataTex(col, N, M2, false), transparent: true, depthWrite: false, roughness: .4, clearcoat: .4, clearcoatRoughness: .3,
      normalMap: dataTex(heightToNormal(hgt, N, M2, 4, false), N, M2, false), polygonOffset: true, polygonOffsetFactor: -2,
    });
    mat.color = leather.color;
    const deb = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    deb.rotation.y = Math.PI; deb.position.set(0, .84, P0B - .0005);
    group.add(deb);
  }

  // ---------- slots (zie boven): z = midden van het pasje ----------
  const slots = SL.map((s, i) => ({ x: s.x, top: s.top, z: [zB2, zB1, zF1][i], side: s.side }));

  // ontwikkelcontrole: kleinste afstand pasje↔leer tijdens het recht omhoog schuiven (negatief = doorsnijding)
  const _check = () => slots.map((s, i) => {
    let worst = 1e9, at = '';
    const lift = H / 2 + .15 - (s.top - card.H);
    for (let l = 0; l <= 1.0001; l += .02) for (let yy = 0; yy <= 1.0001; yy += .01) for (let xx = 0; xx <= 1.0001; xx += .01) {
      const x = s.x + (xx - .5) * card.W, y = s.top - card.H + yy * card.H + l * lift;
      for (const [li, L] of LAYERS.entries()) {
        if (Math.abs(x) > X1 - .02 || y < Y0 + .02 || y > L.topY(x) + .006) continue;
        const a = L.zs.b(x, y), b = L.zs.f(x, y);
        const c = Math.max(Math.min(a, b) - (s.z + CT / 2), (s.z - CT / 2) - Math.max(a, b));   // vrije ruimte
        if (c < worst) { worst = c; at = `laag ${li} x${x.toFixed(2)} y${y.toFixed(2)} lift${l.toFixed(2)}`; }
      }
      // garen op P0 (bovenste naad) en langs de zijnaad
      if (dEdge(x, y) > SI - .03 && dEdge(x, y) < SI + .03) {
        const zt = s.side === 'front' ? frontZ(x, y) + THR_TOP : backZ(x, y) - THR_TOP;
        const c2 = s.side === 'front' ? s.z - CT / 2 - zt : zt - (s.z + CT / 2);
        if (c2 < worst && (s.side === 'front' ? s.z > frontZ(x, y) : s.z < backZ(x, y))) { worst = c2; at = `garen x${x.toFixed(2)} y${y.toFixed(2)} lift${l.toFixed(2)}`; }
      }
    }
    return `slot ${i} (${s.side}): min ${(worst * 1000).toFixed(2)}e-3 @ ${at}`;
  }).join('\n');

  const corner = new THREE.Vector3(X1 - .32, Y0 + .1, frontZ(X1 - .32, Y0 + .1));
  return {
    group, leather, metal, edge, thread,
    size: { W, H },
    card, slots,
    frontZ, backZ, _check,
    details: [
      { name: 'logo',    position: new THREE.Vector3(LOGO.x, LOGO.y, P0F), distance: 2.0 },
      { name: 'oog',     position: new THREE.Vector3(EYE.x, EYE.y, eyeZ), distance: 1.2 },
      { name: 'slogan',  position: new THREE.Vector3(SLOGAN.x + .1, SLOGAN.y, Z.F1.f(SLOGAN.x, SLOGAN.y)), distance: 1.6 },
      { name: 'stiksel', position: corner, distance: 1.0 },
      { name: 'leer',    position: new THREE.Vector3(-.4, -.55, frontZ(-.4, -.55)), distance: 0.9 },
    ],
  };
}
