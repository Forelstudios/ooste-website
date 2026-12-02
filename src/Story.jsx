const BASE = import.meta.env.BASE_URL;

// Verhaalpagina (optie 5, "Brief"): korte synopsis, daaronder een persoonlijke brief van de maker. Alle tekst is placeholder.
export function Story({ toProduct }) {
  return (
    <article className="story" id="verhaal">
      <header className="syn rv">
        <h1>Het verhaal achter Oosté</h1>
        <p>Placeholder — korte synopsis van twee of drie zinnen. Wie we zijn, waar het begon en waarom een pasjeshouder ertoe doet.</p>
      </header>
      <div className="letter">
        <img className="rv" src={`${BASE}vibes/lamp.webp`} alt="" loading="lazy" />
        <p className="rv">Placeholder — een brief van de maker. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua, ut enim ad minim veniam.</p>
        <p className="rv">Placeholder — tweede alinea. Quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse.</p>
        <div className="shot rv">
          <img src={`${BASE}vibes/boot.webp`} alt="" loading="lazy" />
          <img src={`${BASE}vibes/cabrio.webp`} alt="" loading="lazy" />
        </div>
        <p className="rv">Placeholder — slotalinea. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt.</p>
        <div className="sign rv">Naam<small>Oprichter, Oosté</small></div>
        <button className="btn dark rv" onClick={toProduct}>Bekijk de houder</button>
      </div>
    </article>
  );
}
