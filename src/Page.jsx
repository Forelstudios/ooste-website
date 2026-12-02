import { useRef, useState } from 'react';
import { COLORS } from './colors.js';

const BASE = import.meta.env.BASE_URL;

// Eén vibe-foto met korte verhaaltekst en knop naar de verhaalpagina (tekst volgt van de klant)
export function Vibes() {
  return (
    <section className="vibes" id="vibes">
      <figure className="rv"><img src={`${BASE}vibes/cabrio.webp`} alt="" loading="lazy" /></figure>
      <div className="rv vtext">
        <h2>Het verhaal achter Oosté</h2>
        <p>Placeholder — korte tekst over het verhaal van Oosté, volgt van de klant.</p>
        <a className="btn" href="#verhaal">Lees het verhaal</a>
      </div>
    </section>
  );
}

// Productpagina: foto per kleur, kleurkeuze, in tas. Prijs en tekst volgen van de klant.
export function Product({ color, setColor, addBag }) {
  const i = COLORS.findIndex(c => c.name === color.name);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const img = useRef(), bag = useRef(), bagBack = useRef(), box = useRef();

  // witte tas verschijnt onder de houder; de houder (bij meer: een waaier) krimpt en gaat erin; tas verdwijnt weer
  const add = async () => {
    if (busy) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { addBag(qty, i); setQty(1); return; }
    setBusy(true);
    const src = img.current, B = bag.current, BB = bagBack.current, w = src.offsetWidth, h = src.offsetHeight;
    const mid = (qty - 1) / 2, step = qty > 1 ? Math.min(15, 36 / (qty - 1)) : 0;
    const clones = Array.from({ length: qty }, () => {
      const c = document.createElement('img');
      c.src = src.src; c.alt = ''; c.className = 'clone'; box.current.appendChild(c); return c;
    });
    src.style.visibility = 'hidden';
    const sc = (B.offsetWidth * .4) / w;                        // past ruim in de opening van de tas
    const inside = h * .82 + B.offsetHeight * .5 - h / 2;       // diep in de tas
    const fan = k => `translateX(${(k - mid) * w * .08}px) rotate(${(k - mid) * step}deg) scale(.62)`;
    const small = k => `translate(${(k - mid) * w * .03}px, 0) scale(${sc}) rotate(${(k - mid) * step * .3}deg)`;
    const run = (el, kf, o) => el.animate(kf, { fill: 'forwards', ...o }).finished;
    const both = (kf, o) => Promise.all([BB, B].map(el => run(el, kf, o)));

    // 1 tas schuift in beeld terwijl de houder(s) tegelijk uitwaaieren en krimpen naar het midden · 2 hard de tas in · 3 tas schuift uit beeld
    both([{ opacity: 1, transform: 'translate(-50%, 70px) scale(.96)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' });
    await Promise.all(clones.map((c, k) => run(c, [{ transform: 'none' }, { transform: fan(k), offset: .4 }, { transform: small(k) }], { duration: 520, easing: 'cubic-bezier(.45,0,.2,1)' })));
    await Promise.all(clones.map((c, k) => run(c, [{ transform: small(k) }, { transform: `translate(${(k - mid) * w * .01}px, ${inside}px) scale(${sc}) rotate(0deg)` }],
      { duration: 280, delay: (qty - 1 - k) * 60, easing: 'cubic-bezier(.65,0,1,.7)' })));
    clones.forEach(c => c.remove());                            // zitten achter de tas: weghalen vóór de tas wegschuift
    addBag(qty, i);
    await both([{ transform: 'translate(-50%, 0) scale(1)' }, { transform: 'translate(-50%, 0) scale(1.05, .95)', offset: .4 }, { transform: 'translate(-50%, 0) scale(1)' }], { duration: 260 });
    const out = innerHeight - B.getBoundingClientRect().top + 30;   // helemaal onder uit beeld
    await both([{ opacity: 1, transform: 'translate(-50%, 0)' }, { opacity: 1, transform: `translate(-50%, ${out}px)` }], { duration: 520, delay: 80, easing: 'cubic-bezier(.5,0,.9,.5)' });
    [B, BB].forEach(el => el.getAnimations().forEach(x => x.cancel()));
    const cur = img.current; cur.style.visibility = ''; cur.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
    setBusy(false); setQty(1);
  };

  return (
    <section className="product" id="product">
      <div className="pimg rv" ref={box}>
        {/* alle kleuren liggen op elkaar; de gekozen vloeit zacht over de vorige heen (geen sprong) */}
        <div className="pstack">
          {COLORS.map((c, n) => (
            <img key={c.name} ref={el => { if (el && n === i) img.current = el; }} className={n === i ? 'on' : ''} src={`${BASE}product/${n}.png`} alt={n === i ? `Pasjeshouder ${c.name}` : ''} />
          ))}
        </div>
        {/* papieren tasje met zijvouw, vlakke vlakken: achterkant (achter de vallende houders) en voorkant */}
        <div className="bagfx bagback" ref={bagBack} aria-hidden="true">
          <svg viewBox="-7 0 200 220">
            <path d="M74 60V44a37 37 0 0 1 74 0v16" fill="none" stroke="#a89f8c" strokeWidth="4" strokeLinecap="round" />
            <path d="M10 70H140L158 76 176 58H46z" fill="#b3ab99" />
            <path d="M46 58H176L158 76 140 70z" fill="#c4bcaa" />
          </svg>
        </div>
        <div className="bagfx" ref={bag} aria-hidden="true">
          <svg viewBox="-7 0 200 220">
            <path d="M10 70H140V206H10z" fill="#fbf9f5" />
            <path d="M10 70H140V82H10z" fill="#f0ebe0" />
            <path d="M140 70L158 76V202L140 206z" fill="#e3ddcf" />
            <path d="M158 76L176 58V194L158 202z" fill="#c9c2b1" />
            <path d="M38 72V56a37 37 0 0 1 74 0v16" fill="none" stroke="#d3cbb9" strokeWidth="4" strokeLinecap="round" />
            <circle cx="38" cy="74" r="3.2" fill="#c3bba8" /><circle cx="112" cy="74" r="3.2" fill="#c3bba8" />
          </svg>
          <img src={`${BASE}logo-woord.png`} alt="" />
        </div>
      </div>
      <div className="pinfo rv">
        <h2>{color.name}</h2>
        <p className="price">Prijs volgt</p>
        <div className="swatches">
          {COLORS.map((c, n) => (
            <button key={c.name} aria-label={c.name} className={'swatch' + (n === i ? ' active' : '')}
              style={{ background: c.leather, '--m': c.metal }} onClick={() => setColor(n)} />
          ))}
        </div>
        <p className="tx">Placeholder — productomschrijving volgt van Oosté.</p>
        <ul>
          <li><span>Materiaal</span>Leer</li>
          <li><span>Afwerking</span>Metallic print</li>
          <li><span>Uitvoeringen</span>Bordeaux / goud · Groen / goud · Navy / zilver</li>
        </ul>
        <div className="buyrow">
          <div className="qty" role="group" aria-label="Aantal">
            <button aria-label="Minder" onClick={() => setQty(q => Math.max(1, q - 1))} disabled={qty <= 1}>−</button>
            <output aria-live="polite">{qty}</output>
            <button aria-label="Meer" onClick={() => setQty(q => Math.min(9, q + 1))} disabled={qty >= 9}>+</button>
          </div>
          <button className="btn dark" onClick={add} disabled={busy}>In tas</button>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <img src={`${BASE}logo-woord.png`} alt="Oosté" />
      <span>Instagram · Contact</span>
    </footer>
  );
}
