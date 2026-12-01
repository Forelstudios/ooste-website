const LINKS = ['Collectie', 'Verhaal', 'Contact', 'Tas (0)'];
const toggleMenu = () => document.body.classList.toggle('menu-open');
const closeMenu = () => document.body.classList.remove('menu-open');

// Navbar 1 "Glas": onzichtbaar bovenaan, matglazen crème balk zodra je scrolt (body.scrolled)
export function Nav() {
  return (
    <nav>
      <div className="links"><span>Collectie</span><span>Verhaal</span></div>
      <button className="ham" aria-label="Menu" onClick={toggleMenu}>
        <svg width="22" height="14" viewBox="0 0 22 14" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M0 1h22M0 7h22M0 13h22" /></svg>
      </button>
      <div className="logo"><img src={`${import.meta.env.BASE_URL}logo-oostee.png`} alt="Oosté" /></div>
      <div className="links r"><span>Contact</span><span>Tas (0)</span></div>
      <div className="bag">
        <svg width="18" height="20" viewBox="0 0 18 20" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M1.5 6h15l-1 13h-13z" /><path d="M5.5 6V4.5a3.5 3.5 0 0 1 7 0V6" /></svg>
        <span>0</span>
      </div>
    </nav>
  );
}

export function Menu() {
  return (
    <div className="menu">
      {LINKS.map(l => <a key={l} onClick={closeMenu}>{l}</a>)}
      <div className="foot"><span>Instagram</span><span>NL / EN</span></div>
    </div>
  );
}
