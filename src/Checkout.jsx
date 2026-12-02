import { useEffect, useRef, useState } from 'react';
import { COLORS } from './colors.js';
import { PRICE, eur } from './Bag.jsx';

const BASE = import.meta.env.BASE_URL;
// placeholders: verzendkosten en -tijden volgen van de klant
const SHIP = [
  { id: 'std', name: 'Standaard', note: '2–3 werkdagen', price: 4.95 },
  { id: 'exp', name: 'Express', note: 'morgen in huis', price: 8.95 },
];
const BANKS = ['ING', 'Rabobank', 'ABN AMRO', 'SNS', 'ASN Bank', 'bunq', 'Knab', 'Triodos'];
const STEPS = ['Gegevens', 'Verzending', 'Betalen'];
const EMPTY = { email: '', naam: '', adres: '', postcode: '', plaats: '', kaart: '', geldig: '', cvc: '' };

const checks = {
  email: v => /^\S+@\S+\.\S+$/.test(v) || 'Vul een geldig e-mailadres in',
  naam: v => v.trim().length > 1 || 'Vul je naam in',
  adres: v => /\d/.test(v) || 'Vul straat en huisnummer in',
  postcode: v => /^\d{4}\s?[A-Za-z]{2}$/.test(v.trim()) || 'Een postcode ziet er zo uit: 1234 AB',
  plaats: v => v.trim().length > 1 || 'Vul je woonplaats in',
  kaart: v => v.replace(/\s/g, '').length >= 12 || 'Vul het kaartnummer in',
  geldig: v => /^(0[1-9]|1[0-2])\s?\/\s?\d{2}$/.test(v.trim()) || 'Gebruik MM/JJ',
  cvc: v => /^\d{3}$/.test(v) || '3 cijfers',
};

function Field({ label, name, form, set, errs, ...p }) {
  return (
    <label className={'fld' + (errs[name] ? ' bad' : '')}>
      <span>{label}</span>
      <input name={name} value={form[name]} onChange={e => set(name, e.target.value)} aria-invalid={!!errs[name]} aria-describedby={errs[name] ? name + '-e' : undefined} {...p} />
      {errs[name] && <em id={name + '-e'}>{errs[name]}</em>}
    </label>
  );
}

