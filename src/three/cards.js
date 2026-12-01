// Oosté — betaalpasjes die uit de houder vliegen.
//
// CONTRACT (pasjes.html leunt hierop, niet breken):
//   buildCard(i, { W, H }) → THREE.Group
//     i = 0, 1, 2 (drie verschillende ontwerpen)
//     W×H = maat van het pasje in wereld-eenheden (landscape), komt uit model.js (H3D.card)
//     group is gecentreerd op (0,0,0), voorkant kijkt naar +z, dikte heel klein (~0.006)
//   Alle materialen mogen `transparent = true` hebben: pasjes.html fadet ze via material.opacity.
//
// Opbouw per pasje: ISO-vorm (85,6 × 54 mm, hoekradius 3,18 mm) als dunne extrusie voor de rand,
// met daarop een voor- en achtervlak. Alles op die vlakken is procedureel getekend op canvas
// (kleur, ruwheid/metaal, hoogte → normal map, hologram via iridescence-map).
// Merken en nummers zijn verzonnen; geen echte bank- of kaartlogo's.
import * as THREE from 'three';

// ---------- ontwerpen ----------
const DESIGNS = [
  { // 0 — mat zwart metaal, lasergegraveerd
    key: 'noir', metal: true, brushed: .5,
    base: ['#252527', '#161618'], rough: .5, metalness: .85,
    ink: '#8e8a84', inkRough: .75, inkMetal: .25, inkHeight: -14,
    edge: { color: '#3b3b3e', metalness: 1, roughness: .28 },
    bank: 'MAISON VELDE', tier: 'PRIVÉ', name: 'J. VAN DER VELDE', num: '0921 4407 1186 3302', exp: '09/29', cvc: '418',
    stripe: '#0c0c0d', pattern: 'rings',
  },
  { // 1 — crème parelmoer, glanzend kunststof, reliëfcijfers met goudtip, hologram
    key: 'pearl', metal: false, brushed: 0,
    base: ['#ddd1bb', '#c4b394'], rough: .42, metalness: 0,
    ink: '#2b241c', inkRough: .45, inkMetal: 0, inkHeight: 0,
    tip: '#c8a462', emboss: true,
    edge: { color: '#e6dccb', metalness: 0, roughness: .45 },
    bank: 'Aubade', tier: 'ATELIER', name: 'M. DE VRIES', num: '6113 0582 7730 2148', exp: '04/28', cvc: '205',
    stripe: '#1d1915', pattern: 'waves', holo: true,
  },
  { // 2 — champagnegoud metaal, geborsteld, donker gegraveerd
    key: 'champ', metal: true, brushed: .45,
    base: ['#c9ae78', '#9c7f48'], rough: .34, metalness: 1,
    ink: '#2e2314', inkRough: .85, inkMetal: 0, inkHeight: -14,
    edge: { color: '#d2b67f', metalness: 1, roughness: .22 },
    bank: 'AURELIA', tier: 'RESERVE', name: 'S. OOSTERHOF', num: '3384 6602 9045 1173', exp: '11/30', cvc: '761',
    stripe: '#1c150c', pattern: 'lines',
  },
];

// ---------- canvas-maat: 85,6 mm breed ----------
const RW = 1400,   // bakresolutie; scherp genoeg voor de waaier op retina
      RH = Math.round(RW * 54 / 85.6);
const K = RW / 85.6;                                   // px per mm
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';
const SERIF = '"Cormorant Garamond", "Didot", Georgia, serif';

function layer() { const cv = document.createElement('canvas'); cv.width = RW; cv.height = RH; return { cv, c: cv.getContext('2d') }; }
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const rm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;   // G = ruwheid, B = metaal
const hgt = v => { const g = Math.round(128 + v); return `rgb(${g},${g},${g})`; };

// tekst met spatiëring (letterSpacing wordt niet overal ondersteund)
function text(c, s, x, y, size, { font = SANS, weight = 400, track = 0, align = 'left', italic = false } = {}) {
  c.font = `${italic ? 'italic ' : ''}${weight} ${size * K}px ${font}`;
  c.textBaseline = 'alphabetic';
  const tr = track * size * K;
  const w = [...s].reduce((a, ch) => a + c.measureText(ch).width + tr, -tr);
  let px = x * K - (align === 'center' ? w / 2 : align === 'right' ? w : 0);
  for (const ch of s) { c.fillText(ch, px, y * K); px += c.measureText(ch).width + tr; }
  return w / K;
}
// teken dezelfde vorm op meerdere lagen met eigen stijl per laag
function on(L, styles, draw) {
  for (const k in styles) { if (!L[k] || styles[k] == null) continue; const c = L[k].c; c.save(); c.fillStyle = c.strokeStyle = styles[k]; draw(c, k); c.restore(); }
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x * K, y * K, w * K, h * K, r * K); }

