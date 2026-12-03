import type { MorningSummary } from './model';

export function MorningReceipt({
  summary,
}: {
  summary: MorningSummary | null;
}) {
  if (!summary) return null;
  const date = new Intl.DateTimeFormat('fi-FI', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Helsinki',
  }).format(new Date(summary.createdAt));
  return (
    <section className="device-panel" aria-labelledby="morning-receipt-heading">
      <h2 id="morning-receipt-heading">Viimeisin aamukooste</h2>
      <p className="meta">{date} · lähetetty ilmoituspalveluun</p>
      {summary.unavailable && (
        <p>Latutietojen haku ei onnistunut koostettaessa.</p>
      )}
      {summary.isFallback && (
        <p>
          Lähteen päivitys ei onnistunut. Koosteessa käytettiin
          välimuistitietoja.
        </p>
      )}
      <ul>
        {summary.rows.map((row) => (
          <li key={row.trailId}>
            <strong>{row.name}</strong>
            <p>{row.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
