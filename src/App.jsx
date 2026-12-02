import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import Hero from './Hero.jsx';
import { Nav, Menu } from './Nav.jsx';
import { Bag } from './Bag.jsx';
import { Story } from './Story.jsx';
import { Checkout } from './Checkout.jsx';
import { Vibes, Product, Footer } from './Page.jsx';
import { COLORS, query } from './colors.js';

const BASE = import.meta.env.BASE_URL;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const HERO_SPACE = 2.1;   // hoogte van de ruimte vóór het verhaal, in schermhoogtes (zelfde waarde als .herospace in styles.css)
const forced = query.has('p') ? parseFloat(query.get('p')) : 0;

export default function App() {
  const [color, setColor] = useState(+query.get('c') || 0);
  const [tour, setTour] = useState(forced > 0);     // details-tour open (de 3D scroll-animatie)
  const [items, setItems] = useState({});          // tas: { kleurindex: aantal }
  const [bagOpen, setBagOpen] = useState(false);
  const bag = Object.values(items).reduce((s, q) => s + q, 0);
  const setQty = (i, q) => setItems(it => ({ ...it, [i]: Math.max(0, q) }));
  // DOM-elementen/waarden die de 3D-loop elke frame leest of bijwerkt (zonder React-rerender)
  const ui = useRef(), detail = useRef(), dt = useRef(), swatches = useRef();
  const tourEl = useRef(), fix = useRef(), hl = useRef(), mode = useRef(tour), h = useRef(0);
  // exiting: tour is net dicht en de pagina scrolt nog weg; de hero blijft dan bevroren op het einde van de tour (geen terugspoel-flits)
  const exiting = useRef(false), exitY = useRef(0), tourNow = useRef(tour);
  mode.current = tour || exiting.current; tourNow.current = tour;

  // scrollen op de pagina: logo schuift naar links (h 0→1), daarna scrolt de hero mee omhoog
  useEffect(() => {
    const onScroll = () => {
      const y = scrollY, vh = innerHeight, k = ease(clamp(y / (vh * .55)));
      h.current = query.has('bare') ? 0 : query.has('h') ? parseFloat(query.get('h')) : k;
      document.body.classList.toggle('scrolled', y > 8 || forced > 0 || document.body.classList.contains('onstory') || document.body.classList.contains('oncheck'));
      fix.current.style.setProperty('--h', h.current.toFixed(3));
      fix.current.style.transform = `translateY(${-Math.max(0, y - vh * (HERO_SPACE - 1))}px)`;   // hero blijft heel staan tot het verhaal hem raakt
      hl.current.classList.toggle('on', h.current > .7);
      // hero is uit beeld (of de bezoeker scrolt terug omhoog): pas dan mag de 3D-scène onzichtbaar terug naar begin
      if (exiting.current && (y >= vh * (HERO_SPACE - .02) || y < exitY.current - 6)) {
        exiting.current = false; mode.current = tourNow.current; document.body.classList.remove('exiting', 'zoom', 'uil');
      }
    };
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
    if (query.has('y')) scrollTo(0, parseFloat(query.get('y')) * innerHeight);   // voor screenshots
    if (query.has('menu')) document.body.classList.add('menu-open');
    if (query.has('bare')) document.body.classList.add('bare');
    if (query.has('sections')) document.body.classList.add('sections');
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); };
  }, []);

  // tour open/dicht: pagina vergrendelen, tour altijd vanaf het begin
  useEffect(() => {
    document.body.classList.toggle('tour', tour);
    if (tourEl.current) tourEl.current.scrollTop = 0;
    if (!tour && !exiting.current) { document.body.classList.remove('zoom', 'uil'); }
    const esc = e => e.key === 'Escape' && (setTour(false), setBagOpen(false));
    addEventListener('keydown', esc);

    // onderaan de tour nog een keer doorscrollen: terug naar de gewone pagina (zelfde plek als vóór de tour),
    // waar je verder scrolt naar verhaal en product
    const el = tourEl.current;
    let since = 0, y0 = 0;
    const atEnd = () => el.scrollTop >= el.scrollHeight - el.clientHeight - 2;
    const onScroll = () => { if (!atEnd()) since = 0; else if (!since) since = performance.now(); };
    // tour dicht; je scrollt gewoon door (geen automatische scroll): de hero blijft op het einde van de tour staan en schuift met de pagina weg
    const leave = () => { since = 0; exiting.current = true; exitY.current = scrollY; document.body.classList.add('exiting'); setTour(false); };
    const onWheel = e => { if (forced > 0) return; if (e.deltaY > 0 && atEnd() && since && performance.now() - since > 150) leave(); };
    const onTouchStart = e => { y0 = e.touches[0].clientY; };
    const onTouchMove = e => { if (forced > 0) return; if (y0 - e.touches[0].clientY > 40 && atEnd() && since && performance.now() - since > 150) leave(); };
    if (tour && el) {
      el.addEventListener('scroll', onScroll, { passive: true }); el.addEventListener('wheel', onWheel, { passive: true });
      el.addEventListener('touchstart', onTouchStart, { passive: true }); el.addEventListener('touchmove', onTouchMove, { passive: true });
    }
    return () => {
      removeEventListener('keydown', esc);
      if (el) { el.removeEventListener('scroll', onScroll); el.removeEventListener('wheel', onWheel); el.removeEventListener('touchstart', onTouchStart); el.removeEventListener('touchmove', onTouchMove); }
    };
  }, [tour]);

  // blokken onder de hero faden zacht in
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: .12 });
    document.querySelectorAll('.rv').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  // verhaalpagina leeft op #verhaal; de rest is de gewone homepage
  // ook #afrekenen (afrekenpagina) werkt zo: schuift van rechts in
  const [story, setStory] = useState(location.hash === '#verhaal');
  const [check, setCheck] = useState(location.hash === '#afrekenen');
  const sub = story || check;
  useEffect(() => {
    const sync = () => { setStory(location.hash === '#verhaal'); setCheck(location.hash === '#afrekenen'); };
    addEventListener('hashchange', sync); return () => removeEventListener('hashchange', sync);
  }, []);
  const panel = useRef(), cpanel = useRef();
  useEffect(() => {
    // verhaal en afrekenen schuiven van rechts over de homepage; de homepage blijft eronder staan (scrollstand blijft behouden)
    document.body.classList.toggle('onstory', story);
    document.body.classList.toggle('oncheck', check);
    document.body.classList.remove('menu-open');
    if (story) { setTour(false); panel.current.scrollTop = 0; }
    if (check) { setTour(false); setBagOpen(false); cpanel.current.scrollTop = 0; }
    dispatchEvent(new Event('scroll'));            // navbar-stijl opnieuw bepalen
  }, [story, check]);

  const leaveStory = () => { if (location.hash) history.pushState(null, '', location.pathname + location.search); setStory(false); setCheck(false); };
  const go = id => {
    document.body.classList.remove('menu-open'); setTour(false);
    if (id === 'verhaal') { location.hash = 'verhaal'; return; }
    if (sub) {                                     // eerst onder de pagina naar de plek scrollen, dan wegschuiven
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' }); leaveStory();
    } else requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }));
  };
  const home = () => { if (sub) { scrollTo(0, 0); leaveStory(); } else scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <>
      <Nav go={go} home={home} bag={bag} openBag={() => { document.body.classList.remove('menu-open'); setBagOpen(true); }} />
      <Menu go={go} />
      <Bag open={bagOpen} close={() => setBagOpen(false)} items={items} setQty={setQty} checkout={() => { setBagOpen(false); location.hash = 'afrekenen'; }} />

      {/* hero: vast beeld dat na de eerste scroll mee omhoog schuift */}
      <div className="herofix" ref={fix}>
        <div className="stage">
          <Canvas
            dpr={[1, 2]}
            resize={{ debounce: 0, scroll: false }}
            camera={{ fov: 30, near: .1, far: 200, position: [0, .7, 12] }}
            gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
          >
            <Hero color={COLORS[color]} refs={{ ui, detail, dt, swatches, tour: tourEl, mode, h }} />
          </Canvas>
        </div>

        <div className="hl" ref={hl}>
          <img className="wm" src={`${BASE}logo-woord.png`} alt="Oosté" />
        </div>
        <div className="hl-in">
          <p>Placeholder — korte tekst over Oosté, volgt van de klant.</p>
          <button className="btn" onClick={() => setTour(true)}>Bekijk details</button>
        </div>

        <div className="ui" ref={ui}>
          <div className="name">{COLORS[color].name}</div>
          <div className="swatches" ref={swatches}>
            {COLORS.map((c, i) => (
              <button key={c.name} aria-label={c.name} className={'swatch' + (i === color ? ' active' : '')}
                style={{ background: c.leather, '--m': c.metal }} onClick={() => setColor(i)} />
            ))}
          </div>
        </div>
        <div className="detail" ref={detail}>
          <div className="dt" ref={dt} />
          <div className="tx">Placeholder — korte tekst over dit detail, volgt van Oosté.</div>
        </div>
      </div>

      {/* details-tour: eigen scroller die de 3D-animatie aanstuurt */}
      <div className="tourscroll" ref={tourEl}><div style={{ height: '900vh' }} /></div>
      <button className="back" aria-label="Terug" onClick={() => setTour(false)}>
        <svg width="22" height="14" viewBox="0 0 22 14" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M21 7H1M7 1L1 7l6 6" /></svg>
      </button>

      {/* verhaalpagina (body.story verbergt hero en homepage) */}
      <div className={'storypanel' + (story ? ' open' : '')} ref={panel} aria-hidden={!story}>
        <Story toProduct={() => go('product')} />
        <Footer />
      </div>

      {/* afrekenpagina (demo, er wordt niets echt betaald) */}
      <div className={'storypanel checkpanel' + (check ? ' open' : '')} ref={cpanel} aria-hidden={!check}>
        <Checkout open={check} items={items} setQty={setQty} clear={() => setItems({})} leave={leaveStory} />
      </div>

      {/* pagina: hero-ruimte, vibe-foto's, productpagina */}
      <main className="page">
        <div className="herospace" />
        <Vibes />
        <Product color={COLORS[color]} setColor={setColor} addBag={(n, i) => setItems(it => ({ ...it, [i]: Math.min(9, (it[i] || 0) + n) }))} />
        <Footer />
      </main>
    </>
  );
}
