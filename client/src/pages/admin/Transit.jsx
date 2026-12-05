import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScanLine, Warehouse, ArrowRightLeft, RotateCcw, Undo2, PackageX } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Spinner, Empty, toast, Alert } from '../../components/ui.jsx';
import { districtName, fmtShort } from '../../format.js';

/** Transit & line haul desk: batch scans move parcels Picked Up → Sorting → Line-Haul, and exceptions are resolved here. */
export default function Transit() {
  const { t, lang } = useLang();
  const [lists, setLists] = useState(null);
  const [scan, setScan] = useState('');
  const [results, setResults] = useState(null);

  const load = useCallback(async () => {
    const get = (s) => api.get(`/admin/orders?status=${s}`).then((r) => r.orders);
    const [picked, sorting, exc, returning] = await Promise.all([get('picked_up'), get('sorting'), get('delivery_exception'), get('returning')]);
    setLists({ picked, sorting, exc, returning });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function batch(action, numbers) {
    try {
      const r = await api.post('/admin/transit', { tracking_numbers: numbers, action });
      setResults(r.results);
      const ok = r.results.filter((x) => x.ok).length;
      toast(t('tr.batchDone', { ok, total: r.results.length }), ok === r.results.length ? 'ok' : 'error');
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    }
  }
  async function resolve(tn, action) {
    try {
      await api.post(`/admin/orders/${tn}/exception`, { action });
      toast(t('admin.moved'));
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    }
  }
  async function returned(tn) {
    await api.post(`/admin/orders/${tn}/returned`);
    toast(t('admin.moved'));
    load();
  }

  if (!lists) return <Spinner />;
  const scanned = scan.toUpperCase().split(/[\s,;]+/).filter(Boolean);

  return (
    <div className="stack">
      <div className="card">
        <h3><ScanLine size={18} /> {t('tr.scanTitle')}</h3>
        <p className="small muted">{t('tr.scanHelp')}</p>
        <textarea className="mono" rows={3} value={scan} onChange={(e) => setScan(e.target.value)} placeholder="SJ3990135055&#10;SJ6604172290" />
        <div className="action-row">
          <button className="btn primary sm" type="button" disabled={!scanned.length} onClick={() => batch('arrive', scanned)}><Warehouse size={14} /> {t('tr.arrive')}</button>
          <button className="btn primary sm" type="button" disabled={!scanned.length} onClick={() => batch('linehaul', scanned)}><ArrowRightLeft size={14} /> {t('tr.linehaul')}</button>
          <span className="small muted">{t('tr.scanned', { n: scanned.length })}</span>
        </div>
        {results && (
          <Alert kind={results.every((r) => r.ok) ? 'ok' : 'warn'}>
            {results.map((r) => (
              <div key={r.tracking_number} className="mono small">
                {r.ok ? '✔' : '✖'} {r.tracking_number} {r.ok ? `→ ${t(`status.${r.status}`)}` : `– ${errorText(t, { code: r.error, message: r.message })}`}
              </div>
            ))}
          </Alert>
        )}
      </div>

      <div className="grid2">
        <Queue
          title={t('tr.qArrive')}
          help={t('tr.qArriveHelp')}
          rows={lists.picked}
          cta={t('tr.arriveAll', { n: lists.picked.length })}
          onAll={() => batch('arrive', lists.picked.map((o) => o.tracking_number))}
          line={(o) => `${districtName(o.sender_district, lang)} → ${districtName(o.recipient_district, lang)}`}
        />
        <Queue
          title={t('tr.qLinehaul')}
          help={t('tr.qLinehaulHelp')}
          rows={lists.sorting}
          cta={t('tr.linehaulAll', { n: lists.sorting.length })}
          onAll={() => batch('linehaul', lists.sorting.map((o) => o.tracking_number))}
          line={(o) => `${districtName(o.sender_district, lang)} → ${districtName(o.recipient_district, lang)}`}
        />
      </div>

      <div className="card">
        <h3><PackageX size={18} /> {t('tr.exceptions')}</h3>
        {lists.exc.length + lists.returning.length === 0 ? (
          <Empty text={t('tr.noExceptions')} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {lists.exc.map((o) => (
                  <tr key={o.tracking_number}>
                    <td><Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link></td>
                    <td>{o.exception_reason}</td>
                    <td className="small muted">{t('tr.from', { status: t(`status.${o.previous_status}`) })} · {fmtShort(o.updated_at, lang)}</td>
                    <td className="right nowrap">
                      <button className="btn primary xs" type="button" onClick={() => resolve(o.tracking_number, 'resume')}><RotateCcw size={13} /> {t('tr.resume', { status: t(`status.${o.previous_status}`) })}</button>
                      <button className="btn ghost xs" type="button" onClick={() => resolve(o.tracking_number, 'return')}><Undo2 size={13} /> {t('tr.return')}</button>
                    </td>
                  </tr>
                ))}
                {lists.returning.map((o) => (
                  <tr key={o.tracking_number}>
                    <td><Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link></td>
                    <td>{t('status.returning')} · {o.sender_name}</td>
                    <td className="small muted">{fmtShort(o.updated_at, lang)}</td>
                    <td className="right"><button className="btn primary xs" type="button" onClick={() => returned(o.tracking_number)}>{t('tr.returned')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Queue({ title, help, rows, cta, onAll, line }) {
  const { t } = useLang();
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          <p className="small muted">{help}</p>
        </div>
        <button className="btn primary sm" type="button" disabled={!rows.length} onClick={onAll}>{cta}</button>
      </div>
      {rows.length === 0 ? (
        <p className="muted small">{t('tr.queueEmpty')}</p>
      ) : (
        <ul className="plain-list">
          {rows.map((o) => (
            <li key={o.tracking_number}>
              <Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link>
              <span className="small muted">{line(o)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
