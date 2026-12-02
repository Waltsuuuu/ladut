export function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">Antin ladut</p>
        <h1>Omat ladut</h1>
        <p>Suosikkireittisi ja niiden viimeisimmät kuntotiedot.</p>
      </header>

      <section className="empty-state" aria-labelledby="trails-heading">
        <span className="empty-symbol" aria-hidden="true">
          ❄
        </span>
        <h2 id="trails-heading">Suosikkiladut tulevat tähän</h2>
        <p>
          Palvelu on rakenteilla. Latujen kuntotiedot ja ilmoitukset eivät ole
          vielä käytössä.
        </p>
      </section>

      <footer>Helsinki & Vantaa · Omat ladut, vähemmän etsimistä.</footer>
    </main>
  );
}
