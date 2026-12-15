import { useSettings } from '../context/SettingsContext.jsx';
import { chartBars } from '../lib/adminStats.js';

// Small column chart (pure CSS, no chart library). The same numbers are available as a table inside <details>, so nothing depends on hover.
export default function MiniBars({ rows, label, valueKey = 'sales' }) {
  const { t, money } = useSettings();
  const bars = chartBars(rows, valueKey);
  if (bars.length === 0) return null;
  return (
    <figure className="minibars-fig">
      <div className="minibars" role="img" aria-label={label}>
        {bars.map((b) => <span key={b.period} className={`mb${b.value > 0 ? '' : ' zero'}`} style={{ height: `${Math.max(b.height, b.value > 0 ? 6 : 2)}%` }} title={`${b.period} · ${money(b.value)} · ${b.orders}`} />)}
      </div>
      <div className="mb-axis" dir="ltr"><span>{bars[0].period}</span><span>{bars[bars.length - 1].period}</span></div>
      <details className="mb-details">
        <summary>{t('admin.dash.details')}</summary>
        <div className="table-wrap"><table>
          <thead><tr><th>{t('admin.dash.salesPeriod')}</th><th>{t('admin.rep.ordersCol')}</th><th>{t('admin.rep.sales')}</th></tr></thead>
          <tbody>{[...bars].reverse().filter((b) => b.orders > 0 || b.value > 0).map((b) => <tr key={b.period}><td dir="ltr">{b.period}</td><td>{b.orders}</td><td>{money(b.value)}</td></tr>)}</tbody>
        </table></div>
      </details>
    </figure>
  );
}
