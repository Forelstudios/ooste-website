import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import Hero from './Hero.jsx';
import { Nav, Menu } from './Nav.jsx';
import { COLORS, query } from './colors.js';

export default function App() {
  const [color, setColor] = useState(+query.get('c') || 0);
  // DOM-elementen die de 3D-loop elke frame bijwerkt (zonder React-rerender)
  const ui = useRef(), hint = useRef(), detail = useRef(), eb = useRef(), dt = useRef(), swatches = useRef();

  useEffect(() => {
    const forced = query.has('p') ? parseFloat(query.get('p')) : 0;
    const onScroll = () => document.body.classList.toggle('scrolled', scrollY > 8 || forced > 0);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    if (query.has('menu')) document.body.classList.add('menu-open');
    return () => removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <Nav />
      <Menu />
      <div className="stage">
        <Canvas
          dpr={[1, 2]}
          resize={{ debounce: 0, scroll: false }}
          camera={{ fov: 30, near: .1, far: 200, position: [0, .7, 12] }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <Hero color={COLORS[color]} refs={{ ui, hint, detail, eb, dt, swatches }} />
        </Canvas>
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
      <div className="hint" ref={hint}>Scroll ↓</div>
      <div className="detail" ref={detail}>
        <div className="eb" ref={eb} />
        <div className="dt" ref={dt} />
        <div className="tx">Placeholder — korte tekst over dit detail, volgt van Oosté.</div>
      </div>
      <div className="scroll" />
    </>
  );
}
