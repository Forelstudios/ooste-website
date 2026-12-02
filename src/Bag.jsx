import { COLORS } from './colors.js';

const BASE = import.meta.env.BASE_URL;
export const PRICE = 49;   // placeholder: echte prijs volgt van de klant
export const eur = n => '€ ' + n.toFixed(2).replace('.', ',');

// Tas als bonnetje: schuift van rechts in. items = { [kleurindex]: aantal }
export function Bag({ open, close, items, setQty, checkout }) {
  const rows = Object.entries(items).filter(([, q]) => q > 0).map(([i, q]) => ({ i: +i, q }));
  const count = rows.reduce((s, r) => s + r.q, 0);
  const total = count * PRICE;

  return (
    <>
      <div className={'bag-scrim' + (open ? ' open' : '')} onClick={close} />
      <aside className={'bag-panel' + (open ? ' open' : '')} aria-hidden={!open} aria-label="Tas">
        <div className="receipt">
          <button className="rc-x" aria-label="Sluiten" onClick={close}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M1 1l12 12M13 1L1 13" /></svg>
          </button>
          <img className="rc-logo" src={`${BASE}logo-woord.png`} alt="Oosté" />
          <div className="rc-meta"><span>Jouw tas</span><span>{count} {count === 1 ? 'stuk' : 'stuks'}</span></div>
          <hr />

          {rows.length === 0 ? (
            <p className="rc-empty">Je tas is nog leeg.</p>
          ) : (
            <ul className="rc-items">
              {rows.map(({ i, q }) => (
                <li key={i}>
                  <img src={`${BASE}product/${i}.png`} alt="" />
                  <div className="rc-name">
                    <b>Pasjeshouder</b>
                    <span>{COLORS[i].name}</span>
                    <div className="rc-qty">
                      <button aria-label="Minder" onClick={() => setQty(i, q - 1)}>−</button>
                      <output>{q}</output>
                      <button aria-label="Meer" onClick={() => setQty(i, Math.min(9, q + 1))} disabled={q >= 9}>+</button>
                    </div>
                  </div>
                  <div className="rc-price"><small>{q} × {eur(PRICE)}</small>{eur(q * PRICE)}</div>
                </li>
              ))}
            </ul>
          )}

          <hr />
          <div className="rc-total"><span>Totaal</span><span>{eur(total)}</span></div>
          <p className="rc-note">Incl. btw · verzending volgt</p>
          <button className="btn dark rc-pay" disabled={!count} onClick={checkout}>Afrekenen</button>
          <div className="rc-thanks">Bedankt — Oosté</div>
        </div>
      </aside>
    </>
  );
}