// Afrekenen: gegevens → verzending → betalen → bevestiging. Demo: er wordt niets verstuurd of afgeschreven.
export function Checkout({ open, items, setQty, clear, leave }) {
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(false);     // potloodje: aantal aanpassen of item verwijderen
  const [form, setForm] = useState(EMPTY);
  const [errs, setErrs] = useState({});
  const [ship, setShip] = useState('std');
  const [pay, setPay] = useState('ideal');
  const [bank, setBank] = useState('');
  const [done, setDone] = useState(null);            // { rows, total, nr, naam } na betalen
  const head = useRef();

  const live = Object.entries(items).filter(([, q]) => q > 0).map(([i, q]) => ({ i: +i, q }));
  const rows = done ? done.rows : live;
  const count = rows.reduce((s, r) => s + r.q, 0);
  const sub = count * PRICE;
  const fee = done ? done.fee : SHIP.find(s => s.id === ship).price;
  const total = sub + fee;

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); if (errs[k]) setErrs(e => ({ ...e, [k]: undefined })); };
  const validate = keys => {
    const e = {};
    keys.forEach(k => {
      if (k === 'bank') { if (!bank) e.bank = 'Kies je bank'; return; }
      const r = checks[k](form[k]); if (r !== true) e[k] = r;
    });
    setErrs(e); return !Object.keys(e).length;
  };

  const next = () => {
    if (step === 0 && !validate(['email', 'naam', 'adres', 'postcode', 'plaats'])) return;
    if (step === 2) {
      if (!validate(pay === 'ideal' ? ['bank'] : ['kaart', 'geldig', 'cvc'])) return;
      setDone({ rows: live, fee, nr: 'OOS-' + String(Math.floor(10000 + Math.random() * 90000)), naam: form.naam.trim().split(' ')[0] });
      clear(); setStep(3); return;
    }
    setStep(s => s + 1);
  };

  // na sluiten van het paneel opnieuw beginnen; bij elke stap de kop focussen
  useEffect(() => { if (!open) { const t = setTimeout(() => { setStep(0); setDone(null); setErrs({}); setEditing(false); }, 900); return () => clearTimeout(t); } }, [open]);
  useEffect(() => { if (open) head.current?.focus({ preventScroll: true }); }, [step, open]);

  const empty = !done && !live.length;

  return (
    <div className="co">
      <div className="co-in">
        <header className="co-head">
          <h1 ref={head} tabIndex={-1}>{step === 3 ? `Bedankt, ${done.naam}` : 'Afrekenen'}</h1>
          {step < 3 && !empty && (
            <ol className="co-steps" aria-label="Stappen">
              {STEPS.map((s, n) => (
                <li key={s} className={n === step ? 'on' : n < step ? 'ok' : ''}>
                  <button disabled={n >= step} onClick={() => setStep(n)} aria-current={n === step ? 'step' : undefined}>{s}</button>
                </li>
              ))}
            </ol>
          )}
        </header>

        <div className="co-grid">
          <section className="co-main">
            {empty && (<><p className="co-lead">Je tas is nog leeg.</p><button className="btn dark" onClick={() => { leave(); }}>Terug naar Oosté</button></>)}

            {!empty && step === 0 && (
              <form onSubmit={e => { e.preventDefault(); next(); }} noValidate>
                <Field label="E-mailadres" name="email" type="email" autoComplete="email" form={form} set={set} errs={errs} />
                <Field label="Naam" name="naam" autoComplete="name" form={form} set={set} errs={errs} />
                <Field label="Straat en huisnummer" name="adres" autoComplete="street-address" form={form} set={set} errs={errs} />
                <div className="row2">
                  <Field label="Postcode" name="postcode" autoComplete="postal-code" form={form} set={set} errs={errs} />
                  <Field label="Plaats" name="plaats" autoComplete="address-level2" form={form} set={set} errs={errs} />
                </div>
                <div className="co-nav"><button className="btn dark" type="submit">Verder naar verzending</button></div>
              </form>
            )}

            {!empty && step === 1 && (
              <form onSubmit={e => { e.preventDefault(); next(); }}>
                <fieldset className="opts"><legend>Bezorgen</legend>
                  {SHIP.map(s => (
                    <label key={s.id} className="opt"><input type="radio" name="ship" checked={ship === s.id} onChange={() => setShip(s.id)} />
                      <span><b>{s.name}</b><small>{s.note}</small></span><i>{eur(s.price)}</i></label>
                  ))}
                </fieldset>
                <p className="co-addr">Naar {form.naam}, {form.adres}, {form.postcode} {form.plaats}</p>
                <div className="co-nav"><button type="button" className="co-back" onClick={() => setStep(0)}>Terug</button><button className="btn dark" type="submit">Verder naar betalen</button></div>
              </form>
            )}

            {!empty && step === 2 && (
              <form onSubmit={e => { e.preventDefault(); next(); }} noValidate>
                <fieldset className="opts"><legend>Betaalwijze</legend>
                  <label className="opt"><input type="radio" name="pay" checked={pay === 'ideal'} onChange={() => { setPay('ideal'); setErrs({}); }} /><span><b>iDEAL</b><small>Betaal direct met je bank</small></span></label>
                  <label className="opt"><input type="radio" name="pay" checked={pay === 'card'} onChange={() => { setPay('card'); setErrs({}); }} /><span><b>Creditcard</b><small>Visa, Mastercard</small></span></label>
                </fieldset>
                {pay === 'ideal' ? (
                  <label className={'fld' + (errs.bank ? ' bad' : '')}><span>Kies je bank</span>
                    <select value={bank} onChange={e => { setBank(e.target.value); setErrs({}); }} aria-invalid={!!errs.bank}>
                      <option value="">Maak een keuze</option>{BANKS.map(b => <option key={b}>{b}</option>)}
                    </select>{errs.bank && <em>{errs.bank}</em>}
                  </label>
                ) : (<>
                  <Field label="Kaartnummer" name="kaart" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" form={form} set={set} errs={errs} />
                  <div className="row2">
                    <Field label="Geldig tot" name="geldig" autoComplete="cc-exp" placeholder="MM/JJ" form={form} set={set} errs={errs} />
                    <Field label="CVC" name="cvc" inputMode="numeric" autoComplete="cc-csc" maxLength={3} form={form} set={set} errs={errs} />
                  </div>
                </>)}
                <div className="co-nav"><button type="button" className="co-back" onClick={() => setStep(1)}>Terug</button><button className="btn dark" type="submit">Betaal {eur(total)}</button></div>
                <p className="co-demo">Demo: er wordt niets afgeschreven en er wordt niets opgeslagen.</p>
              </form>
            )}

            {step === 3 && done && (
              <div>
                <p className="co-lead">Je bestelling is binnen. Een bevestiging is onderweg naar {form.email}.</p>
                <p className="co-nr">Bestelnummer <b>{done.nr}</b></p>
                <button className="btn dark" onClick={leave}>Terug naar Oosté</button>
              </div>
            )}
          </section>

          {!empty && (
            <aside className="co-sum" aria-label="Overzicht">
              <img className="co-glassbg" src={`${BASE}product/${rows[0]?.i ?? 0}.png`} alt="" />
              <div className="glass">
                <div className="glass-top">
                  <h2>Jouw bestelling</h2>
                  {!done && (
                    <button className={'co-edit' + (editing ? ' on' : '')} onClick={() => setEditing(e => !e)} aria-pressed={editing} aria-label={editing ? 'Klaar met aanpassen' : 'Bestelling aanpassen'}>
                      {editing
                        ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M2.5 8.5l3.5 3.5 7.5-8" /></svg>
                        : <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"><path d="M10.8 2.7l2.5 2.5-8 8-3.3.8.8-3.3z" /><path d="M9.3 4.2l2.5 2.5" /></svg>}
                    </button>
                  )}
                </div>
                <ul>
                  {rows.map(({ i, q }) => (
                    <li key={i}><img src={`${BASE}product/${i}.png`} alt="" />
                      <span><b>Pasjeshouder</b><small>{COLORS[i].name}{editing ? '' : ` · ${q} ×`}</small>
                        {editing && (
                          <span className="co-qty">
                            <span className="rc-qty" role="group" aria-label={`Aantal ${COLORS[i].name}`}>
                              <button aria-label="Minder" onClick={() => setQty(i, q - 1)}>−</button>
                              <output>{q}</output>
                              <button aria-label="Meer" onClick={() => setQty(i, Math.min(9, q + 1))} disabled={q >= 9}>+</button>
                            </span>
                            <button className="co-rm" onClick={() => setQty(i, 0)}>Verwijder</button>
                          </span>
                        )}
                      </span>
                      <i>{eur(q * PRICE)}</i></li>
                  ))}
                </ul>
                <dl>
                  <div><dt>Subtotaal</dt><dd>{eur(sub)}</dd></div>
                  <div><dt>Verzending</dt><dd>{step === 0 && !done ? 'volgt' : eur(fee)}</dd></div>
                  <div className="tot"><dt>Totaal</dt><dd>{eur(step === 0 && !done ? sub : total)}</dd></div>
                </dl>
                <p className="co-note">Incl. btw</p>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
