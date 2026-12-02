import { COLORS } from './colors.js';

const BASE = import.meta.env.BASE_URL;

// De vibe-foto's onder de hero (redactionele rij, zoals mockup 4 "Zondag")
export function Vibes() {
  return (
    <section className="vibes" id="vibes">
      <figure className="rv a"><img src={`${BASE}vibes/lamp.webp`} alt="" loading="lazy" /><figcaption>01</figcaption></figure>
      <figure className="rv b"><img src={`${BASE}vibes/cabrio.webp`} alt="" loading="lazy" /><figcaption>j'adore les accessoires</figcaption></figure>
      <figure className="rv c"><img src={`${BASE}vibes/boot.webp`} alt="" loading="lazy" /><figcaption>03</figcaption></figure>
    </section>
  );
}

// Productpagina: foto per kleur, kleurkeuze, in tas. Prijs en tekst volgen van de klant.
export function Product({ color, setColor, addBag }) {
  const i = COLORS.findIndex(c => c.name === color.name);
  return (
    <section className="product" id="product">
      <div className="pimg rv">
        <img key={i} src={`${BASE}product/${i}.png`} alt={`Pasjeshouder ${color.name}`} />
      </div>
      <div className="pinfo rv">
        <span className="eb">Pasjeshouder</span>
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
        <button className="btn dark" onClick={addBag}>In tas</button>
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