// hoogte → normal map (Sobel-achtig, in place op een nieuw canvas)
function toNormal(src, strength) {
  const { cv, c } = layer();
  const s = src.c.getImageData(0, 0, RW, RH).data, o = c.createImageData(RW, RH), d = o.data;
  const H = (x, y) => s[((y < 0 ? 0 : y >= RH ? RH - 1 : y) * RW + (x < 0 ? 0 : x >= RW ? RW - 1 : x)) * 4];
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength / 255, dy = (H(x, y + 1) - H(x, y - 1)) * strength / 255;
    const l = Math.hypot(dx, dy, 1), i = (y * RW + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  c.putImageData(o, 0, 0); return cv;
}

// geborsteld metaal: horizontale strepen in kleur, ruwheid en hoogte
function brush(L, amt, seed) {
  if (!amt) return;
  const R = rng(seed);
  const row = new Float32Array(RH); let v = 0;
  for (let y = 0; y < RH; y++) { v = v * .6 + (R() - .5); row[y] = v; }
  for (let n = 0; n < RH * 1.6; n++) {
    const y = R() * RH, x = R() * RW * 1.2 - RW * .1, w = RW * (.15 + R() * .7), a = (R() - .5);
    on(L, { col: a > 0 ? `rgba(255,255,255,${a * .07 * amt})` : `rgba(0,0,0,${-a * .09 * amt})`,
            rm: `rgba(0,${a > 0 ? 0 : 255},128,${Math.abs(a) * .06 * amt})`,
            h: a > 0 ? `rgba(255,255,255,${a * .12 * amt})` : `rgba(0,0,0,${-a * .12 * amt})` },
      c => c.fillRect(x, y, w, 1 + R() * 1.5 * K / 24));
  }
  for (let y = 0; y < RH; y += 2) on(L, { col: `rgba(${row[y] > 0 ? 255 : 0},${row[y] > 0 ? 255 : 0},${row[y] > 0 ? 255 : 0},${Math.min(.05, Math.abs(row[y]) * .025) * amt})` }, c => c.fillRect(0, y, RW, 2));
}

// ---------- onderdelen ----------
function chip(L, x, y) {
  const w = 11.4, h = 9.2, r = 1.5;
  on(L, { col: (() => { const g = L.col.c.createLinearGradient(x * K, y * K, (x + w) * K, (y + h) * K); g.addColorStop(0, '#f2dc9e'); g.addColorStop(.45, '#d1ad62'); g.addColorStop(.7, '#e6c98a'); g.addColorStop(1, '#a9853f'); return g; })(),
    rm: rm(.24, 1), h: hgt(10) }, c => { rrect(c, x, y, w, h, r); c.fill(); });
  // groeven tussen de contactvlakken
  const gx1 = x + w * .34, gx2 = x + w * .66, t = .32;
  const groove = c => {
    c.lineWidth = t * K; c.lineCap = 'round'; c.beginPath();
    c.moveTo(gx1 * K, y * K); c.lineTo(gx1 * K, (y + h) * K);
    c.moveTo(gx2 * K, y * K); c.lineTo(gx2 * K, (y + h) * K);
    for (const f of [1 / 3, 2 / 3]) { c.moveTo(x * K, (y + h * f) * K); c.lineTo(gx1 * K, (y + h * f) * K); c.moveTo(gx2 * K, (y + h * f) * K); c.lineTo((x + w) * K, (y + h * f) * K); }
    c.moveTo(gx1 * K, (y + h / 2) * K); c.lineTo((gx1 + .9) * K, (y + h / 2) * K);
    c.moveTo(gx2 * K, (y + h / 2) * K); c.lineTo((gx2 - .9) * K, (y + h / 2) * K);
    c.stroke();
    c.beginPath(); c.roundRect((gx1 + .9) * K, (y + h * .3) * K, (gx2 - gx1 - 1.8) * K, h * .4 * K, .7 * K); c.stroke();
  };
  on(L, { col: 'rgba(92,66,24,.85)', rm: rm(.55, .6), h: hgt(-16) }, groove);
  // fijne glans langs de rand
  on(L, { col: 'rgba(255,240,200,.5)' }, c => { c.lineWidth = .12 * K; rrect(c, x + .1, y + .1, w - .2, h - .2, r); c.stroke(); });
}
function contactless(L, x, y, s, styles) {
  on(L, styles, c => {
    c.lineWidth = .42 * K * s; c.lineCap = 'round';
    for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x * K, y * K, (1.0 + k * 1.05) * K * s, -Math.PI / 3.6, Math.PI / 3.6); c.stroke(); }
  });
}
// verzonnen netwerkmerk "ORBIS": ring met boog + woordmerk
function orbis(L, x, y, s, styles) {
  on(L, styles, c => {
    c.lineWidth = .35 * K * s;
    c.beginPath(); c.arc(x * K, y * K, 2.4 * K * s, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(x * K, y * K, 2.4 * K * s, .9 * K * s, -.5, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(x * K, y * K, .45 * K * s, 0, Math.PI * 2); c.fill();
    text(c, 'ORBIS', x + 3.4 * s, y + 1.1 * s, 3.1 * s, { weight: 500, track: .28 });
  });
}
// reliëf (plastic): opgehoogd met afgeronde flank + goudtip
function embossed(L, d, s, x, y, size) {
  const opt = { weight: 500, track: .16 };
  const st = L.h.c; st.save();
  for (const [lw, g] of [[.55, 14], [.36, 26], [.18, 38]]) { st.strokeStyle = st.fillStyle = hgt(g); st.lineWidth = lw * K; st.lineJoin = 'round'; strokeText(st, s, x, y, size, opt); }
  st.fillStyle = hgt(46); text(st, s, x, y, size, opt); st.restore();
  // schaduwrand onder het reliëf in de kleurlaag, daarna de goudtip
  on(L, { col: 'rgba(80,60,30,.22)' }, c => { c.lineWidth = .35 * K; c.lineJoin = 'round'; strokeText(c, s, x + .08, y + .1, size, opt); });
  on(L, { col: d.tip, rm: rm(.3, .95) }, c => text(c, s, x, y, size, opt));
  on(L, { col: 'rgba(255,245,215,.55)' }, c => text(c, s, x - .05, y - .06, size * .995, opt));
}
function strokeText(c, s, x, y, size, opt) { const f = c.fillText; c.fillText = c.strokeText; text(c, s, x, y, size, opt); c.fillText = f; }

// ink: laser (metaal) of druk (plastic)
function ink(L, d, s, x, y, size, opt) {
  on(L, { col: d.ink, rm: rm(d.inkRough, d.inkMetal), h: d.inkHeight ? hgt(d.inkHeight) : null }, c => text(c, s, x, y, size, opt));
}

function pattern(L, d) {
  const c = L.col.c; c.save();
  if (d.pattern === 'rings') {           // fijne guilloche-ringen, gegraveerd, alleen zichtbaar in het licht
    on(L, { rm: 'rgba(0,255,0,.07)', h: 'rgba(0,0,0,.05)', col: 'rgba(255,255,255,.025)' }, c => {
      c.lineWidth = .08 * K;
      for (let k = 0; k < 70; k++) { c.beginPath(); c.arc(78 * K, 60 * K, (10 + k * .9) * K, 0, Math.PI * 2); c.stroke(); }
    });
  } else if (d.pattern === 'waves') {    // golvende guilloche in licht goud
    on(L, { col: 'rgba(190,160,100,.16)', h: 'rgba(255,255,255,.05)' }, c => {
      c.lineWidth = .07 * K;
      for (let k = 0; k < 46; k++) {
        c.beginPath();
        for (let x = 0; x <= 86; x += .5) {
          const y = 8 + k * 1.05 + Math.sin(x * .11 + k * .17) * 3.2 + Math.sin(x * .031 + k * .05) * 5;
          x ? c.lineTo(x * K, y * K) : c.moveTo(x * K, y * K);
        }
        c.stroke();
      }
    });
  } else if (d.pattern === 'lines') {   // dun diagonaal lijnenspel rechtsboven
    on(L, { col: 'rgba(90,65,25,.12)', h: hgt(-6) }, c => {
      c.lineWidth = .1 * K;
      for (let k = 0; k < 40; k++) { c.beginPath(); c.moveTo((48 + k * 1.1) * K, 0); c.lineTo((86 + k * 1.1) * K, 40 * K); c.stroke(); }
    });
  }
  c.restore();
}

function hologram(L, x, y, w, h) {
  const R = rng(7);
  on(L, { col: (() => { const g = L.col.c.createLinearGradient(x * K, y * K, (x + w) * K, (y + h) * K); g.addColorStop(0, '#e4e4ea'); g.addColorStop(.5, '#b9bcc6'); g.addColorStop(1, '#dcdce2'); return g; })(),
    rm: rm(.12, .95), ir: 'rgb(255,128,0)', h: hgt(4) }, c => { rrect(c, x, y, w, h, 1); c.fill(); });
  const cx = x + w / 2, cy = y + h / 2;
  // diffractieringen → dikte (G) en heel fijne hoogtegroeven
  for (let k = 0; k < 60; k++) {
    const r = .25 + k * .14;
    on(L, { ir: `rgba(255,${Math.round(128 + 127 * Math.sin(k * .7))},0,1)`, h: hgt(k % 2 ? 9 : -2) }, c => {
      c.save(); rrect(c, x, y, w, h, 1); c.clip(); c.lineWidth = .14 * K; c.beginPath(); c.arc(cx * K, cy * K, r * K, 0, Math.PI * 2); c.stroke(); c.restore();
    });
  }
  // rozet in het midden
  on(L, { ir: 'rgb(255,30,0)', col: 'rgba(255,255,255,.35)', h: hgt(14) }, c => {
    c.lineWidth = .18 * K;
    for (let k = 0; k < 12; k++) { c.beginPath(); c.ellipse(cx * K, cy * K, 3.2 * K, 1.0 * K, k * Math.PI / 12, 0, Math.PI * 2); c.stroke(); }
  });
  on(L, { ir: 'rgb(255,230,0)' }, c => { for (let k = 0; k < 40; k++) { c.beginPath(); c.arc((x + R() * w) * K, (y + R() * h) * K, .15 * K, 0, 7); c.fill(); } });
}

// ---------- voorkant ----------
function paintFront(L, d, i) {
  const c = L.col.c;
  const g = c.createLinearGradient(0, 0, RW, RH); g.addColorStop(0, d.base[0]); g.addColorStop(1, d.base[1]);
  c.fillStyle = g; c.fillRect(0, 0, RW, RH);
  if (d.key === 'pearl') {               // parelmoer: zachte lichte vlek
    const rg = c.createRadialGradient(RW * .25, RH * .2, 0, RW * .25, RH * .2, RW * .7);
    rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = rg; c.fillRect(0, 0, RW, RH);
  }
  if (d.key === 'champ') {               // champagne: brede zachte band
    const bg = c.createLinearGradient(0, RH, RW, 0); bg.addColorStop(.25, 'rgba(255,248,225,0)'); bg.addColorStop(.5, 'rgba(255,248,225,.22)'); bg.addColorStop(.75, 'rgba(255,248,225,0)');
    c.fillStyle = bg; c.fillRect(0, 0, RW, RH);
  }
  L.rm.c.fillStyle = rm(d.rough, d.metalness); L.rm.c.fillRect(0, 0, RW, RH);
  L.h.c.fillStyle = hgt(0); L.h.c.fillRect(0, 0, RW, RH);
  if (L.ir) { L.ir.c.fillStyle = d.key === 'pearl' ? 'rgb(28,70,0)' : 'rgb(0,0,0)'; L.ir.c.fillRect(0, 0, RW, RH); }
  brush(L, d.brushed, 11 + i * 31);
  pattern(L, d);

  // merk van de (verzonnen) bank
  if (d.key === 'pearl') {
    ink(L, d, d.bank, 7, 11.5, 6.2, { font: SERIF, weight: 400, italic: true, track: .02 });
    ink(L, d, d.tier, 7.2, 15.6, 1.9, { weight: 500, track: .42 });
  } else {
    ink(L, d, d.bank, 7, 10.6, 3.3, { font: SERIF, weight: 400, track: .32 });
    ink(L, d, d.tier, 7.1, 14.2, 1.7, { weight: 500, track: .5 });
  }
  if (d.holo) hologram(L, 66, 5.5, 13.2, 9.6);

  chip(L, 9.6, 21.2);
  const cl = { col: d.ink, rm: rm(d.inkRough, d.inkMetal), h: d.inkHeight ? hgt(d.inkHeight * .8) : null };
  if (d.metal) contactless(L, 25.2, 25.8, 1, cl); else contactless(L, 79.2, 25.8, .85, cl);

  if (d.emboss) {
    embossed(L, d, d.num, 7, 40.3, 4.3);
    on(L, { col: d.ink }, c => text(c, 'VALID', 32.2, 44.7, 1.05, { weight: 500, track: .2 }));
    on(L, { col: d.ink }, c => text(c, 'THRU', 32.2, 46.0, 1.05, { weight: 500, track: .2 }));
    embossed(L, d, d.exp, 37, 46.2, 2.7);
    embossed(L, d, d.name, 7, 51.0, 2.7);
  } else {
    ink(L, d, d.num, 7, 39.6, 3.6, { weight: 400, track: .18 });
    ink(L, d, 'VALID THRU', 7, 44.7, 1.1, { weight: 500, track: .3 });
    ink(L, d, d.exp, 18.6, 44.9, 2.3, { weight: 400, track: .15 });
    ink(L, d, d.name, 7, 50.6, 2.3, { weight: 400, track: .24 });
  }
  orbis(L, 69.8, 48.2, .9, { col: d.ink, rm: rm(d.inkRough, d.inkMetal), h: d.inkHeight ? hgt(d.inkHeight) : null });
}

// ---------- achterkant ----------
function paintBack(L, d, i) {
  const c = L.col.c;
  const g = c.createLinearGradient(RW, 0, 0, RH); g.addColorStop(0, d.base[0]); g.addColorStop(1, d.base[1]);
  c.fillStyle = g; c.fillRect(0, 0, RW, RH);
  L.rm.c.fillStyle = rm(d.rough, d.metalness); L.rm.c.fillRect(0, 0, RW, RH);
  L.h.c.fillStyle = hgt(0); L.h.c.fillRect(0, 0, RW, RH);
  brush(L, d.brushed, 5 + i * 17);

  // magneetstrip
  on(L, { col: d.stripe, rm: rm(.62, 0), h: hgt(6) }, c => c.fillRect(0, 5.5 * K, RW, 10.3 * K));
  on(L, { col: 'rgba(255,255,255,.04)' }, c => { for (let k = 0; k < 6; k++) c.fillRect(0, (6.2 + k * 1.6) * K, RW, .5 * K); });

  // handtekeningveld met fijn patroon + CVC
  const sx = 7, sy = 20, sw = 54, sh = 8.6;
  on(L, { col: '#e2d9c6', rm: rm(.7, 0), h: hgt(3) }, c => c.fillRect(sx * K, sy * K, sw * K, sh * K));
  on(L, { col: 'rgba(160,140,110,.35)' }, c => {
    c.save(); c.beginPath(); c.rect(sx * K, sy * K, sw * K, sh * K); c.clip();
    c.rotate(-.18);
    for (let r = -2; r < 12; r++) text(c, 'ORBIS · ORBIS · ORBIS · ORBIS · ORBIS · ORBIS · ORBIS · ORBIS', sx - 4, sy + r * 1.05 + 9, .8, { weight: 500, track: .3 });
    c.restore();
  });
  on(L, { col: '#ebe4d5', rm: rm(.7, 0) }, c => c.fillRect((sx + sw + 1.2) * K, sy * K, 9 * K, sh * K));
  on(L, { col: '#1e1b17' }, c => {
    text(c, d.num.slice(-4), sx + sw - 1.5, sy + 5.6, 2.1, { weight: 400, italic: true, track: .05, align: 'right' });
    text(c, d.cvc, sx + sw + 5.7, sy + 5.6, 2.3, { weight: 500, italic: true, track: .08, align: 'center' });
  });
  on(L, { col: d.ink }, c => text(c, 'AUTHORISED SIGNATURE — NOT VALID UNLESS SIGNED', sx, sy + sh + 1.6, .85, { weight: 500, track: .22 }));

  // kleine lettertjes
  const fine = [
    `This card is issued by ${d.bank.toUpperCase()} and remains its property. Use is subject to the cardholder agreement.`,
    'If found, please return to any branch or post to Herengracht 1, 1015 BA Amsterdam. Misuse will be prosecuted.',
    'Card services, day and night: +31 20 000 0000  ·  From abroad call collect. Contactless payments within limits.',
  ];
  fine.forEach((s, k) => ink(L, d, s, 7, 34.5 + k * 2.05, 1.05, { weight: 400, track: .05 }));
  ink(L, d, d.bank, 7, 48.5, 2.2, { font: SERIF, weight: 400, track: d.key === 'pearl' ? .04 : .3, italic: d.key === 'pearl' });
  ink(L, d, 'Customer service  +31 20 000 0000', 7, 51.2, .95, { weight: 400, track: .15 });
  if (d.holo) hologram(L, 52, 42, 9.6, 7.2);
  orbis(L, 71.5, 48.2, .8, { col: d.ink, rm: rm(d.inkRough, d.inkMetal), h: d.inkHeight ? hgt(d.inkHeight) : null });
}

// ---------- materialen ----------
// ---------- bakken (alleen scripts/bake.html) ----------
// Tekent alle lagen van één kant van een pasje. Het resultaat wordt als WebP opgeslagen in
// public/cards/, zodat de site niets hoeft uit te rekenen (dat kostte ~4 s CPU bij het laden).
export const CARD_COUNT = DESIGNS.length;
export function bakeFace(i, back) {
  const d = DESIGNS[i], L = { col: layer(), rm: layer(), h: layer(), ir: d.holo ? layer() : null };
  (back ? paintBack : paintFront)(L, d, i);
  const out = { col: L.col.cv, rm: L.rm.cv, nrm: toNormal(L.h, RW / 512 * 1.6) };
  if (L.ir) out.ir = L.ir.cv;
  return out;
}

// ---------- runtime: gebakken plaatjes laden ----------
const loader = new THREE.TextureLoader();
function load(i, face, kind, srgb, m, apply) {
  loader.load(`${import.meta.env.BASE_URL}cards/c${i}-${face}-${kind}.webp`, t => {
    t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    apply(t); m.needsUpdate = true;
  });
}
function faceMaterial(d, back, i) {
  const face = back ? 'back' : 'front';
  // tot de plaatjes binnen zijn: effen basiskleur, zodat er nooit een gat zit
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: d.rough, metalness: d.metalness, transparent: true,
    clearcoat: d.metal || back ? 0 : .3, clearcoatRoughness: .12, specularIntensity: d.metal ? 1 : .35, envMapIntensity: d.metal ? 1 : .55,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  m.color.set(d.base[0]);
  load(i, face, 'col', true, m, t => { m.map = t; m.color.set('#ffffff'); });
  load(i, face, 'rm', false, m, t => { m.roughnessMap = m.metalnessMap = t; m.roughness = m.metalness = 1; });
  load(i, face, 'nrm', false, m, t => { m.normalMap = t; m.normalScale.set(1, 1); });
  if (d.holo) load(i, face, 'ir', false, m, t => { m.iridescence = 1; m.iridescenceMap = m.iridescenceThicknessMap = t; m.iridescenceIOR = 1.8; m.iridescenceThicknessRange = [180, 720]; });
  return m;
}

// ISO-vorm: afgeronde rechthoek, UV's 0..1 over het hele pasje
function cardShape(W, H, r) {
  const s = new THREE.Shape(), x = -W / 2, y = -H / 2;
  s.moveTo(x + r, y); s.lineTo(x + W - r, y); s.quadraticCurveTo(x + W, y, x + W, y + r);
  s.lineTo(x + W, y + H - r); s.quadraticCurveTo(x + W, y + H, x + W - r, y + H);
  s.lineTo(x + r, y + H); s.quadraticCurveTo(x, y + H, x, y + H - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function faceGeo(shape, W, H, flip) {
  const g = new THREE.ShapeGeometry(shape, 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) uv.setXY(k, flip ? .5 - p.getX(k) / W : p.getX(k) / W + .5, p.getY(k) / H + .5);
  return g;
}

export function buildCard(i, { W, H }) {
  const d = DESIGNS[i % DESIGNS.length];
  // ISO 85,6 × 54 passend in W×H
  const s = Math.min(W / 85.6, H / 54), cw = 85.6 * s, ch = 54 * s, r = 3.18 * s;
  const T = .0062;    // echte 0,76 mm zou ~.023 zijn; de vakken in de houder liggen .007 uit elkaar
  const shape = cardShape(cw, ch, r);
  const group = new THREE.Group();

  const edge = new THREE.MeshPhysicalMaterial({ ...d.edge, transparent: true, clearcoat: d.metal ? 0 : .5, clearcoatRoughness: .2 });
  const body = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 8 });
  body.translate(0, 0, -T / 2);
  group.add(new THREE.Mesh(body, edge));

  const front = new THREE.Mesh(faceGeo(shape, cw, ch, false), faceMaterial(d, false, i % DESIGNS.length));
  front.position.z = T / 2 + .0002;
  const back = new THREE.Mesh(faceGeo(shape, cw, ch, false), faceMaterial(d, true, i % DESIGNS.length));
  back.rotation.y = Math.PI; back.position.z = -T / 2 - .0002;
  group.add(front, back);

  group.traverse(o => o.isMesh && (o.material.transparent = true));
  return group;
}
